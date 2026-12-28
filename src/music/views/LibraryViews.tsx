import { useMemo, useRef } from 'react';
import {
  ArrowDownCircle,
  Disc3,
  FolderUp,
  HardDrive,
  Heart,
  ListMusic,
  Loader2,
  Music2,
  Play,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Album, Track } from '../types/music';
import { useMusic } from '../context/MusicContext';
import { TrackRow } from '../components/TrackRow';
import { AlbumCard } from '../components/AlbumCard';
import { PlaylistArtwork } from '../components/PlaylistArtwork';
import { formatTotalDuration } from '../utils/format';
import { stripFeaturing } from '../services/metadataEnricher';

function ActionBar({ tracks, extra }: { tracks: Track[]; extra?: (React.ReactNode) | undefined }) {
  const { playQueue } = useMusic();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={tracks.length === 0}
        onClick={() => playQueue(tracks, 0, false)}
        className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] disabled:opacity-40 text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
      >
        <Play className="w-4 h-4 fill-current" />
        Lecture
      </button>
      <button
        type="button"
        disabled={tracks.length === 0}
        onClick={() => playQueue(tracks, 0, true)}
        className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] disabled:opacity-40 text-[var(--am-accent)] text-[13.5px] font-semibold transition-colors cursor-pointer border border-[var(--am-border)]"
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

export function LibrarySongsView({ mode }: { mode: 'recent' | 'songs' | 'favorites' }) {
  const { allLibraryTracks, favoriteIds, navigate } = useMusic();

  const tracks = useMemo(() => {
    if (mode === 'favorites') {
      return allLibraryTracks.filter((t) => favoriteIds.has(t.id));
    }
    if (mode === 'songs') {
      return [...allLibraryTracks].sort((a, b) => a.title.localeCompare(b.title, 'fr'));
    }
    return allLibraryTracks;
  }, [allLibraryTracks, favoriteIds, mode]);

  const title =
    mode === 'favorites'
      ? 'Morceaux favoris'
      : mode === 'recent'
      ? 'Ajouts récents'
      : 'Morceaux';

  return (
    <div className="px-6 md:px-10 pb-24 pt-4 max-w-[1440px] mx-auto space-y-6">
      <header className="border-b border-[var(--am-border)] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] md:text-[36px] font-bold tracking-[-0.03em]">{title}</h1>
          <p className="text-[13.5px] text-[var(--am-text-secondary)] mt-0.5">
            {tracks.length} morceau{tracks.length > 1 ? 'x' : ''}
            {tracks.length > 0 &&
              ` • ${formatTotalDuration(tracks.reduce((acc, t) => acc + (t.duration || 0), 0))}`}
          </p>
        </div>
        {tracks.length > 0 && <ActionBar tracks={tracks} />}
      </header>

      {tracks.length === 0 ? (
        <EmptyLibraryState
          icon={mode === 'favorites' ? <Heart className="w-7 h-7" /> : <Music2 className="w-7 h-7" />}
          title={mode === 'favorites' ? 'Aucun favori pour le moment' : 'Votre bibliothèque est vide'}
          description={
            mode === 'favorites'
              ? 'Touchez le cœur sur n’importe quel morceau pour le retrouver ici instantanément.'
              : 'Importez votre bibliothèque depuis les réglages pour retrouver tous vos morceaux ici.'
          }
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
      ) : (
        <div className="space-y-0.5">
          {tracks.map((track, idx) => (
            <TrackRow key={track.id} track={track} index={idx} contextQueue={tracks} />
          ))}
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
      const nextTracks = [...(existing.tracks || []), t].sort(
        (a, b) => (a.trackNumber || 999) - (b.trackNumber || 999)
      );
      existing.tracks = nextTracks;
      existing.trackCount = nextTracks.length;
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
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    // Show multi-track albums first, then alphabetical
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

export function LibraryAlbumsView() {
  const { allLibraryTracks, navigate, playQueue } = useMusic();

  const albums = useMemo<Album[]>(
    () => groupTracksIntoAlbums(allLibraryTracks),
    [allLibraryTracks]
  );

  return (
    <div className="px-6 md:px-10 pb-24 pt-4 max-w-[1440px] mx-auto space-y-6">
      <header className="border-b border-[var(--am-border)] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] md:text-[36px] font-bold tracking-[-0.03em]">Albums</h1>
          <p className="text-[13.5px] text-[var(--am-text-secondary)]">
            {albums.length} album{albums.length > 1 ? 's' : ''} dans votre bibliothèque
          </p>
        </div>
        {allLibraryTracks.length > 0 && <AutoClassifyButton forceAll />}
      </header>

      {albums.length === 0 ? (
        <EmptyLibraryState
          icon={<Disc3 className="w-7 h-7" />}
          title="Aucun album enregistré"
          description="Les albums des morceaux que vous ajoutez, importez ou aimez apparaissent automatiquement ici."
          action={
            <button
              type="button"
              onClick={() => navigate({ section: 'browse' })}
              className="px-5 py-2 rounded-lg bg-[var(--am-accent)] text-white text-[13.5px] font-semibold cursor-pointer"
            >
              Découvrir des albums
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
          {albums.map((album) => (
            <AlbumCard
              key={album.id}
              album={album}
              onPlayAlbum={(a) => a.tracks && playQueue(a.tracks, 0)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function LibraryArtistsView() {
  const { allLibraryTracks, navigate } = useMusic();

  const artists = useMemo(() => groupTracksIntoArtists(allLibraryTracks), [allLibraryTracks]);

  return (
    <div className="px-6 md:px-10 pb-24 pt-4 max-w-[1440px] mx-auto space-y-6">
      <header className="border-b border-[var(--am-border)] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] md:text-[36px] font-bold tracking-[-0.03em]">Artistes</h1>
          <p className="text-[13.5px] text-[var(--am-text-secondary)]">
            {artists.length} artiste{artists.length > 1 ? 's' : ''}
          </p>
        </div>
        {allLibraryTracks.length > 0 && <AutoClassifyButton forceAll />}
      </header>

      {artists.length === 0 ? (
        <EmptyLibraryState
          icon={<Music2 className="w-7 h-7" />}
          title="Aucun artiste dans la bibliothèque"
          description="Ajoutez des morceaux ou importez vos fichiers audio pour voir vos artistes organisés ici."
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6">
          {artists.map((artist) => (
            <div
              key={artist.name}
              onClick={() => navigate({ section: 'artist_detail', artistName: artist.name })}
              className="group cursor-pointer flex flex-col items-center text-center"
            >
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full overflow-hidden shadow-md bg-[var(--am-bg-subtle)] group-hover:scale-[1.03] transition-transform">
                <img
                  src={artist.artworkUrl}
                  alt={artist.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <p className="mt-2.5 text-[14px] font-semibold truncate max-w-full">{artist.name}</p>
              <p className="text-[12px] text-[var(--am-text-tertiary)]">
                {artist.albumCount > 0 ? `${artist.albumCount} album${artist.albumCount > 1 ? 's' : ''} • ` : ''}
                {artist.count} morceau{artist.count > 1 ? 'x' : ''}
              </p>
            </div>
          ))}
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
    <div className="px-6 md:px-10 pb-24 pt-4 max-w-[1440px] mx-auto space-y-8">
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
            {...{ webkitdirectory: "" }}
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
  const { playlists, getTrackById, deletePlaylist, downloadTracksOffline, navigate } = useMusic();
  const playlist = playlists.find((p) => p.id === playlistId);

  if (!playlist) {
    return (
      <div className="p-10 text-center text-[var(--am-text-secondary)]">
        Playlist introuvable.
      </div>
    );
  }

  const tracks = playlist.trackIds
    .map((id) => getTrackById(id))
    .filter((t): t is Track => Boolean(t));

  const totalDur = tracks.reduce((sum, t) => sum + (t.duration || 0), 0);

  return (
    <div className="px-6 md:px-10 pb-24 pt-6 max-w-[1440px] mx-auto space-y-8">
      {/* Apple Music Playlist Hero with 2x2 Mosaic Artwork */}
      <div className="flex flex-col md:flex-row items-center md:items-end gap-7">
        <div
          className="w-52 h-52 sm:w-60 sm:h-60 rounded-[14px] overflow-hidden shrink-0"
          style={{
            boxShadow: 'var(--am-shadow-art)',
          }}
        >
          <PlaylistArtwork
            tracks={tracks}
            gradient={playlist.gradient}
            coverUrl={playlist.coverUrl}
            size="lg"
          />
        </div>

        <div className="flex-1 text-center md:text-left space-y-2 min-w-0">
          <p className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-[var(--am-accent)]">
            Playlist
          </p>
          <h1 className="text-[28px] sm:text-[36px] font-bold tracking-[-0.03em] leading-tight">
            {playlist.name}
          </h1>
          {playlist.description && (
            <p className="text-[14.5px] text-[var(--am-text-secondary)] max-w-xl">
              {playlist.description}
            </p>
          )}
          <p className="text-[13px] text-[var(--am-text-tertiary)]">
            {tracks.length} morceau{tracks.length > 1 ? 'x' : ''}
            {tracks.length > 0 && ` • ${formatTotalDuration(totalDur)}`}
          </p>

          <div className="pt-3 flex flex-wrap items-center justify-center md:justify-start gap-3">
            <ActionBar
              tracks={tracks}
              extra={
                <>
                  {tracks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => downloadTracksOffline(tracks)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--am-bg-subtle)] border border-[var(--am-border)] hover:bg-[var(--am-bg-hover)] text-[13px] font-semibold text-[var(--am-text)] transition-colors cursor-pointer"
                    >
                      <ArrowDownCircle className="w-4 h-4 text-[var(--am-accent)]" />
                      Hors-ligne
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deletePlaylist(playlist.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-medium text-[var(--am-text-secondary)] hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    Supprimer
                  </button>
                </>
              }
            />
          </div>
        </div>
      </div>

      {/* Tracks */}
      {tracks.length === 0 ? (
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
