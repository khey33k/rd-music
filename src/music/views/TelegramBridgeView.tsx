import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Disc3,
  Download,
  Eye,
  EyeOff,
  Hash,
  Info,
  Loader2,
  Music2,
  Play,
  RefreshCw,
  SearchCheck,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Upload,
  Users,
  Zap,
} from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { TrackRow } from '../components/TrackRow';
import { AlbumCard } from '../components/AlbumCard';
import { parseTelegramChannelInput } from '../services/telegramBridge';
import { isGenericAlbum } from '../services/itunesApi';
import { groupTracksIntoAlbums, groupTracksIntoArtists } from './LibraryViews';

export function TelegramBridgeView() {
  const {
    telegramConfig,
    updateTelegramConfig,
    telegramTracks,
    connectAndSyncTelegram,
    scanBotMissingTracks,
    cancelBotScan,
    isScanningBot,
    botScanProgress,
    scanTelegramChannel,
    toggleTelegramWebhook,
    isTogglingWebhook,
    cloudUser,
    setCloudSyncOpen,
    enrichLibraryMetadata,
    exportLibraryBackup,
    importLibraryBackup,
    isSyncingTelegram,
    isScanningChannel,
    isEnrichingMetadata,
    enrichProgress,
    playQueue,
    handleImportFiles,
    navigate,
  } = useMusic();

  const [viewMode, setViewMode] = useState<'songs' | 'albums' | 'artists'>('albums');
  const tgAlbums = useMemo(() => groupTracksIntoAlbums(telegramTracks), [telegramTracks]);
  const tgArtists = useMemo(() => groupTracksIntoArtists(telegramTracks), [telegramTracks]);
  const unclassifiedCount = useMemo(
    () => telegramTracks.filter((t) => isGenericAlbum(t.album)).length,
    [telegramTracks]
  );

  const [tokenInput, setTokenInput] = useState(telegramConfig.token);
  const [showToken, setShowToken] = useState(false);
  const [autoArtwork, setAutoArtwork] = useState(telegramConfig.autoEnrichArtwork);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);

  // Channel history importer state
  const [channelInput, setChannelInput] = useState(() => {
    const first = telegramConfig.detectedChannels?.[0];
    return first ? (first.username ? `@${first.username}` : String(first.id)) : '';
  });
  const [fromId, setFromId] = useState(1);
  const [toId, setToId] = useState(() => {
    const first = telegramConfig.detectedChannels?.[0];
    return first?.lastMessageId || 50;
  });
  const [scanStatus, setScanStatus] = useState<{ ok: boolean; message: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    const result = await connectAndSyncTelegram(tokenInput, autoArtwork);
    setStatus(result);
  };

  const handleChannelInputChange = (val: string) => {
    setChannelInput(val);
    const parsed = parseTelegramChannelInput(val);
    if (parsed.messageId) {
      setToId(parsed.messageId);
      setFromId(Math.max(1, parsed.messageId - 49));
    }
  };

  const handleScanChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    setScanStatus(null);
    const parsed = parseTelegramChannelInput(channelInput);
    if (!parsed.channel) {
      setScanStatus({
        ok: false,
        message: 'Collez le lien d’un message de votre canal (ex: https://t.me/moncanal/50) ou son @nom.',
      });
      return;
    }
    const result = await scanTelegramChannel(parsed.channel, fromId, toId);
    setScanStatus(result);
  };

  const detectedChannels = telegramConfig.detectedChannels || [];

  return (
    <div className="px-6 md:px-10 pb-24 pt-4 max-w-[1200px] mx-auto space-y-8">
      {/* Header */}
      <header className="border-b border-[var(--am-border)] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sky-500 text-[12px] font-bold uppercase tracking-[0.06em] mb-1">
            <Send className="w-3.5 h-3.5" />
            Passerelle Bot &amp; Canal Telegram
          </div>
          <h1 className="text-[32px] md:text-[36px] font-bold tracking-[-0.03em]">
            Bot Telegram
          </h1>
          <p className="text-[14px] text-[var(--am-text-secondary)] mt-1 max-w-2xl">
            Synchronisez les nouveaux morceaux reçus par votre bot ou importez directement
            l’historique d’un canal Telegram où votre bot est administrateur.
          </p>
        </div>

        {telegramTracks.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => enrichLibraryMetadata(unclassifiedCount === 0)}
              disabled={isEnrichingMetadata}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--am-bg-subtle)] hover:bg-[var(--am-bg-active)] border border-[var(--am-border-strong)] text-[13px] font-semibold cursor-pointer disabled:opacity-60"
            >
              {isEnrichingMetadata ? (
                <Loader2 className="w-4 h-4 animate-spin text-[var(--am-accent)]" />
              ) : (
                <Sparkles className="w-4 h-4 text-[var(--am-accent)]" />
              )}
              {isEnrichingMetadata && enrichProgress
                ? `Classement ${enrichProgress.current}/${enrichProgress.total} (${enrichProgress.matched} trouvés)…`
                : unclassifiedCount > 0
                ? `Classer ${unclassifiedCount} titres`
                : 'Reclasser Albums & Artistes'}
            </button>
            <button
              type="button"
              onClick={() => playQueue(telegramTracks, 0)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] text-white text-[13.5px] font-semibold cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Tout lire ({telegramTracks.length})
            </button>
          </div>
        )}
      </header>

      {/* Live Classification Progress Banner */}
      {(isEnrichingMetadata || unclassifiedCount > 0) && telegramTracks.length > 0 && (
        <div className="rounded-[14px] p-4 bg-[var(--am-accent-soft)] border border-[var(--am-accent)]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 flex-1 min-w-0">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--am-text)]">
              {isEnrichingMetadata ? (
                <Loader2 className="w-4 h-4 animate-spin text-[var(--am-accent)] shrink-0" />
              ) : (
                <Sparkles className="w-4 h-4 text-[var(--am-accent)] shrink-0" />
              )}
              <span>
                {isEnrichingMetadata && enrichProgress
                  ? `Identification des vrais albums et artistes : ${enrichProgress.current} / ${enrichProgress.total} (${enrichProgress.matched} classés)…`
                  : `${unclassifiedCount} morceau${unclassifiedCount > 1 ? 'x' : ''} encore sous « Bot Telegram / Canal • Musique »`}
              </span>
            </div>
            {isEnrichingMetadata && enrichProgress && (
              <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[var(--am-accent)] transition-all duration-300"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((enrichProgress.current / Math.max(1, enrichProgress.total)) * 100)
                    )}%`,
                  }}
                />
              </div>
            )}
          </div>
          {!isEnrichingMetadata && unclassifiedCount > 0 && (
            <button
              type="button"
              onClick={() => enrichLibraryMetadata(false)}
              className="px-4 py-2 rounded-lg bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] text-white text-[13px] font-semibold shrink-0 cursor-pointer"
            >
              Classer maintenant
            </button>
          )}
        </div>
      )}

      {/* Step 1: Bot Connection + Diagnostics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 rounded-[16px] p-6 bg-[var(--am-bg-subtle)] border border-[var(--am-border)] space-y-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[17px] font-bold">1. Connexion du Bot</h2>
            {telegramConfig.botUsername && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold bg-emerald-500/15 text-emerald-500">
                <CheckCircle2 className="w-3.5 h-3.5" />@{telegramConfig.botUsername}
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tg-token-input"
              className="block text-[13px] font-semibold text-[var(--am-text-secondary)]"
            >
              Token API du Bot Telegram
            </label>
            <div className="relative">
              <input
                id="tg-token-input"
                type={showToken ? 'text' : 'password'}
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="1234567890:AAHxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[var(--am-bg)] border border-[var(--am-border-strong)] text-[13.5px] font-mono text-[var(--am-text)] placeholder:text-[var(--am-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--am-text-tertiary)] hover:text-[var(--am-text)]"
                aria-label="Afficher ou masquer le token"
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[12px] text-[var(--am-text-tertiary)] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              Token stocké uniquement en local dans votre navigateur.
            </p>
          </div>

          <label className="flex items-center justify-between p-3.5 rounded-xl bg-[var(--am-bg)] border border-[var(--am-border)] cursor-pointer">
            <div className="flex items-center gap-3">
              <Sparkles className="w-4 h-4 text-[var(--am-accent)] shrink-0" />
              <div>
                <p className="text-[13.5px] font-semibold">Enrichir les pochettes HD</p>
                <p className="text-[12px] text-[var(--am-text-secondary)]">
                  Associe automatiquement la pochette Apple Music haute définition
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoArtwork}
              onChange={(e) => setAutoArtwork(e.target.checked)}
              className="w-4 h-4 accent-[#FA233B]"
            />
          </label>

          <label className="flex items-center justify-between p-3.5 rounded-xl bg-[var(--am-bg)] border border-[var(--am-border)] cursor-pointer">
            <div className="flex items-center gap-3">
              <RefreshCw className="w-4 h-4 text-emerald-500 shrink-0" />
              <div>
                <p className="text-[13.5px] font-semibold">
                  Mise à jour auto (chaque 100 nouveaux morceaux)
                </p>
                <p className="text-[12px] text-[var(--am-text-secondary)]">
                  Surveille le bot automatiquement, classe les nouveautés et sauvegarde sur le cloud
                  à chaque lot de 100 sons
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={telegramConfig.autoSyncEnabled !== false}
              onChange={(e) => updateTelegramConfig({ autoSyncEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#FA233B]"
            />
          </label>

          {/* 24/7 Server Webhook Auto-Sync Card */}
          <div className="p-3.5 rounded-xl bg-[var(--am-bg)] border border-[var(--am-border)] space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <Zap className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-[13.5px] font-semibold">Synchro 24h/24 (Webhook Serveur)</p>
                    <span
                      className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${
                        telegramConfig.webhookEnabled
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-[var(--am-bg-subtle)] text-[var(--am-text-tertiary)]'
                      }`}
                    >
                      {telegramConfig.webhookEnabled ? 'Actif 24h/24' : 'Inactif'}
                    </span>
                  </div>
                  <p className="text-[12px] text-[var(--am-text-secondary)] mt-0.5 leading-snug">
                    Chaque son transféré à votre bot est ajouté, classé et disponible pour tous vos
                    amis automatiquement — même appli et iPhone fermés.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {!cloudUser ? (
                <button
                  type="button"
                  onClick={() => setCloudSyncOpen(true)}
                  className="px-3.5 py-1.5 rounded-lg bg-[var(--am-accent-soft)] text-[var(--am-accent)] text-[12.5px] font-semibold cursor-pointer"
                >
                  Se connecter à Synchro Cloud d’abord
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isTogglingWebhook || !telegramConfig.token}
                  onClick={async () => {
                    const res = await toggleTelegramWebhook(!telegramConfig.webhookEnabled);
                    setStatus(res);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold transition-colors cursor-pointer disabled:opacity-45 ${
                    telegramConfig.webhookEnabled
                      ? 'bg-red-500/12 text-red-500 hover:bg-red-500/20'
                      : 'bg-emerald-500 hover:bg-emerald-600 text-white'
                  }`}
                >
                  {isTogglingWebhook && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {telegramConfig.webhookEnabled
                    ? 'Désactiver le webhook 24h/24'
                    : 'Activer la synchro 24h/24'}
                </button>
              )}
            </div>
          </div>

          {/* Status & Connection Badges */}
          {telegramConfig.botUsername && (
            <div className="flex flex-wrap gap-2 text-[12px]">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg ${
                  telegramConfig.userChatId
                    ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                }`}
              >
                {telegramConfig.userChatId ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Chat privé détecté ({telegramConfig.userChatLabel})
                  </>
                ) : (
                  <>
                    <Info className="w-3.5 h-3.5" />
                    Envoyez /start à @{telegramConfig.botUsername} puis resynchronisez
                  </>
                )}
              </span>

              {detectedChannels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setChannelInput(ch.username ? `@${ch.username}` : String(ch.id));
                    if (ch.lastMessageId) {
                      setToId(ch.lastMessageId);
                      setFromId(Math.max(1, ch.lastMessageId - 49));
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-500 hover:bg-sky-500/25 font-medium cursor-pointer"
                >
                  <Hash className="w-3 h-3" />
                  {ch.title}
                </button>
              ))}
            </div>
          )}

          {status && (
            <div
              className={`p-3.5 rounded-xl text-[13px] flex items-start gap-2.5 ${
                status.ok
                  ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                  : 'bg-red-500/12 text-red-600 dark:text-red-400'
              }`}
            >
              {status.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{status.message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={!tokenInput.trim() || isSyncingTelegram || isScanningBot}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 disabled:opacity-45 text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
            >
              {isSyncingTelegram ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              {telegramConfig.botUsername
                ? 'Synchroniser les nouveaux sons'
                : 'Connecter & Synchroniser'}
            </button>

            {telegramConfig.token && (
              isScanningBot ? (
                <button
                  type="button"
                  onClick={cancelBotScan}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-500 border border-red-500/30 text-[13px] font-semibold transition-colors cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Arrêter le scan
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSyncingTelegram || !telegramConfig.userChatId}
                  onClick={async () => {
                    setStatus(null);
                    const res = await scanBotMissingTracks();
                    setStatus(res);
                  }}
                  title="Parcourt tous les messages du bot pour retrouver les morceaux sautés ou anciens qui ne sont pas encore dans l'app"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] disabled:opacity-45 text-white text-[13px] font-semibold transition-colors cursor-pointer"
                >
                  <SearchCheck className="w-4 h-4" />
                  Récupérer tous les morceaux manquants
                </button>
              )
            )}
          </div>

          {isScanningBot && botScanProgress && (
            <div className="p-3.5 rounded-xl bg-[var(--am-bg)] border border-[var(--am-border-strong)] space-y-2">
              <div className="flex items-center justify-between text-[12.5px] font-semibold">
                <span className="flex items-center gap-2 text-[var(--am-text)]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--am-accent)]" />
                  Scan complet du bot en cours…
                </span>
                <span className="tabular-nums text-[var(--am-accent)]">
                  {botScanProgress.scanned} / {botScanProgress.total}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[var(--am-border)] overflow-hidden">
                <div
                  className="h-full bg-[var(--am-accent)] transition-all duration-200"
                  style={{
                    width: `${
                      botScanProgress.total > 0
                        ? Math.min(100, Math.round((botScanProgress.scanned / botScanProgress.total) * 100))
                        : 0
                    }%`,
                  }}
                />
              </div>
              <p className="text-[11.5px] text-[var(--am-text-secondary)]">
                +{botScanProgress.added} manquant{botScanProgress.added > 1 ? 's' : ''} ajouté
                {botScanProgress.added > 1 ? 's' : ''} • {botScanProgress.alreadyInApp} déjà dans
                l’app
                {botScanProgress.skippedTooLarge > 0 &&
                  ` • ${botScanProgress.skippedTooLarge} > 20 Mo ignoré(s)`}
              </p>
            </div>
          )}
        </form>

        {/* Step 2: Import Existing Channel History */}
        <form
          onSubmit={handleScanChannel}
          className="lg:col-span-6 rounded-[16px] p-6 bg-[var(--am-bg-subtle)] border border-[var(--am-border)] space-y-4 flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div>
              <h2 className="text-[17px] font-bold">2. Importer les sons déjà dans un canal</h2>
              <p className="text-[12.5px] text-[var(--am-text-secondary)] mt-1 leading-relaxed">
                L’API Telegram ne transmet que les nouveaux messages via <code>getUpdates</code>.
                Pour importer les sons <strong>déjà publiés</strong> dans votre canal :
              </p>
              <ol className="mt-2 space-y-1 text-[12.5px] text-[var(--am-text-secondary)] list-decimal pl-4">
                <li>
                  Ajoutez votre bot comme <strong className="text-[var(--am-text)]">Administrateur</strong> du canal.
                </li>
                <li>
                  Envoyez <strong className="text-[var(--am-text)]">/start</strong> en privé à votre bot puis cliquez sur{' '}
                  <em>Synchroniser</em> à gauche.
                </li>
                <li>
                  Sur Telegram, faites clic droit sur le <strong>dernier son du canal → Copier le lien du message</strong> et collez-le ci-dessous.
                </li>
              </ol>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="tg-channel-input"
                className="block text-[13px] font-semibold text-[var(--am-text-secondary)]"
              >
                Lien d’un message du canal (ou @nom / ID -100…)
              </label>
              <input
                id="tg-channel-input"
                type="text"
                value={channelInput}
                onChange={(e) => handleChannelInputChange(e.target.value)}
                placeholder="https://t.me/c/1234567890/45  ou  https://t.me/moncanal/45"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--am-bg)] border border-[var(--am-border-strong)] text-[13px] text-[var(--am-text)] placeholder:text-[var(--am-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-medium text-[var(--am-text-secondary)] mb-1">
                  Du message #
                </label>
                <input
                  type="number"
                  min={1}
                  value={fromId}
                  onChange={(e) => setFromId(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--am-bg)] border border-[var(--am-border-strong)] text-[13px] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[var(--am-text-secondary)] mb-1">
                  Au message # (max 80 / lot)
                </label>
                <input
                  type="number"
                  min={1}
                  value={toId}
                  onChange={(e) => setToId(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--am-bg)] border border-[var(--am-border-strong)] text-[13px] tabular-nums"
                />
              </div>
            </div>

            {scanStatus && (
              <div
                className={`p-3 rounded-xl text-[12.5px] flex items-start gap-2 ${
                  scanStatus.ok
                    ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                    : 'bg-red-500/12 text-red-600 dark:text-red-400'
                }`}
              >
                {scanStatus.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{scanStatus.message}</span>
              </div>
            )}
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              disabled={
                !telegramConfig.token ||
                !telegramConfig.userChatId ||
                !channelInput.trim() ||
                isScanningChannel
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] disabled:opacity-45 text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
            >
              {isScanningChannel ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              {isScanningChannel ? 'Import du canal en cours…' : 'Importer les sons du canal'}
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--am-bg)] border border-[var(--am-border-strong)] hover:bg-[var(--am-bg-hover)] text-[12.5px] font-semibold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-emerald-500" />
              Fichiers locaux (&gt; 20 Mo)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) handleImportFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>
        </form>
      </div>

      {/* Lovable / Cross-Device Backup & Restore Bar */}
      <section className="rounded-[16px] p-5 bg-[var(--am-bg-subtle)] border border-[var(--am-border)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-0.5 min-w-0">
          <h3 className="text-[15px] font-bold">
            Sauvegarde &amp; Transfert vers Lovable ({telegramTracks.length} morceaux)
          </h3>
          <p className="text-[12.5px] text-[var(--am-text-secondary)]">
            Exportez votre bibliothèque déjà classée (albums, artistes, pochettes, playlists,
            favoris) en 1 fichier <code>.json</code> pour la réimporter en 1 clic sur Lovable ou un
            autre appareil — sans rien re-télécharger ni re-classer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={telegramTracks.length === 0}
            onClick={() => exportLibraryBackup(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--am-bg)] border border-[var(--am-border-strong)] hover:bg-[var(--am-bg-hover)] disabled:opacity-45 text-[13px] font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[var(--am-accent)]" />
            Exporter (.json)
          </button>

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--am-bg)] border border-[var(--am-border-strong)] hover:bg-[var(--am-bg-hover)] text-[13px] font-semibold cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-sky-500" />
            Importer (.json)
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importLibraryBackup(f);
              e.target.value = '';
            }}
          />
        </div>
      </section>

      {/* Synced Telegram Tracks — Grouped by Real Albums, Artists, or Songs */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-[20px] font-bold tracking-[-0.02em]">
            Bibliothèque Telegram ({telegramTracks.length})
          </h2>

          {telegramTracks.length > 0 && (
            <div className="inline-flex items-center gap-1.5">
              {(
                [
                  { id: 'albums', label: `Albums (${tgAlbums.length})`, icon: <Disc3 className="w-3.5 h-3.5" /> },
                  { id: 'artists', label: `Artistes (${tgArtists.length})`, icon: <Users className="w-3.5 h-3.5" /> },
                  { id: 'songs', label: `Morceaux (${telegramTracks.length})`, icon: <Music2 className="w-3.5 h-3.5" /> },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold transition-all cursor-pointer ${
                    viewMode === tab.id
                      ? 'bg-[var(--am-accent)] text-white shadow-xs'
                      : 'bg-[var(--am-bg-subtle)] text-[var(--am-text-secondary)] hover:text-[var(--am-text)]'
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {telegramTracks.length === 0 ? (
          <div className="rounded-[14px] border border-[var(--am-border)] p-10 text-center text-[var(--am-text-secondary)] text-[14px]">
            Aucun audio Telegram importé pour l’instant. Connectez votre bot à gauche, puis
            importez l’historique de votre canal à droite (ou transférez des sons directement au bot).
          </div>
        ) : viewMode === 'albums' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
            {tgAlbums.map((album) => (
              <AlbumCard
                key={album.id}
                album={album}
                onPlayAlbum={(a) => a.tracks && playQueue(a.tracks, 0)}
              />
            ))}
          </div>
        ) : viewMode === 'artists' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
            {tgArtists.map((artist) => (
              <div
                key={artist.name}
                onClick={() => navigate({ section: 'artist_detail', artistName: artist.name })}
                className="group cursor-pointer flex flex-col items-center text-center"
              >
                <div className="w-28 h-28 rounded-full overflow-hidden shadow-md bg-[var(--am-bg-subtle)] group-hover:scale-[1.03] transition-transform">
                  <img
                    src={artist.artworkUrl}
                    alt={artist.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="mt-2.5 text-[14px] font-semibold truncate max-w-full">
                  {artist.name}
                </p>
                <p className="text-[12px] text-[var(--am-text-tertiary)]">
                  {artist.albumCount} album{artist.albumCount > 1 ? 's' : ''} • {artist.count}{' '}
                  morceau{artist.count > 1 ? 'x' : ''}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-0.5">
            {telegramTracks.map((track, idx) => (
              <TrackRow key={track.id} track={track} index={idx} contextQueue={telegramTracks} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
