import { useRef, useState } from 'react';
import {
  Home,
  Infinity as InfinityIcon,
  Library,
  Loader2,
  Pause,
  Play,
  Radio,
  Search,
  SkipForward,
} from 'lucide-react';
import type { NavSection } from '../types/music';
import { useMusic } from '../context/MusicContext';

const LIBRARY_SECTIONS: NavSection[] = [
  'library_hub',
  'replay',
  'recent',
  'artists',
  'albums',
  'songs',
  'favorites',
  'offline',
  'playlists',
  'local',
  'telegram',
  'server',
  'playlist',
];

export function MobileMiniPlayer() {
  const {
    nav,
    navigate,
    currentTrack,
    isPlaying,
    isLoadingAudio,
    togglePlay,
    nextTrack,
    prevTrack,
    nowPlayingOpen,
    setNowPlayingOpen,
    mobileDockCollapsed,
    setMobileDockCollapsed,
    triggerScrollTop,
    isMixingNow,
    mixingNextTrack,
  } = useMusic();

  const [swipeX, setSwipeX] = useState(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRef = useRef(false);

  const isLibraryActive = LIBRARY_SECTIONS.includes(nav.section);

  const tabs: {
    id: string;
    label: string;
    section: NavSection;
    active: boolean;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'home',
      label: 'Accueil',
      section: 'home',
      active: nav.section === 'home' || nav.section === 'browse',
      icon: <Home className="w-[21px] h-[21px]" strokeWidth={2.1} />,
    },
    {
      id: 'radio',
      label: 'Radio',
      section: 'radio',
      active: nav.section === 'radio',
      icon: <Radio className="w-[21px] h-[21px]" strokeWidth={2.1} />,
    },
    {
      id: 'library',
      label: 'Bibliothèque',
      section: 'library_hub',
      active: isLibraryActive,
      icon: <Library className="w-[21px] h-[21px]" strokeWidth={2.1} />,
    },
    {
      id: 'search',
      label: 'Recherche',
      section: 'search',
      active: nav.section === 'search',
      icon: <Search className="w-[21px] h-[21px]" strokeWidth={2.1} />,
    },
  ];

  const activeTab = tabs.find((t) => t.active) || tabs[0];
  // Only collapse into the 3-pill compact bar when scrolled down AND a track is active (exact iOS 26 behavior!)
  const isCompact = mobileDockCollapsed && Boolean(currentTrack);

  const handleMiniTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
    swipedRef.current = false;
  };

  const handleMiniTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      swipedRef.current = true;
      setSwipeX(Math.max(-68, Math.min(68, dx * 0.55)));
    }
  };

  const handleMiniTouchEnd = () => {
    if (swipeX <= -30) {
      nextTrack();
    } else if (swipeX >= 30) {
      prevTrack();
    }
    setSwipeX(0);
    touchStartRef.current = null;
  };

  return (
    <div
      className={`md:hidden fixed inset-x-0 bottom-0 z-40 px-3 pt-2 pointer-events-none am-ios-spring transition-[transform,opacity] duration-[360ms] ${
        nowPlayingOpen ? 'translate-y-10 opacity-0' : 'translate-y-0 opacity-100'
      }`}
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <div className="max-w-[440px] mx-auto relative">
        {/* =======================================================
            COLLAPSED iOS 26 SCROLL BAR: [Active Tab ○] [Compact Player] [Search ○]
            ======================================================= */}
        <div
          aria-hidden={!isCompact}
          className={`flex items-center gap-2.5 am-ios-spring transition-all duration-[340ms] ${
            isCompact
              ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
              : 'opacity-0 translate-y-4 scale-[0.94] pointer-events-none absolute inset-x-0 bottom-0'
          }`}
        >
          {/* Left Circular Active Tab Pill (tap to re-expand 4-tab bar!) */}
          <button
            type="button"
            onClick={() => setMobileDockCollapsed(false)}
            aria-label="Afficher les onglets"
            className="am-liquid-glass w-[52px] h-[52px] rounded-full flex items-center justify-center text-[var(--am-accent)] shrink-0 active:scale-90 transition-transform cursor-pointer"
          >
            {activeTab?.icon}
          </button>

          {/* Center Compact Floating Mini-Player Pill */}
          {currentTrack && (
            <div
              onClick={() => {
                if (!swipedRef.current) setNowPlayingOpen(true);
              }}
              onTouchStart={handleMiniTouchStart}
              onTouchMove={handleMiniTouchMove}
              onTouchEnd={handleMiniTouchEnd}
              style={{
                transform: swipeX !== 0 ? `translate3d(${swipeX}px, 0, 0)` : undefined,
                transition: swipeX !== 0 ? 'none' : 'transform 260ms cubic-bezier(0.32, 0.72, 0, 1)',
              }}
              className="am-liquid-glass flex-1 min-w-0 h-[52px] rounded-full pl-2 pr-2.5 flex items-center gap-2.5 cursor-pointer active:scale-[0.97]"
            >
              <img
                src={currentTrack.artworkUrl}
                alt={currentTrack.title}
                className="w-9 h-9 rounded-[9px] object-cover shadow-sm shrink-0"
              />
              <div className="min-w-0 flex-1 am-text-fade-right pr-1">
                <p className="text-[13.5px] font-semibold whitespace-nowrap overflow-hidden text-[var(--am-text)] leading-tight">
                  {currentTrack.title}
                </p>
                {isMixingNow && mixingNextTrack ? (
                  <p className="text-[11.5px] font-semibold text-[#FA2D48] whitespace-nowrap overflow-hidden leading-tight mt-0.5 flex items-center gap-1">
                    <InfinityIcon className="w-3 h-3 shrink-0" />
                    Mixage → {mixingNextTrack.title}
                  </p>
                ) : (
                  <p className="text-[12px] text-[var(--am-text-secondary)] whitespace-nowrap overflow-hidden leading-tight mt-0.5">
                    {currentTrack.artist}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePlay();
                }}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--am-text)] active:scale-85 transition-transform shrink-0"
                aria-label={isPlaying ? 'Pause' : 'Lecture'}
              >
                {isLoadingAudio ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--am-accent)]" />
                ) : isPlaying ? (
                  <Pause className="w-[19px] h-[19px] fill-current" />
                ) : (
                  <Play className="w-[19px] h-[19px] fill-current ml-0.5" />
                )}
              </button>
            </div>
          )}

          {/* Right Circular Search Pill */}
          <button
            type="button"
            onClick={() => {
              setMobileDockCollapsed(false);
              navigate({ section: 'search' });
            }}
            aria-label="Rechercher"
            className="am-liquid-glass w-[52px] h-[52px] rounded-full flex items-center justify-center text-[var(--am-text)] shrink-0 active:scale-90 transition-transform cursor-pointer"
          >
            <Search className="w-[21px] h-[21px]" strokeWidth={2.1} />
          </button>
        </div>

        {/* =======================================================
            EXPANDED 2-ROW LIQUID GLASS DOCK (Top of page / Scroll UP)
            ======================================================= */}
        <div
          aria-hidden={isCompact}
          className={`space-y-2.5 am-ios-spring transition-all duration-[340ms] ${
            isCompact
              ? 'opacity-0 translate-y-6 scale-[0.95] pointer-events-none absolute inset-x-0 bottom-0'
              : 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
          }`}
        >
          {/* Floating iOS 26 Liquid Glass Mini-Player Pill (Swipe Left/Right to skip!) */}
          {currentTrack && (
            <div
              onClick={() => {
                if (!swipedRef.current) setNowPlayingOpen(true);
              }}
              onTouchStart={handleMiniTouchStart}
              onTouchMove={handleMiniTouchMove}
              onTouchEnd={handleMiniTouchEnd}
              style={{
                transform: swipeX !== 0 ? `translate3d(${swipeX}px, 0, 0)` : undefined,
                transition: swipeX !== 0 ? 'none' : 'transform 260ms cubic-bezier(0.32, 0.72, 0, 1)',
              }}
              className="am-liquid-glass am-miniplayer-enter rounded-full pl-2.5 pr-3 py-2 flex items-center gap-3 cursor-pointer active:scale-[0.97]"
            >
              <img
                src={currentTrack.artworkUrl}
                alt={currentTrack.title}
                className="w-10 h-10 rounded-[10px] object-cover shadow-sm shrink-0"
              />
              <div className="min-w-0 flex-1 am-text-fade-right pr-1">
                <p className="text-[14.5px] font-semibold whitespace-nowrap overflow-hidden text-[var(--am-text)] leading-tight">
                  {currentTrack.title}
                </p>
                {isMixingNow && mixingNextTrack ? (
                  <p className="text-[12px] font-semibold text-[#FA2D48] whitespace-nowrap overflow-hidden leading-tight mt-0.5 flex items-center gap-1">
                    <InfinityIcon className="w-3.5 h-3.5 shrink-0" />
                    Mixage → {mixingNextTrack.title}
                  </p>
                ) : (
                  <p className="text-[12.5px] text-[var(--am-text-secondary)] whitespace-nowrap overflow-hidden leading-tight mt-0.5">
                    {currentTrack.artist}
                  </p>
                )}
              </div>
              <div
                className="flex items-center gap-0.5 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={togglePlay}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--am-text)] active:scale-85 transition-transform"
                  aria-label={isPlaying ? 'Pause' : 'Lecture'}
                >
                  {isLoadingAudio ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--am-accent)]" />
                  ) : isPlaying ? (
                    <Pause className="w-[21px] h-[21px] fill-current" />
                  ) : (
                    <Play className="w-[21px] h-[21px] fill-current ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={nextTrack}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--am-text)] active:scale-85 transition-transform"
                  aria-label="Suivant"
                >
                  <SkipForward className="w-[21px] h-[21px] fill-current" />
                </button>
              </div>
            </div>
          )}

          {/* Floating iOS 26 Liquid Glass Bottom Tab Bar Pill */}
          <nav
            aria-label="Navigation principale"
            className="am-liquid-glass rounded-full p-1.5 grid grid-cols-4 gap-1"
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.section === nav.section) {
                    triggerScrollTop();
                    if (tab.section === 'search') {
                      setTimeout(() => document.getElementById('am-search-view-input')?.focus(), 60);
                    }
                  } else {
                    navigate({ section: tab.section });
                  }
                }}
                className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-full transition-all duration-200 select-none ${
                  tab.active
                    ? 'bg-black/[0.08] dark:bg-white/[0.15] text-[var(--am-accent)] scale-100'
                    : 'text-[var(--am-text)]/80 active:scale-92'
                }`}
              >
                {tab.icon}
                <span className="text-[10px] font-semibold tracking-[-0.01em] mt-0.5 truncate max-w-full">
                  {tab.label}
                </span>
              </button>
            ))}
          </nav>
        </div>
      </div>
    </div>
  );
}
