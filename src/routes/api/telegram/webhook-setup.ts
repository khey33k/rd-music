import { createFileRoute } from '@tanstack/react-router';
import { createClient } from '@supabase/supabase-js';
import type { StoredTelegramConfig } from '@/lib/telegram-webhook.server';

async function authenticateCaller(request: Request): Promise<{ userId: string } | Response> {
  const bearer = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!bearer || bearer.split('.').length !== 3) {
    return Response.json({ ok: false, message: 'Connecte-toi à Synchro Cloud d’abord.' }, { status: 401 });
  }
  const cloud = createClient(
    process.env['SUPABASE_URL']!,
    process.env['SUPABASE_PUBLISHABLE_KEY']!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  const { data, error } = await cloud.auth.getUser(bearer);
  if (error || !data.user) {
    return Response.json({ ok: false, message: 'Session expirée, reconnecte-toi.' }, { status: 401 });
  }
  return { userId: data.user.id };
}

async function handleGet(request: Request): Promise<Response> {
  const auth = await authenticateCaller(request);
  if (auth instanceof Response) return auth;

  const { isValidBotToken } = await import('@/lib/telegram-webhook.server');
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');

  const { data: cfgRow } = await supabaseAdmin
    .from('user_catalog_config')
    .select('telegram_config')
    .eq('user_id', auth.userId)
    .maybeSingle();

  const tgConfig = (cfgRow?.telegram_config || {}) as StoredTelegramConfig;
  const botToken = typeof tgConfig.token === 'string' ? tgConfig.token.trim() : '';
  if (!isValidBotToken(botToken)) {
    return Response.json({ ok: true, enabled: false, pendingCount: 0 });
  }

  try {
    const infoRes = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/getWebhookInfo`,
      { redirect: 'manual' }
    );
    const info = (await infoRes.json()) as {
      ok: boolean;
      result?: { url?: string; pending_update_count?: number; last_error_message?: string };
    };
    const activeUrl = info.result?.url || '';
    const isOurs = activeUrl.includes(`/api/telegram/webhook?u=${auth.userId}`);
    return Response.json({
      ok: true,
      enabled: isOurs,
      pendingCount: info.result?.pending_update_count || 0,
      lastError: info.result?.last_error_message || null,
    });
  } catch {
    return Response.json({ ok: false, enabled: Boolean(tgConfig.webhookEnabled) }, { status: 502 });
  }
}

async function handlePost(request: Request): Promise<Response> {
  const auth = await authenticateCaller(request);
  if (auth instanceof Response) return auth;

  const { deriveWebhookSecret, isValidBotToken } = await import('@/lib/telegram-webhook.server');
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');

  let body: { action?: 'enable' | 'disable'; token?: string };
  try {
    body = (await request.json()) as { action?: 'enable' | 'disable'; token?: string };
  } catch {
    return Response.json({ ok: false, message: 'Requête invalide.' }, { status: 400 });
  }

  const action = body.action;
  if (action !== 'enable' && action !== 'disable') {
    return Response.json({ ok: false, message: 'Action invalide.' }, { status: 400 });
  }

  const { data: cfgRow } = await supabaseAdmin
    .from('user_catalog_config')
    .select('telegram_config')
    .eq('user_id', auth.userId)
    .maybeSingle();

  const existingCfg = (cfgRow?.telegram_config || {}) as StoredTelegramConfig;
  const candidateToken =
    (typeof body.token === 'string' && body.token.trim()) ||
    (typeof existingCfg.token === 'string' && existingCfg.token.trim()) ||
    '';

  if (!isValidBotToken(candidateToken)) {
    return Response.json(
      { ok: false, message: 'Connecte d’abord le token de ton bot Telegram.' },
      { status: 400 }
    );
  }

  if (action === 'disable') {
    const delRes = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(candidateToken)}/deleteWebhook`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ drop_pending_updates: false }),
        redirect: 'manual',
      }
    );
    const delJson = (await delRes.json()) as { ok: boolean; description?: string };
    if (!delJson.ok) {
      return Response.json(
        { ok: false, message: delJson.description || 'Impossible de désactiver le webhook.' },
        { status: 502 }
      );
    }

    await supabaseAdmin.from('user_catalog_config').upsert(
      {
        user_id: auth.userId,
        telegram_config: { ...existingCfg, token: candidateToken, webhookEnabled: false },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );

    return Response.json({
      ok: true,
      enabled: false,
      message: 'Webhook 24h/24 désactivé. Tu peux à nouveau utiliser la synchro classique.',
    });
  }

  // Enable 24/7 webhook pointing back to this HTTPS origin
  const reqUrl = new URL(request.url);
  const proto = (request.headers.get('x-forwarded-proto') || reqUrl.protocol.replace(':', '')).split(',')[0]?.trim() || 'https';
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || reqUrl.host).split(',')[0]?.trim();

  if (!host || /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) {
    return Response.json(
      {
        ok: false,
        message:
          'Le webhook 24h/24 nécessite l’URL publique HTTPS (rd-music.lovable.app) — active-le depuis ton appli publiée.',
      },
      { status: 400 }
    );
  }

  const webhookUrl = `${proto === 'https' ? 'https' : 'https'}://${host}/api/telegram/webhook?u=${encodeURIComponent(auth.userId)}`;
  const secretToken = await deriveWebhookSecret(auth.userId, candidateToken);

  // Persist bot config first so incoming webhook requests immediately find it
  await supabaseAdmin.from('user_catalog_config').upsert(
    {
      user_id: auth.userId,
      telegram_config: { ...existingCfg, token: candidateToken, webhookEnabled: true },
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  const setRes = await fetch(
    `https://api.telegram.org/bot${encodeURIComponent(candidateToken)}/setWebhook`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: webhookUrl,
        secret_token: secretToken,
        allowed_updates: ['message', 'channel_post'],
        drop_pending_updates: false,
      }),
      redirect: 'manual',
    }
  );
  const setJson = (await setRes.json()) as { ok: boolean; description?: string };

  if (!setJson.ok) {
    // Roll back webhookEnabled flag if Telegram refused
    await supabaseAdmin.from('user_catalog_config').upsert(
      {
        user_id: auth.userId,
        telegram_config: { ...existingCfg, token: candidateToken, webhookEnabled: false },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
    return Response.json(
      { ok: false, message: setJson.description || 'Telegram a refusé la configuration du webhook.' },
      { status: 502 }
    );
  }

  return Response.json({
    ok: true,
    enabled: true,
    message:
      'Synchro 24h/24 activée ! Chaque son envoyé à ton bot sera ajouté et classé automatiquement, même appli fermée.',
  });
}

export const Route = createFileRoute('/api/telegram/webhook-setup')({
  server: {
    handlers: {
      GET: ({ request }) => handleGet(request),
      POST: ({ request }) => handlePost(request),
    },
  },
});
