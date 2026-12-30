import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, UploadCloud } from 'lucide-react';
import { MusicProvider, useMusic } from './context/MusicContext';
import { Sidebar } from './components/Sidebar';
import { TopPlayerBar } from './components/TopPlayerBar';
import { QueueDrawer } from './components/QueueDrawer';
import { MobileMiniPlayer } from './components/MobileMiniPlayer';
import { NowPlayingOverlay } from './components/NowPlayingOverlay';
import { HomeView } from './views/HomeView';
import { BrowseView } from './views/BrowseView';
import { RadioView } from './views/RadioView';
import { SearchView } from './views/SearchView';
import {
  LibraryAlbumsView,
  LibraryArtistsView,
  LibraryPlaylistsView,
  LibrarySongsView,
  LocalFilesView,
  PlaylistDetailView,
} from './views/LibraryViews';
import { AlbumDetailView, ArtistDetailView } from './views/DetailViews';
import { TelegramBridgeView } from './views/TelegramBridgeView';
import { MediaServerView } from './views/MediaServerView';
import { MobileLibraryHubView } from './views/MobileLibraryHubView';
import { ReplayView } from './views/ReplayView';
import { EditTrackModal } from './components/EditTrackModal';
import { AudioSettingsModal } from './components/AudioSettingsModal';
import { SleepTimerModal } from './components/SleepTimerModal';
import { CloudSyncModal } from './components/CloudSyncModal';

const ROOT_MOBILE_SECTIONS = new Set(['home', 'radio', 'library_hub', 'search']);

const SECTION_TITLES: Record<string, string> = {
  home: 'Accueil',
  browse: 'Nouveau',
  radio: 'Radio',
  search: 'Rechercher',
  library_hub: 'Bibliothèque',
  replay: 'Replay',
  recent: 'Ajouts récents',
  artists: 'Artistes',
  albums: 'Albums',
  songs: 'Morceaux',
  favorites: 'Favoris',
  offline: 'Téléchargés',
  playlists: 'Playlists',
  local: 'Fichiers locaux',
  telegram: 'Synchronisation',
  server: 'Serveur',
  playlist: 'Playlist',
  album_detail: 'Album',
  artist_detail: 'Artiste',
};

function AppShell() {
  const {
    nav,
    goBack,
    canGoBack,
    navigate,
    playlists,
    handleImportFiles,
    toastMessage,
    nowPlayingOpen,
    setMobileDockCollapsed,
    mobileScrollPastHeader,
    setMobileScrollPastHeader,
    scrollTopSeq,
  } = useMusic();
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const lastScrollTopRef = useRef(0);

  const viewKey = `${nav.section}:${nav.playlistId || ''}:${nav.albumId || ''}:${nav.artistName || ''}`;

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    lastScrollTopRef.current = 0;
    setMobileDockCollapsed(false);
    setMobileScrollPastHeader(false);
  }, [viewKey, setMobileDockCollapsed, setMobileScrollPastHeader]);

  useEffect(() => {
    if (scrollTopSeq > 0) {
      mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [scrollTopSeq]);

  const handleMainScroll = (e: React.UIEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const top = el.scrollTop;
    const delta = top - lastScrollTopRef.current;

    // Compact sticky mobile header fades in smoothly once scrolled past large title
    setMobileScrollPastHeader(top > 48);

    // iOS 26 Liquid Glass dock collapses cleanly on scroll down, re-expands on scroll up or top
    if (top <= 28) {
      setMobileDockCollapsed(false);
    } else if (delta > 16 && top > 52) {
      setMobileDockCollapsed(true);
    } else if (delta < -14) {
      setMobileDockCollapsed(false);
    }

    lastScrollTopRef.current = top;
  };

  const showMobileBackBar = !ROOT_MOBILE_SECTIONS.has(nav.section);
  const mobileTitle =
    nav.section === 'album_detail' && nav.albumPreview?.title
      ? nav.albumPreview.title
      : nav.section === 'artist_detail' && nav.artistName
      ? nav.artistName
      : nav.section === 'playlist' && nav.playlistId
      ? playlists.find((p) => p.id === nav.playlistId)?.name || 'Playlist'
      : SECTION_TITLES[nav.section] || 'Musique';

  const renderMainView = () => {
    switch (nav.section) {
      case 'home':
        return <HomeView />;
      case 'browse':
        return <BrowseView />;
      case 'radio':
        return <RadioView />;
      case 'search':
        return <SearchView />;
      case 'library_hub':
        return <MobileLibraryHubView />;
      case 'replay':
        return <ReplayView />;
      case 'recent':
        return <LibrarySongsView mode="recent" />;
      case 'songs':
        return <LibrarySongsView mode="songs" />;
      case 'favorites':
        return <LibrarySongsView mode="favorites" />;
      case 'offline':
        return <LibrarySongsView mode="offline" />;
      case 'playlists':
        return <LibraryPlaylistsView />;
      case 'albums':
        return <LibraryAlbumsView />;
      case 'artists':
        return <LibraryArtistsView />;
      case 'local':
        return <LocalFilesView />;
      case 'server':
        return <MediaServerView />;
      case 'telegram':
        return <TelegramBridgeView />;
      case 'playlist':
        return nav.playlistId ? <PlaylistDetailView playlistId={nav.playlistId} /> : <HomeView />;
      case 'album_detail':
        return nav.albumId ? (
          <AlbumDetailView albumId={nav.albumId} albumPreview={nav.albumPreview} />
        ) : (
          <HomeView />
        );
      case 'artist_detail':
        return nav.artistName ? <ArtistDetailView artistName={nav.artistName} /> : <HomeView />;
      default:
        return <HomeView />;
    }
  };

  return (
    <div
      className="fixed inset-0 w-full h-full overflow-hidden bg-[var(--am-bg)]"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsDraggingFiles(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFiles(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFiles(false);
        if (e.dataTransfer.files?.length) {
          handleImportFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Main App Shell — gently scales down with rounded corners behind the sliding Now Playing sheet (native iOS depth!) */}
      <div
        className={`h-full w-full flex overflow-hidden bg-[var(--am-bg)] text-[var(--am-text)] am-ios-spring transition-[transform,border-radius,opacity] duration-[380ms] will-change-transform ${
          nowPlayingOpen
            ? 'scale-[0.94] md:scale-[0.985] rounded-[24px] md:rounded-none opacity-65 md:opacity-90 pointer-events-none'
            : 'scale-100 rounded-none opacity-100'
        }`}
      >
        {/* Persistent Apple Music Translucent Sidebar */}
        <Sidebar />

        {/* Main Content Column */}
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden relative">
          {/* Authentic macOS Apple Music Top Transport + LCD Bar (Desktop/Tablet >= md) */}
          <TopPlayerBar />

          {/* Native iOS Edge-to-Edge Overlay Header (< md) — ZERO opaque black bar; cards glide right behind status bar! */}
          <div
            className={`md:hidden fixed top-0 inset-x-0 z-30 transition-all duration-250 pointer-events-none ${
              mobileScrollPastHeader
                ? 'am-glass-topbar border-b border-[var(--am-border)]'
                : 'bg-gradient-to-b from-[var(--am-bg)]/80 via-[var(--am-bg)]/30 to-transparent'
            }`}
            style={{ paddingTop: 'env(safe-area-inset-top)' }}
          >
            {showMobileBackBar || mobileScrollPastHeader ? (
              <div className="h-[44px] px-3 flex items-center justify-between relative">
                <div className="z-10 pointer-events-auto">
                  {showMobileBackBar && (
                    <button
                      type="button"
                      onClick={() => (canGoBack ? goBack() : navigate({ section: 'library_hub' }))}
                      className="inline-flex items-center gap-0.5 px-2 py-1 rounded-full text-[16px] font-medium text-[var(--am-accent)] active:opacity-60 transition-opacity cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5 -ml-1" />
                      <span>Retour</span>
                    </button>
                  )}
                </div>

                {/* Centered iOS Compact Title fades in cleanly as Large Title scrolls behind status bar */}
                <span
                  className={`absolute left-1/2 -translate-x-1/2 max-w-[58%] truncate text-[16px] font-semibold tracking-[-0.015em] text-[var(--am-text)] transition-all duration-200 pointer-events-none ${
                    mobileScrollPastHeader
                      ? 'opacity-100 translate-y-0'
                      : 'opacity-0 translate-y-1.5'
                  }`}
                >
                  {mobileTitle}
                </span>

                <div className="w-12" />
              </div>
            ) : (
              /* Subtle top safe-area fade behind clock/Dynamic Island */
              <div className="h-3" />
            )}
          </div>

          <div className="flex-1 flex min-h-0 overflow-hidden relative">
            <main
              ref={mainRef}
              onScroll={handleMainScroll}
              className="flex-1 overflow-y-auto am-scroll min-w-0 h-full"
            >
              <div
                key={viewKey}
                className={`am-view-enter pb-40 md:pb-0 ${
                  showMobileBackBar ? 'am-mobile-pt-sub' : 'am-mobile-pt-root'
                }`}
              >
                {renderMainView()}
              </div>
            </main>

            {/* Smooth Slide-Over Up Next Queue Drawer */}
            <QueueDrawer />
          </div>
        </div>
      </div>

      {/* Mobile iOS 26 Liquid Glass Floating Mini Player + Bottom Tab Bar */}
      <MobileMiniPlayer />

      {/* Full-Screen Immersive Now Playing + Synced Lyrics */}
      <NowPlayingOverlay />

      {/* Track Metadata Editor, Audio Settings, Sleep Timer & Cloud Sync */}
      <EditTrackModal />
      <AudioSettingsModal />
      <SleepTimerModal />
      <CloudSyncModal />

      {/* Global Drag & Drop Audio Overlay */}
      {isDraggingFiles && (
        <div
          onDragLeave={() => setIsDraggingFiles(false)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-center p-6 pointer-events-none"
        >
          <div className="am-fade-scale rounded-3xl border-2 border-dashed border-[#FA233B] bg-[var(--am-bg-elevated)]/95 px-12 py-10 text-center shadow-2xl space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-[var(--am-accent-soft)] text-[var(--am-accent)] flex items-center justify-center mx-auto">
              <UploadCloud className="w-8 h-8" />
            </div>
            <h2 className="text-[22px] font-bold">Déposez vos fichiers audio</h2>
            <p className="text-[14px] text-[var(--am-text-secondary)]">
              MP3, M4A, WAV, FLAC, OGG — ajout instantané à votre bibliothèque
            </p>
          </div>
        </div>
      )}

      {/* Subtle Apple Toast Notification */}
      {toastMessage && (
        <div
          className={`am-toast-in fixed left-1/2 z-[60] pointer-events-none ${
            nowPlayingOpen ? 'top-14 md:top-auto md:bottom-6' : 'bottom-40 md:bottom-6'
          }`}
        >
          <div className="am-glass-popover px-4 py-2.5 rounded-full text-[13px] font-medium text-[var(--am-text)] shadow-xl whitespace-nowrap max-w-[90vw] truncate">
            {toastMessage}
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <MusicProvider>
      <AppShell />
    </MusicProvider>
  );
}
