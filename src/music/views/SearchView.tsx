import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Play, Search as SearchIcon, X } from 'lucide-react';
import type { Album, Track } from '../types/music';
import { useMusic } from '../context/MusicContext';
import { TrackRow } from '../components/TrackRow';
import { AlbumCard } from '../components/AlbumCard';
import { groupTracksIntoAlbums, groupTracksIntoArtists } from './LibraryViews';
import { stripFeaturing } from '../services/metadataEnricher';

type SearchTab = 'top' | 'artists' | 'albums' | 'songs';

function norm(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function SearchView() {
  const {
    searchQuery,
    setSearchQuery,
    allLibraryTracks,
    favoriteIds,
    listeningStats,
    playTrack,
    playQueue,
    navigate,
  } = useMusic();

  const [activeTab, setActiveTab] = useState<SearchTab>('top');
  const [showAllSongsInline, setShowAllSongsInline] = useState(false);
  const [songsTabLimit, setSongsTabLimit] = useState(50);

  const trimmed = searchQuery.trim();
  const q = norm(trimmed);

  // Reset tab & expansion when query changes
  useEffect(() => {
    setActiveTab('top');
    setShowAllSongsInline(false);
    setSongsTabLimit(50);
  }, [q]);

  const allAlbums = useMemo(() => groupTracksIntoAlbums(allLibraryTracks), [allLibraryTracks]);
  const allArtists = useMemo(() => groupTracksIntoArtists(allLibraryTracks), [allLibraryTracks]);

  const matchedArtists = useMemo(() => {
    if (!q) return [];
    return allArtists
      .filter((a) => norm(a.name).includes(q))
      .sort((a, b) => {
        const na = norm(a.name);
        const nb = norm(b.name);
        const exactA = na === q ? 3 : na.startsWith(q) ? 2 : 1;
        const exactB = nb === q ? 3 : nb.startsWith(q) ? 2 : 1;
        if (exactB !== exactA) return exactB - exactA;
        return b.count - a.count;
      });
  }, [allArtists, q]);

  const matchedAlbums = useMemo(() => {
    if (!q) return [];
    return allAlbums
      .filter((a) => norm(a.title).includes(q) || norm(a.artist).includes(q))
      .sort((a, b) => {
        const ta = norm(a.title);
        const tb = norm(b.title);
        const scoreA = ta === q ? 4 : ta.startsWith(q) ? 3 : norm(a.artist) === q ? 2 : 1;
        const scoreB = tb === q ? 4 : tb.startsWith(q) ? 3 : norm(b.artist) === q ? 2 : 1;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return (b.tracks?.length || 0) - (a.tracks?.length || 0);
      });
  }, [allAlbums, q]);

  const matchedTracks = useMemo(() => {
    if (!q) return [];
    return allLibraryTracks
      .filter(
        (t) =>
          norm(t.title).includes(q) ||
          norm(t.artist).includes(q) ||
          norm(t.album).includes(q)
      )
      .sort((a, b) => {
        const ta = norm(a.title);
        const tb = norm(b.title);
        // Priority 1: Exact or prefix title match
        const titleScoreA = ta === q ? 3 : ta.startsWith(q) ? 2 : ta.includes(q) ? 1 : 0;
        const titleScoreB = tb === q ? 3 : tb.startsWith(q) ? 2 : tb.includes(q) ? 1 : 0;
        if (titleScoreB !== titleScoreA) return titleScoreB - titleScoreA;

        // Priority 2: Most played & favorites first (real Apple Music Top Songs feel!)
        const playA = (listeningStats.trackPlays[a.id] || 0) * 10 + (favoriteIds.has(a.id) ? 15 : 0);
        const playB = (listeningStats.trackPlays[b.id] || 0) * 10 + (favoriteIds.has(b.id) ? 15 : 0);
        if (playB !== playA) return playB - playA;

        return (b.addedAt || 0) - (a.addedAt || 0);
      });
  }, [allLibraryTracks, q, listeningStats.trackPlays, favoriteIds]);

  // Smart Apple Music Top Result: Artist > Album > Track depending on strongest match
  const topResult = useMemo<
    | { kind: 'artist'; artist: (typeof matchedArtists)[number]; tracks: Track[] }
    | { kind: 'album'; album: Album }
    | { kind: 'track'; track: Track }
    | null
  >(() => {
    if (!q) return null;
    const bestArtist = matchedArtists[0];
    const bestAlbum = matchedAlbums[0];
    const bestTrack = matchedTracks[0];

    const artistStrong =
      bestArtist &&
      (norm(bestArtist.name) === q ||
        norm(bestArtist.name).startsWith(q) ||
        (bestArtist.count >= 2 && (!bestTrack || !norm(bestTrack.title).startsWith(q))));

    if (artistStrong && bestArtist) {
      const target = norm(bestArtist.name);
      const artistTracks = allLibraryTracks.filter(
        (t) => norm(t.artist) === target || norm(stripFeaturing(t.artist)) === target
      );
      return { kind: 'artist', artist: bestArtist, tracks: artistTracks };
    }

    if (bestAlbum && (norm(bestAlbum.title) === q || norm(bestAlbum.title).startsWith(q))) {
      return { kind: 'album', album: bestAlbum };
    }

    if (bestTrack) return { kind: 'track', track: bestTrack };
    if (bestArtist) {
      const target = norm(bestArtist.name);
      const artistTracks = allLibraryTracks.filter(
        (t) => norm(t.artist) === target || norm(stripFeaturing(t.artist)) === target
      );
      return { kind: 'artist', artist: bestArtist, tracks: artistTracks };
    }
    if (bestAlbum) return { kind: 'album', album: bestAlbum };
    return null;
  }, [q, matchedArtists, matchedAlbums, matchedTracks, allLibraryTracks]);

  const totalMatches = matchedTracks.length + matchedAlbums.length + matchedArtists.length;
  const visibleTopTracks = showAllSongsInline ? matchedTracks : matchedTracks.slice(0, 5);

  const tabs: { id: SearchTab; label: string; count?: number }[] = [
    { id: 'top', label: 'Meilleurs résultats' },
    { id: 'artists', label: 'Artistes', count: matchedArtists.length },
    { id: 'albums', label: 'Albums', count: matchedAlbums.length },
    { id: 'songs', label: 'Morceaux', count: matchedTracks.length },
  ];

  return (
    <div className="px-5 md:px-10 pb-24 pt-3 md:pt-4 max-w-[1440px] mx-auto space-y-6">
      <header className="space-y-3.5">
        <h1 className="text-[34px] md:text-[36px] font-bold tracking-[-0.03em] leading-none md:leading-normal">
          Rechercher
        </h1>

        {/* Native iOS Rounded Search Pill */}
        <div className="relative max-w-2xl">
          <SearchIcon className="w-4 h-4 text-[var(--am-text-tertiary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="am-search-view-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Artistes, albums, morceaux…"
            className="w-full pl-10 pr-10 py-2.5 rounded-full md:rounded-xl bg-[var(--am-bg-subtle)] border border-[var(--am-border)] text-[15px] text-[var(--am-text)] placeholder:text-[var(--am-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-[var(--am-bg-hover)] text-[var(--am-text-tertiary)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Apple Music Category Filter Pills */}
        {trimmed && totalMatches > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 md:mx-0 md:px-0 pt-0.5">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-all cursor-pointer active:scale-95 ${
                    active
                      ? 'bg-[var(--am-accent)] text-white shadow-xs'
                      : 'bg-[var(--am-bg-subtle)] text-[var(--am-text-secondary)] hover:text-[var(--am-text)] border border-[var(--am-border)]'
                  }`}
                >
                  {tab.label}
                  {tab.count !== undefined && tab.count > 0 && (
                    <span className={`ml-1.5 text-[11.5px] tabular-nums ${active ? 'opacity-85' : 'opacity-65'}`}>
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Empty state: Quick access to your library's top artists & albums */}
      {!trimmed ? (
        <div className="space-y-8">
          {allArtists.length > 0 && (
            <section>
              <h2 className="text-[20px] font-bold tracking-[-0.02em] mb-4">Artistes</h2>
              <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-4 -mx-5 px-5 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-4 lg:grid-cols-6 sm:gap-5">
                {allArtists.slice(0, 12).map((artist) => (
                  <div
                    key={artist.name}
                    onClick={() => navigate({ section: 'artist_detail', artistName: artist.name })}
                    className="group cursor-pointer flex flex-col items-center text-center shrink-0 w-[27vw] sm:w-auto snap-start"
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

          {allAlbums.length > 0 && (
            <section>
              <h2 className="text-[20px] font-bold tracking-[-0.02em] mb-4">Albums</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
                {allAlbums.slice(0, 12).map((album) => (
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
      ) : totalMatches === 0 ? (
        <div className="py-16 text-center space-y-1.5">
          <p className="text-[17px] font-semibold">Aucun résultat pour « {trimmed} »</p>
          <p className="text-[13.5px] text-[var(--am-text-secondary)]">
            Vérifiez l’orthographe ou essayez un autre artiste, album ou titre.
          </p>
        </div>
      ) : activeTab === 'songs' ? (
        /* Full Songs Tab */
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] font-bold tracking-[-0.02em]">
              Morceaux ({matchedTracks.length})
            </h2>
            {matchedTracks.length > 0 && (
              <button
                type="button"
                onClick={() => playQueue(matchedTracks, 0)}
                className="text-[13.5px] font-semibold text-[var(--am-accent)] hover:underline cursor-pointer"
              >
                Tout lire
              </button>
            )}
          </div>
          <div className="space-y-0.5">
            {matchedTracks.slice(0, songsTabLimit).map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                contextQueue={matchedTracks}
                showAlbum
              />
            ))}
          </div>
          {matchedTracks.length > songsTabLimit && (
            <div className="pt-4 flex justify-center">
              <button
                type="button"
                onClick={() => setSongsTabLimit((n) => n + 50)}
                className="px-5 py-2 rounded-full bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] border border-[var(--am-border)] text-[13px] font-semibold text-[var(--am-accent)] cursor-pointer"
              >
                Afficher plus ({matchedTracks.length - songsTabLimit} restants)
              </button>
            </div>
          )}
        </section>
      ) : activeTab === 'albums' ? (
        /* Full Albums Tab */
        <section className="space-y-4">
          <h2 className="text-[20px] font-bold tracking-[-0.02em]">
            Albums ({matchedAlbums.length})
          </h2>
          {matchedAlbums.length === 0 ? (
            <p className="text-[14px] text-[var(--am-text-secondary)]">Aucun album trouvé.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
              {matchedAlbums.map((album) => (
                <AlbumCard
                  key={album.id}
                  album={album}
                  onPlayAlbum={(a) => a.tracks && playQueue(a.tracks, 0)}
                />
              ))}
            </div>
          )}
        </section>
      ) : activeTab === 'artists' ? (
        /* Full Artists Tab */
        <section className="space-y-4">
          <h2 className="text-[20px] font-bold tracking-[-0.02em]">
            Artistes ({matchedArtists.length})
          </h2>
          {matchedArtists.length === 0 ? (
            <p className="text-[14px] text-[var(--am-text-secondary)]">Aucun artiste trouvé.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-5">
              {matchedArtists.map((artist) => (
                <div
                  key={artist.name}
                  onClick={() => navigate({ section: 'artist_detail', artistName: artist.name })}
                  className="group cursor-pointer flex flex-col items-center text-center"
                >
                  <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full overflow-hidden shadow-md bg-[var(--am-bg-subtle)] group-hover:scale-[1.03] transition-transform">
                    <img
                      src={artist.artworkUrl}
                      alt={artist.name}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="mt-2.5 text-[14px] font-semibold truncate max-w-full">
                    {artist.name}
                  </p>
                  <p className="text-[12px] text-[var(--am-text-tertiary)]">
                    {artist.count} titre{artist.count > 1 ? 's' : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        /* ==============================================================
           APPLE MUSIC "MEILLEURS RÉSULTATS" VIEW
           Smart Top Result + Top 5 Songs (with Voir plus) + Albums + Artists
           ============================================================== */
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Smart Top Result Card (Artist, Album, or Track) */}
            {topResult && (
              <div className="lg:col-span-5">
                <h2 className="text-[19px] font-bold tracking-[-0.02em] mb-3">Meilleur résultat</h2>

                {topResult.kind === 'artist' ? (
                  <div
                    onClick={() =>
                      navigate({ section: 'artist_detail', artistName: topResult.artist.name })
                    }
                    className="group p-4 sm:p-5 rounded-[16px] bg-[var(--am-bg-subtle)] border border-[var(--am-border)] hover:bg-[var(--am-bg-hover)] transition-colors cursor-pointer flex items-center gap-4 active:scale-[0.98]"
                  >
                    <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden shrink-0 shadow-md bg-[var(--am-bg)]">
                      <img
                        src={topResult.artist.artworkUrl}
                        alt={topResult.artist.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="inline-block text-[10.5px] font-bold uppercase tracking-[0.06em] px-2 py-0.5 rounded-full bg-[var(--am-accent-soft)] text-[var(--am-accent)] mb-1">
                        Artiste
                      </span>
                      <h3 className="text-[20px] font-bold truncate leading-tight">
                        {topResult.artist.name}
                      </h3>
                      <p className="text-[13px] text-[var(--am-text-secondary)] mt-0.5">
                        {topResult.artist.count} morceau{topResult.artist.count > 1 ? 'x' : ''} •{' '}
                        {topResult.artist.albumCount} album
                        {topResult.artist.albumCount > 1 ? 's' : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (topResult.tracks.length > 0) playQueue(topResult.tracks, 0);
                      }}
                      aria-label={`Lire ${topResult.artist.name}`}
                      className="w-11 h-11 rounded-full bg-[var(--am-accent)] text-white flex items-center justify-center shrink-0 shadow-md active:scale-90 transition-transform cursor-pointer"
                    >
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </button>
                  </div>
                ) : topResult.kind === 'album' ? (
                  <div
                    onClick={() =>
                      navigate({
                        section: 'album_detail',
                        albumId: topResult.album.id,
                        albumPreview: topResult.album,
                      })
                    }
                    className="group p-4 sm:p-5 rounded-[16px] bg-[var(--am-bg-subtle)] border border-[var(--am-border)] hover:bg-[var(--am-bg-hover)] transition-colors cursor-pointer flex items-center gap-4 active:scale-[0.98]"
                  >
                    <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-[10px] overflow-hidden shrink-0 shadow-md">
                      <img
                        src={topResult.album.artworkUrl}
                        alt={topResult.album.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="inline-block text-[10.5px] font-bold uppercase tracking-[0.06em] px-2 py-0.5 rounded-full bg-[var(--am-accent-soft)] text-[var(--am-accent)] mb-1">
                        Album
                      </span>
                      <h3 className="text-[19px] font-bold truncate leading-tight">
                        {topResult.album.title}
                      </h3>
                      <p className="text-[13.5px] text-[var(--am-text-secondary)] truncate mt-0.5">
                        {topResult.album.artist}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (topResult.album.tracks?.length) playQueue(topResult.album.tracks, 0);
                      }}
                      aria-label={`Lire ${topResult.album.title}`}
                      className="w-11 h-11 rounded-full bg-[var(--am-accent)] text-white flex items-center justify-center shrink-0 shadow-md active:scale-90 transition-transform cursor-pointer"
                    >
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </button>
                  </div>
                ) : (
                  <div
                    onClick={() => playTrack(topResult.track, matchedTracks)}
                    className="group p-4 sm:p-5 rounded-[16px] bg-[var(--am-bg-subtle)] border border-[var(--am-border)] hover:bg-[var(--am-bg-hover)] transition-colors cursor-pointer flex items-center gap-4 active:scale-[0.98]"
                  >
                    <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-[10px] overflow-hidden shrink-0 shadow-md">
                      <img
                        src={topResult.track.artworkUrl}
                        alt={topResult.track.title}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <Play className="w-7 h-7 text-white fill-white ml-0.5" />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="inline-block text-[10.5px] font-bold uppercase tracking-[0.06em] px-2 py-0.5 rounded-full bg-[var(--am-accent-soft)] text-[var(--am-accent)] mb-1">
                        Morceau
                      </span>
                      <h3 className="text-[19px] font-bold truncate leading-tight">
                        {topResult.track.title}
                      </h3>
                      <p className="text-[14px] text-[var(--am-text-secondary)] truncate mt-0.5">
                        {topResult.track.artist}
                      </p>
                      <p className="text-[12px] text-[var(--am-text-tertiary)] truncate">
                        {topResult.track.album}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Top 5 Songs (Apple Music compact block + "Voir plus") */}
            {matchedTracks.length > 0 && (
              <div className={topResult ? 'lg:col-span-7' : 'lg:col-span-12'}>
                <div className="flex items-center justify-between mb-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('songs')}
                    className="inline-flex items-center gap-1 text-[19px] font-bold tracking-[-0.02em] cursor-pointer hover:opacity-80"
                  >
                    <span>Morceaux</span>
                    {matchedTracks.length > 5 && (
                      <ChevronRight className="w-5 h-5 text-[var(--am-text-tertiary)]" />
                    )}
                  </button>
                  {matchedTracks.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('songs')}
                      className="text-[13.5px] font-semibold text-[var(--am-accent)] hover:underline cursor-pointer"
                    >
                      Tout voir ({matchedTracks.length})
                    </button>
                  )}
                </div>

                <div className="space-y-0.5">
                  {visibleTopTracks.map((track, idx) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      index={idx}
                      contextQueue={matchedTracks}
                      showAlbum={false}
                    />
                  ))}
                </div>

                {matchedTracks.length > 5 && (
                  <div className="pt-2.5 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowAllSongsInline((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] border border-[var(--am-border)] text-[13px] font-semibold text-[var(--am-accent)] transition-colors cursor-pointer active:scale-95"
                    >
                      {showAllSongsInline
                        ? 'Réduire'
                        : `Voir plus (${matchedTracks.length - 5} autres)`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Albums (right below Top 5 songs — immediately reachable without endless scrolling!) */}
          {matchedAlbums.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-3.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('albums')}
                  className="inline-flex items-center gap-1 text-[20px] font-bold tracking-[-0.02em] cursor-pointer hover:opacity-80"
                >
                  <span>Albums</span>
                  {matchedAlbums.length > 6 && (
                    <ChevronRight className="w-5 h-5 text-[var(--am-text-tertiary)]" />
                  )}
                </button>
                {matchedAlbums.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('albums')}
                    className="text-[13.5px] font-semibold text-[var(--am-accent)] hover:underline cursor-pointer"
                  >
                    Tout voir ({matchedAlbums.length})
                  </button>
                )}
              </div>
              <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-4 -mx-5 px-5 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 sm:gap-5">
                {matchedAlbums.slice(0, 12).map((album) => (
                  <div key={album.id} className="shrink-0 w-[40vw] sm:w-auto snap-start">
                    <AlbumCard
                      album={album}
                      onPlayAlbum={(a) => a.tracks && playQueue(a.tracks, 0)}
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Artists */}
          {matchedArtists.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-3.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('artists')}
                  className="inline-flex items-center gap-1 text-[20px] font-bold tracking-[-0.02em] cursor-pointer hover:opacity-80"
                >
                  <span>Artistes</span>
                  {matchedArtists.length > 6 && (
                    <ChevronRight className="w-5 h-5 text-[var(--am-text-tertiary)]" />
                  )}
                </button>
                {matchedArtists.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('artists')}
                    className="text-[13.5px] font-semibold text-[var(--am-accent)] hover:underline cursor-pointer"
                  >
                    Tout voir ({matchedArtists.length})
                  </button>
                )}
              </div>
              <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-4 -mx-5 px-5 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-4 lg:grid-cols-6 sm:gap-5">
                {matchedArtists.slice(0, 8).map((artist) => (
                  <div
                    key={artist.name}
                    onClick={() => navigate({ section: 'artist_detail', artistName: artist.name })}
                    className="group cursor-pointer flex flex-col items-center text-center shrink-0 w-[27vw] sm:w-auto snap-start"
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
        </div>
      )}
    </div>
  );
}
