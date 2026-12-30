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
  const [serverAlbum, setServerAlbum] = useState<Album | null>(null);
  const [serverTracks, setServerTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(
    albumId.startsWith('subsonic-album-') || albumId.startsWith('jellyfin-album-')
  );

  const isServerAlbum =
    albumId.startsWith('subsonic-album-') || albumId.startsWith('jellyfin-album-');

  useEffect(() => {
    if (!isServerAlbum) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    fetchServerAlbumTracks(mediaServerConfig, albumId)
      .then((res) => {
        if (!active) return;
        if (res.album) setServerAlbum(res.album);
        setServerTracks(res.tracks);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [albumId, isServerAlbum, mediaServerConfig]);

  // Live reactive resolution for library albums so metadata edits / deletions update immediately!
  const liveLibraryAlbum = useMemo(() => {
    if (isServerAlbum) return null;
    const grouped = groupTracksIntoAlbums(allLibraryTracks);
    const byId = grouped.find((a) => a.id === albumId);
    if (byId) return byId;
    if (albumPreview?.title) {
      const targetTitle = albumPreview.title.toLowerCase().trim();
      return grouped.find((a) => a.title.toLowerCase().trim() === targetTitle) || null;
    }
    return null;
  }, [isServerAlbum, allLibraryTracks, albumId, albumPreview?.title]);

  const album = isServerAlbum
    ? serverAlbum || albumPreview || null
    : liveLibraryAlbum || albumPreview || null;
  const tracks = isServerAlbum
    ? serverTracks.length > 0
      ? serverTracks
      : albumPreview?.tracks || []
    : liveLibraryAlbum?.tracks || albumPreview?.tracks || [];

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
  const primaryArtist = stripFeaturing(album.artist) || album.artist;

  return (
    <div className="relative overflow-hidden">
      {/* Subtle Apple Music Ambient Artwork Glow behind Hero */}
      {album.artworkUrl && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[340px] overflow-hidden opacity-25 dark:opacity-35">
          <img
            src={album.artworkUrl}
            alt=""
            className="w-full h-full object-cover blur-[72px] saturate-[180%] scale-125"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, transparent 0%, var(--am-bg) 100%)',
            }}
          />
        </div>
      )}

      <div className="relative z-10 px-5 md:px-10 pb-24 pt-6 max-w-[1440px] mx-auto space-y-8">
        {/* Authentic Apple Music Album Header */}
        <div className="flex flex-col md:flex-row items-center md:items-end gap-6 md:gap-8">
          <div
            className="w-56 h-56 sm:w-64 sm:h-64 rounded-[14px] overflow-hidden shrink-0 bg-[var(--am-bg-subtle)]"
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
              onClick={() => navigate({ section: 'artist_detail', artistName: primaryArtist })}
              className="text-[20px] font-medium text-[var(--am-accent)] hover:underline cursor-pointer"
            >
              {album.artist}
            </button>
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--am-text-tertiary)] pt-0.5">
              {[album.genre, album.releaseYear, tracks.length > 0 ? `${tracks.length} morceaux` : null]
                .filter(Boolean)
                .join(' • ')}
            </p>

            <div className="pt-4 flex flex-wrap items-center justify-center md:justify-start gap-2.5 sm:gap-3">
              <button
                type="button"
                disabled={tracks.length === 0}
                onClick={() => playQueue(tracks, 0, false)}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] disabled:opacity-40 text-white text-[14px] font-semibold transition-colors active:scale-95 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Lecture
              </button>
              <button
                type="button"
                disabled={tracks.length === 0}
                onClick={() => playQueue(tracks, 0, true)}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] disabled:opacity-40 text-[var(--am-accent)] text-[14px] font-semibold transition-colors border border-[var(--am-border)] active:scale-95 cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
                Aléatoire
              </button>
              {tracks.length > 0 && tracks[0]?.source !== 'local' && (
                <button
                  type="button"
                  onClick={() => downloadTracksOffline(tracks)}
                  title="Télécharger l'album pour écoute hors-ligne"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] text-[var(--am-text)] text-[13.5px] font-semibold transition-colors cursor-pointer border border-[var(--am-border)] active:scale-95"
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
    </div>
  );
}

export function ArtistDetailView({ artistName }: { artistName: string }) {
  const { allLibraryTracks, favoriteIds, listeningStats, playQueue } = useMusic();
  const [visibleLimit, setVisibleLimit] = useState(5);

  const normalizedDisplayName = useMemo(
    () => stripFeaturing(artistName) || artistName,
    [artistName]
  );

  useEffect(() => {
    setVisibleLimit(5);
  }, [normalizedDisplayName]);

  const artistTracks = useMemo(() => {
    const target = normalizedDisplayName.toLowerCase().trim();
    return allLibraryTracks
      .filter((t) => {
        const raw = t.artist.toLowerCase().trim();
        const primary = (stripFeaturing(t.artist) || t.artist).toLowerCase().trim();
        return raw === target || primary === target || raw.includes(target);
      })
      .sort((a, b) => {
        // Prefer solo/primary artist tracks slightly over guest features, then plays + favorites
        const primaryA = (stripFeaturing(a.artist) || a.artist).toLowerCase().trim() === target ? 1 : 0;
        const primaryB = (stripFeaturing(b.artist) || b.artist).toLowerCase().trim() === target ? 1 : 0;
        const scoreA =
          (listeningStats.trackPlays[a.id] || 0) * 10 +
          (favoriteIds.has(a.id) ? 15 : 0) +
          primaryA * 5;
        const scoreB =
          (listeningStats.trackPlays[b.id] || 0) * 10 +
          (favoriteIds.has(b.id) ? 15 : 0) +
          primaryB * 5;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return (b.addedAt || 0) - (a.addedAt || 0);
      });
  }, [allLibraryTracks, normalizedDisplayName, listeningStats.trackPlays, favoriteIds]);

  const visibleArtistTracks = artistTracks.slice(0, visibleLimit);
  const artistAlbums = useMemo(() => groupTracksIntoAlbums(artistTracks), [artistTracks]);
  const heroArt = artistTracks[0]?.artworkUrl || artistAlbums[0]?.artworkUrl;

  return (
    <div className="relative overflow-hidden">
      {/* Subtle Apple Music Ambient Artwork Glow behind Artist Hero */}
      {heroArt && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[300px] overflow-hidden opacity-25 dark:opacity-35">
          <img
            src={heroArt}
            alt=""
            className="w-full h-full object-cover blur-[72px] saturate-[180%] scale-125"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, transparent 0%, var(--am-bg) 100%)',
            }}
          />
        </div>
      )}

      <div className="relative z-10 px-5 md:px-10 pb-24 pt-6 max-w-[1440px] mx-auto space-y-9">
        {/* Artist Hero */}
        <div className="flex flex-col sm:flex-row items-center gap-6 pb-6 border-b border-[var(--am-border)]">
          <div
            className="w-36 h-36 sm:w-44 sm:h-44 rounded-full overflow-hidden shrink-0 bg-[var(--am-bg-subtle)]"
            style={{ boxShadow: 'var(--am-shadow-art)' }}
          >
            {heroArt && (
              <img
                src={heroArt}
                alt={normalizedDisplayName}
                className="w-full h-full object-cover"
              />
            )}
          </div>
          <div className="text-center sm:text-left space-y-3">
            <p className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-[var(--am-accent)]">
              Artiste
            </p>
            <h1 className="text-[32px] sm:text-[42px] font-bold tracking-[-0.03em] leading-none">
              {normalizedDisplayName}
            </h1>
            <p className="text-[13px] text-[var(--am-text-secondary)]">
              {artistTracks.length} morceau{artistTracks.length > 1 ? 'x' : ''} •{' '}
              {artistAlbums.length} album{artistAlbums.length > 1 ? 's' : ''}
            </p>
            <div className="flex items-center justify-center sm:justify-start gap-3 pt-1">
              <button
                type="button"
                disabled={artistTracks.length === 0}
                onClick={() => playQueue(artistTracks, 0)}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] text-white text-[13.5px] font-semibold active:scale-95 transition-transform cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Lecture
              </button>
              <button
                type="button"
                disabled={artistTracks.length === 0}
                onClick={() => playQueue(artistTracks, 0, true)}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] text-[var(--am-accent)] text-[13.5px] font-semibold border border-[var(--am-border)] active:scale-95 transition-transform cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
                Aléatoire
              </button>
            </div>
          </div>
        </div>

        {/* Top 5 Songs + Progressive Voir plus (Apple Music Artist UX!) */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[20px] font-bold tracking-[-0.02em]">Titres phares</h2>
            {artistTracks.length > 5 && (
              <button
                type="button"
                onClick={() =>
                  setVisibleLimit((prev) =>
                    prev > 5 ? 5 : Math.min(artistTracks.length, 40)
                  )
                }
                className="text-[13.5px] font-semibold text-[var(--am-accent)] hover:underline cursor-pointer"
              >
                {visibleLimit > 5 ? 'Réduire' : `Tout voir (${artistTracks.length})`}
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
            <div className="pt-3 flex flex-wrap items-center gap-2.5">
              {visibleLimit < artistTracks.length && (
                <button
                  type="button"
                  onClick={() =>
                    setVisibleLimit((prev) => Math.min(artistTracks.length, prev + 35))
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] border border-[var(--am-border)] text-[13px] font-semibold text-[var(--am-accent)] transition-colors cursor-pointer active:scale-95"
                >
                  Voir plus ({artistTracks.length - visibleLimit} autres titres)
                </button>
              )}
              {visibleLimit > 5 && (
                <button
                  type="button"
                  onClick={() => setVisibleLimit(5)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] border border-[var(--am-border)] text-[13px] font-medium text-[var(--am-text-secondary)] transition-colors cursor-pointer active:scale-95"
                >
                  Réduire au Top 5
                </button>
              )}
            </div>
          )}
        </section>

        {/* Albums */}
        {artistAlbums.length > 0 && (
          <section>
            <h2 className="text-[20px] font-bold tracking-[-0.02em] mb-4">Albums</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5">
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
    </div>
  );
}
