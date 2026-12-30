export type TrackSource = 'itunes' | 'local' | 'telegram' | 'subsonic' | 'jellyfin';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string;
  audioUrl: string;
  duration: number; // seconds
  source: TrackSource;
  genre?: (string) | undefined;
  releaseYear?: (string) | undefined;
  explicit?: (boolean) | undefined;
  albumId?: (string) | undefined;
  artistId?: (string) | undefined;
  trackNumber?: (number) | undefined;
  addedAt?: (number) | undefined;
  /** Cloud owner user_id for shared catalog tracks */
  addedBy?: (string) | undefined;
  /** For local IndexedDB tracks */
  localFileId?: (string) | undefined;
  /** For Telegram Bot tracks */
  telegramFileId?: (string) | undefined;
  telegramChatTitle?: (string) | undefined;
  /** For Navidrome / Subsonic / Jellyfin tracks */
  serverTrackId?: (string) | undefined;
  bitrateKbps?: (number) | undefined;
  audioFormat?: (string) | undefined;
  audioQuality?: ('Lossless' | 'Dolby Atmos' | 'MP3' | 'Aperçu') | undefined;
}

export interface Album {
  id: string;
  title: string;
  artist: string;
  artworkUrl: string;
  genre?: (string) | undefined;
  releaseYear?: (string) | undefined;
  trackCount?: (number) | undefined;
  explicit?: (boolean) | undefined;
  source: TrackSource;
  tracks?: (Track[]) | undefined;
  latestAddedAt?: (number) | undefined;
}

export interface ArtistSummary {
  id: string;
  name: string;
  genre?: (string) | undefined;
  artworkUrl: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  createdAt: number;
  gradient: string;
  coverUrl?: (string) | undefined;
}

export interface TelegramChannelRef {
  id: number;
  title: string;
  username?: (string) | undefined;
  lastMessageId?: (number) | undefined;
}

export interface TelegramBotConfig {
  token: string;
  botUsername?: (string) | undefined;
  botName?: (string) | undefined;
  userChatId?: (number) | undefined;
  userChatLabel?: (string) | undefined;
  detectedChannels?: (TelegramChannelRef[]) | undefined;
  lastUpdateId?: (number) | undefined;
  lastSyncedAt?: (number) | undefined;
  autoEnrichArtwork: boolean;
  /** Automatically watch the bot and sync/classify/push every 100 new tracks & on new arrivals */
  autoSyncEnabled?: (boolean) | undefined;
  /** 24/7 server-side Telegram Webhook active (ingests audio into Supabase even when app is closed) */
  webhookEnabled?: (boolean) | undefined;
}

export type MediaServerType = 'subsonic' | 'jellyfin';

export interface MediaServerConfig {
  type: MediaServerType;
  url: string;
  username: string;
  /** Stored locally in browser for Subsonic salted auth; for Jellyfin we store accessToken instead */
  password?: (string) | undefined;
  jellyfinToken?: (string) | undefined;
  jellyfinUserId?: (string) | undefined;
  /** Optional custom proxy endpoint (e.g. Supabase Edge Function URL on Lovable) */
  customProxyUrl?: (string) | undefined;
  serverName?: (string) | undefined;
  serverVersion?: (string) | undefined;
  connected: boolean;
  lastConnectedAt?: (number) | undefined;
}

export type NavSection =
  | 'home'
  | 'browse'
  | 'radio'
  | 'search'
  | 'library_hub'
  | 'replay'
  | 'recent'
  | 'artists'
  | 'albums'
  | 'songs'
  | 'favorites'
  | 'offline'
  | 'playlists'
  | 'local'
  | 'telegram'
  | 'server'
  | 'playlist'
  | 'album_detail'
  | 'artist_detail';

export interface ListeningStats {
  totalSeconds: number;
  totalPlays: number;
  trackPlays: Record<string, number>;
  artistPlays: Record<string, number>;
}

export type EqPresetId = 'off' | 'bass' | 'hiphop' | 'electronic' | 'vocal' | 'acoustic' | 'latenight' | 'custom';

export interface AudioSettings {
  crossfadeSeconds: number; // 0 = off, 1..10
  autoMix: boolean; // Apple Music iOS 26 Mode Mixage (DJ Dual-Deck Blend)
  autoMixSeconds: number; // 4..12s DJ blend window
  autoMixSkipIntro: boolean; // Smartly skip silent/slow intros on incoming track
  eqPreset: EqPresetId;
  /** 5 bands in dB (-12 to +12): 60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz */
  eqBands: [number, number, number, number, number];
}

export type RepeatMode = 'off' | 'all' | 'one';

export interface RadioStation {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  description: string;
  query: string;
  gradient: string;
  accent: string;
  artworkUrl?: (string) | undefined;
}
