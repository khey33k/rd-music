import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Heart,
  Infinity as InfinityIcon,
  ListMusic,
  Loader2,
  MessageSquareQuote,
  Moon,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';

/** Exact Apple Music iOS AirPlay Audio icon (upward triangle + 3 concentric radar arcs) */
function AppleAirPlayIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M5.6 16.4A8.5 8.5 0 1 1 18.4 16.4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M8.1 14.3A5.4 5.4 0 1 1 15.9 14.3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M10.4 12.1A2.4 2.4 0 1 1 13.6 12.1"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path d="M12 13.8L7.4 20.2H16.6L12 13.8Z" fill="currentColor" />
    </svg>
  );
}
import { useMusic } from '../context/MusicContext';
import { formatRemaining, formatTime } from '../utils/format';
import { upgradeArtwork } from '../services/itunesApi';
import { AppleScrubber } from './AppleScrubber';
import { LyricShareModal } from './LyricShareModal';
import { TrackMenu } from './TrackMenu';
import { stripFeaturing } from '../services/metadataEnricher';

function cleanTrackTitleForLyrics(title: string): string {
  return title
    .replace(/\s*[\(\[]\s*(?:feat\.?|ft\.?|featuring|clip\s+officiel|official\s+video|audio|lyrics?|paroles?|prod\.?)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s*-\s*(?:clip\s+officiel|official\s+video|audio)$/gi, '')
    .trim();
}

interface LyricLine {
  time: number | null;
  text: string;
}

function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const raw of lrc.split('\n')) {
    const match = raw.match(/^\[(\d{1,2}):(\d{2}(?:\.\d{1,3})?)\]\s*(.*)$/);
    if (match) {
      const mins = parseInt(match[1] ?? '0', 10);
      const secs = parseFloat(match[2] ?? '0');
      const text = (match[3] ?? '').trim();
      if (text) lines.push({ time: mins * 60 + secs, text });
    }
  }
  return lines;
}

export function NowPlayingOverlay() {
  const {
    isIOS,
    triggerAirPlay,
    nowPlayingOpen,
    setNowPlayingOpen,
    lyricsOpen,
    setLyricsOpen,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffle,
    repeat,
    queue,
    queueIndex,
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    favoriteIds,
    toggleFavorite,
    playQueue,
    navigate,
    audioSettings,
    toggleAutoMix,
    isMixingNow,
    mixingNextTrack,
    sleepTimerEndsAt,
    sleepTimerEndOfTrack,
    sleepTimerRemainingSec,
    setSleepTimerOpen,
  } = useMusic();

  // Smooth mount/unmount lifecycle so open/close glides with iOS spring physics
  const [rendered, setRendered] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Interactive finger-tracking swipe-to-dismiss state
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef<number>(0);

  const [rightPanel, setRightPanel] = useState<'lyrics' | 'queue'>(lyricsOpen ? 'lyrics' : 'queue');
  const [mobileMode, setMobileMode] = useState<'player' | 'lyrics' | 'queue'>('player');
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [selectingLyrics, setSelectingLyrics] = useState(false);
  const [selectedLyricIndices, setSelectedLyricIndices] = useState<number[]>([]);
  const [shareCardLines, setShareCardLines] = useState<string[] | null>(null);
  const activeLineRef = useRef<HTMLButtonElement>(null);
  const longPressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (nowPlayingOpen && currentTrack) {
      setRendered(true);
      setDragY(0);
      setIsDragging(false);
      // Double RAF guarantees initial translate3d(0, 100%, 0) paints before gliding up
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setSheetOpen(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    } else {
      setSheetOpen(false);
      setDragY(0);
      setIsDragging(false);
      const timer = window.setTimeout(() => setRendered(false), 390);
      return () => window.clearTimeout(timer);
    }
  }, [nowPlayingOpen, currentTrack]);

  useEffect(() => {
    if (nowPlayingOpen) {
      if (lyricsOpen) {
        setRightPanel('lyrics');
        setMobileMode('lyrics');
      } else {
        setMobileMode('player');
      }
    }
  }, [nowPlayingOpen, lyricsOpen]);

  // Fetch synced or plain lyrics from lrclib.net when track changes (with cleaned title/artist fallback!)
  useEffect(() => {
    if (!nowPlayingOpen || !currentTrack) return;
    let cancelled = false;
    const controller = new AbortController();
    setLyrics([]);
    setSelectingLyrics(false);
    setSelectedLyricIndices([]);
    setLyricsLoading(true);

    const applyLyricsData = (
      data: { syncedLyrics?: (string) | undefined; plainLyrics?: (string) | undefined } | null
    ): boolean => {
      if (data?.syncedLyrics) {
        setLyrics(parseLrc(data.syncedLyrics));
        return true;
      }
      if (data?.plainLyrics) {
        setLyrics(
          data.plainLyrics
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
            .map((text) => ({ time: null, text }))
        );
        return true;
      }
      return false;
    };

    const fetchLrc = async (artist: string, title: string) => {
      const url = `https://lrclib.net/api/get?artist_name=${encodeURIComponent(
        artist
      )}&track_name=${encodeURIComponent(title)}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      return (await res.json()) as {
        syncedLyrics?: (string) | undefined;
        plainLyrics?: (string) | undefined;
      } | null;
    };

    (async () => {
      try {
        const primary = await fetchLrc(currentTrack.artist, currentTrack.title);
        if (cancelled) return;
        if (applyLyricsData(primary)) {
          setLyricsLoading(false);
          return;
        }
        // Fallback: strip "(feat. ...)", "[Clip Officiel]" and secondary artists
        const cleanedArtist = stripFeaturing(currentTrack.artist) || currentTrack.artist;
        const cleanedTitle = cleanTrackTitleForLyrics(currentTrack.title) || currentTrack.title;
        if (cleanedArtist !== currentTrack.artist || cleanedTitle !== currentTrack.title) {
          const fallback = await fetchLrc(cleanedArtist, cleanedTitle);
          if (cancelled) return;
          if (applyLyricsData(fallback)) {
            setLyricsLoading(false);
            return;
          }
        }
        setLyrics([]);
        setLyricsLoading(false);
      } catch {
        if (!cancelled) {
          setLyrics([]);
          setLyricsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [nowPlayingOpen, currentTrack?.id]);

  const activeLyricIndex = useMemo(() => {
    let activeIdx = -1;
    for (let i = 0; i < lyrics.length; i++) {
      const t = lyrics[i]?.time ?? null;
      if (t !== null && t <= currentTime + 0.25) {
        activeIdx = i;
      }
    }
    return activeIdx;
  }, [lyrics, currentTime]);

  useEffect(() => {
    if (activeLyricIndex >= 0 && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIndex]);

  if (!rendered || !currentTrack) return null;

  const hdArtwork = upgradeArtwork(currentTrack.artworkUrl, 1000);
  // Small 100x100 artwork for the blurred ambient backdrop -> 100x lighter on mobile GPUs (smooth 120fps!)
  const ambientArtwork = upgradeArtwork(currentTrack.artworkUrl, 100);
  const isFav = favoriteIds.has(currentTrack.id);
  const effectiveVolume = isMuted ? 0 : volume;
  const upcoming = queueIndex >= 0 ? queue.slice(queueIndex + 1) : [];
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  // Interactive swipe-down handlers (ignored when touching interactive scrubbers/sliders!)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (mobileMode !== 'player') return;
    const target = e.target as HTMLElement | null;
    if (target?.tagName === 'INPUT' || target?.closest('[role="slider"]')) return;
    dragStartYRef.current = e.touches[0]?.clientY ?? null;
    dragStartTimeRef.current = performance.now();
    setIsDragging(false);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (dragStartYRef.current === null || mobileMode !== 'player') return;
    const currentY = e.touches[0]?.clientY ?? dragStartYRef.current;
    const delta = currentY - dragStartYRef.current;
    if (delta > 6) {
      setIsDragging(true);
      setDragY(delta);
    } else if (delta < 0 && isDragging) {
      setDragY(0);
    }
  };

  const handleTouchEnd = () => {
    if (dragStartYRef.current === null) return;
    const elapsed = Math.max(1, performance.now() - dragStartTimeRef.current);
    const velocity = dragY / elapsed; // px per ms
    dragStartYRef.current = null;
    setIsDragging(false);

    if (dragY > 115 || (dragY > 45 && velocity > 0.45)) {
      setNowPlayingOpen(false);
    } else {
      setDragY(0);
    }
  };

  const dismissProgress = Math.min(1, dragY / 360);
  const sheetTransform = sheetOpen
    ? `translate3d(0, ${dragY}px, 0)`
    : 'translate3d(0, 102%, 0)';
  const sheetRadius = dragY > 2 ? Math.min(36, Math.round(dragY * 0.35)) : sheetOpen ? 0 : 32;

  const isSleepActive = Boolean(sleepTimerEndsAt) || sleepTimerEndOfTrack;

  const toggleLyricSelection = (idx: number) => {
    setSelectedLyricIndices((prev) => {
      if (prev.includes(idx)) return prev.filter((i) => i !== idx);
      if (prev.length >= 5) return prev;
      return [...prev, idx].sort((a, b) => a - b);
    });
  };

  const renderLyricsContent = () =>
    lyricsLoading ? (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-white/65">
        <Loader2 className="w-7 h-7 animate-spin" />
        <p className="text-[15px]">Recherche des paroles synchronisées…</p>
      </div>
    ) : lyrics.length > 0 ? (
      <div className="py-4 space-y-5">
        {/* Lyric Share Action Header */}
        <div className="flex items-center justify-between gap-2 pb-1">
          {selectingLyrics ? (
            <>
              <span className="text-[12.5px] font-semibold text-white/75">
                {selectedLyricIndices.length}/5 lignes sélectionnées
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectingLyrics(false);
                    setSelectedLyricIndices([]);
                  }}
                  className="px-3 py-1 rounded-full bg-white/12 text-[12px] font-semibold text-white/80 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={selectedLyricIndices.length === 0}
                  onClick={() => {
                    const picked = selectedLyricIndices
                      .map((idx) => lyrics[idx]?.text)
                      .filter((text): text is string => Boolean(text));
                    if (picked.length > 0) setShareCardLines(picked);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#FA2D48] disabled:opacity-45 text-white text-[12px] font-bold cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Créer la carte
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSelectingLyrics(true);
                const seed = activeLyricIndex >= 0 ? activeLyricIndex : 0;
                setSelectedLyricIndices(
                  [seed, seed + 1].filter((idx) => idx < lyrics.length)
                );
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/14 hover:bg-white/22 text-white/90 text-[12.5px] font-semibold transition-colors cursor-pointer active:scale-95"
            >
              <Share2 className="w-3.5 h-3.5" />
              Partager les paroles
            </button>
          )}
        </div>

        {lyrics.map((line, i) => {
          const isSynced = line.time !== null;
          const isActive = !selectingLyrics && isSynced && i === activeLyricIndex;
          const isSelected = selectingLyrics && selectedLyricIndices.includes(i);
          return (
            <button
              key={i}
              ref={isActive ? activeLineRef : undefined}
              type="button"
              onPointerDown={() => {
                if (selectingLyrics) return;
                longPressTimerRef.current = window.setTimeout(() => {
                  setSelectingLyrics(true);
                  setSelectedLyricIndices([i]);
                }, 480);
              }}
              onPointerUp={() => {
                if (longPressTimerRef.current) {
                  window.clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
              onPointerCancel={() => {
                if (longPressTimerRef.current) {
                  window.clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
              onClick={() => {
                if (selectingLyrics) {
                  toggleLyricSelection(i);
                } else if (line.time !== null) {
                  seekTo(line.time);
                }
              }}
              className={`w-full flex items-start gap-3 text-left text-[24px] sm:text-[30px] font-bold tracking-[-0.025em] leading-[1.28] rounded-xl transition-all duration-300 ${
                selectingLyrics
                  ? isSelected
                    ? 'bg-white/16 px-3 py-2 text-white'
                    : 'px-3 py-1 text-white/40 hover:text-white/75'
                  : isSynced
                  ? 'cursor-pointer hover:text-white'
                  : 'cursor-default'
              } ${
                !selectingLyrics
                  ? isActive
                    ? 'text-white scale-[1.02] origin-left'
                    : isSynced
                    ? 'text-white/38 hover:text-white/75'
                    : 'text-white/80'
                  : 'cursor-pointer'
              }`}
            >
              {selectingLyrics && (
                <span
                  className={`mt-2 w-5 h-5 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                    isSelected
                      ? 'bg-[#FA2D48] border-[#FA2D48] text-white'
                      : 'border-white/35'
                  }`}
                >
                  {isSelected && <Check className="w-3 h-3" strokeWidth={3} />}
                </span>
              )}
              <span className="flex-1">{line.text}</span>
            </button>
          );
        })}
      </div>
    ) : (
      <div className="h-full flex flex-col items-center justify-center text-center max-w-sm mx-auto space-y-2">
        <MessageSquareQuote className="w-10 h-10 text-white/35 mb-2" />
        <p className="text-[19px] font-bold text-white/85">Paroles indisponibles</p>
        <p className="text-[14px] text-white/55">
          Les paroles synchronisées n’ont pas été trouvées pour ce morceau.
        </p>
      </div>
    );

  const renderQueueContent = () => (
    <div className="py-2 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[17px] font-bold text-white/95">À suivre ({upcoming.length})</h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleShuffle}
            className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold flex items-center gap-1 transition-transform active:scale-95 cursor-pointer ${
              shuffle ? 'bg-white text-black' : 'bg-white/15 text-white/85'
            }`}
          >
            <Shuffle className="w-3.5 h-3.5" />
            Aléatoire
          </button>
          <button
            type="button"
            onClick={cycleRepeat}
            className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold flex items-center gap-1 transition-transform active:scale-95 cursor-pointer ${
              repeat !== 'off' ? 'bg-white text-black' : 'bg-white/15 text-white/85'
            }`}
          >
            {repeat === 'one' ? <Repeat1 className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
            Répéter
          </button>
          <button
            type="button"
            onClick={toggleAutoMix}
            className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold flex items-center gap-1 transition-transform active:scale-95 cursor-pointer ${
              audioSettings.autoMix ? 'text-white shadow-sm' : 'bg-white/15 text-white/85'
            }`}
            style={
              audioSettings.autoMix
                ? { background: 'linear-gradient(90deg, #FA2D48 0%, #BF5AF2 100%)' }
                : undefined
            }
          >
            <InfinityIcon className="w-3.5 h-3.5" />
            Mixage
          </button>
        </div>
      </div>

      {upcoming.length === 0 ? (
        <p className="text-white/55 text-[14px] py-8 text-center">
          Aucun autre morceau dans la file d’attente.
        </p>
      ) : (
        <div className="space-y-1">
          {upcoming.map((track, idx) => (
            <div
              key={`${track.id}-${idx}`}
              onClick={() => playQueue(queue, queueIndex + 1 + idx)}
              className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/12 active:bg-white/18 active:scale-[0.98] cursor-pointer transition-all"
            >
              <img
                src={track.artworkUrl}
                alt={track.title}
                className="w-12 h-12 rounded-[8px] object-cover shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold truncate">{track.title}</p>
                <p className="text-[13px] text-white/65 truncate">{track.artist}</p>
              </div>
              <span className="text-[12.5px] tabular-nums text-white/55">
                {track.duration > 0 ? formatTime(track.duration) : ''}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 w-full h-full z-50">
      {/* Smooth Dimming Backdrop behind the sliding sheet */}
      <div
        onClick={() => setNowPlayingOpen(false)}
        className="absolute inset-0 bg-black/60"
        style={{
          opacity: sheetOpen ? Math.max(0, 1 - dismissProgress * 1.1) : 0,
          transition: isDragging ? 'none' : 'opacity 360ms cubic-bezier(0.32, 0.72, 0, 1)',
        }}
      />

      {/* Sliding GPU-Accelerated Sheet */}
      <div
        className="absolute inset-0 overflow-hidden bg-[#181618] text-white flex flex-col will-change-transform"
        style={{
          transform: sheetTransform,
          borderTopLeftRadius: `${sheetRadius}px`,
          borderTopRightRadius: `${sheetRadius}px`,
          transition: isDragging
            ? 'none'
            : 'transform 380ms cubic-bezier(0.32, 0.72, 0, 1), border-radius 380ms cubic-bezier(0.32, 0.72, 0, 1)',
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {/* Lightweight 100px Blurred Ambient Backdrop (60/120fps on iPhone!) */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <img
            src={ambientArtwork}
            alt=""
            className="am-ambient-bg absolute inset-0 w-full h-full object-cover blur-[64px] saturate-[165%] brightness-[0.55]"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(16,14,16,0.22) 0%, rgba(12,10,12,0.45) 55%, rgba(8,8,10,0.72) 100%)',
            }}
          />
        </div>

        {/* ============================================================
            MOBILE / IPHONE NATIVE APPLE MUSIC SHEET (< lg)
            ============================================================ */}
        <div
          className="relative z-10 flex lg:hidden flex-col h-full w-full max-w-[460px] mx-auto px-7 justify-between"
          style={{
            paddingTop: 'max(0.9rem, env(safe-area-inset-top))',
            paddingBottom: 'max(1.4rem, env(safe-area-inset-bottom))',
          }}
        >
          {/* Top iOS Drag Grabber + Active Sleep Timer Pill */}
          <div className="shrink-0 flex items-center justify-between pt-0.5 pb-1 relative">
            <div className="w-16" />
            <button
              type="button"
              onClick={() => setNowPlayingOpen(false)}
              aria-label="Fermer le lecteur"
              className="py-2 px-8 cursor-pointer active:opacity-60 transition-opacity"
            >
              <span className="block w-10 h-[5px] rounded-full bg-white/35" />
            </button>
            <div className="w-16 flex justify-end">
              <button
                type="button"
                onClick={() => setSleepTimerOpen(true)}
                aria-label="Minuteur de mise en veille"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all active:scale-90 cursor-pointer ${
                  isSleepActive
                    ? 'bg-indigo-500 text-white shadow-sm'
                    : 'bg-white/12 text-white/75'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                {isSleepActive && (
                  <span className="tabular-nums">
                    {sleepTimerEndOfTrack ? 'Fin' : formatTime(sleepTimerRemainingSec || 0)}
                  </span>
                )}
              </button>
            </div>
          </div>

          {mobileMode === 'player' ? (
            <div key="mobile-player" className="am-fade-scale flex-1 flex flex-col justify-between min-h-0">
              {/* Center Artwork (responsive flex sizing so bottom controls NEVER overflow on any iPhone!) */}
              <div className="flex-1 min-h-0 flex flex-col items-center justify-center py-1 gap-2">
                <div
                  key={currentTrack.id}
                  className={`am-art-switch h-full max-h-[min(300px,36dvh)] max-w-[min(300px,78vw)] aspect-square rounded-[14px] overflow-hidden am-ios-spring transition-all duration-500 ${
                    isPlaying
                      ? 'scale-100 shadow-[0_24px_60px_rgba(0,0,0,0.45)]'
                      : 'scale-[0.86] shadow-[0_12px_28px_rgba(0,0,0,0.35)]'
                  }`}
                >
                  <img
                    src={hdArtwork}
                    alt={currentTrack.title}
                    className="w-full h-full object-cover"
                  />
                </div>

                {/* Live DJ AutoMix Blend Pill */}
                {isMixingNow && mixingNextTrack && (
                  <div
                    className="am-mix-glow am-fade-scale shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-[12px] font-bold text-white"
                    style={{
                      background: 'linear-gradient(90deg, #FA2D48 0%, #BF5AF2 100%)',
                    }}
                  >
                    <InfinityIcon className="w-3.5 h-3.5 animate-pulse" />
                    <span className="truncate max-w-[230px]">
                      Mixage → {mixingNextTrack.title}
                    </span>
                  </div>
                )}
              </div>

              {/* Bottom Controls Cluster */}
              <div className="shrink-0 space-y-4 pb-1">
                {/* Title + Explicit + Artist + Actions */}
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <h2 className="text-[22px] font-bold tracking-[-0.02em] truncate leading-tight">
                        {currentTrack.title}
                      </h2>
                      {currentTrack.explicit && (
                        <span className="shrink-0 inline-flex items-center justify-center w-[18px] h-[18px] rounded-[4px] bg-white/75 text-black text-[10px] font-extrabold">
                          E
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNowPlayingOpen(false);
                        navigate({
                          section: 'artist_detail',
                          artistName: stripFeaturing(currentTrack.artist) || currentTrack.artist,
                        });
                      }}
                      className="text-[19px] text-white/65 truncate block text-left leading-snug active:opacity-70"
                    >
                      {currentTrack.artist}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleFavorite(currentTrack)}
                      aria-label="Favori"
                      className="w-8 h-8 rounded-full bg-white/14 flex items-center justify-center active:scale-90 transition-transform"
                    >
                      <Heart
                        className={`w-4 h-4 transition-transform ${
                          isFav ? 'text-[#FA2D48] fill-[#FA2D48] scale-110' : 'text-white/90'
                        }`}
                      />
                    </button>
                    <TrackMenu
                      track={currentTrack}
                      triggerClassName="w-8 h-8 rounded-full bg-white/14 flex items-center justify-center text-white/90 active:scale-90 transition-transform cursor-pointer"
                    />
                  </div>
                </div>

                {/* Thick Tactile iOS Progress Scrubber (expands smoothly on touch/drag, seeks cleanly on release!) */}
                <AppleScrubber
                  value={currentTime}
                  max={duration || currentTrack.duration || 1}
                  onChange={() => {}}
                  onCommit={seekTo}
                  ariaLabel="Progression du morceau"
                  renderFooter={({ scrubbing, displayValue }) => (
                    <div
                      className={`flex items-center justify-between text-[12px] font-medium tabular-nums transition-colors duration-200 ${
                        scrubbing ? 'text-white' : 'text-white/55'
                      }`}
                    >
                      <span>{formatTime(displayValue)}</span>
                      <span>
                        {formatRemaining(displayValue, duration || currentTrack.duration || 0)}
                      </span>
                    </div>
                  )}
                />

                {/* Large Clean iOS Transport Trio */}
                <div className="flex items-center justify-around">
                  <button
                    type="button"
                    onClick={prevTrack}
                    aria-label="Morceau précédent"
                    className="p-2 text-white active:scale-85 transition-transform duration-150 cursor-pointer"
                  >
                    <SkipBack className="w-9 h-9 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? 'Mettre en pause' : 'Lire'}
                    className="p-2 text-white active:scale-85 transition-transform duration-150 cursor-pointer"
                  >
                    {isPlaying ? (
                      <Pause className="w-11 h-11 fill-current" />
                    ) : (
                      <Play className="w-11 h-11 fill-current ml-1" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={nextTrack}
                    aria-label="Morceau suivant"
                    className="p-2 text-white active:scale-85 transition-transform duration-150 cursor-pointer"
                  >
                    <SkipForward className="w-9 h-9 fill-current" />
                  </button>
                </div>

                {/* Volume Scrubber on Desktop/Android only (iPhone uses hardware volume + native AirPlay below!) */}
                {!isIOS && (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-label="Couper le son"
                      className="text-white/55 active:scale-90 transition-transform shrink-0"
                    >
                      {effectiveVolume === 0 ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume1 className="w-4 h-4" />
                      )}
                    </button>
                    <div className="flex-1 min-w-0">
                      <AppleScrubber
                        value={effectiveVolume}
                        max={1}
                        onChange={setVolume}
                        ariaLabel="Volume"
                        compact
                      />
                    </div>
                    <Volume2 className="w-4 h-4 text-white/55 shrink-0" />
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Mobile Lyrics or Queue Sub-sheet (smooth crossfade + compact Apple Music mini-header) */
            <div key={`mobile-${mobileMode}`} className="am-fade-scale flex-1 flex flex-col min-h-0">
              <div
                onClick={() => setMobileMode('player')}
                className="flex items-center gap-3 pb-4 border-b border-white/10 cursor-pointer active:opacity-80 transition-opacity"
              >
                <img
                  src={hdArtwork}
                  alt={currentTrack.title}
                  className="w-12 h-12 rounded-[9px] object-cover shadow-md shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[16px] font-bold truncate leading-tight">{currentTrack.title}</p>
                  <p className="text-[14px] text-white/65 truncate">{currentTrack.artist}</p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePlay();
                  }}
                  className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                >
                  {isPlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  )}
                </button>
              </div>

              <div className="flex-1 overflow-y-auto am-scroll no-scrollbar py-2">
                {mobileMode === 'lyrics' ? renderLyricsContent() : renderQueueContent()}
              </div>
            </div>
          )}

          {/* Exact Apple Music iOS 3-Icon Bottom Row: [Paroles] • [AirPlay Audio] • [À suivre + Badge] */}
          <div className="shrink-0 pt-3 flex items-center justify-around">
            <button
              type="button"
              onClick={() => setMobileMode((m) => (m === 'lyrics' ? 'player' : 'lyrics'))}
              aria-label="Paroles"
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 active:scale-90 cursor-pointer ${
                mobileMode === 'lyrics'
                  ? 'bg-white text-black shadow-md'
                  : 'text-white/75 active:bg-white/12'
              }`}
            >
              <MessageSquareQuote className="w-[22px] h-[22px]" />
            </button>

            <button
              type="button"
              onClick={triggerAirPlay}
              aria-label="AirPlay et sortie audio"
              className="w-11 h-11 rounded-full flex items-center justify-center text-white/80 active:bg-white/15 active:scale-90 transition-all duration-200 cursor-pointer"
            >
              <AppleAirPlayIcon className="w-[25px] h-[25px]" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMode((m) => (m === 'queue' ? 'player' : 'queue'))}
              aria-label="File d'attente"
              className={`relative w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 active:scale-90 cursor-pointer ${
                mobileMode === 'queue'
                  ? 'bg-white text-black shadow-md'
                  : 'text-white/80 active:bg-white/12'
              }`}
            >
              <ListMusic className="w-[22px] h-[22px]" />
              {(shuffle || audioSettings.autoMix) && (
                <span
                  className={`absolute top-0 right-0 w-[18px] h-[18px] rounded-full flex items-center justify-center backdrop-blur-md ${
                    audioSettings.autoMix
                      ? 'bg-[#FA2D48] text-white'
                      : 'bg-white/25 text-white'
                  }`}
                >
                  {audioSettings.autoMix ? (
                    <InfinityIcon className="w-2.5 h-2.5" />
                  ) : (
                    <Shuffle className="w-2.5 h-2.5" />
                  )}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* ============================================================
            DESKTOP / MACOS FULL-SCREEN SPLIT PLAYER (>= lg)
            ============================================================ */}
        <div className="relative z-10 hidden lg:flex flex-col h-full">
          {/* Top Dismissal & Switcher Bar */}
          <div className="px-6 py-4 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setNowPlayingOpen(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/12 hover:bg-white/20 backdrop-blur-md text-[13px] font-medium transition-all active:scale-95 cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
              Réduire
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSleepTimerOpen(true)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-all active:scale-95 cursor-pointer ${
                  isSleepActive
                    ? 'bg-indigo-500 text-white shadow-sm'
                    : 'bg-white/12 text-white/85 hover:bg-white/20'
                }`}
              >
                <Moon className="w-4 h-4" />
                {isSleepActive
                  ? sleepTimerEndOfTrack
                    ? 'Fin du titre'
                    : formatTime(sleepTimerRemainingSec || 0)
                  : 'Minuteur'}
              </button>
              <button
                type="button"
                onClick={toggleAutoMix}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-all active:scale-95 cursor-pointer ${
                  audioSettings.autoMix
                    ? 'text-white shadow-sm am-mix-glow'
                    : 'bg-white/12 text-white/85 hover:bg-white/20'
                }`}
                style={
                  audioSettings.autoMix
                    ? { background: 'linear-gradient(90deg, #FA2D48 0%, #BF5AF2 100%)' }
                    : undefined
                }
              >
                <InfinityIcon className="w-4 h-4" />
                Mode Mixage
              </button>
              <button
                type="button"
                onClick={() => {
                  setRightPanel('lyrics');
                  setLyricsOpen(true);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-all active:scale-95 cursor-pointer ${
                  rightPanel === 'lyrics'
                    ? 'bg-white text-black shadow-sm'
                    : 'bg-white/12 text-white/85 hover:bg-white/20'
                }`}
              >
                <MessageSquareQuote className="w-4 h-4" />
                Paroles
              </button>
              <button
                type="button"
                onClick={() => {
                  setRightPanel('queue');
                  setLyricsOpen(false);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-all active:scale-95 cursor-pointer ${
                  rightPanel === 'queue'
                    ? 'bg-white text-black shadow-sm'
                    : 'bg-white/12 text-white/85 hover:bg-white/20'
                }`}
              >
                <ListMusic className="w-4 h-4" />
                À suivre
              </button>
            </div>
          </div>

          {/* Main Split Body */}
          <div className="flex-1 overflow-hidden px-14 pb-8 pt-2 grid grid-cols-12 gap-10 items-center max-w-[1380px] w-full mx-auto">
            <div className="col-span-5 flex flex-col items-center max-w-[420px] w-full mx-auto">
              <div
                key={currentTrack.id}
                className={`am-art-switch w-full max-w-[360px] aspect-square rounded-[18px] overflow-hidden am-ios-spring transition-all duration-500 ${
                  isPlaying
                    ? 'scale-100 shadow-[0_28px_70px_rgba(0,0,0,0.55)]'
                    : 'scale-[0.88] shadow-[0_14px_34px_rgba(0,0,0,0.4)]'
                }`}
              >
                <img src={hdArtwork} alt={currentTrack.title} className="w-full h-full object-cover" />
              </div>

              {isMixingNow && mixingNextTrack && (
                <div
                  className="am-mix-glow am-fade-scale mt-4 inline-flex items-center gap-1.5 px-4 py-1 rounded-full text-[12px] font-bold text-white"
                  style={{
                    background: 'linear-gradient(90deg, #FA2D48 0%, #BF5AF2 100%)',
                  }}
                >
                  <InfinityIcon className="w-3.5 h-3.5 animate-pulse" />
                  <span>Mixage → {mixingNextTrack.title}</span>
                </div>
              )}

              <div className="w-full mt-7 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-[22px] font-bold tracking-[-0.02em] truncate leading-tight">
                    {currentTrack.title}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setNowPlayingOpen(false);
                      navigate({
                        section: 'artist_detail',
                        artistName: stripFeaturing(currentTrack.artist) || currentTrack.artist,
                      });
                    }}
                    className="text-[16px] text-white/70 hover:text-white hover:underline truncate mt-0.5 block text-left cursor-pointer"
                  >
                    {currentTrack.artist}
                  </button>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleFavorite(currentTrack)}
                    className="w-10 h-10 rounded-full bg-white/12 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-90"
                    aria-label="Favori"
                  >
                    <Heart
                      className={`w-5 h-5 ${isFav ? 'text-[#FA2D48] fill-[#FA2D48]' : 'text-white/85'}`}
                    />
                  </button>
                  <TrackMenu
                    track={currentTrack}
                    triggerClassName="w-10 h-10 rounded-full bg-white/12 hover:bg-white/20 flex items-center justify-center shrink-0 text-white/85 cursor-pointer transition-all active:scale-90"
                  />
                </div>
              </div>

              <div className="w-full mt-5">
                <AppleScrubber
                  value={currentTime}
                  max={duration || currentTrack.duration || 1}
                  onChange={() => {}}
                  onCommit={seekTo}
                  ariaLabel="Progression du morceau"
                  renderFooter={({ scrubbing, displayValue }) => (
                    <div
                      className={`flex items-center justify-between text-[11.5px] tabular-nums transition-colors ${
                        scrubbing ? 'text-white' : 'text-white/60'
                      }`}
                    >
                      <span>{formatTime(displayValue)}</span>
                      {currentTrack.audioQuality && currentTrack.source !== 'telegram' && (
                        <span className="px-2 py-0.5 rounded bg-white/12 text-[10px] font-bold uppercase tracking-wider text-white/80">
                          {currentTrack.audioQuality}
                        </span>
                      )}
                      <span>
                        {formatRemaining(displayValue, duration || currentTrack.duration || 0)}
                      </span>
                    </div>
                  )}
                />
              </div>

              <div className="w-full mt-5 flex items-center justify-between max-w-[310px]">
                <button
                  type="button"
                  onClick={toggleShuffle}
                  aria-label="Lecture aléatoire"
                  className={`p-2 rounded-full transition-all active:scale-90 cursor-pointer ${
                    shuffle ? 'text-[#FA2D48] bg-white/15' : 'text-white/65 hover:text-white'
                  }`}
                >
                  <Shuffle className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={prevTrack}
                  aria-label="Morceau précédent"
                  className="p-2 text-white hover:scale-105 active:scale-90 transition-transform cursor-pointer"
                >
                  <SkipBack className="w-8 h-8 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Mettre en pause' : 'Lire'}
                  className="w-16 h-16 rounded-full bg-white/18 hover:bg-white/26 backdrop-blur-md flex items-center justify-center text-white hover:scale-105 active:scale-92 transition-all cursor-pointer"
                >
                  {isPlaying ? (
                    <Pause className="w-8 h-8 fill-current" />
                  ) : (
                    <Play className="w-8 h-8 fill-current ml-1" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={nextTrack}
                  aria-label="Morceau suivant"
                  className="p-2 text-white hover:scale-105 active:scale-90 transition-transform cursor-pointer"
                >
                  <SkipForward className="w-8 h-8 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={cycleRepeat}
                  aria-label="Mode répétition"
                  className={`p-2 rounded-full transition-all active:scale-90 cursor-pointer ${
                    repeat !== 'off' ? 'text-[#FA2D48] bg-white/15' : 'text-white/65 hover:text-white'
                  }`}
                >
                  {repeat === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
                </button>
              </div>

              <div className="w-full mt-6 flex items-center gap-3">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={effectiveVolume === 0 ? 'Réactiver le son' : 'Couper le son'}
                  className="text-white/70 hover:text-white cursor-pointer shrink-0"
                >
                  {effectiveVolume === 0 ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <div className="flex-1 min-w-0">
                  <AppleScrubber
                    value={effectiveVolume}
                    max={1}
                    onChange={setVolume}
                    ariaLabel="Volume"
                    compact
                  />
                </div>
              </div>
            </div>

            <div
              key={`desktop-${rightPanel}`}
              className="am-fade-scale col-span-7 h-[75vh] overflow-y-auto no-scrollbar px-6 pb-8"
            >
              {rightPanel === 'lyrics' ? renderLyricsContent() : renderQueueContent()}
            </div>
          </div>
        </div>
      </div>

      {/* Apple Music Lyric Card Share Modal */}
      {shareCardLines && (
        <LyricShareModal
          track={currentTrack}
          lines={shareCardLines}
          onClose={() => {
            setShareCardLines(null);
            setSelectingLyrics(false);
            setSelectedLyricIndices([]);
          }}
        />
      )}
    </div>
  );
}
