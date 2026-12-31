import type { ListeningStats, Playlist, TelegramBotConfig, Track } from '../types/music';
import { supabase } from './supabaseClient';
import { generateFallbackArtwork } from '../utils/format';

interface SharedTrackRow {
  track_id: string;
  title: string;
  artist: string;
  album: string;
  artwork_url: string;
  duration: number;
  source: string;
  audio_url: string;
  telegram_file_id: string | null;
  genre: string | null;
  release_year: string | null;
  track_number: number | null;
  explicit: boolean;
  added_at: number;
  added_by: string;
}

interface CloudPlaylistRow {
  user_id: string;
  playlist_id: string;
  name: string;
  description: string;
  track_ids: string[];
  gradient: string;
  cover_url: string | null;
  created_at: number;
}

interface CloudPersonalStateRow {
  user_id: string;
  favorite_ids: string[];
  listening_stats: ListeningStats | null;
  updated_at?: (string) | undefined;
}

interface SharedConfigRow {
  user_id: string;
  telegram_config: Partial<TelegramBotConfig> | null;
  updated_by?: (string | null) | undefined;
}

export interface CloudLibrarySnapshot {
  /** Shared across all authenticated accounts */
  tracks: Track[];
  /** Shared streaming bot config across all authenticated accounts */
  telegramConfig: Partial<TelegramBotConfig> | null;
  /** Strictly personal per user account */
  playlists: Playlist[];
  /** Strictly personal per user account */
  favoriteIds: string[];
  /** Strictly personal per user account */
  listeningStats: ListeningStats | null;
}

function trackToSharedRow(userId: string, t: Track): SharedTrackRow {
  const artwork =
    t.artworkUrl && !t.artworkUrl.startsWith('data:image/svg+xml') ? t.artworkUrl : '';
  return {
    track_id: t.id,
    title: t.title || 'Sans titre',
    artist: t.artist || 'Artiste inconnu',
    album: t.album || '',
    artwork_url: artwork,
    duration: Math.round(t.duration || 0),
    source: t.source || 'telegram',
    audio_url: t.source === 'telegram' ? '' : t.audioUrl || '',
    telegram_file_id: t.telegramFileId || null,
    genre: t.genre || null,
    release_year: t.releaseYear || null,
    track_number: typeof t.trackNumber === 'number' ? t.trackNumber : null,
    explicit: Boolean(t.explicit),
    added_at: t.addedAt || Date.now(),
    added_by: userId,
  };
}

function rowToTrack(r: SharedTrackRow): Track {
  return {
    id: r.track_id,
    title: r.title,
    artist: r.artist,
    album: r.album || '',
    artworkUrl: r.artwork_url || generateFallbackArtwork(`${r.artist}-${r.title}`),
    duration: r.duration || 0,
    source: (r.source as Track['source']) || 'telegram',
    audioUrl: r.audio_url || '',
    telegramFileId: r.telegram_file_id || undefined,
    genre: r.genre || undefined,
    releaseYear: r.release_year || undefined,
    trackNumber: r.track_number ?? undefined,
    explicit: Boolean(r.explicit),
    addedAt: Number(r.added_at) || Date.now(),
    addedBy: r.added_by || undefined,
  };
}

function playlistToRow(userId: string, p: Playlist): CloudPlaylistRow {
  return {
    user_id: userId,
    playlist_id: p.id,
    name: p.name,
    description: p.description || '',
    track_ids: Array.isArray(p.trackIds) ? p.trackIds : [],
    gradient: p.gradient || '',
    cover_url: p.coverUrl || null,
    created_at: p.createdAt || Date.now(),
  };
}

function rowToPlaylist(r: CloudPlaylistRow): Playlist {
  return {
    id: r.playlist_id,
    name: r.name,
    description: r.description || '',
    trackIds: Array.isArray(r.track_ids) ? r.track_ids : [],
    gradient: r.gradient || '',
    coverUrl: r.cover_url || undefined,
    createdAt: Number(r.created_at) || Date.now(),
  };
}

export async function fetchCloudLibrary(userId: string): Promise<CloudLibrarySnapshot> {
  // 1. Fetch SHARED catalog of tracks (paginated in batches of 1000)
  const allTrackRows: SharedTrackRow[] = [];
  const pageSize = 1000;
  for (let from = 0; ; ) {
    const { data, error } = await supabase
      .from('shared_tracks')
      .select('*')
      .order('added_at', { ascending: false }).order('track_id')
      .range(from, from + pageSize - 1);

    if (error) throw new Error(error.message);
    const batch = (data || []) as SharedTrackRow[];
    allTrackRows.push(...batch);
    if (batch.length === 0) break;
    from += batch.length;
  }

  // 2. Fetch SHARED config + PERSONAL playlists + PERSONAL likes/Replay in parallel
  const [
    { data: sharedCfgRow, error: cfgErr },
    { data: playlistRows, error: plErr },
    { data: personalRow, error: stateErr },
  ] = await Promise.all([
    supabase.from('user_catalog_config').select('*').eq('user_id', userId).maybeSingle(),
    supabase
      .from('user_playlists')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase.from('user_library_state').select('*').eq('user_id', userId).maybeSingle(),
  ]);

  if (cfgErr) throw new Error(cfgErr.message);
  if (plErr) throw new Error(plErr.message);
  if (stateErr) throw new Error(stateErr.message);

  const personal = personalRow as CloudPersonalStateRow | null;
  const sharedCfg = sharedCfgRow as SharedConfigRow | null;

  return {
    tracks: allTrackRows.map(rowToTrack),
    telegramConfig: sharedCfg?.telegram_config || null,
    playlists: ((playlistRows || []) as CloudPlaylistRow[]).map(rowToPlaylist),
    favoriteIds: Array.isArray(personal?.favorite_ids) ? personal.favorite_ids : [],
    listeningStats: personal?.listening_stats || null,
  };
}

/** Upsert tracks into the SHARED catalog visible to all signed-in accounts */
export async function pushSharedTracks(userId: string, tracks: Track[]): Promise<void> {
  const syncable = tracks.filter((t) => t.source === 'telegram' && t.telegramFileId);
  const chunkSize = 150;
  for (let i = 0; i < syncable.length; i += chunkSize) {
    const candidates = syncable.slice(i, i + chunkSize);
    const { data: existing, error: readError } = await supabase.from('shared_tracks').select('track_id,added_by').in('track_id', candidates.map(t => t.id));
    if (readError) throw new Error(readError.message);
    const owners = new Map((existing || []).map(row => [row.track_id, row.added_by]));
    const chunk = candidates.filter(t => !owners.has(t.id) || owners.get(t.id) === userId).map(t => trackToSharedRow(userId, t));
    if (!chunk.length) continue;
    const { error } = await supabase
      .from('shared_tracks')
      .upsert(chunk, { onConflict: 'track_id' });
    if (error) throw new Error(error.message);
  }
}

export async function deleteSharedTrack(trackId: string): Promise<void> {
  const { error } = await supabase.from('shared_tracks').delete().eq('track_id', trackId);
  if (error) throw new Error(error.message);
}

/** Upsert the SHARED streaming bot config (singleton row id = 1) */
export async function pushSharedCatalogConfig(
  userId: string,
  telegramConfig: TelegramBotConfig
): Promise<void> {
  if (!telegramConfig.token) return;
  const { error } = await supabase.from('user_catalog_config').upsert(
    {
      user_id: userId,
      telegram_config: JSON.parse(JSON.stringify(telegramConfig)),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
  if (error) throw new Error(error.message);
}

/** Upsert PERSONAL playlists (strictly isolated to user_id via RLS) */
export async function pushPersonalPlaylists(userId: string, playlists: Playlist[]): Promise<void> {
  if (playlists.length > 0) {
    const rows = playlists.map((p) => playlistToRow(userId, p));
    const { error } = await supabase
      .from('user_playlists')
      .upsert(rows, { onConflict: 'user_id,playlist_id' });
    if (error) throw new Error(error.message);
  }
}

export async function deletePersonalPlaylist(userId: string, playlistId: string): Promise<void> {
  const { error } = await supabase
    .from('user_playlists')
    .delete()
    .eq('user_id', userId)
    .eq('playlist_id', playlistId);
  if (error) throw new Error(error.message);
}

/** Upsert PERSONAL likes & Replay listening stats (strictly isolated to user_id via RLS) */
export async function pushPersonalLibraryState(
  userId: string,
  payload: {
    favoriteIds: string[];
    listeningStats: ListeningStats;
  }
): Promise<void> {
  const { error } = await supabase.from('user_library_state').upsert(
    {
      user_id: userId,
      favorite_ids: payload.favoriteIds,
      listening_stats: JSON.parse(JSON.stringify(payload.listeningStats)),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
  if (error) throw new Error(error.message);
}
