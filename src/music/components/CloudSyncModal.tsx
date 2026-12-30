import { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useMusic } from '../context/MusicContext';

function getPasswordStrength(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: '', color: '' };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;

  if (pw.length < 8 || score <= 1) {
    return { score: 1, label: 'Faible (8 caractères min.)', color: 'bg-red-500 text-red-500' };
  }
  if (score <= 3) {
    return { score: 2, label: 'Moyen', color: 'bg-amber-500 text-amber-500' };
  }
  return { score: 3, label: 'Fort', color: 'bg-emerald-500 text-emerald-500' };
}

export function CloudSyncModal() {
  const {
    cloudSyncOpen,
    setCloudSyncOpen,
    cloudUser,
    isCloudSyncing,
    lastCloudSyncAt,
    cloudSyncError,
    signInCloud,
    signUpCloud,
    signOutCloud,
    syncCloudNow,
    telegramTracks,
    playlists,
    favoriteIds,
  } = useMusic();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  if (!cloudSyncOpen) return null;

  const strength = getPasswordStrength(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    if (mode === 'signup' && password.length < 8) {
      setFeedback({
        ok: false,
        message: 'Utilise un mot de passe d’au moins 8 caractères pour sécuriser ton compte.',
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    const res =
      mode === 'login'
        ? await signInCloud(email.trim(), password)
        : await signUpCloud(email.trim(), password);
    setSubmitting(false);
    setFeedback(res);
    if (res.ok && mode === 'login') {
      setPassword('');
    }
  };

  const formattedSyncTime = lastCloudSyncAt
    ? new Date(lastCloudSyncAt).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center sm:p-4 bg-black/55 backdrop-blur-md"
      onClick={() => setCloudSyncOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="am-fade-scale w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[var(--am-bg-elevated)] border border-[var(--am-border-strong)] shadow-2xl overflow-hidden"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--am-border)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-4 h-4 text-[var(--am-accent)]" />
            <h2 className="text-[17px] font-bold">Synchro Cloud</h2>
          </div>
          <button
            type="button"
            onClick={() => setCloudSyncOpen(false)}
            className="p-1.5 rounded-full hover:bg-[var(--am-bg-hover)] text-[var(--am-text-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {cloudUser ? (
            <>
              {/* Connected Account Card */}
              <div className="rounded-2xl p-4 bg-emerald-500/10 border border-emerald-500/25 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span className="text-[14px] font-bold truncate">{cloudUser.email}</span>
                  </div>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-500 shrink-0">
                    Connecté
                  </span>
                </div>
                <p className="text-[12.5px] text-[var(--am-text-secondary)]">
                  {telegramTracks.length} morceaux • {playlists.length} playlists •{' '}
                  {favoriteIds.size} favoris
                  {formattedSyncTime && ` • Synchro à ${formattedSyncTime}`}
                </p>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl p-3 bg-[var(--am-bg-subtle)] border border-[var(--am-border)] text-[12px] text-[var(--am-text-secondary)] leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  Tes <strong>playlists, favoris et Replay</strong> sont strictement isolés sur ton
                  compte (RLS). Les clés serveur restent protégées côté backend.
                </span>
              </div>

              {cloudSyncError && (
                <div className="p-3 rounded-xl bg-red-500/12 text-red-500 text-[12.5px]">
                  {cloudSyncError}
                </div>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={isCloudSyncing}
                  onClick={() => syncCloudNow()}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] disabled:opacity-55 text-white text-[13.5px] font-semibold cursor-pointer active:scale-95 transition-transform"
                >
                  {isCloudSyncing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  {isCloudSyncing ? 'Synchronisation…' : 'Synchroniser maintenant'}
                </button>
                <button
                  type="button"
                  onClick={() => signOutCloud()}
                  title="Se déconnecter"
                  className="px-3.5 py-2.5 rounded-xl bg-[var(--am-bg-subtle)] hover:bg-red-500/12 text-[var(--am-text-secondary)] hover:text-red-500 border border-[var(--am-border)] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start gap-3 rounded-2xl p-3.5 bg-[var(--am-bg-subtle)] border border-[var(--am-border)]">
                <CloudOff className="w-5 h-5 text-[var(--am-text-tertiary)] shrink-0 mt-0.5" />
                <p className="text-[12.5px] text-[var(--am-text-secondary)] leading-relaxed">
                  Crée ton propre compte pour accéder au <strong>catalogue commun</strong> tout en
                  gardant <strong>tes propres playlists, favoris et Replay</strong> protégés et
                  synchronisés sur tes appareils.
                </p>
              </div>

              {/* Login / Signup Switcher */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--am-bg-subtle)] border border-[var(--am-border)]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setFeedback(null);
                  }}
                  className={`py-1.5 rounded-lg text-[13px] font-semibold transition-all cursor-pointer ${
                    mode === 'login'
                      ? 'bg-[var(--am-bg)] text-[var(--am-text)] shadow-xs'
                      : 'text-[var(--am-text-secondary)]'
                  }`}
                >
                  Connexion
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setFeedback(null);
                  }}
                  className={`py-1.5 rounded-lg text-[13px] font-semibold transition-all cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-[var(--am-bg)] text-[var(--am-text)] shadow-xs'
                      : 'text-[var(--am-text-secondary)]'
                  }`}
                >
                  Créer un compte
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="relative">
                  <Mail className="w-4 h-4 text-[var(--am-text-tertiary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Adresse e-mail"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[var(--am-bg)] border border-[var(--am-border-strong)] text-[14px] focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[var(--am-text-tertiary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={mode === 'signup' ? 8 : 6}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === 'signup'
                          ? 'Mot de passe (8 caractères min.)'
                          : 'Mot de passe'
                      }
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[var(--am-bg)] border border-[var(--am-border-strong)] text-[14px] focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--am-text-tertiary)] hover:text-[var(--am-text)] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {mode === 'signup' && password.length > 0 && (
                    <div className="px-1 space-y-1">
                      <div className="grid grid-cols-3 gap-1">
                        {[1, 2, 3].map((step) => (
                          <div
                            key={step}
                            className={`h-1 rounded-full transition-colors ${
                              strength.score >= step
                                ? strength.color.split(' ')[0]
                                : 'bg-[var(--am-border-strong)]'
                            }`}
                          />
                        ))}
                      </div>
                      <p className={`text-[11px] font-medium ${strength.color.split(' ')[1]}`}>
                        Sécurité : {strength.label}
                      </p>
                    </div>
                  )}
                </div>

                {feedback && (
                  <div
                    className={`p-3 rounded-xl text-[12.5px] leading-snug ${
                      feedback.ok
                        ? 'bg-emerald-500/12 text-emerald-500'
                        : 'bg-red-500/12 text-red-500'
                    }`}
                  >
                    {feedback.message}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-xl bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] disabled:opacity-55 text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-transform"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {mode === 'login' ? 'Se connecter & synchroniser' : 'Créer mon compte'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
