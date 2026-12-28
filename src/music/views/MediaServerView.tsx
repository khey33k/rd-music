import { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Disc3,
  Eye,
  EyeOff,
  ListMusic,
  Loader2,
  LogOut,
  Music2,
  Play,
  RefreshCw,
  Search,
  Server,
  Settings2,
  Shuffle,
  Terminal,
  Users,
} from 'lucide-react';
import type { MediaServerType } from '../types/music';
import { useMusic } from '../context/MusicContext';
import { fetchServerPlaylistTracks, searchMediaServer } from '../services/mediaServerApi';
import { AlbumCard } from '../components/AlbumCard';
import { TrackRow } from '../components/TrackRow';
import { formatTotalDuration } from '../utils/format';

export function MediaServerView() {
  const {
    mediaServerConfig,
    serverAlbums,
    serverSongs,
    serverArtists,
    serverPlaylists,
    isConnectingServer,
    isLoadingServer,
    connectMediaServer,
    disconnectMediaServer,
    refreshMediaServer,
    playQueue,
    navigate,
    showToast,
  } = useMusic();

  const [serverType, setServerType] = useState<MediaServerType>(mediaServerConfig.type);
  const [url, setUrl] = useState(mediaServerConfig.url || 'http://localhost:4533');
  const [username, setUsername] = useState(mediaServerConfig.username || '');
  const [password, setPassword] = useState(mediaServerConfig.password || '');
  const [customProxyUrl, setCustomProxyUrl] = useState(mediaServerConfig.customProxyUrl || '');
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [showConfigForm, setShowConfigForm] = useState(!mediaServerConfig.connected);

  const [activeTab, setActiveTab] = useState<'albums' | 'songs' | 'artists' | 'playlists'>('albums');
  const [serverQuery, setServerQuery] = useState('');
  const [searchTracks, setSearchTracks] = useState(serverSongs);
  const [searchingServer, setSearchingServer] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const handleTypeSwitch = (nextType: MediaServerType) => {
    setServerType(nextType);
    if (
      (nextType === 'jellyfin' && url === 'http://localhost:4533') ||
      !url.trim()
    ) {
      setUrl('http://localhost:8096');
    } else if (nextType === 'subsonic' && url === 'http://localhost:8096') {
      setUrl('http://localhost:4533');
    }
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    const res = await connectMediaServer({
      ...mediaServerConfig,
      type: serverType,
      url,
      username,
      password,
      customProxyUrl: customProxyUrl.trim() || undefined,
    });
    setStatus(res);
    if (res.ok) {
      setShowConfigForm(false);
    }
  };

  const handleServerSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serverQuery.trim()) return;
    setSearchingServer(true);
    try {
      const res = await searchMediaServer(mediaServerConfig, serverQuery);
      setSearchTracks(res.songs);
      setActiveTab('songs');
      if (res.songs.length === 0) {
        showToast(`Aucun morceau trouvé sur le serveur pour « ${serverQuery} »`);
      }
    } catch {
      showToast('Erreur de recherche sur le serveur');
    } finally {
      setSearchingServer(false);
    }
  };

  const handlePlayServerPlaylist = async (playlistId: string, name: string) => {
    try {
      const tracks = await fetchServerPlaylistTracks(mediaServerConfig, playlistId);
      if (tracks.length > 0) {
        playQueue(tracks, 0);
        showToast(`Lecture de la playlist « ${name} » (${tracks.length} titres)`);
      } else {
        showToast('Cette playlist serveur est vide');
      }
    } catch {
      showToast('Impossible de charger cette playlist');
    }
  };

  const navidromeCmd = 'brew install navidrome && navidrome --musicfolder ~/Music';

  const copyCommand = () => {
    navigator.clipboard?.writeText(navidromeCmd);
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 2000);
  };

  const displayedSongs = serverQuery.trim() ? searchTracks : serverSongs;

  return (
    <div className="px-6 md:px-10 pb-24 pt-4 max-w-[1440px] mx-auto space-y-8">
      {/* Header */}
      <header className="border-b border-[var(--am-border)] pb-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-violet-500 text-[12px] font-bold uppercase tracking-[0.06em] mb-1">
            <Server className="w-3.5 h-3.5" />
            Navidrome • Subsonic • Jellyfin
          </div>
          <h1 className="text-[32px] md:text-[36px] font-bold tracking-[-0.03em]">
            Serveur Musical
          </h1>
          <p className="text-[14px] text-[var(--am-text-secondary)] mt-0.5 max-w-2xl">
            Streamez toute votre bibliothèque personnelle MP3 / FLAC / Lossless en intégralité et
            sans limite de taille directement dans cette interface Apple Music.
          </p>
        </div>

        {mediaServerConfig.connected && (
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-semibold bg-emerald-500/15 text-emerald-500">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {mediaServerConfig.serverName || 'Connecté'}
            </span>
            <button
              type="button"
              onClick={refreshMediaServer}
              disabled={isLoadingServer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--am-bg-subtle)] border border-[var(--am-border)] hover:bg-[var(--am-bg-hover)] text-[13px] font-medium cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingServer ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
            <button
              type="button"
              onClick={() => setShowConfigForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--am-bg-subtle)] border border-[var(--am-border)] hover:bg-[var(--am-bg-hover)] text-[13px] font-medium cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              Réglages
            </button>
            <button
              type="button"
              onClick={() => {
                disconnectMediaServer();
                setShowConfigForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-medium text-red-500 hover:bg-red-500/10 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Déconnecter
            </button>
          </div>
        )}
      </header>

      {/* Connection Form & Quick Mac Setup Guide */}
      {(!mediaServerConfig.connected || showConfigForm) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleConnect}
            className="lg:col-span-7 rounded-[16px] p-6 bg-[var(--am-bg-subtle)] border border-[var(--am-border)] space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-[17px] font-bold">Connecter votre serveur</h2>

              {/* Protocol Segmented Control */}
              <div className="grid grid-cols-2 p-0.5 rounded-[9px] bg-[var(--am-lcd-bg)] border border-[var(--am-lcd-border)] text-[12.5px] font-semibold">
                <button
                  type="button"
                  onClick={() => handleTypeSwitch('subsonic')}
                  className={`px-3 py-1.5 rounded-[7px] transition-all cursor-pointer ${
                    serverType === 'subsonic'
                      ? 'bg-[var(--am-bg-elevated)] text-[var(--am-text)] shadow-xs'
                      : 'text-[var(--am-text-secondary)]'
                  }`}
                >
                  Navidrome / Subsonic
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeSwitch('jellyfin')}
                  className={`px-3 py-1.5 rounded-[7px] transition-all cursor-pointer ${
                    serverType === 'jellyfin'
                      ? 'bg-[var(--am-bg-elevated)] text-[var(--am-text)] shadow-xs'
                      : 'text-[var(--am-text-secondary)]'
                  }`}
                >
                  Jellyfin
                </button>
              </div>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-[13px] font-semibold text-[var(--am-text-secondary)] mb-1">
                  URL du serveur
                </label>
                <input
                  type="text"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder={
                    serverType === 'subsonic'
                      ? 'http://localhost:4533  ou  https://music.mondomaine.fr'
                      : 'http://localhost:8096  ou  https://jellyfin.mondomaine.fr'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--am-bg)] border border-[var(--am-border-strong)] text-[13.5px] text-[var(--am-text)] placeholder:text-[var(--am-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[13px] font-semibold text-[var(--am-text-secondary)] mb-1">
                    Nom d’utilisateur
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--am-bg)] border border-[var(--am-border-strong)] text-[13.5px] text-[var(--am-text)] focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-[var(--am-text-secondary)] mb-1">
                    Mot de passe
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[var(--am-bg)] border border-[var(--am-border-strong)] text-[13.5px] text-[var(--am-text)] focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--am-text-tertiary)] hover:text-[var(--am-text)]"
                      aria-label="Afficher le mot de passe"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <details className="rounded-xl bg-[var(--am-bg)] border border-[var(--am-border)] px-3.5 py-2.5">
                <summary className="text-[12.5px] font-semibold text-[var(--am-text-secondary)] cursor-pointer select-none">
                  Options Lovable / Proxy Edge Function (optionnel)
                </summary>
                <div className="mt-2.5 space-y-1.5">
                  <input
                    type="text"
                    value={customProxyUrl}
                    onChange={(e) => setCustomProxyUrl(e.target.value)}
                    placeholder="https://<projet>.supabase.co/functions/v1/media-proxy"
                    className="w-full px-3 py-2 rounded-lg bg-[var(--am-bg-subtle)] border border-[var(--am-border-strong)] text-[12.5px] font-mono text-[var(--am-text)] placeholder:text-[var(--am-text-tertiary)] focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                  />
                  <p className="text-[11.5px] text-[var(--am-text-tertiary)] leading-relaxed">
                    En production sur Lovable (HTTPS), laissez vide si votre serveur Navidrome/Jellyfin est en HTTPS avec CORS activé, ou collez l’URL de la fonction <code>supabase/functions/media-proxy</code>.
                  </p>
                </div>
              </details>
            </div>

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

            <button
              type="submit"
              disabled={isConnectingServer || !url.trim() || !username.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-45 text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
            >
              {isConnectingServer ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Server className="w-4 h-4" />
              )}
              {isConnectingServer ? 'Connexion en cours…' : 'Connecter le serveur'}
            </button>
          </form>

          {/* Quick Mac Setup Card */}
          <div className="lg:col-span-5 rounded-[16px] p-6 bg-[var(--am-bg-subtle)] border border-[var(--am-border)] space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-violet-500/15 text-violet-500 flex items-center justify-center">
                <Terminal className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-[15.5px] font-bold">Installer Navidrome en 1 minute sur Mac</h3>
                <p className="text-[12px] text-[var(--am-text-secondary)]">
                  Serveur léger open-source compatible FLAC / ALAC / MP3
                </p>
              </div>
            </div>

            <ol className="space-y-2 text-[13px] text-[var(--am-text-secondary)] list-decimal pl-4">
              <li>Lancez Navidrome sur votre dossier de musique dans le Terminal :</li>
            </ol>

            <div className="relative rounded-xl bg-black/85 text-zinc-100 p-3.5 font-mono text-[12px] overflow-x-auto">
              <code>{navidromeCmd}</code>
              <button
                type="button"
                onClick={copyCommand}
                title="Copier la commande"
                className="absolute right-2.5 top-2.5 p-1.5 rounded-md bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                {copiedCmd ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>

            <ol start={2} className="space-y-2 text-[13px] text-[var(--am-text-secondary)] list-decimal pl-4">
              <li>
                Ouvrez <code className="text-[var(--am-text)]">http://localhost:4533</code> une
                première fois pour créer votre compte admin.
              </li>
              <li>
                Revenez ici, entrez vos identifiants et cliquez sur{' '}
                <strong className="text-[var(--am-text)]">Connecter le serveur</strong> : toute
                votre bibliothèque apparaît dans l’interface Apple Music !
              </li>
            </ol>
          </div>
        </div>
      )}

      {/* Connected Server Library Browser */}
      {mediaServerConfig.connected && (
        <div className="space-y-6">
          {/* Toolbar: Search inside server + Tabs + Play/Shuffle */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'albums', label: `Albums (${serverAlbums.length})`, icon: <Disc3 className="w-3.5 h-3.5" /> },
                  { id: 'songs', label: `Morceaux (${serverSongs.length})`, icon: <Music2 className="w-3.5 h-3.5" /> },
                  { id: 'artists', label: `Artistes (${serverArtists.length})`, icon: <Users className="w-3.5 h-3.5" /> },
                  { id: 'playlists', label: `Playlists (${serverPlaylists.length})`, icon: <ListMusic className="w-3.5 h-3.5" /> },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-[var(--am-accent)] text-white shadow-xs'
                      : 'bg-[var(--am-bg-subtle)] text-[var(--am-text-secondary)] hover:text-[var(--am-text)]'
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2.5">
              <form onSubmit={handleServerSearch} className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-[var(--am-text-tertiary)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={serverQuery}
                  onChange={(e) => {
                    setServerQuery(e.target.value);
                    if (!e.target.value.trim()) setSearchTracks(serverSongs);
                  }}
                  placeholder="Filtrer / chercher sur le serveur…"
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[var(--am-bg-subtle)] border border-[var(--am-border)] text-[13px] focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                />
              </form>

              {serverSongs.length > 0 && (
                <button
                  type="button"
                  onClick={() => playQueue(serverSongs, 0, true)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] text-white text-[13px] font-semibold cursor-pointer shrink-0"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Mix complet
                </button>
              )}
            </div>
          </div>

          {isLoadingServer || searchingServer ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-[var(--am-text-secondary)]">
              <Loader2 className="w-7 h-7 animate-spin text-violet-500" />
              <p className="text-[14px]">Chargement de votre serveur musical…</p>
            </div>
          ) : activeTab === 'albums' ? (
            serverAlbums.length === 0 ? (
              <p className="py-12 text-center text-[var(--am-text-secondary)]">
                Aucun album détecté sur votre serveur. Vérifiez que le scan de votre bibliothèque
                Navidrome / Jellyfin est terminé.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
                {serverAlbums.map((album) => (
                  <AlbumCard key={album.id} album={album} />
                ))}
              </div>
            )
          ) : activeTab === 'songs' ? (
            displayedSongs.length === 0 ? (
              <p className="py-12 text-center text-[var(--am-text-secondary)]">
                Aucun morceau à afficher.
              </p>
            ) : (
              <div className="space-y-0.5">
                {displayedSongs.map((track, idx) => (
                  <TrackRow key={track.id} track={track} index={idx} contextQueue={displayedSongs} />
                ))}
              </div>
            )
          ) : activeTab === 'artists' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
              {serverArtists.map((artist) => (
                <div
                  key={artist.id}
                  onClick={() => navigate({ section: 'artist_detail', artistName: artist.name })}
                  className="group cursor-pointer flex flex-col items-center text-center"
                >
                  <div className="w-28 h-28 rounded-full overflow-hidden shadow-md bg-[var(--am-bg-subtle)] group-hover:scale-[1.03] transition-transform">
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
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {serverPlaylists.map((pl) => (
                <div
                  key={pl.id}
                  onClick={() => handlePlayServerPlaylist(pl.id, pl.name)}
                  className="group p-4 rounded-2xl bg-[var(--am-bg-subtle)] border border-[var(--am-border)] hover:bg-[var(--am-bg-hover)] flex items-center gap-4 cursor-pointer transition-colors"
                >
                  <div className="relative w-16 h-16 rounded-xl overflow-hidden shrink-0 shadow-sm">
                    <img src={pl.artworkUrl} alt={pl.name} className="w-full h-full object-cover" />
                    <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <Play className="w-6 h-6 text-white fill-white ml-0.5" />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold truncate">{pl.name}</p>
                    <p className="text-[12.5px] text-[var(--am-text-secondary)]">
                      {pl.songCount} morceaux
                      {pl.duration > 0 && ` • ${formatTotalDuration(pl.duration)}`}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
