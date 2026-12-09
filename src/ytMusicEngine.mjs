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

function collectYtmResponsiveItems(root) {
  const results = [];
  const seen = new Set();
  const stack = [root];
  while (stack.length) {
    const cur = stack.pop();
    if (!cur || typeof cur !== 'object') continue;
    if (cur.musicResponsiveListItemRenderer) {
      const m = cur.musicResponsiveListItemRenderer;
      const vid =
        m.playlistItemData?.videoId ||
        m.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
      if (vid && !seen.has(vid)) {
        seen.add(vid);
        const cols = (m.flexColumns || []).map(fc =>
          (fc.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []).map(r => r.text).join('')
        );
        const rawSub = cols[1] || '';
        const durFromSub = rawSub.match(/\b(\d{1,2}:\d{2}(?::\d{2})?)\b/)?.[1] || '';
        const durFixed = (m.fixedColumns || [])[0]?.musicResponsiveListItemFixedColumnRenderer?.text?.runs?.[0]?.text || '';
        const durTxt = durFixed || durFromSub;
        const cleanSub = rawSub.replace(/^(Canción|Vídeo|Video|Episodio|Song|Track)\s*•\s*/i, '').trim();
        const rawThumb = m.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)?.[0]?.url || '';
        const thumb = normalizeYtThumb(rawThumb, vid);
        results.push({
          id: vid,
          title: cols[0] || 'Sin título',
          artist: cleanSub || 'YouTube Music',
          durationText: durTxt,
          durationSec: parseDurationText(durTxt),
          thumb,
          fallbackThumb: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`
        });
      }
    } else if (Array.isArray(cur)) {
      for (let i = cur.length - 1; i >= 0; i--) stack.push(cur[i]);
    } else {
      for (const val of Object.values(cur)) {
        if (val && typeof val === 'object') stack.push(val);
      }
    }
  }
  return results;
}

export async function searchYtMusic(query = '') {
  const q = String(query || '').trim();
  if (!q) return { query: '', items: [] };

  const seen = new Set();
  const items = [];

  try {
    const res = await fetch('https://music.youtube.com/youtubei/v1/search', {
      method: 'POST',
      headers: YT_HEADERS,
      body: JSON.stringify({ context: { client: YTM_CLIENT }, query: q })
    });
    if (res.ok) {
      const json = await res.json();
      for (const it of collectYtmResponsiveItems(json)) {
        if (!seen.has(it.id)) {
          seen.add(it.id);
          items.push(it);
        }
      }
    }
  } catch { /* fallback below */ }

  if (items.length < 6) {
    try {
      const wr = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, {
        headers: {
          'Accept-Language': YT_HEADERS['Accept-Language'],
          'User-Agent': YT_HEADERS['User-Agent']
        }
      });
      if (wr.ok) {
        const html = await wr.text();
        const m = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
        if (m) {
          const j = JSON.parse(m[1]);
          const contents = j?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
          for (const sec of contents) {
            const list = sec?.itemSectionRenderer?.contents || [];
            for (const entry of list) {
              const v = entry?.videoRenderer;
              if (!v?.videoId || seen.has(v.videoId)) continue;
              seen.add(v.videoId);
              const durTxt = v.lengthText?.simpleText || '';
              items.push({
                id: v.videoId,
                title: v.title?.runs?.[0]?.text || 'Sin título',
                artist: v.ownerText?.runs?.[0]?.text || 'YouTube',
                durationText: durTxt,
                durationSec: parseDurationText(durTxt),
                thumb: normalizeYtThumb(v.thumbnail?.thumbnails?.slice(-1)?.[0]?.url, v.videoId),
                fallbackThumb: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`
              });
            }
          }
        }
      }
    } catch { /* ignore */ }
  }

  return { query: q, items: items.slice(0, 28) };
}

export function extractPlaylistId(urlOrId = '') {
  const s = String(urlOrId || '').trim();
  if (!s) return '';
  const m = s.match(/[?&]list=([A-Za-z0-9_-]+)/);
  if (m) return m[1];
  if (/^(PL|OLAK|RD|UU|FL|LL)[A-Za-z0-9_-]+$/.test(s)) return s;
  return '';
}

export async function getYtPlaylistTracks(urlOrId = '') {
  const listId = extractPlaylistId(urlOrId);
  if (!listId) {
    return { ok: false, error: 'Enlace inválido: pega una URL con ?list=PL... de YouTube o YouTube Music', items: [] };
  }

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
        return { ok: true, listId, title, items };
      }
    }
  } catch { /* fallback */ }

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
        const rawAuthor = (v.longBylineText?.runs || []).map(r => r.text).join('').split('•')[0].trim();
        items.push({
          id: v.videoId,
          title: (v.title?.runs || []).map(r => r.text).join('') || 'Track',
          artist: rawAuthor || 'YouTube Music',
          durationText: durTxt,
          durationSec: parseDurationText(durTxt),
          thumb: normalizeYtThumb(v.thumbnail?.thumbnails?.slice(-1)?.[0]?.url, v.videoId),
          fallbackThumb: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`
        });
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
