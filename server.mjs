// High-Elo LoL Tactical & Mathematical Coach Server (OP.GG MCP + Riot Data Dragon + Gemini AI)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getSummonerBundle, getMatchDetail, getChampionMeta, getDDragonCatalog } from './src/opggClient.mjs';
import { ITEMS_DB, CHAMPIONS_MATH, TACTICAL_PLAYBOOK, ENEMY_ARCHETYPES } from './src/lolMathData.mjs';
import { getCoachConfig, setCoachConfig, askGeminiCoach } from './src/geminiCoach.mjs';
import { getLiveClientSnapshot, fetchLiveInGameData, readLolHudConfig, importBuildToLolClient, importRunesToLolClient, applySummonerSpellsInChampSelect } from './src/lcuBridge.mjs';
import { getChampionRoleRates } from './src/rolePredictor.mjs';
import { evaluateLiveDraft } from './src/liveDraftEngine.mjs';
import { computeDiamondCsBenchmark, computeSkillLevelUpPlan, computeTabGoldDiff, computeJungleWardAdvisor } from './src/overlayEngine.mjs';
import {
  getMayhemChampionGuide,
  getMayhemRankingSummary,
  matchMayhemAugmentCards,
  buildSimulatedMayhemOffer,
  warmMayhemCatalog
} from './src/aramMayhemEngine.mjs';

const overlayStateTracker = {
  lastGameTimeSec: 0,
  lastWindowNum: 0,
  wardScoreAtWindowStart: null,
  lastJunglerSeenAtSec: null,
  lastEnemyLaner: '',
  lastEnemies: [],
  mayhemOcr: {
    phrases: [],
    updatedAt: 0
  },
  preview: {
    active: false,
    tabHeld: false,
    mayhemSimActive: false,
    mayhemShowBuilds: true,
    championName: 'Yasuo',
    enemyLaner: 'Jax',
    position: 'MID',
    gameTimeSec: 185,
    cs: 24,
    level: 3,
    spent: { Q: 1, W: 0, E: 1, R: 0 },
    goldDiff: 620,
    wardScore: 0,
    enemyJunglerName: 'LeeSin'
  }
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 4173);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 1_000_000) req.destroy();
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch (err) { reject(err); }
    });
    req.on('error', reject);
  });
}

function parseRiotId(riotId = 'MAVA#NKP') {
  const clean = riotId.trim();
  const idx = clean.indexOf('#');
  if (idx === -1) return { gameName: clean || 'MAVA', tagLine: 'NKP' };
  return {
    gameName: clean.slice(0, idx).trim() || 'MAVA',
    tagLine: clean.slice(idx + 1).trim() || 'NKP'
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    // API: Static Mathematical & Champion Catalog Data
    if (req.method === 'GET' && pathname === '/api/static-data') {
      const catalog = await getDDragonCatalog();
      return sendJson(res, 200, {
        patch: '26.23',
        ddragonVersion: catalog.version,
        items: ITEMS_DB,
        championsMath: CHAMPIONS_MATH,
        playbook: TACTICAL_PLAYBOOK,
        archetypes: ENEMY_ARCHETYPES,
        allChampions: catalog.champList,
        gemini: getCoachConfig()
      });
    }

    // API: Live OP.GG Summoner Profile + KPIs + Match History
    if (req.method === 'GET' && pathname === '/api/summoner') {
      const riotId = url.searchParams.get('riotId') || 'MAVA#NKP';
      const region = url.searchParams.get('region') || 'euw';
      const refresh = url.searchParams.get('refresh') === '1';
      const { gameName, tagLine } = parseRiotId(riotId);
      const bundle = await getSummonerBundle(gameName, tagLine, region, refresh);
      return sendJson(res, 200, bundle);
    }

    // API: Live OP.GG 10-Player Match Detail
    if (req.method === 'GET' && pathname === '/api/match-detail') {
      const gameId = url.searchParams.get('gameId');
      const createdAt = url.searchParams.get('createdAt');
      const region = url.searchParams.get('region') || 'euw';
      const riotId = url.searchParams.get('riotId') || 'MAVA#NKP';
      if (!gameId || !createdAt) {
        return sendJson(res, 400, { error: 'Faltan gameId o createdAt' });
      }
      const { gameName, tagLine } = parseRiotId(riotId);
      const detail = await getMatchDetail(gameId, createdAt, region, gameName, tagLine);
      return sendJson(res, 200, detail);
    }

    // API: Live OP.GG Champion Counter/Meta Analysis
    if (req.method === 'GET' && pathname === '/api/champion-meta') {
      const champion = url.searchParams.get('champion') || 'YASUO';
      const position = url.searchParams.get('position') || 'mid';
      const meta = await getChampionMeta(champion, position);
      return sendJson(res, 200, meta);
    }

    // API: Gemini Config Get/Set
    if (pathname === '/api/config') {
      if (req.method === 'GET') {
        return sendJson(res, 200, getCoachConfig());
      }
      if (req.method === 'POST') {
        const body = await readJsonBody(req);
        const cfg = setCoachConfig({
          apiKey: body.apiKey,
          model: body.model,
          persist: body.persist !== false
        });
        return sendJson(res, 200, cfg);
      }
    }

    // API: Ask Gemini Tactical Coach
    if (req.method === 'POST' && pathname === '/api/coach') {
      const body = await readJsonBody(req);
      let summonerContext = body.summonerContext || null;
      if (!summonerContext) {
        try {
          const { gameName, tagLine } = parseRiotId(body.riotId || 'MAVA#NKP');
          summonerContext = await getSummonerBundle(gameName, tagLine, body.region || 'euw', false);
        } catch { /* ignore if offline */ }
      }
      const result = await askGeminiCoach({
        protocol: body.protocol || 'free',
        champion: body.champion || 'yasuo',
        enemyLaner: body.enemyLaner || '',
        enemyJungler: body.enemyJungler || '',
        message: body.message || '',
        previousInteractionId: body.previousInteractionId || null,
        summonerContext,
        matchContext: body.matchContext || null
      });
      return sendJson(res, 200, result);
    }

    // API: Real-Time League Client (LCU + Port 2999 Live Game) Poll
    if (req.method === 'GET' && pathname === '/api/live/state') {
      const [catalog, roleRates] = await Promise.all([
        getDDragonCatalog(),
        getChampionRoleRates()
      ]);
      const snapshot = await getLiveClientSnapshot(catalog, roleRates);
      let summonerBundle = null;
      try {
        const riotId = url.searchParams.get('riotId') || 'MAVA#NKP';
        const region = url.searchParams.get('region') || 'euw';
        const { gameName, tagLine } = parseRiotId(riotId);
        summonerBundle = await getSummonerBundle(gameName, tagLine, region, false);
      } catch { /* ignore */ }

      let evaluation = null;
      if (snapshot.champSelect) {
        const myPos = snapshot.champSelect.myPosition || 'MID';
        const csLaner = (snapshot.champSelect.theirTeam || []).find(e => e.role === myPos && e.name);
        if (csLaner?.name) overlayStateTracker.lastEnemyLaner = csLaner.name;
        if ((snapshot.champSelect.theirTeam || []).some(e => e.name)) {
          overlayStateTracker.lastEnemies = snapshot.champSelect.theirTeam.filter(e => e.name);
        }
        evaluation = evaluateLiveDraft({
          position: snapshot.champSelect.myPosition || 'MID',
          isBlindPick: snapshot.champSelect.isBlindPick,
          allies: snapshot.champSelect.myTeam,
          enemies: snapshot.champSelect.theirTeam,
          bans: snapshot.champSelect.bans,
          myPick: {
            championId: snapshot.champSelect.myChampionId || 0,
            name: snapshot.champSelect.myChampionName || '',
            ddKey: snapshot.champSelect.myChampionDdKey || '',
            icon: snapshot.champSelect.myChampionIcon || '',
            isHovered: Boolean(snapshot.champSelect.myHovered),
            isMyTurnNow: Boolean(snapshot.champSelect.isMyTurnNow),
            myPickCompleted: Boolean(snapshot.champSelect.myPickCompleted)
          },
          summonerBundle,
          allChampions: catalog.champList,
          roleRates,
          autoPredictRoles: false, // theirTeam already solved via predictTeamRoles in lcuBridge!
          draftCompleted: Boolean(snapshot.champSelect.draftCompleted),
          timerPhase: snapshot.champSelect.timerPhase || '',
          inGame: snapshot.inGame
        });
      } else if (snapshot.inGame) {
        evaluation = evaluateLiveDraft({
          position: snapshot.inGame.position || 'MID',
          isBlindPick: false,
          allies: [],
          enemies: snapshot.inGame.enemies.map(e => ({ role: e.position, name: e.championName, ddKey: e.championName.replace(/[^A-Za-z]/g, '') })),
          bans: [],
          myPick: snapshot.inGame.championName
            ? {
                championId: 0,
                name: snapshot.inGame.championName,
                ddKey: snapshot.inGame.championName.replace(/[^A-Za-z]/g, ''),
                icon: '',
                isHovered: false,
                isMyTurnNow: false,
                myPickCompleted: true
              }
            : null,
          summonerBundle,
          allChampions: catalog.champList,
          roleRates,
          autoPredictRoles: false,
          draftCompleted: true,
          inGame: snapshot.inGame
        });
      }

      if (snapshot.inGame) {
        delete snapshot.inGame.rawActivePlayer;
        delete snapshot.inGame.rawAllPlayers;
        delete snapshot.inGame.rawEvents;
      }

      return sendJson(res, 200, { client: snapshot, evaluation });
    }

    // API: Real-Time Overlays State (Port 2999 Live Game + Preview Simulator)
    if (req.method === 'GET' && pathname === '/api/overlays/state') {
      const liveData = await fetchLiveInGameData(800);
      if (liveData && liveData.activePlayer && Array.isArray(liveData.allPlayers)) {
        const ap = liveData.activePlayer;
        const allPlayers = liveData.allPlayers;
        const me = allPlayers.find(p => p.riotId === ap.riotId || p.summonerName === ap.summonerName) || allPlayers[0] || {};
        const myTeam = me.team || 'ORDER';
        const enemies = allPlayers.filter(p => p.team !== myTeam);
        const myPos = String(me.position || overlayStateTracker.preview.position || 'MID').toUpperCase();
        const normPos = myPos === 'MIDDLE' ? 'MID' : myPos === 'BOTTOM' ? 'ADC' : myPos === 'UTILITY' ? 'SUP' : myPos === 'JUNGLE' ? 'JGL' : myPos;
        const directEnemy = enemies.find(e => {
          const ep = String(e.position || '').toUpperCase();
          return (ep === 'MIDDLE' ? 'MID' : ep === 'BOTTOM' ? 'ADC' : ep === 'UTILITY' ? 'SUP' : ep === 'JUNGLE' ? 'JGL' : ep) === normPos;
        }) || enemies[0];

        const enemyJungler = enemies.find(e =>
          String(e.position || '').toUpperCase() === 'JUNGLE' ||
          /smite|aplastar/i.test(e.summonerSpells?.summonerSpellOne?.displayName || '') ||
          /smite|aplastar/i.test(e.summonerSpells?.summonerSpellTwo?.displayName || '')
        );

        const gameTimeSec = Number(liveData.gameData?.gameTime || 0);
        if (gameTimeSec < overlayStateTracker.lastGameTimeSec - 15) {
          overlayStateTracker.lastWindowNum = 0;
          overlayStateTracker.wardScoreAtWindowStart = null;
          overlayStateTracker.lastJunglerSeenAtSec = null;
        }
        overlayStateTracker.lastGameTimeSec = gameTimeSec;

        const myWardScore = Number(me.scores?.wardScore || 0);
        const jgName = enemyJungler?.championName || '';
        const events = liveData.events?.Events || [];
        for (const ev of events) {
          if (jgName && (ev.KillerName === enemyJungler?.summonerName || (ev.Assisters || []).includes(enemyJungler?.summonerName))) {
            if (typeof ev.EventTime === 'number' && (overlayStateTracker.lastJunglerSeenAtSec === null || ev.EventTime > overlayStateTracker.lastJunglerSeenAtSec)) {
              overlayStateTracker.lastJunglerSeenAtSec = ev.EventTime;
            }
          }
        }

        const preWard = computeJungleWardAdvisor({
          gameTimeSec,
          myWardScore,
          enemyJunglerName: jgName,
          junglerRecentlySeenAtSec: overlayStateTracker.lastJunglerSeenAtSec,
          wardScoreAtWindowStart: overlayStateTracker.wardScoreAtWindowStart
        });
        if (preWard.windowStart && preWard.rotationNum !== overlayStateTracker.lastWindowNum) {
          overlayStateTracker.lastWindowNum = preWard.rotationNum;
          overlayStateTracker.wardScoreAtWindowStart = myWardScore;
        }

        const ward = computeJungleWardAdvisor({
          gameTimeSec,
          myWardScore,
          enemyJunglerName: jgName,
          junglerRecentlySeenAtSec: overlayStateTracker.lastJunglerSeenAtSec,
          wardScoreAtWindowStart: overlayStateTracker.wardScoreAtWindowStart
        });

        const effectiveEnemyLaner = directEnemy?.championName || overlayStateTracker.lastEnemyLaner || overlayStateTracker.preview.enemyLaner || '';
        const effectiveEnemies = enemies.length ? enemies : overlayStateTracker.lastEnemies;
        const catalog = await getDDragonCatalog();

        const gameMode = String(liveData.gameData?.gameMode || 'CLASSIC').toUpperCase();
        const isMayhemMode = ['KIWI', 'CHERRY', 'ARAM'].includes(gameMode);
        const isDead = Boolean(me.isDead);
        if (isMayhemMode) {
          ward.active = false;
          ward.urgent = false;
        }

        const freshOcr = (Date.now() - overlayStateTracker.mayhemOcr.updatedAt) < 7500;
        let mayhem = null;
        if (isMayhemMode || (freshOcr && overlayStateTracker.mayhemOcr.phrases.length > 0)) {
          const champLookup = String(me.rawChampionName || '').split('_').pop() || me.championName || 'Yasuo';
          const guide = await getMayhemChampionGuide(champLookup, catalog);
          const matchedCards = freshOcr ? matchMayhemAugmentCards(overlayStateTracker.mayhemOcr.phrases, guide) : [];
          const offeredCards = (matchedCards.length >= 2 || (matchedCards.length === 1 && (isDead || gameTimeSec < 115)))
            ? matchedCards
            : [];
          mayhem = {
            activeMode: isMayhemMode,
            isSimulated: false,
            gameMode,
            isDead,
            champion: guide.champion,
            offeredCards,
            builds: guide.builds
          };
        }

        return sendJson(res, 200, {
          inGame: true,
          isPreview: false,
          previewTabHeld: false,
          gameTimeSec,
          championName: me.championName || 'Yasuo',
          enemyLaner: effectiveEnemyLaner,
          hudConfig: readLolHudConfig(),
          csBenchmark: computeDiamondCsBenchmark({
            championName: me.championName || 'Yasuo',
            position: normPos,
            gameTimeSec,
            cs: Number(me.scores?.creepScore || 0)
          }),
          tabGold: computeTabGoldDiff({ allPlayers, activePlayer: ap, itemCatalog: catalog.items }),
          skillPlan: computeSkillLevelUpPlan({
            championName: me.championName || 'Yasuo',
            enemyLaner: effectiveEnemyLaner,
            enemies: effectiveEnemies,
            abilities: ap.abilities || null,
            level: Number(ap.level || me.level || 1)
          }),
          wardAdvisor: ward,
          mayhem
        });
      }

      // Offline / Preview Simulator State
      const p = overlayStateTracker.preview;
      const simGoldDiff = Number(p.goldDiff || 0);
      const simAbilities = {
        Q: { abilityLevel: Number(p.spent?.Q || 0) },
        W: { abilityLevel: Number(p.spent?.W || 0) },
        E: { abilityLevel: Number(p.spent?.E || 0) },
        R: { abilityLevel: Number(p.spent?.R || 0) }
      };
      const simWard = computeJungleWardAdvisor({
        gameTimeSec: Number(p.gameTimeSec || 0),
        myWardScore: Number(p.wardScore || 0),
        enemyJunglerName: p.enemyJunglerName || 'LeeSin',
        junglerRecentlySeenAtSec: null,
        wardScoreAtWindowStart: 0
      });
      const simMayhem = p.mayhemSimActive
        ? await buildSimulatedMayhemOffer(p.championName || 'Yasuo', await getDDragonCatalog())
        : null;

      return sendJson(res, 200, {
        inGame: false,
        isPreview: Boolean(p.active),
        previewTabHeld: Boolean(p.tabHeld),
        gameTimeSec: Number(p.gameTimeSec || 0),
        championName: p.championName || 'Yasuo',
        enemyLaner: p.enemyLaner || 'Jax',
        hudConfig: readLolHudConfig(),
        csBenchmark: computeDiamondCsBenchmark({
          championName: p.championName || 'Yasuo',
          position: p.position || 'MID',
          gameTimeSec: Number(p.gameTimeSec || 0),
          cs: Number(p.cs || 0)
        }),
        tabGold: {
          hasEnemy: true,
          myChampion: p.championName || 'Yasuo',
          enemyChampion: p.enemyLaner || 'Jax',
          myGold: 1650 + Math.max(0, simGoldDiff),
          enemyGold: 1650 + Math.max(0, -simGoldDiff),
          goldDiff: simGoldDiff,
          absDiff: Math.abs(simGoldDiff),
          direction: simGoldDiff >= 0 ? 'me' : 'enemy',
          itemGoldDiff: simGoldDiff,
          myTeamGold: 8250 + Math.max(0, simGoldDiff * 2),
          enemyTeamGold: 8250 + Math.max(0, -simGoldDiff * 2),
          teamGoldDiff: simGoldDiff * 2,
          teamAbsDiff: Math.abs(simGoldDiff * 2),
          teamDirection: simGoldDiff >= 0 ? 'me' : 'enemy',
          rows: [
            { role: 'TOP', isMeRow: false, allyChamp: 'Ornn', enemyChamp: 'Gnar', allyGold: 1500, enemyGold: 1850, diff: -350, absDiff: 350, direction: 'enemy', hasBoth: true },
            { role: 'JGL', isMeRow: false, allyChamp: 'Viego', enemyChamp: 'LeeSin', allyGold: 1700, enemyGold: 1500, diff: 200, absDiff: 200, direction: 'me', hasBoth: true },
            { role: 'MID', isMeRow: true, allyChamp: p.championName || 'Yasuo', enemyChamp: p.enemyLaner || 'Jax', allyGold: 1650 + Math.max(0, simGoldDiff), enemyGold: 1650 + Math.max(0, -simGoldDiff), diff: simGoldDiff, absDiff: Math.abs(simGoldDiff), direction: simGoldDiff >= 0 ? 'me' : 'enemy', hasBoth: true },
            { role: 'ADC', isMeRow: false, allyChamp: 'Jinx', enemyChamp: 'Kaisa', allyGold: 1900, enemyGold: 1600, diff: 300, absDiff: 300, direction: 'me', hasBoth: true },
            { role: 'SUP', isMeRow: false, allyChamp: 'Thresh', enemyChamp: 'Nami', allyGold: 1100, enemyGold: 1200, diff: -100, absDiff: 100, direction: 'enemy', hasBoth: true }
          ],
          myScoreLine: `2/0/1 · ${p.cs || 0} CS`,
          enemyScoreLine: `0/2/0 · ${Math.max(0, (p.cs || 0) - 6)} CS`
        },
        skillPlan: computeSkillLevelUpPlan({
          championName: p.championName || 'Yasuo',
          enemyLaner: p.enemyLaner || 'Jax',
          enemies: [{ championName: p.enemyLaner || 'Jax' }],
          abilities: simAbilities,
          level: Number(p.level || 3)
        }),
        wardAdvisor: simWard,
        mayhem: simMayhem
      });
    }

    // API: ARAM Mayhem Summary & Per-Champion Tier List + Top 3 Builds
    if (req.method === 'GET' && pathname === '/api/mayhem/summary') {
      const catalog = await getDDragonCatalog();
      const summary = await getMayhemRankingSummary(catalog);
      return sendJson(res, 200, summary);
    }

    if (req.method === 'GET' && pathname === '/api/mayhem/champion') {
      const champion = url.searchParams.get('champion') || 'Yasuo';
      const catalog = await getDDragonCatalog();
      const guide = await getMayhemChampionGuide(champion, catalog);
      return sendJson(res, 200, guide);
    }

    if (req.method === 'POST' && pathname === '/api/mayhem/ocr') {
      const body = await readJsonBody(req);
      const phrases = body?.clear ? [] : (Array.isArray(body?.phrases) ? body.phrases : []);
      overlayStateTracker.mayhemOcr = {
        phrases,
        updatedAt: Date.now()
      };
      return sendJson(res, 200, { ok: true, count: phrases.length });
    }

    if (req.method === 'POST' && pathname === '/api/overlays/preview') {
      const body = await readJsonBody(req);
      overlayStateTracker.preview = {
        ...overlayStateTracker.preview,
        ...body,
        spent: body.spent ? { ...overlayStateTracker.preview.spent, ...body.spent } : overlayStateTracker.preview.spent
      };
      if (body.enemyLaner) overlayStateTracker.lastEnemyLaner = body.enemyLaner;
      return sendJson(res, 200, overlayStateTracker.preview);
    }

    // API: Real-Time Draft Iteration & 0-10 Scoring Evaluator
    if (req.method === 'POST' && pathname === '/api/live/evaluate') {
      const body = await readJsonBody(req);
      const [catalog, roleRates] = await Promise.all([
        getDDragonCatalog(),
        getChampionRoleRates()
      ]);
      let summonerBundle = body.summonerContext || null;
      if (!summonerBundle) {
        try {
          const { gameName, tagLine } = parseRiotId(body.riotId || 'MAVA#NKP');
          summonerBundle = await getSummonerBundle(gameName, tagLine, body.region || 'euw', false);
        } catch { /* ignore */ }
      }
      const evaluation = evaluateLiveDraft({
        position: body.position || 'MID',
        isBlindPick: Boolean(body.isBlindPick),
        allies: body.allies || [],
        enemies: body.enemies || [],
        bans: body.bans || [],
        myPick: body.myPick || null,
        summonerBundle,
        allChampions: catalog.champList,
        roleRates,
        autoPredictRoles: body.autoPredictRoles !== false,
        draftCompleted: typeof body.draftCompleted === 'boolean' ? body.draftCompleted : null,
        timerPhase: body.timerPhase || '',
        inGame: body.inGame || null
      });
      return sendJson(res, 200, evaluation);
    }

    // API: 1-Click Import Mathematical Build into League of Legends Client
    if (req.method === 'POST' && pathname === '/api/live/import-build') {
      const body = await readJsonBody(req);
      if (!body?.itemSet || !body?.champDdKey) {
        return sendJson(res, 400, { error: 'Faltan itemSet o champDdKey' });
      }
      const out = await importBuildToLolClient({
        itemSet: body.itemSet,
        champDdKey: body.champDdKey
      });
      return sendJson(res, 200, out);
    }

    // API: 1-Click Import Runes into League of Legends Client (LCU)
    if (req.method === 'POST' && pathname === '/api/live/import-runes') {
      const body = await readJsonBody(req);
      if (!body?.runes) return sendJson(res, 400, { error: 'Faltan datos de runas' });
      const out = await importRunesToLolClient(body.runes);
      return sendJson(res, 200, out);
    }

    // API: 1-Click Apply Summoner Spells in Active Champ Select (LCU)
    if (req.method === 'POST' && pathname === '/api/live/apply-spells') {
      const body = await readJsonBody(req);
      const out = await applySummonerSpellsInChampSelect(body.spell1Id, body.spell2Id);
      return sendJson(res, 200, out);
    }

    // Static files from public/
    const safePath = pathname === '/' ? '/index.html' : pathname;
    const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store'
      });
      return fs.createReadStream(filePath).pipe(res);
    }

    // SPA fallback
    const indexHtml = path.join(PUBLIC_DIR, 'index.html');
    if (fs.existsSync(indexHtml)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return fs.createReadStream(indexHtml).pipe(res);
    }
    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    console.error('Server error:', err);
    sendJson(res, 500, { error: err.message || 'Error interno del servidor' });
  }
});

export function startCoachServer(preferredPort = PORT) {
  return new Promise(resolve => {
    const onError = err => {
      if (err && err.code === 'EADDRINUSE') {
        console.log(`MAVA#NKP Coach reusing active local server on http://127.0.0.1:${preferredPort}`);
        resolve({ port: preferredPort, reused: true, server: null });
      } else {
        console.error('Server listen error:', err);
        resolve({ port: preferredPort, error: err });
      }
    };
    server.once('error', onError);
    server.listen(preferredPort, () => {
      server.removeListener('error', onError);
      console.log(`MAVA#NKP High-Elo LoL Coach running at http://localhost:${preferredPort}`);
      warmMayhemCatalog().catch(() => {});
      resolve({ port: preferredPort, reused: false, server });
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  startCoachServer(PORT);
}
