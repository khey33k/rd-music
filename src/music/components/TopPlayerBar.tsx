import {
  ChevronLeft,
  Heart,
  Infinity as InfinityIcon,
  ListMusic,
  Loader2,
  Maximize2,
  Menu,
  MessageSquareQuote,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { formatRemaining, formatTime } from '../utils/format';
import { TrackMenu } from './TrackMenu';
import { stripFeaturing } from '../services/metadataEnricher';

export function TopPlayerBar() {
  const {
    canGoBack,
    goBack,
    setMobileMenuOpen,
    currentTrack,
    isPlaying,
    isLoadingAudio,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffle,
    repeat,
    queueOpen,
    setQueueOpen,
    setNowPlayingOpen,
    setLyricsOpen,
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
    audioSettings,
    toggleAutoMix,
    navigate,
  } = useMusic();

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const effectiveVolume = isMuted ? 0 : volume;
  const isFav = currentTrack ? favoriteIds.has(currentTrack.id) : false;

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(ratio * duration);
  };

  return (
    <header className="hidden md:flex am-glass-topbar h-[54px] border-b border-[var(--am-border)] px-3 md:px-4 items-center justify-between gap-3 shrink-0 z-30 select-none">
      {/* Left: Mobile menu + Back + Transport controls */}
      <div className="flex items-center gap-1.5 md:gap-2.5 shrink-0">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="lg:hidden p-1.5 rounded-lg hover:bg-[var(--am-bg-hover)] text-[var(--am-text)]"
          aria-label="Ouvrir la navigation"
        >
          <Menu className="w-5 h-5" />
        </button>

        {canGoBack && (
          <button
            type="button"
            onClick={goBack}
            title="Retour"
            className="p-1.5 rounded-lg hover:bg-[var(--am-bg-hover)] text-[var(--am-text-secondary)] hover:text-[var(--am-text)] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        <div className="hidden md:flex items-center gap-1">
          <button
            type="button"
            onClick={toggleShuffle}
            title="Aléatoire"
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              shuffle
                ? 'text-[var(--am-accent)] bg-[var(--am-accent-soft)]'
                : 'text-[var(--am-text-secondary)] hover:text-[var(--am-text)]'
            }`}
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={prevTrack}
            disabled={!currentTrack}
            title="Précédent"
            className="p-1.5 rounded-md text-[var(--am-text)] hover:bg-[var(--am-bg-hover)] disabled:opacity-35 transition-colors cursor-pointer"
          >
            <SkipBack className="w-[18px] h-[18px] fill-current" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            disabled={!currentTrack}
            title={isPlaying ? 'Pause' : 'Lecture'}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--am-text)] hover:bg-[var(--am-bg-hover)] disabled:opacity-35 transition-colors cursor-pointer"
          >
            {isLoadingAudio ? (
              <Loader2 className="w-4 h-4 animate-spin text-[var(--am-accent)]" />
            ) : isPlaying ? (
              <Pause className="w-[20px] h-[20px] fill-current" />
            ) : (
              <Play className="w-[20px] h-[20px] fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={nextTrack}
            disabled={!currentTrack}
            title="Suivant"
            className="p-1.5 rounded-md text-[var(--am-text)] hover:bg-[var(--am-bg-hover)] disabled:opacity-35 transition-colors cursor-pointer"
          >
            <SkipForward className="w-[18px] h-[18px] fill-current" />
          </button>

          <button
            type="button"
            onClick={cycleRepeat}
            title={
              repeat === 'off'
                ? 'Répéter : Désactivé'
                : repeat === 'all'
                ? 'Répéter : Tout'
                : 'Répéter : Un morceau'
            }
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              repeat !== 'off'
                ? 'text-[var(--am-accent)] bg-[var(--am-accent-soft)]'
                : 'text-[var(--am-text-secondary)] hover:text-[var(--am-text)]'
            }`}
          >
            {repeat === 'one' ? (
              <Repeat1 className="w-3.5 h-3.5" />
            ) : (
              <Repeat className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Center: Iconic Apple Music LCD Now Playing Capsule */}
      <div className="flex-1 max-w-[490px] min-w-0">
        {currentTrack ? (
          <div className="group/lcd relative h-[42px] rounded-[7px] bg-[var(--am-lcd-bg)] border border-[var(--am-lcd-border)] flex items-center overflow-hidden">
            {/* Artwork flush left */}
            <button
              type="button"
              onClick={() => setNowPlayingOpen(true)}
              title="Ouvrir le lecteur plein écran"
              className="relative w-[42px] h-[42px] shrink-0 overflow-hidden bg-black/10 cursor-pointer group/art"
            >
              <img
                src={currentTrack.artworkUrl}
                alt={currentTrack.title}
                className="w-full h-full object-cover"
              />
              <span className="absolute inset-0 bg-black/40 opacity-0 group-hover/art:opacity-100 transition-opacity flex items-center justify-center">
                <Maximize2 className="w-3.5 h-3.5 text-white" />
              </span>
            </button>

            {/* Center Metadata + Timestamps */}
            <div className="flex-1 min-w-0 px-3 pb-1 flex flex-col justify-center text-center relative">
              <div className="flex items-center justify-center gap-1.5 min-w-0">
                <span className="text-[12.5px] font-semibold text-[var(--am-text)] truncate leading-tight">
                  {currentTrack.title}
                </span>
                {currentTrack.audioQuality && currentTrack.source !== 'telegram' && (
                  <span className="hidden sm:inline-block shrink-0 px-1.5 py-[1px] rounded text-[9px] font-bold uppercase tracking-wide bg-[var(--am-bg-active)] text-[var(--am-text-secondary)]">
                    {currentTrack.audioQuality}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-center gap-1 text-[11.5px] text-[var(--am-text-secondary)] truncate leading-tight">
                <button
                  type="button"
                  onClick={() =>
                    navigate({
                      section: 'artist_detail',
                      artistName: stripFeaturing(currentTrack.artist) || currentTrack.artist,
                    })
                  }
                  className="hover:underline truncate cursor-pointer"
                >
                  {currentTrack.artist}
                </button>
                <span className="hidden sm:inline">—</span>
                <span className="hidden sm:inline truncate text-[var(--am-text-tertiary)]">
                  {currentTrack.album}
                </span>
              </div>

              {/* Hover timestamps pinned left/right just like macOS Music */}
              <span className="pointer-events-none absolute left-2 bottom-0.5 text-[10px] tabular-nums text-[var(--am-text-tertiary)] opacity-0 group-hover/lcd:opacity-100 transition-opacity">
                {formatTime(currentTime)}
              </span>
              <span className="pointer-events-none absolute right-2 bottom-0.5 text-[10px] tabular-nums text-[var(--am-text-tertiary)] opacity-0 group-hover/lcd:opacity-100 transition-opacity">
                {formatRemaining(currentTime, duration)}
              </span>
            </div>

            {/* Right inline LCD actions */}
            <div className="hidden sm:flex items-center pr-1.5 gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => toggleFavorite(currentTrack)}
                title={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isFav
                    ? 'text-[var(--am-accent)]'
                    : 'text-[var(--am-text-tertiary)] hover:text-[var(--am-accent)]'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
              </button>
              <TrackMenu track={currentTrack} compact />
            </div>

            {/* Embedded Bottom Progress Scrubber (Exact Apple Music macOS Detail) */}
            <div
              onClick={handleScrub}
              className="absolute left-[42px] right-0 bottom-0 h-[5px] hover:h-[7px] transition-all cursor-pointer flex items-end bg-black/5 dark:bg-white/10"
              title="Cliquer pour avancer ou reculer"
            >
              <div
                className="h-[3px] group-hover/lcd:h-[4px] bg-[var(--am-text-secondary)] group-hover/lcd:bg-[var(--am-accent)] transition-colors"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="h-[40px] rounded-[7px] bg-[var(--am-lcd-bg)] border border-[var(--am-lcd-border)] flex items-center justify-center text-[var(--am-text-tertiary)]">
            <Music2 className="w-4 h-4 opacity-60" />
          </div>
        )}
      </div>

      {/* Right: Volume + Lyrics + Up Next Queue */}
      <div className="flex items-center gap-1.5 md:gap-2.5 shrink-0">
        {/* Volume */}
        <div className="hidden sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleMute}
            className="text-[var(--am-text-secondary)] hover:text-[var(--am-text)] cursor-pointer shrink-0"
            aria-label="Volume"
          >
            {effectiveVolume === 0 ? (
              <VolumeX className="w-4 h-4" />
            ) : effectiveVolume < 0.5 ? (
              <Volume1 className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={effectiveVolume}
            onChange={(e) => setVolume(parseFloat(e.target.value))}
            aria-label="Niveau sonore"
            className="am-slider w-[76px] md:w-[88px] min-w-0 shrink-0"
            style={{
              background: `linear-gradient(to right, var(--am-text-secondary) ${
                effectiveVolume * 100
              }%, var(--am-border-strong) ${effectiveVolume * 100}%)`,
              height: '4px',
              borderRadius: '999px',
            }}
          />
        </div>

        {/* Mode Mixage (AutoMix DJ) quick toggle */}
        <button
          type="button"
          onClick={toggleAutoMix}
          title={audioSettings.autoMix ? 'Mode Mixage DJ activé' : 'Activer le Mode Mixage DJ'}
          className={`p-2 rounded-lg transition-all cursor-pointer active:scale-90 ${
            audioSettings.autoMix
              ? 'text-white am-mix-glow'
              : 'text-[var(--am-text-secondary)] hover:text-[var(--am-text)] hover:bg-[var(--am-bg-hover)]'
          }`}
          style={
            audioSettings.autoMix
              ? { background: 'linear-gradient(135deg, #FA2D48 0%, #BF5AF2 100%)' }
              : undefined
          }
        >
          <InfinityIcon className="w-[17px] h-[17px]" />
        </button>

        {/* Lyrics / Full-screen toggle */}
        <button
          type="button"
          disabled={!currentTrack}
          onClick={() => {
            setLyricsOpen(true);
            setNowPlayingOpen(true);
          }}
          title="Paroles et vue plein écran"
          className="p-2 rounded-lg text-[var(--am-text-secondary)] hover:text-[var(--am-text)] hover:bg-[var(--am-bg-hover)] disabled:opacity-35 transition-colors cursor-pointer"
        >
          <MessageSquareQuote className="w-[17px] h-[17px]" />
        </button>

        {/* Up Next Queue Toggle */}
        <button
          type="button"
          onClick={() => setQueueOpen((v) => !v)}
          title="À suivre (File d'attente)"
          className={`p-2 rounded-lg transition-colors cursor-pointer ${
            queueOpen
              ? 'bg-[var(--am-accent)] text-white'
              : 'text-[var(--am-text-secondary)] hover:text-[var(--am-text)] hover:bg-[var(--am-bg-hover)]'
          }`}
        >
          <ListMusic className="w-[17px] h-[17px]" />
        </button>
      </div>
    </header>
  );
}
