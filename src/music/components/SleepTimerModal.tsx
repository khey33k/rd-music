import { Check, Moon, Music2, X } from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { formatTime } from '../utils/format';

const PRESETS = [
  { label: '10 minutes', minutes: 10 },
  { label: '15 minutes', minutes: 15 },
  { label: '30 minutes', minutes: 30 },
  { label: '45 minutes', minutes: 45 },
  { label: '1 heure', minutes: 60 },
];

export function SleepTimerModal() {
  const {
    sleepTimerOpen,
    setSleepTimerOpen,
    sleepTimerEndsAt,
    sleepTimerEndOfTrack,
    sleepTimerRemainingSec,
    setSleepTimerMinutes,
    setSleepTimerAtEndOfTrack,
  } = useMusic();

  if (!sleepTimerOpen) return null;

  const isActive = Boolean(sleepTimerEndsAt) || sleepTimerEndOfTrack;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center sm:p-4 bg-black/55 backdrop-blur-md"
      onClick={() => setSleepTimerOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="am-fade-scale w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[var(--am-bg-elevated)] border border-[var(--am-border-strong)] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--am-border)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Moon className="w-4 h-4 text-indigo-400" />
            <h2 className="text-[17px] font-bold">Minuteur de mise en veille</h2>
          </div>
          <button
            type="button"
            onClick={() => setSleepTimerOpen(false)}
            className="p-1.5 rounded-full hover:bg-[var(--am-bg-hover)] text-[var(--am-text-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2">
          {isActive && (
            <div className="mb-3 px-4 py-3 rounded-2xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-between">
              <div className="flex items-center gap-2 text-indigo-400 text-[13.5px] font-semibold">
                <Moon className="w-4 h-4 fill-current" />
                <span>
                  {sleepTimerEndOfTrack
                    ? 'Arrêt à la fin du morceau'
                    : `Arrêt dans ${formatTime(sleepTimerRemainingSec || 0)}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSleepTimerMinutes(null);
                  setSleepTimerOpen(false);
                }}
                className="text-[12.5px] font-bold text-red-500 hover:underline cursor-pointer"
              >
                Arrêter
              </button>
            </div>
          )}

          <div className="divide-y divide-[var(--am-border)] rounded-2xl bg-[var(--am-bg-subtle)] border border-[var(--am-border)] overflow-hidden">
            {PRESETS.map((p) => (
              <button
                key={p.minutes}
                type="button"
                onClick={() => {
                  setSleepTimerMinutes(p.minutes);
                  setSleepTimerOpen(false);
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between text-[15px] font-medium text-[var(--am-text)] hover:bg-[var(--am-bg-hover)] active:bg-[var(--am-bg-active)] transition-colors cursor-pointer"
              >
                <span>{p.label}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                setSleepTimerAtEndOfTrack();
                setSleepTimerOpen(false);
              }}
              className="w-full px-4 py-3.5 flex items-center justify-between text-[15px] font-medium text-[var(--am-text)] hover:bg-[var(--am-bg-hover)] active:bg-[var(--am-bg-active)] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Music2 className="w-4 h-4 text-[var(--am-accent)]" />
                Fin du morceau en cours
              </span>
              {sleepTimerEndOfTrack && <Check className="w-4 h-4 text-indigo-400" />}
            </button>
          </div>

          <p className="pt-2 px-1 text-[12px] text-[var(--am-text-tertiary)] text-center">
            Le volume baisse doucement sur les 10 dernières secondes avant la mise en pause.
          </p>
        </div>
      </div>
    </div>
  );
}
