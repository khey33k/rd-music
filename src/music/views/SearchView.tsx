import { useMemo } from 'react';
import { Play, Search as SearchIcon, X } from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { TrackRow } from '../components/TrackRow';
import { AlbumCard } from '../components/AlbumCard';
import { groupTracksIntoAlbums, groupTracksIntoArtists } from './LibraryViews';

export function SearchView() {
  const { searchQuery, setSearchQuery, allLibraryTracks, playTrack, playQueue, navigate } =
    useMusic();

  const trimmed = searchQuery.trim();
  const q = trimmed.toLowerCase();

  const allAlbums = useMemo(() => groupTracksIntoAlbums(allLibraryTracks), [allLibraryTracks]);
  const allArtists = useMemo(() => groupTracksIntoArtists(allLibraryTracks), [allLibraryTracks]);

  const matchedTracks = useMemo(() => {
    if (!q) return [];
    return allLibraryTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q)
    );
  }, [allLibraryTracks, q]);

  const matchedAlbums = useMemo(() => {
    if (!q) return [];
    return allAlbums.filter(
      (a) => a.title.toLowerCase().includes(q) || a.artist.toLowerCase().includes(q)
    );
  }, [allAlbums, q]);

  const matchedArtists = useMemo(() => {
    if (!q) return [];
    return allArtists.filter((a) => a.name.toLowerCase().includes(q));
  }, [allArtists, q]);

  const topResult = matchedTracks[0];

  return (
    <div className="px-5 md:px-10 pb-24 pt-3 md:pt-4 max-w-[1440px] mx-auto space-y-7">
      <header className="space-y-3.5">
        <h1 className="text-[34px] md:text-[36px] font-bold tracking-[-0.03em] leading-none md:leading-normal">
          Rechercher
        </h1>

        {/* Native iOS Rounded Search Pill */}
        <div className="relative max-w-2xl">
          <SearchIcon className="w-4 h-4 text-[var(--am-text-tertiary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="am-global-search-input"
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
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-[var(--am-bg-hover)] text-[var(--am-text-tertiary)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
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
      ) : (
        <div className="space-y-10">
          {/* Top Result + Matching Tracks */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {topResult && (
              <div className="lg:col-span-5">
                <h2 className="text-[18px] font-bold tracking-[-0.02em] mb-3">Meilleur résultat</h2>
                <div
                  onClick={() => playTrack(topResult, matchedTracks)}
                  className="group p-5 rounded-[14px] bg-[var(--am-bg-subtle)] border border-[var(--am-border)] hover:bg-[var(--am-bg-hover)] transition-colors cursor-pointer flex items-center gap-4"
                >
                  <div className="relative w-24 h-24 rounded-[10px] overflow-hidden shrink-0 shadow-md">
                    <img
                      src={topResult.artworkUrl}
                      alt={topResult.title}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <Play className="w-7 h-7 text-white fill-white ml-0.5" />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="inline-block text-[10.5px] font-bold uppercase tracking-[0.06em] px-2 py-0.5 rounded-full bg-[var(--am-accent-soft)] text-[var(--am-accent)] mb-1.5">
                      Morceau
                    </span>
                    <h3 className="text-[19px] font-bold truncate leading-tight">
                      {topResult.title}
                    </h3>
                    <p className="text-[14px] text-[var(--am-text-secondary)] truncate mt-0.5">
                      {topResult.artist}
                    </p>
                    <p className="text-[12px] text-[var(--am-text-tertiary)] truncate">
                      {topResult.album}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Songs list */}
            <div className={topResult ? 'lg:col-span-7' : 'lg:col-span-12'}>
              <h2 className="text-[18px] font-bold tracking-[-0.02em] mb-3">Morceaux</h2>
              {matchedTracks.length === 0 ? (
                <p className="text-[14px] text-[var(--am-text-secondary)]">
                  Aucun résultat pour « {trimmed} ».
                </p>
              ) : (
                <div className="space-y-0.5">
                  {matchedTracks.slice(0, 12).map((track, idx) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      index={idx}
                      contextQueue={matchedTracks}
                      showAlbum={false}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Artists */}
          {matchedArtists.length > 0 && (
            <section>
              <h2 className="text-[20px] font-bold tracking-[-0.02em] mb-4">Artistes</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-5">
                {matchedArtists.slice(0, 6).map((artist) => (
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
                    <p className="text-[12px] text-[var(--am-text-tertiary)]">Artiste</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Albums */}
          {matchedAlbums.length > 0 && (
            <section>
              <h2 className="text-[20px] font-bold tracking-[-0.02em] mb-4">Albums</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5">
                {matchedAlbums.slice(0, 12).map((album) => (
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
      )}
    </div>
  );
}
