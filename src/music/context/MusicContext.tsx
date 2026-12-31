import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Album,
  ArtistSummary,
  AudioSettings,
  ListeningStats,
  MediaServerConfig,
  NavSection,
  Playlist,
  RepeatMode,
  TelegramBotConfig,
  Track,
} from '../types/music';
import {
  deleteLocalTrack,
  enrichLocalTracksMetadata,
  importLocalFiles,
  loadLocalTracks,
  updateLocalTrackMetadata,
} from '../services/localLibraryDb';
import { isGenericAlbum, isGenericArtist } from '../services/itunesApi';
import { stripFeaturing } from '../services/metadataEnricher';
import {
  clearAllOfflineTracks,
  downloadTrackForOffline,
  getOfflineAudioUrl,
  loadOfflineIds,
  removeOfflineTrack,
} from '../services/offlineCache';
import {
  DualDeckAudioMixer,
  isIOSDevice,
  loadAudioSettings,
  saveAudioSettings,
} from '../services/audioEngine';
import {
  fetchServerOverview,
  loadMediaServerConfig,
  saveMediaServerConfig,
  testAndConnectMediaServer,
  type ServerPlaylistSummary,
} from '../services/mediaServerApi';
import {
  buildTelegramStreamUrl,
  canStreamTelegram,
  enrichTelegramTracksMetadata,
  loadTelegramConfig,
  loadTelegramTracks,
  loadTelegramTracksAsync,
  resolveTelegramDirectUrl,
  saveTelegramConfig,
  saveTelegramTracks,
  scanBotPrivateChatMissingTracks,
  scanTelegramChannelHistory,
  syncTelegramBotAudio,
  verifyTelegramBot,
  type BotScanProgress,
} from '../services/telegramBridge';
import { PLAYLIST_GRADIENTS, sanitizeMediaUrl } from '../utils/format';
import { supabase } from '../services/supabaseClient';
import {
  deletePersonalPlaylist,
  deleteSharedTrack,
  fetchCloudLibrary,
  pushPersonalLibraryState,
  pushPersonalPlaylists,
  pushSharedCatalogConfig,
  pushSharedTracks,
} from '../services/cloudSync';

const FAVORITES_KEY = 'am_favorites_v1';
const SAVED_TRACKS_KEY = 'am_saved_tracks_v1';
const PLAYLISTS_KEY = 'am_playlists_v1';
const RECENT_KEY = 'am_recent_played_v1';
const STATS_KEY = 'am_listening_stats_v1';
const THEME_KEY = 'am_theme_v1';

interface NavigationState {
  section: NavSection;
  playlistId?: (string) | undefined;
  albumId?: (string) | undefined;
  albumPreview?: (Album) | undefined;
  artistName?: (string) | undefined;
}

interface MusicContextValue {
  // Theme
  theme: 'light' | 'dark';
  toggleTheme: () => void;

  // Navigation
  nav: NavigationState;
  navigate: (next: NavigationState) => void;
  goBack: () => void;
  canGoBack: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;

  // Audio Player State
  isIOS: boolean;
  triggerAirPlay: () => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  isLoadingAudio: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  queue: Track[];
  queueIndex: number;
  history: Track[];
  queueOpen: boolean;
  setQueueOpen: React.Dispatch<React.SetStateAction<boolean>>;
  nowPlayingOpen: boolean;
  setNowPlayingOpen: React.Dispatch<React.SetStateAction<boolean>>;
  lyricsOpen: boolean;
  setLyricsOpen: React.Dispatch<React.SetStateAction<boolean>>;

  // Player Actions
  playTrack: (track: Track, contextQueue?: (Track[]) | undefined) => void;
  playQueue: (tracks: Track[], startIndex?: (number) | undefined, startShuffled?: (boolean) | undefined) => void;
  togglePlay: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seekTo: (time: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueueNext: (track: Track) => void;
  addToQueueEnd: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  clearUpcomingQueue: () => void;

  // Mobile scroll-collapse state (iOS 26 Liquid Glass dock morph + sticky header)
  mobileDockCollapsed: boolean;
  setMobileDockCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  mobileScrollPastHeader: boolean;
  setMobileScrollPastHeader: React.Dispatch<React.SetStateAction<boolean>>;
  scrollTopSeq: number;
  triggerScrollTop: () => void;

  // Audio Settings (EQ + Crossfade + AutoMix DJ)
  audioSettings: AudioSettings;
  updateAudioSettings: (partial: Partial<AudioSettings>) => void;
  toggleAutoMix: () => void;
  isMixingNow: boolean;
  mixingNextTrack: Track | null;
  audioSettingsOpen: boolean;
  setAudioSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;

  // Offline Downloads
  offlineIds: Set<string>;
  downloadingIds: Set<string>;
  downloadTrackOffline: (track: Track) => Promise<void>;
  downloadTracksOffline: (tracks: Track[]) => Promise<void>;
  deleteOfflineTrack: (trackId: string) => Promise<void>;
  clearOfflineCache: () => Promise<void>;

  // Track Metadata Editor
  editingTrack: Track | null;
  setEditingTrack: React.Dispatch<React.SetStateAction<Track | null>>;
  updateTrackMetadata: (
    trackId: string,
    updates: Partial<Pick<Track, 'title' | 'artist' | 'album' | 'artworkUrl' | 'releaseYear' | 'genre'>>
  ) => Promise<void>;

  // Sleep Timer (Minuteur de mise en veille)
  sleepTimerEndsAt: number | null; // timestamp ms
  sleepTimerEndOfTrack: boolean;
  sleepTimerRemainingSec: number | null;
  sleepTimerOpen: boolean;
  setSleepTimerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSleepTimerMinutes: (minutes: number | null) => void;
  setSleepTimerAtEndOfTrack: () => void;

  // Cloud Sync (Supabase Auth + Postgres RLS)
  cloudUser: { id: string; email: string } | null;
  cloudSyncOpen: boolean;
  setCloudSyncOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isCloudSyncing: boolean;
  lastCloudSyncAt: number | null;
  cloudSyncError: string | null;
  signInCloud: (email: string, password: string) => Promise<{ ok: boolean; message: string }>;
  signUpCloud: (email: string, password: string) => Promise<{ ok: boolean; message: string }>;
  signOutCloud: () => Promise<void>;
  syncCloudNow: () => Promise<void>;

  // Replay Listening Stats
  listeningStats: ListeningStats;

  // Library State & Actions
  localTracks: Track[];
  telegramTracks: Track[];
  savedTracks: Track[];
  allLibraryTracks: Track[];
  recentlyPlayed: Track[];
  favoriteIds: Set<string>;
  playlists: Playlist[];
  isImportingLocal: boolean;
  isEnrichingMetadata: boolean;
  enrichProgress: { current: number; total: number; matched: number } | null;
  toastMessage: string | null;
  showToast: (msg: string) => void;

  toggleFavorite: (track: Track) => void;
  saveTrackToLibrary: (track: Track) => void;
  isTrackInLibrary: (trackId: string) => boolean;
  handleImportFiles: (files: FileList | File[]) => Promise<void>;
  removeLocalTrack: (trackId: string) => Promise<void>;
  removeTelegramTrack: (trackId: string) => void;
  enrichLibraryMetadata: (forceAll?: (boolean) | undefined) => Promise<number>;
  exportLibraryBackup: (includeToken?: (boolean) | undefined) => void;
  importLibraryBackup: (file: File) => Promise<{ ok: boolean; message: string }>;

  // Playlists
  createPlaylist: (name: string, description?: (string) | undefined, initialTrack?: (Track) | undefined) => Playlist;
  renamePlaylist: (playlistId: string, newName: string) => void;
  deletePlaylist: (playlistId: string) => void;
  addTrackToPlaylist: (playlistId: string, track: Track) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  getTrackById: (id: string) => Track | undefined;

  // Telegram Bridge
  telegramConfig: TelegramBotConfig;
  updateTelegramConfig: (partial: Partial<TelegramBotConfig>) => void;
  connectAndSyncTelegram: (token: string, autoEnrichArtwork: boolean) => Promise<{ ok: boolean; message: string }>;
  scanBotMissingTracks: () => Promise<{ ok: boolean; message: string }>;
  cancelBotScan: () => void;
  isScanningBot: boolean;
  botScanProgress: BotScanProgress | null;
  scanTelegramChannel: (channelRef: string, fromId: number, toId: number) => Promise<{ ok: boolean; message: string }>;
  toggleTelegramWebhook: (enable: boolean) => Promise<{ ok: boolean; message: string }>;
  isTogglingWebhook: boolean;
  isSyncingTelegram: boolean;
  isScanningChannel: boolean;

  // Self-Hosted Media Server (Navidrome / Subsonic / Jellyfin)
  mediaServerConfig: MediaServerConfig;
  serverAlbums: Album[];
  serverSongs: Track[];
  serverArtists: ArtistSummary[];
  serverPlaylists: ServerPlaylistSummary[];
  isConnectingServer: boolean;
  isLoadingServer: boolean;
  connectMediaServer: (config: MediaServerConfig) => Promise<{ ok: boolean; message: string }>;
  disconnectMediaServer: () => void;
  refreshMediaServer: () => Promise<void>;
}

const MusicContext = createContext<MusicContextValue | null>(null);

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeSaveLocalStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  } catch {
    // Never crash playback or cloud sync if Safari localStorage quota is tight
  }
}

function trackSyncSig(t: Track): string {
  const art = t.artworkUrl && !t.artworkUrl.startsWith('data:image/svg+xml') ? t.artworkUrl : '';
  return `${t.title}|${t.artist}|${t.album}|${art}|${t.telegramFileId || ''}|${t.releaseYear || ''}|${t.genre || ''}|${t.trackNumber ?? ''}`;
}

export function MusicProvider({ children }: { children: React.ReactNode }) {
  // Theme
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const barColor = isDark ? '#000000' : '#ffffff';
    document.documentElement.style.backgroundColor = barColor;
    document.body.style.backgroundColor = barColor;
    safeSaveLocalStorage(THEME_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Navigation
  const [navStack, setNavStack] = useState<NavigationState[]>([{ section: 'home' }]);
  const nav = navStack[navStack.length - 1] ?? { section: 'home' };
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileDockCollapsed, setMobileDockCollapsed] = useState(false);
  const [mobileScrollPastHeader, setMobileScrollPastHeader] = useState(false);
  const [scrollTopSeq, setScrollTopSeq] = useState(0);
  const triggerScrollTop = useCallback(() => setScrollTopSeq((n) => n + 1), []);

  const navigate = useCallback((next: NavigationState) => {
    setNavStack((prev) => {
      const top = prev[prev.length - 1] ?? { section: 'home' };
      if (
        top.section === next.section &&
        top.playlistId === next.playlistId &&
        top.albumId === next.albumId &&
        top.artistName === next.artistName
      ) {
        return prev;
      }
      return [...prev.slice(-19), next];
    });
    setMobileMenuOpen(false);
  }, []);

  const goBack = useCallback(() => {
    setNavStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  }, []);

  // Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2800);
  }, []);

  // Library Data
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [telegramTracks, setTelegramTracks] = useState<Track[]>(() => loadTelegramTracks());
  const [savedTracks, setSavedTracks] = useState<Track[]>(() => loadJson<Track[]>(SAVED_TRACKS_KEY, []));
  const [recentlyPlayed, setRecentlyPlayed] = useState<Track[]>(() => loadJson<Track[]>(RECENT_KEY, []));
  const [favoriteIdsArr, setFavoriteIdsArr] = useState<string[]>(() => loadJson<string[]>(FAVORITES_KEY, []));
  const [playlists, setPlaylists] = useState<Playlist[]>(() =>
    loadJson<Playlist[]>(PLAYLISTS_KEY, [
      {
        id: 'pl-chill-vibes',
        name: 'Mes Essentiels',
        description: 'Vos morceaux favoris réunis au même endroit.',
        trackIds: [],
        createdAt: Date.now() - 86400000,
        gradient: PLAYLIST_GRADIENTS[0] ?? '',
      },
    ])
  );
  const [isImportingLocal, setIsImportingLocal] = useState(false);
  const [isEnrichingMetadata, setIsEnrichingMetadata] = useState(false);
  const [enrichProgress, setEnrichProgress] = useState<{
    current: number;
    total: number;
    matched: number;
  } | null>(null);
  const autoEnrichedOnceRef = useRef(false);

  // Telegram Bot State
  const [telegramConfig, setTelegramConfig] = useState<TelegramBotConfig>(() => loadTelegramConfig());
  const [isSyncingTelegram, setIsSyncingTelegram] = useState(false);
  const [isScanningChannel, setIsScanningChannel] = useState(false);
  const [isScanningBot, setIsScanningBot] = useState(false);
  const [isTogglingWebhook, setIsTogglingWebhook] = useState(false);
  const [botScanProgress, setBotScanProgress] = useState<BotScanProgress | null>(null);
  const botScanAbortRef = useRef<AbortController | null>(null);

  // Self-Hosted Media Server State (Navidrome / Subsonic / Jellyfin)
  const [mediaServerConfig, setMediaServerConfig] = useState<MediaServerConfig>(() =>
    loadMediaServerConfig()
  );
  const [serverAlbums, setServerAlbums] = useState<Album[]>([]);
  const [serverSongs, setServerSongs] = useState<Track[]>([]);
  const [serverArtists, setServerArtists] = useState<ArtistSummary[]>([]);
  const [serverPlaylists, setServerPlaylists] = useState<ServerPlaylistSummary[]>([]);
  const [isConnectingServer, setIsConnectingServer] = useState(false);
  const [isLoadingServer, setIsLoadingServer] = useState(false);

  const loadServerData = useCallback(async (cfg: MediaServerConfig) => {
    if (!cfg.connected) {
      setServerAlbums([]);
      setServerSongs([]);
      setServerArtists([]);
      setServerPlaylists([]);
      return;
    }
    setIsLoadingServer(true);
    try {
      const overview = await fetchServerOverview(cfg);
      setServerAlbums(overview.albums);
      setServerSongs(overview.songs);
      setServerArtists(overview.artists);
      setServerPlaylists(overview.playlists);
    } catch {
      // Keep UI responsive if self-hosted server is temporarily offline
    } finally {
      setIsLoadingServer(false);
    }
  }, []);

  // Load local tracks & large Telegram catalog from IndexedDB + connected media server on mount
  useEffect(() => {
    loadLocalTracks().then(setLocalTracks);
    loadTelegramTracksAsync().then((idbTracks) => {
      if (idbTracks.length === 0) return;
      setTelegramTracks((prev) => {
        const map = new Map<string, Track>();
        for (const t of idbTracks) map.set(t.id, t);
        for (const t of prev) map.set(t.id, t);
        return Array.from(map.values()).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
      });
    });
    if (mediaServerConfig.connected) {
      loadServerData(mediaServerConfig);
    }
  }, []);

  const connectMediaServer = useCallback(
    async (input: MediaServerConfig) => {
      setIsConnectingServer(true);
      try {
        const connectedCfg = await testAndConnectMediaServer(input);
        setMediaServerConfig(connectedCfg);
        await loadServerData(connectedCfg);
        const msg = `Connecté à ${connectedCfg.serverName || 'votre serveur'} (${connectedCfg.url})`;
        showToast(msg);
        return { ok: true, message: msg };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Impossible de se connecter au serveur musical.';
        return { ok: false, message: msg };
      } finally {
        setIsConnectingServer(false);
      }
    },
    [loadServerData, showToast]
  );

  const disconnectMediaServer = useCallback(() => {
    const next: MediaServerConfig = {
      ...mediaServerConfig,
      connected: false,
      jellyfinToken: undefined,
    };
    saveMediaServerConfig(next);
    setMediaServerConfig(next);
    setServerAlbums([]);
    setServerSongs([]);
    setServerArtists([]);
    setServerPlaylists([]);
    showToast('Serveur musical déconnecté');
  }, [mediaServerConfig, showToast]);

  const refreshMediaServer = useCallback(async () => {
    await loadServerData(mediaServerConfig);
    showToast('Bibliothèque du serveur actualisée');
  }, [loadServerData, mediaServerConfig, showToast]);

  // Persist states safely (never crash on Safari localStorage quota)
  useEffect(() => {
    safeSaveLocalStorage(FAVORITES_KEY, favoriteIdsArr);
  }, [favoriteIdsArr]);

  useEffect(() => {
    safeSaveLocalStorage(SAVED_TRACKS_KEY, savedTracks);
  }, [savedTracks]);

  useEffect(() => {
    safeSaveLocalStorage(PLAYLISTS_KEY, playlists);
  }, [playlists]);

  useEffect(() => {
    safeSaveLocalStorage(RECENT_KEY, recentlyPlayed.slice(0, 30));
  }, [recentlyPlayed]);

  const favoriteIds = useMemo(() => new Set(favoriteIdsArr), [favoriteIdsArr]);

  const allLibraryTracks = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of [...telegramTracks, ...localTracks, ...serverSongs, ...savedTracks]) {
      if (t.source === 'itunes') continue;
      if (!map.has(t.id)) map.set(t.id, t);
    }
    return Array.from(map.values()).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  }, [localTracks, telegramTracks, serverSongs, savedTracks]);

  const trackIndexMap = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of [...allLibraryTracks, ...recentlyPlayed]) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
    return map;
  }, [allLibraryTracks, recentlyPlayed]);

  const getTrackById = useCallback((id: string) => trackIndexMap.get(id), [trackIndexMap]);

  const ensureTrackSaved = useCallback((track: Track) => {
    if (track.source === 'itunes' || track.source === 'subsonic' || track.source === 'jellyfin') {
      setSavedTracks((prev) => {
        if (prev.some((t) => t.id === track.id)) return prev;
        return [{ ...track, addedAt: Date.now() }, ...prev];
      });
    }
  }, []);

  const saveTrackToLibrary = useCallback(
    (track: Track) => {
      ensureTrackSaved(track);
      showToast(`« ${track.title} » ajouté à la bibliothèque`);
    },
    [ensureTrackSaved, showToast]
  );

  const isTrackInLibrary = useCallback(
    (trackId: string) => allLibraryTracks.some((t) => t.id === trackId),
    [allLibraryTracks]
  );

  const toggleFavorite = useCallback(
    (track: Track) => {
      const exists = favoriteIds.has(track.id);
      if (exists) {
        setFavoriteIdsArr((prev) => prev.filter((id) => id !== track.id));
        showToast('Retiré des favoris');
      } else {
        ensureTrackSaved(track);
        setFavoriteIdsArr((prev) => [track.id, ...prev]);
        showToast('Ajouté aux favoris');
      }
    },
    [favoriteIds, ensureTrackSaved, showToast]
  );

  const handleImportFiles = useCallback(
    async (files: FileList | File[]) => {
      setIsImportingLocal(true);
      try {
        const added = await importLocalFiles(files);
        if (added.length > 0) {
          setLocalTracks((prev) => [...added, ...prev]);
          showToast(
            added.length === 1
              ? `« ${added[0]?.title ?? 'Morceau'} » importé dans votre bibliothèque`
              : `${added.length} morceaux importés dans votre bibliothèque`
          );
        } else {
          showToast('Aucun fichier audio pris en charge détecté');
        }
      } catch {
        showToast("Erreur lors de l'import des fichiers audio");
      } finally {
        setIsImportingLocal(false);
      }
    },
    [showToast]
  );

  const removeLocalTrack = useCallback(
    async (trackId: string) => {
      await deleteLocalTrack(trackId);
      setLocalTracks((prev) => prev.filter((t) => t.id !== trackId));
      showToast('Morceau local supprimé');
    },
    [showToast]
  );

  const removeTelegramTrack = useCallback(
    (trackId: string) => {
      setTelegramTracks((prev) => {
        const next = prev.filter((t) => t.id !== trackId);
        saveTelegramTracks(next);
        return next;
      });
      if (cloudUserIdRef.current) {
        deleteSharedTrack(trackId).catch(() => {});
      }
      showToast('Morceau retiré de la bibliothèque');
    },
    [showToast]
  );

  const enrichLibraryMetadata = useCallback(
    async (forceAll = false): Promise<number> => {
      if (isEnrichingMetadata) return 0;
      const tgTargets = telegramTracks.filter(
        (t) => forceAll || isGenericAlbum(t.album) || isGenericArtist(t.artist)
      );
      const localTargets = localTracks.filter(
        (t) => forceAll || isGenericAlbum(t.album) || isGenericArtist(t.artist)
      );
      const total = tgTargets.length + localTargets.length;
      if (total === 0) {
        showToast('Tous vos morceaux sont déjà classés avec leurs vrais albums et artistes !');
        return 0;
      }

      setIsEnrichingMetadata(true);
      setEnrichProgress({ current: 0, total, matched: 0 });
      let totalUpdated = 0;

      try {
        if (tgTargets.length > 0) {
          const tgRes = await enrichTelegramTracksMetadata(
            telegramTracks,
            forceAll,
            (cur, _t, matched) => {
              setEnrichProgress({ current: cur, total, matched });
            },
            (liveSnapshot) => {
              setTelegramTracks(liveSnapshot);
            }
          );
          setTelegramTracks(tgRes.tracks);
          totalUpdated += tgRes.updatedCount;
        }

        if (localTargets.length > 0) {
          const offset = tgTargets.length;
          const prevMatched = totalUpdated;
          const locRes = await enrichLocalTracksMetadata(
            localTracks,
            forceAll,
            (cur, _t, matched) => {
              setEnrichProgress({
                current: offset + cur,
                total,
                matched: prevMatched + matched,
              });
            },
            (liveSnapshot) => {
              setLocalTracks(liveSnapshot);
            }
          );
          setLocalTracks(locRes.tracks);
          totalUpdated += locRes.updatedCount;
        }

        showToast(
          totalUpdated > 0
            ? `${totalUpdated} morceau${totalUpdated > 1 ? 'x' : ''} classé${totalUpdated > 1 ? 's' : ''} avec les vrais albums et artistes !`
            : 'Aucune nouvelle correspondance trouvée pour les titres restants.'
        );
        return totalUpdated;
      } catch {
        showToast('Erreur lors du classement automatique des métadonnées');
        return totalUpdated;
      } finally {
        setIsEnrichingMetadata(false);
        setEnrichProgress(null);
      }
    },
    [isEnrichingMetadata, telegramTracks, localTracks, showToast]
  );

  // Auto-classify any unclassified Telegram/local tracks once on startup
  useEffect(() => {
    if (autoEnrichedOnceRef.current) return;
    const hasUnclassified = [...telegramTracks, ...localTracks].some(
      (t) => isGenericAlbum(t.album) || isGenericArtist(t.artist)
    );
    if (hasUnclassified) {
      autoEnrichedOnceRef.current = true;
      enrichLibraryMetadata(false);
    }
  }, [telegramTracks, localTracks, enrichLibraryMetadata]);

  const exportLibraryBackup = useCallback(
    (includeToken = false) => {
      const payload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        telegramTracks,
        savedTracks,
        playlists,
        favoriteIds: favoriteIdsArr,
        telegramConfig: {
          ...telegramConfig,
          token: includeToken ? telegramConfig.token : '',
        },
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `musique-bibliotheque-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(
        `Sauvegarde exportée (${telegramTracks.length + savedTracks.length} morceaux, ${playlists.length} playlists)`
      );
    },
    [telegramTracks, savedTracks, playlists, favoriteIdsArr, telegramConfig, showToast]
  );

  const importLibraryBackup = useCallback(
    async (file: File): Promise<{ ok: boolean; message: string }> => {
      try {
        if (file.size > 25 * 1024 * 1024) {
          const msg = 'Fichier trop volumineux (25 Mo max).';
          showToast(msg);
          return { ok: false, message: msg };
        }
        const text = await file.text();
        const data = JSON.parse(text) as {
          telegramTracks?: (Track[]) | undefined;
          savedTracks?: (Track[]) | undefined;
          playlists?: (Playlist[]) | undefined;
          favoriteIds?: (string[]) | undefined;
          telegramConfig?: (Partial<TelegramBotConfig>) | undefined;
        };

        const sanitizeImportedTrack = (raw: Track): Track | null => {
          if (!raw || typeof raw.id !== 'string' || typeof raw.title !== 'string') return null;
          return {
            ...raw,
            id: raw.id.slice(0, 200),
            title: raw.title.slice(0, 300),
            artist: (typeof raw.artist === 'string' ? raw.artist : 'Artiste inconnu').slice(0, 300),
            album: (typeof raw.album === 'string' ? raw.album : '').slice(0, 300),
            artworkUrl: sanitizeMediaUrl(raw.artworkUrl),
            audioUrl: sanitizeMediaUrl(raw.audioUrl),
          };
        };

        let addedTg = 0;
        if (Array.isArray(data.telegramTracks)) {
          setTelegramTracks((prev) => {
            const map = new Map(prev.map((t) => [t.id, t]));
            for (const raw of data.telegramTracks!.slice(0, 15000)) {
              const t = sanitizeImportedTrack(raw);
              if (!t) continue;
              if (!map.has(t.id)) addedTg++;
              map.set(t.id, t);
            }
            const merged = Array.from(map.values()).sort(
              (a, b) => (b.addedAt || 0) - (a.addedAt || 0)
            );
            saveTelegramTracks(merged);
            return merged;
          });
        }

        if (Array.isArray(data.savedTracks)) {
          setSavedTracks((prev) => {
            const map = new Map(prev.map((t) => [t.id, t]));
            for (const raw of data.savedTracks!.slice(0, 15000)) {
              const t = sanitizeImportedTrack(raw);
              if (t) map.set(t.id, t);
            }
            return Array.from(map.values());
          });
        }

        if (Array.isArray(data.playlists)) {
          setPlaylists((prev) => {
            const map = new Map(prev.map((p) => [p.id, p]));
            for (const p of data.playlists!.slice(0, 500)) {
              if (!p || typeof p.id !== 'string' || typeof p.name !== 'string') continue;
              map.set(p.id, {
                ...p,
                name: p.name.slice(0, 120),
                description: (typeof p.description === 'string' ? p.description : '').slice(0, 500),
                coverUrl: sanitizeMediaUrl(p.coverUrl) || undefined,
                trackIds: Array.isArray(p.trackIds)
                  ? p.trackIds.filter((id): id is string => typeof id === 'string')
                  : [],
              });
            }
            return Array.from(map.values());
          });
        }

        if (Array.isArray(data.favoriteIds)) {
          const safeFavs = data.favoriteIds.filter((id): id is string => typeof id === 'string');
          setFavoriteIdsArr((prev) => Array.from(new Set([...safeFavs, ...prev])));
        }

        if (data.telegramConfig && typeof data.telegramConfig === 'object') {
          const importedToken =
            typeof data.telegramConfig.token === 'string' &&
            /^\d+:[A-Za-z0-9_-]{20,}$/.test(data.telegramConfig.token.trim())
              ? data.telegramConfig.token.trim()
              : '';
          setTelegramConfig((prev) => {
            const next: TelegramBotConfig = {
              ...prev,
              ...data.telegramConfig,
              token: importedToken || prev.token,
            };
            saveTelegramConfig(next);
            return next;
          });
        }

        const msg = `Sauvegarde importée (${data.telegramTracks?.length || 0} morceaux Telegram, ${addedTg} ajoutés, ${data.playlists?.length || 0} playlists) !`;
        showToast(msg);
        return { ok: true, message: msg };
      } catch {
        const msg = 'Fichier de sauvegarde JSON invalide.';
        showToast(msg);
        return { ok: false, message: msg };
      }
    },
    [showToast]
  );

  // Playlists CRUD
  const createPlaylist = useCallback(
    (name: string, description = '', initialTrack?: (Track) | undefined): Playlist => {
      if (initialTrack) ensureTrackSaved(initialTrack);
      const pl: Playlist = {
        id: `pl-${Date.now()}`,
        name: name.trim() || 'Nouvelle playlist',
        description: description.trim(),
        trackIds: initialTrack ? [initialTrack.id] : [],
        createdAt: Date.now(),
        gradient: PLAYLIST_GRADIENTS[playlists.length % PLAYLIST_GRADIENTS.length] ?? '',
        coverUrl: initialTrack?.artworkUrl,
      };
      setPlaylists((prev) => [pl, ...prev]);
      showToast(`Playlist « ${pl.name} » créée`);
      return pl;
    },
    [ensureTrackSaved, playlists.length, showToast]
  );

  const renamePlaylist = useCallback(
    (playlistId: string, newName: string) => {
      const cleaned = newName.trim();
      if (!cleaned) return;
      setPlaylists((prev) =>
        prev.map((pl) => (pl.id === playlistId ? { ...pl, name: cleaned } : pl))
      );
      showToast(`Playlist renommée en « ${cleaned} »`);
    },
    [showToast]
  );

  const deletePlaylist = useCallback(
    (playlistId: string) => {
      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      if (cloudUserIdRef.current) {
        deletePersonalPlaylist(cloudUserIdRef.current, playlistId).catch(() => {});
      }
      if (nav.section === 'playlist' && nav.playlistId === playlistId) {
        navigate({ section: 'home' });
      }
      showToast('Playlist supprimée');
    },
    [nav, navigate, showToast]
  );

  const addTrackToPlaylist = useCallback(
    (playlistId: string, track: Track) => {
      ensureTrackSaved(track);
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (pl.trackIds.includes(track.id)) return pl;
          return {
            ...pl,
            trackIds: [...pl.trackIds, track.id],
            coverUrl: pl.coverUrl || track.artworkUrl,
          };
        })
      );
      const target = playlists.find((p) => p.id === playlistId);
      showToast(`Ajouté à « ${target?.name || 'la playlist'} »`);
    },
    [ensureTrackSaved, playlists, showToast]
  );

  const removeTrackFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId ? { ...pl, trackIds: pl.trackIds.filter((id) => id !== trackId) } : pl
      )
    );
  }, []);

  // Telegram Sync
  const updateTelegramConfig = useCallback((partial: Partial<TelegramBotConfig>) => {
    setTelegramConfig((prev) => {
      const next = { ...prev, ...partial };
      saveTelegramConfig(next);
      return next;
    });
  }, []);

  const connectAndSyncTelegram = useCallback(
    async (token: string, autoEnrichArtwork: boolean) => {
      setIsSyncingTelegram(true);
      try {
        const verification = await verifyTelegramBot(token);
        if (!verification.ok) {
          return { ok: false, message: verification.error || 'Token invalide.' };
        }
        const baseConfig: TelegramBotConfig = {
          ...telegramConfig,
          token: token.trim(),
          botUsername: verification.username,
          botName: verification.firstName,
          autoEnrichArtwork,
          lastSyncedAt: Date.now(),
        };

        // When 24/7 webhook is active, Telegram disables getUpdates (HTTP 409) — pull live tracks from Supabase instead!
        if (baseConfig.webhookEnabled && cloudUserIdRef.current) {
          saveTelegramConfig(baseConfig);
          setTelegramConfig(baseConfig);
          const snap = await fetchCloudLibrary(cloudUserIdRef.current);
          const mergedMap = new Map<string, Track>();
          for (const t of snap.tracks) mergedMap.set(t.id, t);
          for (const t of telegramTracks) {
            if (!mergedMap.has(t.id)) mergedMap.set(t.id, t);
          }
          const merged = Array.from(mergedMap.values()).sort(
            (a, b) => (b.addedAt || 0) - (a.addedAt || 0)
          );
          const added = Math.max(0, merged.length - telegramTracks.length);
          saveTelegramTracks(merged);
          setTelegramTracks(merged);
          const msg =
            added > 0
              ? `Synchro 24h/24 : +${added} nouveau${added > 1 ? 'x' : ''} morceau${added > 1 ? 'x' : ''} reçu${added > 1 ? 's' : ''} (${merged.length} au total)`
              : `Connecté à @${verification.username} (Webhook 24h/24 actif • ${merged.length} morceaux)`;
          showToast(msg);
          return { ok: true, message: msg };
        }

        const syncRes = await syncTelegramBotAudio(baseConfig, telegramTracks);
        const updatedConfig: TelegramBotConfig = {
          ...baseConfig,
          userChatId: syncRes.userChatId,
          userChatLabel: syncRes.userChatLabel,
          lastUpdateId: syncRes.lastUpdateId,
          detectedChannels: syncRes.detectedChannels,
        };
        saveTelegramConfig(updatedConfig);
        setTelegramConfig(updatedConfig);
        setTelegramTracks(syncRes.tracks);

        // Automatically classify newly imported tracks with real albums & HD covers in background
        if (syncRes.addedCount > 0 && autoEnrichArtwork) {
          setIsEnrichingMetadata(true);
          setEnrichProgress({ current: 0, total: syncRes.addedCount, matched: 0 });
          enrichTelegramTracksMetadata(
            syncRes.tracks,
            false,
            (cur, tot, matched) => setEnrichProgress({ current: cur, total: tot, matched }),
            (liveSnapshot) => setTelegramTracks(liveSnapshot)
          )
            .then((res) => setTelegramTracks(res.tracks))
            .finally(() => {
              setIsEnrichingMetadata(false);
              setEnrichProgress(null);
            });
        }

        const parts: string[] = [`Connecté à @${verification.username}`];
        if (syncRes.addedCount > 0) {
          parts.push(
            `${syncRes.addedCount} nouveau${syncRes.addedCount > 1 ? 'x' : ''} morceau${syncRes.addedCount > 1 ? 'x' : ''} importé${syncRes.addedCount > 1 ? 's' : ''}`
          );
        } else {
          parts.push(
            `${syncRes.updatesCount} événement${syncRes.updatesCount > 1 ? 's' : ''} récent${syncRes.updatesCount > 1 ? 's' : ''} lu${syncRes.updatesCount > 1 ? 's' : ''} (${syncRes.tracks.length} morceau${syncRes.tracks.length > 1 ? 'x' : ''} au total)`
          );
        }
        if (syncRes.skippedTooLarge > 0) {
          parts.push(`${syncRes.skippedTooLarge} fichier(s) > 20 Mo ignoré(s)`);
        }
        const msg = parts.join(' — ');
        showToast(msg);
        return { ok: true, message: msg };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erreur de connexion au bot Telegram';
        return { ok: false, message: msg };
      } finally {
        setIsSyncingTelegram(false);
      }
    },
    [telegramConfig, telegramTracks, showToast]
  );

  const cancelBotScan = useCallback(() => {
    botScanAbortRef.current?.abort();
  }, []);

  const scanBotMissingTracks = useCallback(async () => {
    if (!telegramConfig.token) {
      return { ok: false, message: 'Connectez d’abord le token de votre bot.' };
    }
    if (isScanningBot) {
      return { ok: false, message: 'Un scan complet est déjà en cours.' };
    }

    const controller = new AbortController();
    botScanAbortRef.current = controller;
    setIsScanningBot(true);
    setBotScanProgress(null);

    try {
      let workingTracks = telegramTracksRef.current;
      let workingConfig = telegramConfigRef.current;
      let addedFromUpdates = 0;

      try {
        const quick = await syncTelegramBotAudio(workingConfig, workingTracks);
        workingTracks = quick.tracks;
        addedFromUpdates = quick.addedCount;
        workingConfig = {
          ...workingConfig,
          userChatId: quick.userChatId || workingConfig.userChatId,
          userChatLabel: quick.userChatLabel || workingConfig.userChatLabel,
          lastUpdateId: quick.lastUpdateId || workingConfig.lastUpdateId,
          detectedChannels: quick.detectedChannels,
          lastSyncedAt: Date.now(),
        };
        saveTelegramConfig(workingConfig);
        setTelegramConfig(workingConfig);
        setTelegramTracks(workingTracks);
      } catch {
        // continue with existing userChatId if getUpdates fails transiently
      }

      const scanRes = await scanBotPrivateChatMissingTracks(workingConfig, workingTracks, {
        signal: controller.signal,
        onProgress: (p) => setBotScanProgress(p),
        onBatchUpdate: (snapshot) => setTelegramTracks(snapshot),
        milestoneEvery: 100,
        onMilestone: (snapshot, addedSoFar) => {
          setTelegramTracks(snapshot);
          if (cloudUserIdRef.current) {
            pushSharedTracks(cloudUserIdRef.current, snapshot).catch(() => {});
          }
          showToast(
            `Palier auto : +${addedSoFar} morceaux récupérés et sauvegardés (${snapshot.length} au total)`
          );
        },
      });

      setTelegramTracks(scanRes.tracks);
      const totalAdded = addedFromUpdates + scanRes.addedCount;

      if (totalAdded > 0 && workingConfig.autoEnrichArtwork) {
        setIsEnrichingMetadata(true);
        setEnrichProgress({ current: 0, total: totalAdded, matched: 0 });
        enrichTelegramTracksMetadata(
          scanRes.tracks,
          false,
          (cur, tot, matched) => setEnrichProgress({ current: cur, total: tot, matched }),
          (liveSnapshot) => setTelegramTracks(liveSnapshot)
        )
          .then((res) => setTelegramTracks(res.tracks))
          .finally(() => {
            setIsEnrichingMetadata(false);
            setEnrichProgress(null);
          });
      }

      const statusPrefix = scanRes.aborted ? 'Scan mis en pause' : 'Scan complet terminé';
      const msg =
        totalAdded > 0
          ? `${statusPrefix} : +${totalAdded} morceau${totalAdded > 1 ? 'x' : ''} manquant${totalAdded > 1 ? 's' : ''} récupéré${totalAdded > 1 ? 's' : ''} (${scanRes.scannedCount}/${scanRes.totalMessages} messages vérifiés, ${scanRes.alreadyInApp} déjà présents)${
              scanRes.skippedTooLarge > 0 ? ` • ${scanRes.skippedTooLarge} > 20 Mo ignoré(s)` : ''
            }.`
          : `${statusPrefix} : ${scanRes.scannedCount}/${scanRes.totalMessages} messages vérifiés — tous vos morceaux (${scanRes.alreadyInApp}) sont déjà dans l’app !`;

      showToast(msg);
      return { ok: true, message: msg };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors du scan complet du bot.';
      showToast(msg);
      return { ok: false, message: msg };
    } finally {
      setIsScanningBot(false);
      botScanAbortRef.current = null;
    }
  }, [telegramConfig.token, isScanningBot, showToast]);

  // Continuous Automatic Bot Watcher (polls silently every 25s + checkpoints every 100 new tracks!)
  const autoPollBusyRef = useRef(false);
  const autoSyncFlagsRef = useRef({
    syncing: false,
    scanningBot: false,
    scanningChannel: false,
    enriching: false,
  });
  autoSyncFlagsRef.current = {
    syncing: isSyncingTelegram,
    scanningBot: isScanningBot,
    scanningChannel: isScanningChannel,
    enriching: isEnrichingMetadata,
  };

  useEffect(() => {
    const token = telegramConfig.token?.trim();
    const enabled = telegramConfig.autoSyncEnabled !== false;
    if (!token || !enabled || telegramConfig.webhookEnabled) return;

    const runSilentAutoSync = async () => {
      if (document.visibilityState !== 'visible') return;
      const f = autoSyncFlagsRef.current;
      if (autoPollBusyRef.current || f.syncing || f.scanningBot || f.scanningChannel) return;

      autoPollBusyRef.current = true;
      try {
        const cfg = telegramConfigRef.current;
        if (!cfg.token?.trim()) return;
        const currentTracks = telegramTracksRef.current;
        const res = await syncTelegramBotAudio(cfg, currentTracks);

        const nextCfg: TelegramBotConfig = {
          ...cfg,
          userChatId: res.userChatId || cfg.userChatId,
          userChatLabel: res.userChatLabel || cfg.userChatLabel,
          lastUpdateId: res.lastUpdateId || cfg.lastUpdateId,
          detectedChannels: res.detectedChannels,
          lastSyncedAt: Date.now(),
        };

        if (
          res.addedCount > 0 ||
          res.userChatId !== cfg.userChatId ||
          res.lastUpdateId !== cfg.lastUpdateId
        ) {
          saveTelegramConfig(nextCfg);
          setTelegramConfig(nextCfg);
        }

        if (res.addedCount > 0) {
          setTelegramTracks(res.tracks);

          if (cloudUserIdRef.current) {
            pushSharedTracks(cloudUserIdRef.current, res.tracks).catch(() => {});
          }

          showToast(
            res.addedCount >= 100
              ? `Synchro auto : +${res.addedCount} nouveaux morceaux ajoutés et synchronisés !`
              : `Synchro auto : +${res.addedCount} nouveau${res.addedCount > 1 ? 'x' : ''} morceau${res.addedCount > 1 ? 'x' : ''} ajouté${res.addedCount > 1 ? 's' : ''}`
          );

          if (nextCfg.autoEnrichArtwork && !autoSyncFlagsRef.current.enriching) {
            setIsEnrichingMetadata(true);
            setEnrichProgress({ current: 0, total: res.addedCount, matched: 0 });
            enrichTelegramTracksMetadata(
              res.tracks,
              false,
              (cur, tot, matched) => setEnrichProgress({ current: cur, total: tot, matched }),
              (liveSnapshot) => setTelegramTracks(liveSnapshot)
            )
              .then((enriched) => {
                setTelegramTracks(enriched.tracks);
                if (cloudUserIdRef.current) {
                  pushSharedTracks(cloudUserIdRef.current, enriched.tracks).catch(() => {});
                }
              })
              .finally(() => {
                setIsEnrichingMetadata(false);
                setEnrichProgress(null);
              });
          }
        }
      } catch {
        // silent background check
      } finally {
        autoPollBusyRef.current = false;
      }
    };

    const startupTimer = window.setTimeout(runSilentAutoSync, 6_000);
    const interval = window.setInterval(runSilentAutoSync, 25_000);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        runSilentAutoSync();
      }
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.clearTimeout(startupTimer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [telegramConfig.token, telegramConfig.autoSyncEnabled, telegramConfig.webhookEnabled, showToast]);

  const scanTelegramChannel = useCallback(
    async (channelRef: string, fromId: number, toId: number) => {
      if (!telegramConfig.token) {
        return { ok: false, message: 'Connectez d’abord le token de votre bot Telegram.' };
      }
      setIsScanningChannel(true);
      try {
        const result = await scanTelegramChannelHistory(
          telegramConfig,
          channelRef,
          fromId,
          toId,
          telegramTracks
        );
        setTelegramTracks(result.tracks);
        if (result.addedCount > 0 && telegramConfig.autoEnrichArtwork) {
          setIsEnrichingMetadata(true);
          setEnrichProgress({ current: 0, total: result.addedCount, matched: 0 });
          enrichTelegramTracksMetadata(
            result.tracks,
            false,
            (cur, tot, matched) => setEnrichProgress({ current: cur, total: tot, matched }),
            (liveSnapshot) => setTelegramTracks(liveSnapshot)
          )
            .then((res) => setTelegramTracks(res.tracks))
            .finally(() => {
              setIsEnrichingMetadata(false);
              setEnrichProgress(null);
            });
        }
        const msg =
          result.addedCount > 0
            ? `Canal « ${result.chatTitle} » : ${result.addedCount} morceau${result.addedCount > 1 ? 'x' : ''} importé${result.addedCount > 1 ? 's' : ''} (${result.scannedCount} messages analysés)${
                result.skippedTooLarge > 0 ? ` • ${result.skippedTooLarge} > 20 Mo ignoré(s)` : ''
              }.`
            : `Canal « ${result.chatTitle} » : ${result.scannedCount} messages analysés (#${fromId} à #${toId}), aucun nouveau fichier audio trouvé${
                result.skippedTooLarge > 0 ? ` (${result.skippedTooLarge} fichier(s) > 20 Mo ignoré(s))` : ''
              }.`;
        showToast(msg);
        return { ok: true, message: msg };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erreur lors du scan du canal';
        return { ok: false, message: msg };
      } finally {
        setIsScanningChannel(false);
      }
    },
    [telegramConfig, telegramTracks, showToast]
  );

  // Audio Settings, Offline Cache, Track Editor & Replay Listening Stats
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => loadAudioSettings());
  const [audioSettingsOpen, setAudioSettingsOpen] = useState(false);
  const [offlineIdsArr, setOfflineIdsArr] = useState<string[]>(() => loadOfflineIds());
  const [downloadingIdsArr, setDownloadingIdsArr] = useState<string[]>([]);
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [listeningStats, setListeningStats] = useState<ListeningStats>(() =>
    loadJson<ListeningStats>(STATS_KEY, {
      totalSeconds: 0,
      totalPlays: 0,
      trackPlays: {},
      artistPlays: {},
    })
  );

  const offlineIds = useMemo(() => new Set(offlineIdsArr), [offlineIdsArr]);
  const downloadingIds = useMemo(() => new Set(downloadingIdsArr), [downloadingIdsArr]);

  useEffect(() => {
    safeSaveLocalStorage(STATS_KEY, listeningStats);
  }, [listeningStats]);

  const updateAudioSettings = useCallback((partial: Partial<AudioSettings>) => {
    setAudioSettings((prev) => {
      const next = { ...prev, ...partial };
      saveAudioSettings(next);
      return next;
    });
  }, []);

  const [isMixingNow, setIsMixingNow] = useState(false);
  const [mixingNextTrack, setMixingNextTrack] = useState<Track | null>(null);

  // Sleep Timer state (timestamp or end-of-track)
  const [sleepTimerEndsAt, setSleepTimerEndsAt] = useState<number | null>(null);
  const [sleepTimerEndOfTrack, setSleepTimerEndOfTrack] = useState(false);
  const [sleepTimerRemainingSec, setSleepTimerRemainingSec] = useState<number | null>(null);
  const [sleepTimerOpen, setSleepTimerOpen] = useState(false);
  const sleepEndOfTrackRef = useRef(false);
  sleepEndOfTrackRef.current = sleepTimerEndOfTrack;

  const setSleepTimerMinutes = useCallback(
    (minutes: number | null) => {
      setSleepTimerEndOfTrack(false);
      if (!minutes || minutes <= 0) {
        setSleepTimerEndsAt(null);
        setSleepTimerRemainingSec(null);
        showToast('Minuteur de mise en veille désactivé');
        return;
      }
      const endsAt = Date.now() + minutes * 60 * 1000;
      setSleepTimerEndsAt(endsAt);
      setSleepTimerRemainingSec(minutes * 60);
      showToast(`Mise en veille dans ${minutes} min`);
    },
    [showToast]
  );

  const setSleepTimerAtEndOfTrack = useCallback(() => {
    setSleepTimerEndsAt(null);
    setSleepTimerRemainingSec(null);
    setSleepTimerEndOfTrack(true);
    showToast('La lecture s’arrêtera à la fin du morceau');
  }, [showToast]);

  const toggleAutoMix = useCallback(() => {
    setAudioSettings((prev) => {
      const nextAutoMix = !prev.autoMix;
      const next: AudioSettings = { ...prev, autoMix: nextAutoMix };
      saveAudioSettings(next);
      showToast(
        nextAutoMix
          ? `Mode Mixage DJ activé (${next.autoMixSeconds} s)`
          : 'Mode Mixage DJ désactivé'
      );
      return next;
    });
  }, [showToast]);

  const downloadTrackOffline = useCallback(
    async (track: Track) => {
      if (offlineIds.has(track.id) || track.source === 'local') {
        showToast(`« ${track.title} » est déjà disponible hors-ligne`);
        return;
      }
      setDownloadingIdsArr((prev) => (prev.includes(track.id) ? prev : [...prev, track.id]));
      try {
        const ok = await downloadTrackForOffline(track, telegramConfig.token);
        if (ok) {
          setOfflineIdsArr(loadOfflineIds());
          showToast(`« ${track.title} » téléchargé pour écoute hors-ligne`);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Échec du téléchargement hors-ligne');
      } finally {
        setDownloadingIdsArr((prev) => prev.filter((id) => id !== track.id));
      }
    },
    [offlineIds, telegramConfig.token, showToast]
  );

  const downloadTracksOffline = useCallback(
    async (tracks: Track[]) => {
      const pending = tracks.filter((t) => t.source !== 'local' && !offlineIds.has(t.id));
      if (pending.length === 0) {
        showToast('Tous ces morceaux sont déjà disponibles hors-ligne !');
        return;
      }
      showToast(`Téléchargement hors-ligne de ${pending.length} morceau${pending.length > 1 ? 'x' : ''}…`);
      let okCount = 0;
      for (const track of pending) {
        setDownloadingIdsArr((prev) => (prev.includes(track.id) ? prev : [...prev, track.id]));
        try {
          const ok = await downloadTrackForOffline(track, telegramConfig.token);
          if (ok) {
            okCount++;
            setOfflineIdsArr(loadOfflineIds());
          }
        } catch {
          // continue batch
        } finally {
          setDownloadingIdsArr((prev) => prev.filter((id) => id !== track.id));
        }
      }
      showToast(`${okCount} morceau${okCount > 1 ? 'x' : ''} prêt${okCount > 1 ? 's' : ''} pour l’écoute hors-ligne`);
    },
    [offlineIds, telegramConfig.token, showToast]
  );

  const deleteOfflineTrack = useCallback(
    async (trackId: string) => {
      await removeOfflineTrack(trackId);
      setOfflineIdsArr(loadOfflineIds());
      showToast('Retiré du stockage hors-ligne');
    },
    [showToast]
  );

  const clearOfflineCache = useCallback(async () => {
    await clearAllOfflineTracks();
    setOfflineIdsArr([]);
    showToast('Cache audio hors-ligne vidé');
  }, [showToast]);

  const updateTrackMetadata = useCallback(
    async (
      trackId: string,
      updates: Partial<Pick<Track, 'title' | 'artist' | 'album' | 'artworkUrl' | 'releaseYear' | 'genre'>>
    ) => {
      const patch = (t: Track): Track => (t.id === trackId ? { ...t, ...updates } : t);

      setTelegramTracks((prev) => {
        if (!prev.some((t) => t.id === trackId)) return prev;
        const next = prev.map(patch);
        saveTelegramTracks(next);
        return next;
      });
      setSavedTracks((prev) => (prev.some((t) => t.id === trackId) ? prev.map(patch) : prev));
      setRecentlyPlayed((prev) => (prev.some((t) => t.id === trackId) ? prev.map(patch) : prev));
      setQueue((prev) => (prev.some((t) => t.id === trackId) ? prev.map(patch) : prev));
      setHistory((prev) => (prev.some((t) => t.id === trackId) ? prev.map(patch) : prev));

      if (trackId.startsWith('local-')) {
        const updatedLocal = await updateLocalTrackMetadata(trackId, updates);
        if (updatedLocal) {
          setLocalTracks((prev) => prev.map((t) => (t.id === trackId ? updatedLocal : t)));
        }
      }

      showToast('Informations du morceau mises à jour');
    },
    [showToast]
  );

  // ========================
  // CLOUD SYNC (Supabase Auth + Postgres RLS Bidirectional Sync)
  // ========================
  const [cloudUser, setCloudUser] = useState<{ id: string; email: string } | null>(null);
  const [cloudSyncOpen, setCloudSyncOpen] = useState(false);
  const [isCloudSyncing, setIsCloudSyncing] = useState(false);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<number | null>(null);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);

  const cloudUserIdRef = useRef<string | null>(null);
  cloudUserIdRef.current = cloudUser?.id ?? null;
  const lastSyncedTrackSigRef = useRef<Map<string, string>>(new Map());
  const isPullingCloudRef = useRef(false);
  const syncGenerationRef = useRef(0);
  const initialCloudSyncDoneRef = useRef<string | null>(null);

  // Refs for latest local data during bidirectional cloud merge
  const telegramTracksRef = useRef(telegramTracks);
  telegramTracksRef.current = telegramTracks;
  const playlistsRef = useRef(playlists);
  playlistsRef.current = playlists;
  const favoriteIdsArrRef = useRef(favoriteIdsArr);
  favoriteIdsArrRef.current = favoriteIdsArr;
  const listeningStatsRef = useRef(listeningStats);
  listeningStatsRef.current = listeningStats;
  const telegramConfigRef = useRef(telegramConfig);
  telegramConfigRef.current = telegramConfig;

  const runCloudSync = useCallback(
    async (userId: string, silent = false) => {
      if (isPullingCloudRef.current) return;
      isPullingCloudRef.current = true;
      setIsCloudSyncing(true);
      setCloudSyncError(null);

      const generation = syncGenerationRef.current;
      try {
        const cloud = await fetchCloudLibrary(userId);
        if (generation !== syncGenerationRef.current) return;

        const LAST_CLOUD_UID_KEY = 'am_last_cloud_uid_v1';
        const prevUid = localStorage.getItem(LAST_CLOUD_UID_KEY);
        const isSwitchingDifferentUser = Boolean(prevUid && prevUid !== userId);
        safeSaveLocalStorage(LAST_CLOUD_UID_KEY, userId);

        // 1. Merge SHARED Tracks (union by id; prefer non-generic album/artist metadata)
        const trackMap = new Map<string, Track>();
        for (const t of cloud.tracks) {
          trackMap.set(t.id, t);
        }
        for (const localT of telegramTracksRef.current) {
          const existing = trackMap.get(localT.id);
          if (!existing) {
            trackMap.set(localT.id, localT);
          } else {
            const localBetterAlbum = isGenericAlbum(existing.album) && !isGenericAlbum(localT.album);
            const localBetterArtist = isGenericArtist(existing.artist) && !isGenericArtist(localT.artist);
            if (localBetterAlbum || localBetterArtist) {
              trackMap.set(localT.id, localT);
            }
          }
        }
        const mergedTracks = Array.from(trackMap.values()).sort(
          (a, b) => (b.addedAt || 0) - (a.addedAt || 0)
        );

        // 2. PERSONAL Playlists (never mix Account A's playlists into Account B!)
        let mergedPlaylists: Playlist[];
        if (isSwitchingDifferentUser) {
          mergedPlaylists = cloud.playlists;
        } else {
          const plMap = new Map<string, Playlist>();
          for (const p of cloud.playlists) {
            plMap.set(p.id, p);
          }
          for (const lp of playlistsRef.current) {
            const existing = plMap.get(lp.id);
            if (!existing) {
              if (lp.id === 'pl-favorites-mix' && lp.trackIds.length === 0 && cloud.playlists.length > 0) {
                continue;
              }
              plMap.set(lp.id, lp);
            } else {
              const mergedIds = Array.from(new Set([...existing.trackIds, ...lp.trackIds]));
              plMap.set(lp.id, { ...existing, trackIds: mergedIds });
            }
          }
          mergedPlaylists = Array.from(plMap.values());
        }

        // 3. PERSONAL Favorites (strictly per user account!)
        const mergedFavs = isSwitchingDifferentUser
          ? cloud.favoriteIds
          : Array.from(new Set([...cloud.favoriteIds, ...favoriteIdsArrRef.current]));

        // 4. PERSONAL Listening Stats / Replay (strictly per user account!)
        const cStats = cloud.listeningStats;
        let mergedStats: ListeningStats;
        if (isSwitchingDifferentUser) {
          mergedStats = cStats || {
            totalSeconds: 0,
            totalPlays: 0,
            trackPlays: {},
            artistPlays: {},
          };
        } else {
          const localStats = listeningStatsRef.current;
          const mergedTrackPlays: Record<string, number> = { ...(cStats?.trackPlays || {}) };
          for (const [k, v] of Object.entries(localStats.trackPlays || {})) {
            mergedTrackPlays[k] = Math.max(mergedTrackPlays[k] || 0, v);
          }
          const mergedArtistPlays: Record<string, number> = { ...(cStats?.artistPlays || {}) };
          for (const [k, v] of Object.entries(localStats.artistPlays || {})) {
            mergedArtistPlays[k] = Math.max(mergedArtistPlays[k] || 0, v);
          }
          mergedStats = {
            totalSeconds: Math.max(cStats?.totalSeconds || 0, localStats.totalSeconds || 0),
            totalPlays: Math.max(cStats?.totalPlays || 0, localStats.totalPlays || 0),
            trackPlays: mergedTrackPlays,
            artistPlays: mergedArtistPlays,
          };
        }

        // 5. SHARED Streaming Bot Config (so every account can play the shared catalog immediately)
        const localCfg: TelegramBotConfig = isSwitchingDifferentUser ? { token: '', autoEnrichArtwork: true } : telegramConfigRef.current;
        const cloudCfg = cloud.telegramConfig || {};
        const mergedCfg: TelegramBotConfig = {
          ...localCfg,
          ...cloudCfg,
          token: cloudCfg.token || localCfg.token || '',
          botUsername: cloudCfg.botUsername || localCfg.botUsername,
          botName: cloudCfg.botName || localCfg.botName,
          userChatId: cloudCfg.userChatId || localCfg.userChatId,
          userChatLabel: cloudCfg.userChatLabel || localCfg.userChatLabel,
          lastUpdateId: Math.max(localCfg.lastUpdateId || 0, cloudCfg.lastUpdateId || 0) || undefined,
          detectedChannels:
            (cloudCfg.detectedChannels?.length || 0) >= (localCfg.detectedChannels?.length || 0)
              ? cloudCfg.detectedChannels
              : localCfg.detectedChannels,
          autoEnrichArtwork: localCfg.autoEnrichArtwork ?? true,
        };

        // Track signatures already present in Supabase so we only push NEW or CHANGED tracks (fast even at 5,000+ tracks!)
        const cloudSigMap = new Map<string, string>();
        for (const ct of cloud.tracks) {
          cloudSigMap.set(ct.id, trackSyncSig(ct));
        }

        // Apply locally (IndexedDB — never hits Safari 5 MB localStorage quota!)
        saveTelegramTracks(mergedTracks);
        setTelegramTracks(mergedTracks);
        setPlaylists(mergedPlaylists);
        setFavoriteIdsArr(mergedFavs);
        setListeningStats(mergedStats);
        if (isSwitchingDifferentUser) {
          setRecentlyPlayed([]);
        }
        saveTelegramConfig(mergedCfg);
        setTelegramConfig(mergedCfg);

        const dirtyTracks = mergedTracks.filter((t) => cloudSigMap.get(t.id) !== trackSyncSig(t));

        // Push only delta tracks + personal playlists/likes/Replay up to Supabase
        await Promise.all([
          dirtyTracks.length > 0 ? pushSharedTracks(userId, dirtyTracks) : Promise.resolve(),
          pushSharedCatalogConfig(userId, mergedCfg),
          pushPersonalPlaylists(userId, mergedPlaylists),
          pushPersonalLibraryState(userId, {
            favoriteIds: mergedFavs,
            listeningStats: mergedStats,
          }),
        ]);

        // Record all merged tracks as synced
        const nextSyncedSigs = new Map<string, string>();
        for (const mt of mergedTracks) {
          nextSyncedSigs.set(mt.id, trackSyncSig(mt));
        }
        lastSyncedTrackSigRef.current = nextSyncedSigs;

        if (generation !== syncGenerationRef.current) return;
        initialCloudSyncDoneRef.current = userId;
        setLastCloudSyncAt(Date.now());
        if (!silent) {
          showToast(`Synchronisé avec le cloud (${mergedTracks.length} morceaux)`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erreur de synchronisation cloud';
        setCloudSyncError(msg);
        if (!silent) showToast(`Synchro impossible : ${msg}`);
      } finally {
        setIsCloudSyncing(false);
        window.setTimeout(() => {
          isPullingCloudRef.current = false;
        }, 600);
      }
    },
    [showToast]
  );

  // Listen to Supabase Auth session on mount & auth state changes
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const u = data.session?.user;
      if (u?.id && u.email) {
        setCloudUser({ id: u.id, email: u.email });
        runCloudSync(u.id, true);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      if (u?.id && u.email) {
        setCloudUser({ id: u.id, email: u.email });
        if (initialCloudSyncDoneRef.current !== u.id) {
          runCloudSync(u.id, false);
        }
      } else {
        setCloudUser(null);
        initialCloudSyncDoneRef.current = null;
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [runCloudSync]);

  // Debounced auto-push whenever local library, playlists, favorites, stats, or bot config change
  useEffect(() => {
    const uid = cloudUser?.id;
    if (!uid || initialCloudSyncDoneRef.current !== uid || isPullingCloudRef.current) return;

    const timer = window.setTimeout(() => {
      if (isPullingCloudRef.current || !cloudUserIdRef.current) return;
      const syncedSigs = lastSyncedTrackSigRef.current;
      const dirtyTracks = telegramTracks.filter((t) => syncedSigs.get(t.id) !== trackSyncSig(t));
      Promise.all([
        dirtyTracks.length > 0 ? pushSharedTracks(uid, dirtyTracks) : Promise.resolve(),
        pushSharedCatalogConfig(uid, telegramConfig),
        pushPersonalPlaylists(uid, playlists),
        pushPersonalLibraryState(uid, {
          favoriteIds: favoriteIdsArr,
          listeningStats,
        }),
      ])
        .then(() => {
          for (const dt of dirtyTracks) {
            syncedSigs.set(dt.id, trackSyncSig(dt));
          }
          setLastCloudSyncAt(Date.now());
          setCloudSyncError(null);
        })
        .catch(() => {
          // silent background retry on next change or foreground resume
        });
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [cloudUser?.id, telegramTracks, playlists, favoriteIdsArr, listeningStats, telegramConfig]);

  // Refresh from cloud when returning to foreground after >45s
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== 'visible') return;
      const uid = cloudUserIdRef.current;
      if (!uid) return;
      if (!lastCloudSyncAt || Date.now() - lastCloudSyncAt > 45_000) {
        runCloudSync(uid, true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [lastCloudSyncAt, runCloudSync]);

  const signInCloud = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; message: string }> => {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        return {
          ok: false,
          message:
            error.message === 'Invalid login credentials'
              ? 'E-mail ou mot de passe incorrect.'
              : error.message === 'Email not confirmed'
              ? 'Confirme d’abord ton adresse e-mail via le lien reçu dans ta boîte mail.'
              : error.message,
        };
      }
      if (data.user?.id && data.user.email) {
        setCloudUser({ id: data.user.id, email: data.user.email });
        await runCloudSync(data.user.id, false);
      }
      return { ok: true, message: 'Connecté et synchronisé !' };
    },
    [runCloudSync]
  );

  const signUpCloud = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; message: string }> => {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) {
        return { ok: false, message: error.message };
      }
      if (data.session?.user?.id && data.session.user.email) {
        setCloudUser({ id: data.session.user.id, email: data.session.user.email });
        await runCloudSync(data.session.user.id, false);
        return { ok: true, message: 'Compte créé et bibliothèque synchronisée !' };
      }
      return {
        ok: true,
        message: 'Compte créé ! Vérifie ta boîte mail pour confirmer le lien puis connecte-toi.',
      };
    },
    [runCloudSync]
  );

  const signOutCloud = useCallback(async () => {
    syncGenerationRef.current += 1;
    cloudUserIdRef.current = null;
    initialCloudSyncDoneRef.current = null;
    setPlaylists([]);
    setFavoriteIdsArr([]);
    setRecentlyPlayed([]);
    setListeningStats({ totalSeconds: 0, totalPlays: 0, trackPlays: {}, artistPlays: {} });
    setTelegramConfig({ token: '', autoEnrichArtwork: true });
    saveTelegramConfig({ token: '', autoEnrichArtwork: true });
    setCloudSyncError(null);
    await supabase.auth.signOut();
    setCloudUser(null);
    initialCloudSyncDoneRef.current = null;
    setLastCloudSyncAt(null);
    showToast('Déconnecté de la synchro cloud');
  }, [showToast]);

  const syncCloudNow = useCallback(async () => {
    if (!cloudUserIdRef.current) return;
    await runCloudSync(cloudUserIdRef.current, false);
  }, [runCloudSync]);

  // Live silent cloud refresh every 35s when 24/7 server webhook is active
  useEffect(() => {
    if (!cloudUser?.id || !telegramConfig.webhookEnabled) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && cloudUserIdRef.current) {
        runCloudSync(cloudUserIdRef.current, true);
      }
    }, 35_000);
    return () => window.clearInterval(timer);
  }, [cloudUser?.id, telegramConfig.webhookEnabled, runCloudSync]);

  const toggleTelegramWebhook = useCallback(
    async (enable: boolean): Promise<{ ok: boolean; message: string }> => {
      setIsTogglingWebhook(true);
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData.session?.access_token;
        if (!accessToken) {
          const msg = 'Connecte-toi d’abord à Synchro Cloud pour activer le mode 24h/24.';
          showToast(msg);
          return { ok: false, message: msg };
        }

        const currentCfg = telegramConfigRef.current;
        if (!currentCfg.token?.trim()) {
          const msg = 'Connecte d’abord le token de ton bot Telegram.';
          showToast(msg);
          return { ok: false, message: msg };
        }

        // Ensure latest userChatId & bot config are persisted in Supabase before enabling webhook
        if (cloudUserIdRef.current) {
          await pushSharedCatalogConfig(cloudUserIdRef.current, currentCfg);
        }

        const res = await fetch('/api/telegram/webhook-setup', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            action: enable ? 'enable' : 'disable',
            token: currentCfg.token.trim(),
          }),
        });

        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          enabled?: boolean;
          message?: string;
        } | null;

        if (!res.ok || !data?.ok) {
          const msg =
            data?.message ||
            'Webhook 24h/24 disponible uniquement sur rd-music.lovable.app (serveur HTTPS).';
          showToast(msg);
          return { ok: false, message: msg };
        }

        const nextCfg: TelegramBotConfig = {
          ...currentCfg,
          webhookEnabled: Boolean(data.enabled),
        };
        saveTelegramConfig(nextCfg);
        setTelegramConfig(nextCfg);

        const msg =
          data.message ||
          (data.enabled ? 'Synchro 24h/24 activée !' : 'Webhook 24h/24 désactivé.');
        showToast(msg);
        return { ok: true, message: msg };
      } catch {
        const msg =
          'Impossible de contacter le serveur webhook — utilise rd-music.lovable.app publié.';
        showToast(msg);
        return { ok: false, message: msg };
      } finally {
        setIsTogglingWebhook(false);
      }
    },
    [showToast]
  );

  // ========================
  // AUDIO PLAYER ENGINE (Native AVPlayer Background-Safe on iOS + Dual-Deck AutoMix DJ on Desktop/Android)
  // ========================
  const isIOS = useMemo(() => isIOSDevice(), []);
  const SILENT_WAV_URI =
    'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

  const decksRef = useRef<[HTMLAudioElement | null, HTMLAudioElement | null]>([null, null]);
  const activeDeckIdxRef = useRef<0 | 1>(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mixerRef = useRef<DualDeckAudioMixer | null>(null);
  const standbyUnlockedRef = useRef<boolean>(false);
  const preloadedTrackIdRef = useRef<string | null>(null);
  const preResolvedUrlsRef = useRef<Map<string, string>>(new Map());
  const crossfadeTriggeredRef = useRef<boolean>(false);
  const mixTimerRef = useRef<number | null>(null);
  const isMixingRef = useRef<boolean>(false);
  const audioSettingsRef = useRef<AudioSettings>(audioSettings);
  audioSettingsRef.current = audioSettings;
  const volumeRef = useRef<number>(0.85);
  const isMutedRef = useRef<boolean>(false);
  const [queue, setQueue] = useState<Track[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(-1);
  const [history, setHistory] = useState<Track[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [queueOpen, setQueueOpen] = useState(false);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);

  const currentTrack = queueIndex >= 0 && queueIndex < queue.length ? queue[queueIndex] ?? null : null;

  // Keep refs for event listeners
  const repeatRef = useRef(repeat);
  repeatRef.current = repeat;
  const shuffleRef = useRef(shuffle);
  shuffleRef.current = shuffle;
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const queueIndexRef = useRef(queueIndex);
  queueIndexRef.current = queueIndex;
  volumeRef.current = volume;
  isMutedRef.current = isMuted;
  const telegramTokenRef = useRef(telegramConfig.token);
  telegramTokenRef.current = telegramConfig.token;
  const offlineIdsRef = useRef(offlineIds);
  offlineIdsRef.current = offlineIds;

  // Resolve an audio URL synchronously (uses pre-resolved offline blob cache, Telegram stream proxy, or direct audioUrl)
  const resolveSyncAudioUrl = useCallback((track: Track): string | null => {
    const cached = preResolvedUrlsRef.current.get(track.id);
    if (cached) return cached;
    if (track.source === 'telegram' && track.telegramFileId) {
      return canStreamTelegram(telegramTokenRef.current)
        ? buildTelegramStreamUrl(telegramTokenRef.current, track.telegramFileId)
        : null;
    }
    return track.audioUrl || null;
  }, []);

  const updateMediaSessionMetadata = useCallback((track: Track) => {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album || '',
        artwork: track.artworkUrl
          ? [
              { src: track.artworkUrl, sizes: '256x256' },
              { src: track.artworkUrl, sizes: '512x512' },
            ]
          : [],
      });
    } catch {
      // ignore invalid artwork
    }
  }, []);

  const recordTrackPlayStats = useCallback((track: Track) => {
    setHistory((prev) => [track, ...prev.filter((t) => t.id !== track.id)].slice(0, 40));
    setRecentlyPlayed((prev) => [track, ...prev.filter((t) => t.id !== track.id)].slice(0, 30));
    const primaryA = stripFeaturing(track.artist) || track.artist;
    setListeningStats((prev) => ({
      ...prev,
      totalPlays: prev.totalPlays + 1,
      trackPlays: { ...prev.trackPlays, [track.id]: (prev.trackPlays[track.id] || 0) + 1 },
      artistPlays: { ...prev.artistPlays, [primaryA]: (prev.artistPlays[primaryA] || 0) + 1 },
    }));
  }, []);

  // Unlock standby deck & Web Audio mixer on Desktop/Android.
  // On iOS, NEVER touch deckB or AudioContext so iOS keeps native AVPlayer background audio alive!
  const unlockDualDecksForIOS = useCallback(() => {
    if (isIOS) return;
    const [deckA, deckB] = decksRef.current;
    if (!deckA || !deckB) return;

    const standbyIdx: 0 | 1 = activeDeckIdxRef.current === 0 ? 1 : 0;
    const standby = decksRef.current[standbyIdx];
    if (standby && !standbyUnlockedRef.current && !standby.src) {
      standbyUnlockedRef.current = true;
      standby.muted = true;
      standby.src = SILENT_WAV_URI;
      standby
        .play()
        .then(() => {
          standby.pause();
          standby.currentTime = 0;
          standby.muted = false;
          if (standby.src === SILENT_WAV_URI) standby.removeAttribute('src');
        })
        .catch(() => {
          standbyUnlockedRef.current = false;
        });
    }

    if (mixerRef.current?.isAttached()) {
      mixerRef.current.resume();
    }
  }, [isIOS]);

  // Apply Web Audio 5-Band EQ & Dual-Deck Mixer on Desktop/Android only.
  // IMPORTANT: On iOS Safari/PWA, AudioContext.createMediaElementSource() causes iOS to cut sound
  // immediately when leaving the app or locking the screen, so we keep pure native <audio> on iOS.
  useEffect(() => {
    if (isIOS) return;
    const [deckA, deckB] = decksRef.current;
    if (!deckA || !deckB) return;
    const needsMixer =
      audioSettings.eqPreset !== 'off' ||
      audioSettings.autoMix ||
      audioSettings.crossfadeSeconds > 0;

    if (needsMixer && currentTrack && currentTrack.source !== 'itunes') {
      if (!mixerRef.current) mixerRef.current = new DualDeckAudioMixer();
      const ok = mixerRef.current.attachDecks(
        deckA,
        deckB,
        audioSettings.eqBands,
        isMutedRef.current ? 0 : volumeRef.current
      );
      if (ok) {
        deckA.volume = 1;
        deckB.volume = 1;
        if (!isMixingRef.current) {
          const active = activeDeckIdxRef.current;
          mixerRef.current.setDeckGain(active, 1, 0.05);
          mixerRef.current.setDeckGain(active === 0 ? 1 : 0, 0, 0.05);
        }
      }
    } else if (mixerRef.current?.isAttached()) {
      mixerRef.current.applyBands([0, 0, 0, 0, 0]);
    }
  }, [isIOS, audioSettings.eqPreset, audioSettings.eqBands, audioSettings.autoMix, audioSettings.crossfadeSeconds, currentTrack?.id]);

  // Accumulate Replay listening seconds cleanly while playing
  useEffect(() => {
    if (!isPlaying || !currentTrack) return;
    const interval = window.setInterval(() => {
      setListeningStats((prev) => ({
        ...prev,
        totalSeconds: prev.totalSeconds + 5,
      }));
    }, 5000);
    return () => window.clearInterval(interval);
  }, [isPlaying, currentTrack?.id]);

  // Helper to resolve the upcoming track & its index
  const getUpcomingTarget = useCallback(
    (q: Track[], idx: number): { track: Track; index: number } | null => {
      if (q.length === 0 || idx < 0) return null;
      if (repeatRef.current === 'one') return q[idx] ? { track: q[idx], index: idx } : null;
      if (shuffleRef.current && q.length > 1) {
        const nextIdx = (idx + 1) % q.length;
        const track = q[nextIdx];
        return track ? { track, index: nextIdx } : null;
      }
      const following = q[idx + 1];
      if (following) return { track: following, index: idx + 1 };
      if (repeatRef.current === 'all' && q[0]) return { track: q[0], index: 0 };
      return null;
    },
    []
  );

  const cancelActiveMix = useCallback(() => {
    if (mixTimerRef.current) {
      window.clearInterval(mixTimerRef.current);
      mixTimerRef.current = null;
    }
    const activeIdx = activeDeckIdxRef.current;
    const standbyIdx: 0 | 1 = activeIdx === 0 ? 1 : 0;
    const standby = decksRef.current[standbyIdx];
    const active = decksRef.current[activeIdx];

    if (isMixingRef.current) {
      isMixingRef.current = false;
      setIsMixingNow(false);
      setMixingNextTrack(null);
      if (standby) {
        standby.pause();
        standby.muted = false;
      }
      if (mixerRef.current?.isAttached()) {
        mixerRef.current.setDeckGain(activeIdx, 1, 0.05);
        mixerRef.current.setDeckBassSweep(activeIdx, 20, 0.05);
        mixerRef.current.setDeckGain(standbyIdx, 0, 0.05);
        mixerRef.current.setDeckBassSweep(standbyIdx, 20, 0.05);
      } else if (active) {
        active.volume = isMutedRef.current ? 0 : volumeRef.current;
      }
    }
  }, []);

  // Sleep Timer countdown with smooth 10-second fade-out before pausing
  useEffect(() => {
    const restoreVolume = () => {
      const baseVol = isMutedRef.current ? 0 : volumeRef.current;
      const audio = audioRef.current;
      if (mixerRef.current?.isAttached()) {
        mixerRef.current.setMasterVolume(baseVol);
      } else if (audio) {
        audio.volume = baseVol;
      }
    };

    if (!sleepTimerEndsAt) {
      setSleepTimerRemainingSec(null);
      restoreVolume();
      return;
    }

    const tick = () => {
      const remMs = sleepTimerEndsAt - Date.now();
      const remSec = Math.max(0, Math.ceil(remMs / 1000));
      setSleepTimerRemainingSec(remSec);

      const audio = audioRef.current;
      const baseVol = isMutedRef.current ? 0 : volumeRef.current;

      if (remMs <= 10_000 && remMs > 0 && audio && !audio.paused) {
        const ratio = Math.max(0.05, remMs / 10_000);
        if (mixerRef.current?.isAttached()) {
          mixerRef.current.setMasterVolume(baseVol * ratio);
        } else {
          audio.volume = baseVol * ratio;
        }
      }

      if (remMs <= 0) {
        setSleepTimerEndsAt(null);
        setSleepTimerRemainingSec(null);
        cancelActiveMix();
        if (audio) {
          audio.pause();
        }
        restoreVolume();
        showToast('Minuteur terminé — lecture mise en pause');
      }
    };

    tick();
    const interval = window.setInterval(tick, 500);
    return () => window.clearInterval(interval);
  }, [sleepTimerEndsAt, cancelActiveMix, showToast]);

  // Synchronously switch and play a track on the active native <audio> element.
  // Crucial on iOS Safari/PWA: calling el.src = url; el.play() synchronously inside
  // `ended` / Lock Screen `nexttrack` / `previoustrack` preserves the iOS background audio session!
  const lastTrackIdRef = useRef<string | null>(null);
  const startTrackSynchronously = useCallback(
    (el: HTMLAudioElement, target: Track, nextIdx: number, seekStartSec = 0): boolean => {
      const syncUrl = resolveSyncAudioUrl(target);
      if (!syncUrl) return false;

      cancelActiveMix();
      lastTrackIdRef.current = target.id;
      preloadedTrackIdRef.current = null;
      crossfadeTriggeredRef.current = false;
      delete el.dataset['fallbackTried'];

      if (!isIOS) {
        el.crossOrigin = target.source === 'itunes' ? null : 'anonymous';
        el.volume = isMutedRef.current ? 0 : volumeRef.current;
      }

      el.src = syncUrl;
      el.load();

      if (seekStartSec > 0) {
        const applyStartSeek = () => {
          el.removeEventListener('loadedmetadata', applyStartSeek);
          try {
            if (Number.isFinite(el.duration) && el.duration > seekStartSec + 10) {
              el.currentTime = seekStartSec;
            }
          } catch {
            // ignore
          }
        };
        el.addEventListener('loadedmetadata', applyStartSeek);
      }

      el.play().catch(() => {
        setIsPlaying(false);
        setIsLoadingAudio(false);
      });

      setQueueIndex(nextIdx);
      setCurrentTime(seekStartSec);
      setDuration(target.duration || 0);
      setIsLoadingAudio(true);
      updateMediaSessionMetadata(target);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'playing';
      }
      recordTrackPlayStats(target);
      return true;
    },
    [isIOS, resolveSyncAudioUrl, cancelActiveMix, updateMediaSessionMetadata, recordTrackPlayStats]
  );

  // Initialize Symmetrical Dual Decks (DOM-mounted for rock-solid iOS background playback!)
  useEffect(() => {
    const createDeck = (initialVol: number): HTMLAudioElement => {
      const el = document.createElement('audio');
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
      el.setAttribute('x-webkit-airplay', 'allow');
      el.style.display = 'none';
      if (!isIOS) {
        el.crossOrigin = 'anonymous';
        el.volume = initialVol;
      }
      document.body.appendChild(el);
      return el;
    };

    const deckA = createDeck(volume);
    const deckB = createDeck(0);

    decksRef.current = [deckA, deckB];
    activeDeckIdxRef.current = 0;
    audioRef.current = deckA;

    const syncMediaPosition = (el: HTMLAudioElement) => {
      if ('mediaSession' in navigator && 'setPositionState' in navigator.mediaSession) {
        const dur = el.duration;
        const pos = el.currentTime;
        if (Number.isFinite(dur) && dur > 0 && Number.isFinite(pos) && pos >= 0 && pos <= dur) {
          try {
            navigator.mediaSession.setPositionState({
              duration: dur,
              playbackRate: el.playbackRate || 1,
              position: pos,
            });
          } catch {
            // ignore unsupported browsers
          }
        }
      }
    };

    const advanceToNext = (el: HTMLAudioElement, seekStartSec = 0) => {
      if (sleepEndOfTrackRef.current) {
        sleepEndOfTrackRef.current = false;
        setSleepTimerEndOfTrack(false);
        el.pause();
        setIsPlaying(false);
        showToast('Fin du morceau — lecture mise en pause');
        return;
      }
      const q = queueRef.current;
      const idx = queueIndexRef.current;
      if (repeatRef.current === 'one') {
        el.currentTime = 0;
        el.play().catch(() => {});
        return;
      }
      if (q.length === 0) return;

      let nextIdx = -1;
      if (shuffleRef.current && q.length > 1) {
        nextIdx = idx;
        while (nextIdx === idx) {
          nextIdx = Math.floor(Math.random() * q.length);
        }
      } else if (idx + 1 < q.length) {
        nextIdx = idx + 1;
      } else if (repeatRef.current === 'all') {
        nextIdx = 0;
      }

      const nextTrack = q[nextIdx];
      if (nextIdx >= 0 && nextTrack) {
        const started = startTrackSynchronously(el, nextTrack, nextIdx, seekStartSec);
        if (!started) {
          setQueueIndex(nextIdx);
        }
      } else {
        setIsPlaying(false);
      }
    };

    const preloadNextTrack = async (nextT: Track) => {
      if (preloadedTrackIdRef.current === nextT.id || isMixingRef.current) return;
      preloadedTrackIdRef.current = nextT.id;

      // Always cache offline blob URL in memory so synchronous background track-advance works on iOS too!
      if (offlineIdsRef.current.has(nextT.id)) {
        const blobUrl = await getOfflineAudioUrl(nextT.id);
        if (blobUrl) {
          preResolvedUrlsRef.current.set(nextT.id, blobUrl);
        }
      }

      // On iOS, do NOT touch deckB (keep 100% single native <audio> session for uninterrupted background audio!)
      if (isIOS) return;

      const standbyIdx: 0 | 1 = activeDeckIdxRef.current === 0 ? 1 : 0;
      const standby = decksRef.current[standbyIdx];
      if (!standby) return;

      standby.crossOrigin = nextT.source === 'itunes' ? null : 'anonymous';
      standby.muted = false;
      if (mixerRef.current?.isAttached()) {
        standby.volume = 1;
        mixerRef.current.setDeckGain(standbyIdx, 0, 0.02);
        mixerRef.current.setDeckBassSweep(standbyIdx, 20, 0.02);
      } else {
        standby.volume = 0;
      }

      const cachedOffline = preResolvedUrlsRef.current.get(nextT.id);
      if (cachedOffline && preloadedTrackIdRef.current === nextT.id) {
        standby.src = cachedOffline;
        standby.load();
      } else if (nextT.source === 'telegram' && nextT.telegramFileId && canStreamTelegram(telegramTokenRef.current)) {
        standby.src = buildTelegramStreamUrl(telegramTokenRef.current, nextT.telegramFileId);
        standby.load();
      } else if (nextT.audioUrl) {
        standby.src = nextT.audioUrl;
        standby.load();
      }
    };

    const startDualDeckAutoMix = (target: { track: Track; index: number }, mixSec: number) => {
      if (isIOS) return;
      const outgoingIdx = activeDeckIdxRef.current;
      const incomingIdx: 0 | 1 = outgoingIdx === 0 ? 1 : 0;
      const outgoing = decksRef.current[outgoingIdx];
      const incoming = decksRef.current[incomingIdx];

      if (!outgoing || !incoming || !incoming.src || isMixingRef.current) return;
      if (incoming.readyState < 2) return;

      if (target.track.source !== 'itunes') {
        if (!mixerRef.current) mixerRef.current = new DualDeckAudioMixer();
        const attached = mixerRef.current.attachDecks(
          deckA,
          deckB,
          audioSettingsRef.current.eqBands,
          isMutedRef.current ? 0 : volumeRef.current
        );
        if (attached) {
          deckA.volume = 1;
          deckB.volume = 1;
          mixerRef.current.resume();
        }
      }

      isMixingRef.current = true;
      setIsMixingNow(true);
      setMixingNextTrack(target.track);

      const skipIntro = audioSettingsRef.current.autoMixSkipIntro && target.track.duration > 45;
      try {
        if (skipIntro && incoming.duration > 30) {
          incoming.currentTime = 3.5;
        } else {
          incoming.currentTime = 0;
        }
      } catch {
        // ignore if not seekable yet
      }

      const useMixer = Boolean(mixerRef.current?.isAttached());
      incoming.muted = false;
      if (useMixer) {
        incoming.volume = 1;
        mixerRef.current!.setDeckGain(incomingIdx, 0.01, 0.02);
        mixerRef.current!.setDeckBassSweep(incomingIdx, 20, 0.02);
      } else {
        incoming.volume = 0.01;
      }

      incoming.play().catch(() => {
        cancelActiveMix();
      });

      const startedAt = performance.now();
      const remainingMs = Math.max(2000, ((outgoing.duration || 0) - (outgoing.currentTime || 0)) * 1000);
      const totalMs = Math.max(2000, Math.min(mixSec * 1000, remainingMs - 250));

      mixTimerRef.current = window.setInterval(() => {
        if (!isMixingRef.current) return;
        const elapsed = performance.now() - startedAt;
        const p = Math.min(1, elapsed / totalMs);
        const baseVol = isMutedRef.current ? 0 : volumeRef.current;

        // Equal-power DJ S-curve (cos out / sin in) + gentle outgoing bass sweep (20Hz -> 280Hz)
        const outGain = Math.cos(p * Math.PI * 0.5);
        const inGain = Math.sin(p * Math.PI * 0.5);

        if (mixerRef.current?.isAttached()) {
          mixerRef.current.setDeckGain(outgoingIdx, outGain, 0.08);
          mixerRef.current.setDeckBassSweep(outgoingIdx, 20 + p * 260, 0.12);
          mixerRef.current.setDeckGain(incomingIdx, inGain, 0.08);
        } else {
          outgoing.volume = Math.max(0, baseVol * outGain);
          incoming.volume = Math.max(0, baseVol * inGain);
        }

        if (p >= 1 || outgoing.ended) {
          if (mixTimerRef.current) {
            window.clearInterval(mixTimerRef.current);
            mixTimerRef.current = null;
          }

          // TRUE ZERO-STUTTER DECK SWAP: incoming keeps playing untouched — zero reload!
          outgoing.pause();
          outgoing.currentTime = 0;

          activeDeckIdxRef.current = incomingIdx;
          audioRef.current = incoming;

          if (mixerRef.current?.isAttached()) {
            mixerRef.current.setDeckGain(outgoingIdx, 0, 0.04);
            mixerRef.current.setDeckBassSweep(outgoingIdx, 20, 0.04);
            mixerRef.current.setDeckGain(incomingIdx, 1, 0.06);
            mixerRef.current.setDeckBassSweep(incomingIdx, 20, 0.06);
          } else {
            outgoing.volume = 0;
            incoming.volume = baseVol;
          }

          isMixingRef.current = false;
          setIsMixingNow(false);
          setMixingNextTrack(null);

          // Mark lastTrackIdRef BEFORE setQueueIndex so the useEffect does NOT restart incoming!
          lastTrackIdRef.current = target.track.id;
          preloadedTrackIdRef.current = null;
          crossfadeTriggeredRef.current = false;

          setQueueIndex(target.index);
          setCurrentTime(incoming.currentTime || 0);
          setDuration(Number.isFinite(incoming.duration) && incoming.duration > 0 ? incoming.duration : target.track.duration || 0);
          syncMediaPosition(incoming);

          setHistory((prev) => [target.track, ...prev.filter((t) => t.id !== target.track.id)].slice(0, 40));
          setRecentlyPlayed((prev) => [target.track, ...prev.filter((t) => t.id !== target.track.id)].slice(0, 30));
          const primaryA = stripFeaturing(target.track.artist) || target.track.artist;
          setListeningStats((prev) => ({
            ...prev,
            totalPlays: prev.totalPlays + 1,
            trackPlays: { ...prev.trackPlays, [target.track.id]: (prev.trackPlays[target.track.id] || 0) + 1 },
            artistPlays: { ...prev.artistPlays, [primaryA]: (prev.artistPlays[primaryA] || 0) + 1 },
          }));

          if ('mediaSession' in navigator) {
            navigator.mediaSession.metadata = new MediaMetadata({
              title: target.track.title,
              artist: target.track.artist,
              album: target.track.album,
              artwork: target.track.artworkUrl
                ? [
                    { src: target.track.artworkUrl, sizes: '256x256', type: 'image/jpeg' },
                    { src: target.track.artworkUrl, sizes: '512x512', type: 'image/jpeg' },
                  ]
                : [],
            });
          }
        }
      }, 50);
    };

    const bindDeckListeners = (el: HTMLAudioElement, deckIdx: 0 | 1) => {
      const isActive = () => activeDeckIdxRef.current === deckIdx;

      const onTimeUpdate = () => {
        if (!isActive()) return;
        const pos = el.currentTime || 0;
        const dur = el.duration || 0;
        setCurrentTime(pos);

        const settings = audioSettingsRef.current;
        const target = getUpcomingTarget(queueRef.current, queueIndexRef.current);

        // 1. Preload next track onto standby deck 20s before end
        if (dur > 18 && dur - pos <= Math.max(20, settings.autoMixSeconds + 12) && target) {
          preloadNextTrack(target.track);
        }

        // 2. Mode Mixage (AutoMix):
        // - On Desktop/Android: full Dual-Deck Web Audio DJ crossfade + bass sweep
        // - On iOS: background-safe seamless cue transition (skips dead outro/intro silence on native <audio> without AudioContext!)
        if (
          !sleepEndOfTrackRef.current &&
          settings.autoMix &&
          target &&
          target.track.id !== queueRef.current[queueIndexRef.current]?.id &&
          !isMixingRef.current
        ) {
          if (isIOS) {
            if (dur > 30 && dur - pos <= 2.2 && dur - pos > 0.2 && !crossfadeTriggeredRef.current) {
              crossfadeTriggeredRef.current = true;
              const skipSec = settings.autoMixSkipIntro && target.track.duration > 45 ? 2.5 : 0;
              advanceToNext(el, skipSec);
              return;
            }
          } else if (
            dur > settings.autoMixSeconds + 5 &&
            dur - pos <= settings.autoMixSeconds &&
            dur - pos > 1.0
          ) {
            startDualDeckAutoMix(target, settings.autoMixSeconds);
            return;
          }
        }

        // 3. Standard Crossfade ramp-out when AutoMix is off (Desktop/Android)
        const cf = settings.crossfadeSeconds;
        if (!isIOS && !settings.autoMix && cf > 0 && dur > cf + 4 && !crossfadeTriggeredRef.current) {
          const remaining = dur - pos;
          const baseVol = isMutedRef.current ? 0 : volumeRef.current;
          if (remaining <= cf && remaining > 0.35) {
            const ratio = Math.max(0.05, remaining / cf);
            if (mixerRef.current?.isAttached()) {
              mixerRef.current.setDeckGain(deckIdx, ratio, 0.12);
            } else {
              el.volume = baseVol * ratio;
            }
          } else if (remaining <= 0.35) {
            crossfadeTriggeredRef.current = true;
            if (mixerRef.current?.isAttached()) {
              mixerRef.current.setDeckGain(deckIdx, 1, 0.1);
            } else {
              el.volume = baseVol;
            }
            advanceToNext(el);
          }
        }
      };

      const onLoadedMetadata = () => {
        if (!isActive()) return;
        if (Number.isFinite(el.duration) && el.duration > 0) {
          setDuration(el.duration);
          syncMediaPosition(el);
        }
        setIsLoadingAudio(false);
      };
      const onWaiting = () => {
        if (isActive()) setIsLoadingAudio(true);
      };
      const onCanPlay = () => {
        if (isActive()) setIsLoadingAudio(false);
      };
      const onPlay = () => {
        if (!isActive()) return;
        setIsPlaying(true);
        mixerRef.current?.resume();
        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
        syncMediaPosition(el);
      };
      const onPause = () => {
        if (!isActive()) return;
        setIsPlaying(false);
        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
        syncMediaPosition(el);
      };
      const onSeeked = () => {
        if (isActive()) syncMediaPosition(el);
      };
      const onEnded = () => {
        if (!isActive() || isMixingRef.current) return;
        advanceToNext(el);
      };
      const onError = () => {
        if (!isActive()) return;
        setIsLoadingAudio(false);
        setIsPlaying(false);
        const q = queueRef.current;
        const idx = queueIndexRef.current;
        const active = idx >= 0 && idx < q.length ? q[idx] : null;
        if (
          active?.source === 'telegram' &&
          active.telegramFileId &&
          el.src.includes('/api/telegram/stream') &&
          !el.dataset['fallbackTried']
        ) {
          const savedToken = loadTelegramConfig().token;
          if (savedToken) {
            el.dataset['fallbackTried'] = '1';
            resolveTelegramDirectUrl(savedToken, active.telegramFileId)
              .then((directUrl) => {
                el.src = directUrl;
                el.play().catch(() => {});
              })
              .catch(() => {
                showToast('Impossible de lire cet audio Telegram (vérifiez votre token dans Bot Telegram).');
              });
          }
        }
      };

      el.addEventListener('timeupdate', onTimeUpdate);
      el.addEventListener('loadedmetadata', onLoadedMetadata);
      el.addEventListener('waiting', onWaiting);
      el.addEventListener('canplay', onCanPlay);
      el.addEventListener('play', onPlay);
      el.addEventListener('pause', onPause);
      el.addEventListener('seeked', onSeeked);
      el.addEventListener('ended', onEnded);
      el.addEventListener('error', onError);

      return () => {
        el.removeEventListener('timeupdate', onTimeUpdate);
        el.removeEventListener('loadedmetadata', onLoadedMetadata);
        el.removeEventListener('waiting', onWaiting);
        el.removeEventListener('canplay', onCanPlay);
        el.removeEventListener('play', onPlay);
        el.removeEventListener('pause', onPause);
        el.removeEventListener('seeked', onSeeked);
        el.removeEventListener('ended', onEnded);
        el.removeEventListener('error', onError);
      };
    };

    const unbindA = bindDeckListeners(deckA, 0);
    const unbindB = bindDeckListeners(deckB, 1);

    return () => {
      cancelActiveMix();
      deckA.pause();
      deckA.src = '';
      deckB.pause();
      deckB.src = '';
      deckA.remove();
      deckB.remove();
      mixerRef.current?.dispose();
      unbindA();
      unbindB();
    };
  }, [isIOS, getUpcomingTarget, cancelActiveMix, startTrackSynchronously, showToast]);

  // Load & auto-play when currentTrack changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (lastTrackIdRef.current === currentTrack.id && audio.src) return;

    cancelActiveMix();
    lastTrackIdRef.current = currentTrack.id;
    preloadedTrackIdRef.current = null;
    crossfadeTriggeredRef.current = false;
    setCurrentTime(0);
    setDuration(currentTrack.duration || 0);
    setIsLoadingAudio(true);

    delete audio.dataset['fallbackTried'];
    if (!isIOS) {
      audio.volume = isMutedRef.current ? 0 : volumeRef.current;
      // Only set crossOrigin="anonymous" for CORS-safe full tracks (keeps iTunes previews compatible too!)
      audio.crossOrigin = currentTrack.source === 'itunes' ? null : 'anonymous';
    }

    const playResolvedUrl = (srcUrl: string) => {
      const [deckA, deckB] = decksRef.current;
      const activeIdx = activeDeckIdxRef.current;
      const standbyIdx: 0 | 1 = activeIdx === 0 ? 1 : 0;

      audio.src = srcUrl;
      const needsMixer =
        !isIOS &&
        (audioSettingsRef.current.eqPreset !== 'off' ||
          audioSettingsRef.current.autoMix ||
          audioSettingsRef.current.crossfadeSeconds > 0) &&
        currentTrack.source !== 'itunes';

      if (needsMixer && deckA && deckB) {
        if (!mixerRef.current) mixerRef.current = new DualDeckAudioMixer();
        const attached = mixerRef.current.attachDecks(
          deckA,
          deckB,
          audioSettingsRef.current.eqBands,
          isMutedRef.current ? 0 : volumeRef.current
        );
        if (attached) {
          deckA.volume = 1;
          deckB.volume = 1;
          mixerRef.current.setDeckGain(activeIdx, 1, 0.04);
          mixerRef.current.setDeckBassSweep(activeIdx, 20, 0.04);
          mixerRef.current.setDeckGain(standbyIdx, 0, 0.04);
          mixerRef.current.resume();
        }
      }

      // Smooth Crossfade fade-in when Crossfade is enabled (Desktop/Android)
      const cf = audioSettingsRef.current.crossfadeSeconds;
      if (!isIOS && !audioSettingsRef.current.autoMix && cf > 0 && !isMutedRef.current) {
        const targetVol = volumeRef.current;
        if (mixerRef.current?.isAttached()) {
          mixerRef.current.setDeckGain(activeIdx, 0.15, 0.03);
          window.setTimeout(() => {
            mixerRef.current?.setDeckGain(activeIdx, 1, Math.min(1.4, cf * 0.4));
          }, 100);
        } else {
          audio.volume = Math.max(0.05, targetVol * 0.2);
          window.setTimeout(() => {
            audio.volume = isMutedRef.current ? 0 : volumeRef.current;
          }, 120);
        }
      }

      audio.play().catch((err) => {
        setIsPlaying(false);
        setIsLoadingAudio(false);
        if (err && err.name !== 'AbortError') {
          showToast('Cliquez sur Lecture pour démarrer le son.');
        }
      });
    };

    // Priority 1: Offline cached audio (0ms instant start, works in Airplane mode!)
    if (offlineIdsRef.current.has(currentTrack.id)) {
      const cached = preResolvedUrlsRef.current.get(currentTrack.id);
      if (cached) {
        playResolvedUrl(cached);
      } else {
        getOfflineAudioUrl(currentTrack.id).then((offlineUrl) => {
          if (offlineUrl) preResolvedUrlsRef.current.set(currentTrack.id, offlineUrl);
          if (lastTrackIdRef.current !== currentTrack.id) return;
          if (offlineUrl) {
            playResolvedUrl(offlineUrl);
          } else if (currentTrack.source === 'telegram' && currentTrack.telegramFileId && canStreamTelegram(telegramConfig.token)) {
            playResolvedUrl(buildTelegramStreamUrl(telegramConfig.token, currentTrack.telegramFileId));
          } else if (currentTrack.audioUrl) {
            playResolvedUrl(currentTrack.audioUrl);
          }
        });
      }
    } else if (currentTrack.source === 'telegram' && currentTrack.telegramFileId) {
      if (!canStreamTelegram(telegramConfig.token)) {
        setIsLoadingAudio(false);
        setIsPlaying(false);
        showToast('Connectez-vous à Synchro Cloud pour écouter ce morceau.');
        return;
      }
      // Synchronous streaming URL preserves Safari/iOS click gesture & returns proper audio/mpeg MIME type
      playResolvedUrl(buildTelegramStreamUrl(telegramConfig.token, currentTrack.telegramFileId));
    } else {
      playResolvedUrl(currentTrack.audioUrl);
    }

    // Record in history, recently played & Replay listening stats
    recordTrackPlayStats(currentTrack);

    // Update browser/iOS Lock Screen Media Session
    updateMediaSessionMetadata(currentTrack);
  }, [isIOS, currentTrack, telegramConfig.token, showToast, recordTrackPlayStats, updateMediaSessionMetadata]);

  // Proactively pre-resolve upcoming offline track URL into RAM so iOS background `ended` advances synchronously
  useEffect(() => {
    const upcoming = getUpcomingTarget(queue, queueIndex);
    if (!upcoming) return;
    if (offlineIds.has(upcoming.track.id) && !preResolvedUrlsRef.current.has(upcoming.track.id)) {
      getOfflineAudioUrl(upcoming.track.id).then((url) => {
        if (url) preResolvedUrlsRef.current.set(upcoming.track.id, url);
      });
    }
  }, [queue, queueIndex, offlineIds, getUpcomingTarget]);

  // Sync volume (controls Web Audio masterGain when attached, or HTMLAudioElement volume on Desktop/Android)
  useEffect(() => {
    if (isIOS) return; // On iOS, hardware volume buttons control system volume directly
    const eff = isMuted ? 0 : volume;
    if (mixerRef.current?.isAttached()) {
      mixerRef.current.setMasterVolume(eff);
    } else if (audioRef.current) {
      audioRef.current.volume = eff;
    }
  }, [isIOS, volume, isMuted]);

  const triggerAirPlay = useCallback(() => {
    const audio = audioRef.current as
      | (HTMLAudioElement & { webkitShowPlaybackTargetPicker?: (() => void) | undefined })
      | null;
    if (audio && typeof audio.webkitShowPlaybackTargetPicker === 'function') {
      try {
        audio.webkitShowPlaybackTargetPicker();
        return;
      } catch {
        // fallback toast
      }
    }
    showToast('Utilisez le Centre de contrôle iOS pour choisir la sortie audio / AirPlay.');
  }, [showToast]);

  const playTrack = useCallback((track: Track, contextQueue?: (Track[]) | undefined) => {
    unlockDualDecksForIOS();
    if (currentTrack?.id === track.id && audioRef.current) {
      if (audioRef.current.paused) {
        audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.pause();
      }
      return;
    }

    if (contextQueue && contextQueue.length > 0) {
      const idx = contextQueue.findIndex((t) => t.id === track.id);
      if (idx >= 0) {
        setQueue(contextQueue);
        setQueueIndex(idx);
      } else {
        setQueue([track, ...contextQueue]);
        setQueueIndex(0);
      }
    } else {
      setQueue([track]);
      setQueueIndex(0);
    }
  }, [currentTrack, unlockDualDecksForIOS]);

  const playQueue = useCallback((tracks: Track[], startIndex = 0, startShuffled = false) => {
    if (tracks.length === 0) return;
    unlockDualDecksForIOS();
    let nextQ = [...tracks];
    let idx = Math.max(0, Math.min(startIndex, tracks.length - 1));
    if (startShuffled) {
      setShuffle(true);
      for (let i = nextQ.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const a = nextQ[i];
        const b = nextQ[j];
        if (a && b) { nextQ[i] = b; nextQ[j] = a; }
      }
      idx = 0;
    }
    lastTrackIdRef.current = null;
    setQueue(nextQ);
    setQueueIndex(idx);
  }, [unlockDualDecksForIOS]);

  const togglePlay = useCallback(() => {
    unlockDualDecksForIOS();
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (audio.paused) {
      // Ensure src is populated (e.g. if token was entered after selecting track)
      if (!audio.src || audio.src === window.location.href) {
        if (currentTrack.source === 'telegram' && currentTrack.telegramFileId) {
          if (!canStreamTelegram(telegramConfig.token)) {
            showToast('Connectez-vous à Synchro Cloud pour écouter ce morceau.');
            return;
          }
          audio.src = buildTelegramStreamUrl(telegramConfig.token, currentTrack.telegramFileId);
        } else if (currentTrack.audioUrl) {
          audio.src = currentTrack.audioUrl;
        }
      }
      audio.play().catch(() => {
        showToast('Impossible de lancer la lecture sur ce navigateur.');
      });
    } else {
      audio.pause();
    }
  }, [currentTrack, telegramConfig.token, showToast, unlockDualDecksForIOS]);

  const nextTrack = useCallback(() => {
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    if (q.length === 0) return;

    let nextIdx = -1;
    if (shuffleRef.current && q.length > 1) {
      nextIdx = idx;
      while (nextIdx === idx) {
        nextIdx = Math.floor(Math.random() * q.length);
      }
    } else if (idx + 1 < q.length) {
      nextIdx = idx + 1;
    } else if (repeatRef.current === 'all') {
      nextIdx = 0;
    }

    const nextTrack = q[nextIdx];
      if (nextIdx >= 0 && nextTrack) {
      const el = audioRef.current;
      if (el && startTrackSynchronously(el, nextTrack, nextIdx)) {
        return;
      }
      setQueueIndex(nextIdx);
    } else if (audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.pause();
    }
  }, [startTrackSynchronously]);

  const prevTrack = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    // Apple Music behavior: if >3s in, restart current song
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const q = queueRef.current;
    const idx = queueIndexRef.current;
    let prevIdx = -1;
    if (idx > 0) {
      prevIdx = idx - 1;
    } else if (repeatRef.current === 'all' && q.length > 0) {
      prevIdx = q.length - 1;
    }

    const previousTrack = q[prevIdx];
    if (prevIdx >= 0 && previousTrack) {
      if (startTrackSynchronously(audio, previousTrack, prevIdx)) {
        return;
      }
      setQueueIndex(prevIdx);
    } else {
      audio.currentTime = 0;
    }
  }, [startTrackSynchronously]);

  const seekTo = useCallback(
    (time: number) => {
      const audio = audioRef.current;
      if (audio && Number.isFinite(time)) {
        cancelActiveMix();
        crossfadeTriggeredRef.current = false;
        const maxDur =
          Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration || 0;
        const clamped = Math.max(0, Math.min(time, maxDur));
        try {
          audio.currentTime = clamped;
        } catch {
          // ignore if media not yet seekable
        }
        setCurrentTime(clamped);
      }
    },
    [duration, cancelActiveMix]
  );

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    if (clamped > 0) setIsMuted(false);
  }, []);

  const toggleMute = useCallback(() => setIsMuted((m) => !m), []);
  const toggleShuffle = useCallback(() => setShuffle((s) => !s), []);
  const cycleRepeat = useCallback(
    () => setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off')),
    []
  );

  const addToQueueNext = useCallback(
    (track: Track) => {
      setQueue((prev) => {
        if (prev.length === 0) {
          setQueueIndex(0);
          return [track];
        }
        const copy = [...prev];
        copy.splice(queueIndex + 1, 0, track);
        return copy;
      });
      showToast(`« ${track.title} » sera lu ensuite`);
    },
    [queueIndex, showToast]
  );

  const addToQueueEnd = useCallback(
    (track: Track) => {
      setQueue((prev) => {
        if (prev.length === 0) {
          setQueueIndex(0);
          return [track];
        }
        return [...prev, track];
      });
      showToast(`« ${track.title} » ajouté à la fin de la file`);
    },
    [showToast]
  );

  const removeFromQueue = useCallback((index: number) => {
    setQueue((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (index < queueIndexRef.current) {
        setQueueIndex((cur) => Math.max(0, cur - 1));
      } else if (index === queueIndexRef.current && next.length === 0) {
        setQueueIndex(-1);
      }
      return next;
    });
  }, []);

  const reorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    setQueue((prev) => {
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= prev.length || toIndex >= prev.length) {
        return prev;
      }
      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);
      if (moved) copy.splice(toIndex, 0, moved);
      return copy;
    });
  }, []);

  const clearUpcomingQueue = useCallback(() => {
    setQueue((prev) => (queueIndex >= 0 ? prev.slice(0, queueIndex + 1) : []));
    showToast("File d'attente effacée");
  }, [queueIndex, showToast]);

  // Wire up full iOS Lock Screen & AirPods MediaSession handlers (explicit play/pause + sync next/prev)
  useEffect(() => {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.setActionHandler('play', () => {
        const audio = audioRef.current;
        if (audio) {
          audio.play().catch(() => {});
        }
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        const audio = audioRef.current;
        if (audio) {
          audio.pause();
        }
      });
      navigator.mediaSession.setActionHandler('previoustrack', prevTrack);
      navigator.mediaSession.setActionHandler('nexttrack', nextTrack);
      try {
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (typeof details.seekTime === 'number') seekTo(details.seekTime);
        });
        navigator.mediaSession.setActionHandler('seekbackward', (details) => {
          const cur = audioRef.current?.currentTime || 0;
          seekTo(Math.max(0, cur - (details.seekOffset || 15)));
        });
        navigator.mediaSession.setActionHandler('seekforward', (details) => {
          const cur = audioRef.current?.currentTime || 0;
          seekTo(cur + (details.seekOffset || 15));
        });
      } catch {
        // ignore unsupported seek handlers
      }
    }
  }, [prevTrack, nextTrack, seekTo]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        navigate({ section: 'search' });
        setTimeout(() => {
          const el =
            document.getElementById('am-search-view-input') ||
            document.getElementById('am-sidebar-search-input');
          el?.focus();
        }, 40);
        return;
      }

      if (e.key === 'Escape' && nowPlayingOpen) {
        setNowPlayingOpen(false);
        return;
      }

      if (isInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight' && e.metaKey) {
        e.preventDefault();
        nextTrack();
      } else if (e.key === 'ArrowLeft' && e.metaKey) {
        e.preventDefault();
        prevTrack();
      } else if (e.key === 'ArrowRight' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        seekTo(currentTime + 10);
      } else if (e.key === 'ArrowLeft' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        seekTo(Math.max(0, currentTime - 10));
      } else if (e.key.toLowerCase() === 'm' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        toggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate, nowPlayingOpen, togglePlay, nextTrack, prevTrack, seekTo, currentTime, toggleMute]);

  const value: MusicContextValue = {
    theme,
    toggleTheme,
    nav,
    navigate,
    goBack,
    canGoBack: navStack.length > 1,
    searchQuery,
    setSearchQuery,
    mobileMenuOpen,
    setMobileMenuOpen,
    mobileDockCollapsed,
    setMobileDockCollapsed,
    mobileScrollPastHeader,
    setMobileScrollPastHeader,
    scrollTopSeq,
    triggerScrollTop,
    isIOS,
    triggerAirPlay,
    currentTrack,
    isPlaying,
    isLoadingAudio,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffle,
    repeat,
    queue,
    queueIndex,
    history,
    queueOpen,
    setQueueOpen,
    nowPlayingOpen,
    setNowPlayingOpen,
    lyricsOpen,
    setLyricsOpen,
    playTrack,
    playQueue,
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    addToQueueNext,
    addToQueueEnd,
    removeFromQueue,
    reorderQueue,
    clearUpcomingQueue,
    audioSettings,
    updateAudioSettings,
    toggleAutoMix,
    isMixingNow,
    mixingNextTrack,
    audioSettingsOpen,
    setAudioSettingsOpen,
    offlineIds,
    downloadingIds,
    downloadTrackOffline,
    downloadTracksOffline,
    deleteOfflineTrack,
    clearOfflineCache,
    editingTrack,
    setEditingTrack,
    updateTrackMetadata,
    sleepTimerEndsAt,
    sleepTimerEndOfTrack,
    sleepTimerRemainingSec,
    sleepTimerOpen,
    setSleepTimerOpen,
    setSleepTimerMinutes,
    setSleepTimerAtEndOfTrack,
    cloudUser,
    cloudSyncOpen,
    setCloudSyncOpen,
    isCloudSyncing,
    lastCloudSyncAt,
    cloudSyncError,
    signInCloud,
    signUpCloud,
    signOutCloud,
    syncCloudNow,
    listeningStats,
    localTracks,
    telegramTracks,
    savedTracks,
    allLibraryTracks,
    recentlyPlayed,
    favoriteIds,
    playlists,
    isImportingLocal,
    isEnrichingMetadata,
    enrichProgress,
    toastMessage,
    showToast,
    toggleFavorite,
    saveTrackToLibrary,
    isTrackInLibrary,
    handleImportFiles,
    removeLocalTrack,
    removeTelegramTrack,
    enrichLibraryMetadata,
    exportLibraryBackup,
    importLibraryBackup,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    getTrackById,
    telegramConfig,
    updateTelegramConfig,
    connectAndSyncTelegram,
    scanBotMissingTracks,
    cancelBotScan,
    isScanningBot,
    botScanProgress,
    scanTelegramChannel,
    toggleTelegramWebhook,
    isTogglingWebhook,
    isSyncingTelegram,
    isScanningChannel,
    mediaServerConfig,
    serverAlbums,
    serverSongs,
    serverArtists,
    serverPlaylists,
    isConnectingServer,
    isLoadingServer,
    connectMediaServer,
    disconnectMediaServer,
    refreshMediaServer,
  };

  return <MusicContext.Provider value={value}>{children}</MusicContext.Provider>;
}

export function useMusic(): MusicContextValue {
  const ctx = useContext(MusicContext);
  if (!ctx) throw new Error('useMusic must be used inside MusicProvider');
  return ctx;
}
