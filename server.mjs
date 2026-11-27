// High-Elo LoL Tactical & Mathematical Coach Server (OP.GG MCP + Riot Data Dragon + Gemini AI)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getSummonerBundle, getMatchDetail, getChampionMeta, getDDragonCatalog } from './src/opggClient.mjs';
import { ITEMS_DB, CHAMPIONS_MATH, TACTICAL_PLAYBOOK, ENEMY_ARCHETYPES } from './src/lolMathData.mjs';
import { getCoachConfig, setCoachConfig, askGeminiCoach } from './src/geminiCoach.mjs';
import { getLiveClientSnapshot, importBuildToLolClient, importRunesToLolClient, applySummonerSpellsInChampSelect } from './src/lcuBridge.mjs';
import { evaluateLiveDraft } from './src/liveDraftEngine.mjs';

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
      const catalog = await getDDragonCatalog();
      const snapshot = await getLiveClientSnapshot(catalog);
      let summonerBundle = null;
      try {
        const riotId = url.searchParams.get('riotId') || 'MAVA#NKP';
        const region = url.searchParams.get('region') || 'euw';
        const { gameName, tagLine } = parseRiotId(riotId);
        summonerBundle = await getSummonerBundle(gameName, tagLine, region, false);
      } catch { /* ignore */ }

      let evaluation = null;
      if (snapshot.champSelect) {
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
          inGame: snapshot.inGame
        });
      } else if (snapshot.inGame) {
        evaluation = evaluateLiveDraft({
          position: 'MID',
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
          inGame: snapshot.inGame
        });
      }

      return sendJson(res, 200, { client: snapshot, evaluation });
    }

    // API: Real-Time Draft Iteration & 0-10 Scoring Evaluator
    if (req.method === 'POST' && pathname === '/api/live/evaluate') {
      const body = await readJsonBody(req);
      const catalog = await getDDragonCatalog();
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
      resolve({ port: preferredPort, reused: false, server });
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  startCoachServer(PORT);
}
