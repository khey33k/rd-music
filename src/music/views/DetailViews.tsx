import { useEffect, useMemo, useState } from 'react';
import { ArrowDownCircle, Loader2, Play, Shuffle } from 'lucide-react';
import type { Album, Track } from '../types/music';
import { useMusic } from '../context/MusicContext';
import { fetchServerAlbumTracks } from '../services/mediaServerApi';
import { groupTracksIntoAlbums } from './LibraryViews';
import { stripFeaturing } from '../services/metadataEnricher';
import { TrackRow } from '../components/TrackRow';
import { AlbumCard } from '../components/AlbumCard';
import { formatTotalDuration } from '../utils/format';

export function AlbumDetailView({
  albumId,
  albumPreview,
}: {
  albumId: string;
  albumPreview?: (Album) | undefined;
}) {
  const { allLibraryTracks, playQueue, downloadTracksOffline, navigate, mediaServerConfig } =
    useMusic();
  const [album, setAlbum] = useState<Album | null>(albumPreview || null);
  const [tracks, setTracks] = useState<Track[]>(albumPreview?.tracks || []);
  const [loading, setLoading] = useState(!albumPreview?.tracks?.length);

  useEffect(() => {
    if (albumPreview?.tracks && albumPreview.tracks.length > 0) {
      setAlbum(albumPreview);
      setTracks(albumPreview.tracks);
      setLoading(false);
      return;
    }

    if (albumId.startsWith('subsonic-album-') || albumId.startsWith('jellyfin-album-')) {
      let active = true;
      setLoading(true);
      fetchServerAlbumTracks(mediaServerConfig, albumId)
        .then((res) => {
          if (!active) return;
          if (res.album) setAlbum(res.album);
          setTracks(res.tracks);
          setLoading(false);
        })
        .catch(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }

    // Match from user's own library albums
    const localMatch = groupTracksIntoAlbums(allLibraryTracks).find((a) => a.id === albumId);
    if (localMatch) {
      setAlbum(localMatch);
      setTracks(localMatch.tracks || []);
    }
    setLoading(false);
    return undefined;
  }, [albumId, albumPreview, allLibraryTracks, mediaServerConfig]);

  if (loading && !album) {
    return (
      <div className="py-24 flex justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-[var(--am-accent)]" />
      </div>
    );
  }

  if (!album) {
    return <div className="p-10 text-[var(--am-text-secondary)]">Album introuvable.</div>;
  }

  const totalDur = tracks.reduce((s, t) => s + (t.duration || 0), 0);

  return (
    <div className="px-6 md:px-10 pb-24 pt-6 max-w-[1440px] mx-auto space-y-8">
      {/* Authentic Apple Music Album Header */}
      <div className="flex flex-col md:flex-row items-center md:items-end gap-8">
        <div
          className="w-56 h-56 sm:w-64 sm:h-64 rounded-[12px] overflow-hidden shrink-0 bg-[var(--am-bg-subtle)]"
          style={{ boxShadow: 'var(--am-shadow-art)' }}
        >
          <img src={album.artworkUrl} alt={album.title} className="w-full h-full object-cover" />
        </div>

        <div className="flex-1 text-center md:text-left space-y-1.5 min-w-0">
          <h1 className="text-[26px] sm:text-[34px] font-bold tracking-[-0.03em] leading-tight">
            {album.title}
          </h1>
          <button
            type="button"
            onClick={() => navigate({ section: 'artist_detail', artistName: album.artist })}
            className="text-[20px] font-medium text-[var(--am-accent)] hover:underline cursor-pointer"
          >
            {album.artist}
          </button>
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--am-text-tertiary)] pt-0.5">
            {[album.genre, album.releaseYear, tracks.length > 0 ? `${tracks.length} morceaux` : null]
              .filter(Boolean)
              .join(' • ')}
          </p>

          <div className="pt-4 flex flex-wrap items-center justify-center md:justify-start gap-3">
            <button
              type="button"
              disabled={tracks.length === 0}
              onClick={() => playQueue(tracks, 0, false)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] disabled:opacity-40 text-white text-[14px] font-semibold transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Lecture
            </button>
            <button
              type="button"
              disabled={tracks.length === 0}
              onClick={() => playQueue(tracks, 0, true)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] disabled:opacity-40 text-[var(--am-accent)] text-[14px] font-semibold transition-colors cursor-pointer border border-[var(--am-border)]"
            >
              <Shuffle className="w-4 h-4" />
              Aléatoire
            </button>
            {tracks.length > 0 && tracks[0]?.source !== 'local' && (
              <button
                type="button"
                onClick={() => downloadTracksOffline(tracks)}
                title="Télécharger l'album pour écoute hors-ligne"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] text-[var(--am-text)] text-[13.5px] font-semibold transition-colors cursor-pointer border border-[var(--am-border)]"
              >
                <ArrowDownCircle className="w-4 h-4 text-[var(--am-accent)]" />
                Hors-ligne
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tracklist */}
      <div className="space-y-1 border-t border-[var(--am-border)] pt-3">
        {tracks.map((track, idx) => (
          <TrackRow
            key={track.id}
            track={track}
            index={idx}
            contextQueue={tracks}
            showArtwork={false}
            showAlbum={false}
          />
        ))}
        {tracks.length > 0 && (
          <p className="pt-5 px-3 text-[12.5px] text-[var(--am-text-tertiary)]">
            {tracks.length} morceau{tracks.length > 1 ? 'x' : ''}, {formatTotalDuration(totalDur)}
          </p>
        )}
      </div>
    </div>
  );
}

export function ArtistDetailView({ artistName }: { artistName: string }) {
  const { allLibraryTracks, favoriteIds, listeningStats, playQueue } = useMusic();
  const [showAllSongs, setShowAllSongs] = useState(false);

  useEffect(() => {
    setShowAllSongs(false);
  }, [artistName]);

  const artistTracks = useMemo(
    () =>
      allLibraryTracks
        .filter((t) => {
          const target = artistName.toLowerCase();
          const primary = stripFeaturing(t.artist).toLowerCase();
          return t.artist.toLowerCase() === target || primary === target;
        })
        .sort((a, b) => {
          const scoreA =
            (listeningStats.trackPlays[a.id] || 0) * 10 + (favoriteIds.has(a.id) ? 15 : 0);
          const scoreB =
            (listeningStats.trackPlays[b.id] || 0) * 10 + (favoriteIds.has(b.id) ? 15 : 0);
          if (scoreB !== scoreA) return scoreB - scoreA;
          return (b.addedAt || 0) - (a.addedAt || 0);
        }),
    [allLibraryTracks, artistName, listeningStats.trackPlays, favoriteIds]
  );

  const visibleArtistTracks = showAllSongs ? artistTracks : artistTracks.slice(0, 5);

  const artistAlbums = useMemo(() => groupTracksIntoAlbums(artistTracks), [artistTracks]);
  const heroArt = artistTracks[0]?.artworkUrl || artistAlbums[0]?.artworkUrl;

  return (
    <div className="px-6 md:px-10 pb-24 pt-6 max-w-[1440px] mx-auto space-y-10">
      {/* Artist Hero */}
      <div className="flex flex-col sm:flex-row items-center gap-6 pb-6 border-b border-[var(--am-border)]">
        <div
          className="w-36 h-36 sm:w-44 sm:h-44 rounded-full overflow-hidden shrink-0 bg-[var(--am-bg-subtle)]"
          style={{ boxShadow: 'var(--am-shadow-art)' }}
        >
          {heroArt && <img src={heroArt} alt={artistName} className="w-full h-full object-cover" />}
        </div>
        <div className="text-center sm:text-left space-y-3">
          <p className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-[var(--am-accent)]">
            Artiste
          </p>
          <h1 className="text-[32px] sm:text-[42px] font-bold tracking-[-0.03em] leading-none">
            {artistName}
          </h1>
          <p className="text-[13px] text-[var(--am-text-secondary)]">
            {artistTracks.length} morceau{artistTracks.length > 1 ? 'x' : ''} • {artistAlbums.length}{' '}
            album{artistAlbums.length > 1 ? 's' : ''}
          </p>
          <div className="flex items-center justify-center sm:justify-start gap-3 pt-1">
            <button
              type="button"
              disabled={artistTracks.length === 0}
              onClick={() => playQueue(artistTracks, 0)}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] text-white text-[13.5px] font-semibold cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Lecture
            </button>
            <button
              type="button"
              disabled={artistTracks.length === 0}
              onClick={() => playQueue(artistTracks, 0, true)}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] text-[var(--am-accent)] text-[13.5px] font-semibold border border-[var(--am-border)] cursor-pointer"
            >
              <Shuffle className="w-4 h-4" />
              Aléatoire
            </button>
          </div>
        </div>
      </div>

      {/* Top 5 Songs + Voir plus (Apple Music Artist UX!) */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[20px] font-bold tracking-[-0.02em]">Titres phares</h2>
          {artistTracks.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAllSongs((v) => !v)}
              className="text-[13.5px] font-semibold text-[var(--am-accent)] hover:underline cursor-pointer"
            >
              {showAllSongs ? 'Voir moins' : `Tout voir (${artistTracks.length})`}
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-0.5">
          {visibleArtistTracks.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              index={idx}
              contextQueue={artistTracks}
              showAlbum={false}
            />
          ))}
        </div>
        {artistTracks.length > 5 && (
          <div className="pt-3">
            <button
              type="button"
              onClick={() => setShowAllSongs((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] border border-[var(--am-border)] text-[13px] font-semibold text-[var(--am-accent)] transition-colors cursor-pointer active:scale-95"
            >
              {showAllSongs
                ? 'Réduire la liste'
                : `Voir plus (${artistTracks.length - 5} autres titres)`}
            </button>
          </div>
        )}
      </section>

      {/* Albums */}
      {artistAlbums.length > 0 && (
        <section>
          <h2 className="text-[20px] font-bold tracking-[-0.02em] mb-4">Albums</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
            {artistAlbums.map((album) => (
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
