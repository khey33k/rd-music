import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownCircle,
  Check,
  Disc3,
  FolderUp,
  HardDrive,
  Heart,
  ListMusic,
  Loader2,
  Music2,
  Pencil,
  Play,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Album, Track } from '../types/music';
import { useMusic } from '../context/MusicContext';
import { TrackRow } from '../components/TrackRow';
import { AlbumCard } from '../components/AlbumCard';
import { PlaylistArtwork } from '../components/PlaylistArtwork';
import { formatTotalDuration } from '../utils/format';
import { stripFeaturing } from '../services/metadataEnricher';

function normFilter(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Auto-loads next slice as user scrolls near the bottom — keeps 2,200+ track lists at 60/120fps on iPhone */
function useProgressiveCount(total: number, step = 60, resetKey?: string) {
  const [visible, setVisible] = useState(step);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVisible(step);
  }, [step, resetKey]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || visible >= total) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible((v) => Math.min(total, v + step));
        }
      },
      { rootMargin: '420px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible, total, step]);

  return {
    visible: Math.min(visible, total),
    hasMore: visible < total,
    loadMore: () => setVisible((v) => Math.min(total, v + step)),
    sentinelRef,
  };
}

function ActionBar({ tracks, extra }: { tracks: Track[]; extra?: (React.ReactNode) | undefined }) {
  const { playQueue } = useMusic();
  return (
    <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
      <button
        type="button"
        disabled={tracks.length === 0}
        onClick={() => playQueue(tracks, 0, false)}
        className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] disabled:opacity-40 text-white text-[13.5px] font-semibold transition-colors active:scale-95 cursor-pointer"
      >
        <Play className="w-4 h-4 fill-current" />
        Lecture
      </button>
      <button
        type="button"
        disabled={tracks.length === 0}
        onClick={() => playQueue(tracks, 0, true)}
        className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] disabled:opacity-40 text-[var(--am-accent)] text-[13.5px] font-semibold transition-colors border border-[var(--am-border)] active:scale-95 cursor-pointer"
      >
        <Shuffle className="w-4 h-4" />
        Aléatoire
      </button>
      {extra}
    </div>
  );
}

function EmptyLibraryState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: (React.ReactNode) | undefined;
}) {
  return (
    <div className="py-20 flex flex-col items-center justify-center text-center max-w-md mx-auto">
      <div className="w-16 h-16 rounded-2xl bg-[var(--am-bg-subtle)] border border-[var(--am-border)] flex items-center justify-center text-[var(--am-text-tertiary)] mb-4">
        {icon}
      </div>
      <h3 className="text-[18px] font-semibold">{title}</h3>
      <p className="text-[14px] text-[var(--am-text-secondary)] mt-1.5 leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

type SongSort = 'recent' | 'title' | 'artist';

export function LibrarySongsView({
  mode,
}: {
  mode: 'recent' | 'songs' | 'favorites' | 'offline';
}) {
  const { allLibraryTracks, favoriteIds, offlineIds, navigate } = useMusic();
  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState<SongSort>(mode === 'songs' ? 'title' : 'recent');

  useEffect(() => {
    setFilterText('');
    setSortBy(mode === 'songs' ? 'title' : 'recent');
  }, [mode]);

  const baseTracks = useMemo(() => {
    if (mode === 'favorites') {
      return allLibraryTracks.filter((t) => favoriteIds.has(t.id));
    }
    if (mode === 'offline') {
      return allLibraryTracks.filter((t) => offlineIds.has(t.id) || t.source === 'local');
    }
    return allLibraryTracks;
  }, [allLibraryTracks, favoriteIds, offlineIds, mode]);

  const tracks = useMemo(() => {
    const q = normFilter(filterText);
    const filtered = q
      ? baseTracks.filter(
          (t) =>
            normFilter(t.title).includes(q) ||
            normFilter(t.artist).includes(q) ||
            normFilter(t.album).includes(q)
        )
      : baseTracks;

    if (sortBy === 'title') {
      return [...filtered].sort((a, b) => a.title.localeCompare(b.title, 'fr'));
    }
    if (sortBy === 'artist') {
      return [...filtered].sort(
        (a, b) => a.artist.localeCompare(b.artist, 'fr') || a.title.localeCompare(b.title, 'fr')
      );
    }
    return [...filtered].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  }, [baseTracks, filterText, sortBy]);

  const { visible, hasMore, loadMore, sentinelRef } = useProgressiveCount(
    tracks.length,
    60,
    `${mode}:${sortBy}:${filterText}`
  );

  const title =
    mode === 'favorites'
      ? 'Favoris'
      : mode === 'recent'
      ? 'Ajouts récents'
      : mode === 'offline'
      ? 'Téléchargés'
      : 'Morceaux';

  const totalDuration = useMemo(
    () => tracks.reduce((acc, t) => acc + (t.duration || 0), 0),
    [tracks]
  );

  return (
    <div className="px-5 md:px-10 pb-24 pt-3 md:pt-4 max-w-[1440px] mx-auto space-y-5">
      <header className="border-b border-[var(--am-border)] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] md:text-[36px] font-bold tracking-[-0.03em]">{title}</h1>
          <p className="text-[13.5px] text-[var(--am-text-secondary)] mt-0.5">
            {tracks.length} morceau{tracks.length > 1 ? 'x' : ''}
            {tracks.length > 0 && ` • ${formatTotalDuration(totalDuration)}`}
          </p>
        </div>
        {tracks.length > 0 && <ActionBar tracks={tracks} />}
      </header>

      {/* Apple Music Inline Filter + Sort Bar */}
      {baseTracks.length > 8 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[var(--am-text-tertiary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder={`Rechercher dans ${title.toLowerCase()}…`}
              className="w-full pl-9 pr-8 py-2 rounded-full md:rounded-xl bg-[var(--am-bg-subtle)] border border-[var(--am-border)] text-[14px] text-[var(--am-text)] placeholder:text-[var(--am-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40"
            />
            {filterText && (
              <button
                type="button"
                onClick={() => setFilterText('')}
                aria-label="Effacer le filtre"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--am-text-tertiary)] hover:text-[var(--am-text)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'recent', label: 'Récents' },
                { id: 'title', label: 'Titre A–Z' },
                { id: 'artist', label: 'Artiste' },
              ] as { id: SongSort; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer ${
                  sortBy === opt.id
                    ? 'bg-[var(--am-accent)] text-white'
                    : 'bg-[var(--am-bg-subtle)] text-[var(--am-text-secondary)] hover:text-[var(--am-text)] border border-[var(--am-border)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {baseTracks.length === 0 ? (
        <EmptyLibraryState
          icon={
            mode === 'favorites' ? (
              <Heart className="w-7 h-7" />
            ) : mode === 'offline' ? (
              <ArrowDownCircle className="w-7 h-7" />
            ) : (
              <Music2 className="w-7 h-7" />
            )
          }
          title={
            mode === 'favorites'
              ? 'Aucun favori pour le moment'
              : mode === 'offline'
              ? 'Aucun titre téléchargé hors-ligne'
              : 'Votre bibliothèque est vide'
          }
          description={
            mode === 'favorites'
              ? 'Touchez le cœur (ou glissez vers la gauche) sur n’importe quel morceau pour le retrouver ici.'
              : mode === 'offline'
              ? 'Ouvrez le menu « ••• » d’un morceau ou cliquez sur « Hors-ligne » dans un album pour écouter sans connexion.'
              : 'Importez votre bibliothèque depuis les réglages pour retrouver tous vos morceaux ici.'
          }
          action={
            mode === 'favorites' || mode === 'offline' ? (
              <button
                type="button"
                onClick={() => navigate({ section: 'songs' })}
                className="px-5 py-2 rounded-lg bg-[var(--am-accent)] text-white text-[13.5px] font-semibold cursor-pointer"
              >
                Parcourir mes morceaux
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate({ section: 'telegram' })}
                className="px-5 py-2 rounded-lg bg-[var(--am-accent)] text-white text-[13.5px] font-semibold cursor-pointer"
              >
                Configurer ma bibliothèque
              </button>
            )
          }
        />
      ) : tracks.length === 0 ? (
        <div className="py-14 text-center space-y-1.5">
          <p className="text-[16px] font-semibold">Aucun morceau pour « {filterText} »</p>
          <button
            type="button"
            onClick={() => setFilterText('')}
            className="text-[13.5px] font-semibold text-[var(--am-accent)] hover:underline cursor-pointer"
          >
            Réinitialiser le filtre
          </button>
        </div>
      ) : (
        <div className="space-y-0.5">
          {tracks.slice(0, visible).map((track, idx) => (
            <TrackRow key={track.id} track={track} index={idx} contextQueue={tracks} />
          ))}

          {hasMore && (
            <div ref={sentinelRef} className="pt-5 flex justify-center">
              <button
                type="button"
                onClick={loadMore}
                className="px-5 py-2 rounded-full bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] border border-[var(--am-border)] text-[13px] font-semibold text-[var(--am-accent)] transition-colors cursor-pointer"
              >
                Afficher plus ({tracks.length - visible} restants)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function normalizeGroupKey(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function groupTracksIntoAlbums(tracks: Track[]): Album[] {
  const map = new Map<string, Album>();
  for (const t of tracks) {
    const albumName = t.album?.trim() || 'Single';
    // Never split duos like "Djadja & Dinaz" on "&" — only strip featuring clauses
    const primaryArtist = stripFeaturing(t.artist) || t.artist;
    const key = `${normalizeGroupKey(albumName)}__${normalizeGroupKey(primaryArtist)}`;
    const existing = map.get(key);
    if (existing) {
      existing.tracks!.push(t);
      existing.trackCount = existing.tracks!.length;
      if ((t.addedAt || 0) > (existing.latestAddedAt || 0)) {
        existing.latestAddedAt = t.addedAt || 0;
      }
      if (!existing.releaseYear && t.releaseYear) existing.releaseYear = t.releaseYear;
      if (!existing.genre && t.genre) existing.genre = t.genre;
      if (!existing.artworkUrl.startsWith('http') && t.artworkUrl.startsWith('http')) {
        existing.artworkUrl = t.artworkUrl;
      }
    } else {
      map.set(key, {
        id: `lib-album-${encodeURIComponent(key)}`,
        title: albumName,
        artist: primaryArtist,
        artworkUrl: t.artworkUrl,
        genre: t.genre,
        releaseYear: t.releaseYear,
        explicit: t.explicit,
        source: t.source,
        trackCount: 1,
        tracks: [t],
        latestAddedAt: t.addedAt || 0,
      });
    }
  }
  const albums = Array.from(map.values());
  // Sort each album's tracks once after grouping (O(N log K) instead of O(N^2 log N))
  for (const album of albums) {
    if (album.tracks && album.tracks.length > 1) {
      album.tracks.sort(
        (a, b) =>
          (a.trackNumber || 999) - (b.trackNumber || 999) ||
          a.title.localeCompare(b.title, 'fr')
      );
    }
  }
  return albums.sort((a, b) => {
    const diff = (b.trackCount || 0) - (a.trackCount || 0);
    if (diff !== 0) return diff;
    return a.title.localeCompare(b.title, 'fr');
  });
}

export function groupTracksIntoArtists(tracks: Track[]) {
  const map = new Map<
    string,
    { name: string; artworkUrl: string; count: number; albumSet: Set<string> }
  >();
  for (const t of tracks) {
    const primaryArtist = stripFeaturing(t.artist) || t.artist;
    const key = normalizeGroupKey(primaryArtist);
    const prev = map.get(key);
    if (prev) {
      prev.count += 1;
      if (t.album) prev.albumSet.add(normalizeGroupKey(t.album));
      if (!prev.artworkUrl.startsWith('http') && t.artworkUrl.startsWith('http')) {
        prev.artworkUrl = t.artworkUrl;
      }
    } else {
      map.set(key, {
        name: primaryArtist,
        artworkUrl: t.artworkUrl,
        count: 1,
        albumSet: new Set(t.album ? [normalizeGroupKey(t.album)] : []),
      });
    }
  }
  return Array.from(map.values())
    .map((a) => ({
      name: a.name,
      artworkUrl: a.artworkUrl,
      count: a.count,
      albumCount: a.albumSet.size,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fr'));
}

function AutoClassifyButton({ forceAll = false }: { forceAll?: (boolean) | undefined }) {
  const { enrichLibraryMetadata, isEnrichingMetadata, enrichProgress } = useMusic();
  return (
    <button
      type="button"
      onClick={() => enrichLibraryMetadata(forceAll)}
      disabled={isEnrichingMetadata}
      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] border border-[var(--am-border-strong)] text-[13px] font-semibold text-[var(--am-text)] disabled:opacity-60 transition-colors cursor-pointer"
    >
      {isEnrichingMetadata ? (
        <Loader2 className="w-4 h-4 animate-spin text-[var(--am-accent)]" />
      ) : (
        <Sparkles className="w-4 h-4 text-[var(--am-accent)]" />
      )}
      {isEnrichingMetadata && enrichProgress
        ? `Classement ${enrichProgress.current}/${enrichProgress.total}…`
        : 'Classer Albums & Artistes'}
    </button>
  );
}

type AlbumSort = 'tracks' | 'recent' | 'title' | 'artist';

export function LibraryAlbumsView() {
  const { allLibraryTracks, navigate, playQueue } = useMusic();
  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState<AlbumSort>('tracks');

  const allAlbums = useMemo<Album[]>(
    () => groupTracksIntoAlbums(allLibraryTracks),
    [allLibraryTracks]
  );

  const albums = useMemo(() => {
    const q = normFilter(filterText);
    const filtered = q
      ? allAlbums.filter(
          (a) => normFilter(a.title).includes(q) || normFilter(a.artist).includes(q)
        )
      : allAlbums;

    if (sortBy === 'recent') {
      return [...filtered].sort((a, b) => (b.latestAddedAt || 0) - (a.latestAddedAt || 0));
    }
    if (sortBy === 'title') {
      return [...filtered].sort((a, b) => a.title.localeCompare(b.title, 'fr'));
    }
    if (sortBy === 'artist') {
      return [...filtered].sort(
        (a, b) => a.artist.localeCompare(b.artist, 'fr') || a.title.localeCompare(b.title, 'fr')
      );
    }
    return filtered;
  }, [allAlbums, filterText, sortBy]);

  const { visible, hasMore, loadMore, sentinelRef } = useProgressiveCount(
    albums.length,
    48,
    `${sortBy}:${filterText}`
  );

  return (
    <div className="px-5 md:px-10 pb-24 pt-3 md:pt-4 max-w-[1440px] mx-auto space-y-5">
      <header className="border-b border-[var(--am-border)] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] md:text-[36px] font-bold tracking-[-0.03em]">Albums</h1>
          <p className="text-[13.5px] text-[var(--am-text-secondary)]">
            {albums.length} album{albums.length > 1 ? 's' : ''} dans votre bibliothèque
          </p>
        </div>
        {allLibraryTracks.length > 0 && <AutoClassifyButton forceAll />}
      </header>

      {allAlbums.length > 6 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[var(--am-text-tertiary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Rechercher un album ou artiste…"
              className="w-full pl-9 pr-8 py-2 rounded-full md:rounded-xl bg-[var(--am-bg-subtle)] border border-[var(--am-border)] text-[14px] text-[var(--am-text)] placeholder:text-[var(--am-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40"
            />
            {filterText && (
              <button
                type="button"
                onClick={() => setFilterText('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--am-text-tertiary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'tracks', label: 'Complets' },
                { id: 'recent', label: 'Récents' },
                { id: 'title', label: 'A–Z' },
                { id: 'artist', label: 'Artiste' },
              ] as { id: AlbumSort; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer ${
                  sortBy === opt.id
                    ? 'bg-[var(--am-accent)] text-white'
                    : 'bg-[var(--am-bg-subtle)] text-[var(--am-text-secondary)] hover:text-[var(--am-text)] border border-[var(--am-border)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {allAlbums.length === 0 ? (
        <EmptyLibraryState
          icon={<Disc3 className="w-7 h-7" />}
          title="Aucun album enregistré"
          description="Les albums des morceaux que vous ajoutez, importez ou aimez apparaissent automatiquement ici."
          action={
            <button
              type="button"
              onClick={() => navigate({ section: 'telegram' })}
              className="px-5 py-2 rounded-lg bg-[var(--am-accent)] text-white text-[13.5px] font-semibold cursor-pointer"
            >
              Configurer ma bibliothèque
            </button>
          }
        />
      ) : albums.length === 0 ? (
        <div className="py-14 text-center space-y-1.5">
          <p className="text-[16px] font-semibold">Aucun album pour « {filterText} »</p>
          <button
            type="button"
            onClick={() => setFilterText('')}
            className="text-[13.5px] font-semibold text-[var(--am-accent)] hover:underline cursor-pointer"
          >
            Réinitialiser le filtre
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5">
            {albums.slice(0, visible).map((album) => (
              <AlbumCard
                key={album.id}
                album={album}
                onPlayAlbum={(a) => a.tracks && playQueue(a.tracks, 0)}
              />
            ))}
          </div>

          {hasMore && (
            <div ref={sentinelRef} className="pt-5 flex justify-center">
              <button
                type="button"
                onClick={loadMore}
                className="px-5 py-2 rounded-full bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] border border-[var(--am-border)] text-[13px] font-semibold text-[var(--am-accent)] transition-colors cursor-pointer"
              >
                Afficher plus ({albums.length - visible} albums)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

type ArtistSort = 'count' | 'name';

export function LibraryArtistsView() {
  const { allLibraryTracks, navigate } = useMusic();
  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState<ArtistSort>('count');

  const allArtists = useMemo(() => groupTracksIntoArtists(allLibraryTracks), [allLibraryTracks]);

  const artists = useMemo(() => {
    const q = normFilter(filterText);
    const filtered = q ? allArtists.filter((a) => normFilter(a.name).includes(q)) : allArtists;
    if (sortBy === 'name') {
      return [...filtered].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    }
    return filtered;
  }, [allArtists, filterText, sortBy]);

  const { visible, hasMore, loadMore, sentinelRef } = useProgressiveCount(
    artists.length,
    48,
    `${sortBy}:${filterText}`
  );

  return (
    <div className="px-5 md:px-10 pb-24 pt-3 md:pt-4 max-w-[1440px] mx-auto space-y-5">
      <header className="border-b border-[var(--am-border)] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] md:text-[36px] font-bold tracking-[-0.03em]">Artistes</h1>
          <p className="text-[13.5px] text-[var(--am-text-secondary)]">
            {artists.length} artiste{artists.length > 1 ? 's' : ''}
          </p>
        </div>
        {allLibraryTracks.length > 0 && <AutoClassifyButton forceAll />}
      </header>

      {allArtists.length > 6 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[var(--am-text-tertiary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Rechercher un artiste…"
              className="w-full pl-9 pr-8 py-2 rounded-full md:rounded-xl bg-[var(--am-bg-subtle)] border border-[var(--am-border)] text-[14px] text-[var(--am-text)] placeholder:text-[var(--am-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40"
            />
            {filterText && (
              <button
                type="button"
                onClick={() => setFilterText('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--am-text-tertiary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'count', label: 'Plus de titres' },
                { id: 'name', label: 'A–Z' },
              ] as { id: ArtistSort; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer ${
                  sortBy === opt.id
                    ? 'bg-[var(--am-accent)] text-white'
                    : 'bg-[var(--am-bg-subtle)] text-[var(--am-text-secondary)] hover:text-[var(--am-text)] border border-[var(--am-border)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {allArtists.length === 0 ? (
        <EmptyLibraryState
          icon={<Music2 className="w-7 h-7" />}
          title="Aucun artiste dans la bibliothèque"
          description="Ajoutez des morceaux ou importez vos fichiers audio pour voir vos artistes organisés ici."
        />
      ) : artists.length === 0 ? (
        <div className="py-14 text-center space-y-1.5">
          <p className="text-[16px] font-semibold">Aucun artiste pour « {filterText} »</p>
          <button
            type="button"
            onClick={() => setFilterText('')}
            className="text-[13.5px] font-semibold text-[var(--am-accent)] hover:underline cursor-pointer"
          >
            Réinitialiser le filtre
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5 sm:gap-6">
            {artists.slice(0, visible).map((artist) => (
              <div
                key={artist.name}
                onClick={() => navigate({ section: 'artist_detail', artistName: artist.name })}
                className="group cursor-pointer flex flex-col items-center text-center active:scale-95 transition-transform"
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
                  {artist.albumCount > 0
                    ? `${artist.albumCount} album${artist.albumCount > 1 ? 's' : ''} • `
                    : ''}
                  {artist.count} morceau{artist.count > 1 ? 'x' : ''}
                </p>
              </div>
            ))}
          </div>

          {hasMore && (
            <div ref={sentinelRef} className="pt-5 flex justify-center">
              <button
                type="button"
                onClick={loadMore}
                className="px-5 py-2 rounded-full bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] border border-[var(--am-border)] text-[13px] font-semibold text-[var(--am-accent)] transition-colors cursor-pointer"
              >
                Afficher plus ({artists.length - visible} artistes)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Dedicated Apple Music Playlists Hub (essential on iPhone to view/create ALL playlists!) */
export function LibraryPlaylistsView() {
  const { playlists, getTrackById, createPlaylist, playQueue, navigate } = useMusic();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const pl = createPlaylist(name.trim());
    setName('');
    setCreating(false);
    navigate({ section: 'playlist', playlistId: pl.id });
  };

  return (
    <div className="px-5 md:px-10 pb-24 pt-3 md:pt-4 max-w-[1440px] mx-auto space-y-6">
      <header className="border-b border-[var(--am-border)] pb-4 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] md:text-[36px] font-bold tracking-[-0.03em]">Playlists</h1>
          <p className="text-[13.5px] text-[var(--am-text-secondary)]">
            {playlists.length} playlist{playlists.length > 1 ? 's' : ''} personnelle
            {playlists.length > 1 ? 's' : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] text-white text-[13.5px] font-semibold active:scale-95 transition-transform cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Nouvelle
        </button>
      </header>

      {creating && (
        <form
          onSubmit={handleCreate}
          className="am-fade-scale p-4 rounded-2xl bg-[var(--am-bg-subtle)] border border-[var(--am-border)] flex flex-col sm:flex-row gap-2.5 max-w-lg"
        >
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nom de votre playlist (ex. Voiture, Sport…)"
            className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--am-bg)] border border-[var(--am-border-strong)] text-[14px] text-[var(--am-text)] focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-4 py-2 rounded-xl bg-[var(--am-accent)] disabled:opacity-45 text-white text-[13.5px] font-semibold cursor-pointer"
            >
              Créer
            </button>
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setName('');
              }}
              className="px-3 py-2 rounded-xl bg-[var(--am-bg-hover)] text-[13px] font-medium text-[var(--am-text-secondary)] cursor-pointer"
            >
              Annuler
            </button>
          </div>
        </form>
      )}

      {playlists.length === 0 ? (
        <EmptyLibraryState
          icon={<ListMusic className="w-7 h-7" />}
          title="Aucune playlist pour le moment"
          description="Créez votre première playlist pour regrouper vos sons préférés par ambiance."
          action={
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="px-5 py-2 rounded-lg bg-[var(--am-accent)] text-white text-[13.5px] font-semibold cursor-pointer"
            >
              Créer une playlist
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5">
          {playlists.map((pl) => {
            const plTracks = pl.trackIds
              .map((id) => getTrackById(id))
              .filter((t): t is Track => Boolean(t));
            return (
              <div
                key={pl.id}
                onClick={() => navigate({ section: 'playlist', playlistId: pl.id })}
                className="group cursor-pointer select-none flex flex-col active:scale-[0.96] transition-transform"
              >
                <div
                  className="relative aspect-square w-full rounded-[12px] overflow-hidden bg-[var(--am-bg-subtle)] transition-transform duration-300 group-hover:scale-[1.015]"
                  style={{ boxShadow: '0 4px 16px rgba(0,0,0,0.09)' }}
                >
                  <PlaylistArtwork
                    tracks={plTracks}
                    gradient={pl.gradient}
                    coverUrl={pl.coverUrl}
                    size="lg"
                  />
                  {plTracks.length > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        playQueue(plTracks, 0);
                      }}
                      aria-label={`Lire ${pl.name}`}
                      className="absolute bottom-2.5 left-2.5 w-9 h-9 rounded-full bg-white/85 dark:bg-black/65 backdrop-blur-md text-[var(--am-accent)] flex items-center justify-center opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all shadow-md"
                    >
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </button>
                  )}
                </div>
                <p className="mt-2 text-[14px] font-semibold truncate">{pl.name}</p>
                <p className="text-[12px] text-[var(--am-text-secondary)]">
                  {plTracks.length} morceau{plTracks.length > 1 ? 'x' : ''}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function LocalFilesView() {
  const { localTracks, handleImportFiles, isImportingLocal } = useMusic();
  const inputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="px-5 md:px-10 pb-24 pt-3 md:pt-4 max-w-[1440px] mx-auto space-y-8">
      <header className="border-b border-[var(--am-border)] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-500 text-[12px] font-bold uppercase tracking-[0.06em] mb-1">
            <HardDrive className="w-3.5 h-3.5" />
            Stockage local IndexedDB
          </div>
          <h1 className="text-[32px] md:text-[36px] font-bold tracking-[-0.03em]">
            Fichiers locaux
          </h1>
          <p className="text-[13.5px] text-[var(--am-text-secondary)]">
            {localTracks.length} fichier{localTracks.length > 1 ? 's' : ''} audio importé
            {localTracks.length > 1 ? 's' : ''} (MP3, M4A, WAV, FLAC, OGG)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {localTracks.length > 0 && <ActionBar tracks={localTracks} />}
          {localTracks.length > 0 && <AutoClassifyButton forceAll />}
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            disabled={isImportingLocal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--am-bg-subtle)] border border-[var(--am-border-strong)] hover:bg-[var(--am-bg-hover)] text-[var(--am-text)] text-[13.5px] font-semibold transition-colors cursor-pointer"
          >
            <FolderUp className="w-4 h-4 text-emerald-500" />
            Importer un dossier
          </button>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={isImportingLocal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
          >
            {isImportingLocal ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            Importer des fichiers
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.aac"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) handleImportFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={folderInputRef}
            type="file"
            {...{ webkitdirectory: '' }}
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) handleImportFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      {/* Drag & Drop Dropzone */}
      <div
        onClick={() => inputRef.current?.click()}
        className="rounded-[16px] border-2 border-dashed border-[var(--am-border-strong)] hover:border-[var(--am-accent)] bg-[var(--am-bg-subtle)]/70 p-8 text-center cursor-pointer transition-colors"
      >
        <div className="w-12 h-12 rounded-2xl bg-[var(--am-accent-soft)] text-[var(--am-accent)] flex items-center justify-center mx-auto mb-3">
          {isImportingLocal ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : (
            <FolderUp className="w-6 h-6" />
          )}
        </div>
        <h3 className="text-[16px] font-semibold">
          {isImportingLocal
            ? 'Lecture des tags ID3 et pochettes en cours…'
            : 'Glissez-déposez vos fichiers audio ici'}
        </h3>
        <p className="text-[13px] text-[var(--am-text-secondary)] mt-1 max-w-lg mx-auto">
          Les titres, artistes, albums et pochettes ID3 sont extraits automatiquement (avec recherche
          automatique de pochette HD si absente) et sauvegardés hors ligne dans votre navigateur.
        </p>
      </div>

      {localTracks.length > 0 && (
        <div className="space-y-0.5">
          {localTracks.map((track, idx) => (
            <TrackRow key={track.id} track={track} index={idx} contextQueue={localTracks} />
          ))}
        </div>
      )}
    </div>
  );
}

export function PlaylistDetailView({ playlistId }: { playlistId: string }) {
  const {
    playlists,
    getTrackById,
    renamePlaylist,
    deletePlaylist,
    downloadTracksOffline,
    navigate,
  } = useMusic();
  const playlist = playlists.find((p) => p.id === playlistId);

  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [filterText, setFilterText] = useState('');

  useEffect(() => {
    setEditingName(false);
    setConfirmDelete(false);
    setFilterText('');
  }, [playlistId]);

  if (!playlist) {
    return (
      <div className="p-10 text-center text-[var(--am-text-secondary)]">
        Playlist introuvable.
      </div>
    );
  }

  const allTracks = playlist.trackIds
    .map((id) => getTrackById(id))
    .filter((t): t is Track => Boolean(t));

  const q = normFilter(filterText);
  const tracks = q
    ? allTracks.filter(
        (t) =>
          normFilter(t.title).includes(q) ||
          normFilter(t.artist).includes(q) ||
          normFilter(t.album).includes(q)
      )
    : allTracks;

  const totalDur = allTracks.reduce((sum, t) => sum + (t.duration || 0), 0);

  const saveRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftName.trim()) {
      renamePlaylist(playlist.id, draftName.trim());
    }
    setEditingName(false);
  };

  return (
    <div className="px-5 md:px-10 pb-24 pt-5 md:pt-6 max-w-[1440px] mx-auto space-y-7">
      {/* Apple Music Playlist Hero with 2x2 Mosaic Artwork */}
      <div className="flex flex-col md:flex-row items-center md:items-end gap-7">
        <div
          className="w-52 h-52 sm:w-60 sm:h-60 rounded-[14px] overflow-hidden shrink-0"
          style={{
            boxShadow: 'var(--am-shadow-art)',
          }}
        >
          <PlaylistArtwork
            tracks={allTracks}
            gradient={playlist.gradient}
            coverUrl={playlist.coverUrl}
            size="lg"
          />
        </div>

        <div className="flex-1 text-center md:text-left space-y-2 min-w-0 w-full">
          <p className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-[var(--am-accent)]">
            Playlist
          </p>

          {editingName ? (
            <form
              onSubmit={saveRename}
              className="flex items-center justify-center md:justify-start gap-2"
            >
              <input
                type="text"
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[var(--am-bg-subtle)] border border-[var(--am-accent)] text-[22px] font-bold text-[var(--am-text)] focus:outline-none max-w-sm w-full"
              />
              <button
                type="submit"
                className="p-2 rounded-full bg-[var(--am-accent)] text-white cursor-pointer"
                aria-label="Valider le nom"
              >
                <Check className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setEditingName(false)}
                className="p-2 rounded-full bg-[var(--am-bg-subtle)] text-[var(--am-text-secondary)] cursor-pointer"
                aria-label="Annuler"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <div className="flex items-center justify-center md:justify-start gap-2">
              <h1 className="text-[28px] sm:text-[36px] font-bold tracking-[-0.03em] leading-tight truncate">
                {playlist.name}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setDraftName(playlist.name);
                  setEditingName(true);
                }}
                title="Renommer la playlist"
                className="p-1.5 rounded-full text-[var(--am-text-tertiary)] hover:text-[var(--am-text)] hover:bg-[var(--am-bg-hover)] transition-colors cursor-pointer shrink-0"
              >
                <Pencil className="w-4 h-4" />
              </button>
            </div>
          )}

          {playlist.description && (
            <p className="text-[14.5px] text-[var(--am-text-secondary)] max-w-xl">
              {playlist.description}
            </p>
          )}
          <p className="text-[13px] text-[var(--am-text-tertiary)]">
            {allTracks.length} morceau{allTracks.length > 1 ? 'x' : ''}
            {allTracks.length > 0 && ` • ${formatTotalDuration(totalDur)}`}
          </p>

          <div className="pt-3 flex flex-wrap items-center justify-center md:justify-start gap-2.5">
            <ActionBar
              tracks={tracks}
              extra={
                <>
                  {allTracks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => downloadTracksOffline(allTracks)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--am-bg-subtle)] border border-[var(--am-border)] hover:bg-[var(--am-bg-hover)] text-[13px] font-semibold text-[var(--am-text)] transition-colors cursor-pointer"
                    >
                      <ArrowDownCircle className="w-4 h-4 text-[var(--am-accent)]" />
                      Hors-ligne
                    </button>
                  )}
                  {confirmDelete ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => deletePlaylist(playlist.id)}
                        className="px-3.5 py-2 rounded-lg bg-red-500 text-white text-[13px] font-semibold cursor-pointer"
                      >
                        Confirmer
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-3 py-2 rounded-lg bg-[var(--am-bg-subtle)] text-[13px] text-[var(--am-text-secondary)] cursor-pointer"
                      >
                        Annuler
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-medium text-[var(--am-text-secondary)] hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      Supprimer
                    </button>
                  )}
                </>
              }
            />
          </div>
        </div>
      </div>

      {/* Filter inside playlist when > 8 songs */}
      {allTracks.length > 8 && (
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[var(--am-text-tertiary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Rechercher dans cette playlist…"
            className="w-full pl-9 pr-8 py-2 rounded-full md:rounded-xl bg-[var(--am-bg-subtle)] border border-[var(--am-border)] text-[14px] text-[var(--am-text)] placeholder:text-[var(--am-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40"
          />
          {filterText && (
            <button
              type="button"
              onClick={() => setFilterText('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--am-text-tertiary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Tracks */}
      {allTracks.length === 0 ? (
        <EmptyLibraryState
          icon={<ListMusic className="w-7 h-7" />}
          title="Cette playlist est vide"
          description="Cliquez sur « ••• » à côté de n’importe quel morceau pour l’ajouter à cette playlist."
          action={
            <button
              type="button"
              onClick={() => navigate({ section: 'search' })}
              className="px-5 py-2 rounded-lg bg-[var(--am-accent)] text-white text-[13.5px] font-semibold cursor-pointer"
            >
              Rechercher des morceaux
            </button>
          }
        />
      ) : tracks.length === 0 ? (
        <div className="py-10 text-center text-[14px] text-[var(--am-text-secondary)]">
          Aucun morceau ne correspond à « {filterText} ».
        </div>
      ) : (
        <div className="space-y-0.5">
          {tracks.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              index={idx}
              contextQueue={tracks}
              playlistId={playlist.id}
            />
          ))}
        </div>
      )}
    </div>
  );
}
