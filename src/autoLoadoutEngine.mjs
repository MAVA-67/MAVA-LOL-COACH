import fs from 'node:fs';
import path from 'node:path';
import { getCacheDir } from './appPaths.mjs';
import {
  applySummonerSpellsInChampSelect,
  importBuildToLolClient,
  importRunesToLolClient,
  isMayhemQueue
} from './lcuBridge.mjs';

const VALID_TRIGGERS = new Set(['lock', 'hover']);
const VALID_BUILD_MODES = new Set(['auto', 'comp', 'lane', 'snowball']);

const sessionTracker = {
  inChampSelect: false,
  lastImportedSig: '',
  lastImportedChampId: 0,
  manualOverrideChampId: 0,
  attemptCounts: new Map(),
  lastAttemptAt: new Map(),
  busy: false,
  eventSeq: 0,
  lastEvent: null
};

function getConfigPath() {
  return getCacheDir('auto-import-config.json');
}

export function getAutoImportConfig() {
  const defaults = {
    enabled: true,
    importBuild: true,
    importRunes: true,
    importSpells: false,
    triggerOn: 'lock',
    preferredBuildMode: 'auto'
  };
  try {
    const file = getConfigPath();
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      return {
        enabled: parsed?.enabled !== false,
        importBuild: parsed?.importBuild !== false,
        importRunes: parsed?.importRunes !== false,
        importSpells: Boolean(parsed?.importSpells),
        triggerOn: VALID_TRIGGERS.has(parsed?.triggerOn) ? parsed.triggerOn : defaults.triggerOn,
        preferredBuildMode: VALID_BUILD_MODES.has(parsed?.preferredBuildMode) ? parsed.preferredBuildMode : defaults.preferredBuildMode
      };
    }
  } catch { /* ignore config read error */ }
  return defaults;
}

export function saveAutoImportConfig(patch = {}) {
  const cur = getAutoImportConfig();
  const next = {
    enabled: patch?.enabled !== undefined ? Boolean(patch.enabled) : cur.enabled,
    importBuild: patch?.importBuild !== undefined ? Boolean(patch.importBuild) : cur.importBuild,
    importRunes: patch?.importRunes !== undefined ? Boolean(patch.importRunes) : cur.importRunes,
    importSpells: patch?.importSpells !== undefined ? Boolean(patch.importSpells) : cur.importSpells,
    triggerOn: VALID_TRIGGERS.has(patch?.triggerOn) ? patch.triggerOn : cur.triggerOn,
    preferredBuildMode: VALID_BUILD_MODES.has(patch?.preferredBuildMode) ? patch.preferredBuildMode : cur.preferredBuildMode
  };
  try {
    const file = getConfigPath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(next, null, 2), 'utf8');
  } catch { /* ignore config write error */ }

  // If user just re-enabled or changed preferred build mode mid-Champ Select, allow fresh auto-import
  if (patch?.enabled === true || (patch?.preferredBuildMode && patch.preferredBuildMode !== cur.preferredBuildMode)) {
    sessionTracker.lastImportedSig = '';
    sessionTracker.attemptCounts.clear();
  }
  return next;
}

export function markManualChampSelectOverride(championId = 0) {
  if (!sessionTracker.inChampSelect) return;
  const cid = Number(championId || sessionTracker.lastImportedChampId || 0);
  if (cid > 0) {
    sessionTracker.manualOverrideChampId = cid;
  }
}

function resetChampSelectSession({ clearEvent = false } = {}) {
  sessionTracker.inChampSelect = false;
  sessionTracker.lastImportedSig = '';
  sessionTracker.lastImportedChampId = 0;
  sessionTracker.manualOverrideChampId = 0;
  sessionTracker.attemptCounts.clear();
  sessionTracker.lastAttemptAt.clear();
  if (clearEvent) sessionTracker.lastEvent = null;
}

function orderSpellsFlashOnF(spells = []) {
  const arr = Array.isArray(spells) ? spells.filter(Boolean) : [];
  if (arr.length >= 2 && Number(arr[0]?.id) === 4 && Number(arr[1]?.id) !== 4) {
    return [arr[1], arr[0]];
  }
  return arr;
}

function resolveAutoBuildForChamp(rec, preferredMode = 'auto') {
  if (!rec) return { mode: 'comp', build: null };
  if (rec.singleCarryMode) {
    return { mode: 'comp', build: rec.compBuild || rec };
  }
  const compB = rec.compBuild || rec;
  const laneB = rec.laneBuild || rec;
  const snowB = rec.snowballBuild || rec;

  if (preferredMode === 'lane') return { mode: 'lane', build: laneB };
  if (preferredMode === 'comp') return { mode: 'comp', build: compB };
  if (preferredMode === 'snowball') return { mode: 'snowball', build: snowB };

  // Automatic: follow Contra Matchup (snowball) whenever matchup data exists, else Más Común (comp)
  if (snowB?.hasMatchupData && snowB?.itemSetJson && snowB?.runes) {
    return { mode: 'snowball', build: snowB };
  }
  return { mode: 'comp', build: compB };
}

function buildLoadoutSignature(champId, pos, chosenMode, buildObj, cfg) {
  const perkIds = (buildObj?.runes?.selectedPerkIds || []).slice(0, 9).map(Number).join(',');
  const coreIds = (buildObj?.buildItems || []).map(i => Number(i?.id || 0)).filter(Boolean).join(',');
  const spells = orderSpellsFlashOnF(buildObj?.summonerSpells).map(s => Number(s?.id || 0)).join(',');
  return [
    champId,
    pos || 'MID',
    chosenMode,
    cfg.importBuild ? `B:${coreIds}` : 'B:0',
    cfg.importRunes ? `R:${perkIds}` : 'R:0',
    cfg.importSpells ? `S:${spells}` : 'S:0'
  ].join('|');
}

function isRunesAlreadySynced(lcuRunePage, targetRunes) {
  if (!lcuRunePage || !targetRunes) return false;
  const curPerks = (lcuRunePage.selectedPerkIds || []).slice(0, 9).map(Number);
  const tgtPerks = (targetRunes.selectedPerkIds || []).slice(0, 9).map(Number);
  if (tgtPerks.length < 6 || curPerks.length < 6) return false;
  return Number(lcuRunePage.primaryStyleId) === Number(targetRunes.primaryStyleId)
    && Number(lcuRunePage.subStyleId) === Number(targetRunes.subStyleId)
    && tgtPerks.every((id, idx) => curPerks[idx] === id);
}

function isBuildAlreadySynced(cs, rec, itemSetJson) {
  const sets = Array.isArray(cs?.lcuSyncedItemSets) ? cs.lcuSyncedItemSets : [];
  if (!sets.length) return false;
  const uidPrefix = `mava-coach-${String(rec.ddKey || '').toLowerCase()}`;
  const titleNorm = String(itemSetJson?.title || '').trim().toLowerCase();
  return sets.some(s => String(s.title || '').trim().toLowerCase() === titleNorm && String(s.uid || '').startsWith(uidPrefix));
}

export async function maybeAutoImportFromChampSelect({ snapshot, evaluation, setSelectedDraftBuild }) {
  const cfg = getAutoImportConfig();
  const phase = String(snapshot?.phase || 'Offline');

  if (phase !== 'ChampSelect' || !snapshot?.champSelect) {
    const keepEvent = phase === 'GameStart' || phase === 'InProgress' || phase === 'Reconnect';
    if (sessionTracker.inChampSelect || !keepEvent) {
      resetChampSelectSession({ clearEvent: !keepEvent });
    }
    return { triggered: false, state: getAutoImportPublicState() };
  }

  sessionTracker.inChampSelect = true;
  const cs = snapshot.champSelect;
  const champId = Number(cs.myChampionId || 0);

  if (sessionTracker.manualOverrideChampId > 0 && champId > 0 && champId !== sessionTracker.manualOverrideChampId) {
    sessionTracker.manualOverrideChampId = 0;
  }

  if (!cfg.enabled || (!cfg.importBuild && !cfg.importRunes && !cfg.importSpells)) {
    return { triggered: false, reason: 'disabled', state: getAutoImportPublicState() };
  }

  if (isMayhemQueue(snapshot.queueId, snapshot.gameMode, { cs })) {
    return { triggered: false, reason: 'mayhem_mode', state: getAutoImportPublicState() };
  }

  if (champId <= 0) {
    return { triggered: false, reason: 'no_champ', state: getAutoImportPublicState() };
  }

  const isLockedIn = !cs.myHovered || Boolean(cs.myPickCompleted);
  if (cfg.triggerOn === 'lock' && !isLockedIn) {
    return { triggered: false, reason: 'waiting_lock', state: getAutoImportPublicState() };
  }

  if (sessionTracker.manualOverrideChampId === champId) {
    return { triggered: false, reason: 'manual_override', state: getAutoImportPublicState() };
  }

  const recs = Array.isArray(evaluation?.recommendations) ? evaluation.recommendations : [];
  const ddLower = String(cs.myChampionDdKey || '').toLowerCase();
  const rec = recs.find(r => Number(r.id) === champId)
    || recs.find(r => ddLower && String(r.ddKey || '').toLowerCase() === ddLower);
  if (!rec) {
    return { triggered: false, reason: 'missing_recommendation', state: getAutoImportPublicState() };
  }

  const { mode: chosenMode, build: activeB } = resolveAutoBuildForChamp(rec, cfg.preferredBuildMode);
  if (!activeB) {
    return { triggered: false, reason: 'missing_build', state: getAutoImportPublicState() };
  }

  const sig = buildLoadoutSignature(champId, cs.myPosition, chosenMode, activeB, cfg);
  if (sessionTracker.lastImportedSig === sig) {
    return { triggered: false, reason: 'already_imported', state: getAutoImportPublicState() };
  }

  const attempts = sessionTracker.attemptCounts.get(sig) || 0;
  const lastAt = sessionTracker.lastAttemptAt.get(sig) || 0;
  if (attempts >= 2 || (Date.now() - lastAt) < 3500 || sessionTracker.busy) {
    return { triggered: false, reason: 'throttled', state: getAutoImportPublicState() };
  }

  sessionTracker.busy = true;
  sessionTracker.attemptCounts.set(sig, attempts + 1);
  sessionTracker.lastAttemptAt.set(sig, Date.now());
  sessionTracker.lastImportedChampId = champId;

  const doneParts = [];
  const errors = [];
  let buildOk = false;
  let runesOk = false;
  let spellsOk = false;

  try {
    if (typeof setSelectedDraftBuild === 'function') {
      setSelectedDraftBuild({
        championName: rec.ddKey || cs.myChampionDdKey || '',
        buildMode: chosenMode,
        buildLabel: activeB.label || activeB.selectedRouteName || '',
        itemIds: Array.isArray(activeB.buildItems) ? activeB.buildItems.map(it => String(it.id)) : []
      });
    }

    if (cfg.importBuild && activeB.itemSetJson && rec.ddKey) {
      if (isBuildAlreadySynced(cs, rec, activeB.itemSetJson)) {
        buildOk = true;
        doneParts.push('Build ✓');
      } else {
        try {
          const bRes = await importBuildToLolClient({
            itemSet: activeB.itemSetJson,
            champDdKey: rec.ddKey
          });
          buildOk = Boolean(bRes?.lcuSynced || bRes?.configFileSaved);
          doneParts.push(bRes?.lcuSynced ? 'Build sincronizada' : 'Build guardada');
        } catch (err) {
          errors.push(`Build: ${err.message}`);
        }
      }
    }

    if (cfg.importRunes && activeB.runes?.selectedPerkIds?.length >= 6) {
      if (isRunesAlreadySynced(cs.lcuRunePage, activeB.runes)) {
        runesOk = true;
        doneParts.push('Runas ✓');
      } else {
        try {
          await importRunesToLolClient(activeB.runes);
          runesOk = true;
          doneParts.push('Runas equipadas');
        } catch (err) {
          errors.push(`Runas: ${err.message}`);
        }
      }
    }

    if (cfg.importSpells && Array.isArray(activeB.summonerSpells) && activeB.summonerSpells.length >= 2) {
      const sp = orderSpellsFlashOnF(activeB.summonerSpells);
      const alreadySpells = Number(cs.mySpell1Id) === Number(sp[0].id) && Number(cs.mySpell2Id) === Number(sp[1].id);
      if (alreadySpells) {
        spellsOk = true;
        doneParts.push('Hechizos ✓');
      } else {
        try {
          await applySummonerSpellsInChampSelect(sp[0].id, sp[1].id);
          spellsOk = true;
          doneParts.push(`Hechizos (${sp[0].name}/${sp[1].name})`);
        } catch (err) {
          errors.push(`Hechizos: ${err.message}`);
        }
      }
    }

    const allRequestedOk = (!cfg.importBuild || buildOk) && (!cfg.importRunes || runesOk) && (!cfg.importSpells || spellsOk);
    if (allRequestedOk) {
      sessionTracker.lastImportedSig = sig;
    }

    const modeName = chosenMode === 'snowball'
      ? 'Contra Matchup'
      : chosenMode === 'lane'
        ? 'Mayor Winrate'
        : 'Más Común';

    sessionTracker.eventSeq += 1;
    sessionTracker.lastEvent = {
      id: sessionTracker.eventSeq,
      timestamp: Date.now(),
      championId: champId,
      championName: rec.name || cs.myChampionName || '',
      championDdKey: rec.ddKey || cs.myChampionDdKey || '',
      championIcon: rec.portrait || cs.myChampionIcon || '',
      position: cs.myPosition || 'MID',
      buildMode: chosenMode,
      buildLabel: activeB.label || modeName,
      buildOk,
      runesOk,
      spellsOk,
      summary: doneParts.length
        ? `Auto-importado para ${rec.name || cs.myChampionName} (${cs.myPosition} · ${modeName}): ${doneParts.join(' + ')}`
        : '',
      error: errors.join(' · ')
    };

    return {
      triggered: true,
      event: sessionTracker.lastEvent,
      state: getAutoImportPublicState()
    };
  } finally {
    sessionTracker.busy = false;
  }
}

export function getAutoImportPublicState() {
  return {
    config: getAutoImportConfig(),
    inChampSelect: sessionTracker.inChampSelect,
    lastImportedChampId: sessionTracker.lastImportedChampId,
    manualOverrideChampId: sessionTracker.manualOverrideChampId,
    lastEvent: sessionTracker.lastEvent
  };
}
