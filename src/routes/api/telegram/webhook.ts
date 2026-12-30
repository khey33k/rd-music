import { createFileRoute } from '@tanstack/react-router';
import type { StoredTelegramConfig, TelegramWebhookUpdate } from '@/lib/telegram-webhook.server';

const MAX_TELEGRAM_FILE_BYTES = 20 * 1024 * 1024;

async function handleWebhook(request: Request): Promise<Response> {
  const {
    constantTimeEqual,
    deriveWebhookSecret,
    enrichViaDeezerFast,
    extractAudioFromUpdate,
    isValidBotToken,
    isValidUuid,
    parseInitialTrackMeta,
  } = await import('@/lib/telegram-webhook.server');

  const url = new URL(request.url);
  const userId = (url.searchParams.get('u') || '').trim();
  if (!isValidUuid(userId)) {
    return Response.json({ ok: false, error: 'Paramètre utilisateur invalide.' }, { status: 400 });
  }

  const providedSecret = (request.headers.get('x-telegram-bot-api-secret-token') || '').trim();
  if (!providedSecret) {
    return Response.json({ ok: false, error: 'Signature webhook manquante.' }, { status: 401 });
  }

  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');

  // 1. Load owner's private bot config from server-only supabaseAdmin
  const { data: cfgRow, error: cfgErr } = await supabaseAdmin
    .from('user_catalog_config')
    .select('telegram_config')
    .eq('user_id', userId)
    .maybeSingle();

  if (cfgErr || !cfgRow) {
    return Response.json({ ok: false, error: 'Configuration introuvable.' }, { status: 404 });
  }

  const tgConfig = (cfgRow.telegram_config || {}) as StoredTelegramConfig;
  const botToken = typeof tgConfig.token === 'string' ? tgConfig.token.trim() : '';
  if (!isValidBotToken(botToken)) {
    return Response.json({ ok: false, error: 'Bot non configuré.' }, { status: 403 });
  }

  // 2. Verify cryptographic HMAC secret token sent by Telegram
  const expectedSecret = await deriveWebhookSecret(userId, botToken);
  if (!constantTimeEqual(providedSecret, expectedSecret)) {
    return Response.json({ ok: false, error: 'Signature webhook invalide.' }, { status: 401 });
  }

  // 3. Parse Telegram Update safely (always return 200 after auth so Telegram does not retry-loop)
  let update: TelegramWebhookUpdate;
  try {
    update = (await request.json()) as TelegramWebhookUpdate;
  } catch {
    return Response.json({ ok: true, skipped: 'invalid_json' });
  }

  const extracted = extractAudioFromUpdate(update);
  if (!extracted) {
    return Response.json({ ok: true, skipped: 'not_audio' });
  }

  const { msg, audio } = extracted;

  // 4. Owner chat authorization: block random strangers from spamming the shared catalog
  const chatId = msg.chat?.id;
  const ownerChatId = typeof tgConfig.userChatId === 'number' ? tgConfig.userChatId : null;
  const allowedChannels = new Set(
    (Array.isArray(tgConfig.detectedChannels) ? tgConfig.detectedChannels : [])
      .map((c) => c.id)
      .filter((id): id is number => typeof id === 'number')
  );

  if (ownerChatId !== null && typeof chatId === 'number') {
    const isOwnerPrivate = chatId === ownerChatId;
    const isAllowedChannel = msg.chat?.type === 'channel' && allowedChannels.has(chatId);
    if (!isOwnerPrivate && !isAllowedChannel) {
      return Response.json({ ok: true, skipped: 'unauthorized_chat' });
    }
  }

  // 5. Enforce Telegram Bot API 20 MB limit
  if (audio.file_size && audio.file_size > MAX_TELEGRAM_FILE_BYTES) {
    return Response.json({ ok: true, skipped: 'too_large' });
  }

  const trackId = `tg-${audio.file_unique_id || audio.file_id}`.slice(0, 200);

  // 6. Fast deduplication against existing shared_tracks
  const { data: existing } = await supabaseAdmin
    .from('shared_tracks')
    .select('track_id')
    .eq('track_id', trackId)
    .maybeSingle();

  if (existing) {
    return Response.json({ ok: true, skipped: 'duplicate', trackId });
  }

  // 7. Parse metadata + fast HD Deezer enrichment (album, artist, cover art)
  const initial = parseInitialTrackMeta(msg, audio);
  const duration = Math.round(audio.duration || 0);
  const enriched =
    tgConfig.autoEnrichArtwork !== false
      ? await enrichViaDeezerFast(initial.artist, initial.title, duration)
      : null;

  const addedAt = msg.date ? msg.date * 1000 : Date.now();

  const { error: insertErr } = await supabaseAdmin.from('shared_tracks').upsert(
    {
      track_id: trackId,
      title: enriched?.title || initial.title,
      artist: enriched?.artist || initial.artist,
      album: enriched?.album || initial.album,
      artwork_url: enriched?.artworkUrl || '',
      duration,
      source: 'telegram',
      audio_url: '',
      telegram_file_id: audio.file_id,
      genre: null,
      release_year: null,
      track_number: null,
      explicit: Boolean(enriched?.explicit),
      added_at: addedAt,
      added_by: userId,
    },
    { onConflict: 'track_id' }
  );

  if (insertErr) {
    console.error('[Telegram Webhook] Insert error:', insertErr.message);
    return Response.json({ ok: false, error: 'Erreur enregistrement.' }, { status: 500 });
  }

  return Response.json({ ok: true, added: true, trackId });
}

export const Route = createFileRoute('/api/telegram/webhook')({
  server: {
    handlers: {
      POST: ({ request }) => handleWebhook(request),
    },
  },
});
