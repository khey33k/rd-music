import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownCircle,
  Check,
  CheckCircle2,
  Disc3,
  Heart,
  ListEnd,
  ListPlus,
  ListStart,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  UserRound,
} from 'lucide-react';
import type { Track } from '../types/music';
import { useMusic } from '../context/MusicContext';
import { stripFeaturing } from '../services/metadataEnricher';

interface TrackMenuProps {
  track: Track;
  playlistId?: (string) | undefined;
  compact?: (boolean) | undefined;
  triggerClassName?: (string) | undefined;
}

export function TrackMenu({
  track,
  playlistId,
  compact = false,
  triggerClassName,
}: TrackMenuProps) {
  const [open, setOpen] = useState(false);
  const [showPlaylists, setShowPlaylists] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false,
  });
  const btnRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const {
    favoriteIds,
    toggleFavorite,
    addToQueueNext,
    addToQueueEnd,
    saveTrackToLibrary,
    isTrackInLibrary,
    playlists,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    createPlaylist,
    removeLocalTrack,
    removeTelegramTrack,
    offlineIds,
    downloadingIds,
    downloadTrackOffline,
    deleteOfflineTrack,
    setEditingTrack,
    setNowPlayingOpen,
    allLibraryTracks,
    cloudUser,
    navigate,
  } = useMusic();

  const updatePosition = () => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const menuWidth = 232;
    const estHeight = 330;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.max(12, Math.min(vw - menuWidth - 12, rect.right - menuWidth));
    const spaceBelow = vh - rect.bottom;
    const openUp = spaceBelow < estHeight && rect.top > spaceBelow;
    const top = openUp ? Math.max(12, rect.top - 8) : Math.min(vh - 12, rect.bottom + 6);
    setCoords({ top, left, openUp });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onOutside = (e: Event) => {
      const target = e.target as Node | null;
      if (
        target &&
        !btnRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setOpen(false);
        setShowPlaylists(false);
      }
    };
    const onScroll = () => {
      setOpen(false);
      setShowPlaylists(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setShowPlaylists(false);
      }
    };

    document.addEventListener('pointerdown', onOutside, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onOutside, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const isFav = favoriteIds.has(track.id);
  const inLib = isTrackInLibrary(track.id);
  const isOffline = offlineIds.has(track.id) || track.source === 'local';
  const isDownloading = downloadingIds.has(track.id);
  const canModifyTrack =
    track.source === 'local' ||
    (track.source === 'telegram' &&
      (!track.addedBy || !cloudUser || track.addedBy === cloudUser.id));

  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        ref={btnRef}
        type="button"
        onClick={() => {
          if (!open) updatePosition();
          setOpen((v) => !v);
          setShowPlaylists(false);
        }}
        title="Plus d'options"
        className={
          triggerClassName ||
          `flex items-center justify-center rounded-full transition-colors cursor-pointer ${
            compact ? 'w-7 h-7' : 'w-8 h-8'
          } hover:bg-[var(--am-bg-active)] text-[var(--am-accent)]`
        }
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              transform: coords.openUp ? 'translateY(-100%)' : undefined,
              color: 'var(--am-text)',
            }}
            className="am-glass-popover am-fade-scale z-[100] w-[232px] max-h-[75vh] overflow-y-auto rounded-2xl py-1.5 text-[13px] select-none shadow-2xl"
          >
          <button
            type="button"
            onClick={() => {
              addToQueueNext(track);
              setOpen(false);
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-[var(--am-bg-hover)] text-left"
          >
            <ListStart className="w-4 h-4 text-[var(--am-accent)]" />
            <span>Lire ensuite</span>
          </button>

          <button
            type="button"
            onClick={() => {
              addToQueueEnd(track);
              setOpen(false);
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-[var(--am-bg-hover)] text-left"
          >
            <ListEnd className="w-4 h-4 text-[var(--am-accent)]" />
            <span>Lire en dernier</span>
          </button>

          <div className="my-1 border-t border-[var(--am-border)]" />

          {!inLib && (
            <button
              type="button"
              onClick={() => {
                saveTrackToLibrary(track);
                setOpen(false);
              }}
              className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-[var(--am-bg-hover)] text-left"
            >
              <Plus className="w-4 h-4 text-[var(--am-accent)]" />
              <span>Ajouter à la bibliothèque</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              toggleFavorite(track);
              setOpen(false);
            }}
            className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-[var(--am-bg-hover)] text-left"
          >
            <Heart className={`w-4 h-4 text-[var(--am-accent)] ${isFav ? 'fill-current' : ''}`} />
            <span>{isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}</span>
          </button>

          {track.source !== 'local' && (
            <button
              type="button"
              onClick={() => {
                if (isOffline) deleteOfflineTrack(track.id);
                else downloadTrackOffline(track);
                setOpen(false);
              }}
              className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-[var(--am-bg-hover)] text-left"
            >
              {isDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin text-[var(--am-accent)]" />
              ) : isOffline ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <ArrowDownCircle className="w-4 h-4 text-[var(--am-accent)]" />
              )}
              <span>{isOffline ? 'Retirer du hors-ligne' : 'Télécharger hors-ligne'}</span>
            </button>
          )}

          {canModifyTrack && (
            <button
              type="button"
              onClick={() => {
                setEditingTrack(track);
                setOpen(false);
              }}
              className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-[var(--am-bg-hover)] text-left"
            >
              <Pencil className="w-4 h-4 text-[var(--am-text-secondary)]" />
              <span>Modifier les infos…</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowPlaylists((v) => !v)}
            className="w-full px-3 py-2 flex items-center justify-between hover:bg-[var(--am-bg-hover)] text-left"
          >
            <span className="flex items-center gap-2.5">
              <ListPlus className="w-4 h-4 text-[var(--am-accent)]" />
              <span>Ajouter à une playlist</span>
            </span>
            <span className="text-[11px] text-[var(--am-text-tertiary)]">{showPlaylists ? '▾' : '▸'}</span>
          </button>

          {showPlaylists && (
            <div className="mx-2 my-1 rounded-lg bg-[var(--am-bg-subtle)] p-1 max-h-40 overflow-y-auto">
              {playlists.map((pl) => {
                const already = pl.trackIds.includes(track.id);
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => {
                      addTrackToPlaylist(pl.id, track);
                      setOpen(false);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-md flex items-center justify-between text-[12px] hover:bg-[var(--am-bg-hover)] text-left"
                  >
                    <span className="truncate">{pl.name}</span>
                    {already && <Check className="w-3.5 h-3.5 text-[var(--am-accent)] shrink-0" />}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  createPlaylist(`Mix ${track.artist}`, '', track);
                  setOpen(false);
                }}
                className="w-full px-2.5 py-1.5 rounded-md flex items-center gap-1.5 text-[12px] text-[var(--am-accent)] hover:bg-[var(--am-bg-hover)] font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nouvelle playlist…</span>
              </button>
            </div>
          )}

          {(track.albumId || track.album || track.artist) && (
            <>
              <div className="my-1 border-t border-[var(--am-border)]" />
              {(track.albumId || track.album) && (
                <button
                  type="button"
                  onClick={() => {
                    setNowPlayingOpen(false);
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
                          artist: stripFeaturing(track.artist) || track.artist,
                          artworkUrl: track.artworkUrl,
                          genre: track.genre,
                          releaseYear: track.releaseYear,
                          source: track.source,
                          trackCount: matchingTracks.length || 1,
                          tracks: matchingTracks.length > 0 ? matchingTracks : [track],
                        },
                      });
                    }
                    setOpen(false);
                  }}
                  className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-[var(--am-bg-hover)] text-left"
                >
                  <Disc3 className="w-4 h-4 text-[var(--am-text-secondary)]" />
                  <span>Afficher l’album</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setNowPlayingOpen(false);
                  navigate({
                    section: 'artist_detail',
                    artistName: stripFeaturing(track.artist) || track.artist,
                  });
                  setOpen(false);
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-[var(--am-bg-hover)] text-left"
              >
                <UserRound className="w-4 h-4 text-[var(--am-text-secondary)]" />
                <span>Afficher l’artiste</span>
              </button>
            </>
          )}

          {playlistId && (
            <>
              <div className="my-1 border-t border-[var(--am-border)]" />
              <button
                type="button"
                onClick={() => {
                  removeTrackFromPlaylist(playlistId, track.id);
                  setOpen(false);
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-red-500/10 text-red-500 text-left"
              >
                <Trash2 className="w-4 h-4" />
                <span>Retirer de la playlist</span>
              </button>
            </>
          )}

          {canModifyTrack && (
            <>
              <div className="my-1 border-t border-[var(--am-border)]" />
              <button
                type="button"
                onClick={() => {
                  if (track.source === 'local') removeLocalTrack(track.id);
                  else removeTelegramTrack(track.id);
                  setOpen(false);
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-red-500/10 text-red-500 text-left"
              >
                <Trash2 className="w-4 h-4" />
                <span>Supprimer de la bibliothèque</span>
              </button>
            </>
          )}
          </div>,
          document.body
        )}
    </div>
  );
}
