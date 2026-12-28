import type { Track } from '../types/music';
import {
  cleanMetadataNoise,
  isGenericAlbum,
  isGenericArtist,
  lookupFullTrackMetadata,
  type EnrichedTrackMeta,
} from './itunesApi';

interface DeezerTrackItem {
  id: number;
  title: string;
  title_short?: (string) | undefined;
  duration?: (number) | undefined;
  explicit_lyrics?: (boolean) | undefined;
  track_position?: (number) | undefined;
  artist?: ({ id?: (number) | undefined; name?: (string) | undefined; picture_big?: (string) | undefined; picture_xl?: (string) | undefined }) | undefined;
  album?: ({
    id?: (number) | undefined;
    title?: (string) | undefined;
    cover_big?: (string) | undefined;
    cover_xl?: (string) | undefined;
    cover_medium?: (string) | undefined;
    release_date?: (string) | undefined;
  }) | undefined;
}

interface DeezerSearchResponse {
  data?: (DeezerTrackItem[]) | undefined;
  error?: ({ type?: (string) | undefined; message?: (string) | undefined; code?: (number) | undefined }) | undefined;
}

function normalize(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strip only featuring clauses (feat. / ft. / featuring), NEVER splitting duos like "Djadja & Dinaz".
 */
export function stripFeaturing(str: string): string {
  return str
    .replace(/\s*[\[(]?(?:feat\.?|ft\.?|featuring)\s+[^)\]]+[\])]?/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

let jsonpCounter = 0;

function fetchDeezerJsonp<T>(pathWithQuery: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const cbName = `__am_dz_cb_${Date.now()}_${++jsonpCounter}`;
    const sep = pathWithQuery.includes('?') ? '&' : '?';
    const script = document.createElement('script');
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Deezer JSONP timeout'));
    }, 8000);

    const cleanup = () => {
      window.clearTimeout(timeout);
      delete (window as unknown as Record<string, unknown>)[cbName];
      script.remove();
    };

    (window as unknown as Record<string, unknown>)[cbName] = (payload: T) => {
      cleanup();
      resolve(payload);
    };

    script.onerror = () => {
      cleanup();
      reject(new Error('Deezer JSONP error'));
    };

    script.src = `https://api.deezer.com${pathWithQuery}${sep}output=jsonp&callback=${cbName}`;
    document.head.appendChild(script);
  });
}

const deezerCache = new Map<string, DeezerTrackItem[]>();

async function queryDeezer(pathWithQuery: string): Promise<DeezerTrackItem[]> {
  if (deezerCache.has(pathWithQuery)) {
    return deezerCache.get(pathWithQuery)!;
  }

  let data: DeezerSearchResponse | null = null;

  // 1. Try local Vite proxy or Netlify Function (/api/deezer/*)
  try {
    const res = await fetch(`/api/deezer${pathWithQuery}`);
    if (res.ok && (res.headers.get('content-type') || '').includes('json')) {
      data = (await res.json()) as DeezerSearchResponse;
    }
  } catch {
    // Fall through to JSONP
  }

  // 2. Lovable / static production fallback: Deezer official JSONP (100% browser client-side!)
  if (!data) {
    try {
      data = await fetchDeezerJsonp<DeezerSearchResponse>(pathWithQuery);
    } catch {
      return [];
    }
  }

  // Respect Deezer quota error (code 4) with a brief pause & single retry
  if (data?.error?.code === 4) {
    await new Promise((r) => setTimeout(r, 1400));
    try {
      if (import.meta.env.DEV) {
        const res = await fetch(`/api/deezer${pathWithQuery}`);
        if (res.ok) data = (await res.json()) as DeezerSearchResponse;
      } else {
        data = await fetchDeezerJsonp<DeezerSearchResponse>(pathWithQuery);
      }
    } catch {
      return [];
    }
  }

  const items = data?.data || [];
  deezerCache.set(pathWithQuery, items);
  return items;
}

function scoreCandidate(
  candidate: DeezerTrackItem,
  normTitle: string,
  normArtist: string,
  durationSec?: (number) | undefined
): number {
  const cTitleFull = normalize(stripFeaturing(candidate.title || ''));
  const cTitleShort = normalize(stripFeaturing(candidate.title_short || candidate.title || ''));
  const cArtist = normalize(candidate.artist?.name || '');
  const cAlbum = normalize(candidate.album?.title || '');

  let titleScore = 0;
  if (cTitleShort === normTitle || cTitleFull === normTitle) {
    titleScore = 65;
  } else if (
    normTitle.length >= 3 &&
    (cTitleShort.includes(normTitle) ||
      normTitle.includes(cTitleShort) ||
      cTitleFull.includes(normTitle))
  ) {
    titleScore = 44;
  } else {
    const words = normTitle.split(' ').filter((w) => w.length > 2);
    if (words.length > 0) {
      const hits = words.filter((w) => cTitleFull.includes(w)).length;
      titleScore = Math.round((hits / words.length) * 34);
    }
  }

  if (titleScore < 25) return -100;

  let artistScore = 0;
  if (normArtist) {
    if (cArtist === normArtist) {
      artistScore = 60;
    } else if (cArtist.includes(normArtist) || normArtist.includes(cArtist)) {
      artistScore = 42;
    } else {
      const words = normArtist.split(' ').filter((w) => w.length > 2);
      const hits = words.filter((w) => cArtist.includes(w)).length;
      if (words.length > 0 && hits > 0) {
        artistScore = Math.round((hits / words.length) * 32);
      } else {
        // Hard reject mismatched artists (prevents Naps -> Gims or Djadja & Dinaz -> Aya Nakamura!)
        return -100;
      }
    }
  }

  let bonus = 0;
  if (durationSec && durationSec > 35 && candidate.duration && candidate.duration > 35) {
    const diff = Math.abs(candidate.duration - durationSec);
    if (diff <= 4) bonus += 16;
    else if (diff <= 10) bonus += 8;
    else if (diff > 60) bonus -= 15;
  }

  // Penalize karaoke/tribute/compilations; reward real studio albums
  if (/karaoke|tribute|cover|instrumental|ringtone|sped up|slowed/i.test(`${candidate.title} ${cArtist} ${cAlbum}`)) {
    bonus -= 60;
  }
  if (/greatest hits|best of|compilation|hits 20\d\d|top \d+|rap francais 20|skyrock|nrj/i.test(cAlbum)) {
    bonus -= 18;
  }
  if (cAlbum && cAlbum !== cTitleShort && !cAlbum.endsWith(' single')) {
    bonus += 12;
  }

  return titleScore + artistScore + bonus;
}

function deezerToMeta(item: DeezerTrackItem): EnrichedTrackMeta {
  return {
    title: item.title || item.title_short || 'Sans titre',
    artist: item.artist?.name || 'Artiste inconnu',
    album: item.album?.title || 'Single',
    artworkUrl:
      item.album?.cover_big ||
      item.album?.cover_xl ||
      item.album?.cover_medium ||
      '',
    releaseYear: item.album?.release_date ? item.album.release_date.slice(0, 4) : undefined,
    trackNumber: item.track_position,
    explicit: item.explicit_lyrics,
  };
}

function extractCleanQueryParts(track: Track): { title: string; artist: string } {
  let title = cleanMetadataNoise(track.title || '');
  let artist = !isGenericArtist(track.artist) ? cleanMetadataNoise(track.artist) : '';

  // Fix accidentally truncated "Djadja" or "Artist - Title" inside title
  if (!artist && title.includes(' - ')) {
    const [left, ...rest] = title.split(/\s+[-–—]\s+/);
    if (left?.trim() && rest.join(' - ').trim()) {
      artist = left.trim();
      title = rest.join(' - ').trim();
    }
  }

  return {
    title: stripFeaturing(title),
    artist: stripFeaturing(artist),
  };
}

function findBestInPool(
  pool: DeezerTrackItem[],
  normTitle: string,
  normArtist: string,
  durationSec?: (number) | undefined
): DeezerTrackItem | null {
  let best: DeezerTrackItem | null = null;
  let bestScore = -1;
  for (const item of pool) {
    const score = scoreCandidate(item, normTitle, normArtist, durationSec);
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  const threshold = normArtist ? 72 : 52;
  return best && bestScore >= threshold ? best : null;
}

/**
 * Lookup a single track with Deezer first (high rate limit + exact French/global albums),
 * falling back to iTunes only if Deezer finds no confident match.
 */
export async function lookupBestMetadata(
  rawTitle: string,
  rawArtist?: (string) | undefined,
  durationSec?: (number) | undefined
): Promise<EnrichedTrackMeta | null> {
  const title = stripFeaturing(cleanMetadataNoise(rawTitle || ''));
  const artist = rawArtist && !isGenericArtist(rawArtist) ? stripFeaturing(cleanMetadataNoise(rawArtist)) : '';
  const normTitle = normalize(title);
  const normArtist = normalize(artist);

  if (!normTitle) return null;

  // 1. Try Deezer precise search (artist + track)
  const queries: string[] = [];
  if (artist) {
    queries.push(`/search?q=${encodeURIComponent(`artist:"${artist}" track:"${title}"`)}&limit=10`);
    queries.push(`/search?q=${encodeURIComponent(`${artist} ${title}`)}&limit=12`);
  } else {
    queries.push(`/search?q=${encodeURIComponent(title)}&limit=12`);
  }

  for (const q of queries) {
    const items = await queryDeezer(q);
    const match = findBestInPool(items, normTitle, normArtist, durationSec);
    if (match) {
      const meta = deezerToMeta(match);
      if (meta.artworkUrl) return meta;
    }
  }

  // 2. Fallback to iTunes Search API
  return await lookupFullTrackMetadata(rawTitle, rawArtist, durationSec);
}

/**
 * Ultra-fast batch enricher for large libraries (200-1000+ songs):
 * Phase 1: Fetches each artist's top 100 catalog tracks from Deezer (1 call per artist!)
 * Phase 2: Individual Deezer search for remaining unmatched tracks
 * Emits incremental updates via onBatchUpdate so UI & storage update live!
 */
export async function batchEnrichTracks(
  allTracks: Track[],
  options: {
    forceAll?: (boolean) | undefined;
    onProgress?: ((current: number, total: number, matched: number) => void) | undefined;
    onBatchUpdate?: ((updatedAllTracks: Track[]) => void) | undefined;
  } = {}
): Promise<{ tracks: Track[]; updatedCount: number }> {
  const { forceAll = false, onProgress, onBatchUpdate } = options;

  const targets = allTracks.filter(
    (t) => forceAll || isGenericAlbum(t.album) || isGenericArtist(t.artist)
  );
  if (targets.length === 0) {
    return { tracks: allTracks, updatedCount: 0 };
  }

  const total = targets.length;
  const updatedById = new Map<string, Track>();
  let processed = 0;
  let updatedCount = 0;

  const applyMeta = (t: Track, meta: EnrichedTrackMeta) => {
    updatedById.set(t.id, {
      ...t,
      title: meta.title || t.title,
      artist: meta.artist || t.artist,
      album: meta.album || t.album,
      artworkUrl: meta.artworkUrl || t.artworkUrl,
      genre: meta.genre || t.genre,
      releaseYear: meta.releaseYear || t.releaseYear,
      trackNumber: meta.trackNumber || t.trackNumber,
      explicit: meta.explicit ?? t.explicit,
    });
    updatedCount++;
  };

  const emitSnapshot = () => {
    if (onBatchUpdate && updatedById.size > 0) {
      onBatchUpdate(allTracks.map((t) => updatedById.get(t.id) || t));
    }
  };

  // Phase 1: Group targets by known artist and fetch 100 tracks per artist from Deezer
  const byArtist = new Map<string, { displayArtist: string; tracks: Track[] }>();
  const noArtistTracks: Track[] = [];

  for (const t of targets) {
    const { artist } = extractCleanQueryParts(t);
    const normA = normalize(artist);
    if (normA && normA.length >= 2) {
      const group = byArtist.get(normA);
      if (group) group.tracks.push(t);
      else byArtist.set(normA, { displayArtist: artist, tracks: [t] });
    } else {
      noArtistTracks.push(t);
    }
  }

  const remainingForPhase2: Track[] = [...noArtistTracks];

  // Fetch artist pools (only 1 call per artist!)
  let artistIdx = 0;
  for (const [normArtist, group] of byArtist.entries()) {
    artistIdx++;
    // Only batch-fetch artist catalog if artist has >= 2 songs
    if (group.tracks.length >= 2) {
      const pool = await queryDeezer(
        `/search?q=${encodeURIComponent(`artist:"${group.displayArtist}"`)}&limit=100`
      );
      for (const t of group.tracks) {
        const { title } = extractCleanQueryParts(t);
        const match = findBestInPool(pool, normalize(title), normArtist, t.duration);
        if (match) {
          applyMeta(t, deezerToMeta(match));
          processed++;
          onProgress?.(processed, total, updatedCount);
        } else {
          remainingForPhase2.push(t);
        }
      }
      if (artistIdx % 3 === 0) emitSnapshot();
      await new Promise((r) => setTimeout(r, 120));
    } else {
      remainingForPhase2.push(...group.tracks);
    }
  }

  emitSnapshot();

  // Phase 2: Precise per-track Deezer lookup for any remaining songs
  for (let i = 0; i < remainingForPhase2.length; i++) {
    const t = remainingForPhase2[i];
    if (!t) continue;
    const { title, artist } = extractCleanQueryParts(t);
    const normTitle = normalize(title);
    const normArtist = normalize(artist);

    if (normTitle) {
      const q = artist
        ? `/search?q=${encodeURIComponent(`${artist} ${title}`)}&limit=10`
        : `/search?q=${encodeURIComponent(title)}&limit=10`;
      const items = await queryDeezer(q);
      const match = findBestInPool(items, normTitle, normArtist, t.duration);
      if (match) {
        applyMeta(t, deezerToMeta(match));
      }
    }

    processed++;
    onProgress?.(processed, total, updatedCount);

    if ((i + 1) % 6 === 0) {
      emitSnapshot();
    }
    // Deezer allows 50 req / 5s -> 125ms spacing stays smoothly under the limit
    if (i + 1 < remainingForPhase2.length) {
      await new Promise((r) => setTimeout(r, 125));
    }
  }

  const finalTracks = allTracks.map((t) => updatedById.get(t.id) || t);
  onBatchUpdate?.(finalTracks);
  return { tracks: finalTracks, updatedCount };
}
