import type { Track } from '../types/music';
import { generateFallbackArtwork } from '../utils/format';
import { parseAudioFile } from './id3Parser';
import { isGenericAlbum, isGenericArtist } from './itunesApi';
import { batchEnrichTracks, lookupBestMetadata } from './metadataEnricher';

const DB_NAME = 'apple-music-local-db';
const DB_VERSION = 1;
const STORE_NAME = 'local_tracks';

interface StoredLocalTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string;
  duration: number;
  genre?: (string) | undefined;
  releaseYear?: (string) | undefined;
  trackNumber?: (number) | undefined;
  explicit?: (boolean) | undefined;
  addedAt: number;
  audioQuality: 'Lossless' | 'MP3';
  blob: Blob;
}

const activeBlobUrls = new Map<string, string>();

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function hydrateTrack(stored: StoredLocalTrack): Track {
  let blobUrl = activeBlobUrls.get(stored.id);
  if (!blobUrl) {
    blobUrl = URL.createObjectURL(stored.blob);
    activeBlobUrls.set(stored.id, blobUrl);
  }
  return {
    id: stored.id,
    localFileId: stored.id,
    title: stored.title,
    artist: stored.artist,
    album: stored.album,
    artworkUrl: stored.artworkUrl,
    audioUrl: blobUrl,
    duration: stored.duration,
    source: 'local',
    genre: stored.genre,
    releaseYear: stored.releaseYear,
    trackNumber: stored.trackNumber,
    explicit: stored.explicit,
    addedAt: stored.addedAt,
    audioQuality: stored.audioQuality,
  };
}

export async function loadLocalTracks(): Promise<Track[]> {
  try {
    const db = await openDb();
    return await new Promise<Track[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as StoredLocalTrack[]).sort((a, b) => b.addedAt - a.addedAt);
        resolve(items.map(hydrateTrack));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function importLocalFiles(files: FileList | File[]): Promise<Track[]> {
  const fileArray = Array.from(files).filter(
    (f) => f.type.startsWith('audio/') || /\.(mp3|m4a|wav|flac|ogg|aac|opus)$/i.test(f.name)
  );
  if (fileArray.length === 0) return [];

  const db = await openDb();
  const imported: Track[] = [];

  for (const file of fileArray) {
    const meta = await parseAudioFile(file);
    let title = meta.title;
    let artist = meta.artist;
    let album = meta.album;
    let artworkUrl = meta.artworkDataUrl;
    let genre = meta.genre;
    let releaseYear: string | undefined;
    let trackNumber: number | undefined;
    let explicit: boolean | undefined;

    if (!artworkUrl || isGenericAlbum(album) || isGenericArtist(artist)) {
      const enriched = await lookupBestMetadata(title, artist, meta.duration);
      if (enriched) {
        title = enriched.title;
        artist = enriched.artist;
        album = isGenericAlbum(album) ? enriched.album : album;
        artworkUrl = artworkUrl || enriched.artworkUrl;
        genre = genre || enriched.genre;
        releaseYear = enriched.releaseYear;
        trackNumber = enriched.trackNumber;
        explicit = enriched.explicit;
      }
    }

    if (!artworkUrl) {
      artworkUrl = generateFallbackArtwork(`${artist}-${title}`);
    }

    const isLossless = /\.(flac|wav|alac|aiff)$/i.test(file.name);
    const record: StoredLocalTrack = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      artist,
      album,
      artworkUrl,
      duration: meta.duration,
      genre,
      releaseYear,
      trackNumber,
      explicit,
      addedAt: Date.now(),
      audioQuality: isLossless ? 'Lossless' : 'MP3',
      blob: file,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    imported.push(hydrateTrack(record));
  }

  return imported;
}

export async function enrichLocalTracksMetadata(
  tracks: Track[],
  forceAll = false,
  onProgress?: ((current: number, total: number, matched: number) => void) | undefined,
  onBatchUpdate?: ((updatedTracks: Track[]) => void) | undefined
): Promise<{ tracks: Track[]; updatedCount: number }> {
  const result = await batchEnrichTracks(tracks, {
    forceAll,
    onProgress,
    onBatchUpdate,
  });

  if (result.updatedCount > 0) {
    const db = await openDb();
    for (const t of result.tracks) {
      const existing = await new Promise<StoredLocalTrack | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(t.id);
        req.onsuccess = () => resolve(req.result as StoredLocalTrack | undefined);
        req.onerror = () => reject(req.error);
      });
      if (
        existing &&
        (existing.album !== t.album ||
          existing.artist !== t.artist ||
          existing.artworkUrl !== t.artworkUrl)
      ) {
        const updatedRecord: StoredLocalTrack = {
          ...existing,
          title: t.title,
          artist: t.artist,
          album: t.album,
          artworkUrl: t.artworkUrl,
          genre: t.genre || existing.genre,
          releaseYear: t.releaseYear || existing.releaseYear,
          trackNumber: t.trackNumber || existing.trackNumber,
          explicit: t.explicit ?? existing.explicit,
        };
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(updatedRecord);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }
    }
  }

  return result;
}

export async function deleteLocalTrack(id: string): Promise<void> {
  const existingUrl = activeBlobUrls.get(id);
  if (existingUrl) {
    URL.revokeObjectURL(existingUrl);
    activeBlobUrls.delete(id);
  }
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function updateLocalTrackMetadata(
  id: string,
  updates: Partial<Pick<Track, 'title' | 'artist' | 'album' | 'artworkUrl' | 'releaseYear' | 'genre'>>
): Promise<Track | null> {
  const db = await openDb();
  const existing = await new Promise<StoredLocalTrack | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve(req.result as StoredLocalTrack | undefined);
    req.onerror = () => reject(req.error);
  });
  if (!existing) return null;

  const updated: StoredLocalTrack = {
    ...existing,
    title: updates.title ?? existing.title,
    artist: updates.artist ?? existing.artist,
    album: updates.album ?? existing.album,
    artworkUrl: updates.artworkUrl ?? existing.artworkUrl,
    releaseYear: updates.releaseYear ?? existing.releaseYear,
    genre: updates.genre ?? existing.genre,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(updated);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return hydrateTrack(updated);
}
