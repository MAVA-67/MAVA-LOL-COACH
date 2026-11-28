// Global Team Role Predictor (Meraki Analytics Live PlayRates + Exact Bayesian Permutation Solver)
// Solves League of Legends Champ Select ambiguity where enemy picks arrive in pick order with empty assignedPosition.

export const CANONICAL_ROLES = ['TOP', 'JGL', 'MID', 'ADC', 'SUP'];

const MERAKI_RATES_URL = 'https://cdn.merakianalytics.com/riot/lol/resources/latest/en-US/championrates.json';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

let cachedRates = null;
let cachedAt = 0;

// Fallback priors for brand-new/unindexed champions or offline mode
const FALLBACK_BY_DDKEY = {
  Locke: { TOP: 0.12, JGL: 0.28, MID: 0.54, ADC: 0.03, SUP: 0.03 },
  Mel: { TOP: 0.02, JGL: 0.01, MID: 0.68, ADC: 0.06, SUP: 0.23 },
  Ambessa: { TOP: 0.65, JGL: 0.31, MID: 0.04, ADC: 0.0, SUP: 0.0 },
  Aurora: { TOP: 0.25, JGL: 0.01, MID: 0.72, ADC: 0.01, SUP: 0.01 },
  Smolder: { TOP: 0.06, JGL: 0.0, MID: 0.08, ADC: 0.86, SUP: 0.0 },
  Yunara: { TOP: 0.03, JGL: 0.01, MID: 0.06, ADC: 0.89, SUP: 0.01 },
  Zaahen: { TOP: 0.58, JGL: 0.34, MID: 0.06, ADC: 0.01, SUP: 0.01 },
  Yasuo: { TOP: 0.23, JGL: 0.01, MID: 0.73, ADC: 0.03, SUP: 0.0 },
  Yone: { TOP: 0.34, JGL: 0.02, MID: 0.64, ADC: 0.0, SUP: 0.0 },
  Akali: { TOP: 0.28, JGL: 0.0, MID: 0.72, ADC: 0.0, SUP: 0.0 }
};

export function normalizeRoleCode(pos = '') {
  const p = String(pos || '').trim().toUpperCase();
  if (p === 'TOP') return 'TOP';
  if (p === 'JUNGLE' || p === 'JGL') return 'JGL';
  if (p === 'MIDDLE' || p === 'MID') return 'MID';
  if (p === 'BOTTOM' || p === 'BOT' || p === 'ADC') return 'ADC';
  if (p === 'UTILITY' || p === 'SUPPORT' || p === 'SUP') return 'SUP';
  return '';
}

/**
 * Fetches live Patch champion lane playRates from Meraki Analytics and caches for 6h.
 * Never throws: returns cached map or null when offline so Champ Select polling stays instant.
 */
export async function getChampionRoleRates(timeoutMs = 2500) {
  if (cachedRates && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedRates;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(MERAKI_RATES_URL, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const rawData = json?.data || {};
    const ratesById = new Map();

    for (const [idStr, rolesObj] of Object.entries(rawData)) {
      const idNum = Number(idStr);
      if (!Number.isFinite(idNum) || idNum <= 0 || !rolesObj) continue;
      const top = Number(rolesObj.TOP?.playRate || 0);
      const jgl = Number(rolesObj.JUNGLE?.playRate || 0);
      const mid = Number(rolesObj.MIDDLE?.playRate || 0);
      const adc = Number(rolesObj.BOTTOM?.playRate || 0);
      const sup = Number(rolesObj.UTILITY?.playRate || 0);
      const total = top + jgl + mid + adc + sup;
      if (total > 0.005) {
        ratesById.set(idNum, {
          TOP: top / total,
          JGL: jgl / total,
          MID: mid / total,
          ADC: adc / total,
          SUP: sup / total
        });
      }
    }

    if (ratesById.size >= 100) {
      cachedRates = { patch: json?.patch || 'live', byId: ratesById };
      cachedAt = Date.now();
    }
    return cachedRates;
  } catch {
    return cachedRates;
  } finally {
    clearTimeout(timer);
  }
}

function inferTagDistribution(champMeta) {
  const tags = champMeta?.tags || [];
  const scores = { TOP: 0.05, JGL: 0.05, MID: 0.05, ADC: 0.02, SUP: 0.03 };
  if (tags.includes('Marksman')) { scores.ADC += 0.78; scores.MID += 0.12; scores.TOP += 0.08; }
  if (tags.includes('Support')) { scores.SUP += 0.85; scores.MID += 0.08; }
  if (tags.includes('Mage')) { scores.MID += 0.62; scores.SUP += 0.25; scores.TOP += 0.05; scores.ADC += 0.04; }
  if (tags.includes('Assassin')) { scores.MID += 0.52; scores.JGL += 0.34; scores.TOP += 0.10; }
  if (tags.includes('Fighter')) { scores.TOP += 0.56; scores.JGL += 0.34; scores.MID += 0.10; }
  if (tags.includes('Tank')) { scores.TOP += 0.45; scores.SUP += 0.32; scores.JGL += 0.22; }
  const sum = CANONICAL_ROLES.reduce((acc, r) => acc + scores[r], 0) || 1;
  const dist = {};
  for (const r of CANONICAL_ROLES) dist[r] = scores[r] / sum;
  return dist;
}

/**
 * Returns smoothed role distribution P(champ -> TOP/JGL/MID/ADC/SUP) summing to 1.0.
 */
export function getChampRoleDistribution(champ, roleRates = null, allChampions = []) {
  const rawName = String(champ?.name || '').trim().toLowerCase();
  const rawDd = String(champ?.ddKey || champ?.name || '').replace(/[^A-Za-z]/g, '').toLowerCase();
  const numId = Number(champ?.championId || champ?.id || 0);

  const ddMeta = (allChampions || []).find(c =>
    (numId > 0 && Number(c.id) === numId) ||
    (rawDd && c.ddKey.toLowerCase() === rawDd) ||
    (rawName && c.name.toLowerCase() === rawName)
  ) || null;

  const resolvedId = numId > 0 ? numId : Number(ddMeta?.id || 0);
  const resolvedDdKey = ddMeta?.ddKey || champ?.ddKey || '';

  let base = null;
  if (resolvedId > 0 && roleRates?.byId?.has(resolvedId)) {
    base = roleRates.byId.get(resolvedId);
  } else if (resolvedDdKey && FALLBACK_BY_DDKEY[resolvedDdKey]) {
    base = FALLBACK_BY_DDKEY[resolvedDdKey];
  } else {
    base = inferTagDistribution(ddMeta);
  }

  // Apply Smite signal when visible (Custom / Blind / InGame)
  const hasSmite = Number(champ?.spell1Id) === 11 || Number(champ?.spell2Id) === 11;
  const EPS = 0.004;
  const dist = {};
  let sum = 0;
  for (const r of CANONICAL_ROLES) {
    let val = Math.max(EPS, Number(base[r] || 0) + EPS);
    if (hasSmite) {
      val = r === 'JGL' ? 0.98 : 0.005;
    }
    dist[r] = val;
    sum += val;
  }
  for (const r of CANONICAL_ROLES) {
    dist[r] = dist[r] / sum;
  }
  return dist;
}

function emptySlot(role) {
  return {
    role,
    predictedRole: role,
    roleConfidence: 0,
    flexRoles: [],
    isFlex: false,
    cellId: null,
    championId: 0,
    name: '',
    ddKey: '',
    icon: '',
    isHovered: false
  };
}

/**
 * Globally assigns 1..5 picked champions into unique ['TOP','JGL','MID','ADC','SUP'] slots
 * by maximizing exact joint log-likelihood across all permutations (<= 5! = 120 states).
 * Any entry carrying `fixedRole` (such as Riot's own `assignedPosition` on myTeam) stays pinned.
 *
 * Returns a 5-element array strictly ordered ['TOP','JGL','MID','ADC','SUP'].
 */
export function predictTeamRoles(players = [], roleRates = null, allChampions = []) {
  const slotMap = new Map(CANONICAL_ROLES.map(r => [r, emptySlot(r)]));
  const active = (players || []).filter(p => p && (Number(p.championId || p.id || 0) > 0 || p.ddKey || p.name));

  const unfixed = [];
  const usedRoles = new Set();

  for (const p of active) {
    const fixed = normalizeRoleCode(p.fixedRole);
    if (fixed && !usedRoles.has(fixed)) {
      usedRoles.add(fixed);
      const dist = getChampRoleDistribution(p, roleRates, allChampions);
      const flexRoles = CANONICAL_ROLES
        .map(r => ({ role: r, pct: Math.round(dist[r] * 100) }))
        .filter(x => x.pct >= 12)
        .sort((a, b) => b.pct - a.pct);
      slotMap.set(fixed, {
        ...p,
        role: fixed,
        predictedRole: fixed,
        roleConfidence: Math.round(dist[fixed] * 100),
        flexRoles,
        isFlex: false
      });
    } else {
      unfixed.push({
        player: p,
        dist: getChampRoleDistribution(p, roleRates, allChampions)
      });
    }
  }

  const openRoles = CANONICAL_ROLES.filter(r => !usedRoles.has(r));
  const picks = unfixed.slice(0, openRoles.length);

  if (picks.length > 0) {
    let bestScore = -Infinity;
    let bestAssignment = null;
    const current = [];
    const roleUsed = new Array(openRoles.length).fill(false);

    function search(pickIdx, scoreAcc) {
      if (pickIdx === picks.length) {
        if (scoreAcc > bestScore) {
          bestScore = scoreAcc;
          bestAssignment = [...current];
        }
        return;
      }
      const { dist } = picks[pickIdx];
      for (let ri = 0; ri < openRoles.length; ri++) {
        if (roleUsed[ri]) continue;
        const r = openRoles[ri];
        const prob = Math.max(1e-4, dist[r]);
        const nextScore = scoreAcc + Math.log(prob);
        // Upper bound pruning is trivial, n<=5 is max 120 leaf nodes anyway
        roleUsed[ri] = true;
        current.push(r);
        search(pickIdx + 1, nextScore);
        current.pop();
        roleUsed[ri] = false;
      }
    }

    search(0, 0);

    const teamAlmostComplete = active.length >= 5;
    picks.forEach(({ player, dist }, idx) => {
      const assignedRole = bestAssignment[idx];
      const flexRoles = CANONICAL_ROLES
        .map(r => ({ role: r, pct: Math.round(dist[r] * 100) }))
        .filter(x => x.pct >= 12)
        .sort((a, b) => b.pct - a.pct);
      const assignedPct = Math.round(dist[assignedRole] * 100);
      const runnerUp = flexRoles.find(f => f.role !== assignedRole);
      // Flag flex when runner-up still has meaningful playrate (>=20%) and team draft isn't 5/5 locked
      const isFlex = Boolean(runnerUp && runnerUp.pct >= 20 && !teamAlmostComplete);

      slotMap.set(assignedRole, {
        ...player,
        role: assignedRole,
        predictedRole: assignedRole,
        roleConfidence: assignedPct,
        flexRoles,
        isFlex
      });
    });
  }

  return CANONICAL_ROLES.map(r => slotMap.get(r));
}
