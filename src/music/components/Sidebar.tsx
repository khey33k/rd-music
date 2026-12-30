import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownCircle,
  Clock,
  Cloud,
  Compass,
  Disc3,
  FolderPlus,
  HardDrive,
  Heart,
  Home,
  ListMusic,
  Moon,
  Music2,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Server,
  Settings,
  SlidersHorizontal,
  Sun,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { NavSection } from '../types/music';
import { useMusic } from '../context/MusicContext';
import { PlaylistArtwork } from './PlaylistArtwork';

export function Sidebar() {
  const {
    nav,
    navigate,
    searchQuery,
    setSearchQuery,
    theme,
    toggleTheme,
    playlists,
    createPlaylist,
    getTrackById,
    localTracks,
    telegramTracks,
    telegramConfig,
    mediaServerConfig,
    serverAlbums,
    favoriteIds,
    offlineIds,
    audioSettings,
    setAudioSettingsOpen,
    cloudUser,
    setCloudSyncOpen,
    mobileMenuOpen,
    setMobileMenuOpen,
  } = useMusic();

  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!settingsMenuOpen) return;
    const onOutside = (e: Event) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsMenuOpen(false);
    };
    document.addEventListener('pointerdown', onOutside, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onOutside, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [settingsMenuOpen]);

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    const pl = createPlaylist(newPlaylistName.trim());
    setNewPlaylistName('');
    setCreatingPlaylist(false);
    navigate({ section: 'playlist', playlistId: pl.id });
  };

  const navItemClass = (active: boolean) =>
    `w-full flex items-center gap-2.5 px-2.5 py-[7px] rounded-[7px] text-[13.5px] font-medium transition-colors select-none cursor-pointer ${
      active
        ? 'bg-[var(--am-bg-active)] text-[var(--am-text)]'
        : 'text-[var(--am-text)]/85 hover:bg-[var(--am-bg-hover)]'
    }`;

  const primaryItems: { id: NavSection; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Accueil', icon: <Home className="w-[17px] h-[17px]" /> },
    { id: 'browse', label: 'Nouveau', icon: <Compass className="w-[17px] h-[17px]" /> },
    { id: 'radio', label: 'Radio', icon: <Radio className="w-[17px] h-[17px]" /> },
    { id: 'replay', label: 'Replay', icon: <Trophy className="w-[17px] h-[17px]" /> },
  ];

  const libraryItems: { id: NavSection; label: string; icon: React.ReactNode; badge?: (number) | undefined }[] = [
    { id: 'recent', label: 'Ajouts récents', icon: <Clock className="w-[17px] h-[17px]" /> },
    { id: 'artists', label: 'Artistes', icon: <Users className="w-[17px] h-[17px]" /> },
    { id: 'albums', label: 'Albums', icon: <Disc3 className="w-[17px] h-[17px]" /> },
    { id: 'songs', label: 'Morceaux', icon: <Music2 className="w-[17px] h-[17px]" /> },
    {
      id: 'favorites',
      label: 'Favoris',
      icon: <Heart className="w-[17px] h-[17px]" />,
      badge: favoriteIds.size > 0 ? favoriteIds.size : undefined,
    },
    ...(offlineIds.size > 0
      ? [
          {
            id: 'offline' as NavSection,
            label: 'Téléchargés',
            icon: <ArrowDownCircle className="w-[17px] h-[17px]" />,
            badge: offlineIds.size,
          },
        ]
      : []),
  ];

  const sidebarContent = (
    <aside className="am-glass-sidebar w-[252px] h-full flex flex-col border-r border-[var(--am-border)] shrink-0">
      {/* Brand header */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate({ section: 'home' })}
          className="flex items-center gap-2 group cursor-pointer"
        >
          <span
            className="w-7 h-7 rounded-[7px] flex items-center justify-center shadow-xs"
            style={{ background: 'linear-gradient(180deg, #FA586A 0%, #FA233B 100%)' }}
          >
            <Music2 className="w-4 h-4 text-white" strokeWidth={2.4} />
          </span>
          <span className="text-[18px] font-semibold tracking-[-0.025em] text-[var(--am-text)]">
            Musique
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg hover:bg-[var(--am-bg-hover)] text-[var(--am-text-secondary)]"
          aria-label="Fermer le menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* macOS Music-style Search Input */}
      <div className="px-3 pb-3">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-[var(--am-text-tertiary)] absolute left-2.5 pointer-events-none" />
          <input
            id="am-sidebar-search-input"
            type="text"
            value={searchQuery}
            onFocus={() => {
              if (nav.section !== 'search') navigate({ section: 'search' });
            }}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (nav.section !== 'search') navigate({ section: 'search' });
            }}
            placeholder="Rechercher"
            className="w-full pl-8 pr-7 py-[6px] text-[13px] rounded-[8px] bg-[var(--am-lcd-bg)] border border-[var(--am-lcd-border)] text-[var(--am-text)] placeholder:text-[var(--am-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40 transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 text-[var(--am-text-tertiary)] hover:text-[var(--am-text)]"
              aria-label="Effacer la recherche"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Navigation Sections */}
      <nav className="flex-1 overflow-y-auto am-scroll px-2.5 pb-4 space-y-5">
        {/* Primary */}
        <div className="space-y-0.5">
          {primaryItems.map((item) => {
            const active = nav.section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate({ section: item.id })}
                className={navItemClass(active)}
              >
                <span className="text-[var(--am-accent)]">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Library */}
        <div>
          <p className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--am-text-tertiary)]">
            Bibliothèque
          </p>
          <div className="space-y-0.5">
            {libraryItems.map((item) => {
              const active = nav.section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate({ section: item.id })}
                  className={navItemClass(active)}
                >
                  <span className="text-[var(--am-accent)]">{item.icon}</span>
                  <span className="flex-1 text-left truncate">{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="text-[11px] text-[var(--am-text-tertiary)] tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Playlists */}
        <div>
          <div className="px-2.5 mb-1.5 flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--am-text-tertiary)]">
              Playlists
            </p>
            <button
              type="button"
              onClick={() => setCreatingPlaylist((v) => !v)}
              title="Créer une playlist"
              className="p-0.5 rounded hover:bg-[var(--am-bg-hover)] text-[var(--am-text-tertiary)] hover:text-[var(--am-accent)] transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {creatingPlaylist && (
            <form onSubmit={handleCreatePlaylist} className="px-2 mb-2">
              <input
                type="text"
                autoFocus
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                onBlur={() => {
                  if (!newPlaylistName.trim()) setCreatingPlaylist(false);
                }}
                placeholder="Nom de la playlist…"
                className="w-full px-2.5 py-1.5 text-[12.5px] rounded-md bg-[var(--am-bg)] border border-[var(--am-accent)]/60 text-[var(--am-text)] focus:outline-none"
              />
            </form>
          )}

          <div className="space-y-0.5">
            {playlists.map((pl) => {
              const active = nav.section === 'playlist' && nav.playlistId === pl.id;
              const plTracks = pl.trackIds
                .map((id) => getTrackById(id))
                .filter((t): t is NonNullable<typeof t> => Boolean(t));
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => navigate({ section: 'playlist', playlistId: pl.id })}
                  className={navItemClass(active)}
                >
                  <span className="w-[18px] h-[18px] rounded-[4px] overflow-hidden shrink-0">
                    <PlaylistArtwork
                      tracks={plTracks}
                      gradient={pl.gradient}
                      coverUrl={pl.coverUrl}
                      size="xs"
                    />
                  </span>
                  <span className="flex-1 text-left truncate">{pl.name}</span>
                  {pl.trackIds.length > 0 && (
                    <span className="text-[11px] text-[var(--am-text-tertiary)] tabular-nums">
                      {pl.trackIds.length}
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setCreatingPlaylist(true)}
              className="w-full flex items-center gap-2.5 px-2.5 py-[7px] rounded-[7px] text-[13px] text-[var(--am-text-secondary)] hover:bg-[var(--am-bg-hover)] hover:text-[var(--am-text)] transition-colors cursor-pointer"
            >
              <FolderPlus className="w-[16px] h-[16px] text-[var(--am-text-tertiary)]" />
              <span>Nouvelle playlist…</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Bottom Audio Settings & Theme Toggle */}
      <div className="p-2.5 border-t border-[var(--am-border)] space-y-1">
        <button
          type="button"
          onClick={() => setAudioSettingsOpen(true)}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-[var(--am-text-secondary)] hover:text-[var(--am-text)] hover:bg-[var(--am-bg-hover)] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[var(--am-accent)]" />
            <span>Égaliseur &amp; Audio</span>
          </span>
          {(audioSettings.eqPreset !== 'off' || audioSettings.crossfadeSeconds > 0) && (
            <span className="w-2 h-2 rounded-full bg-[var(--am-accent)]" />
          )}
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-[var(--am-text-secondary)] hover:text-[var(--am-text)] hover:bg-[var(--am-bg-hover)] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            {theme === 'dark' ? (
              <Moon className="w-4 h-4 text-[var(--am-accent)]" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500" />
            )}
            <span>{theme === 'dark' ? 'Mode sombre' : 'Mode clair'}</span>
          </span>
          <span className="text-[11px] text-[var(--am-text-tertiary)]">
            {theme === 'dark' ? 'Clair' : 'Sombre'}
          </span>
        </button>

        {/* Discreet Settings Popover for Sync / Local / Server */}
        <div ref={settingsRef} className="relative">
          <button
            type="button"
            onClick={() => setSettingsMenuOpen((v) => !v)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-[var(--am-text-tertiary)] hover:text-[var(--am-text)] hover:bg-[var(--am-bg-hover)] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Settings className="w-3.5 h-3.5" />
              <span>Réglages</span>
            </span>
          </button>

          {settingsMenuOpen && (
            <div className="am-glass-popover absolute left-0 right-0 bottom-full mb-1.5 z-40 rounded-xl p-1.5 space-y-0.5 text-[12.5px]">
              <button
                type="button"
                onClick={() => {
                  setSettingsMenuOpen(false);
                  setCloudSyncOpen(true);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-[var(--am-bg-hover)] text-left cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5 text-[var(--am-accent)]" />
                <span className="flex-1 truncate">Synchro Cloud</span>
                {cloudUser && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsMenuOpen(false);
                  navigate({ section: 'telegram' });
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-[var(--am-bg-hover)] text-left cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[var(--am-text-secondary)]" />
                <span className="flex-1 truncate">Synchronisation</span>
                {telegramConfig.botUsername && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsMenuOpen(false);
                  navigate({ section: 'local' });
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-[var(--am-bg-hover)] text-left cursor-pointer"
              >
                <HardDrive className="w-3.5 h-3.5 text-[var(--am-text-secondary)]" />
                <span className="flex-1 truncate">Fichiers locaux</span>
                {localTracks.length > 0 && (
                  <span className="text-[11px] text-[var(--am-text-tertiary)] tabular-nums">
                    {localTracks.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsMenuOpen(false);
                  navigate({ section: 'server' });
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-[var(--am-bg-hover)] text-left cursor-pointer"
              >
                <Server className="w-3.5 h-3.5 text-[var(--am-text-secondary)]" />
                <span className="flex-1 truncate">Serveur musical</span>
                {mediaServerConfig.connected && serverAlbums.length > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:block h-full">{sidebarContent}</div>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
