// High-Elo Matchup VODs Engine (Twitch Streamer Sync + YouTube Challenger Replays + DDragon Resolver)
import fs from 'node:fs';
import path from 'node:path';
import {
  getDDragonCatalog,
  resolveSpell,
  resolveChampImages,
  fetchOpggWebGamesPage,
  normalizeOpggWebFullGame,
  callOpggTool,
  TIER_ES,
  TIER_COLORS,
  medalUrl,
  divToRoman
} from './opggClient.mjs';
import { getMayhemStaticCatalog } from './aramMayhemEngine.mjs';
import {
  resolveProStreamerProfileBySlug,
  fetchTwitchVodsForChannel,
  matchGameToTwitchVod,
  getCachedStreamerByRiotId,
  toCompactBadge,
  searchTwitchVodCreators,
  normalizeRiotIdKey
} from './streamerProEngine.mjs';
import { computeCarryScore0To100, normalizeRoleCode, scoreToTone } from './profileKpiEngine.mjs';
import { getCacheDir } from './appPaths.mjs';

const CACHE_DIR = getCacheDir();
const BUNDLES_DIR = path.join(CACHE_DIR, 'summoner-bundles');
const SUMMONER_ID_MAP_FILE = path.join(CACHE_DIR, 'summoner-id-map.json');
const YT_DESC_CACHE_FILE = path.join(CACHE_DIR, 'yt-vod-meta-v2.json');
const ABILITIES_CACHE_FILE = path.join(CACHE_DIR, 'champ-abilities-v1.json');

const MATCHUP_MEM_CACHE = new Map();
const TWITCH_CHAMP_CACHE = new Map();
const MATCHUP_CACHE_TTL_MS = 10 * 60 * 1000;

const DDKEY_TO_EN = {
  AurelionSol: 'Aurelion Sol',
  Belveth: "Bel'Veth",
  Chogath: "Cho'Gath",
  DrMundo: 'Dr. Mundo',
  FiddleSticks: 'Fiddlesticks',
  JarvanIV: 'Jarvan IV',
  Kaisa: "Kai'Sa",
  Khazix: "Kha'Zix",
  KogMaw: "Kog'Maw",
  KSante: "K'Sante",
  Leblanc: 'LeBlanc',
  LeeSin: 'Lee Sin',
  MasterYi: 'Master Yi',
  MissFortune: 'Miss Fortune',
  MonkeyKing: 'Wukong',
  Nunu: 'Nunu & Willump',
  RekSai: "Rek'Sai",
  Renata: 'Renata Glasc',
  TahmKench: 'Tahm Kench',
  TwistedFate: 'Twisted Fate',
  Velkoz: "Vel'Koz",
  XinZhao: 'Xin Zhao'
};

const CHAMP_TWITCH_POOL = {
  yasuo: ['komari', 'brohan', 'repobah', 'dzukill', 'caps'],
  yone: ['dzukill', 'brohan', 'tempest', 'caps'],
  akali: ['caps', 'chovy', 'faker', 'showmaker'],
  rengar: ['nattynatt'],
  irelia: ['dzukill', 'tfblade'],
  riven: ['alois_nl'],
  aatrox: ['drututt', 'thebausffs', 'dzukill'],
  camille: ['drututt', 'dzukill'],
  jayce: ['drututt', 'zeus', 'chovy'],
  ksante: ['drututt', 'zeus'],
  fiora: ['drututt', 'tfblade'],
  sion: ['thebausffs'],
  gragas: ['thebausffs', 'sloppywalrusx'],
  viego: ['agurin', 'nattynatt', 'jankos'],
  elise: ['agurin', 'nattynatt'],
  khazix: ['agurin', 'nattynatt'],
  hecarim: ['dantes', 'nattynatt'],
  leesin: ['jankos', 'nattynatt'],
  ahri: ['caps', 'nemesis', 'chovy', 'faker'],
  orianna: ['caps', 'nemesis', 'chovy', 'faker'],
  syndra: ['nemesis', 'caps', 'chovy'],
  azir: ['faker', 'chovy', 'caps'],
  zed: ['onzed'],
  katarina: ['katevolved'],
  draven: ['reptile9lol'],
  jinx: ['reptile9lol', 'doublelift'],
  kaisa: ['reptile9lol', 'doublelift'],
  ezreal: ['reptile9lol', 'doublelift']
};

const ROLE_TWITCH_POOL = {
  TOP: ['drututt', 'thebausffs', 'alois_nl', 'dzukill'],
  JGL: ['nattynatt', 'agurin', 'jankos', 'dantes'],
  MID: ['komari', 'repobah', 'brohan', 'caps', 'nemesis'],
  ADC: ['reptile9lol', 'doublelift'],
  SUP: ['mikyx']
};

function champEnName(entry) {
  if (!entry) return '';
  if (DDKEY_TO_EN[entry.ddKey]) return DDKEY_TO_EN[entry.ddKey];
  return String(entry.ddKey || entry.name || '').replace(/([a-z])([A-Z])/g, '$1 $2');
}

function normToken(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function readJsonDisk(file, fallback = {}) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')) || fallback;
  } catch { /* ignore */ }
  return fallback;
}

function writeJsonDisk(file, obj) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(obj), 'utf8');
  } catch { /* ignore */ }
}

let enMetaCache = null;
async function getEnMetaResolver() {
  const catalog = await getDDragonCatalog();
  if (enMetaCache && enMetaCache.ver === catalog.version) return enMetaCache;

  let runesEn = [];
  try {
    runesEn = await fetch(`https://ddragon.leagueoflegends.com/cdn/${catalog.version}/data/en_US/runesReforged.json`).then(r => r.json());
  } catch { runesEn = []; }

  const runeByName = new Map();
  for (const tree of runesEn || []) {
    const tObj = {
      id: tree.id,
      name: tree.name,
      icon: `https://ddragon.leagueoflegends.com/cdn/img/${tree.icon}`
    };
    runeByName.set(normToken(tree.name), tObj);
    for (const slot of tree.slots || []) {
      for (const r of slot.runes || []) {
        const rObj = {
          id: r.id,
          name: r.name,
          icon: `https://ddragon.leagueoflegends.com/cdn/img/${r.icon}`
        };
        runeByName.set(normToken(r.name), rObj);
      }
    }
  }
  // Spanish + alias helpers for Runes
  for (const [id, rEs] of Object.entries(catalog.runeById || {})) {
    const k = normToken(rEs.name);
    if (k && !runeByName.has(k)) runeByName.set(k, rEs);
  }
  const runeAliases = {
    precisions: 'precision',
    conq: 'conqueror',
    fleet: 'fleetfootwork',
    pta: 'presstheattack',
    hoB: 'hailofblades',
    hob: 'hailofblades',
    firststrike: 'firststrike',
    grasp: 'graspoftheundying',
    aftershock: 'aftershock',
    electrocute: 'electrocute',
    darkharvest: 'darkharvest',
    phase: 'phaserush',
    aery: 'summonaery',
    comet: 'arcanecomet'
  };
  for (const [alias, target] of Object.entries(runeAliases)) {
    const hit = runeByName.get(normToken(target));
    if (hit) runeByName.set(normToken(alias), hit);
  }

  // Prefer 4-digit Summoner's Rift items over 6-digit Arena/Mayhem variants
  const itemByName = new Map();
  const itemSorted = Object.values(catalog.items || {}).sort((a, b) => {
    const aIs4 = String(a.id).length === 4 ? 0 : 1;
    const bIs4 = String(b.id).length === 4 ? 0 : 1;
    if (aIs4 !== bIs4) return aIs4 - bIs4;
    return Number(b.gold || 0) - Number(a.gold || 0);
  });
  for (const it of itemSorted) {
    for (const rawName of [it.nameEn, it.nameEs]) {
      const k = normToken(rawName);
      if (k && !itemByName.has(k)) itemByName.set(k, it);
    }
  }

  const champLookup = new Map();
  for (const ch of catalog.champList || []) {
    champLookup.set(normToken(ch.name), ch);
    champLookup.set(normToken(ch.ddKey), ch);
    champLookup.set(normToken(champEnName(ch)), ch);
  }
  champLookup.set('wukong', catalog.champByName?.monkeyking || champLookup.get('monkeyking'));
  champLookup.set('nunu', catalog.champByName?.nunu || champLookup.get('nunu'));
  champLookup.set('renata', catalog.champByName?.renata || champLookup.get('renata'));

  const spellLookup = {
    flash: 4, destello: 4,
    exhaust: 3, extenuar: 3, extenuacion: 3,
    ignite: 14, prender: 14, ignicion: 14,
    teleport: 12, tp: 12, teleportar: 12, teleportacion: 12,
    ghost: 6, fantasmal: 6, fantasma: 6,
    cleanse: 1, limpiar: 1, purificacion: 1,
    heal: 7, curar: 7, curacion: 7,
    smite: 11, aplastar: 11, castigo: 11,
    barrier: 21, barrera: 21,
    marca: 32, snowball: 32, disporo: 31
  };

  enMetaCache = {
    ver: catalog.version,
    catalog,
    runeByName,
    itemByName,
    champLookup,
    spellLookup
  };
  return enMetaCache;
}

function findChamp(meta, raw) {
  const k = normToken(raw);
  if (!k || k === 'all' || k === 'any' || k === 'todos') return null;
  if (meta.champLookup.has(k)) return meta.champLookup.get(k);
  for (const [ck, ch] of meta.champLookup.entries()) {
    if (ck.startsWith(k) || k.startsWith(ck)) return ch;
  }
  return null;
}

function findItemByName(meta, rawName) {
  const k = normToken(rawName);
  if (!k) return null;
  if (meta.itemByName.has(k)) return meta.itemByName.get(k);
  // Token containment fallback for renamed season variants
  for (const [ik, it] of meta.itemByName.entries()) {
    if (ik.includes(k) || (k.length >= 7 && k.includes(ik))) return it;
  }
  return null;
}

function findRuneByName(meta, rawName) {
  const k = normToken(rawName);
  if (!k) return null;
  if (meta.runeByName.has(k)) return meta.runeByName.get(k);
  for (const [rk, r] of meta.runeByName.entries()) {
    if (rk.includes(k) || (k.length >= 6 && k.includes(rk))) return r;
  }
  return null;
}

const abilitiesMem = new Map();
export async function getChampionAbilities(ddKey, ver) {
  if (!ddKey) return null;
  if (abilitiesMem.has(ddKey)) return abilitiesMem.get(ddKey);
  const disk = readJsonDisk(ABILITIES_CACHE_FILE, {});
  if (disk[ddKey] && disk[ddKey].ver === ver) {
    abilitiesMem.set(ddKey, disk[ddKey]);
    return disk[ddKey];
  }
  try {
    const res = await fetch(`https://ddragon.leagueoflegends.com/cdn/${ver}/data/es_MX/champion/${encodeURIComponent(ddKey)}.json`);
    if (!res.ok) return null;
    const json = await res.json();
    const raw = json?.data?.[ddKey];
    if (!raw) return null;
    const out = {
      ver,
      passive: {
        key: 'P',
        name: raw.passive?.name || 'Pasiva',
        icon: raw.passive?.image?.full ? `https://ddragon.leagueoflegends.com/cdn/${ver}/img/passive/${raw.passive.image.full}` : ''
      },
      spells: ['Q', 'W', 'E', 'R'].map((letter, idx) => {
        const sp = raw.spells?.[idx];
        return {
          key: letter,
          name: sp?.name || letter,
          icon: sp?.image?.full ? `https://ddragon.leagueoflegends.com/cdn/${ver}/img/spell/${sp.image.full}` : ''
        };
      })
    };
    abilitiesMem.set(ddKey, out);
    disk[ddKey] = out;
    writeJsonDisk(ABILITIES_CACHE_FILE, disk);
    return out;
  } catch {
    return null;
  }
}

function formatClockTime(totalSec) {
  const s = Math.max(0, Math.round(Number(totalSec || 0)));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = n => String(n).padStart(2, '0');
  if (h > 0) return `${h}h${pad(m)}m${pad(sec)}s`;
  return `${m}:${pad(sec)}`;
}

function formatTwitchTimeParam(totalSec) {
  const s = Math.max(0, Math.round(Number(totalSec || 0)));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}h${String(m).padStart(2, '0')}m${String(sec).padStart(2, '0')}s`;
}

function parseRelPublishedToTs(str) {
  const raw = String(str || '').toLowerCase().trim();
  const numMatch = raw.match(/(\d+)/);
  const n = numMatch ? Number(numMatch[1]) : 1;
  const now = Date.now();
  if (/hour|hora|\bh\b/.test(raw)) return now - n * 3600_000;
  if (/day|dia|día|\bd\b/.test(raw)) return now - n * 86400_000;
  if (/week|semana|\bw\b/.test(raw)) return now - n * 7 * 86400_000;
  if (/month|mes|\bmo\b/.test(raw)) return now - n * 30 * 86400_000;
  if (/year|año|\by\b/.test(raw)) return now - n * 365 * 86400_000;
  return now - 7 * 86400_000;
}

function formatRelTimeEs(ts) {
  const diffMin = Math.max(1, Math.round((Date.now() - ts) / 60_000));
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `hace ${diffH} h`;
  const diffD = Math.round(diffH / 24);
  if (diffD < 30) return `hace ${diffD} d`;
  return `hace ${Math.max(1, Math.round(diffD / 30))} mes${diffD >= 45 ? 'es' : ''}`;
}

function parseClockToSec(clock) {
  const parts = String(clock || '').trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

function extractMatchupPairFromText(text, meta) {
  const raw = String(text || '');
  const vsM = raw.match(/([A-Za-z'&.\s]{2,22}?)\s+(?:TOP|JGL|JUNGLE|MID|ADC|BOT|SUP|SUPPORT)?\s*vs\.?\s*([A-Za-z'&.\s]{2,22}?)(?:\s*[—\-|(\[]|\s+Patch|\s+Challenger|\s+Master|\s+Grandmaster|$)/i);
  if (!vsM) return { a: null, b: null };
  const stripWords = s => s.replace(/\b(mid|top|jgl|jungle|adc|bot|sup|support|gameplay|replay|guide|educational|challenger|master|grandmaster|kr|euw|na|patch)\b/gi, ' ').trim();
  const aWords = stripWords(vsM[1]).split(/\s+/).slice(-2).join(' ');
  const bWords = stripWords(vsM[2]).split(/\s+/).slice(0, 2).join(' ');
  const a = findChamp(meta, aWords) || findChamp(meta, aWords.split(/\s+/).pop());
  const b = findChamp(meta, bWords) || findChamp(meta, bWords.split(/\s+/)[0]);
  return { a, b };
}

function extractRoleFromText(text) {
  const s = String(text || '');
  if (/\b(mid|middle)\b/i.test(s)) return 'MID';
  if (/\b(top)\b/i.test(s)) return 'TOP';
  if (/\b(jgl|jg|jungle)\b/i.test(s)) return 'JGL';
  if (/\b(adc|bot|bottom)\b/i.test(s)) return 'ADC';
  if (/\b(sup|supp|support)\b/i.test(s)) return 'SUP';
  return 'MID';
}

function parseYouTubeWatchMetadata(videoId, searchCard, html, meta) {
  const pm = html.match(/var ytInitialPlayerResponse = (\{.+?\});<\/script>/);
  const pr = pm ? (() => { try { return JSON.parse(pm[1]); } catch { return null; } })() : null;
  const details = pr?.videoDetails || {};
  const micro = pr?.microformat?.playerMicroformatRenderer || {};
  const title = String(details.title || searchCard.title || '');
  const desc = String(details.shortDescription || '');
  const combined = `${title}\n${desc}`;
  const lengthSec = Number(details.lengthSeconds || searchCard.lengthSec || 0);

  // Skip shorts / ultra-short clips (< 7 mins)
  if (lengthSec > 0 && lengthSec < 420) return null;

  // Matchup pair (POV champ vs enemy champ)
  let { a: povChamp, b: vsChamp } = extractMatchupPairFromText(desc.split('\n').slice(0, 5).join('\n'), meta);
  if (!povChamp || !vsChamp) {
    const fromTitle = extractMatchupPairFromText(title, meta);
    povChamp = povChamp || fromTitle.a;
    vsChamp = vsChamp || fromTitle.b;
  }

  // Tier, Region & LP
  const rankM = combined.match(/\b(KR|EUW|NA|EUNE|TW|BR|JP|LAN|LAS|OCE|TR|RU|CN)\s+(Challenger|Grandmaster|Master|Diamond|Emerald)(?:\s+(\d+)\s*LP)?/i);
  const region = (rankM?.[1] || (/\bKR\b/i.test(combined) ? 'KR' : /\bNA\b/i.test(combined) ? 'NA' : 'EUW')).toUpperCase();
  const tier = (rankM?.[2] || (/challenger/i.test(combined) ? 'CHALLENGER' : /grandmaster/i.test(combined) ? 'GRANDMASTER' : /master/i.test(combined) ? 'MASTER' : 'DIAMOND')).toUpperCase();
  const lp = rankM?.[3] ? Number(rankM[3]) : null;

  // Patch e.g. 26.23 -> 16.23 display style
  const patchM = combined.match(/Patch\s+(\d+)\.(\d+)/i);
  const patch = patchM ? `${patchM[1] === '26' ? '16' : patchM[1]}.${patchM[2]}` : '16.23';

  // KDA & Win/Loss
  const kdaLineM = desc.match(/(\d+)\/(\d+)\/(\d+)\s*(?:\((WIN|LOSS|LOSE|DEFEAT)\))?/i)
    || desc.match(/KDA:\s*(\d+)\/(\d+)\/(\d+)/i);
  const kills = kdaLineM ? Number(kdaLineM[1]) : null;
  const deaths = kdaLineM ? Number(kdaLineM[2]) : null;
  const assists = kdaLineM ? Number(kdaLineM[3]) : null;
  const kdaStr = kdaLineM ? `${kills} / ${deaths} / ${assists}` : 'High Elo';
  const isWin = kdaLineM?.[4]
    ? /WIN/i.test(kdaLineM[4])
    : (/\bWIN\b|\(WIN\)/i.test(desc) ? true : (/\bLOSS\b|\bDEFEAT\b/i.test(desc) ? false : null));

  // Duration, CS, Gold, Damage
  const durM = desc.match(/Duration:\s*(\d+)m\s*(\d+)s/i);
  const durationSec = durM ? (Number(durM[1]) * 60 + Number(durM[2])) : lengthSec;
  const csM = desc.match(/CS:\s*(\d+)\s*\(([\d.]+)\/min\)/i);
  const cs = csM ? Number(csM[1]) : 0;
  const csPerMin = csM ? Number(csM[2]) : 7.8;
  const goldM = desc.match(/Gold:\s*([\d,]+)/i);
  const gold = goldM ? Number(goldM[1].replace(/,/g, '')) : 0;
  const dmgM = desc.match(/Damage to Champions:\s*([\d,]+)/i);
  const damage = dmgM ? Number(dmgM[1].replace(/,/g, '')) : 0;

  // Summoner Spells (explicit "Spells:" OR compact pipe format "Skin: ... | Keystone + Subtree | Spell1 Spell2")
  const pipeParts = (desc.split('\n').find(l => /Skin:/i.test(l) && l.includes('|')) || '').split('|').map(x => x.trim());
  const spellsM = desc.match(/Spells:\s*([^\n|]+)/i);
  const spellsSource = spellsM ? spellsM[1] : (pipeParts[2] || '');
  const spells = [];
  if (spellsSource) {
    for (const word of spellsSource.trim().split(/[\s,/]+/)) {
      const spId = meta.spellLookup[normToken(word)];
      if (spId && !spells.some(x => x.id === spId)) spells.push(resolveSpell(spId));
    }
  }

  // Items
  const buildM = desc.match(/Build:\s*([^\n]+)/i);
  const items = [];
  if (buildM) {
    for (const rawIt of buildM[1].split(',').map(x => x.trim()).filter(Boolean)) {
      const hit = findItemByName(meta, rawIt);
      if (hit) items.push({ id: hit.id, name: hit.nameEs || hit.nameEn, icon: hit.icon });
      if (items.length >= 6) break;
    }
  }

  // Runes (explicit "Runes:" OR compact pipe "Lethal Tempo + Resolve")
  const runesM = desc.match(/Runes:\s*([^\n]+)/i);
  let primaryKeystone = null;
  let secondaryTree = null;
  const fullRunesList = [];
  if (runesM) {
    const segments = runesM[1].split('|');
    if (segments[0]) {
      const pSeg = segments[0].replace(/^[^-]+-\s*/, '');
      for (const rName of pSeg.split(',').map(x => x.trim()).filter(Boolean)) {
        const hit = findRuneByName(meta, rName);
        if (hit) {
          fullRunesList.push(hit);
          if (!primaryKeystone) primaryKeystone = hit;
        }
      }
    }
    if (segments[1]) {
      const sTreeName = segments[1].split('-')[0]?.trim();
      const hitTree = findRuneByName(meta, sTreeName);
      if (hitTree) secondaryTree = hitTree;
      const sRunes = segments[1].replace(/^[^-]+-\s*/, '');
      for (const rName of sRunes.split(',').map(x => x.trim()).filter(Boolean)) {
        const hit = findRuneByName(meta, rName);
        if (hit) fullRunesList.push(hit);
      }
    }
  } else if (pipeParts[1]) {
    const compactRunes = pipeParts[1].split('+').map(x => x.trim()).filter(Boolean);
    if (compactRunes[0]) {
      const kHit = findRuneByName(meta, compactRunes[0]);
      if (kHit) {
        primaryKeystone = kHit;
        fullRunesList.push(kHit);
      }
    }
    if (compactRunes[1]) {
      const sHit = findRuneByName(meta, compactRunes[1]);
      if (sHit) {
        secondaryTree = sHit;
        fullRunesList.push(sHit);
      }
    }
  }

  // Player / Creator identity & Twitch link
  const playedByM = desc.match(/Played by:\s*([^\n]+)/i);
  const opggM = desc.match(/https?:\/\/(?:www\.)?op\.gg\/summoners\/([a-z0-9]+)\/([^\s)\n]+)/i);
  let riotId = playedByM ? playedByM[1].trim() : '';
  let opggRegion = opggM ? opggM[1].toLowerCase() : region.toLowerCase();
  if (!riotId && opggM) {
    try {
      const dec = decodeURIComponent(opggM[2]);
      const lastDash = dec.lastIndexOf('-');
      riotId = lastDash > 0 ? `${dec.slice(0, lastDash)}#${dec.slice(lastDash + 1)}` : dec;
    } catch { /* ignore */ }
  }
  const titleLeadM = title.match(/^\s*([A-Za-z0-9_.\s]{2,20})\s*[-–|]/);
  const twitchLinkM = desc.match(/twitch\.tv\/([a-zA-Z0-9_]+)/i);
  const playerName = riotId
    ? riotId.split('#')[0]
    : (titleLeadM && !/yasuo|yone|akali|mid|top|jungle|adc|support/i.test(titleLeadM[1])
      ? titleLeadM[1].trim()
      : (details.author || searchCard.channel || 'High Elo'));

  const creatorHit = riotId ? getCachedStreamerByRiotId(riotId) : null;
  const displayCreator = creatorHit || (twitchLinkM ? {
    slug: twitchLinkM[1].toLowerCase(),
    name: playerName,
    isPro: false,
    isExPro: false,
    isStreamer: true,
    roleBadge: 'Streamer · YT',
    twitch: twitchLinkM[1].toLowerCase()
  } : null);

  // Quick-jump timestamps from Timeline: section
  const quickEvents = [{ key: 'start', label: '⚔ Inicio', sec: 0, color: '#cbd5e1' }];
  const timelineBlock = desc.split(/Timeline:/i)[1]?.split(/\n\s*\n/)[0] || '';
  const tlLines = timelineBlock.split('\n').map(l => l.trim()).filter(Boolean);
  let fbAdded = false;
  let fdAdded = false;
  let drAdded = false;
  let brAdded = false;
  const timelineEvents = [];
  const povNameLow = povChamp ? champEnName(povChamp).toLowerCase() : '';

  for (const line of tlLines) {
    const lm = line.match(/^(\d{1,2}:\d{2}(?::\d{2})?)\s+(.+)$/);
    if (!lm) continue;
    const sec = parseClockToSec(lm[1]);
    const evtText = lm[2].trim();
    timelineEvents.push({ time: lm[1], sec, text: evtText });
    if (!fbAdded && /first blood/i.test(evtText)) {
      fbAdded = true;
      quickEvents.push({ key: 'fb', label: '🗡 Primera sangre', sec, color: '#fbbf24' });
    } else if (!fdAdded && povNameLow && (evtText.toLowerCase().includes(`kills ${povNameLow}`) || evtText.toLowerCase().includes(`eliminates ${povNameLow}`) || evtText.toLowerCase().includes(`picks off ${povNameLow}`) || evtText.toLowerCase().includes(`takes down ${povNameLow}`))) {
      fdAdded = true;
      quickEvents.push({ key: 'fd', label: '💀 Primera muerte', sec, color: '#f87171' });
    } else if (!drAdded && /dragon/i.test(evtText)) {
      drAdded = true;
      quickEvents.push({ key: 'dragon', label: '🐉 Primer dragón', sec, color: '#60a5fa' });
    } else if (!brAdded && /baron/i.test(evtText)) {
      brAdded = true;
      quickEvents.push({ key: 'baron', label: '👾 Barón', sec, color: '#c084fc' });
    }
  }
  if (durationSec >= 930) quickEvents.push({ key: '15m', label: '🕒 15m', sec: 900, color: '#34d399' });
  if (durationSec >= 1530) quickEvents.push({ key: '25m', label: '🕒 25m', sec: 1500, color: '#94a3b8' });

  // Compute realistic AI Carry Score 0..100
  let carryScore = 72;
  let ringTone = scoreToTone(carryScore, isWin !== false);
  let scoreBreakdown = null;
  if (kills != null) {
    const durMin = Math.max(12, durationSec / 60);
    const sc = computeCarryScore0To100({
      kills,
      deaths: deaths || 0,
      assists: assists || 0,
      kp: 0.55,
      csPerMin,
      damagePerMin: damage ? Math.round(damage / durMin) : 780,
      visionPerMin: 0.7,
      goldPerMin: gold ? Math.round(gold / durMin) : 440,
      turretDamage: 3200,
      objectiveDamage: 4500,
      isWin: isWin !== false,
      role: extractRoleFromText(title + ' ' + desc),
      teamRankFactor: isWin === false ? 0.5 : 0.82
    });
    carryScore = Math.min(100, Math.max(0, Math.round(Number(sc?.carryScore ?? 72))));
    ringTone = sc?.ringTone || scoreToTone(carryScore, carryScore >= 85 && isWin !== false);
    scoreBreakdown = sc?.scoreBreakdown || null;
  }
  const rankBadge = (carryScore >= 86 && isWin !== false) ? 'MVP' : (carryScore >= 80 && isWin === false ? 'ACE' : (tier === 'CHALLENGER' ? 'CHALL' : tier === 'GRANDMASTER' ? 'GM' : 'MAST'));

  const microDateStr = micro.publishDate || micro.uploadDate || '';
  const parsedMicroTs = microDateStr ? Date.parse(microDateStr) : 0;
  const ts = (Number.isFinite(parsedMicroTs) && parsedMicroTs > 0)
    ? parsedMicroTs
    : parseRelPublishedToTs(searchCard.published);
  const role = extractRoleFromText(`${title}\n${desc.split('\n').slice(0, 4).join(' ')}`);

  return {
    id: `yt:${videoId}`,
    provider: 'youtube',
    createdAt: new Date(ts).toISOString(),
    ts,
    relTime: formatRelTimeEs(ts),
    patch,
    server: region,
    role,
    playerChamp: povChamp ? { id: povChamp.id, ddKey: povChamp.ddKey, name: povChamp.name, icon: povChamp.icon } : null,
    enemyChamp: vsChamp ? { id: vsChamp.id, ddKey: vsChamp.ddKey, name: vsChamp.name, icon: vsChamp.icon } : null,
    playerName,
    riotId: riotId || null,
    opggRegion,
    creatorSlug: displayCreator?.slug || null,
    creator: displayCreator,
    tier,
    tierEs: TIER_ES[tier] || tier,
    lp,
    tierImage: medalUrl(tier),
    tierColor: TIER_COLORS[tier] || '#fbbf24',
    isWin,
    kills,
    deaths,
    assists,
    kda: kdaStr,
    cs,
    csPerMin,
    gold,
    damage,
    durationSec,
    durationLabel: formatClockTime(durationSec),
    carryScore,
    ringTone,
    rankBadge,
    scoreBreakdown,
    scoreTone: ringTone,
    spells,
    primaryKeystone,
    secondaryTree,
    fullRunesList,
    items,
    trinket: null,
    videoId,
    offsetSec: 0,
    title,
    channelName: details.author || searchCard.channel || 'YouTube Replay',
    channelAvatar: '',
    watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
    embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`,
    quickEvents,
    timelineEvents: timelineEvents.slice(0, 14),
    participants: null,
    teams: null
  };
}

async function fetchYouTubeMatchupVods(champEntry, vsChampEntry, { mode = 'playing', role = 'ALL' } = {}, meta) {
  const cEn = champEnName(champEntry);
  const vEn = vsChampEntry ? champEnName(vsChampEntry) : '';
  const roleHint = role && role !== 'ALL' ? ` ${role}` : '';

  const queries = vEn
    ? (mode === 'against'
      ? [`${vEn} vs ${cEn}${roleHint} Challenger Replay`, `${vEn} vs ${cEn}${roleHint} Challenger Gameplay`]
      : [`${cEn} vs ${vEn}${roleHint} Challenger Replay`, `${cEn} vs ${vEn}${roleHint} Challenger Gameplay`])
    : [`${cEn}${roleHint} Challenger Replay`, `${cEn}${roleHint} Challenger Gameplay`];

  const searchResults = await Promise.all(queries.map(async (q) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3200);
    try {
      const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
      const html = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9'
        },
        signal: ctrl.signal
      }).then(r => r.text());
      const m = html.match(/var ytInitialData = (\{.+?\});<\/script>/);
      if (!m) return [];
      const data = JSON.parse(m[1]);
      const items = [];
      for (const sec of (data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [])) {
        for (const it of (sec.itemSectionRenderer?.contents || [])) {
          const v = it.videoRenderer;
          if (!v?.videoId) continue;
          const lengthText = v.lengthText?.simpleText || '';
          const lengthSec = lengthText ? parseClockToSec(lengthText) : 0;
          if (lengthSec > 0 && (lengthSec < 420 || lengthSec > 7200)) continue;
          items.push({
            id: v.videoId,
            title: v.title?.runs?.map(r => r.text).join('') || '',
            channel: v.ownerText?.runs?.[0]?.text || '',
            published: v.publishedTimeText?.simpleText || '',
            lengthSec
          });
        }
      }
      return items;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }));

  const seenIds = new Set();
  const candidates = [];
  for (const item of searchResults.flat()) {
    if (seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    candidates.push(item);
  }

  // Score search candidates so full matchup replays & known Challenger channels go first
  const povTarget = mode === 'against' && vsChampEntry ? champEnName(vsChampEntry).toLowerCase() : cEn.toLowerCase();
  candidates.sort((a, b) => {
    const scoreCand = (x) => {
      let sc = 0;
      const t = x.title.toLowerCase();
      if (/challenger replays|domisum|legends/i.test(x.channel)) sc += 35;
      if (t.includes('vs')) sc += 20;
      if (t.startsWith(povTarget) || t.includes(`- ${povTarget}`)) sc += 25;
      if (/patch\s*26\.|challenger|grandmaster/i.test(t)) sc += 15;
      return sc;
    };
    return scoreCand(b) - scoreCand(a);
  });

  const topCands = candidates.slice(0, 12);
  const ytDisk = readJsonDisk(YT_DESC_CACHE_FILE, {});
  let ytDiskDirty = false;
  const now = Date.now();

  const parsed = await Promise.allSettled(
    topCands.map(async (c) => {
      const cached = ytDisk[c.id];
      if (cached && (now - Number(cached.cachedAt || 0)) < 45 * 60_000 && cached.item) {
        return cached.item;
      }
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2600);
      try {
        const html = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(c.id)}`, {
          headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en-US,en;q=0.9' },
          signal: ctrl.signal
        }).then(r => r.text());
        const item = parseYouTubeWatchMetadata(c.id, c, html, meta);
        if (item) {
          ytDisk[c.id] = { cachedAt: Date.now(), item };
          ytDiskDirty = true;
        }
        return item;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    })
  );

  if (ytDiskDirty) {
    // Keep cache compact (last 180 parsed videos)
    const keys = Object.keys(ytDisk);
    if (keys.length > 180) {
      keys.sort((a, b) => (ytDisk[a].cachedAt || 0) - (ytDisk[b].cachedAt || 0))
        .slice(0, keys.length - 180)
        .forEach(k => delete ytDisk[k]);
    }
    writeJsonDisk(YT_DESC_CACHE_FILE, ytDisk);
  }

  const out = [];
  for (const res of parsed) {
    if (res.status !== 'fulfilled' || !res.value) continue;
    const v = res.value;
    if (mode === 'playing') {
      if (vsChampEntry) {
        if (!v.playerChamp || v.playerChamp.id !== champEntry.id) continue;
        if (!v.enemyChamp || v.enemyChamp.id !== vsChampEntry.id) continue;
      } else {
        if (v.playerChamp) {
          if (v.playerChamp.id !== champEntry.id) continue;
        } else {
          // Single-champion gameplay video without "vs": require champ name in title and not opposing POV
          if (!v.title.toLowerCase().includes(champEnName(champEntry).toLowerCase())) continue;
        }
      }
    } else if (mode === 'against') {
      if (!v.enemyChamp || v.enemyChamp.id !== champEntry.id) continue;
      if (vsChampEntry && (!v.playerChamp || v.playerChamp.id !== vsChampEntry.id)) continue;
    }
    if (role !== 'ALL' && v.role !== role) continue;
    out.push(v);
  }
  return out;
}

function buildMatchupVodFromNormalizedMatch(match, povParticipant, enemyParticipant, vodObj, { region = 'EUW', creator = null } = {}) {
  const accMatchTier = creator?.accounts?.find(a => normalizeRiotIdKey(a.riotId) === normalizeRiotIdKey(povParticipant.riotId))?.tier;
  const rankTier = String(accMatchTier || povParticipant.tier || match.averageTier?.split(' ')[0] || 'MASTER').toUpperCase();
  const validTier = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(rankTier)
    ? rankTier
    : 'MASTER';
  const durSec = Number(match.durationSec || 1500);
  const ts = Date.parse(match.createdAt || '') || Date.now();
  const patchRaw = String(match.patch || '16.23').split('.').slice(0, 2).join('.');
  const quickEvents = [{ key: 'start', label: '⚔ Inicio', sec: 0, color: '#cbd5e1' }];
  if (durSec >= 330) quickEvents.push({ key: '5m', label: '🌱 Laning 5m', sec: 300, color: '#fbbf24' });
  if (durSec >= 930) quickEvents.push({ key: '15m', label: '🕒 Mid 15m', sec: 900, color: '#34d399' });
  if (durSec >= 1530) quickEvents.push({ key: '25m', label: '🕒 Late 25m', sec: 1500, color: '#94a3b8' });

  const score = Math.min(100, Math.max(0, Math.round(Number(povParticipant.carryScore ?? match.carryScore ?? 72))));
  const isWinVal = povParticipant.win ?? povParticipant.isWin ?? match.isWin;
  const ringTone = povParticipant.ringTone || scoreToTone(score, score >= 86 && Boolean(isWinVal));
  const rankBadge = povParticipant.rankBadge || (score >= 86 && isWinVal ? 'MVP' : (score >= 80 && !isWinVal ? 'ACE' : ''));
  const goldVal = povParticipant.gold || Math.round((povParticipant.goldPerMin || 400) * Math.max(1, durSec / 60));
  return {
    id: `tw:${vodObj.videoId}:${match.id}`,
    provider: 'twitch',
    createdAt: match.createdAt,
    ts,
    relTime: formatRelTimeEs(ts),
    patch: patchRaw || '16.23',
    server: String(region || match.region || 'EUW').toUpperCase(),
    role: normalizeRoleCode(povParticipant.position || povParticipant.role || match.role || 'MID'),
    playerChamp: povParticipant.champion || match.champion,
    enemyChamp: enemyParticipant?.champion || match.laneOpponent?.champion || null,
    playerName: creator?.name || vodObj.ownerName || povParticipant.gameName || povParticipant.riotId?.split('#')[0] || 'Streamer',
    riotId: povParticipant.riotId || null,
    opggRegion: String(region || 'euw').toLowerCase(),
    creatorSlug: creator?.slug || vodObj.channel || null,
    creator: creator || {
      slug: vodObj.channel,
      name: vodObj.ownerName || vodObj.channel,
      isPro: Boolean(vodObj.isPro),
      isExPro: false,
      isStreamer: !vodObj.isPro,
      roleBadge: vodObj.isPro ? 'Pro' : 'Streamer',
      twitch: vodObj.channel
    },
    tier: validTier,
    tierEs: TIER_ES[validTier] || validTier,
    lp: null,
    tierImage: medalUrl(validTier),
    tierColor: TIER_COLORS[validTier] || '#c084fc',
    isWin: Boolean(isWinVal),
    kills: povParticipant.kills ?? 0,
    deaths: povParticipant.deaths ?? 0,
    assists: povParticipant.assists ?? 0,
    kda: `${povParticipant.kills ?? 0} / ${povParticipant.deaths ?? 0} / ${povParticipant.assists ?? 0}`,
    cs: povParticipant.cs ?? 0,
    csPerMin: povParticipant.csPerMin ?? 0,
    gold: goldVal,
    damage: povParticipant.damage ?? 0,
    durationSec: durSec,
    durationLabel: formatClockTime(durSec),
    carryScore: score,
    ringTone,
    rankBadge,
    scoreBreakdown: povParticipant.scoreBreakdown || null,
    scoreTone: ringTone,
    spells: povParticipant.spells || match.spells || [],
    primaryKeystone: povParticipant.keystone || povParticipant.primaryKeystone || match.runes?.primary || null,
    secondaryTree: povParticipant.subStyle || povParticipant.secondaryStyle || match.runes?.secondary || null,
    fullRunesList: povParticipant.runes?.all || [],
    items: (povParticipant.items || match.items || []).slice(0, 6),
    trinket: povParticipant.trinket || match.trinket || null,
    videoId: vodObj.videoId,
    offsetSec: Number(vodObj.offsetSec || 0),
    title: vodObj.title || `${povParticipant.gameName} VOD`,
    channelName: vodObj.ownerName || vodObj.channel,
    channelAvatar: vodObj.avatarUrl || '',
    watchUrl: vodObj.watchUrl,
    embedUrl: vodObj.embedUrl,
    quickEvents,
    timelineEvents: [],
    opggGameId: match.id,
    participants: match.participants || null,
    teams: match.teams || null
  };
}

function findMatchingPairInMatch(m, champId, vsChampId, mode, roleFilter) {
  const parts = Array.isArray(m.participants) && m.participants.length ? m.participants : (m.compactRoster || []);
  if (!parts.length) return null;
  for (const p of parts) {
    const pChampId = Number(p.champion?.id || 0);
    const pRole = normalizeRoleCode(p.position || p.role || 'MID');
    if (roleFilter !== 'ALL' && pRole !== roleFilter) continue;

    const enemyTeam = parts.filter(e => e.teamKey && p.teamKey && e.teamKey !== p.teamKey);
    const sameRoleEnemy = enemyTeam.find(e => normalizeRoleCode(e.position || e.role) === pRole) || enemyTeam[0] || null;

    if (mode === 'playing') {
      if (pChampId !== champId) continue;
      if (vsChampId && !enemyTeam.some(e => Number(e.champion?.id || 0) === vsChampId)) continue;
      const opp = vsChampId
        ? (enemyTeam.find(e => Number(e.champion?.id || 0) === vsChampId) || sameRoleEnemy)
        : sameRoleEnemy;
      return { pov: p, enemy: opp };
    } else {
      // mode === 'against': POV plays against champId
      if (vsChampId && pChampId !== vsChampId) continue;
      if (!enemyTeam.some(e => Number(e.champion?.id || 0) === champId)) continue;
      const opp = enemyTeam.find(e => Number(e.champion?.id || 0) === champId) || sameRoleEnemy;
      return { pov: p, enemy: opp };
    }
  }
  return null;
}

async function resolveSummonerIdCached(gameName, tagLine, region) {
  const map = readJsonDisk(SUMMONER_ID_MAP_FILE, {});
  const key = `${String(region || 'euw').toLowerCase()}:${normalizeRiotIdKey(`${gameName}#${tagLine}`)}`;
  if (map[key]?.summonerId) return map[key].summonerId;
  try {
    const res = await Promise.race([
      callOpggTool('lol_get_summoner_profile', {
        game_name: gameName,
        tag_line: tagLine,
        region: String(region || 'euw').toLowerCase(),
        desired_output_fields: ['data.summoner.{game_name,tagline,summoner_id,puuid}']
      }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2200))
    ]);
    const sid = res?.data?.summoner?.summoner_id || null;
    if (sid) {
      map[key] = { summonerId: sid, puuid: res.data.summoner.puuid || '', ts: Date.now() };
      writeJsonDisk(SUMMONER_ID_MAP_FILE, map);
    }
    return sid;
  } catch {
    return null;
  }
}

async function getSyncedTwitchCreatorGames(champEntry, role, meta) {
  const cacheHit = TWITCH_CHAMP_CACHE.get(champEntry.ddKey);
  if (cacheHit && (Date.now() - cacheHit.ts) < MATCHUP_CACHE_TTL_MS) {
    return cacheHit.rows;
  }

  const cKey = normToken(champEnName(champEntry));
  const curated = [
    ...(CHAMP_TWITCH_POOL[cKey] || []),
    ...(role !== 'ALL' ? (ROLE_TWITCH_POOL[role] || []) : [])
  ];
  const liveTwitchHits = await searchTwitchVodCreators(`${champEnName(champEntry)} Challenger`, 5).catch(() => []);
  const candidateSlugs = [...new Set([
    ...liveTwitchHits.map(x => x.login),
    ...curated
  ])].slice(0, 4);

  const rows = [];
  if (candidateSlugs.length) {
    const mayhemCat = await getMayhemStaticCatalog().catch(() => ({ itemsById: {} }));
    const mayhemItemsById = mayhemCat?.itemsById || {};

    await Promise.allSettled(
      candidateSlugs.map(async (slug) => {
        const prof = await resolveProStreamerProfileBySlug(slug).catch(() => null);
        if (!prof?.twitch || !prof.accounts?.length) return;
        const twData = await fetchTwitchVodsForChannel(prof.twitch).catch(() => null);
        if (!twData?.vods?.length) return;
        const badge = toCompactBadge(prof);

        await Promise.allSettled(prof.accounts.slice(0, 2).map(async (acc) => {
          const [gn, tl] = String(acc.riotId || '').split('#');
          if (!gn || !tl) return;
          const sid = await resolveSummonerIdCached(gn, tl, acc.regionCode || 'euw');
          if (!sid) return;
          const page = await fetchOpggWebGamesPage(acc.regionCode || 'euw', sid, { limit: 20, gameType: 'SOLORANKED' });
          for (const g of (page?.data || [])) {
            const norm = normalizeOpggWebFullGame(g, acc.riotId, acc.puuid || '', meta.catalog, mayhemItemsById);
            if (!norm) continue;
            const vodObj = matchGameToTwitchVod(norm, twData, prof.twitch, prof.name, prof.isPro);
            if (!vodObj) continue;
            rows.push({ norm, vodObj, server: acc.server || 'EUW', creator: badge, ownerRiotId: acc.riotId });
          }
        }));
      })
    );
  }

  TWITCH_CHAMP_CACHE.set(champEntry.ddKey, { ts: Date.now(), rows });
  return rows;
}

async function fetchTwitchMatchupVods(champEntry, vsChampEntry, { mode = 'playing', role = 'ALL', region = 'ALL' } = {}, meta) {
  const out = [];
  const seenKeys = new Set();

  // Step 1: 0ms Scan of existing cached summoner bundles with pre-matched Twitch VODs
  try {
    if (fs.existsSync(BUNDLES_DIR)) {
      const files = fs.readdirSync(BUNDLES_DIR).filter(f => f.endsWith('.json')).slice(0, 120);
      for (const fname of files) {
        try {
          const parsed = JSON.parse(fs.readFileSync(path.join(BUNDLES_DIR, fname), 'utf8'));
          const b = parsed?.bundle;
          if (!b?.recentMatches?.length) continue;
          const bReg = String(b.summoner?.region || 'EUW').toUpperCase();
          if (region !== 'ALL' && bReg !== region.toUpperCase()) continue;

          for (const m of b.recentMatches) {
            if (!m.vod?.videoId) continue;
            if (!['solo', 'flex'].includes(m.queueKey || 'solo')) continue;
            const pair = findMatchingPairInMatch(m, champEntry.id, vsChampEntry?.id || 0, mode, role);
            if (!pair) continue;

            const dedupKey = `${m.vod.videoId}:${m.id}`;
            if (seenKeys.has(dedupKey)) continue;
            seenKeys.add(dedupKey);

            const cr = pair.pov.creator || getCachedStreamerByRiotId(pair.pov.riotId) || null;
            const vodChanLow = String(m.vod.channel || '').toLowerCase();
            const povChanLow = String(pair.pov.creator?.twitch || '').toLowerCase();
            const bundleOwnerIsVodOwner = Boolean(
              b.summoner?.creatorProfile?.twitch
              && b.summoner.creatorProfile.twitch.toLowerCase() === vodChanLow
            );
            const povIsTargetOfBundle = normalizeRiotIdKey(pair.pov.riotId) === normalizeRiotIdKey(`${b.summoner?.gameName}#${b.summoner?.tagLine}`);
            const povIsVodOwner = Boolean(
              (povChanLow && vodChanLow && povChanLow === vodChanLow)
              || (bundleOwnerIsVodOwner && povIsTargetOfBundle)
            );
            // Strictly require the streamer on camera (VOD owner) to actually play the requested POV champion!
            if (!povIsVodOwner) continue;
            out.push(buildMatchupVodFromNormalizedMatch(m, pair.pov, pair.enemy, m.vod, { region: bReg, creator: cr || b.summoner.creatorProfile }));
            if (out.length >= 16) break;
          }
        } catch { /* ignore broken cache file */ }
        if (out.length >= 16) break;
      }
    }
  } catch { /* ignore */ }

  // Step 2: Live Twitch GQL channel discovery + curated champion OTP pool (per-champ cached 10 min)
  const syncedRows = await getSyncedTwitchCreatorGames(champEntry, role, meta).catch(() => []);
  for (const row of syncedRows) {
    if (region !== 'ALL' && String(row.server || '').toUpperCase() !== region.toUpperCase()) continue;
    const pair = findMatchingPairInMatch(row.norm, champEntry.id, vsChampEntry?.id || 0, mode, role);
    if (!pair) continue;
    const povIsVodOwner = normalizeRiotIdKey(pair.pov.riotId) === normalizeRiotIdKey(row.ownerRiotId || '');
    if (!povIsVodOwner) continue;
    const dedupKey = `${row.vodObj.videoId}:${row.norm.id}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);
    out.push(buildMatchupVodFromNormalizedMatch(row.norm, pair.pov, pair.enemy, row.vodObj, {
      region: row.server,
      creator: row.creator
    }));
  }

  return out;
}

export async function getMatchupVods({
  champion = 'Yasuo',
  vsChampion = '',
  mode = 'playing',
  role = 'ALL',
  region = 'ALL',
  source = 'ALL',
  forceRefresh = false
} = {}) {
  const meta = await getEnMetaResolver();
  const champEntry = findChamp(meta, champion) || meta.champLookup.get('yasuo') || meta.catalog.champList[0];
  const vsChampEntry = findChamp(meta, vsChampion);
  const modeNorm = mode === 'against' ? 'against' : 'playing';
  const roleNorm = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'].includes(String(role || '').toUpperCase())
    ? String(role).toUpperCase()
    : 'ALL';
  const regionNorm = String(region || 'ALL').toUpperCase();
  const cacheKey = `${champEntry.ddKey}:${vsChampEntry?.ddKey || 'ALL'}:${modeNorm}:${roleNorm}:${regionNorm}`;

  if (!forceRefresh) {
    const cached = MATCHUP_MEM_CACHE.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < MATCHUP_CACHE_TTL_MS) {
      return applySourceFilter(cached.payload, source);
    }
  }

  const [abilities, ytVods, twVods] = await Promise.all([
    getChampionAbilities(champEntry.ddKey, meta.ver).catch(() => null),
    fetchYouTubeMatchupVods(champEntry, vsChampEntry, { mode: modeNorm, role: roleNorm }, meta).catch(() => []),
    fetchTwitchMatchupVods(champEntry, vsChampEntry, { mode: modeNorm, role: roleNorm, region: regionNorm }, meta).catch(() => [])
  ]);

  const combined = [...twVods, ...ytVods].filter(v => {
    if (regionNorm !== 'ALL' && String(v.server || '').toUpperCase() !== regionNorm) return false;
    return true;
  });

  // Sort: Twitch recent VODs first, then rich build+KDA VODs sorted by recency & Carry Score
  combined.sort((a, b) => {
    const aRecentTw = a.provider === 'twitch' && (Date.now() - a.ts) < 5 * 86400_000 ? 1 : 0;
    const bRecentTw = b.provider === 'twitch' && (Date.now() - b.ts) < 5 * 86400_000 ? 1 : 0;
    if (aRecentTw !== bRecentTw) return bRecentTw - aRecentTw;
    const aRich = (a.items?.length > 0 && a.kills != null) ? 1 : 0;
    const bRich = (b.items?.length > 0 && b.kills != null) ? 1 : 0;
    if (aRich !== bRich && Math.abs((a.ts || 0) - (b.ts || 0)) < 90 * 86400_000) return bRich - aRich;
    if (Math.abs((a.ts || 0) - (b.ts || 0)) > 6 * 3600_000) return (b.ts || 0) - (a.ts || 0);
    return (b.carryScore || 0) - (a.carryScore || 0);
  });

  const payload = {
    champion: {
      id: champEntry.id,
      ddKey: champEntry.ddKey,
      name: champEntry.name,
      icon: champEntry.icon,
      splash: champEntry.splash,
      abilities
    },
    vsChampion: vsChampEntry ? {
      id: vsChampEntry.id,
      ddKey: vsChampEntry.ddKey,
      name: vsChampEntry.name,
      icon: vsChampEntry.icon
    } : null,
    mode: modeNorm,
    role: roleNorm,
    region: regionNorm,
    totalCount: combined.length,
    twitchCount: combined.filter(v => v.provider === 'twitch').length,
    youtubeCount: combined.filter(v => v.provider === 'youtube').length,
    vods: combined.slice(0, 35)
  };

  MATCHUP_MEM_CACHE.set(cacheKey, { ts: Date.now(), payload });
  return applySourceFilter(payload, source);
}

function applySourceFilter(payload, source = 'ALL') {
  const src = String(source || 'ALL').toLowerCase();
  if (src === 'twitch') {
    return { ...payload, vods: payload.vods.filter(v => v.provider === 'twitch') };
  }
  if (src === 'youtube') {
    return { ...payload, vods: payload.vods.filter(v => v.provider === 'youtube') };
  }
  return payload;
}
