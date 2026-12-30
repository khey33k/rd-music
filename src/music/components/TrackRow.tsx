import { useRef, useState } from 'react';
import {
  CheckCircle2,
  HardDrive,
  Heart,
  ListStart,
  Pause,
  Play,
  Server,
} from 'lucide-react';
import type { Track } from '../types/music';
import { useMusic } from '../context/MusicContext';
import { formatTime } from '../utils/format';
import { EqualizerBars } from './EqualizerBars';
import { TrackMenu } from './TrackMenu';
import { stripFeaturing } from '../services/metadataEnricher';

interface TrackRowProps {
  track: Track;
  index: number;
  contextQueue: Track[];
  showArtwork?: (boolean) | undefined;
  showAlbum?: (boolean) | undefined;
  zebra?: (boolean) | undefined;
  playlistId?: (string) | undefined;
}

export function TrackRow({
  track,
  index,
  contextQueue,
  showArtwork = true,
  showAlbum = true,
  zebra = true,
  playlistId,
}: TrackRowProps) {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    favoriteIds,
    offlineIds,
    toggleFavorite,
    addToQueueNext,
    navigate,
    allLibraryTracks,
  } = useMusic();

  // iOS Apple Music Swipe Actions: Swipe Right -> Lire ensuite | Swipe Left -> Favori
  const [swipeX, setSwipeX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number; locked: 'h' | 'v' | null } | null>(null);
  const didSwipeRef = useRef(false);

  const isCurrent = currentTrack?.id === track.id;
  const isFav = favoriteIds.has(track.id);
  const isOffline = offlineIds.has(track.id);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY, locked: null };
    didSwipeRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    const t = e.touches[0];
    if (!start || !t) return;

    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;

    if (!start.locked) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        start.locked = 'v';
        return;
      }
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.35) {
        start.locked = 'h';
        didSwipeRef.current = true;
        setIsSwiping(true);
      }
    }

    if (start.locked === 'h') {
      const clamped = Math.max(-108, Math.min(108, dx * 0.78));
      setSwipeX(clamped);
    }
  };

  const handleTouchEnd = () => {
    if (touchStartRef.current?.locked === 'h') {
      if (swipeX >= 62) {
        addToQueueNext(track);
      } else if (swipeX <= -62) {
        toggleFavorite(track);
      }
    }
    setSwipeX(0);
    setIsSwiping(false);
    touchStartRef.current = null;
  };

  return (
    <div className={`relative rounded-lg ${swipeX !== 0 ? 'overflow-hidden' : ''}`}>
      {/* Swipe Right Backdrop: Lire ensuite (Purple/Indigo) */}
      {swipeX > 4 && (
        <div
          className="absolute inset-y-0 left-0 flex items-center pl-4 text-white text-[12.5px] font-bold gap-1.5 rounded-l-lg"
          style={{
            width: `${Math.max(88, swipeX + 16)}px`,
            background: swipeX >= 62 ? '#5E5CE6' : 'rgba(94, 92, 230, 0.72)',
          }}
        >
          <ListStart className={`w-4 h-4 transition-transform ${swipeX >= 62 ? 'scale-115' : ''}`} />
          <span>Ensuite</span>
        </div>
      )}

      {/* Swipe Left Backdrop: Favori (Apple Music Red) */}
      {swipeX < -4 && (
        <div
          className="absolute inset-y-0 right-0 flex items-center justify-end pr-4 text-white text-[12.5px] font-bold gap-1.5 rounded-r-lg"
          style={{
            width: `${Math.max(88, Math.abs(swipeX) + 16)}px`,
            background: swipeX <= -62 ? '#FA2D48' : 'rgba(250, 45, 72, 0.72)',
          }}
        >
          <span>{isFav ? 'Retirer' : 'Favori'}</span>
          <Heart
            className={`w-4 h-4 transition-transform ${
              swipeX <= -62 ? 'scale-115' : ''
            } ${!isFav ? 'fill-white' : ''}`}
          />
        </div>
      )}

      {/* Foreground Track Row */}
      <div
        onClick={() => {
          if (didSwipeRef.current) {
            didSwipeRef.current = false;
            return;
          }
          playTrack(track, contextQueue);
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={{
          transform: swipeX !== 0 ? `translate3d(${swipeX}px, 0, 0)` : undefined,
          transition: isSwiping ? 'none' : 'transform 260ms cubic-bezier(0.32, 0.72, 0, 1)',
        }}
        className={`relative z-10 group flex items-center gap-3 px-2.5 md:px-3 py-2 rounded-lg cursor-pointer transition-colors duration-150 active:scale-[0.985] select-none ${
          isCurrent
            ? 'bg-[var(--am-accent-soft)]'
            : swipeX !== 0
            ? 'bg-[var(--am-bg)]'
            : zebra && index % 2 === 1
            ? 'bg-transparent md:bg-[var(--am-zebra)] hover:bg-[var(--am-bg-hover)]'
            : 'bg-transparent hover:bg-[var(--am-bg-hover)]'
        }`}
      >
        {/* Native iOS Hairline Divider between rows on mobile */}
        {!isCurrent && swipeX === 0 && (
          <span className="md:hidden pointer-events-none absolute bottom-0 left-[60px] right-2 h-px bg-[var(--am-border)] opacity-60" />
        )}

        {/* Index or Artwork */}
        {showArtwork ? (
          <div className="relative w-10 h-10 rounded-[6px] overflow-hidden shrink-0 shadow-xs bg-[var(--am-bg-subtle)]">
            <img
              src={track.artworkUrl}
              alt={track.title}
              loading="lazy"
              className="w-full h-full object-cover"
            />
            <div
              className={`absolute inset-0 flex items-center justify-center transition-opacity ${
                isCurrent
                  ? 'bg-black/45 opacity-100'
                  : 'bg-black/40 opacity-0 group-hover:opacity-100'
              }`}
            >
              {isCurrent ? (
                <EqualizerBars playing={isPlaying} color="#ffffff" size="sm" />
              ) : (
                <Play className="w-4 h-4 text-white fill-white ml-0.5" />
              )}
            </div>
          </div>
        ) : (
          <div className="w-7 flex items-center justify-center shrink-0 text-[13px] tabular-nums text-[var(--am-text-tertiary)]">
            {isCurrent ? (
              <EqualizerBars playing={isPlaying} color="var(--am-accent)" size="sm" />
            ) : (
              <>
                <span className="group-hover:hidden">{track.trackNumber || index + 1}</span>
                <span className="hidden group-hover:inline-flex text-[var(--am-accent)]">
                  {isCurrent && isPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  )}
                </span>
              </>
            )}
          </div>
        )}

        {/* Title & Artist */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`text-[14px] font-medium truncate ${
                isCurrent ? 'text-[var(--am-accent)]' : 'text-[var(--am-text)]'
              }`}
            >
              {track.title}
            </span>
            {track.explicit && (
              <span className="shrink-0 inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] bg-[var(--am-text-tertiary)]/25 text-[9px] font-bold text-[var(--am-text-secondary)]">
                E
              </span>
            )}
            {(track.source === 'subsonic' || track.source === 'jellyfin') && (
              <span
                title={`Streamé en intégralité depuis votre serveur (${track.audioFormat || track.audioQuality || 'Audio'})`}
                className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-violet-500/15 text-violet-500"
              >
                <Server className="w-2.5 h-2.5" />
                {track.audioQuality === 'Lossless' ? 'Lossless' : track.audioFormat || 'Serveur'}
              </span>
            )}
            {track.source === 'local' && (
              <span
                title="Fichier audio local"
                className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-500"
              >
                <HardDrive className="w-2.5 h-2.5" />
                Local
              </span>
            )}
            {isOffline && (
              <span title="Téléchargé hors-ligne" className="shrink-0 text-emerald-500">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate({
                section: 'artist_detail',
                artistName: stripFeaturing(track.artist) || track.artist,
              });
            }}
            className="text-[12.5px] text-[var(--am-text-secondary)] hover:underline truncate max-w-full block text-left"
          >
            {track.artist}
          </button>
        </div>

        {/* Album column (Desktop) */}
        {showAlbum && (
          <div className="hidden md:block w-[28%] min-w-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (track.albumId) {
                  navigate({ section: 'album_detail', albumId: track.albumId });
                } else if (track.album) {
                  const matchingTracks = allLibraryTracks
                    .filter((t) => t.album.toLowerCase() === track.album.toLowerCase())
                    .sort((a, b) => (a.trackNumber || 999) - (b.trackNumber || 999));
                  navigate({
                    section: 'album_detail',
                    albumId: `lib-album-${encodeURIComponent(track.album.toLowerCase())}`,
                    albumPreview: {
                      id: `lib-album-${encodeURIComponent(track.album.toLowerCase())}`,
                      title: track.album,
                      artist: track.artist,
                      artworkUrl: track.artworkUrl,
                      genre: track.genre,
                      releaseYear: track.releaseYear,
                      source: track.source,
                      trackCount: matchingTracks.length || 1,
                      tracks: matchingTracks.length > 0 ? matchingTracks : [track],
                    },
                  });
                }
              }}
              className="text-[13px] text-[var(--am-text-secondary)] truncate max-w-full block text-left hover:underline cursor-pointer"
            >
              {track.album}
            </button>
          </div>
        )}

        {/* Right actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorite(track);
            }}
            title={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${
              isFav
                ? 'text-[var(--am-accent)] opacity-100'
                : 'text-[var(--am-text-tertiary)] opacity-0 group-hover:opacity-100 hover:text-[var(--am-accent)]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
          </button>

          <span className="w-11 text-right text-[12.5px] tabular-nums text-[var(--am-text-tertiary)]">
            {track.duration > 0 ? formatTime(track.duration) : '—'}
          </span>

          <TrackMenu track={track} playlistId={playlistId} compact />
        </div>
      </div>
    </div>
  );
}
