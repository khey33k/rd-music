import type { Track } from '../types/music';
import { buildTelegramStreamUrl, canStreamTelegram } from './telegramBridge';

const CACHE_NAME = 'apple-music-offline-audio-v1';
const INDEX_KEY = 'am_offline_track_ids_v1';

const offlineBlobUrls = new Map<string, string>();

function cacheKeyFor(trackId: string): string {
  return `https://offline.apple-music.local/audio/${encodeURIComponent(trackId)}`;
}

export function loadOfflineIds(): string[] {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function saveOfflineIds(ids: string[]): void {
  localStorage.setItem(INDEX_KEY, JSON.stringify(Array.from(new Set(ids))));
}

export async function downloadTrackForOffline(
  track: Track,
  telegramToken?: (string) | undefined
): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  if (track.source === 'local') return true; // Local files are already offline in IndexedDB

  let fetchUrl = track.audioUrl;
  if (track.source === 'telegram' && track.telegramFileId) {
    if (!canStreamTelegram(telegramToken)) {
      throw new Error('Connectez-vous à Synchro Cloud pour télécharger ce morceau.');
    }
    fetchUrl = buildTelegramStreamUrl(telegramToken, track.telegramFileId);
  }
  if (!fetchUrl) return false;

  const res = await fetch(fetchUrl);
  if (!res.ok) {
    throw new Error(`Téléchargement impossible (HTTP ${res.status})`);
  }

  const blob = await res.blob();
  const contentType = blob.type && blob.type.startsWith('audio/') ? blob.type : 'audio/mpeg';
  const cache = await caches.open(CACHE_NAME);
  await cache.put(
    cacheKeyFor(track.id),
    new Response(blob, {
      status: 200,
      headers: { 'Content-Type': contentType, 'Content-Length': String(blob.size) },
    })
  );

  // Refresh in-memory blob URL if any
  const prevUrl = offlineBlobUrls.get(track.id);
  if (prevUrl) URL.revokeObjectURL(prevUrl);
  offlineBlobUrls.set(track.id, URL.createObjectURL(blob));

  const ids = loadOfflineIds();
  if (!ids.includes(track.id)) {
    saveOfflineIds([track.id, ...ids]);
  }
  return true;
}

export async function getOfflineAudioUrl(trackId: string): Promise<string | null> {
  const existing = offlineBlobUrls.get(trackId);
  if (existing) return existing;
  if (typeof caches === 'undefined') return null;

  try {
    const cache = await caches.open(CACHE_NAME);
    const match = await cache.match(cacheKeyFor(trackId));
    if (!match) return null;
    const blob = await match.blob();
    const url = URL.createObjectURL(blob);
    offlineBlobUrls.set(trackId, url);
    return url;
  } catch {
    return null;
  }
}

export async function removeOfflineTrack(trackId: string): Promise<void> {
  const existing = offlineBlobUrls.get(trackId);
  if (existing) {
    URL.revokeObjectURL(existing);
    offlineBlobUrls.delete(trackId);
  }
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.delete(cacheKeyFor(trackId));
    } catch {
      // ignore
    }
  }
  saveOfflineIds(loadOfflineIds().filter((id) => id !== trackId));
}

export async function clearAllOfflineTracks(): Promise<void> {
  for (const url of offlineBlobUrls.values()) {
    URL.revokeObjectURL(url);
  }
  offlineBlobUrls.clear();
  if (typeof caches !== 'undefined') {
    try {
      await caches.delete(CACHE_NAME);
    } catch {
      // ignore
    }
  }
  saveOfflineIds([]);
}
