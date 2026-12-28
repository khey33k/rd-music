import type { TelegramBotConfig, TelegramChannelRef, Track } from '../types/music';
import { generateFallbackArtwork } from '../utils/format';
import { cleanMetadataNoise } from './itunesApi';
import { batchEnrichTracks } from './metadataEnricher';

const CONFIG_KEY = 'am_telegram_bot_config_v1';
const TRACKS_KEY = 'am_telegram_tracks_v1';

interface TelegramAudio {
  file_id: string;
  file_unique_id: string;
  file_size?: (number) | undefined;
  duration?: (number) | undefined;
  performer?: (string) | undefined;
  title?: (string) | undefined;
  file_name?: (string) | undefined;
  mime_type?: (string) | undefined;
}

interface TelegramChat {
  id: number;
  type?: ('private' | 'group' | 'supergroup' | 'channel') | undefined;
  title?: (string) | undefined;
  username?: (string) | undefined;
  first_name?: (string) | undefined;
}

interface TelegramMessage {
  message_id: number;
  original_message_id?: (number) | undefined;
  channel_title?: (string) | undefined;
  date?: (number) | undefined;
  chat?: (TelegramChat) | undefined;
  audio?: (TelegramAudio) | undefined;
  document?: (TelegramAudio) | undefined;
  voice?: (TelegramAudio) | undefined;
  reply_to_message?: (TelegramMessage) | undefined;
}

interface TelegramUpdate {
  update_id: number;
  message?: (TelegramMessage) | undefined;
  channel_post?: (TelegramMessage) | undefined;
  edited_message?: (TelegramMessage) | undefined;
  edited_channel_post?: (TelegramMessage) | undefined;
}

export function loadTelegramConfig(): TelegramBotConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw) return JSON.parse(raw) as TelegramBotConfig;
  } catch {
    // ignore
  }
  return { token: '', autoEnrichArtwork: true };
}

export function saveTelegramConfig(config: TelegramBotConfig): void {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

export function loadTelegramTracks(): Track[] {
  try {
    const raw = localStorage.getItem(TRACKS_KEY);
    if (raw) return JSON.parse(raw) as Track[];
  } catch {
    // ignore
  }
  return [];
}

export function saveTelegramTracks(tracks: Track[]): void {
  localStorage.setItem(TRACKS_KEY, JSON.stringify(tracks));
}

/**
 * Builds the synchronous streaming URL (/api/telegram/stream).
 * Served locally by Vite middleware and in production by Netlify Functions (netlify/functions/telegram-stream.mts)
 * with proper audio MIME types (audio/mpeg, audio/flac, audio/mp4) & HTTP Range support for Safari/iOS.
 */
export function buildTelegramStreamUrl(token: string, fileId: string): string {
  return `/api/telegram/stream?token=${encodeURIComponent(token.trim())}&file_id=${encodeURIComponent(fileId)}`;
}

/**
 * Fallback direct Telegram file URL (used on pure static hosts without /api/telegram/stream).
 */
export async function resolveTelegramDirectUrl(token: string, fileId: string): Promise<string> {
  const cleanToken = token.trim();
  const data = await callTelegramDirect<{
    ok: boolean;
    result?: ({ file_path?: (string) | undefined }) | undefined;
    description?: (string) | undefined;
  }>(cleanToken, 'getFile', { file_id: fileId });

  if (data.ok && data.result?.file_path) {
    return `https://api.telegram.org/file/bot${encodeURIComponent(cleanToken)}/${data.result.file_path}`;
  }

  throw new Error(formatTelegramError(data.description));
}

export function parseTelegramChannelInput(raw: string): {
  channel: string;
  messageId?: (number) | undefined;
} {
  const value = raw.trim();
  if (!value) return { channel: '' };

  const privateMatch = value.match(/(?:https?:\/\/)?t\.me\/c\/(\d+)(?:\/(\d+))?/i);
  if (privateMatch) {
    return {
      channel: `-100${privateMatch[1]}`,
      messageId: privateMatch[2] ? parseInt(privateMatch[2], 10) : undefined,
    };
  }

  const publicMatch = value.match(/(?:https?:\/\/)?t\.me\/([A-Za-z0-9_]{4,})(?:\/(\d+))?/i);
  if (publicMatch) {
    return {
      channel: `@${publicMatch[1]}`,
      messageId: publicMatch[2] ? parseInt(publicMatch[2], 10) : undefined,
    };
  }

  if (/^-?\d+$/.test(value)) {
    return { channel: value };
  }

  return { channel: value.startsWith('@') ? value : `@${value}` };
}

/**
 * Direct CORS-enabled Telegram Bot API call — works identically on Lovable (static SPA) and locally.
 */
async function callTelegramDirect<T>(
  token: string,
  method: string,
  params?: (Record<string, unknown>) | undefined,
  httpMethod: 'GET' | 'POST' = 'GET'
): Promise<T> {
  const cleanToken = token.trim();
  const baseUrl = `https://api.telegram.org/bot${encodeURIComponent(cleanToken)}/${method}`;

  if (httpMethod === 'POST') {
    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params || {}),
    });
    return (await res.json()) as T;
  }

  const qs = new URLSearchParams();
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) {
        qs.set(k, typeof v === 'string' ? v : JSON.stringify(v));
      }
    }
  }
  const url = qs.toString() ? `${baseUrl}?${qs.toString()}` : baseUrl;
  const res = await fetch(url);
  return (await res.json()) as T;
}

function formatTelegramError(description?: (string) | undefined): string {
  if (!description) return 'Impossible de communiquer avec le bot Telegram.';
  const lower = description.toLowerCase();
  if (lower.includes('webhook is active')) {
    return 'Ce bot utilise déjà un webhook actif (ex. hébergé par @JustCreateYourBot). Créez un second bot gratuit sur @BotFather (sans webhook), ajoutez-le en administrateur de votre canal et connectez son token ici.';
  }
  if (lower.includes('terminated by other getupdates')) {
    return 'Un autre serveur utilise déjà ce bot en mode polling. Créez un second bot gratuit sur @BotFather dédié à votre bibliothèque et ajoutez-le en admin de votre canal.';
  }
  if (lower.includes('unauthorized') || lower.includes('not found')) {
    return 'Token refusé par Telegram. Vérifiez que vous avez copié le token complet fourni par @BotFather (format 123456789:AAH...).';
  }
  return description;
}

function extractAudioFromMessage(msg: TelegramMessage): TelegramAudio | undefined {
  if (msg.audio) return msg.audio;
  if (msg.voice) return msg.voice;
  if (
    msg.document &&
    (msg.document.mime_type?.startsWith('audio/') ||
      /\.(mp3|m4a|wav|flac|ogg|aac|opus)$/i.test(msg.document.file_name || ''))
  ) {
    return msg.document;
  }
  if (msg.reply_to_message) {
    return extractAudioFromMessage(msg.reply_to_message);
  }
  return undefined;
}

function buildTrackFastFromTelegramMessage(
  msg: TelegramMessage,
  audio: TelegramAudio
): Track {
  let title = audio.title?.trim() || '';
  let artist = audio.performer?.trim() || '';

  if (!title && audio.file_name) {
    const cleanName = cleanMetadataNoise(audio.file_name);
    const split = cleanName.split(/\s+[-–—]\s+/);
    if (split.length >= 2) {
      artist = artist || (split[0] ?? '').trim();
      title = split.slice(1).join(' - ').trim();
    } else {
      title = cleanName;
    }
  } else if (!artist && title.includes(' - ')) {
    const split = title.split(/\s+[-–—]\s+/);
    if (split.length >= 2) {
      artist = (split[0] ?? '').trim();
      title = split.slice(1).join(' - ').trim();
    }
  }

  const sourceChatTitle =
    msg.channel_title || msg.chat?.title || msg.chat?.username || 'Bot Telegram';
  title = title || `Audio Telegram #${msg.original_message_id || msg.message_id}`;
  artist = artist || sourceChatTitle;
  const album =
    msg.channel_title || msg.chat?.title ? `Canal • ${sourceChatTitle}` : 'Bot Telegram';

  return {
    id: `tg-${audio.file_unique_id || audio.file_id}`,
    title,
    artist,
    album,
    artworkUrl: generateFallbackArtwork(`${artist}-${title}`),
    // audioUrl is resolved fresh on playback via resolveTelegramAudioUrl(token, telegramFileId)
    audioUrl: '',
    duration: audio.duration || 0,
    source: 'telegram',
    telegramFileId: audio.file_id,
    telegramChatTitle: sourceChatTitle,
    addedAt: msg.date ? msg.date * 1000 : Date.now(),
    audioQuality:
      audio.mime_type?.includes('flac') || /\.flac$/i.test(audio.file_name || '')
        ? 'Lossless'
        : 'MP3',
  };
}

export async function enrichTelegramTracksMetadata(
  tracks: Track[],
  forceAll = false,
  onProgress?: ((current: number, total: number, matched: number) => void) | undefined,
  onBatchUpdate?: ((updatedTracks: Track[]) => void) | undefined
): Promise<{ tracks: Track[]; updatedCount: number }> {
  return await batchEnrichTracks(tracks, {
    forceAll,
    onProgress,
    onBatchUpdate: (snapshot) => {
      saveTelegramTracks(snapshot);
      onBatchUpdate?.(snapshot);
    },
  });
}

export async function verifyTelegramBot(token: string): Promise<{
  ok: boolean;
  username?: (string) | undefined;
  firstName?: (string) | undefined;
  error?: (string) | undefined;
}> {
  try {
    const data = await callTelegramDirect<{
      ok: boolean;
      result?: ({ username?: (string) | undefined; first_name?: (string) | undefined }) | undefined;
      description?: (string) | undefined;
    }>(token, 'getMe');

    if (!data.ok || !data.result) {
      return { ok: false, error: formatTelegramError(data.description) };
    }
    return {
      ok: true,
      username: data.result.username,
      firstName: data.result.first_name,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Erreur réseau vers api.telegram.org : ${err.message}`
          : 'Erreur réseau vers Telegram.',
    };
  }
}

export async function syncTelegramBotAudio(
  config: TelegramBotConfig,
  existingTracks: Track[]
): Promise<{
  tracks: Track[];
  addedCount: number;
  updatesCount: number;
  skippedTooLarge: number;
  userChatId?: (number) | undefined;
  userChatLabel?: (string) | undefined;
  lastUpdateId?: (number) | undefined;
  detectedChannels: TelegramChannelRef[];
}> {
  const token = config.token.trim();

  // Paginate through ALL pending updates (not just the first 100!) using offset = maxUpdateId + 1
  const allUpdates: TelegramUpdate[] = [];
  let currentOffset = config.lastUpdateId ? config.lastUpdateId + 1 : undefined;
  let maxUpdateId = config.lastUpdateId || 0;
  const MAX_PAGES = 25; // up to 2,500 updates in one sync

  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await callTelegramDirect<{
      ok: boolean;
      result?: (TelegramUpdate[]) | undefined;
      description?: (string) | undefined;
    }>(token, 'getUpdates', {
      limit: 100,
      offset: currentOffset,
      allowed_updates: ['message', 'channel_post', 'edited_message', 'edited_channel_post'],
    });

    if (!data.ok) {
      throw new Error(formatTelegramError(data.description));
    }

    const batch = data.result || [];
    if (batch.length === 0) break;

    allUpdates.push(...batch);
    for (const u of batch) {
      if (u.update_id > maxUpdateId) maxUpdateId = u.update_id;
    }
    currentOffset = maxUpdateId + 1;

    if (batch.length < 100) break;
  }

  // Acknowledge processed updates to Telegram so its 100-item queue advances cleanly for future syncs
  if (maxUpdateId > (config.lastUpdateId || 0)) {
    callTelegramDirect(token, 'getUpdates', {
      offset: maxUpdateId + 1,
      limit: 1,
    }).catch(() => {});
  }

  const byId = new Map<string, Track>();
  for (const t of existingTracks) {
    byId.set(t.id, t);
  }

  let addedCount = 0;
  let skippedTooLarge = 0;
  let userChatId = config.userChatId;
  let userChatLabel = config.userChatLabel;

  const channelMap = new Map<number, TelegramChannelRef>();
  for (const ch of config.detectedChannels || []) {
    channelMap.set(ch.id, { ...ch });
  }

  for (const update of allUpdates) {
    const msg =
      update.channel_post ||
      update.message ||
      update.edited_channel_post ||
      update.edited_message;
    if (!msg) continue;

    if (msg.chat?.type === 'private') {
      userChatId = msg.chat.id;
      userChatLabel = msg.chat.username
        ? `@${msg.chat.username}`
        : msg.chat.first_name || `Chat #${msg.chat.id}`;
    } else if (msg.chat?.type === 'channel') {
      const prev = channelMap.get(msg.chat.id);
      channelMap.set(msg.chat.id, {
        id: msg.chat.id,
        title: msg.chat.title || prev?.title || 'Canal Telegram',
        username: msg.chat.username || prev?.username,
        lastMessageId: Math.max(prev?.lastMessageId || 0, msg.message_id || 0),
      });
    }

    const audio = extractAudioFromMessage(msg);
    if (!audio || !audio.file_id) continue;

    if (audio.file_size && audio.file_size > 20 * 1024 * 1024) {
      skippedTooLarge++;
      continue;
    }

    const trackId = `tg-${audio.file_unique_id || audio.file_id}`;
    if (byId.has(trackId)) continue;

    const track = buildTrackFastFromTelegramMessage(msg, audio);
    byId.set(trackId, track);
    addedCount++;
  }

  const merged = Array.from(byId.values()).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  saveTelegramTracks(merged);

  return {
    tracks: merged,
    addedCount,
    updatesCount: allUpdates.length,
    skippedTooLarge,
    userChatId,
    userChatLabel,
    lastUpdateId: maxUpdateId || config.lastUpdateId,
    detectedChannels: Array.from(channelMap.values()),
  };
}

/**
 * Pure client-side Telegram Channel History Importer (100% Lovable-compatible, zero backend!).
 */
export async function scanTelegramChannelHistory(
  config: TelegramBotConfig,
  channelRef: string,
  fromId: number,
  toId: number,
  existingTracks: Track[]
): Promise<{
  tracks: Track[];
  addedCount: number;
  scannedCount: number;
  skippedTooLarge: number;
  chatTitle: string;
}> {
  const token = config.token.trim();
  const userChatId = config.userChatId;
  if (!userChatId) {
    throw new Error(
      'Chat privé non détecté. Envoyez /start à votre bot sur Telegram puis cliquez sur Synchroniser.'
    );
  }

  const start = Math.max(1, fromId);
  const end = Math.max(start, Math.min(start + 79, toId));

  // Verify access to the channel
  const chatJson = await callTelegramDirect<{
    ok: boolean;
    result?: ({ id: number; title?: (string) | undefined; username?: (string) | undefined }) | undefined;
    description?: (string) | undefined;
  }>(token, 'getChat', { chat_id: channelRef });

  if (!chatJson.ok) {
    throw new Error(
      `Impossible d'accéder au canal (${chatJson.description || 'introuvable'}). Vérifiez que votre bot est Administrateur du canal.`
    );
  }

  const chatTitle = chatJson.result?.title || chatJson.result?.username || channelRef;
  const byId = new Map<string, Track>();
  for (const t of existingTracks) byId.set(t.id, t);

  let addedCount = 0;
  let scannedCount = 0;
  let skippedTooLarge = 0;

  for (let msgId = end; msgId >= start; msgId--) {
    scannedCount++;
    let fwdJson = await callTelegramDirect<{
      ok: boolean;
      error_code?: (number) | undefined;
      description?: (string) | undefined;
      parameters?: ({ retry_after?: (number) | undefined }) | undefined;
      result?: (TelegramMessage) | undefined;
    }>(
      token,
      'forwardMessage',
      {
        chat_id: userChatId,
        from_chat_id: channelRef,
        message_id: msgId,
        disable_notification: true,
      },
      'POST'
    );

    if (!fwdJson.ok && fwdJson.error_code === 429 && fwdJson.parameters?.retry_after) {
      const waitMs = Math.min(fwdJson.parameters.retry_after, 6) * 1000;
      await new Promise((r) => setTimeout(r, waitMs));
      fwdJson = await callTelegramDirect(
        token,
        'forwardMessage',
        {
          chat_id: userChatId,
          from_chat_id: channelRef,
          message_id: msgId,
          disable_notification: true,
        },
        'POST'
      );
    }

    if (!fwdJson.ok) {
      const desc = (fwdJson.description || '').toLowerCase();
      if (
        desc.includes('bot was blocked') ||
        desc.includes('chat not found') ||
        desc.includes('not enough rights') ||
        desc.includes('forbidden')
      ) {
        throw new Error(formatTelegramError(fwdJson.description));
      }
      continue;
    }

    const msg = fwdJson.result;
    if (msg) {
      // Immediately clean up temporary forwarded copy in user's private bot chat
      callTelegramDirect(
        token,
        'deleteMessage',
        { chat_id: userChatId, message_id: msg.message_id },
        'POST'
      ).catch(() => {});

      const audio = extractAudioFromMessage(msg);
      if (audio?.file_id) {
        if (audio.file_size && audio.file_size > 20 * 1024 * 1024) {
          skippedTooLarge++;
        } else {
          const trackId = `tg-${audio.file_unique_id || audio.file_id}`;
          if (!byId.has(trackId)) {
            const track = buildTrackFastFromTelegramMessage(
              { ...msg, original_message_id: msgId, channel_title: chatTitle },
              audio
            );
            byId.set(trackId, track);
            addedCount++;
          }
        }
      }
    }

    if (scannedCount % 10 === 0) {
      await new Promise((r) => setTimeout(r, 350));
    }
  }

  const merged = Array.from(byId.values()).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  saveTelegramTracks(merged);

  return {
    tracks: merged,
    addedCount,
    scannedCount,
    skippedTooLarge,
    chatTitle,
  };
}
