export interface ParsedAudioMeta {
  title: string;
  artist: string;
  album: string;
  genre?: (string) | undefined;
  artworkDataUrl?: (string) | undefined;
  duration: number;
}

function decodeTextFrame(bytes: Uint8Array): string {
  if (bytes.length < 2) return '';
  const encoding = (bytes[0] ?? 0);
  const content = bytes.subarray(1);
  try {
    if (encoding === 0) {
      return new TextDecoder('iso-8859-1').decode(content).replace(/\0/g, '').trim();
    }
    if (encoding === 1) {
      return new TextDecoder('utf-16').decode(content).replace(/\0/g, '').trim();
    }
    if (encoding === 2) {
      return new TextDecoder('utf-16be').decode(content).replace(/\0/g, '').trim();
    }
    return new TextDecoder('utf-8').decode(content).replace(/\0/g, '').trim();
  } catch {
    return new TextDecoder('utf-8').decode(content).replace(/\0/g, '').trim();
  }
}

function parseApicFrame(bytes: Uint8Array): string | undefined {
  if (bytes.length < 10) return undefined;
  const encoding = (bytes[0] ?? 0);
  let idx = 1;
  // MIME type is null-terminated ISO-8859-1
  let mimeEnd = idx;
  while (mimeEnd < bytes.length && (bytes[mimeEnd] ?? 0) !== 0) mimeEnd++;
  const mime = new TextDecoder('iso-8859-1').decode(bytes.subarray(idx, mimeEnd)) || 'image/jpeg';
  idx = mimeEnd + 1;
  // Skip picture type (1 byte)
  idx += 1;
  // Skip description (null terminated; 2 bytes for UTF-16)
  if (encoding === 1 || encoding === 2) {
    while (idx + 1 < bytes.length && !((bytes[idx] ?? 0) === 0 && (bytes[idx + 1] ?? 0) === 0)) {
      idx += 2;
    }
    idx += 2;
  } else {
    while (idx < bytes.length && (bytes[idx] ?? 0) !== 0) idx++;
    idx += 1;
  }
  if (idx >= bytes.length) return undefined;

  const imageBytes = bytes.subarray(idx);
  // Limit embedded image size to 3MB to keep IndexedDB nimble
  if (imageBytes.length === 0 || imageBytes.length > 3 * 1024 * 1024) return undefined;

  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < imageBytes.length; i += chunkSize) {
    binary += String.fromCharCode(...imageBytes.subarray(i, i + chunkSize));
  }
  const safeMime = mime.includes('/') ? mime : 'image/jpeg';
  return `data:${safeMime};base64,${btoa(binary)}`;
}

function parseID3v2(buffer: ArrayBuffer): Partial<ParsedAudioMeta> {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 10) return {};
  // Check "ID3" header
  if ((bytes[0] ?? 0) !== 0x49 || (bytes[1] ?? 0) !== 0x44 || (bytes[2] ?? 0) !== 0x33) return {};

  const majorVersion = (bytes[3] ?? 0);
  const tagSize =
    (((bytes[6] ?? 0) & 0x7f) << 21) |
    (((bytes[7] ?? 0) & 0x7f) << 14) |
    (((bytes[8] ?? 0) & 0x7f) << 7) |
    ((bytes[9] ?? 0) & 0x7f);

  const end = Math.min(bytes.length, 10 + tagSize);
  let offset = 10;
  const meta: Partial<ParsedAudioMeta> = {};

  // Skip extended header if present
  if (((bytes[5] ?? 0) & 0x40) !== 0 && offset + 4 <= end) {
    const extSize =
      majorVersion === 4
        ? (((bytes[offset] ?? 0) & 0x7f) << 21) |
          (((bytes[offset + 1] ?? 0) & 0x7f) << 14) |
          (((bytes[offset + 2] ?? 0) & 0x7f) << 7) |
          ((bytes[offset + 3] ?? 0) & 0x7f)
        : ((bytes[offset] ?? 0) << 24) |
          ((bytes[offset + 1] ?? 0) << 16) |
          ((bytes[offset + 2] ?? 0) << 8) |
          (bytes[offset + 3] ?? 0);
    offset += Math.max(4, extSize);
  }

  while (offset + 10 <= end) {
    if ((bytes[offset] ?? 0) === 0) break;
    const frameId = String.fromCharCode(
      (bytes[offset] ?? 0),
      (bytes[offset + 1] ?? 0),
      (bytes[offset + 2] ?? 0),
      (bytes[offset + 3] ?? 0)
    );
    const frameSize =
      majorVersion === 4
        ? (((bytes[offset + 4] ?? 0) & 0x7f) << 21) |
          (((bytes[offset + 5] ?? 0) & 0x7f) << 14) |
          (((bytes[offset + 6] ?? 0) & 0x7f) << 7) |
          ((bytes[offset + 7] ?? 0) & 0x7f)
        : (((bytes[offset + 4] ?? 0) << 24) >>> 0) +
          ((bytes[offset + 5] ?? 0) << 16) +
          ((bytes[offset + 6] ?? 0) << 8) +
          (bytes[offset + 7] ?? 0);

    offset += 10;
    if (frameSize <= 0 || offset + frameSize > end) break;
    const frameData = bytes.subarray(offset, offset + frameSize);
    offset += frameSize;

    if (frameId === 'TIT2') meta.title = decodeTextFrame(frameData);
    else if (frameId === 'TPE1') meta.artist = decodeTextFrame(frameData);
    else if (frameId === 'TALB') meta.album = decodeTextFrame(frameData);
    else if (frameId === 'TCON') meta.genre = decodeTextFrame(frameData);
    else if (frameId === 'APIC' && !meta.artworkDataUrl) {
      meta.artworkDataUrl = parseApicFrame(frameData);
    }
  }

  return meta;
}

function parseFilename(filename: string): { title: string; artist: string } {
  const withoutExt = filename.replace(/\.[^/.]+$/, '').replace(/_/g, ' ').trim();
  const parts = withoutExt.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) {
    return {
      artist: (parts[0] ?? '').trim(),
      title: parts.slice(1).join(' - ').trim(),
    };
  }
  return {
    artist: 'Fichier local',
    title: withoutExt || 'Morceau sans titre',
  };
}

function readAudioDuration(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    const cleanup = () => URL.revokeObjectURL(url);
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      cleanup();
      resolve(0);
    };
    audio.src = url;
  });
}

export async function parseAudioFile(file: File): Promise<ParsedAudioMeta> {
  const fallback = parseFilename(file.name);
  let id3: Partial<ParsedAudioMeta> = {};

  try {
    // Only read the first 4MB for ID3 headers + cover art
    const slice = file.slice(0, Math.min(file.size, 4 * 1024 * 1024));
    const buffer = await slice.arrayBuffer();
    id3 = parseID3v2(buffer);
  } catch {
    // Ignore ID3 parse errors and keep filename metadata
  }

  const duration = await readAudioDuration(file);

  return {
    title: id3.title || fallback.title,
    artist: id3.artist || fallback.artist,
    album: id3.album || 'Fichiers importés',
    genre: id3.genre,
    artworkDataUrl: id3.artworkDataUrl,
    duration,
  };
}
