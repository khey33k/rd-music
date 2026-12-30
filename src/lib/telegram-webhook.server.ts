// Server-only helper for 24/7 Telegram Webhook HMAC verification & audio metadata ingestion.
// Never import this at top level in client bundles; load dynamically inside server route handlers.

export interface TelegramWebhookAudio {
  file_id: string;
  file_unique_id: string;
  file_size?: number;
  duration?: number;
  performer?: string;
  title?: string;
  file_name?: string;
  mime_type?: string;
}

export interface TelegramWebhookChat {
  id: number;
  type?: 'private' | 'group' | 'supergroup' | 'channel';
  title?: string;
  username?: string;
  first_name?: string;
}

export interface TelegramWebhookMessage {
  message_id: number;
  date?: number;
  chat?: TelegramWebhookChat;
  audio?: TelegramWebhookAudio;
  document?: TelegramWebhookAudio;
  voice?: TelegramWebhookAudio;
}

export interface TelegramWebhookUpdate {
  update_id?: number;
  message?: TelegramWebhookMessage;
  channel_post?: TelegramWebhookMessage;
}

export interface StoredTelegramConfig {
  token?: string;
  botUsername?: string;
  userChatId?: number;
  detectedChannels?: Array<{ id: number; title?: string; username?: string }>;
  autoEnrichArtwork?: boolean;
  webhookEnabled?: boolean;
  [key: string]: unknown;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BOT_TOKEN_RE = /^\d+:[A-Za-z0-9_-]{20,}$/;

export function isValidUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function isValidBotToken(value: string): boolean {
  return BOT_TOKEN_RE.test(value);
}

/** Derives a deterministic 48-char hex secret token (valid for Telegram setWebhook secret_token) using HMAC-SHA256. */
export async function deriveWebhookSecret(userId: string, botToken: string): Promise<string> {
  const masterKey = process.env['SUPABASE_SERVICE_ROLE_KEY'] || '';
  if (!masterKey) {
    throw new Error('Missing server signing key');
  }
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(masterKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`tg-webhook:${userId}:${botToken}`));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 48);
}

/** Constant-time string comparison to prevent timing side-channel attacks on secret_token. */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function extractAudioFromUpdate(
  update: TelegramWebhookUpdate
): { msg: TelegramWebhookMessage; audio: TelegramWebhookAudio } | null {
  const msg = update.message || update.channel_post;
  if (!msg) return null;

  if (msg.audio?.file_id) {
    return { msg, audio: msg.audio };
  }

  if (msg.document?.file_id) {
    const mime = (msg.document.mime_type || '').toLowerCase();
    const fname = (msg.document.file_name || '').toLowerCase();
    const isAudioDoc =
      mime.startsWith('audio/') ||
      /\.(mp3|m4a|flac|wav|ogg|opus|aac)$/.test(fname);
    if (isAudioDoc) {
      return { msg, audio: msg.document };
    }
  }

  return null;
}

function cleanNoise(raw: string): string {
  return raw
    .replace(/\.(mp3|m4a|flac|wav|ogg|opus|aac)$/i, '')
    .replace(/^\s*\d{1,3}[\s._-]+/, '')
    .replace(/@[A-Za-z0-9_]+/g, '')
    .replace(/\s*[\(\[]\s*(?:clip\s+officiel|official\s+video|official\s+audio|audio|lyrics?|paroles?|hd|hq|320\s*kbps)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseInitialTrackMeta(
  msg: TelegramWebhookMessage,
  audio: TelegramWebhookAudio
): { title: string; artist: string; album: string } {
  const rawTitle = (audio.title || '').trim();
  const rawArtist = (audio.performer || '').trim();
  const rawFile = cleanNoise(audio.file_name || '');

  let title = cleanNoise(rawTitle);
  let artist = cleanNoise(rawArtist);

  if (!artist && rawFile.includes(' - ')) {
    const [left, ...rest] = rawFile.split(' - ');
    artist = (left || '').trim();
    if (!title) title = rest.join(' - ').trim();
  } else if (!title) {
    title = rawFile || 'Sans titre';
  }

  if (!artist) {
    artist = (msg.chat?.title || 'Artiste inconnu').trim();
  }

  const album = msg.chat?.title ? `Canal • ${msg.chat.title}` : 'Bot Telegram';
  return {
    title: (title || 'Sans titre').slice(0, 300),
    artist: (artist || 'Artiste inconnu').slice(0, 300),
    album: album.slice(0, 300),
  };
}

interface DeezerSearchTrack {
  title?: string;
  explicit_lyrics?: boolean;
  duration?: number;
  artist?: { name?: string };
  album?: { title?: string; cover_xl?: string; cover_big?: string };
}

/** Fast 2.5s Deezer lookup so 24/7 webhook imports immediately get real Album, Artist & HD Cover Art. */
export async function enrichViaDeezerFast(
  artist: string,
  title: string,
  duration: number
): Promise<{
  title: string;
  artist: string;
  album: string;
  artworkUrl: string;
  explicit: boolean;
} | null> {
  try {
    const q = `${artist === 'Artiste inconnu' ? '' : artist} ${title}`.trim();
    if (!q) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(
      `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=5`,
      { signal: controller.signal, redirect: 'manual' }
    );
    clearTimeout(timer);

    if (!res.ok) return null;
    const json = (await res.json()) as { data?: DeezerSearchTrack[] };
    const candidates = json.data || [];
    if (!candidates.length) return null;

    // Prefer closest duration match if Telegram provided duration
    let best = candidates[0]!;
    if (duration > 0) {
      let bestDiff = Number.POSITIVE_INFINITY;
      for (const c of candidates) {
        if (!c.duration) continue;
        const diff = Math.abs(c.duration - duration);
        if (diff < bestDiff) {
          bestDiff = diff;
          best = c;
        }
      }
      // Reject wild mismatches (> 25s off)
      if (bestDiff > 25) best = candidates[0]!;
    }

    const artwork = best.album?.cover_xl || best.album?.cover_big || '';
    if (!best.title || !best.artist?.name) return null;
    return {
      title: best.title.slice(0, 300),
      artist: best.artist.name.slice(0, 300),
      album: (best.album?.title || '').slice(0, 300),
      artworkUrl: artwork.startsWith('https://') ? artwork : '',
      explicit: Boolean(best.explicit_lyrics),
    };
  } catch {
    return null;
  }
}
