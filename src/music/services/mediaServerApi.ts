import { supabase } from './supabaseClient';
import type { Album, ArtistSummary, MediaServerConfig, Track } from '../types/music';
import { generateFallbackArtwork } from '../utils/format';

const SERVER_CONFIG_KEY = 'am_media_server_config_v1';

export interface ServerPlaylistSummary {
  id: string;
  name: string;
  songCount: number;
  duration: number;
  artworkUrl: string;
}

export function loadMediaServerConfig(): MediaServerConfig {
  try {
    const raw = localStorage.getItem(SERVER_CONFIG_KEY);
    if (raw) return JSON.parse(raw) as MediaServerConfig;
  } catch {
    // ignore
  }
  return {
    type: 'subsonic',
    url: 'http://localhost:4533',
    username: '',
    password: '',
    connected: false,
  };
}

export function saveMediaServerConfig(config: MediaServerConfig): void {
  localStorage.setItem(SERVER_CONFIG_KEY, JSON.stringify(config));
}

export function normalizeServerUrl(url: string): string {
  let clean = url.trim().replace(/\/+$/, '');
  if (clean && !/^https?:\/\//i.test(clean)) {
    clean = `http://${clean}`;
  }
  return clean;
}

function getProxyBase(config: MediaServerConfig): string | null {
  if (config.customProxyUrl?.trim()) {
    return config.customProxyUrl.trim().replace(/\/+$/, '');
  }
  // In local Vite dev mode, the dev middleware proxy is available as a CORS fallback
  if (import.meta.env.DEV) {
    return '/api/media-server/proxy';
  }
  return null;
}

let registeredRelay = '';

/** Saves the user's own server in their account: the relay refuses every other destination. */
async function registerRelayServer(userId: string, targetUrl: string): Promise<void> {
  const origin = new URL(targetUrl).origin;
  const key = `${userId}|${origin}`;
  if (registeredRelay === key) return;
  const { error } = await supabase
    .from('user_catalog_config')
    .upsert({ user_id: userId, media_server_origin: origin }, { onConflict: 'user_id' });
  if (error) throw new Error("Impossible d'enregistrer votre serveur de musique dans votre compte.");
  registeredRelay = key;
}

function maybeProxyUrl(config: MediaServerConfig, targetUrl: string, forceDirect = false): string {
  if (forceDirect) return targetUrl;
  const proxyBase = getProxyBase(config);
  if (!proxyBase) return targetUrl;
  return `${proxyBase}?target=${encodeURIComponent(targetUrl)}`;
}

/**
 * Smart Lovable-ready fetch:
 * 1. Tries direct browser request first (works natively on Lovable / static hosts when server allows CORS).
 * 2. If blocked by CORS and a local Vite dev proxy or custom Supabase Edge Function proxy is configured, retries via proxy.
 */
async function smartServerFetch(
  config: MediaServerConfig,
  targetUrl: string,
  options?: ({
    method?: ('GET' | 'POST') | undefined;
    headers?: (Record<string, string>) | undefined;
    body?: (string) | undefined;
  }) | undefined
): Promise<Response> {
  const method = options?.method || 'GET';
  const proxyBase = getProxyBase(config);

  // If the app is served over HTTPS (e.g. Lovable) and target is plain HTTP (non-localhost), warn cleanly
  if (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    targetUrl.startsWith('http://') &&
    !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(targetUrl) &&
    !config.customProxyUrl?.trim()
  ) {
    throw new Error(
      'Votre site est en HTTPS (ex. Lovable) : le navigateur bloque les serveurs en HTTP non sécurisé. Utilisez une URL HTTPS pour votre serveur Navidrome/Jellyfin (ex. Cloudflare Tunnel, Caddy ou Reverse Proxy) ou configurez une URL de proxy Edge Function.'
    );
  }

  // Try direct fetch first (zero backend required!)
  try {
    const directRes = await fetch(targetUrl, {
      method,
      headers: options?.headers ?? {},
      body: options?.body ?? null,
    });
    return directRes;
  } catch (directErr) {
    // Fallback to configured proxy (local Vite dev middleware or Supabase Edge Function)
    if (proxyBase) {
      const proxyHeaders: Record<string, string> = {};
      if (proxyBase === '/api/media-server/proxy') {
        const { data } = await supabase.auth.getSession();
        if (!data.session) throw new Error('Connectez-vous à Synchro Cloud pour utiliser le relais.');
        proxyHeaders['Authorization'] = `Bearer ${data.session.access_token}`;
        await registerRelayServer(data.session.user.id, targetUrl);
      }
      if (options?.headers?.['Content-Type']) {
        proxyHeaders['Content-Type'] = options.headers['Content-Type'];
      }
      if (options?.headers?.['X-Emby-Authorization']) {
        proxyHeaders['X-Media-Auth'] = options.headers['X-Emby-Authorization'];
      }
      if (options?.headers?.['X-Emby-Token']) {
        proxyHeaders['X-Media-Token'] = options.headers['X-Emby-Token'];
      }
      return await fetch(`${proxyBase}?target=${encodeURIComponent(targetUrl)}`, {
        method,
        headers: proxyHeaders,
        body: options?.body ?? null,
      });
    }
    throw new Error(
      directErr instanceof Error
        ? `Connexion directe bloquée (CORS ou serveur injoignable) : ${directErr.message}. Activez CORS sur votre serveur Navidrome/Jellyfin ou renseignez une Edge Function proxy.`
        : 'Serveur musical injoignable.'
    );
  }
}

// ========================
// Pure-TS MD5 for OpenSubsonic/Navidrome Salted Token Auth (RFC 1321)
// ========================
function md5(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const padLen = ((56 - ((bytes.length + 1) % 64)) + 64) % 64;
  const totalLen = bytes.length + 1 + padLen + 8;
  const padded = new Uint8Array(totalLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(totalLen - 8, bitLen >>> 0, true);
  view.setUint32(totalLen - 4, Math.floor(bitLen / 0x100000000), true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) {
    K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
  }

  for (let offset = 0; offset < totalLen; offset += 64) {
    const M = new Uint32Array(16);
    for (let j = 0; j < 16; j++) {
      M[j] = view.getUint32(offset + j * 4, true);
    }

    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;

    for (let i = 0; i < 64; i++) {
      let F = 0;
      let g = 0;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      F = (F + A + (K[i] ?? 0) + (M[g] ?? 0)) >>> 0;
      A = D;
      D = C;
      C = B;
      B = (B + ((F << (s[i] ?? 0)) | (F >>> (32 - (s[i] ?? 0))))) >>> 0;
    }

    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const toHex = (n: number) => {
    let out = '';
    for (let i = 0; i < 4; i++) {
      out += ((n >>> (i * 8)) & 0xff).toString(16).padStart(2, '0');
    }
    return out;
  };
  return toHex(a0) + toHex(b0) + toHex(c0) + toHex(d0);
}

// ========================
// NAVIDROME / SUBSONIC / OPENSUBSONIC CLIENT
// ========================
function buildSubsonicParams(config: MediaServerConfig, extra?: (Record<string, string | number>) | undefined): URLSearchParams {
  const salt = Math.random().toString(36).slice(2, 10);
  const token = md5((config.password || '') + salt);
  const params = new URLSearchParams({
    u: config.username.trim(),
    t: token,
    s: salt,
    v: '1.16.1',
    c: 'AppleMusicWeb',
    f: 'json',
  });
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      params.set(k, String(v));
    }
  }
  return params;
}

function buildDirectSubsonicUrl(
  config: MediaServerConfig,
  endpoint: string,
  extra?: (Record<string, string | number>) | undefined
): string {
  const base = normalizeServerUrl(config.url);
  const params = buildSubsonicParams(config, extra);
  return `${base}/rest/${endpoint}?${params.toString()}`;
}

interface SubsonicResponse {
  'subsonic-response'?: ({
    status: 'ok' | 'failed';
    version?: (string) | undefined;
    type?: (string) | undefined;
    serverVersion?: (string) | undefined;
    error?: ({ code: number; message: string }) | undefined;
    albumList2?: ({ album?: (SubsonicAlbum[]) | undefined }) | undefined;
    album?: (SubsonicAlbum & { song?: (SubsonicSong[]) | undefined }) | undefined;
    randomSongs?: ({ song?: (SubsonicSong[]) | undefined }) | undefined;
    artists?: ({ index?: ({ artist?: (SubsonicArtist[]) | undefined }[]) | undefined }) | undefined;
    artist?: (SubsonicArtist & { album?: (SubsonicAlbum[]) | undefined }) | undefined;
    playlists?: ({ playlist?: (SubsonicPlaylist[]) | undefined }) | undefined;
    playlist?: (SubsonicPlaylist & { entry?: (SubsonicSong[]) | undefined }) | undefined;
    searchResult3?: ({
      song?: (SubsonicSong[]) | undefined;
      album?: (SubsonicAlbum[]) | undefined;
      artist?: (SubsonicArtist[]) | undefined;
    }) | undefined;
  }) | undefined;
}

interface SubsonicSong {
  id: string;
  title: string;
  artist?: (string) | undefined;
  album?: (string) | undefined;
  albumId?: (string) | undefined;
  artistId?: (string) | undefined;
  coverArt?: (string) | undefined;
  duration?: (number) | undefined;
  track?: (number) | undefined;
  year?: (number) | undefined;
  genre?: (string) | undefined;
  bitRate?: (number) | undefined;
  suffix?: (string) | undefined;
  contentType?: (string) | undefined;
}

interface SubsonicAlbum {
  id: string;
  name: string;
  artist?: (string) | undefined;
  artistId?: (string) | undefined;
  coverArt?: (string) | undefined;
  songCount?: (number) | undefined;
  year?: (number) | undefined;
  genre?: (string) | undefined;
}

interface SubsonicArtist {
  id: string;
  name: string;
  coverArt?: (string) | undefined;
  albumCount?: (number) | undefined;
}

interface SubsonicPlaylist {
  id: string;
  name: string;
  songCount?: (number) | undefined;
  duration?: (number) | undefined;
  coverArt?: (string) | undefined;
}

async function subsonicRequest(
  config: MediaServerConfig,
  endpoint: string,
  extra?: (Record<string, string | number>) | undefined
) {
  const targetUrl = buildDirectSubsonicUrl(config, endpoint, extra);
  const res = await smartServerFetch(config, targetUrl);
  const data = (await res.json()) as SubsonicResponse & { error?: (string) | undefined };
  if (!res.ok) {
    throw new Error(data.error || `Erreur serveur HTTP ${res.status}`);
  }
  const body = data['subsonic-response'];
  if (!body || body.status !== 'ok') {
    throw new Error(body?.error?.message || 'Réponse invalide du serveur Subsonic / Navidrome');
  }
  return body;
}

function isLosslessSuffix(suffix?: (string) | undefined): boolean {
  return Boolean(suffix && /^(flac|wav|alac|aiff|dsf|dff|wv)$/i.test(suffix));
}

function mapSubsonicSong(config: MediaServerConfig, s: SubsonicSong): Track {
  // <img src> and <audio src> work directly without CORS on Lovable!
  const directCover = s.coverArt
    ? buildDirectSubsonicUrl(config, 'getCoverArt', { id: s.coverArt, size: 600 })
    : generateFallbackArtwork(`${s.artist || ''}-${s.title}`);
  const directStream = buildDirectSubsonicUrl(config, 'stream', { id: s.id });
  const lossless = isLosslessSuffix(s.suffix);

  return {
    id: `subsonic-${s.id}`,
    serverTrackId: s.id,
    title: s.title,
    artist: s.artist || 'Artiste inconnu',
    album: s.album || 'Single',
    artworkUrl: s.coverArt ? maybeProxyUrl(config, directCover, !config.customProxyUrl) : directCover,
    audioUrl: maybeProxyUrl(config, directStream, !config.customProxyUrl),
    duration: s.duration || 0,
    source: 'subsonic',
    genre: s.genre,
    releaseYear: s.year ? String(s.year) : undefined,
    albumId: s.albumId ? `subsonic-album-${s.albumId}` : undefined,
    artistId: s.artistId ? `subsonic-artist-${s.artistId}` : undefined,
    trackNumber: s.track,
    bitrateKbps: s.bitRate,
    audioFormat: s.suffix?.toUpperCase(),
    audioQuality: lossless ? 'Lossless' : 'MP3',
  };
}

function mapSubsonicAlbum(config: MediaServerConfig, a: SubsonicAlbum): Album {
  const directCover = a.coverArt
    ? buildDirectSubsonicUrl(config, 'getCoverArt', { id: a.coverArt, size: 600 })
    : generateFallbackArtwork(`${a.artist || ''}-${a.name}`);
  return {
    id: `subsonic-album-${a.id}`,
    title: a.name,
    artist: a.artist || 'Artiste inconnu',
    artworkUrl: a.coverArt ? maybeProxyUrl(config, directCover, !config.customProxyUrl) : directCover,
    genre: a.genre,
    releaseYear: a.year ? String(a.year) : undefined,
    trackCount: a.songCount,
    source: 'subsonic',
  };
}

// ========================
// JELLYFIN CLIENT
// ========================
const JELLYFIN_AUTH_HEADER =
  'MediaBrowser Client="AppleMusicWeb", Device="Browser", DeviceId="apple-music-web-v1", Version="1.0.0"';

interface JellyfinItem {
  Id: string;
  Name: string;
  Artists?: (string[]) | undefined;
  AlbumArtist?: (string) | undefined;
  Album?: (string) | undefined;
  AlbumId?: (string) | undefined;
  RunTimeTicks?: (number) | undefined;
  ProductionYear?: (number) | undefined;
  IndexNumber?: (number) | undefined;
  Genres?: (string[]) | undefined;
  ChildCount?: (number) | undefined;
  ImageTags?: ({ Primary?: (string) | undefined }) | undefined;
  AlbumPrimaryImageTag?: (string) | undefined;
  MediaSources?: ({ Container?: (string) | undefined; Bitrate?: (number) | undefined }[]) | undefined;
}

function jellyfinImageUrl(config: MediaServerConfig, itemId?: (string) | undefined, tag?: (string) | undefined): string {
  if (!itemId) return generateFallbackArtwork('jellyfin');
  const base = normalizeServerUrl(config.url);
  const qs = tag ? `?tag=${encodeURIComponent(tag)}&maxWidth=600` : '?maxWidth=600';
  const direct = `${base}/Items/${encodeURIComponent(itemId)}/Images/Primary${qs}`;
  return maybeProxyUrl(config, direct, !config.customProxyUrl);
}

function jellyfinStreamUrl(config: MediaServerConfig, itemId: string): string {
  const base = normalizeServerUrl(config.url);
  const params = new URLSearchParams({
    static: 'true',
    api_key: config.jellyfinToken || '',
  });
  const direct = `${base}/Audio/${encodeURIComponent(itemId)}/stream?${params.toString()}`;
  return maybeProxyUrl(config, direct, !config.customProxyUrl);
}

async function jellyfinRequest<T>(
  config: MediaServerConfig,
  path: string,
  method: 'GET' | 'POST' = 'GET',
  body?: (unknown) | undefined
): Promise<T> {
  const base = normalizeServerUrl(config.url);
  const headers: Record<string, string> = {
    'X-Emby-Authorization': JELLYFIN_AUTH_HEADER,
  };
  if (config.jellyfinToken) {
    headers['X-Emby-Token'] = config.jellyfinToken;
  }
  if (body) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await smartServerFetch(config, `${base}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Jellyfin HTTP ${res.status}${errText ? ` : ${errText.slice(0, 140)}` : ''}`);
  }
  return (await res.json()) as T;
}

function mapJellyfinSong(config: MediaServerConfig, item: JellyfinItem): Track {
  const artist = item.Artists?.[0] || item.AlbumArtist || 'Artiste inconnu';
  const duration = item.RunTimeTicks ? Math.round(item.RunTimeTicks / 10_000_000) : 0;
  const container = item.MediaSources?.[0]?.Container;
  const lossless = isLosslessSuffix(container);
  const artId = item.ImageTags?.Primary ? item.Id : item.AlbumId;
  const artTag = item.ImageTags?.Primary || item.AlbumPrimaryImageTag;

  return {
    id: `jellyfin-${item.Id}`,
    serverTrackId: item.Id,
    title: item.Name,
    artist,
    album: item.Album || 'Single',
    artworkUrl: artId
      ? jellyfinImageUrl(config, artId, artTag)
      : generateFallbackArtwork(`${artist}-${item.Name}`),
    audioUrl: jellyfinStreamUrl(config, item.Id),
    duration,
    source: 'jellyfin',
    genre: item.Genres?.[0],
    releaseYear: item.ProductionYear ? String(item.ProductionYear) : undefined,
    albumId: item.AlbumId ? `jellyfin-album-${item.AlbumId}` : undefined,
    trackNumber: item.IndexNumber,
    audioFormat: container?.toUpperCase(),
    audioQuality: lossless ? 'Lossless' : 'MP3',
  };
}

function mapJellyfinAlbum(config: MediaServerConfig, item: JellyfinItem): Album {
  const artist = item.AlbumArtist || item.Artists?.[0] || 'Artiste inconnu';
  return {
    id: `jellyfin-album-${item.Id}`,
    title: item.Name,
    artist,
    artworkUrl: item.ImageTags?.Primary
      ? jellyfinImageUrl(config, item.Id, item.ImageTags.Primary)
      : generateFallbackArtwork(`${artist}-${item.Name}`),
    genre: item.Genres?.[0],
    releaseYear: item.ProductionYear ? String(item.ProductionYear) : undefined,
    trackCount: item.ChildCount,
    source: 'jellyfin',
  };
}

// ========================
// UNIFIED PUBLIC MEDIA SERVER API
// ========================
export async function testAndConnectMediaServer(
  input: MediaServerConfig
): Promise<MediaServerConfig> {
  const cleanUrl = normalizeServerUrl(input.url);
  if (!cleanUrl) throw new Error('Veuillez entrer l’URL de votre serveur (ex. http://localhost:4533).');

  const cfg: MediaServerConfig = { ...input, url: cleanUrl };

  if (cfg.type === 'subsonic') {
    const res = await subsonicRequest(cfg, 'ping.view');
    const updated: MediaServerConfig = {
      ...cfg,
      connected: true,
      serverName: res.type || 'Navidrome / Subsonic',
      serverVersion: res.serverVersion || res.version || 'OpenSubsonic',
      lastConnectedAt: Date.now(),
    };
    saveMediaServerConfig(updated);
    return updated;
  }

  // Jellyfin authentication
  const auth = await jellyfinRequest<{
    AccessToken?: (string) | undefined;
    User?: ({ Id: string; Name?: (string) | undefined }) | undefined;
  }>(cfg, '/Users/AuthenticateByName', 'POST', {
    Username: cfg.username.trim(),
    Pw: cfg.password || '',
  });

  if (!auth.AccessToken || !auth.User?.Id) {
    throw new Error('Identifiants Jellyfin refusés.');
  }

  const authedCfg: MediaServerConfig = {
    ...cfg,
    password: '',
    jellyfinToken: auth.AccessToken,
    jellyfinUserId: auth.User.Id,
    connected: true,
    serverName: 'Jellyfin',
    lastConnectedAt: Date.now(),
  };

  try {
    const info = await jellyfinRequest<{ ServerName?: (string) | undefined; Version?: (string) | undefined }>(
      authedCfg,
      '/System/Info/Public'
    );
    authedCfg.serverName = info.ServerName || 'Jellyfin';
    authedCfg.serverVersion = info.Version;
  } catch {
    // non-fatal
  }

  saveMediaServerConfig(authedCfg);
  return authedCfg;
}

export async function fetchServerOverview(config: MediaServerConfig): Promise<{
  albums: Album[];
  songs: Track[];
  artists: ArtistSummary[];
  playlists: ServerPlaylistSummary[];
}> {
  if (!config.connected) {
    return { albums: [], songs: [], artists: [], playlists: [] };
  }

  if (config.type === 'subsonic') {
    const [albumRes, songRes, artistRes, plRes] = await Promise.all([
      subsonicRequest(config, 'getAlbumList2.view', { type: 'newest', size: 40 }),
      subsonicRequest(config, 'getRandomSongs.view', { size: 50 }),
      subsonicRequest(config, 'getArtists.view'),
      subsonicRequest(config, 'getPlaylists.view').catch(() => null),
    ]);

    const albums = (albumRes.albumList2?.album || []).map((a) => mapSubsonicAlbum(config, a));
    const songs = (songRes.randomSongs?.song || []).map((s) => mapSubsonicSong(config, s));

    const artists: ArtistSummary[] = [];
    for (const group of artistRes.artists?.index || []) {
      for (const ar of group.artist || []) {
        const artUrl = ar.coverArt
          ? maybeProxyUrl(
              config,
              buildDirectSubsonicUrl(config, 'getCoverArt', { id: ar.coverArt, size: 400 }),
              !config.customProxyUrl
            )
          : generateFallbackArtwork(ar.name);
        artists.push({
          id: `subsonic-artist-${ar.id}`,
          name: ar.name,
          artworkUrl: artUrl,
        });
      }
    }

    const playlists: ServerPlaylistSummary[] = (plRes?.playlists?.playlist || []).map((p) => ({
      id: p.id,
      name: p.name,
      songCount: p.songCount || 0,
      duration: p.duration || 0,
      artworkUrl: p.coverArt
        ? maybeProxyUrl(
            config,
            buildDirectSubsonicUrl(config, 'getCoverArt', { id: p.coverArt, size: 400 }),
            !config.customProxyUrl
          )
        : generateFallbackArtwork(p.name),
    }));

    return { albums, songs, artists, playlists };
  }

  // Jellyfin overview
  const uid = encodeURIComponent(config.jellyfinUserId || '');
  const [albumsData, songsData, artistsData, playlistsData] = await Promise.all([
    jellyfinRequest<{ Items?: (JellyfinItem[]) | undefined }>(
      config,
      `/Users/${uid}/Items?IncludeItemTypes=MusicAlbum&Recursive=true&SortBy=DateCreated&SortOrder=Descending&Limit=40`
    ),
    jellyfinRequest<{ Items?: (JellyfinItem[]) | undefined }>(
      config,
      `/Users/${uid}/Items?IncludeItemTypes=Audio&Recursive=true&SortBy=Random&Limit=50&Fields=MediaSources,Genres`
    ),
    jellyfinRequest<{ Items?: (JellyfinItem[]) | undefined }>(
      config,
      `/Artists/AlbumArtists?UserId=${uid}&Limit=60`
    ),
    jellyfinRequest<{ Items?: (JellyfinItem[]) | undefined }>(
      config,
      `/Users/${uid}/Items?IncludeItemTypes=Playlist&Recursive=true&Limit=30`
    ).catch(() => ({ Items: [] })),
  ]);

  return {
    albums: (albumsData.Items || []).map((a) => mapJellyfinAlbum(config, a)),
    songs: (songsData.Items || []).map((s) => mapJellyfinSong(config, s)),
    artists: (artistsData.Items || []).map((ar) => ({
      id: `jellyfin-artist-${ar.Id}`,
      name: ar.Name,
      artworkUrl: ar.ImageTags?.Primary
        ? jellyfinImageUrl(config, ar.Id, ar.ImageTags.Primary)
        : generateFallbackArtwork(ar.Name),
    })),
    playlists: (playlistsData.Items || []).map((p) => ({
      id: p.Id,
      name: p.Name,
      songCount: p.ChildCount || 0,
      duration: p.RunTimeTicks ? Math.round(p.RunTimeTicks / 10_000_000) : 0,
      artworkUrl: p.ImageTags?.Primary
        ? jellyfinImageUrl(config, p.Id, p.ImageTags.Primary)
        : generateFallbackArtwork(p.Name),
    })),
  };
}

export async function fetchServerAlbumTracks(
  config: MediaServerConfig,
  albumId: string
): Promise<{ album: Album | null; tracks: Track[] }> {
  if (albumId.startsWith('subsonic-album-') && config.type === 'subsonic') {
    const rawId = albumId.replace('subsonic-album-', '');
    const res = await subsonicRequest(config, 'getAlbum.view', { id: rawId });
    const rawAlbum = res.album;
    if (!rawAlbum) return { album: null, tracks: [] };
    const album = mapSubsonicAlbum(config, rawAlbum);
    const tracks = (rawAlbum.song || []).map((s) => mapSubsonicSong(config, s));
    return { album, tracks };
  }

  if (albumId.startsWith('jellyfin-album-') && config.type === 'jellyfin') {
    const rawId = albumId.replace('jellyfin-album-', '');
    const uid = encodeURIComponent(config.jellyfinUserId || '');
    const [albumItem, tracksData] = await Promise.all([
      jellyfinRequest<JellyfinItem>(config, `/Users/${uid}/Items/${encodeURIComponent(rawId)}`),
      jellyfinRequest<{ Items?: (JellyfinItem[]) | undefined }>(
        config,
        `/Users/${uid}/Items?ParentId=${encodeURIComponent(rawId)}&IncludeItemTypes=Audio&SortBy=IndexNumber&Fields=MediaSources,Genres`
      ),
    ]);
    return {
      album: mapJellyfinAlbum(config, albumItem),
      tracks: (tracksData.Items || []).map((s) => mapJellyfinSong(config, s)),
    };
  }

  return { album: null, tracks: [] };
}

export async function fetchServerPlaylistTracks(
  config: MediaServerConfig,
  playlistId: string
): Promise<Track[]> {
  if (config.type === 'subsonic') {
    const res = await subsonicRequest(config, 'getPlaylist.view', { id: playlistId });
    return (res.playlist?.entry || []).map((s) => mapSubsonicSong(config, s));
  }

  const uid = encodeURIComponent(config.jellyfinUserId || '');
  const res = await jellyfinRequest<{ Items?: (JellyfinItem[]) | undefined }>(
    config,
    `/Playlists/${encodeURIComponent(playlistId)}/Items?UserId=${uid}&Fields=MediaSources,Genres`
  );
  return (res.Items || []).map((s) => mapJellyfinSong(config, s));
}

export async function searchMediaServer(
  config: MediaServerConfig,
  query: string
): Promise<{ songs: Track[]; albums: Album[]; artists: ArtistSummary[] }> {
  if (!config.connected || !query.trim()) {
    return { songs: [], albums: [], artists: [] };
  }

  if (config.type === 'subsonic') {
    const res = await subsonicRequest(config, 'search3.view', {
      query: query.trim(),
      songCount: 30,
      albumCount: 15,
      artistCount: 10,
    });
    const r = res.searchResult3;
    return {
      songs: (r?.song || []).map((s) => mapSubsonicSong(config, s)),
      albums: (r?.album || []).map((a) => mapSubsonicAlbum(config, a)),
      artists: (r?.artist || []).map((ar) => ({
        id: `subsonic-artist-${ar.id}`,
        name: ar.name,
        artworkUrl: ar.coverArt
          ? maybeProxyUrl(
              config,
              buildDirectSubsonicUrl(config, 'getCoverArt', { id: ar.coverArt, size: 400 }),
              !config.customProxyUrl
            )
          : generateFallbackArtwork(ar.name),
      })),
    };
  }

  const uid = encodeURIComponent(config.jellyfinUserId || '');
  const q = encodeURIComponent(query.trim());
  const [songsData, albumsData] = await Promise.all([
    jellyfinRequest<{ Items?: (JellyfinItem[]) | undefined }>(
      config,
      `/Users/${uid}/Items?SearchTerm=${q}&IncludeItemTypes=Audio&Recursive=true&Limit=30&Fields=MediaSources,Genres`
    ),
    jellyfinRequest<{ Items?: (JellyfinItem[]) | undefined }>(
      config,
      `/Users/${uid}/Items?SearchTerm=${q}&IncludeItemTypes=MusicAlbum&Recursive=true&Limit=15`
    ),
  ]);

  return {
    songs: (songsData.Items || []).map((s) => mapJellyfinSong(config, s)),
    albums: (albumsData.Items || []).map((a) => mapJellyfinAlbum(config, a)),
    artists: [],
  };
}
