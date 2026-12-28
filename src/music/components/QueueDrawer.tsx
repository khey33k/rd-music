import { useState } from 'react';
import { GripVertical, Trash2, X } from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { EqualizerBars } from './EqualizerBars';
import { formatTime } from '../utils/format';

export function QueueDrawer() {
  const {
    queueOpen,
    setQueueOpen,
    queue,
    queueIndex,
    history,
    currentTrack,
    isPlaying,
    playQueue,
    playTrack,
    removeFromQueue,
    reorderQueue,
    clearUpcomingQueue,
  } = useMusic();

  const [tab, setTab] = useState<'upnext' | 'history'>('upnext');
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);

  const upcoming = queueIndex >= 0 ? queue.slice(queueIndex + 1) : [];

  return (
    <aside
      aria-hidden={!queueOpen}
      className={`am-glass-sidebar h-full border-l border-[var(--am-border)] flex flex-col shrink-0 z-20 overflow-hidden am-ios-spring transition-[width,opacity] duration-300 ${
        queueOpen
          ? 'w-[310px] sm:w-[330px] opacity-100'
          : 'w-0 opacity-0 border-l-0 pointer-events-none'
      }`}
    >
      <div className="w-[310px] sm:w-[330px] h-full flex flex-col">
      {/* Header with Apple Segmented Control */}
      <div className="p-3.5 border-b border-[var(--am-border)] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-bold">File d’attente</h2>
          <button
            type="button"
            onClick={() => setQueueOpen(false)}
            className="p-1 rounded-lg hover:bg-[var(--am-bg-hover)] text-[var(--am-text-secondary)] cursor-pointer"
            aria-label="Fermer la file d'attente"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 p-0.5 rounded-[8px] bg-[var(--am-lcd-bg)] border border-[var(--am-lcd-border)] text-[12.5px] font-semibold">
          <button
            type="button"
            onClick={() => setTab('upnext')}
            className={`py-1 rounded-[6px] transition-all cursor-pointer ${
              tab === 'upnext'
                ? 'bg-[var(--am-bg-elevated)] text-[var(--am-text)] shadow-xs'
                : 'text-[var(--am-text-secondary)]'
            }`}
          >
            À suivre
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`py-1 rounded-[6px] transition-all cursor-pointer ${
              tab === 'history'
                ? 'bg-[var(--am-bg-elevated)] text-[var(--am-text)] shadow-xs'
                : 'text-[var(--am-text-secondary)]'
            }`}
          >
            Historique
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto am-scroll p-3 space-y-4">
        {tab === 'upnext' ? (
          <>
            {currentTrack && (
              <div>
                <p className="px-2 mb-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--am-text-tertiary)]">
                  En cours
                </p>
                <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[var(--am-accent-soft)]">
                  <div className="relative w-10 h-10 rounded-[6px] overflow-hidden shrink-0">
                    <img
                      src={currentTrack.artworkUrl}
                      alt={currentTrack.title}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute inset-0 bg-black/40 flex items-center justify-center">
                      <EqualizerBars playing={isPlaying} color="#ffffff" size="sm" />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-[var(--am-accent)] truncate">
                      {currentTrack.title}
                    </p>
                    <p className="text-[12px] text-[var(--am-text-secondary)] truncate">
                      {currentTrack.artist}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div>
              <div className="px-2 mb-1.5 flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--am-text-tertiary)]">
                  À suivre ({upcoming.length})
                </p>
                {upcoming.length > 0 && (
                  <button
                    type="button"
                    onClick={clearUpcomingQueue}
                    className="text-[12px] font-medium text-[var(--am-accent)] hover:underline cursor-pointer"
                  >
                    Effacer
                  </button>
                )}
              </div>

              {upcoming.length === 0 ? (
                <p className="px-2 py-6 text-center text-[13px] text-[var(--am-text-tertiary)]">
                  Aucun morceau en attente.
                </p>
              ) : (
                <div className="space-y-0.5">
                  {upcoming.map((track, idx) => {
                    const actualIdx = queueIndex + 1 + idx;
                    return (
                      <div
                        key={`${track.id}-${actualIdx}`}
                        draggable
                        onDragStart={() => setDragFromIdx(actualIdx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragFromIdx !== null && dragFromIdx !== actualIdx) {
                            reorderQueue(dragFromIdx, actualIdx);
                          }
                          setDragFromIdx(null);
                        }}
                        onDragEnd={() => setDragFromIdx(null)}
                        onClick={() => playQueue(queue, actualIdx)}
                        className={`group flex items-center gap-2 p-2 rounded-lg hover:bg-[var(--am-bg-hover)] cursor-pointer transition-colors ${
                          dragFromIdx === actualIdx ? 'opacity-45' : ''
                        }`}
                      >
                        <GripVertical className="w-3.5 h-3.5 text-[var(--am-text-tertiary)] opacity-45 group-hover:opacity-100 shrink-0 cursor-grab" />
                        <img
                          src={track.artworkUrl}
                          alt={track.title}
                          className="w-9 h-9 rounded-[5px] object-cover shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium truncate">{track.title}</p>
                          <p className="text-[11.5px] text-[var(--am-text-secondary)] truncate">
                            {track.artist}
                          </p>
                        </div>
                        <span className="text-[11.5px] tabular-nums text-[var(--am-text-tertiary)] group-hover:hidden">
                          {track.duration > 0 ? formatTime(track.duration) : ''}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFromQueue(actualIdx);
                          }}
                          className="hidden group-hover:flex p-1 rounded hover:bg-red-500/15 text-[var(--am-text-tertiary)] hover:text-red-500"
                          title="Retirer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : (
          <div>
            {history.length === 0 ? (
              <p className="py-10 text-center text-[13px] text-[var(--am-text-tertiary)]">
                Votre historique d’écoute apparaîtra ici.
              </p>
            ) : (
              <div className="space-y-0.5">
                {history.map((track, i) => (
                  <div
                    key={`${track.id}-hist-${i}`}
                    onClick={() => playTrack(track, history)}
                    className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-[var(--am-bg-hover)] cursor-pointer"
                  >
                    <img
                      src={track.artworkUrl}
                      alt={track.title}
                      className="w-9 h-9 rounded-[5px] object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium truncate">{track.title}</p>
                      <p className="text-[11.5px] text-[var(--am-text-secondary)] truncate">
                        {track.artist}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      </div>
    </aside>
  );
}
