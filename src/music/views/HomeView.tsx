import { useMemo } from 'react';
import { Music2, Play, Settings2, Sparkles, Trophy } from 'lucide-react';
import type { Track } from '../types/music';
import { useMusic } from '../context/MusicContext';
import { AlbumCard } from '../components/AlbumCard';
import { TrackRow } from '../components/TrackRow';
import { groupTracksIntoAlbums, groupTracksIntoArtists } from './LibraryViews';

export function HomeView() {
  const {
    playQueue,
    recentlyPlayed,
    allLibraryTracks,
    favoriteIds,
    listeningStats,
    navigate,
    showToast,
  } = useMusic();

  const recentPersonal = useMemo(
    () => recentlyPlayed.filter((t) => t.source !== 'itunes'),
    [recentlyPlayed]
  );

  const libraryAlbums = useMemo(
    () => groupTracksIntoAlbums(allLibraryTracks),
    [allLibraryTracks]
  );

  const libraryArtists = useMemo(
    () => groupTracksIntoArtists(allLibraryTracks),
    [allLibraryTracks]
  );

  const personalMixCards = useMemo(() => {
    if (allLibraryTracks.length === 0) return [];

    const favTracks = allLibraryTracks.filter((t) => favoriteIds.has(t.id));
    const mostPlayed = [...allLibraryTracks]
      .filter((t) => (listeningStats.trackPlays[t.id] || 0) > 0)
      .sort(
        (a, b) => (listeningStats.trackPlays[b.id] || 0) - (listeningStats.trackPlays[a.id] || 0)
      );
    const unplayed = allLibraryTracks.filter((t) => !(listeningStats.trackPlays[t.id] || 0));

    const artistSample = (list: Track[]) => {
      const names = Array.from(new Set(list.map((t) => t.artist))).slice(0, 4);
      return names.join(', ');
    };

    const mixStation = allLibraryTracks;
    const mixFavs =
      favTracks.length >= 2
        ? favTracks
        : mostPlayed.length >= 2
        ? mostPlayed
        : allLibraryTracks.slice(0, 30);
    const mixTop = mostPlayed.length >= 2 ? mostPlayed : allLibraryTracks.slice(0, 40);
    const mixRediscover = unplayed.length >= 4 ? unplayed : allLibraryTracks;

    return [
      {
        id: 'pm-station',
        eyebrow: `VOTRE BIBLIOTHÈQUE • ${allLibraryTracks.length} TITRES`,
        title: 'Ma Station',
        subtitle: artistSample(mixStation),
        artwork: mixStation[0]?.artworkUrl,
        gradient: 'linear-gradient(155deg, #FA233B 0%, #C71546 55%, #1E1B4B 100%)',
        tracks: mixStation,
        shuffled: true,
      },
      {
        id: 'pm-favs',
        eyebrow: favTracks.length > 0 ? `${favTracks.length} FAVORIS` : 'SÉLECTION PERSO',
        title: 'Mix Favoris',
        subtitle: artistSample(mixFavs),
        artwork: mixFavs[0]?.artworkUrl,
        gradient: 'linear-gradient(155deg, #5E5CE6 0%, #BF5AF2 55%, #1C1C1E 100%)',
        tracks: mixFavs,
        shuffled: true,
      },
      {
        id: 'pm-replay',
        eyebrow: 'REPLAY • LES PLUS ÉCOUTÉS',
        title: 'Mix Replay',
        subtitle: artistSample(mixTop),
        artwork: mixTop[0]?.artworkUrl,
        gradient: 'linear-gradient(155deg, #FF9F0A 0%, #FA233B 58%, #3B0764 100%)',
        tracks: mixTop,
        shuffled: false,
      },
      {
        id: 'pm-rediscover',
        eyebrow: 'REDÉCOUVERTE',
        title: 'Pépites cachées',
        subtitle: artistSample(mixRediscover),
        artwork: mixRediscover[Math.min(2, mixRediscover.length - 1)]?.artworkUrl,
        gradient: 'linear-gradient(155deg, #0A84FF 0%, #00C7BE 55%, #0F172A 100%)',
        tracks: mixRediscover,
        shuffled: true,
      },
    ];
  }, [allLibraryTracks, favoriteIds, listeningStats.trackPlays]);

  const latestTracks = allLibraryTracks.slice(0, 8);

  return (
    <div className="px-5 md:px-10 pb-24 pt-3 md:pt-4 max-w-[1440px] mx-auto space-y-8 md:space-y-10">
      {/* Page Title */}
      <header className="md:border-b md:border-[var(--am-border)] pb-1 md:pb-3 flex items-end justify-between">
        <h1 className="text-[34px] md:text-[36px] font-bold tracking-[-0.03em] text-[var(--am-text)] leading-none md:leading-normal">
          Accueil
        </h1>
        {allLibraryTracks.length > 0 && (
          <button
            type="button"
            onClick={() => navigate({ section: 'replay' })}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--am-accent)] hover:underline cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5" />
            Replay
          </button>
        )}
      </header>

      {/* Empty Library State */}
      {allLibraryTracks.length === 0 ? (
        <section className="py-16 flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-[var(--am-bg-subtle)] border border-[var(--am-border)] flex items-center justify-center text-[var(--am-accent)]">
            <Music2 className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-[20px] font-bold">Votre bibliothèque est vide</h2>
            <p className="text-[14px] text-[var(--am-text-secondary)] leading-relaxed">
              Connectez votre source musicale ou importez une sauvegarde dans les réglages pour retrouver tous vos morceaux ici.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate({ section: 'telegram' })}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] text-white text-[14px] font-semibold cursor-pointer active:scale-95 transition-transform"
          >
            <Settings2 className="w-4 h-4" />
            Configurer ma bibliothèque
          </button>
        </section>
      ) : (
        <>
          {/* Section 1: Apple Music Tall Editorial Cards (100% from your own library) */}
          <section>
            <div className="flex items-center justify-between mb-3.5">
              <h2 className="text-[21px] md:text-[20px] font-bold tracking-[-0.02em]">
                Sélection pour vous
              </h2>
            </div>

            <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3.5 -mx-5 px-5 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 xl:grid-cols-4 sm:gap-5">
              {personalMixCards.map((mix) => (
                <div
                  key={mix.id}
                  onClick={() => {
                    playQueue(mix.tracks, 0, mix.shuffled);
                    showToast(`Lecture : ${mix.title}`);
                  }}
                  className="group relative rounded-[14px] overflow-hidden cursor-pointer shrink-0 w-[74vw] sm:w-auto snap-start aspect-[4/4.5] flex flex-col justify-between p-5 text-white transition-transform duration-300 hover:scale-[1.015] active:scale-[0.97]"
                  style={{
                    background: mix.gradient,
                    boxShadow: 'var(--am-shadow-card)',
                  }}
                >
                  {mix.artwork && (
                    <img
                      src={mix.artwork}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover opacity-55 mix-blend-luminosity group-hover:scale-105 transition-transform duration-500"
                    />
                  )}
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0.15) 45%, rgba(0,0,0,0.74) 100%)',
                    }}
                  />

                  <div className="relative z-10 flex items-center justify-between">
                    <span className="text-[10.5px] font-bold tracking-[0.08em] uppercase text-white/85">
                      {mix.eyebrow}
                    </span>
                    <Sparkles className="w-4 h-4 text-white/75" />
                  </div>

                  <div className="relative z-10 space-y-1.5">
                    <h3 className="text-[23px] font-bold tracking-[-0.025em] leading-tight">
                      {mix.title}
                    </h3>
                    <p className="text-[12.5px] text-white/80 line-clamp-2 leading-snug">
                      {mix.subtitle}
                    </p>
                    <div className="pt-2">
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/20 backdrop-blur-md text-[12px] font-semibold group-hover:bg-white/30 transition-colors">
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Écouter
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Recently Played */}
          {recentPersonal.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[20px] font-bold tracking-[-0.02em]">Écoutés récemment</h2>
              </div>
              <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-4 -mx-5 px-5 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 sm:gap-5">
                {recentPersonal.slice(0, 6).map((track) => (
                  <div
                    key={track.id}
                    onClick={() =>
                      playQueue(
                        recentPersonal,
                        recentPersonal.findIndex((t) => t.id === track.id)
                      )
                    }
                    className="group cursor-pointer select-none shrink-0 w-[38vw] sm:w-auto snap-start"
                  >
                    <div className="relative aspect-square rounded-[10px] overflow-hidden bg-[var(--am-bg-subtle)] shadow-sm">
                      <img
                        src={track.artworkUrl}
                        alt={track.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
                      <span className="absolute bottom-2.5 left-2.5 w-9 h-9 rounded-full bg-white/85 dark:bg-black/65 backdrop-blur-md text-[var(--am-accent)] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-md">
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </span>
                    </div>
                    <p className="mt-2 text-[13.5px] font-medium truncate">{track.title}</p>
                    <p className="text-[12.5px] text-[var(--am-text-secondary)] truncate">
                      {track.artist}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Albums from your library */}
          {libraryAlbums.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[20px] font-bold tracking-[-0.02em]">Albums</h2>
                <button
                  type="button"
                  onClick={() => navigate({ section: 'albums' })}
                  className="text-[13.5px] font-medium text-[var(--am-accent)] hover:underline cursor-pointer"
                >
                  Tout voir
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
                {libraryAlbums.slice(0, 12).map((album) => (
                  <AlbumCard
                    key={album.id}
                    album={album}
                    onPlayAlbum={(a) => a.tracks && playQueue(a.tracks, 0)}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Top Artists Circles */}
          {libraryArtists.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[20px] font-bold tracking-[-0.02em]">Artistes</h2>
                <button
                  type="button"
                  onClick={() => navigate({ section: 'artists' })}
                  className="text-[13.5px] font-medium text-[var(--am-accent)] hover:underline cursor-pointer"
                >
                  Tout voir
                </button>
              </div>
              <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-4 -mx-5 px-5 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 sm:gap-5">
                {libraryArtists.slice(0, 6).map((artist) => (
                  <div
                    key={artist.name}
                    onClick={() => navigate({ section: 'artist_detail', artistName: artist.name })}
                    className="group cursor-pointer flex flex-col items-center text-center shrink-0 w-[28vw] sm:w-auto snap-start"
                  >
                    <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden shadow-md bg-[var(--am-bg-subtle)] group-hover:scale-[1.03] transition-transform">
                      <img
                        src={artist.artworkUrl}
                        alt={artist.name}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <p className="mt-2 text-[13.5px] font-semibold truncate max-w-full">
                      {artist.name}
                    </p>
                    <p className="text-[11.5px] text-[var(--am-text-tertiary)]">
                      {artist.count} titre{artist.count > 1 ? 's' : ''}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Latest Tracks */}
          {latestTracks.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[20px] font-bold tracking-[-0.02em]">Ajouts récents</h2>
                <button
                  type="button"
                  onClick={() => navigate({ section: 'songs' })}
                  className="text-[13.5px] font-medium text-[var(--am-accent)] hover:underline cursor-pointer"
                >
                  Tout afficher
                </button>
              </div>
              <div className="space-y-0.5">
                {latestTracks.map((track, idx) => (
                  <TrackRow key={track.id} track={track} index={idx} contextQueue={allLibraryTracks} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
