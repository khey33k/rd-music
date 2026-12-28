import type { Album, ArtistSummary, RadioStation, Track } from '../types/music';
import { generateFallbackArtwork } from '../utils/format';

interface ITunesResult {
  wrapperType?: (string) | undefined;
  kind?: (string) | undefined;
  trackId?: (number) | undefined;
  collectionId?: (number) | undefined;
  artistId?: (number) | undefined;
  trackName?: (string) | undefined;
  collectionName?: (string) | undefined;
  artistName?: (string) | undefined;
  previewUrl?: (string) | undefined;
  artworkUrl100?: (string) | undefined;
  artworkUrl60?: (string) | undefined;
  trackTimeMillis?: (number) | undefined;
  primaryGenreName?: (string) | undefined;
  releaseDate?: (string) | undefined;
  trackExplicitness?: (string) | undefined;
  collectionExplicitness?: (string) | undefined;
  trackNumber?: (number) | undefined;
  trackCount?: (number) | undefined;
}

const cache = new Map<string, unknown>();

export function upgradeArtwork(url?: (string) | undefined, size = 600): string {
  if (!url) return generateFallbackArtwork('music');
  return url.replace(/\d+x\d+bb/, `${size}x${size}bb`);
}

async function fetchITunes<T>(path: string): Promise<T> {
  if (cache.has(path)) {
    return cache.get(path) as T;
  }

  // Prefer direct iTunes Search API (supports CORS natively); fall back to local Vite proxy
  const urls = [`https://itunes.apple.com${path}`, `/api/itunes${path}`];
  let lastError: unknown = null;

  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const json = (await res.json()) as T;
      cache.set(path, json);
      return json;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Impossible de contacter le catalogue iTunes');
}

function mapITunesTrack(item: ITunesResult): Track | null {
  if (!item.trackId || !item.trackName || !item.previewUrl) return null;
  return {
    id: `itunes-${item.trackId}`,
    title: item.trackName,
    artist: item.artistName || 'Artiste inconnu',
    album: item.collectionName || 'Single',
    artworkUrl: upgradeArtwork(item.artworkUrl100 || item.artworkUrl60, 600),
    audioUrl: item.previewUrl,
    duration: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : 30,
    source: 'itunes',
    genre: item.primaryGenreName,
    releaseYear: item.releaseDate ? item.releaseDate.slice(0, 4) : undefined,
    explicit: item.trackExplicitness === 'explicit',
    albumId: item.collectionId ? `itunes-album-${item.collectionId}` : undefined,
    artistId: item.artistId ? `itunes-artist-${item.artistId}` : undefined,
    trackNumber: item.trackNumber,
    audioQuality: 'Aperçu',
  };
}

function mapITunesAlbum(item: ITunesResult): Album | null {
  if (!item.collectionId || !item.collectionName) return null;
  return {
    id: `itunes-album-${item.collectionId}`,
    title: item.collectionName,
    artist: item.artistName || 'Artiste inconnu',
    artworkUrl: upgradeArtwork(item.artworkUrl100 || item.artworkUrl60, 600),
    genre: item.primaryGenreName,
    releaseYear: item.releaseDate ? item.releaseDate.slice(0, 4) : undefined,
    trackCount: item.trackCount,
    explicit: item.collectionExplicitness === 'explicit',
    source: 'itunes',
  };
}

export async function searchITunesSongs(term: string, limit = 25, country = 'FR'): Promise<Track[]> {
  if (!term.trim()) return [];
  const data = await fetchITunes<{ results?: (ITunesResult[]) | undefined }>(
    `/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=${limit}&country=${country}`
  );
  const seen = new Set<string>();
  const tracks: Track[] = [];
  for (const raw of data.results || []) {
    const t = mapITunesTrack(raw);
    if (t && !seen.has(t.id)) {
      seen.add(t.id);
      tracks.push(t);
    }
  }
  return tracks;
}

export async function searchITunesAlbums(term: string, limit = 14, country = 'FR'): Promise<Album[]> {
  if (!term.trim()) return [];
  const data = await fetchITunes<{ results?: (ITunesResult[]) | undefined }>(
    `/search?term=${encodeURIComponent(term)}&media=music&entity=album&limit=${limit}&country=${country}`
  );
  const seen = new Set<string>();
  const albums: Album[] = [];
  for (const raw of data.results || []) {
    const a = mapITunesAlbum(raw);
    if (a && !seen.has(a.id)) {
      seen.add(a.id);
      albums.push(a);
    }
  }
  return albums;
}

export async function searchITunesAll(query: string): Promise<{
  songs: Track[];
  albums: Album[];
  artists: ArtistSummary[];
}> {
  const [songs, albums] = await Promise.all([
    searchITunesSongs(query, 24),
    searchITunesAlbums(query, 12),
  ]);

  // Derive top artists with real artwork from matched songs & albums
  const artistMap = new Map<string, ArtistSummary>();
  for (const s of songs) {
    const key = s.artist.toLowerCase();
    if (!artistMap.has(key)) {
      artistMap.set(key, {
        id: s.artistId || `artist-${encodeURIComponent(s.artist)}`,
        name: s.artist,
        genre: s.genre,
        artworkUrl: s.artworkUrl,
      });
    }
  }
  for (const a of albums) {
    const key = a.artist.toLowerCase();
    if (!artistMap.has(key)) {
      artistMap.set(key, {
        id: `artist-${encodeURIComponent(a.artist)}`,
        name: a.artist,
        genre: a.genre,
        artworkUrl: a.artworkUrl,
      });
    }
  }

  return {
    songs,
    albums,
    artists: Array.from(artistMap.values()).slice(0, 8),
  };
}

export async function lookupITunesAlbum(albumId: string): Promise<{ album: Album | null; tracks: Track[] }> {
  const numericId = albumId.replace('itunes-album-', '');
  const data = await fetchITunes<{ results?: (ITunesResult[]) | undefined }>(
    `/lookup?id=${encodeURIComponent(numericId)}&entity=song&country=FR`
  );
  let album: Album | null = null;
  const tracks: Track[] = [];
  for (const item of data.results || []) {
    if (item.wrapperType === 'collection') {
      album = mapITunesAlbum(item);
    } else if (item.wrapperType === 'track') {
      const t = mapITunesTrack(item);
      if (t) tracks.push(t);
    }
  }
  tracks.sort((a, b) => (a.trackNumber || 0) - (b.trackNumber || 0));
  return { album, tracks };
}

export interface EnrichedTrackMeta {
  title: string;
  artist: string;
  album: string;
  artworkUrl: string;
  genre?: (string) | undefined;
  releaseYear?: (string) | undefined;
  trackNumber?: (number) | undefined;
  explicit?: (boolean) | undefined;
}

function normalizeForMatch(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanMetadataNoise(raw: string): string {
  return raw
    .replace(/\.[^/.]{2,5}$/i, '') // trailing file extension if any
    .replace(/_/g, ' ')
    .replace(/@\w+/g, '') // @DeezerMusicBot etc.
    .replace(/^\d{1,3}\s*[-.)]\s+/, '') // leading track number "01 - "
    .replace(
      /[\[(](?:official\s*(?:music\s*)?video|clip\s*officiel|official\s*audio|audio\s*officiel|lyrics?|paroles?|hd|hq|320\s*kbps|flac|remastered\s*\d*|visualizer)[^\])]*[\])]/gi,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();
}

const GENERIC_ARTISTS = new Set([
  '',
  'artiste inconnu',
  'unknown artist',
  'unknown',
  'fichier local',
  'bot telegram',
  'mon bot telegram',
  'audio telegram',
  'app music',
]);

export function isGenericArtist(artist?: (string) | undefined): boolean {
  if (!artist) return true;
  const n = normalizeForMatch(artist);
  return GENERIC_ARTISTS.has(n) || n.startsWith('canal ') || n.startsWith('chat ');
}

export function isGenericAlbum(album?: (string) | undefined): boolean {
  if (!album) return true;
  const n = normalizeForMatch(album);
  return (
    !n ||
    n === 'single' ||
    n === 'bot telegram' ||
    n === 'fichiers importes' ||
    n === 'unknown album' ||
    n.startsWith('canal ') ||
    n.startsWith('telegram ')
  );
}

export async function lookupFullTrackMetadata(
  rawTitle: string,
  rawArtist?: (string) | undefined,
  durationSec?: (number) | undefined
): Promise<EnrichedTrackMeta | null> {
  try {
    let title = cleanMetadataNoise(rawTitle || '');
    let artist = rawArtist && !isGenericArtist(rawArtist) ? cleanMetadataNoise(rawArtist) : '';

    // Handle "Artist - Title" embedded in title when artist is generic
    if (!artist && title.includes(' - ')) {
      const [left, ...rest] = title.split(' - ');
      if (left?.trim() && rest.join(' - ').trim()) {
        artist = left.trim();
        title = rest.join(' - ').trim();
      }
    }

    // Strip featuring clauses for a cleaner search query (while keeping them for scoring)
    const coreTitle = title.replace(/\s*[\[(]?(?:feat\.?|ft\.?|featuring)\s+[^)\]]+[\])]?/gi, '').trim();
    const coreArtist = artist.replace(/\s*(?:feat\.?|ft\.?|featuring|&|,|x)\s+.+$/i, '').trim();

    const query = `${coreArtist} ${coreTitle}`.trim();
    if (!query || query.length < 2) return null;

    let candidates = await searchITunesSongs(query, 10);
    // Retry with title only if combined query returned nothing
    if (candidates.length === 0 && coreArtist && coreTitle.length >= 3) {
      candidates = await searchITunesSongs(coreTitle, 10);
    }
    if (candidates.length === 0) return null;

    const normTitle = normalizeForMatch(coreTitle || title);
    const normArtist = normalizeForMatch(coreArtist || artist);

    let best: Track | null = null;
    let bestScore = -1;

    for (const c of candidates) {
      const cTitle = normalizeForMatch(
        c.title.replace(/\s*[\[(]?(?:feat\.?|ft\.?|featuring)\s+[^)\]]+[\])]?/gi, '')
      );
      const cArtist = normalizeForMatch(c.artist);
      const cAlbum = normalizeForMatch(c.album);

      let score = 0;

      // Title match
      if (cTitle === normTitle) score += 60;
      else if (normTitle && (cTitle.includes(normTitle) || normTitle.includes(cTitle))) score += 40;
      else {
        const titleWords = normTitle.split(' ').filter((w) => w.length > 2);
        const hits = titleWords.filter((w) => cTitle.includes(w)).length;
        if (titleWords.length > 0) score += Math.round((hits / titleWords.length) * 30);
      }

      // Artist match
      if (normArtist) {
        if (cArtist === normArtist) score += 50;
        else if (cArtist.includes(normArtist) || normArtist.includes(cArtist)) score += 35;
        else {
          const artistWords = normArtist.split(' ').filter((w) => w.length > 2);
          const hits = artistWords.filter((w) => cArtist.includes(w)).length;
          if (artistWords.length > 0) score += Math.round((hits / artistWords.length) * 25);
        }
      }

      // Duration proximity bonus
      if (durationSec && durationSec > 35 && c.duration > 35) {
        const diff = Math.abs(c.duration - durationSec);
        if (diff <= 4) score += 15;
        else if (diff <= 10) score += 8;
      }

      // Prefer real studio albums over "- Single", compilations, or karaoke/tribute covers
      if (/karaoke|tribute|instrumental cover|lullaby|ringtone/i.test(`${c.title} ${c.artist} ${c.album}`)) {
        score -= 60;
      }
      if (/greatest hits|best of|compilation|hits 20\d\d|top \d+|now that/i.test(cAlbum)) {
        score -= 12;
      }
      if (!/ - single$/i.test(c.album) && !/ - ep$/i.test(c.album)) {
        score += 10;
      }

      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }

    // Require decent confidence so we don't mislabel unreleased/rare tracks
    const minScore = normArtist ? 55 : 40;
    if (!best || bestScore < minScore) return null;

    // Clean Apple's " - Single" suffix only if desired? Actually Apple Music keeps " - Single" or clean album name; keeping real iTunes collectionName is authentic!
    return {
      title: best.title,
      artist: best.artist,
      album: best.album,
      artworkUrl: best.artworkUrl,
      genre: best.genre,
      releaseYear: best.releaseYear,
      trackNumber: best.trackNumber,
      explicit: best.explicit,
    };
  } catch {
    return null;
  }
}

export async function lookupArtworkForTrack(title: string, artist: string): Promise<string | null> {
  const meta = await lookupFullTrackMetadata(title, artist);
  return meta?.artworkUrl || null;
}

export async function searchITunesMultiSongs(terms: string[], perTerm = 6): Promise<Track[]> {
  const results = await Promise.all(
    terms.map((term) => searchITunesSongs(term, perTerm).catch(() => [] as Track[]))
  );
  const seen = new Set<string>();
  const interleaved: Track[] = [];
  const maxLen = Math.max(0, ...results.map((r) => r.length));
  for (let i = 0; i < maxLen; i++) {
    for (const list of results) {
      const t = list[i];
      if (t && !seen.has(t.id)) {
        seen.add(t.id);
        interleaved.push(t);
      }
    }
  }
  return interleaved;
}

export async function searchITunesMultiAlbums(terms: string[], perTerm = 4): Promise<Album[]> {
  const results = await Promise.all(
    terms.map((term) => searchITunesAlbums(term, perTerm).catch(() => [] as Album[]))
  );
  const seen = new Set<string>();
  const interleaved: Album[] = [];
  const maxLen = Math.max(0, ...results.map((r) => r.length));
  for (let i = 0; i < maxLen; i++) {
    for (const list of results) {
      const a = list[i];
      if (a && !seen.has(a.id)) {
        seen.add(a.id);
        interleaved.push(a);
      }
    }
  }
  return interleaved;
}

export const GENRE_CATEGORIES = [
  { id: 'pop', name: 'Pop', query: 'Dua Lipa', queries: ['Dua Lipa', 'The Weeknd', 'Billie Eilish'], color: '#FA233B', gradient: 'linear-gradient(135deg, #FF2D55 0%, #FF6B81 100%)' },
  { id: 'hiphop', name: 'Hip-Hop / Rap', query: 'Kendrick Lamar', queries: ['Kendrick Lamar', 'Damso', 'Travis Scott'], color: '#FF9500', gradient: 'linear-gradient(135deg, #FF9500 0%, #FF3B30 100%)' },
  { id: 'french', name: 'Variété Française', query: 'Stromae', queries: ['Stromae', 'Angèle', 'Aya Nakamura'], color: '#5856D6', gradient: 'linear-gradient(135deg, #5856D6 0%, #AF52DE 100%)' },
  { id: 'electro', name: 'Électro', query: 'Daft Punk', queries: ['Daft Punk', 'Fred again..', 'Disclosure'], color: '#007AFF', gradient: 'linear-gradient(135deg, #007AFF 0%, #32ADE6 100%)' },
  { id: 'rnb', name: 'R&B / Soul', query: 'Frank Ocean', queries: ['Frank Ocean', 'SZA', 'Daniel Caesar'], color: '#AF52DE', gradient: 'linear-gradient(135deg, #AF52DE 0%, #5E5CE6 100%)' },
  { id: 'afro', name: 'Afrobeats', query: 'Burna Boy', queries: ['Burna Boy', 'Wizkid', 'Rema'], color: '#34C759', gradient: 'linear-gradient(135deg, #28CD41 0%, #00A878 100%)' },
  { id: 'rock', name: 'Rock & Indé', query: 'Tame Impala', queries: ['Tame Impala', 'Arctic Monkeys', 'Coldplay'], color: '#FF3B30', gradient: 'linear-gradient(135deg, #E63946 0%, #6D28D9 100%)' },
  { id: 'jazz', name: 'Jazz & Chill', query: 'Miles Davis', queries: ['Miles Davis', 'Norah Jones', 'Chet Baker'], color: '#30B0C7', gradient: 'linear-gradient(135deg, #1E3A8A 0%, #30B0C7 100%)' },
  { id: 'classical', name: 'Classique', query: 'Ludovico Einaudi', queries: ['Ludovico Einaudi', 'Max Richter', 'Chopin'], color: '#8E8E93', gradient: 'linear-gradient(135deg, #48484A 0%, #8E8E93 100%)' },
  { id: 'spatial', name: 'Audio Spatial', query: 'Hans Zimmer', queries: ['Hans Zimmer', 'Billie Eilish', 'Daft Punk'], color: '#1C1C1E', gradient: 'linear-gradient(135deg, #111114 0%, #FA233B 100%)' },
];

export const RADIO_STATIONS: RadioStation[] = [
  {
    id: 'am-1',
    title: 'Musique 1',
    subtitle: 'EN DIRECT • LES HITS MONDIAUX',
    badge: 'LIVE',
    description: 'Les nouveautés incontournables, interviews exclusives et sons qui définissent la culture.',
    query: 'The Weeknd',
    gradient: 'linear-gradient(135deg, #FA233B 0%, #D70022 50%, #1C1C1E 100%)',
    accent: '#FA233B',
  },
  {
    id: 'am-hits',
    title: 'Musique Hits',
    subtitle: 'CLASSIQUES & FAVORIS',
    badge: '24/7',
    description: 'Des années 80 à aujourd’hui, tous les titres cultes que vous connaissez par cœur.',
    query: 'Daft Punk',
    gradient: 'linear-gradient(135deg, #0A84FF 0%, #5E5CE6 100%)',
    accent: '#0A84FF',
  },
  {
    id: 'am-club',
    title: 'Musique Club',
    subtitle: 'DJ MIXES & ÉLECTRO',
    badge: 'SPATIAL',
    description: 'Sets continus, house, techno mélodique et énergie club sans interruption.',
    query: 'Disclosure',
    gradient: 'linear-gradient(135deg, #AF52DE 0%, #FF2D55 100%)',
    accent: '#AF52DE',
  },
  {
    id: 'am-chill',
    title: 'Musique Chill',
    subtitle: 'DÉTENTE & FOCUS',
    badge: 'CALME',
    description: 'Ambiances douces, lo-fi, soul aérienne et mélodies apaisantes pour se concentrer.',
    query: 'Frank Ocean',
    gradient: 'linear-gradient(135deg, #00C7BE 0%, #0A84FF 100%)',
    accent: '#00C7BE',
  },
  {
    id: 'am-rap-fr',
    title: 'Rap Français',
    subtitle: 'SCÈNE FRANCOPHONE',
    badge: 'TENDANCE',
    description: 'Les plus gros bangers et classiques du rap français et francophone.',
    query: 'Damso',
    gradient: 'linear-gradient(135deg, #FF9F0A 0%, #FA233B 100%)',
    accent: '#FF9F0A',
  },
  {
    id: 'am-discovery',
    title: 'Station Découverte',
    subtitle: 'PERSONNALISÉE POUR VOUS',
    badge: 'MIX',
    description: 'Un flux infini de pépites sélectionnées selon vos écoutes et genres favoris.',
    query: 'Tame Impala',
    gradient: 'linear-gradient(135deg, #30D158 0%, #007AFF 100%)',
    accent: '#30D158',
  },
];
