// In-App YouTube / YouTube Music Search, Playlist Importer & Auto-Radio Engine (Public Endpoints, No Login Required)

const YTM_CLIENT = {
  clientName: 'WEB_REMIX',
  clientVersion: '1.20250101.01.00',
  hl: 'es',
  gl: 'ES'
};

const YT_HEADERS = {
  'Content-Type': 'application/json',
  'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
};

const EMBED_CHECK_TTL_MS = 30 * 60 * 1000;
const embedCheckCache = new Map(); // videoId -> { embeddable, status, category, isMusic, durationSec, isLive, title, author, checkedAt }

const NON_MUSIC_SHELF_RE = /(p[oó]dcasts?|episodios?|episodes?|programas?|audiolibros?|audiobooks?|espect[aá]culos?|talk\s+shows?)/i;
const NON_MUSIC_META_RE = /(?:^|•|\s)(p[oó]dcast|episodio|episode|audiolibro|audiobook)(?:$|•|\s)/i;
const NON_MUSIC_TITLE_RE = /\b(p[oó]dcasts?|episodio\s*#?\d+|ep\.?\s*#?\d+|the\s+wild\s+project|jordi\s+wild|yo\s+era\s+primo|narrad[oa]s?\s+por|relatos?|cap[ií]tulos?\s*\d+|charla\s+con|entrevista\s+(completa|exclusiva)?|tertulia|mesa\s+redonda|resumen\s+del\s+libro|audiolibros?|audiobooks?|documental\s+(completo|sobre)?|gameplay|walkthrough|playthrough|let'?s\s+play|reacting\s+to|reaccionando\s+a|reacci[oó]n\s+a|podcast\s+completo|programa\s+completo|clips?\s+de\s+twitch|directo\s+completo|tier\s+list|build\s+guide|gu[ií]a\s+completa)\b/i;
const MUSIC_SIGNAL_RE = /\b(m[uú]sica|music|canci[oó]n|canciones|song|songs|tema|temas|temazos|hits?|e[xé]itos|cl[aá]sicos|classics?|rock|pop|rap|hip\s*hop|trap|reggaet[oó]n|reguet[oó]n|phonk|synthwave|lofi|lo-fi|edm|techno|house|trance|dubstep|electro|electr[oó]nica|metal|punk|indie|jazz|blues|salsa|bachata|cumbia|anime\s+op|openings?|ost|soundtrack|banda\s+sonora|karaoke|instrumental|beats?|acoustic|ac[uú]stic[oa]|cover|remix|nightcore|sped\s*up|slowed|reverb|lyrics?|letra|mix|megamix|enganchado|recopilaci[oó]n|recopilatorio|compilation|mejores\s+canciones|best\s+of|lo\s+mejor\s+de|top\s+\d+|las\s+\d+\s+mejores|playlist|album|[aá]lbum|discograf[ií]a|sesi[oó]n|session|dj\s+set|live\s+set|videomix|mashup|medley|nonstop|non-stop|concert|concierto|symphony|sinfon[ií]a|marathon|extended|1h|2h|3h|para\s+jugar|para\s+entrenar|para\s+estudiar)\b|[♫♬🎵🎶🎧]/i;
const COMPILABLE_CATS = new Set(['entertainment', 'people & blogs', 'gaming', 'film & animation']);

function isCategoryAndTitleMusic({ title = '', artist = '', category = '' } = {}) {
  if (NON_MUSIC_TITLE_RE.test(`${title} ${artist}`)) return false;
  const cat = String(category || '').trim().toLowerCase();
  if (cat === 'music') return true;
  // Multi-song compilation videos / gaming mixes / playlists on YouTube often use Entertainment, People & Blogs, or Gaming
  if (COMPILABLE_CATS.has(cat)) {
    return MUSIC_SIGNAL_RE.test(`${title} ${artist}`);
  }
  return false;
}

function isLikelyPodcastOrNonMusic({ title = '', artist = '', rawSub = '', shelfTitle = '', durationSec = 0, category = '' } = {}) {
  if (shelfTitle && NON_MUSIC_SHELF_RE.test(shelfTitle)) return true;
  if (rawSub && NON_MUSIC_META_RE.test(rawSub)) return true;
  const combined = `${title} ${artist} ${rawSub}`;
  if (NON_MUSIC_TITLE_RE.test(combined)) return true;

  const cat = String(category || '').trim().toLowerCase();
  if (cat) {
    return !isCategoryAndTitleMusic({ title, artist, category: cat });
  }

  // Fallback for YT Music track objects (which don't expose YouTube video category)
  const sec = Number(durationSec || 0);
  if (sec > 1500 && !MUSIC_SIGNAL_RE.test(title)) return true;
  return false;
}

function formatDurationSec(sec = 0) {
  const n = Math.max(0, Math.floor(Number(sec || 0)));
  if (!n) return '';
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = n % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function cleanArtistText(rawSub = '') {
  const parts = String(rawSub || '')
    .split('•')
    .map(p => p.trim())
    .filter(Boolean);
  const filtered = parts.filter(p => (
    !/^(Canción|Vídeo|Video|Episodio|Song|Track|Podcast)$/i.test(p) &&
    !/^\d{1,2}:\d{2}(?::\d{2})?$/.test(p) &&
    !/\b(visualizaciones|views|reproducciones|plays|de reproducciones)\b/i.test(p)
  ));
  return filtered[0] || parts[0] || 'YouTube Music';
}

function parseDurationText(txt = '') {
  const clean = String(txt || '').trim();
  if (!clean) return 0;
  const parts = clean.split(':').map(n => Number(n));
  if (parts.some(n => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return Number(parts[0] || 0);
}

function normalizeYtThumb(rawUrl = '', vid = '') {
  const fallback = vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : '';
  const u = String(rawUrl || '').trim();
  if (!u) return fallback;
  if (u.startsWith('//')) return `https:${u}`;
  // Strip signed sqp params on i.ytimg.com and standardize to guaranteed hqdefault.jpg
  if (/i\.ytimg\.com\/vi\//i.test(u) && vid) {
    return fallback;
  }
  return u;
}

function collectYtmResponsiveItems(root, { source = 'ytm' } = {}) {
  const results = [];
  const seen = new Set();
  const sourceLabel = source === 'yt' ? 'YouTube' : 'YT Music';

  function walk(node, shelfTitle = '') {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const child of node) walk(child, shelfTitle);
      return;
    }

    let nextShelf = shelfTitle;
    if (node.musicShelfRenderer) {
      nextShelf = (node.musicShelfRenderer.title?.runs || []).map(r => r.text).join('').trim() || shelfTitle;
      if (NON_MUSIC_SHELF_RE.test(nextShelf)) return;
    }

    if (node.musicResponsiveListItemRenderer) {
      const m = node.musicResponsiveListItemRenderer;
      const vid =
        m.playlistItemData?.videoId ||
        m.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
      if (vid && !seen.has(vid)) {
        const cols = (m.flexColumns || []).map(fc =>
          (fc.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []).map(r => r.text).join('')
        );
        const title = cols[0] || 'Sin título';
        const rawSub = cols[1] || '';
        const durFromSub = rawSub.match(/\b(\d{1,2}:\d{2}(?::\d{2})?)\b/)?.[1] || '';
        const durFixed = (m.fixedColumns || [])[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]?.text || '';
        const durTxt = durFixed || durFromSub;
        const durationSec = parseDurationText(durTxt);
        const cleanSub = cleanArtistText(rawSub);
        if (!isLikelyPodcastOrNonMusic({ title, artist: cleanSub, rawSub, shelfTitle: nextShelf, durationSec })) {
          seen.add(vid);
          const rawThumb = m.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)?.[0]?.url || '';
          const thumb = normalizeYtThumb(rawThumb, vid);
          results.push({
            id: vid,
            title,
            artist: cleanSub,
            durationText: durTxt,
            durationSec,
            thumb,
            fallbackThumb: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            source,
            sourceLabel
          });
        }
      }
      return;
    }

    for (const val of Object.values(node)) {
      if (val && typeof val === 'object') walk(val, nextShelf);
    }
  }

  walk(root, '');
  return results;
}

const YT_WEB_CLIENT = {
  clientName: 'WEB',
  clientVersion: '2.20250101.00.00',
  hl: 'es',
  gl: 'ES'
};

function extractYtSearchVideoRenderers(json, results, seen, playlists = null, query = '') {
  const contents = json?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
  const seenPl = new Set();
  for (const sec of contents) {
    const list = sec?.itemSectionRenderer?.contents || [];
    for (const entry of list) {
      const v = entry?.videoRenderer;
      if (v?.videoId && !seen.has(v.videoId)) {
        const durTxt = v.lengthText?.simpleText || '';
        const durationSec = parseDurationText(durTxt);
        const title = (v.title?.runs || []).map(r => r.text).join('') || 'Sin título';
        const artist = (v.ownerText?.runs || []).map(r => r.text).join('') || 'YouTube';
        // Skip YouTube Shorts (< 35s) and explicit talk/podcast titles, but keep long compilations until category/title check in isVideoEmbeddable
        if (durationSec > 0 && durationSec < 35) continue;
        if (NON_MUSIC_TITLE_RE.test(`${title} ${artist}`)) continue;
        seen.add(v.videoId);
        results.push({
          id: v.videoId,
          kind: 'video',
          title,
          artist,
          durationText: durTxt,
          durationSec,
          thumb: normalizeYtThumb(v.thumbnail?.thumbnails?.slice(-1)?.[0]?.url, v.videoId),
          fallbackThumb: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
          source: 'yt',
          sourceLabel: 'YouTube'
        });
        continue;
      }

      if (!playlists) continue;
      const lk = entry?.lockupViewModel;
      const pr = entry?.playlistRenderer;
      let listId = '';
      let plTitle = '';
      let plSub = '';
      let plThumb = '';
      if (lk?.contentId && (lk.contentType === 'LOCKUP_CONTENT_TYPE_PLAYLIST' || lk.contentType === 'LOCKUP_CONTENT_TYPE_ALBUM')) {
        listId = lk.contentId;
        plTitle = lk.metadata?.lockupMetadataViewModel?.title?.content || '';
        const metaRows = lk.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows || [];
        plSub = metaRows.map(r => (r.metadataParts || []).map(p => p.text?.content || '').join(' · ')).filter(Boolean).join(' · ');
        plThumb = lk.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image?.sources?.slice(-1)?.[0]?.url || '';
      } else if (pr?.playlistId) {
        listId = pr.playlistId;
        plTitle = pr.title?.simpleText || (pr.title?.runs || []).map(r => r.text).join('') || '';
        plSub = (pr.shortBylineText?.runs || []).map(r => r.text).join('') || (pr.videoCount ? `${pr.videoCount} canciones` : '');
        plThumb = pr.thumbnails?.[0]?.thumbnails?.slice(-1)?.[0]?.url || '';
      }
      if (listId && /^(PL|OLAK|UU|FL)[A-Za-z0-9_-]+$/.test(listId) && !seenPl.has(listId)) {
        if (NON_MUSIC_TITLE_RE.test(`${plTitle} ${plSub}`)) continue;
        if (!MUSIC_SIGNAL_RE.test(`${plTitle} ${query}`)) continue;
        seenPl.add(listId);
        const normThumb = normalizeYtThumb(plThumb, '');
        playlists.push({
          id: `pl:${listId}`,
          kind: 'playlist',
          listId,
          title: plTitle || 'Playlist de YouTube',
          artist: plSub || 'Playlist de YouTube',
          durationText: 'Playlist',
          durationSec: 0,
          thumb: normThumb,
          fallbackThumb: normThumb,
          source: 'yt',
          sourceLabel: 'Playlist YT'
        });
      }
    }
  }
}

async function searchStandardYouTube(query = '', { includePlaylists = false } = {}) {
  const q = String(query || '').trim();
  if (!q) return includePlaylists ? { videos: [], playlists: [] } : [];
  const results = [];
  const playlists = includePlaylists ? [] : null;
  const seen = new Set();

  // Primary: fast JSON endpoint (~50KB vs 1.5MB HTML)
  try {
    const res = await fetch('https://www.youtube.com/youtubei/v1/search', {
      method: 'POST',
      headers: YT_HEADERS,
      body: JSON.stringify({ context: { client: YT_WEB_CLIENT }, query: q })
    });
    if (res.ok) {
      extractYtSearchVideoRenderers(await res.json(), results, seen, playlists, q);
    }
  } catch { /* fallback below */ }

  if (!results.length && !(playlists && playlists.length)) {
    // Fallback: public HTML search results
    try {
      const wr = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, {
        headers: {
          'Accept-Language': YT_HEADERS['Accept-Language'],
          'User-Agent': YT_HEADERS['User-Agent']
        }
      });
      if (wr.ok) {
        const html = await wr.text();
        const m = html.match(/var ytInitialData = (\{[\s\S]*?\});(?:var|const|let|<\/script>)/);
        if (m) extractYtSearchVideoRenderers(JSON.parse(m[1]), results, seen, playlists, q);
      }
    } catch { /* ignore */ }
  }
  return includePlaylists ? { videos: results, playlists: playlists || [] } : results;
}

export async function isVideoEmbeddable(videoId = '') {
  const vid = String(videoId || '').trim();
  if (!vid) return { embeddable: false, isMusic: false, category: '' };
  const cached = embedCheckCache.get(vid);
  if (cached && (Date.now() - cached.checkedAt < EMBED_CHECK_TTL_MS)) {
    return cached;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const [embedHtml, playerJson] = await Promise.all([
      fetch(`https://www.youtube.com/embed/${encodeURIComponent(vid)}`, {
        signal: ctrl.signal,
        headers: {
          'Referer': 'http://localhost/',
          'User-Agent': YT_HEADERS['User-Agent'],
          'Accept-Language': YT_HEADERS['Accept-Language']
        }
      }).then(r => (r.ok ? r.text() : '')).catch(() => ''),
      fetch('https://www.youtube.com/youtubei/v1/player', {
        method: 'POST',
        signal: ctrl.signal,
        headers: YT_HEADERS,
        body: JSON.stringify({ context: { client: YT_WEB_CLIENT }, videoId: vid })
      }).then(r => (r.ok ? r.json() : null)).catch(() => null)
    ]);

    const epr = embedHtml.match(/"embedded_player_response":"((?:[^"\\]|\\.)*)"/);
    let pps = null;
    if (epr) {
      try {
        pps = JSON.parse(JSON.parse(`"${epr[1]}"`))?.previewPlayabilityStatus || null;
      } catch { pps = null; }
    }

    const vd = playerJson?.videoDetails || {};
    const mf = playerJson?.microformat?.playerMicroformatRenderer || {};
    const category = String(mf.category || '');
    const ppsStatus = pps?.status || (playerJson?.playabilityStatus?.status === 'ERROR' ? 'ERROR' : 'UNKNOWN');
    const title = vd.title || '';
    const author = vd.author || '';
    const out = {
      embeddable: pps?.status === 'OK' && pps?.playableInEmbed !== false,
      status: ppsStatus,
      category,
      isMusic: isCategoryAndTitleMusic({ title, artist: author, category }),
      isMusicCategory: category.toLowerCase() === 'music',
      durationSec: Number(vd.lengthSeconds || 0),
      isLive: Boolean(vd.isLiveContent),
      title,
      author,
      checkedAt: Date.now()
    };

    if (epr && playerJson) {
      embedCheckCache.set(vid, out);
    }
    return out;
  } catch {
    return { embeddable: false, status: 'NET_ERR', category: '', isMusic: false, durationSec: 0, isLive: false, checkedAt: Date.now() };
  } finally {
    clearTimeout(timer);
  }
}

export async function findPlayableYtAlternative({ videoId = '', title = '', artist = '', excludeIds = [] } = {}) {
  const excluded = new Set([String(videoId || ''), ...(excludeIds || []).map(String)].filter(Boolean));
  const cleanTitle = String(title || '').replace(/\s*\([^)]*(official|audio|video|remaster|explicit)[^)]*\)/gi, '').trim();
  const cleanArtist = cleanArtistText(artist).replace(/YouTube Music/i, '').trim();
  const baseQuery = `${cleanTitle || title} ${cleanArtist}`.trim();
  if (!baseQuery) return { ok: false, item: null, checkedCount: 0 };

  const queries = [
    `${baseQuery} lyrics audio`,
    baseQuery
  ];
  const candidateMap = new Map();
  for (const q of queries) {
    const found = await searchStandardYouTube(q);
    for (const it of found) {
      if (!excluded.has(it.id) && !candidateMap.has(it.id)) {
        candidateMap.set(it.id, it);
      }
      if (candidateMap.size >= 8) break;
    }
    if (candidateMap.size >= 5) break;
  }

  const candidates = [...candidateMap.values()].slice(0, 8);
  if (!candidates.length) return { ok: false, item: null, checkedCount: 0 };

  const checks = await Promise.all(candidates.map(async c => ({
    item: c,
    meta: await isVideoEmbeddable(c.id)
  })));
  const validMusic = checks.find(x => x.meta?.embeddable && x.meta?.isMusic && !isLikelyPodcastOrNonMusic({
    title: x.meta.title || x.item.title,
    artist: x.meta.author || x.item.artist,
    durationSec: x.meta.durationSec || x.item.durationSec,
    category: x.meta.category
  }));
  const valid = validMusic || checks.find(x => x.meta?.embeddable);
  return {
    ok: Boolean(valid),
    item: valid?.item || null,
    checkedCount: checks.length
  };
}

async function searchYtMusicSongs(q) {
  try {
    // Official YT Music "Canciones" filter excludes podcasts, episodes & non-music talk shows
    const res = await fetch('https://music.youtube.com/youtubei/v1/search', {
      method: 'POST',
      headers: YT_HEADERS,
      body: JSON.stringify({
        context: { client: YTM_CLIENT },
        query: q,
        params: 'EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D'
      })
    });
    if (!res.ok) return [];
    const json = await res.json();
    return collectYtmResponsiveItems(json, { source: 'ytm' }).slice(0, 18);
  } catch {
    return [];
  }
}

async function searchStandardYouTubeSongs(q) {
  const { videos, playlists } = await searchStandardYouTube(q, { includePlaylists: true });
  const rawCandidates = videos.slice(0, 14);

  const checked = rawCandidates.length
    ? await Promise.all(rawCandidates.map(async item => ({
        item,
        meta: await isVideoEmbeddable(item.id)
      })))
    : [];

  const validVideos = [];
  for (const { item, meta } of checked) {
    if (!meta?.embeddable || !meta?.isMusic) continue;
    const durationSec = Number(item.durationSec || meta.durationSec || 0);
    if (durationSec > 0 && durationSec < 35) continue;
    const title = item.title || meta.title || 'Sin título';
    const artist = item.artist || meta.author || 'YouTube';
    if (NON_MUSIC_TITLE_RE.test(`${title} ${artist}`)) continue;
    validVideos.push({
      ...item,
      kind: 'video',
      title,
      artist,
      durationSec,
      durationText: item.durationText || formatDurationSec(durationSec),
      source: 'yt',
      sourceLabel: 'YouTube'
    });
  }

  // Mix in up to 4 playable music playlists so compilations & full playlists appear right alongside videos
  const topPlaylists = playlists.slice(0, 4);
  if (!topPlaylists.length) return validVideos;
  if (!validVideos.length) return topPlaylists;

  const combined = [];
  let vIdx = 0;
  let pIdx = 0;
  while ((vIdx < validVideos.length || pIdx < topPlaylists.length) && combined.length < 18) {
    for (let k = 0; k < 2 && vIdx < validVideos.length; k++, vIdx++) combined.push(validVideos[vIdx]);
    if (pIdx < topPlaylists.length) {
      combined.push(topPlaylists[pIdx]);
      pIdx++;
    }
  }
  return combined;
}

export async function searchYtMusic(query = '', { source = 'all' } = {}) {
  const q = String(query || '').trim();
  const src = ['all', 'ytm', 'yt'].includes(source) ? source : 'all';
  if (!q) return { query: '', source: src, ytmCount: 0, ytCount: 0, items: [] };
  if (/\b(p[oó]dcasts?|audiolibros?|audiobooks?|episodios?)\b/i.test(q) || /\bthe\s+wild\s+project\b/i.test(q)) {
    return { query: q, source: src, ytmCount: 0, ytCount: 0, items: [], filteredReason: 'podcasts_excluded' };
  }

  const [ytmItems, ytItems] = await Promise.all([
    src !== 'yt' ? searchYtMusicSongs(q) : Promise.resolve([]),
    src !== 'ytm' ? searchStandardYouTubeSongs(q) : Promise.resolve([])
  ]);

  const seen = new Set();
  const items = [];
  const pushUnique = (it) => {
    if (!it?.id || seen.has(it.id)) return false;
    seen.add(it.id);
    items.push(it);
    return true;
  };

  if (src === 'all') {
    const wantsCompilation = /\b(playlist|recopilatorio|recopilaci[oó]n|enganchado|megamix|mix|best\s+of|lo\s+mejor|mejores\s+canciones|para\s+jugar|1h|2h|3h|horas|album|[aá]lbum)\b/i.test(q);
    let i = 0;
    let j = 0;
    while ((i < ytmItems.length || j < ytItems.length) && items.length < 30) {
      if (wantsCompilation) {
        for (let k = 0; k < 3 && j < ytItems.length && items.length < 30; k++, j++) pushUnique(ytItems[j]);
        for (let k = 0; k < 1 && i < ytmItems.length && items.length < 30; k++, i++) pushUnique(ytmItems[i]);
      } else {
        for (let k = 0; k < 2 && i < ytmItems.length && items.length < 30; k++, i++) pushUnique(ytmItems[i]);
        for (let k = 0; k < 2 && j < ytItems.length && items.length < 30; k++, j++) pushUnique(ytItems[j]);
      }
    }
  } else {
    for (const it of (src === 'yt' ? ytItems : ytmItems)) {
      pushUnique(it);
      if (items.length >= 28) break;
    }
  }

  return {
    query: q,
    source: src,
    ytmCount: items.filter(x => x.source === 'ytm').length,
    ytCount: items.filter(x => x.source === 'yt').length,
    items
  };
}

export function extractVideoId(urlOrId = '') {
  const s = String(urlOrId || '').trim();
  if (!s) return '';
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (/(^|\.)youtu\.be$/i.test(u.hostname)) {
      const seg = u.pathname.replace(/^\/+/, '').split('/')[0];
      if (/^[A-Za-z0-9_-]{11}$/.test(seg)) return seg;
    }
    if (/(youtube\.com|music\.youtube\.com)$/i.test(u.hostname)) {
      const v = u.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const pathMatch = u.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})/);
      if (pathMatch) return pathMatch[1];
    }
  } catch { /* ignore */ }
  const fallback = s.match(/(?:[?&]v=|youtu\.be\/|\/live\/|\/embed\/)([A-Za-z0-9_-]{11})/);
  return fallback ? fallback[1] : '';
}

export async function resolveYtVideoByUrlOrId(urlOrId = '') {
  const vid = extractVideoId(urlOrId);
  if (!vid) {
    return { ok: false, error: 'Enlace de YouTube o ID inválido. Pega una URL de canción (youtube.com/watch?v=... o youtu.be/...).' };
  }
  const meta = await isVideoEmbeddable(vid);
  if (meta.status !== 'OK') {
    return { ok: false, error: 'Ese vídeo de YouTube no está disponible, es privado o fue eliminado.' };
  }
  if (!meta.embeddable) {
    return { ok: false, error: 'Ese vídeo bloquea la reproducción integrada (Error 150/153). Búscalo por título para usar otra versión.' };
  }
  if (!meta.isMusic) {
    const catNote = meta.category ? ` (categoría: ${meta.category})` : '';
    return { ok: false, error: `Contenido filtrado: este reproductor solo admite música y recopilatorios musicales (podcasts/charlas bloqueados${catNote}).` };
  }
  const isYtm = /music\.youtube\.com/i.test(String(urlOrId || ''));
  return {
    ok: true,
    item: {
      id: vid,
      title: meta.title || 'Canción de YouTube',
      artist: meta.author || (isYtm ? 'YouTube Music' : 'YouTube'),
      durationSec: Number(meta.durationSec || 0),
      durationText: formatDurationSec(meta.durationSec),
      thumb: normalizeYtThumb('', vid),
      fallbackThumb: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      source: isYtm ? 'ytm' : 'yt',
      sourceLabel: isYtm ? 'YT Music' : 'YouTube'
    }
  };
}

export function extractPlaylistId(urlOrId = '') {
  const s = String(urlOrId || '').trim();
  if (!s) return '';
  const m = s.match(/[?&]list=([A-Za-z0-9_-]+)/);
  if (m) return m[1];
  if (/^(PL|OLAK|RD|UU|FL|LL)[A-Za-z0-9_-]+$/.test(s)) return s;
  return '';
}

function extractYtPlaylistPageTracks(j) {
  const ytItems = [];
  const seen = new Set();
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const child of node) walk(child);
      return;
    }
    const pv = node.playlistVideoRenderer;
    if (pv?.videoId && !seen.has(pv.videoId)) {
      seen.add(pv.videoId);
      const t = (pv.title?.runs || []).map(r => r.text).join('') || 'Track';
      const a = (pv.shortBylineText?.runs || []).map(r => r.text).join('') || 'YouTube';
      const durTxt = pv.lengthText?.simpleText || '';
      if (!NON_MUSIC_TITLE_RE.test(`${t} ${a}`)) {
        ytItems.push({
          id: pv.videoId,
          kind: 'video',
          title: t,
          artist: a,
          durationText: durTxt,
          durationSec: parseDurationText(durTxt),
          thumb: normalizeYtThumb(pv.thumbnail?.thumbnails?.slice(-1)?.[0]?.url, pv.videoId),
          fallbackThumb: `https://i.ytimg.com/vi/${pv.videoId}/hqdefault.jpg`,
          source: 'yt',
          sourceLabel: 'YouTube'
        });
      }
      return;
    }
    const lk = node.lockupViewModel;
    if (lk?.contentId && lk.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO' && !seen.has(lk.contentId)) {
      seen.add(lk.contentId);
      const t = lk.metadata?.lockupMetadataViewModel?.title?.content || lk.rendererContext?.accessibilityContext?.label || 'Track';
      const rows = lk.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows || [];
      const a = rows[0]?.metadataParts?.[0]?.text?.content || 'YouTube';
      const overlays = lk.contentImage?.thumbnailViewModel?.overlays || [];
      const durTxt = overlays[0]?.thumbnailBottomOverlayViewModel?.badges?.[0]?.thumbnailBadgeViewModel?.text || '';
      const rawImg = lk.contentImage?.thumbnailViewModel?.image?.sources?.slice(-1)?.[0]?.url || '';
      if (!NON_MUSIC_TITLE_RE.test(`${t} ${a}`)) {
        ytItems.push({
          id: lk.contentId,
          kind: 'video',
          title: t,
          artist: a,
          durationText: durTxt,
          durationSec: parseDurationText(durTxt),
          thumb: normalizeYtThumb(rawImg, lk.contentId),
          fallbackThumb: `https://i.ytimg.com/vi/${lk.contentId}/hqdefault.jpg`,
          source: 'yt',
          sourceLabel: 'YouTube'
        });
      }
      return;
    }
    for (const val of Object.values(node)) {
      if (val && typeof val === 'object') walk(val);
    }
  }
  walk(j);
  return ytItems;
}

export async function getYtPlaylistTracks(urlOrId = '') {
  const listId = extractPlaylistId(urlOrId);
  if (!listId) {
    return { ok: false, error: 'Enlace inválido: pega una URL con ?list=PL... de YouTube o YouTube Music', items: [] };
  }

  let bestResult = null;
  try {
    const res = await fetch('https://music.youtube.com/youtubei/v1/browse', {
      method: 'POST',
      headers: YT_HEADERS,
      body: JSON.stringify({
        context: { client: YTM_CLIENT },
        browseId: listId.startsWith('VL') ? listId : `VL${listId}`
      })
    });
    if (res.ok) {
      const json = await res.json();
      const title =
        json?.header?.musicResponsiveHeaderRenderer?.title?.runs?.[0]?.text
        || json?.header?.musicDetailHeaderRenderer?.title?.runs?.[0]?.text
        || `Playlist (${listId.slice(0, 12)})`;
      const items = collectYtmResponsiveItems(json);
      if (items.length > 0) {
        bestResult = { ok: true, listId, title, items };
        // Non-PL playlists (OLAK albums, etc.) are complete in YT Music browse
        if (!listId.startsWith('PL')) return bestResult;
      }
    }
  } catch { /* fallback */ }

  // Also check standard YouTube playlist page for PL... playlists so compilation videos skipped by YT Music are never lost
  if (!bestResult || listId.startsWith('PL')) {
    try {
      const wr = await fetch(`https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}`, {
        headers: {
          'Accept-Language': YT_HEADERS['Accept-Language'],
          'User-Agent': YT_HEADERS['User-Agent']
        }
      });
      if (wr.ok) {
        const html = await wr.text();
        const m = html.match(/var ytInitialData = (\{[\s\S]*?\});(?:var|const|let|<\/script>)/);
        if (m) {
          const j = JSON.parse(m[1]);
          const title = j?.metadata?.playlistMetadataRenderer?.title || bestResult?.title || `Playlist (${listId.slice(0, 12)})`;
          const ytItems = extractYtPlaylistPageTracks(j);
          if (ytItems.length > (bestResult?.items?.length || 0)) {
            return { ok: true, listId, title, items: ytItems };
          }
        }
      }
    } catch { /* fallback */ }
  }
  if (bestResult) return bestResult;

  // Fallback for Radio / Mix playlists (RD...) via next endpoint
  try {
    const nx = await fetch('https://music.youtube.com/youtubei/v1/next', {
      method: 'POST',
      headers: YT_HEADERS,
      body: JSON.stringify({ context: { client: YTM_CLIENT }, playlistId: listId })
    });
    if (nx.ok) {
      const nj = await nx.json();
      const items = extractPlaylistPanelTracks(nj);
      if (items.length > 0) {
        return { ok: true, listId, title: `Mix (${listId.slice(0, 12)})`, items };
      }
    }
  } catch { /* ignore */ }

  return {
    ok: false,
    error: 'No se pudieron leer canciones. Si es tu playlist privada en YouTube Music, cámbiala a "Oculto" (Unlisted) o "Pública" para poder cargarla sin login.',
    items: []
  };
}

function extractPlaylistPanelTracks(json) {
  const items = [];
  const seen = new Set();
  const stack = [json];
  while (stack.length) {
    const cur = stack.pop();
    if (!cur || typeof cur !== 'object') continue;
    if (cur.playlistPanelVideoRenderer?.videoId) {
      const v = cur.playlistPanelVideoRenderer;
      if (!seen.has(v.videoId)) {
        seen.add(v.videoId);
        const durTxt = v.lengthText?.simpleText || '';
        const durationSec = parseDurationText(durTxt);
        const title = (v.title?.runs || []).map(r => r.text).join('') || 'Track';
        const rawAuthor = (v.longBylineText?.runs || []).map(r => r.text).join('').split('•')[0].trim();
        const artist = rawAuthor || 'YouTube Music';
        if (!isLikelyPodcastOrNonMusic({ title, artist, durationSec })) {
          items.push({
            id: v.videoId,
            title,
            artist,
            durationText: durTxt,
            durationSec,
            thumb: normalizeYtThumb(v.thumbnail?.thumbnails?.slice(-1)?.[0]?.url, v.videoId),
            fallbackThumb: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
            source: 'ytm',
            sourceLabel: 'YT Music'
          });
        }
      }
    } else if (Array.isArray(cur)) {
      for (let i = cur.length - 1; i >= 0; i--) stack.push(cur[i]);
    } else {
      for (const val of Object.values(cur)) {
        if (val && typeof val === 'object') stack.push(val);
      }
    }
  }
  return items;
}

export async function getYtRadioUpNext(videoId = '') {
  const vid = String(videoId || '').trim();
  if (!vid) return { items: [] };
  try {
    const res = await fetch('https://music.youtube.com/youtubei/v1/next', {
      method: 'POST',
      headers: YT_HEADERS,
      body: JSON.stringify({
        context: { client: YTM_CLIENT },
        videoId: vid,
        playlistId: `RDAMVM${vid}`
      })
    });
    if (!res.ok) return { items: [] };
    const json = await res.json();
    const items = extractPlaylistPanelTracks(json).filter(x => x.id !== vid);
    return { videoId: vid, items: items.slice(0, 25) };
  } catch {
    return { items: [] };
  }
}
