import { HardDriveDownload, Infinity as InfinityIcon, Moon, SlidersHorizontal, Trash2, Waves, X } from 'lucide-react';
import type { EqPresetId } from '../types/music';
import { useMusic } from '../context/MusicContext';
import { EQ_LABELS, EQ_PRESETS } from '../services/audioEngine';

export function AudioSettingsModal() {
  const {
    isIOS,
    audioSettings,
    updateAudioSettings,
    audioSettingsOpen,
    setAudioSettingsOpen,
    offlineIds,
    clearOfflineCache,
    sleepTimerEndsAt,
    sleepTimerEndOfTrack,
    setSleepTimerOpen,
  } = useMusic();

  if (!audioSettingsOpen) return null;

  const presetKeys: EqPresetId[] = [
    'off',
    'bass',
    'hiphop',
    'electronic',
    'vocal',
    'acoustic',
    'latenight',
  ];

  const handleSelectPreset = (presetId: EqPresetId) => {
    updateAudioSettings({
      eqPreset: presetId,
      eqBands: [...EQ_PRESETS[presetId].bands] as [number, number, number, number, number],
    });
  };

  const handleBandChange = (idx: number, val: number) => {
    const nextBands = [...audioSettings.eqBands] as [number, number, number, number, number];
    nextBands[idx] = val;
    updateAudioSettings({
      eqPreset: 'custom',
      eqBands: nextBands,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 bg-black/55 backdrop-blur-md"
      onClick={() => setAudioSettingsOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="am-fade-scale w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[var(--am-bg-elevated)] border border-[var(--am-border-strong)] shadow-2xl overflow-hidden max-h-[88dvh] flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--am-border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-4 h-4 text-[var(--am-accent)]" />
            <h2 className="text-[17px] font-bold">Réglages Audio</h2>
          </div>
          <button
            type="button"
            onClick={() => setAudioSettingsOpen(false)}
            className="p-1.5 rounded-full hover:bg-[var(--am-bg-hover)] text-[var(--am-text-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-6 overflow-y-auto am-scroll">
          {isIOS && (
            <div className="rounded-xl px-3.5 py-2.5 bg-emerald-500/12 border border-emerald-500/25 text-[12px] text-[var(--am-text-secondary)] leading-relaxed">
              <strong className="text-emerald-400">Mode arrière-plan iPhone actif :</strong> l’audio utilise le lecteur natif iOS pour ne jamais couper hors de l’app ou écran verrouillé. Le volume se règle avec les boutons physiques de l’iPhone.
            </div>
          )}

          {/* Apple Music Mode Mixage (AutoMix DJ Dual-Deck) */}
          <section className="rounded-2xl p-4 bg-[var(--am-bg-subtle)] border border-[var(--am-border)] space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                  style={{ background: 'linear-gradient(135deg, #FA2D48 0%, #BF5AF2 100%)' }}
                >
                  <InfinityIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold leading-tight">Mode Mixage (AutoMix DJ)</h3>
                  <p className="text-[12px] text-[var(--am-text-secondary)]">
                    Enchaîne deux platines en courbe DJ continue façon Apple Music iOS 26
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={audioSettings.autoMix}
                onClick={() => updateAudioSettings({ autoMix: !audioSettings.autoMix })}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                  audioSettings.autoMix ? 'bg-[var(--am-accent)]' : 'bg-[var(--am-border-strong)]'
                }`}
              >
                <span
                  className={`block w-5.5 h-5.5 rounded-full bg-white shadow-sm transform transition-transform duration-200 ${
                    audioSettings.autoMix ? 'translate-x-[22px]' : 'translate-x-[3px]'
                  }`}
                />
              </button>
            </div>

            {audioSettings.autoMix && (
              <div className="space-y-3 pt-2 border-t border-[var(--am-border)]">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="text-[var(--am-text-secondary)] font-medium">
                      Durée de la transition DJ
                    </span>
                    <span className="font-bold tabular-nums text-[var(--am-accent)]">
                      {audioSettings.autoMixSeconds} s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={12}
                    step={1}
                    value={audioSettings.autoMixSeconds}
                    onChange={(e) =>
                      updateAudioSettings({ autoMixSeconds: parseInt(e.target.value, 10) })
                    }
                    className="am-slider w-full"
                    style={{
                      background: `linear-gradient(to right, var(--am-accent) ${
                        ((audioSettings.autoMixSeconds - 4) / 8) * 100
                      }%, var(--am-border-strong) ${((audioSettings.autoMixSeconds - 4) / 8) * 100}%)`,
                      height: '5px',
                      borderRadius: '999px',
                    }}
                  />
                </div>

                <label className="flex items-center justify-between text-[13px] cursor-pointer">
                  <span className="text-[var(--am-text-secondary)]">
                    Transition dynamique (saute les intros lentes)
                  </span>
                  <input
                    type="checkbox"
                    checked={audioSettings.autoMixSkipIntro}
                    onChange={(e) => updateAudioSettings({ autoMixSkipIntro: e.target.checked })}
                    className="w-4 h-4 accent-[#FA233B]"
                  />
                </label>
              </div>
            )}
          </section>

          {/* Crossfade */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Waves className="w-4 h-4 text-[var(--am-accent)]" />
                <h3 className="text-[15px] font-semibold">Fondu enchaîné (Crossfade)</h3>
              </div>
              <span className="text-[13px] font-bold tabular-nums text-[var(--am-accent)]">
                {audioSettings.crossfadeSeconds === 0
                  ? 'Désactivé'
                  : `${audioSettings.crossfadeSeconds} s`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={1}
              value={audioSettings.crossfadeSeconds}
              onChange={(e) =>
                updateAudioSettings({ crossfadeSeconds: parseInt(e.target.value, 10) })
              }
              className="am-slider w-full"
              style={{
                background: `linear-gradient(to right, var(--am-accent) ${
                  (audioSettings.crossfadeSeconds / 10) * 100
                }%, var(--am-border-strong) ${(audioSettings.crossfadeSeconds / 10) * 100}%)`,
                height: '5px',
                borderRadius: '999px',
              }}
            />
            <p className="text-[12px] text-[var(--am-text-tertiary)]">
              Enchaîne en douceur la fin d’un morceau avec le suivant, sans silence brutal.
            </p>
          </section>

          {/* 5-Band Equalizer */}
          <section className="space-y-3 pt-2 border-t border-[var(--am-border)]">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold">Égaliseur</h3>
              <span className="text-[12px] text-[var(--am-text-secondary)]">
                {EQ_PRESETS[audioSettings.eqPreset]?.label || 'Personnalisé'}
              </span>
            </div>

            {/* Preset Chips */}
            <div className="flex flex-wrap gap-1.5">
              {presetKeys.map((key) => {
                const active = audioSettings.eqPreset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectPreset(key)}
                    className={`px-3 py-1.5 rounded-full text-[12px] font-semibold transition-all cursor-pointer active:scale-95 ${
                      active
                        ? 'bg-[var(--am-accent)] text-white shadow-xs'
                        : 'bg-[var(--am-bg-subtle)] text-[var(--am-text-secondary)] hover:text-[var(--am-text)]'
                    }`}
                  >
                    {EQ_PRESETS[key].label}
                  </button>
                );
              })}
            </div>

            {/* 5 Frequency Sliders */}
            <div className="rounded-2xl bg-[var(--am-bg-subtle)] border border-[var(--am-border)] p-4 space-y-3">
              {EQ_LABELS.map((label, idx) => {
                const val = audioSettings.eqBands[idx] || 0;
                const pct = ((val + 12) / 24) * 100;
                return (
                  <div key={label} className="flex items-center gap-3">
                    <span className="w-14 text-[12px] font-medium tabular-nums text-[var(--am-text-secondary)]">
                      {label}
                    </span>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={1}
                      value={val}
                      onChange={(e) => handleBandChange(idx, parseInt(e.target.value, 10))}
                      className="am-slider flex-1 min-w-0"
                      style={{
                        background: `linear-gradient(to right, var(--am-accent) ${pct}%, var(--am-border-strong) ${pct}%)`,
                        height: '4px',
                        borderRadius: '999px',
                      }}
                    />
                    <span className="w-12 text-right text-[12px] font-semibold tabular-nums text-[var(--am-text)]">
                      {val > 0 ? `+${val}` : val} dB
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Sleep Timer Shortcut */}
          <section className="pt-2 border-t border-[var(--am-border)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center shrink-0">
                <Moon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold">Minuteur de mise en veille</p>
                <p className="text-[12px] text-[var(--am-text-secondary)]">
                  {sleepTimerEndsAt || sleepTimerEndOfTrack
                    ? 'Minuteur actif'
                    : 'Arrêt automatique avec fondu doux'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setAudioSettingsOpen(false);
                setSleepTimerOpen(true);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[var(--am-bg-subtle)] border border-[var(--am-border-strong)] hover:bg-[var(--am-bg-hover)] text-[12.5px] font-semibold cursor-pointer shrink-0"
            >
              Régler
            </button>
          </section>

          {/* Offline Cache Management */}
          <section className="pt-2 border-t border-[var(--am-border)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                <HardDriveDownload className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold">Stockage hors-ligne</p>
                <p className="text-[12px] text-[var(--am-text-secondary)]">
                  {offlineIds.size} morceau{offlineIds.size > 1 ? 'x' : ''} en cache local
                </p>
              </div>
            </div>

            {offlineIds.size > 0 && (
              <button
                type="button"
                onClick={clearOfflineCache}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-semibold text-red-500 hover:bg-red-500/10 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Vider
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
