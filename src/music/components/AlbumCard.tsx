import { Play } from 'lucide-react';
import type { Album } from '../types/music';
import { useMusic } from '../context/MusicContext';
import { fetchServerAlbumTracks } from '../services/mediaServerApi';

interface AlbumCardProps {
  album: Album;
  onPlayAlbum?: ((album: Album) => void) | undefined;
}

export function AlbumCard({ album, onPlayAlbum }: AlbumCardProps) {
  const { navigate, playQueue, showToast, mediaServerConfig } = useMusic();

  const handleOpen = () => {
    navigate({ section: 'album_detail', albumId: album.id, albumPreview: album });
  };

  const handleQuickPlay = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onPlayAlbum) {
      onPlayAlbum(album);
      return;
    }
    if (album.tracks && album.tracks.length > 0) {
      playQueue(album.tracks, 0);
      return;
    }
    if (album.source === 'subsonic' || album.source === 'jellyfin') {
      try {
        const { tracks } = await fetchServerAlbumTracks(mediaServerConfig, album.id);
        if (tracks.length > 0) {
          playQueue(tracks, 0);
        } else {
          showToast('Aucun morceau trouvé dans cet album');
        }
      } catch {
        showToast("Impossible de charger l'album depuis votre serveur");
      }
      return;
    }
  };

  return (
    <div
      onClick={handleOpen}
      className="group cursor-pointer select-none flex flex-col active:scale-[0.96] transition-transform duration-150"
    >
      <div
        className="relative aspect-square w-full rounded-[10px] overflow-hidden bg-[var(--am-bg-subtle)] transition-transform duration-300 group-hover:scale-[1.015]"
        style={{ boxShadow: '0 4px 16px rgba(0,0,0,0.09)' }}
      >
        <img
          src={album.artworkUrl}
          alt={album.title}
          loading="lazy"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/15 transition-colors" />
        <button
          type="button"
          onClick={handleQuickPlay}
          title={`Lire ${album.title}`}
          className="absolute bottom-2.5 left-2.5 w-9 h-9 rounded-full bg-white/85 dark:bg-black/65 backdrop-blur-md text-[var(--am-accent)] flex items-center justify-center opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all shadow-md hover:scale-105"
        >
          <Play className="w-4 h-4 fill-current ml-0.5" />
        </button>
      </div>

      <div className="mt-2 min-w-0">
        <div className="flex items-center gap-1 min-w-0">
          <p className="text-[13.5px] font-medium text-[var(--am-text)] truncate leading-snug">
            {album.title}
          </p>
          {album.explicit && (
            <span className="shrink-0 inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] bg-[var(--am-text-tertiary)]/25 text-[9px] font-bold text-[var(--am-text-secondary)]">
              E
            </span>
          )}
        </div>
        <p className="text-[12.5px] text-[var(--am-text-secondary)] truncate leading-snug">
          {album.artist}
        </p>
      </div>
    </div>
  );
}
