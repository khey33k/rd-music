import { useMemo, useState } from 'react';
import { Play, Radio as RadioIcon, Settings2 } from 'lucide-react';
import type { Track } from '../types/music';
import { useMusic } from '../context/MusicContext';
import { EqualizerBars } from '../components/EqualizerBars';
import { groupTracksIntoArtists } from './LibraryViews';
import { stripFeaturing } from '../services/metadataEnricher';

interface PersonalStation {
  id: string;
  badge: string;
  subtitle: string;
  title: string;
  description: string;
  gradient: string;
  tracks: Track[];
  artwork?: (string) | undefined;
}

const ARTIST_GRADIENTS = [
  'linear-gradient(145deg, #FA2D48 0%, #9F1239 55%, #18181B 100%)',
  'linear-gradient(145deg, #5E5CE6 0%, #3730A3 55%, #0F172A 100%)',
  'linear-gradient(145deg, #0A84FF 0%, #0369A1 55%, #0C1222 100%)',
  'linear-gradient(145deg, #FF9F0A 0%, #C2410C 55%, #1C1917 100%)',
  'linear-gradient(145deg, #30D158 0%, #047857 55%, #091510 100%)',
  'linear-gradient(145deg, #BF5AF2 0%, #7E22CE 55%, #1E102E 100%)',
];

export function RadioView() {
  const {
    allLibraryTracks,
    favoriteIds,
    listeningStats,
    playQueue,
    showToast,
    isPlaying,
    navigate,
  } = useMusic();
  const [activeStationId, setActiveStationId] = useState<string | null>(null);

  const stations = useMemo<PersonalStation[]>(() => {
    if (allLibraryTracks.length === 0) return [];
    const favs = allLibraryTracks.filter((t) => favoriteIds.has(t.id));
    const topPlayed = [...allLibraryTracks]
      .filter((t) => (listeningStats.trackPlays[t.id] || 0) > 0)
      .sort(
        (a, b) => (listeningStats.trackPlays[b.id] || 0) - (listeningStats.trackPlays[a.id] || 0)
      );
    const unplayed = allLibraryTracks.filter((t) => !(listeningStats.trackPlays[t.id] || 0));

    const list: PersonalStation[] = [
      {
        id: 'station-all',
        badge: 'EN DIRECT',
        subtitle: `${allLibraryTracks.length} MORCEAUX • LECTURE CONTINUE`,
        title: 'Ma Station',
        description: 'Toute votre bibliothèque en mix aléatoire non-stop.',
        gradient: 'linear-gradient(135deg, #FA233B 0%, #D91E48 55%, #2B0914 100%)',
        tracks: allLibraryTracks,
      },
      {
        id: 'station-favs',
        badge: 'FAVORIS',
        subtitle: favs.length > 0 ? `${favs.length} COUPS DE CŒUR` : 'SÉLECTION',
        title: 'Radio Favoris',
        description:
          favs.length > 0
            ? 'Uniquement vos morceaux favoris en boucle.'
            : 'Ajoutez des cœurs pour personnaliser cette station.',
        gradient: 'linear-gradient(135deg, #0A84FF 0%, #5E5CE6 60%, #172554 100%)',
        tracks: favs.length > 0 ? favs : allLibraryTracks,
      },
      {
        id: 'station-replay',
        badge: 'REPLAY',
        subtitle: 'VOS INCONTOURNABLES',
        title: 'Radio Replay',
        description: 'Vos titres les plus écoutés mélangés sans interruption.',
        gradient: 'linear-gradient(135deg, #FF9F0A 0%, #FA2D48 60%, #3B0764 100%)',
        tracks: topPlayed.length >= 3 ? topPlayed : allLibraryTracks,
      },
      {
        id: 'station-rediscover',
        badge: 'DÉCOUVERTE',
        subtitle: 'PÉPITES OUBLIÉES',
        title: 'Redécouverte',
        description: 'Des titres de votre bibliothèque que vous n’avez pas encore lancés.',
        gradient: 'linear-gradient(135deg, #00C7BE 0%, #0A84FF 60%, #0F172A 100%)',
        tracks: unplayed.length >= 3 ? unplayed : allLibraryTracks,
      },
    ];

    return list;
  }, [allLibraryTracks, favoriteIds, listeningStats.trackPlays]);

  const artistStations = useMemo(
    () =>
      groupTracksIntoArtists(allLibraryTracks)
        .filter((a) => a.count >= 2)
        .slice(0, 6)
        .map((a) => ({
          ...a,
          tracks: allLibraryTracks.filter((t) => {
            const target = a.name.toLowerCase();
            return t.artist.toLowerCase() === target || stripFeaturing(t.artist).toLowerCase() === target;
          }),
        })),
    [allLibraryTracks]
  );

  const launchStation = (stationId: string, title: string, tracks: Track[]) => {
    if (tracks.length === 0) {
      showToast('Aucun morceau dans votre bibliothèque');
      return;
    }
    setActiveStationId(stationId);
    playQueue(tracks, 0, true);
    showToast(`Station lancée : ${title}`);
  };

  return (
    <div className="px-5 md:px-10 pb-24 pt-3 md:pt-4 max-w-[1440px] mx-auto space-y-8">
      <header className="md:border-b md:border-[var(--am-border)] pb-2 md:pb-3">
        <h1 className="text-[34px] md:text-[36px] font-bold tracking-[-0.03em] leading-none md:leading-normal">
          Radio
        </h1>
      </header>

      {stations.length === 0 ? (
        <div className="py-16 flex flex-col items-center text-center max-w-md mx-auto space-y-4">
          <RadioIcon className="w-10 h-10 text-[var(--am-text-tertiary)]" />
          <p className="text-[16px] font-semibold">Aucune station disponible</p>
          <p className="text-[13.5px] text-[var(--am-text-secondary)]">
            Synchronisez vos morceaux pour générer automatiquement vos stations personnalisées.
          </p>
          <button
            type="button"
            onClick={() => navigate({ section: 'telegram' })}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--am-accent)] text-white text-[13.5px] font-semibold cursor-pointer"
          >
            <Settings2 className="w-4 h-4" />
            Configurer ma bibliothèque
          </button>
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {stations.map((station) => {
              const isActive = activeStationId === station.id;
              return (
                <div
                  key={station.id}
                  onClick={() => launchStation(station.id, station.title, station.tracks)}
                  className="group relative rounded-[16px] overflow-hidden p-6 text-white cursor-pointer flex flex-col justify-between min-h-[220px] transition-transform duration-300 hover:scale-[1.015] active:scale-[0.98]"
                  style={{
                    background: station.gradient,
                    boxShadow: 'var(--am-shadow-card)',
                  }}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-[10.5px] font-bold tracking-[0.07em] uppercase">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        {station.badge}
                      </span>
                      <p className="mt-2 text-[11px] font-semibold tracking-[0.06em] uppercase text-white/75">
                        {station.subtitle}
                      </p>
                    </div>
                    <div className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md flex items-center justify-center">
                      {isActive && isPlaying ? (
                        <EqualizerBars playing color="#ffffff" size="md" />
                      ) : (
                        <RadioIcon className="w-5 h-5 text-white" />
                      )}
                    </div>
                  </div>

                  <div className="mt-7 space-y-2">
                    <h2 className="text-[24px] font-bold tracking-[-0.025em] leading-none">
                      {station.title}
                    </h2>
                    <p className="text-[13px] text-white/80 leading-snug">{station.description}</p>
                    <div className="pt-2">
                      <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/22 backdrop-blur-md text-[12.5px] font-semibold group-hover:bg-white/32 transition-colors">
                        <Play className="w-3.5 h-3.5 fill-current" />
                        {isActive ? 'En cours' : 'Écouter'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>

          {artistStations.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-[20px] font-bold tracking-[-0.02em]">Stations par artiste</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {artistStations.map((artist, idx) => {
                  const id = `artist-station-${artist.name}`;
                  const isActive = activeStationId === id;
                  return (
                    <div
                      key={artist.name}
                      onClick={() => launchStation(id, `Radio ${artist.name}`, artist.tracks)}
                      className="group relative rounded-[14px] overflow-hidden aspect-square p-4 text-white cursor-pointer flex flex-col justify-between transition-transform duration-200 hover:scale-[1.02] active:scale-[0.97]"
                      style={{ background: ARTIST_GRADIENTS[idx % ARTIST_GRADIENTS.length] }}
                    >
                      {artist.artworkUrl && (
                        <img
                          src={artist.artworkUrl}
                          alt={artist.name}
                          loading="lazy"
                          className="absolute inset-0 w-full h-full object-cover opacity-50 group-hover:scale-105 transition-transform duration-500"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/10" />
                      <div className="relative z-10 flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-sm">
                          Radio
                        </span>
                        {isActive && isPlaying && <EqualizerBars playing color="#ffffff" size="sm" />}
                      </div>
                      <div className="relative z-10">
                        <p className="text-[15px] font-bold leading-tight truncate">{artist.name}</p>
                        <p className="text-[11.5px] text-white/75">
                          {artist.tracks.length} titres
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
