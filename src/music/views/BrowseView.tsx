import { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { AlbumCard } from '../components/AlbumCard';
import { EqualizerBars } from '../components/EqualizerBars';
import { TrackMenu } from '../components/TrackMenu';
import { groupTracksIntoAlbums } from './LibraryViews';

export function BrowseView() {
  const { allLibraryTracks, currentTrack, isPlaying, playTrack, playQueue, showToast } = useMusic();
  const [selectedGenre, setSelectedGenre] = useState<string>('Tous');

  const genres = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of allLibraryTracks) {
      const g = (t.genre || '').trim();
      if (g && g.toLowerCase() !== 'audio' && g.toLowerCase() !== 'musique') {
        counts.set(g, (counts.get(g) || 0) + 1);
      }
    }
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([g]) => g);
    return ['Tous', ...sorted];
  }, [allLibraryTracks]);

  const filteredTracks = useMemo(() => {
    if (selectedGenre === 'Tous') return allLibraryTracks;
    return allLibraryTracks.filter((t) => (t.genre || '').trim() === selectedGenre);
  }, [allLibraryTracks, selectedGenre]);

  const filteredAlbums = useMemo(
    () => groupTracksIntoAlbums(filteredTracks),
    [filteredTracks]
  );

  const spotlightAlbums = useMemo(
    () => groupTracksIntoAlbums(allLibraryTracks).slice(0, 2),
    [allLibraryTracks]
  );

  return (
    <div className="px-5 md:px-10 pb-24 pt-3 md:pt-4 max-w-[1440px] mx-auto space-y-9">
      <header className="md:border-b md:border-[var(--am-border)] pb-2 md:pb-3">
        <h1 className="text-[34px] md:text-[36px] font-bold tracking-[-0.03em] leading-none md:leading-normal">
          Nouveau
        </h1>
      </header>

      {/* Spotlight Hero Cards from your latest albums */}
      {spotlightAlbums.length > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {spotlightAlbums.map((album, idx) => (
            <div
              key={album.id}
              onClick={() => {
                if (album.tracks && album.tracks.length > 0) {
                  playQueue(album.tracks, 0);
                  showToast(`Lecture : ${album.title}`);
                }
              }}
              className="group cursor-pointer select-none"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--am-text-tertiary)] mb-0.5">
                {idx === 0 ? 'DERNIER ALBUM AJOUTÉ' : 'À ÉCOUTER MAINTENANT'}
              </p>
              <h2 className="text-[20px] font-semibold tracking-[-0.015em] leading-snug truncate">
                {album.title}
              </h2>
              <p className="text-[14px] text-[var(--am-text-secondary)] mb-3 truncate">
                {album.artist}
              </p>
              <div
                className="relative h-[210px] sm:h-[240px] rounded-[12px] overflow-hidden flex items-end p-5"
                style={{
                  background:
                    idx === 0
                      ? 'linear-gradient(135deg, #18181B 0%, #3F3F46 45%, #B45309 100%)'
                      : 'linear-gradient(135deg, #7F1D1D 0%, #FA233B 55%, #18181B 100%)',
                  boxShadow: 'var(--am-shadow-card)',
                }}
              >
                {album.artworkUrl && (
                  <img
                    src={album.artworkUrl}
                    alt={album.title}
                    className="absolute right-6 top-1/2 -translate-y-1/2 w-36 h-36 sm:w-44 sm:h-44 rounded-xl object-cover shadow-2xl group-hover:scale-105 transition-transform duration-500"
                  />
                )}
                <div className="relative z-10 max-w-[55%]">
                  <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/20 backdrop-blur-md text-white text-[13px] font-semibold group-hover:bg-white/30 transition-colors">
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Écouter maintenant
                  </span>
                </div>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Genre Pills (extracted from your actual tracks) */}
      {genres.length > 1 && (
        <section>
          <div className="flex flex-wrap items-center gap-2 pb-1">
            {genres.map((genre) => {
              const active = genre === selectedGenre;
              return (
                <button
                  key={genre}
                  type="button"
                  onClick={() => setSelectedGenre(genre)}
                  className={`px-4 py-1.5 rounded-full text-[13px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--am-accent)] text-white shadow-xs'
                      : 'bg-[var(--am-bg-subtle)] text-[var(--am-text-secondary)] hover:text-[var(--am-text)] hover:bg-[var(--am-bg-hover)]'
                  }`}
                >
                  {genre}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Latest Tracks Chart (Apple Music 3-column compact numbered layout) */}
      {filteredTracks.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[20px] font-bold tracking-[-0.02em]">
              Derniers morceaux{selectedGenre !== 'Tous' ? ` — ${selectedGenre}` : ''}
            </h2>
            <button
              type="button"
              onClick={() => playQueue(filteredTracks, 0)}
              className="text-[13.5px] font-medium text-[var(--am-accent)] hover:underline cursor-pointer"
            >
              Tout lire
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-1">
            {filteredTracks.slice(0, 12).map((track, idx) => {
              const isCurrent = currentTrack?.id === track.id;
              return (
                <div
                  key={track.id}
                  onClick={() => playTrack(track, filteredTracks)}
                  className={`group flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-colors border-b border-[var(--am-border)]/60 ${
                    isCurrent ? 'bg-[var(--am-accent-soft)]' : 'hover:bg-[var(--am-bg-hover)]'
                  }`}
                >
                  <div className="relative w-12 h-12 rounded-[7px] overflow-hidden shrink-0 bg-[var(--am-bg-subtle)]">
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
                          : 'bg-black/35 opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {isCurrent ? (
                        <EqualizerBars playing={isPlaying} color="#ffffff" size="sm" />
                      ) : (
                        <Play className="w-4 h-4 text-white fill-white ml-0.5" />
                      )}
                    </div>
                  </div>
                  <span className="w-5 text-center text-[14px] font-bold tabular-nums text-[var(--am-text-secondary)]">
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[13.5px] font-medium truncate ${
                        isCurrent ? 'text-[var(--am-accent)]' : 'text-[var(--am-text)]'
                      }`}
                    >
                      {track.title}
                    </p>
                    <p className="text-[12px] text-[var(--am-text-secondary)] truncate">
                      {track.artist}
                    </p>
                  </div>
                  <TrackMenu track={track} compact />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Albums Grid */}
      {filteredAlbums.length > 0 && (
        <section>
          <h2 className="text-[20px] font-bold tracking-[-0.02em] mb-4">
            Albums{selectedGenre !== 'Tous' ? ` — ${selectedGenre}` : ''}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
            {filteredAlbums.slice(0, 18).map((album) => (
              <AlbumCard
                key={album.id}
                album={album}
                onPlayAlbum={(a) => a.tracks && playQueue(a.tracks, 0)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
