// ARAM: Mayhem Augment Tier Engine (S+ / S / A / B / C / D), Top-3 Builds (Best -> Worst) & OCR Card Matcher
import fs from 'node:fs';
import path from 'node:path';

import { getCacheDir } from './appPaths.mjs';

const CDRAGON_BASE = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global';
const ARAMKIT_BASE = 'https://data.aramkit.com';
const CACHE_DIR = getCacheDir('aram-mayhem');

const TTL_STATIC_MS = 24 * 60 * 60 * 1000;
const TTL_INDEX_MS = 30 * 60 * 1000;
const TTL_CHAMP_MS = 6 * 60 * 60 * 1000;

const memCache = new Map();
const inFlight = new Map();

export const MAYHEM_TIERS = ['S+', 'S', 'A', 'B', 'C', 'D'];
export const TIER_ORDER = { 'S+': 0, S: 1, A: 2, B: 3, C: 4, D: 5 };

const ARCHETYPE_LABELS_ES = {
  crit: 'Crítico Letal',
  bruiser: 'Bruiser / Duelo',
  on_hit: 'Efectos de Impacto (On-Hit)',
  ap: 'AP Explosivo',
  ad: 'AD / Daño Físico',
  lethality: 'Letalidad / Poke',
  tank: 'Tanque Inmortal',
  utility: 'Utilidad / Escudos',
  enchanter: 'Encantador / Curaciones',
  hybrid: 'Híbrido',
  attack_speed: 'Velocidad de Ataque',
  ability_haste: 'Spam de Habilidades'
};

const CONSUMABLE_IDS = new Set([2003, 2031, 2033, 2055, 2138, 2139, 2140, 2051, 2052]);

const OCR_NOISE_COMPACT = new Set([
  'plata', 'oro', 'prismatico', 'prismatica', 'silver', 'gold', 'prismatic',
  'reroll', 'cambiar', 'elegir', 'selecciona', 'seleccionar', 'aumento',
  'aumentos', 'augment', 'augments', 'volveratirar', 'tirar', 'nuevo',
  'mejor', 'bloqueado', 'elegido', 'eligeunaumento', 'eligeun', 'chooseanaugment'
]);

function cdragonAssetUrl(assetPath = '') {
  const rest = String(assetPath || '').replace(/^\/lol-game-data\/assets\//i, '').toLowerCase();
  return rest ? `${CDRAGON_BASE}/default/${rest}` : '';
}

function normalizeText(str = '') {
  const spaced = String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const compact = spaced.replace(/\s+/g, '');
  return { spaced, compact };
}

function mapRarity(raw = '') {
  const r = String(raw || '').toLowerCase();
  if (r.includes('prismatic')) return { rarity: 'Prismatic', rarityEs: 'Prismático' };
  if (r.includes('gold')) return { rarity: 'Gold', rarityEs: 'Oro' };
  return { rarity: 'Silver', rarityEs: 'Plata' };
}

function readDiskCache(key, ttlMs, allowStale = false) {
  const file = path.join(CACHE_DIR, `${key}.json`);
  try {
    if (!fs.existsSync(file)) return null;
    const stat = fs.statSync(file);
    if (!allowStale && Date.now() - stat.mtimeMs > ttlMs) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function writeDiskCache(key, data) {
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(path.join(CACHE_DIR, `${key}.json`), JSON.stringify(data), 'utf8');
  } catch { /* ignore disk write failures */ }
}

async function fetchJsonCached(rawKey, url, ttlMs) {
  const key = rawKey.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const mem = memCache.get(key);
  if (mem && Date.now() - mem.ts < ttlMs) return mem.data;

  const disk = readDiskCache(key, ttlMs, false);
  if (disk) {
    memCache.set(key, { ts: Date.now(), data: disk });
    return disk;
  }

  if (inFlight.has(key)) return inFlight.get(key);

  const task = (async () => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} (${url})`);
      const data = await res.json();
      memCache.set(key, { ts: Date.now(), data });
      writeDiskCache(key, data);
      return data;
    } catch (err) {
      const stale = readDiskCache(key, ttlMs, true);
      if (stale) {
        memCache.set(key, { ts: Date.now() - ttlMs + 60_000, data: stale });
        return stale;
      }
      throw err;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, task);
  return task;
}

/** Load CommunityDragon ARAM Mayhem augments (ES + EN) and full item metadata (including 6-digit Mayhem items). */
export async function getMayhemStaticCatalog() {
  const mem = memCache.get('static_catalog_built');
  if (mem && Date.now() - mem.ts < TTL_STATIC_MS) return mem.data;

  const [augMxRaw, augEsRaw, augEnRaw, itemsMxRaw] = await Promise.all([
    fetchJsonCached('cdragon_aug_mx', `${CDRAGON_BASE}/es_mx/v1/cherry-augments.json`, TTL_STATIC_MS),
    fetchJsonCached('cdragon_aug_es', `${CDRAGON_BASE}/es_es/v1/cherry-augments.json`, TTL_STATIC_MS),
    fetchJsonCached('cdragon_aug_en', `${CDRAGON_BASE}/default/v1/cherry-augments.json`, TTL_STATIC_MS),
    fetchJsonCached('cdragon_items_mx', `${CDRAGON_BASE}/es_mx/v1/items.json`, TTL_STATIC_MS)
  ]);

  const enById = new Map();
  for (const a of Array.isArray(augEnRaw) ? augEnRaw : []) {
    if (a?.id) enById.set(Number(a.id), a);
  }
  const esEsById = new Map();
  for (const a of Array.isArray(augEsRaw) ? augEsRaw : []) {
    if (a?.id) esEsById.set(Number(a.id), a);
  }

  const augmentsById = new Map();
  const augmentsList = [];
  const byCompact = new Map();
  const seenIds = new Set();
  const pushAugEntry = (id, mxObj, esEsObj, enObj) => {
    if (!id || seenIds.has(id)) return;
    seenIds.add(id);
    const nameEs = String(mxObj?.nameTRA || esEsObj?.nameTRA || enObj?.nameTRA || mxObj?.augmentNameId || enObj?.augmentNameId || `Aumento ${id}`).trim();
    const nameEn = String(enObj?.nameTRA || mxObj?.nameTRA || enObj?.augmentNameId || mxObj?.augmentNameId || `Augment ${id}`).trim();
    const nameEsEs = String(esEsObj?.nameTRA || '').trim();
    const { rarity, rarityEs } = mapRarity(mxObj?.rarity || enObj?.rarity);
    const nEs = normalizeText(nameEs);
    const nEn = normalizeText(nameEn);
    const nEsEs = normalizeText(nameEsEs);
    const entry = {
      id,
      apiName: mxObj?.augmentNameId || enObj?.augmentNameId || '',
      nameEs,
      nameEn,
      rarity,
      rarityEs,
      icon: cdragonAssetUrl(mxObj?.augmentLargeIconPath || enObj?.augmentLargeIconPath || mxObj?.augmentSmallIconPath || enObj?.augmentSmallIconPath),
      normSpacedEs: nEs.spaced,
      normCompactEs: nEs.compact,
      normCompactEsEs: nEsEs.compact && nEsEs.compact !== nEs.compact ? nEsEs.compact : '',
      normSpacedEn: nEn.spaced,
      normCompactEn: nEn.compact
    };
    augmentsById.set(id, entry);
    augmentsList.push(entry);
    if (nEs.compact && !byCompact.has(nEs.compact)) byCompact.set(nEs.compact, { aug: entry, matchedLang: 'es' });
    if (entry.normCompactEsEs && !byCompact.has(entry.normCompactEsEs)) byCompact.set(entry.normCompactEsEs, { aug: entry, matchedLang: 'es' });
    if (nEn.compact && !byCompact.has(nEn.compact)) byCompact.set(nEn.compact, { aug: entry, matchedLang: 'en' });
  };

  for (const a of Array.isArray(augMxRaw) ? augMxRaw : []) {
    const id = Number(a?.id || 0);
    if (id) pushAugEntry(id, a, esEsById.get(id), enById.get(id));
  }
  for (const es of Array.isArray(augEsRaw) ? augEsRaw : []) {
    const id = Number(es?.id || 0);
    if (id && !seenIds.has(id)) pushAugEntry(id, null, es, enById.get(id));
  }
  for (const en of Array.isArray(augEnRaw) ? augEnRaw : []) {
    const id = Number(en?.id || 0);
    if (id && !seenIds.has(id)) pushAugEntry(id, null, esEsById.get(id), en);
  }

  const itemsById = new Map();
  for (const it of Array.isArray(itemsMxRaw) ? itemsMxRaw : []) {
    const id = Number(it?.id || 0);
    if (!id) continue;
    itemsById.set(id, {
      id,
      nameEs: String(it.name || `Objeto ${id}`),
      gold: Number(it.priceTotal || 0),
      icon: cdragonAssetUrl(it.iconPath),
      categories: Array.isArray(it.categories) ? it.categories : []
    });
  }

  const built = { augmentsById, augmentsList, byCompact, itemsById };
  memCache.set('static_catalog_built', { ts: Date.now(), data: built });
  return built;
}

/** Load AramKit patch index and per-champion rankings. */
export async function getMayhemIndex() {
  const versions = await fetchJsonCached('aramkit_versions', `${ARAMKIT_BASE}/data/versions.json`, TTL_INDEX_MS);
  const latest = versions?.latest;
  const verObj = (versions?.versions || []).find(v => v.version === latest) || versions?.versions?.[0];
  if (!verObj?.dataPath) throw new Error('AramKit versions index sin dataPath');

  const ranks = await fetchJsonCached(
    `aramkit_ranks_${verObj.version}`,
    `${ARAMKIT_BASE}/${verObj.dataPath}/stats/all/champion-rankings.json`,
    TTL_INDEX_MS
  );

  const byChampId = new Map();
  for (const r of ranks?.rows || []) {
    const id = Number(r?.id || 0);
    if (!id) continue;
    byChampId.set(id, {
      id,
      rank: Number(r.rank || 0),
      tier: String(r.tier || 'B'),
      winRate: Number(r.winRate || 0.5),
      winRatePct: Number((Number(r.winRate || 0.5) * 100).toFixed(1)),
      pickRatePct: Number((Number(r.pickRate || 0) * 100).toFixed(1)),
      sampleCount: Number(r.sampleCount || 0)
    });
  }

  return {
    patch: String(verObj.version || '16.23'),
    dataPath: verObj.dataPath,
    totalMatches: Number(verObj.allMatches || 0),
    byChampId
  };
}

export async function getMayhemRankingSummary(ddragonCatalog) {
  const index = await getMayhemIndex();
  const list = [];
  for (const [id, row] of index.byChampId.entries()) {
    const ch = ddragonCatalog?.champById?.[id];
    list.push({
      ...row,
      name: ch?.name || `Champ ${id}`,
      ddKey: ch?.ddKey || '',
      icon: ch?.icon || ''
    });
  }
  list.sort((a, b) => (a.rank || 999) - (b.rank || 999));
  return {
    patch: index.patch,
    totalMatches: index.totalMatches,
    champions: list
  };
}

function resolveChampionEntry(champInput, ddragonCatalog) {
  if (!champInput) return ddragonCatalog?.champById?.[157] || { id: 157, ddKey: 'Yasuo', name: 'Yasuo', tags: ['Fighter', 'Assassin'], icon: '' };
  const raw = String(champInput).trim();
  const num = Number(raw);
  if (Number.isInteger(num) && num > 0 && ddragonCatalog?.champById?.[num]) {
    return ddragonCatalog.champById[num];
  }
  const clean = raw.split('_').pop().toLowerCase();
  const byName = ddragonCatalog?.champByName?.[clean] || ddragonCatalog?.champByName?.[raw.toLowerCase()];
  if (byName) return byName;

  const norm = clean.replace(/[^a-z0-9]/g, '');
  const list = ddragonCatalog?.champList || [];
  const fuzzy = list.find(c =>
    c.ddKey.toLowerCase().replace(/[^a-z0-9]/g, '') === norm ||
    c.name.toLowerCase().replace(/[^a-z0-9]/g, '') === norm
  );
  return fuzzy || ddragonCatalog?.champById?.[157] || { id: 157, ddKey: 'Yasuo', name: 'Yasuo', tags: ['Fighter', 'Assassin'], icon: '' };
}

function resolveItem(itemId, staticCatalog, ddragonCatalog) {
  const id = Number(itemId || 0);
  if (!id) return null;
  const cd = staticCatalog?.itemsById?.get(id);
  const dd = ddragonCatalog?.items?.[String(id)];
  return {
    id,
    name: cd?.nameEs || dd?.nameEs || dd?.nameEn || `Objeto ${id}`,
    gold: cd?.gold || dd?.gold || 0,
    icon: cd?.icon || dd?.icon || `https://ddragon.leagueoflegends.com/cdn/${ddragonCatalog?.version || '16.23.1'}/img/item/${id}.png`
  };
}

function bayesianWinRate(winRate, games, priorMean = 0.5, priorWeight = 350) {
  const g = Math.max(0, Number(games || 0));
  const wr = Number(winRate || priorMean);
  return (wr * g + priorMean * priorWeight) / (g + priorWeight);
}

/** Compute S+ / S / A / B / C / D tier for every augment on this champion. */
function buildChampionAugmentTiers(rawAugments, champWinRate, staticCatalog) {
  const list = Array.isArray(rawAugments) ? rawAugments : [];
  const sItems = list.filter(a => String(a?.tier || '').toUpperCase() === 'S');
  const sPlusRankCutoff = Math.max(3, Math.ceil(sItems.length * 0.4));

  const graded = [];
  for (const a of list) {
    const id = Number(a?.id || 0);
    const meta = staticCatalog.augmentsById.get(id);
    if (!id || !meta) continue;

    const baseTier = String(a.tier || 'C').toUpperCase();
    const rank = Number(a.rank || 999);
    const winRate = Number(a.winRate || 0.5);
    const games = Number(a.sampleCount || 0);
    const pickRate = Number(a.pickRate || 0);

    let tier = ['S', 'A', 'B', 'C', 'D'].includes(baseTier) ? baseTier : 'C';
    if (tier === 'S' && (rank <= sPlusRankCutoff || (winRate - champWinRate) >= 0.055)) {
      tier = 'S+';
    }

    const tierIdx = TIER_ORDER[tier] ?? 4;
    const wrBonus = Math.max(0, Math.min(14, (winRate - 0.44) * 45));
    const score = Math.max(5, Math.min(99, Math.round((5 - tierIdx) * 16 + wrBonus + 6)));

    graded.push({
      id,
      nameEs: meta.nameEs,
      nameEn: meta.nameEn,
      normCompactEs: meta.normCompactEs,
      normCompactEsEs: meta.normCompactEsEs,
      normCompactEn: meta.normCompactEn,
      rarity: meta.rarity,
      rarityEs: meta.rarityEs,
      icon: meta.icon,
      tier,
      tierOrder: tierIdx,
      rank,
      score,
      winRate,
      winRatePct: Number((winRate * 100).toFixed(1)),
      pickRatePct: Number((pickRate * 100).toFixed(1)),
      games,
      availableStages: Array.isArray(a.availableStages) ? a.availableStages : [1, 2, 3, 4]
    });
  }

  graded.sort((a, b) => a.tierOrder - b.tierOrder || a.rank - b.rank || b.winRate - a.winRate);
  return graded;
}

function pickDistinctTop3Builds(rawDetails, champ, champWinRate, staticCatalog, ddragonCatalog) {
  const candidates = [];
  const seenCoreKey = new Set();

  const archGroups = [
    ...(rawDetails?.builds?.filtered?.archetypes || []),
    ...(rawDetails?.builds?.unfiltered?.archetypes || [])
  ];

  for (const arch of archGroups) {
    const archKey = String(arch?.key || 'standard').toLowerCase();
    for (const prof of arch?.profiles || []) {
      const route = prof?.routes?.[0];
      const purchaseIds = (route?.purchaseOrder || prof?.itemSet || []).map(x => Number(x?.id || x)).filter(id => id > 0);
      if (purchaseIds.length < 2) continue;

      const coreSig = [...purchaseIds].sort((a, b) => a - b).join('-');
      if (seenCoreKey.has(coreSig)) continue;
      seenCoreKey.add(coreSig);

      const games = Number(route?.sampleCount || prof?.sampleCount || 0);
      const winRate = Number(route?.winRate || prof?.winRate || champWinRate);
      const pickRate = Number(prof?.pickRate || 0);
      const bayesWr = bayesianWinRate(winRate, games, champWinRate, 350);

      candidates.push({
        archKey,
        archLabel: ARCHETYPE_LABELS_ES[archKey] || archKey.toUpperCase(),
        games,
        winRate,
        pickRate,
        bayesWr,
        route,
        purchaseIds
      });
    }
  }

  const validPool = candidates.filter(c => c.games >= 100);
  const pool = validPool.length >= 3 ? validPool : candidates;
  pool.sort((a, b) => b.bayesWr - a.bayesWr || b.winRate - a.winRate || b.games - a.games);

  const selected = [];
  const usedArchs = new Set();

  // Pass 1: Best profile per distinct archetype
  for (const c of pool) {
    if (selected.length >= 3) break;
    if (!usedArchs.has(c.archKey)) {
      usedArchs.add(c.archKey);
      selected.push(c);
    }
  }

  // Pass 2: Distinct core items (<= 1 overlap, then <= 2 overlap)
  for (const maxOverlap of [1, 2, 3]) {
    if (selected.length >= 3) break;
    for (const c of pool) {
      if (selected.length >= 3) break;
      if (selected.includes(c)) continue;
      const cSet = new Set(c.purchaseIds);
      const tooSimilar = selected.some(s => s.purchaseIds.filter(id => cSet.has(id)).length > maxOverlap);
      if (!tooSimilar) selected.push(c);
    }
  }

  // Pass 3: Fallback synthesis from slot items if a champ has <3 profiles in data
  if (selected.length < 3) {
    const slots = rawDetails?.items?.filtered?.slots || rawDetails?.items?.unfiltered?.slots || {};
    const slotIds = [1, 2, 3, 4, 5, 6].map(n =>
      (slots[String(n)] || []).map(x => Number(x?.item?.id || x?.id || 0)).filter(id => id > 0)
    );
    let idx = selected.length;
    while (selected.length < 3) {
      const pick = slotIds.map(arr => arr[Math.min(idx, Math.max(0, arr.length - 1))] || arr[0]).filter(Boolean);
      const uniq = [...new Set(pick)].slice(0, 3);
      if (uniq.length < 2) break;
      selected.push({
        archKey: `alt_${idx + 1}`,
        archLabel: idx === 0 ? 'Estándar Meta' : idx === 1 ? 'Alternativa Situacional' : 'Variante Off-Meta',
        games: 150,
        winRate: Math.max(0.45, champWinRate - idx * 0.025),
        pickRate: 0.05,
        bayesWr: Math.max(0.45, champWinRate - idx * 0.025),
        route: null,
        purchaseIds: uniq
      });
      idx++;
    }
  }

  // Strict Best -> Worst ordering
  selected.sort((a, b) => b.bayesWr - a.bayesWr || b.winRate - a.winRate || b.games - a.games);

  const slotsFallback = rawDetails?.items?.filtered?.slots || {};
  const globalLaterPool = [4, 5, 6].flatMap(n =>
    (slotsFallback[String(n)] || []).map(x => Number(x?.item?.id || 0)).filter(id => id > 0 && !CONSUMABLE_IDS.has(id))
  );

  const RANK_LABELS = ['#1 MEJOR BUILD', '#2 ALTERNATIVA', '#3 3.ª OPCIÓN'];

  return selected.slice(0, 3).map((b, idx) => {
    const route = b.route || {};
    const starterEntry = (route.starters || [])[0];
    const starters = (starterEntry?.items || [])
      .map(x => resolveItem(Number(x?.id || x), staticCatalog, ddragonCatalog))
      .filter(Boolean);

    const bootsRows = Array.isArray(route.boots) ? route.boots : [];
    const topBootRow = bootsRows[0];
    const bootsSkipped = Boolean(topBootRow && Number(topBootRow?.item?.id || 0) === 0 && Number(topBootRow?.pickRate || 0) >= 0.5);
    const bestBootObj = bootsRows.find(br => Number(br?.item?.id || 0) > 0);
    const boots = bestBootObj ? resolveItem(bestBootObj.item.id, staticCatalog, ddragonCatalog) : null;

    const coreItems = b.purchaseIds.map(id => resolveItem(id, staticCatalog, ddragonCatalog)).filter(Boolean);
    const usedIds = new Set(coreItems.map(it => it.id));
    if (boots) usedIds.add(boots.id);

    const laterCandidates = [...(route.laterItems || [])]
      .filter(li => {
        const id = Number(li?.item?.id || 0);
        return id > 0 && !CONSUMABLE_IDS.has(id) && !usedIds.has(id);
      })
      .sort((a, c) => {
        const aOk = Number(a.sampleCount || 0) >= 100 ? 1 : 0;
        const cOk = Number(c.sampleCount || 0) >= 100 ? 1 : 0;
        if (aOk !== cOk) return cOk - aOk;
        return Number(c.sampleCount || 0) - Number(a.sampleCount || 0);
      })
      .map(li => Number(li.item.id));

    for (const gid of globalLaterPool) {
      if (!usedIds.has(gid) && !laterCandidates.includes(gid)) laterCandidates.push(gid);
    }

    const resolvedLater = [];
    for (const lid of laterCandidates) {
      if (usedIds.has(lid)) continue;
      const item = resolveItem(lid, staticCatalog, ddragonCatalog);
      if (item) {
        usedIds.add(lid);
        resolvedLater.push(item);
      }
    }

    const fullItems = [];
    if (boots && !bootsSkipped) fullItems.push({ ...boots, isBoots: true });
    for (const ci of coreItems) {
      if (fullItems.length < 6) fullItems.push(ci);
    }
    for (const li of resolvedLater) {
      if (fullItems.length < 6) fullItems.push(li);
    }

    const situationalItems = resolvedLater.slice(Math.max(0, 6 - (coreItems.length + (boots && !bootsSkipped ? 1 : 0)))).slice(0, 3);

    const rank = idx + 1;
    const tier = idx === 0 ? 'S+' : idx === 1 ? 'S' : (b.winRate >= 0.52 ? 'A' : 'B');
    const singleItemSet = buildMayhemSingleItemSet(champ, {
      rank,
      rankLabel: RANK_LABELS[idx],
      archLabel: b.archLabel,
      winRatePct: Number((b.winRate * 100).toFixed(1)),
      starters,
      boots,
      coreItems,
      fullItems,
      situationalItems
    });

    return {
      rank,
      rankLabel: RANK_LABELS[idx],
      tier,
      archetypeKey: b.archKey,
      archetypeLabel: b.archLabel,
      winRate: b.winRate,
      winRatePct: Number((b.winRate * 100).toFixed(1)),
      pickRatePct: Number((b.pickRate * 100).toFixed(1)),
      games: b.games,
      bootsSkipped,
      starters,
      boots,
      coreItems,
      fullItems,
      situationalItems,
      itemSetJson: singleItemSet
    };
  });
}

function buildMayhemSingleItemSet(champ, b) {
  const toEntries = arr => (arr || []).filter(Boolean).map(it => ({ id: String(it.id), count: 1 }));
  const blocks = [];
  if (b.starters?.length) {
    blocks.push({ type: 'Compra Inicial (ARAM Mayhem)', items: toEntries(b.starters) });
  }
  blocks.push({
    type: `${b.rankLabel} · ${b.archLabel} (${b.winRatePct}% WR)`,
    items: toEntries(b.fullItems)
  });
  if (b.situationalItems?.length) {
    blocks.push({ type: 'Situacionales', items: toEntries(b.situationalItems) });
  }
  return {
    uidSuffix: `mayhem-${b.rank}`,
    title: `[MAVA MAYHEM] ${champ.name} · #${b.rank} ${b.archLabel}`,
    associatedChampions: [champ.id],
    associatedMaps: [],
    map: 'any',
    blocks
  };
}

function buildMayhemCombinedItemSet(champ, builds) {
  const toEntries = arr => (arr || []).filter(Boolean).map(it => ({ id: String(it.id), count: 1 }));
  const blocks = [];
  if (builds[0]?.starters?.length) {
    blocks.push({ type: 'Compra Inicial Recomendada', items: toEntries(builds[0].starters) });
  }
  for (const b of builds) {
    blocks.push({
      type: `${b.rankLabel} · ${b.archetypeLabel} (${b.winRatePct}% WR)`,
      items: toEntries(b.fullItems)
    });
  }
  return {
    uidSuffix: 'mayhem',
    title: `[MAVA MAYHEM] ${champ.name} · Top 3 Builds (Mejor → Peor)`,
    associatedChampions: [champ.id],
    associatedMaps: [],
    map: 'any',
    blocks
  };
}

function buildOfflineMayhemFallback(champ, staticCatalog, ddragonCatalog) {
  const tags = champ?.tags || [];
  const isMage = tags.includes('Mage') || tags.includes('Support');
  const isTank = tags.includes('Tank');
  const augments = staticCatalog.augmentsList.slice(0, 60).map((a, idx) => {
    const tier = idx < 4 ? 'S+' : idx < 12 ? 'S' : idx < 26 ? 'A' : idx < 42 ? 'B' : idx < 52 ? 'C' : 'D';
    return {
      ...a,
      tier,
      tierOrder: TIER_ORDER[tier],
      rank: idx + 1,
      score: Math.max(15, 96 - idx),
      winRate: 0.56 - idx * 0.003,
      winRatePct: Number(((0.56 - idx * 0.003) * 100).toFixed(1)),
      pickRatePct: 8.0,
      games: 1000,
      availableStages: [1, 2, 3, 4]
    };
  });

  const presetIds = isTank
    ? [[3084, 3068, 3075, 3065, 3143, 3047], [2502, 3068, 3193, 3075, 3111, 3065], [6665, 3084, 3110, 3190, 3047, 3065]]
    : isMage
      ? [[6655, 3089, 3135, 4645, 3157, 3020], [6653, 3116, 4633, 3135, 3089, 3020], [3115, 3089, 3135, 3157, 4645, 3020]]
      : [[3153, 3031, 6673, 3036, 6333, 3006], [3078, 3053, 6333, 3065, 3071, 3111], [6672, 3124, 3091, 3153, 3036, 3006]];

  const builds = presetIds.map((ids, idx) => {
    const fullItems = ids.map(id => resolveItem(id, staticCatalog, ddragonCatalog)).filter(Boolean);
    const rank = idx + 1;
    const winRatePct = Number((58.5 - idx * 3.1).toFixed(1));
    const b = {
      rank,
      rankLabel: ['#1 MEJOR BUILD', '#2 ALTERNATIVA', '#3 3.ª OPCIÓN'][idx],
      tier: idx === 0 ? 'S+' : idx === 1 ? 'S' : 'A',
      archetypeKey: isTank ? 'tank' : isMage ? 'ap' : ['crit', 'bruiser', 'on_hit'][idx],
      archetypeLabel: isTank ? 'Tanque Inmortal' : isMage ? 'AP Explosivo' : ['Crítico Letal', 'Bruiser / Duelo', 'On-Hit'][idx],
      winRate: winRatePct / 100,
      winRatePct,
      pickRatePct: Number((22 - idx * 6).toFixed(1)),
      games: 1200 - idx * 300,
      bootsSkipped: false,
      starters: [],
      boots: fullItems[fullItems.length - 1] || null,
      coreItems: fullItems.slice(0, 3),
      fullItems,
      situationalItems: []
    };
    return { ...b, itemSetJson: buildMayhemSingleItemSet(champ, b) };
  });

  return {
    patch: '16.23',
    source: 'offline-fallback',
    totalMatches: 0,
    champion: {
      id: champ.id,
      name: champ.name,
      ddKey: champ.ddKey,
      icon: champ.icon,
      tier: 'A',
      rank: 0,
      winRate: 0.5,
      winRatePct: 50.0,
      pickRatePct: 0,
      games: 0
    },
    augments,
    combos: [],
    builds,
    combinedItemSet: buildMayhemCombinedItemSet(champ, builds)
  };
}

/** Full ARAM Mayhem Guide for a champion: Tier List (S+..D) + Top 3 Builds (Best -> Worst) + Combos. */
export async function getMayhemChampionGuide(champInput, ddragonCatalog) {
  const champ = resolveChampionEntry(champInput, ddragonCatalog);
  const staticCatalog = await getMayhemStaticCatalog();

  const memKey = `guide_built_${champ.id}`;
  const mem = memCache.get(memKey);
  if (mem && Date.now() - mem.ts < TTL_CHAMP_MS) return mem.data;

  try {
    const index = await getMayhemIndex();
    const rawDetails = await fetchJsonCached(
      `aramkit_champ_${index.patch}_${champ.id}`,
      `${ARAMKIT_BASE}/${index.dataPath}/stats/all/champion-details/${champ.id}.json`,
      TTL_CHAMP_MS
    );

    const row = index.byChampId.get(champ.id);
    const champStats = rawDetails?.champion?.stats || {};
    const champWinRate = Number(champStats.winRate || row?.winRate || 0.5);
    const augments = buildChampionAugmentTiers(rawDetails?.augments?.all, champWinRate, staticCatalog);
    const builds = pickDistinctTop3Builds(rawDetails, champ, champWinRate, staticCatalog, ddragonCatalog);

    const augById = new Map(augments.map(a => [a.id, a]));
    const augByCompact = new Map();
    for (const a of augments) {
      if (a.normCompactEs && !augByCompact.has(a.normCompactEs)) augByCompact.set(a.normCompactEs, { aug: a, matchedLang: 'es' });
      if (a.normCompactEsEs && !augByCompact.has(a.normCompactEsEs)) augByCompact.set(a.normCompactEsEs, { aug: a, matchedLang: 'es' });
      if (a.normCompactEn && !augByCompact.has(a.normCompactEn)) augByCompact.set(a.normCompactEn, { aug: a, matchedLang: 'en' });
    }
    const combos = (rawDetails?.augmentCombinations || []).slice(0, 8).map(c => ({
      rank: Number(c.rank || 0),
      winRatePct: Number((Number(c.winRate || 0) * 100).toFixed(1)),
      games: Number(c.sampleCount || 0),
      augments: (c.augmentIds || []).map(id => augById.get(Number(id)) || staticCatalog.augmentsById.get(Number(id))).filter(Boolean)
    })).filter(c => c.augments.length >= 2);

    const guide = {
      patch: index.patch,
      source: 'aramkit-live',
      totalMatches: index.totalMatches,
      champion: {
        id: champ.id,
        name: champ.name,
        ddKey: champ.ddKey,
        icon: champ.icon,
        tags: champ.tags || [],
        tier: String(rawDetails?.champion?.tier || row?.tier || 'A'),
        rank: Number(rawDetails?.champion?.rank || row?.rank || 0),
        winRate: champWinRate,
        winRatePct: Number((champWinRate * 100).toFixed(1)),
        pickRatePct: Number((Number(champStats.pickRate || row?.pickRatePct / 100 || 0) * 100).toFixed(1)),
        games: Number(champStats.sampleCount || row?.sampleCount || 0)
      },
      augments,
      augById,
      augByCompact,
      combos,
      builds,
      combinedItemSet: buildMayhemCombinedItemSet(champ, builds)
    };

    memCache.set(memKey, { ts: Date.now(), data: guide });
    return guide;
  } catch (err) {
    console.warn(`Mayhem guide fallback for ${champ.name}:`, err.message);
    return buildOfflineMayhemFallback(champ, staticCatalog, ddragonCatalog);
  }
}

let _levDp = new Int32Array(256);

function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  if (n + 1 > _levDp.length) _levDp = new Int32Array(n + 32);
  const dp = _levDp;
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] = ca === b.charCodeAt(j - 1)
        ? prev
        : 1 + (prev < dp[j] ? (prev < dp[j - 1] ? prev : dp[j - 1]) : (dp[j] < dp[j - 1] ? dp[j] : dp[j - 1]));
      prev = tmp;
    }
  }
  return dp[n];
}

function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (Math.abs(a.length - b.length) > Math.ceil(maxLen * 0.35)) return 0;
  return 1 - levenshtein(a, b) / maxLen;
}

function ocrConfusionCompact(str = '') {
  return String(str || '')
    .replace(/0/g, 'o')
    .replace(/1/g, 'l')
    .replace(/5/g, 's');
}

function scoreAugmentPair(compactQuery, compactTarget) {
  if (!compactQuery || !compactTarget) return 0;
  if (compactQuery === compactTarget) return 1.0;
  let best = similarity(compactQuery, compactTarget);
  const qOcr = ocrConfusionCompact(compactQuery);
  const tOcr = ocrConfusionCompact(compactTarget);
  if (qOcr === tOcr) best = Math.max(best, 0.96);
  else best = Math.max(best, similarity(qOcr, tOcr) * 0.98);
  if (compactQuery.length >= 6) {
    if (compactTarget.includes(compactQuery) || compactQuery.includes(compactTarget)) {
      const ratio = Math.min(compactQuery.length, compactTarget.length) / Math.max(compactQuery.length, compactTarget.length);
      best = Math.max(best, 0.72 + ratio * 0.25);
    }
  }
  return best;
}

function scoreAugmentMatch(compactQuery, augEntry) {
  if (!compactQuery || compactQuery.length < 3) return { score: 0, matchedLang: 'es' };
  const es = augEntry.normCompactEs || normalizeText(augEntry.nameEs).compact;
  const esEs = augEntry.normCompactEsEs || '';
  const en = augEntry.normCompactEn || normalizeText(augEntry.nameEn).compact;
  const sEs = Math.max(scoreAugmentPair(compactQuery, es), esEs ? scoreAugmentPair(compactQuery, esEs) : 0);
  const sEn = scoreAugmentPair(compactQuery, en);
  if (sEn > sEs) return { score: sEn, matchedLang: 'en' };
  return { score: sEs, matchedLang: 'es' };
}

function gradeFallbackStaticAugment(staticAug, champTags = []) {
  const tags = Array.isArray(champTags) ? champTags : [];
  const txt = `${staticAug.nameEn} ${staticAug.nameEs}`.toLowerCase();
  const isMage = tags.includes('Mage') || tags.includes('Support');
  const isAdc = tags.includes('Marksman');
  const isTank = tags.includes('Tank');
  let bonus = 0;
  if (isMage && /ap|witch|spell|magic|ability|eureka|phenom|burn|haste/.test(txt)) bonus += 8;
  if (isAdc && /crit|attack|hit|scoped|symphony|dual|typhoon|tap|lightning/.test(txt)) bonus += 8;
  if (isTank && /tank|health|armor|heart|goliath|colossus|radiant|immortal|resist/.test(txt)) bonus += 8;
  if (/gauntlet|executioner|goliath|eureka|omnivamp|raidboss|madscientist|earthwake/.test(txt.replace(/\s+/g, ''))) bonus += 6;
  const rarBase = staticAug.rarity === 'Prismatic' ? 76 : (staticAug.rarity === 'Gold' ? 68 : 58);
  const score = Math.max(30, Math.min(92, rarBase + bonus));
  const tier = score >= 82 ? 'S' : score >= 68 ? 'A' : score >= 54 ? 'B' : 'C';
  return {
    ...staticAug,
    tier,
    tierOrder: TIER_ORDER[tier] ?? 2,
    rank: null,
    score,
    winRate: 0.515 + bonus * 0.004,
    winRatePct: Number((51.5 + bonus * 0.4).toFixed(1)),
    pickRatePct: 0,
    games: 0
  };
}

function cardSlotOf(fx) {
  if (fx < 0.39) return 0;
  if (fx <= 0.61) return 1;
  return 2;
}

function recommendationTagFor(card, isBest) {
  if (isBest) return '★ MEJOR ELECCIÓN';
  if (card.tier === 'S+' || card.tier === 'S') return 'MUY BUENA';
  if (card.tier === 'A' || card.tier === 'B') return 'VIABLE';
  return '🎲 REROLL / EVITAR';
}

/** Fuzzy-match OCR phrases to 1-3 offered augment cards and enrich with champion tiers (Guide + 600-augment CDragon EN/ES catalog). */
export function matchMayhemAugmentCards(phrases = [], guide, staticCatalog = null) {
  const guideAugs = Array.isArray(guide?.augments) ? guide.augments : [];
  const staticAugs = Array.isArray(staticCatalog?.augmentsList) ? staticCatalog.augmentsList : [];
  if (!Array.isArray(phrases) || !phrases.length || (!guideAugs.length && !staticAugs.length)) return [];

  const cleanPhrases = phrases
    .map(p => {
      const { spaced, compact } = normalizeText(p?.text || '');
      return {
        text: String(p?.text || '').trim(),
        spaced,
        compact,
        fx: Number(p?.fx ?? 0.5),
        fy: Number(p?.fy ?? 0.415)
      };
    })
    .filter(p => p.compact.length >= 3 && p.fx >= 0.12 && p.fx <= 0.88 && !OCR_NOISE_COMPACT.has(p.compact));

  // Build single-line + two-line merged candidates per card column (e.g., wrapped 2-line titles)
  const candidates = cleanPhrases.map(p => ({ ...p, weight: 1 }));
  for (let i = 0; i < cleanPhrases.length; i++) {
    for (let j = 0; j < cleanPhrases.length; j++) {
      if (i === j) continue;
      const a = cleanPhrases[i];
      const b = cleanPhrases[j];
      if (Math.abs(a.fx - b.fx) < 0.08 && b.fy > a.fy && (b.fy - a.fy) < 0.09) {
        candidates.push({
          text: `${a.text} ${b.text}`,
          spaced: `${a.spaced} ${b.spaced}`,
          compact: `${a.compact}${b.compact}`,
          fx: (a.fx + b.fx) / 2,
          fy: (a.fy + b.fy) / 2,
          weight: 1.03
        });
      }
    }
  }

  const guideById = guide?.augById instanceof Map ? guide.augById : new Map(guideAugs.map(a => [a.id, a]));
  const guideByCompact = guide?.augByCompact instanceof Map ? guide.augByCompact : null;
  const staticByCompact = staticCatalog?.byCompact instanceof Map ? staticCatalog.byCompact : null;
  const extraStaticAugs = staticAugs.filter(a => !guideById.has(a.id));
  const champTags = guide?.champion?.tags || [];

  const slotBest = new Map();
  for (const cand of candidates) {
    const minConf = cand.compact.length === 3 ? 1.0 : cand.compact.length === 4 ? 0.85 : 0.77;
    let bestAug = null;
    let bestConf = 0;
    let bestLang = 'es';

    // O(1) exact compact lookup before running fuzzy Levenshtein scans
    const exactGuide = guideByCompact?.get(cand.compact);
    if (exactGuide) {
      bestAug = exactGuide.aug;
      bestConf = 1.0;
      bestLang = exactGuide.matchedLang;
    } else if (staticByCompact) {
      const exactStatic = staticByCompact.get(cand.compact);
      if (exactStatic) {
        const mapped = guideById.get(exactStatic.aug.id);
        bestAug = mapped || gradeFallbackStaticAugment(exactStatic.aug, champTags);
        bestConf = 1.0;
        bestLang = exactStatic.matchedLang;
      }
    }

    if (bestConf < 1.0) {
      for (const aug of guideAugs) {
        const m = scoreAugmentMatch(cand.compact, aug);
        if (m.score >= minConf && m.score > bestConf) {
          bestConf = m.score;
          bestAug = aug;
          bestLang = m.matchedLang;
        }
      }

      // Check remaining CDragon EN/ES catalog (covers all ~600 Cherry/Mayhem augments even if absent from champion subset)
      if (bestConf < 0.94 && extraStaticAugs.length) {
        for (const sAug of extraStaticAugs) {
          const m = scoreAugmentMatch(cand.compact, sAug);
          if (m.score >= Math.max(minConf, 0.82) && m.score > bestConf) {
            bestConf = m.score;
            bestAug = gradeFallbackStaticAugment(sAug, champTags);
            bestLang = m.matchedLang;
          }
        }
      }
    }
    if (!bestAug) continue;

    const weightedConf = bestConf * cand.weight;
    const slot = cardSlotOf(cand.fx);
    const prev = slotBest.get(slot);
    if (!prev || weightedConf > prev.weightedConf) {
      slotBest.set(slot, {
        ...bestAug,
        matchedLang: bestLang,
        fx: cand.fx,
        fy: cand.fy,
        slot,
        confidence: Number(Math.min(1, bestConf).toFixed(2)),
        weightedConf
      });
    }
  }

  // Deduplicate same augment matched twice across neighboring slots
  const byAugId = new Map();
  for (const hit of slotBest.values()) {
    const prev = byAugId.get(hit.id);
    if (!prev || hit.weightedConf > prev.weightedConf) byAugId.set(hit.id, hit);
  }

  const cards = [...byAugId.values()].sort((a, b) => a.fx - b.fx);
  if (!cards.length) return [];

  let bestScore = -1;
  let bestId = null;
  for (const c of cards) {
    if (c.score > bestScore) {
      bestScore = c.score;
      bestId = c.id;
    }
  }

  return cards.map(c => {
    const isBestChoice = cards.length >= 2 && c.id === bestId;
    return {
      id: c.id,
      nameEs: c.nameEs,
      nameEn: c.nameEn,
      displayName: c.matchedLang === 'en' ? c.nameEn : c.nameEs,
      matchedLang: c.matchedLang || 'es',
      rarity: c.rarity,
      rarityEs: c.rarityEs,
      icon: c.icon,
      tier: c.tier,
      tierOrder: c.tierOrder,
      rank: c.rank,
      score: c.score,
      winRatePct: c.winRatePct,
      pickRatePct: c.pickRatePct,
      games: c.games,
      fx: c.fx,
      fy: c.fy,
      confidence: c.confidence,
      isBestChoice,
      recommendationTag: recommendationTagFor(c, isBestChoice)
    };
  });
}

/** Build a 3-card simulated augment offer for the Overlay preview & desktop stage. */
export async function buildSimulatedMayhemOffer(champInput, ddragonCatalog) {
  const guide = await getMayhemChampionGuide(champInput, ddragonCatalog);
  const augs = guide.augments || [];
  const pickOne = (tiers, skipIds) =>
    augs.find(a => tiers.includes(a.tier) && !skipIds.has(a.id)) || augs.find(a => !skipIds.has(a.id));

  const used = new Set();
  const c1 = pickOne(['S+', 'S'], used);
  if (c1) used.add(c1.id);
  const c2 = pickOne(['A', 'B'], used);
  if (c2) used.add(c2.id);
  const c3 = pickOne(['C', 'D', 'B'], used);
  if (c3) used.add(c3.id);

  // Place best in center/left realistically so user sees all tiers
  const rawCards = [c2, c1, c3].filter(Boolean);
  const xs = [0.276, 0.500, 0.724];
  const bestId = rawCards.reduce((acc, cur) => (!acc || cur.score > acc.score ? cur : acc), null)?.id;

  const offeredCards = rawCards.map((c, idx) => {
    const isBestChoice = c.id === bestId;
    return {
      ...c,
      fx: xs[idx] ?? 0.5,
      fy: 0.415,
      confidence: 1,
      isBestChoice,
      recommendationTag: recommendationTagFor(c, isBestChoice)
    };
  });

  return {
    activeMode: true,
    isSimulated: true,
    gameMode: 'KIWI',
    champion: guide.champion,
    offeredCards,
    builds: guide.builds
  };
}

export async function warmMayhemCatalog() {
  await Promise.all([getMayhemStaticCatalog(), getMayhemIndex()]);
}
