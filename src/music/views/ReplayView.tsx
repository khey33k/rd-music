import { useMemo } from 'react';
import { Clock, Disc3, Flame, HardDriveDownload, Play, Shuffle, Sparkles, Trophy } from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { TrackRow } from '../components/TrackRow';
import { AlbumCard } from '../components/AlbumCard';
import { groupTracksIntoAlbums } from './LibraryViews';
import { stripFeaturing } from '../services/metadataEnricher';

export function ReplayView() {
  const {
    listeningStats,
    allLibraryTracks,
    recentlyPlayed,
    offlineIds,
    playQueue,
    navigate,
  } = useMusic();

  const knownTracksMap = useMemo(() => {
    const map = new Map(allLibraryTracks.map((t) => [t.id, t]));
    for (const t of recentlyPlayed) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
    return map;
  }, [allLibraryTracks, recentlyPlayed]);

  const topTracks = useMemo(() => {
    return Object.entries(listeningStats.trackPlays)
      .map(([id, plays]) => ({ track: knownTracksMap.get(id), plays }))
      .filter((x): x is { track: NonNullable<typeof x.track>; plays: number } => Boolean(x.track))
      .sort((a, b) => b.plays - a.plays)
      .slice(0, 15);
  }, [listeningStats.trackPlays, knownTracksMap]);

  const topArtists = useMemo(() => {
    const artByArtist = new Map<string, string>();
    for (const t of knownTracksMap.values()) {
      const a = stripFeaturing(t.artist) || t.artist;
      if (!artByArtist.has(a)) artByArtist.set(a, t.artworkUrl);
    }
    return Object.entries(listeningStats.artistPlays)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, plays]) => ({
        name,
        plays,
        artworkUrl: artByArtist.get(name) || '',
      }));
  }, [listeningStats.artistPlays, knownTracksMap]);

  const topAlbums = useMemo(
    () => groupTracksIntoAlbums(topTracks.map((t) => t.track)).slice(0, 5),
    [topTracks]
  );

  const totalMinutes = Math.max(
    Math.round(listeningStats.totalSeconds / 60),
    listeningStats.totalPlays > 0 ? 1 : 0
  );
  const uniqueArtistsCount = Object.keys(listeningStats.artistPlays).length;

  return (
    <div className="px-5 md:px-10 pb-24 pt-3 md:pt-4 max-w-[1440px] mx-auto space-y-9">
      {/* Apple Music Replay Hero */}
      <section
        className="relative rounded-[20px] overflow-hidden p-6 md:p-9 text-white"
        style={{
          background:
            'linear-gradient(135deg, #FA233B 0%, #C71546 42%, #5E5CE6 100%)',
          boxShadow: 'var(--am-shadow-card)',
        }}
      >
        <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-[11px] font-bold uppercase tracking-[0.08em]">
              <Trophy className="w-3.5 h-3.5" />
              Replay • Vos Statistiques
            </div>
            <h1 className="text-[32px] md:text-[44px] font-bold tracking-[-0.03em] leading-tight">
              Votre Replay Musical
            </h1>
            <p className="text-[14.5px] text-white/85 max-w-xl">
              Retrouvez vos titres les plus écoutés, vos artistes favoris et votre temps d’écoute
              en temps réel.
            </p>
          </div>

          {topTracks.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => playQueue(topTracks.map((x) => x.track), 0)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#1D1D1F] text-[13.5px] font-bold shadow-md hover:scale-[1.02] active:scale-95 transition-transform cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Lire mon Top
              </button>
              <button
                type="button"
                onClick={() => playQueue(topTracks.map((x) => x.track), 0, true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/20 backdrop-blur-md text-white text-[13.5px] font-semibold hover:bg-white/30 active:scale-95 transition-all cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
                Aléatoire
              </button>
            </div>
          )}
        </div>

        {/* Stat Tiles */}
        <div className="relative z-10 mt-7 grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-black/20 backdrop-blur-md p-4">
            <div className="flex items-center gap-1.5 text-white/75 text-[12px] font-medium">
              <Clock className="w-3.5 h-3.5" />
              Minutes d’écoute
            </div>
            <p className="mt-1 text-[28px] font-bold tabular-nums leading-none">{totalMinutes}</p>
          </div>
          <div className="rounded-2xl bg-black/20 backdrop-blur-md p-4">
            <div className="flex items-center gap-1.5 text-white/75 text-[12px] font-medium">
              <Flame className="w-3.5 h-3.5" />
              Lectures lancées
            </div>
            <p className="mt-1 text-[28px] font-bold tabular-nums leading-none">
              {listeningStats.totalPlays}
            </p>
          </div>
          <div className="rounded-2xl bg-black/20 backdrop-blur-md p-4">
            <div className="flex items-center gap-1.5 text-white/75 text-[12px] font-medium">
              <Disc3 className="w-3.5 h-3.5" />
              Artistes écoutés
            </div>
            <p className="mt-1 text-[28px] font-bold tabular-nums leading-none">
              {uniqueArtistsCount}
            </p>
          </div>
          <div className="rounded-2xl bg-black/20 backdrop-blur-md p-4">
            <div className="flex items-center gap-1.5 text-white/75 text-[12px] font-medium">
              <HardDriveDownload className="w-3.5 h-3.5" />
              Titres hors-ligne
            </div>
            <p className="mt-1 text-[28px] font-bold tabular-nums leading-none">
              {offlineIds.size}
            </p>
          </div>
        </div>
      </section>

      {topTracks.length === 0 ? (
        <div className="py-16 text-center max-w-md mx-auto space-y-3">
          <Sparkles className="w-10 h-10 text-[var(--am-accent)] mx-auto" />
          <h2 className="text-[20px] font-bold">Votre Replay se construit automatiquement</h2>
          <p className="text-[14px] text-[var(--am-text-secondary)]">
            Lancez quelques morceaux depuis votre bibliothèque : vos tops artistes, albums et titres
            apparaîtront ici en direct.
          </p>
        </div>
      ) : (
        <>
          {/* Top Artists */}
          {topArtists.length > 0 && (
            <section>
              <h2 className="text-[21px] font-bold tracking-[-0.02em] mb-4">Top Artistes</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-5">
                {topArtists.map((artist, i) => (
                  <div
                    key={artist.name}
                    onClick={() => navigate({ section: 'artist_detail', artistName: artist.name })}
                    className="group cursor-pointer flex flex-col items-center text-center active:scale-95 transition-transform"
                  >
                    <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden shadow-md bg-[var(--am-bg-subtle)]">
                      {artist.artworkUrl && (
                        <img
                          src={artist.artworkUrl}
                          alt={artist.name}
                          className="w-full h-full object-cover"
                        />
                      )}
                      <span className="absolute bottom-1 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-bold">
                        #{i + 1}
                      </span>
                    </div>
                    <p className="mt-2 text-[14px] font-semibold truncate max-w-full">
                      {artist.name}
                    </p>
                    <p className="text-[12px] text-[var(--am-text-tertiary)]">
                      {artist.plays} écoute{artist.plays > 1 ? 's' : ''}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Top Tracks */}
          <section>
            <h2 className="text-[21px] font-bold tracking-[-0.02em] mb-3">
              Vos morceaux les plus écoutés
            </h2>
            <div className="space-y-0.5">
              {topTracks.map(({ track, plays }, idx) => (
                <div key={track.id} className="flex items-center gap-2">
                  <span className="w-6 text-center text-[13px] font-bold tabular-nums text-[var(--am-text-tertiary)] shrink-0">
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <TrackRow
                      track={track}
                      index={idx}
                      contextQueue={topTracks.map((x) => x.track)}
                    />
                  </div>
                  <span className="hidden sm:inline-block text-[11.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--am-bg-subtle)] text-[var(--am-text-secondary)] shrink-0 tabular-nums">
                    {plays}×
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Top Albums */}
          {topAlbums.length > 0 && (
            <section>
              <h2 className="text-[21px] font-bold tracking-[-0.02em] mb-4">
                Albums les plus joués
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
                {topAlbums.map((album) => (
                  <AlbumCard
                    key={album.id}
                    album={album}
                    onPlayAlbum={(a) => a.tracks && playQueue(a.tracks, 0)}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
