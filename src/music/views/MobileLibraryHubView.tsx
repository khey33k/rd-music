import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownCircle,
  ChevronRight,
  Cloud,
  Disc3,
  HardDrive,
  Heart,
  ListMusic,
  Mic2,
  Moon,
  Music2,
  Plus,
  RefreshCw,
  Server,
  Settings,
  SlidersHorizontal,
  Sun,
  Trophy,
  X,
} from 'lucide-react';
import type { NavSection } from '../types/music';
import { useMusic } from '../context/MusicContext';
import { AlbumCard } from '../components/AlbumCard';
import { groupTracksIntoAlbums, groupTracksIntoArtists } from './LibraryViews';

export function MobileLibraryHubView() {
  const {
    navigate,
    allLibraryTracks,
    favoriteIds,
    offlineIds,
    playlists,
    createPlaylist,
    playQueue,
    setAudioSettingsOpen,
    cloudUser,
    setCloudSyncOpen,
    theme,
    toggleTheme,
  } = useMusic();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newPlaylistModalOpen, setNewPlaylistModalOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  const allAlbums = useMemo(
    () => groupTracksIntoAlbums(allLibraryTracks),
    [allLibraryTracks]
  );

  const allArtists = useMemo(
    () => groupTracksIntoArtists(allLibraryTracks),
    [allLibraryTracks]
  );

  // True newest added albums sorted by latestAddedAt!
  const recentAlbums = useMemo(
    () =>
      [...allAlbums]
        .sort((a, b) => (b.latestAddedAt || 0) - (a.latestAddedAt || 0))
        .slice(0, 12),
    [allAlbums]
  );

  const offlineCount = useMemo(
    () => allLibraryTracks.filter((t) => offlineIds.has(t.id) || t.source === 'local').length,
    [allLibraryTracks, offlineIds]
  );

  const mainRows: {
    id: NavSection;
    label: string;
    icon: React.ReactNode;
    count?: (number | string) | undefined;
  }[] = [
    {
      id: 'playlists',
      label: 'Playlists',
      icon: <ListMusic className="w-[22px] h-[22px]" strokeWidth={1.85} />,
      count: playlists.length > 0 ? playlists.length : undefined,
    },
    {
      id: 'artists',
      label: 'Artistes',
      icon: <Mic2 className="w-[22px] h-[22px]" strokeWidth={1.85} />,
      count: allArtists.length > 0 ? allArtists.length : undefined,
    },
    {
      id: 'albums',
      label: 'Albums',
      icon: <Disc3 className="w-[22px] h-[22px]" strokeWidth={1.85} />,
      count: allAlbums.length > 0 ? allAlbums.length : undefined,
    },
    {
      id: 'songs',
      label: 'Morceaux',
      icon: <Music2 className="w-[22px] h-[22px]" strokeWidth={1.85} />,
      count: allLibraryTracks.length > 0 ? allLibraryTracks.length : undefined,
    },
    {
      id: 'favorites',
      label: 'Favoris',
      icon: <Heart className="w-[22px] h-[22px]" strokeWidth={1.85} />,
      count: favoriteIds.size > 0 ? favoriteIds.size : undefined,
    },
    ...(offlineCount > 0
      ? [
          {
            id: 'offline' as NavSection,
            label: 'Téléchargés',
            icon: <ArrowDownCircle className="w-[22px] h-[22px]" strokeWidth={1.85} />,
            count: offlineCount,
          },
        ]
      : []),
    {
      id: 'replay',
      label: 'Replay',
      icon: <Trophy className="w-[22px] h-[22px]" strokeWidth={1.85} />,
    },
  ];

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    const pl = createPlaylist(newPlaylistName.trim());
    setNewPlaylistName('');
    setNewPlaylistModalOpen(false);
    navigate({ section: 'playlist', playlistId: pl.id });
  };

  return (
    <div className="px-5 pb-40 pt-3 max-w-[900px] mx-auto space-y-7">
      {/* Native iOS Bibliothèque Header */}
      <header className="flex items-center justify-between pt-1">
        <h1 className="text-[34px] font-bold tracking-[-0.03em] leading-none text-[var(--am-text)]">
          Bibliothèque
        </h1>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setNewPlaylistName('');
              setNewPlaylistModalOpen(true);
            }}
            aria-label="Nouvelle playlist"
            className="w-9 h-9 rounded-full bg-[var(--am-bg-subtle)] border border-[var(--am-border)] flex items-center justify-center text-[var(--am-accent)] active:scale-90 transition-transform cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Réglages"
            className="w-9 h-9 rounded-full bg-[var(--am-bg-subtle)] border border-[var(--am-border)] flex items-center justify-center text-[var(--am-text-secondary)] active:scale-90 transition-transform cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Authentic iOS Apple Music List Rows */}
      <section className="divide-y divide-[var(--am-border)] border-b border-[var(--am-border)]">
        {mainRows.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => navigate({ section: row.id })}
            className="w-full py-3.5 flex items-center gap-3.5 text-left active:opacity-65 transition-opacity cursor-pointer"
          >
            <span className="text-[var(--am-accent)] shrink-0">{row.icon}</span>
            <span className="flex-1 text-[19px] font-normal tracking-[-0.01em] text-[var(--am-text)]">
              {row.label}
            </span>
            {row.count !== undefined && (
              <span className="text-[14px] tabular-nums text-[var(--am-text-tertiary)]">
                {row.count}
              </span>
            )}
            <ChevronRight className="w-4 h-4 text-[var(--am-text-tertiary)] shrink-0" />
          </button>
        ))}
      </section>

      {/* Ajouts récents 2-column grid (classic iPhone Apple Music Library) */}
      {recentAlbums.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[21px] font-bold tracking-[-0.02em]">Ajouts récents</h2>
            <button
              type="button"
              onClick={() => navigate({ section: 'albums' })}
              className="text-[14px] font-medium text-[var(--am-accent)] cursor-pointer"
            >
              Tout voir
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {recentAlbums.map((album) => (
              <AlbumCard
                key={album.id}
                album={album}
                onPlayAlbum={(a) => a.tracks && playQueue(a.tracks, 0)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Create Playlist iOS Sheet */}
      {newPlaylistModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] bg-black/55 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setNewPlaylistModalOpen(false)}
          >
            <form
              onSubmit={handleCreatePlaylist}
              onClick={(e) => e.stopPropagation()}
              className="am-fade-scale w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[var(--am-bg-elevated)] border-t sm:border border-[var(--am-border-strong)] p-5 space-y-4 shadow-2xl"
              style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-bold">Nouvelle playlist</h2>
                <button
                  type="button"
                  onClick={() => setNewPlaylistModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-[var(--am-bg-subtle)] flex items-center justify-center text-[var(--am-text-secondary)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                type="text"
                autoFocus
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="Nom de la playlist (ex. Nuit, Sport…)"
                className="w-full px-4 py-3 rounded-xl bg-[var(--am-bg-subtle)] border border-[var(--am-border-strong)] text-[15px] text-[var(--am-text)] focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40"
              />
              <button
                type="submit"
                disabled={!newPlaylistName.trim()}
                className="w-full py-3 rounded-xl bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] disabled:opacity-45 text-white text-[15px] font-semibold cursor-pointer active:scale-[0.98] transition-transform"
              >
                Créer la playlist
              </button>
            </form>
          </div>,
          document.body
        )}

      {/* Discreet iOS Settings Sheet rendered in document.body Portal so it sits cleanly ABOVE the bottom tab bar */}
      {settingsOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] bg-black/55 backdrop-blur-md flex items-end justify-center"
            onClick={() => setSettingsOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="am-fade-scale w-full max-w-md rounded-t-3xl bg-[var(--am-bg-elevated)] border-t border-[var(--am-border-strong)] p-5 space-y-4 shadow-2xl"
              style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-bold">Réglages</h2>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="w-8 h-8 rounded-full bg-[var(--am-bg-subtle)] flex items-center justify-center text-[var(--am-text-secondary)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-2xl bg-[var(--am-bg-subtle)] border border-[var(--am-border)] divide-y divide-[var(--am-border)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    setCloudSyncOpen(true);
                  }}
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-left active:bg-[var(--am-bg-hover)] cursor-pointer"
                >
                  <Cloud className="w-4 h-4 text-[var(--am-accent)] shrink-0" />
                  <span className="flex-1 text-[15px] font-medium">
                    {cloudUser ? 'Synchro Cloud (Connecté)' : 'Synchro Cloud (Compte)'}
                  </span>
                  {cloudUser && <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />}
                  <ChevronRight className="w-4 h-4 text-[var(--am-text-tertiary)]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    setAudioSettingsOpen(true);
                  }}
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-left active:bg-[var(--am-bg-hover)] cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4 text-[var(--am-accent)] shrink-0" />
                  <span className="flex-1 text-[15px] font-medium">Audio &amp; Mixage</span>
                  <ChevronRight className="w-4 h-4 text-[var(--am-text-tertiary)]" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    toggleTheme();
                    setSettingsOpen(false);
                  }}
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-left active:bg-[var(--am-bg-hover)] cursor-pointer"
                >
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : (
                    <Moon className="w-4 h-4 text-[var(--am-accent)] shrink-0" />
                  )}
                  <span className="flex-1 text-[15px] font-medium">
                    {theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    navigate({ section: 'telegram' });
                  }}
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-left active:bg-[var(--am-bg-hover)] cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 text-[var(--am-text-secondary)] shrink-0" />
                  <span className="flex-1 text-[15px] font-medium">
                    Synchronisation bibliothèque
                  </span>
                  <ChevronRight className="w-4 h-4 text-[var(--am-text-tertiary)]" />
                </button>
              </div>

              {/* Subtle Secondary Options */}
              <div className="flex items-center justify-center gap-4 pt-1 text-[12px] text-[var(--am-text-tertiary)]">
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    navigate({ section: 'local' });
                  }}
                  className="inline-flex items-center gap-1.5 hover:text-[var(--am-text)] cursor-pointer"
                >
                  <HardDrive className="w-3.5 h-3.5" />
                  Fichiers locaux
                </button>
                <span>•</span>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    navigate({ section: 'server' });
                  }}
                  className="inline-flex items-center gap-1.5 hover:text-[var(--am-text)] cursor-pointer"
                >
                  <Server className="w-3.5 h-3.5" />
                  Serveur
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
