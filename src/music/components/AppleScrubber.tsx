import { useRef, useState } from 'react';

interface AppleScrubberProps {
  value: number;
  max: number;
  onChange: (nextVal: number) => void;
  onCommit?: ((finalVal: number) => void) | undefined;
  ariaLabel: string;
  trackBg?: (string) | undefined;
  fillBg?: (string) | undefined;
  /** Render custom footer (e.g. timestamps) that subtly reacts while scrubbing */
  renderFooter?: ((info: { scrubbing: boolean; displayValue: number }) => React.ReactNode) | undefined;
  /** Compact height variant (e.g. for Volume bar) */
  compact?: (boolean) | undefined;
}

/**
 * Authentic iOS Apple Music interactive touch/pointer scrubber:
 * - Generous 36px invisible touch target (works reliably on iPhone Safari where 0px range thumbs fail!)
 * - Smoothly thickens on press/drag (6px -> 13px) with crisp glow & zero conflict with sheet swipe-down
 */
export function AppleScrubber({
  value,
  max,
  onChange,
  onCommit,
  ariaLabel,
  trackBg = 'rgba(255, 255, 255, 0.22)',
  fillBg = 'rgba(255, 255, 255, 0.88)',
  renderFooter,
  compact = false,
}: AppleScrubberProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const [localVal, setLocalVal] = useState<number | null>(null);
  const safeMax = max > 0 ? max : 1;

  const displayValue = scrubbing && localVal !== null ? localVal : Math.max(0, Math.min(value, safeMax));
  const pct = Math.max(0, Math.min(100, (displayValue / safeMax) * 100));

  const valueFromClientX = (clientX: number): number => {
    const el = barRef.current;
    if (!el) return displayValue;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return ratio * safeMax;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const next = valueFromClientX(e.clientX);
    setScrubbing(true);
    setLocalVal(next);
    onChange(next);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbing) return;
    e.stopPropagation();
    const next = valueFromClientX(e.clientX);
    setLocalVal(next);
    onChange(next);
  };

  const finishScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbing) return;
    e.stopPropagation();
    const finalVal = valueFromClientX(e.clientX);
    setScrubbing(false);
    setLocalVal(null);
    if (onCommit) onCommit(finalVal);
    else onChange(finalVal);
  };

  return (
    <div className="w-full select-none">
      <div
        ref={barRef}
        role="slider"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={Math.round(safeMax)}
        aria-valuenow={Math.round(displayValue)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishScrub}
        onPointerCancel={finishScrub}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          const step = safeMax * 0.05;
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            onChange(Math.min(safeMax, displayValue + step));
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onChange(Math.max(0, displayValue - step));
          }
        }}
        className="relative w-full py-3.5 -my-3.5 cursor-pointer touch-none flex items-center group"
      >
        <div
          className={`w-full rounded-full overflow-hidden am-ios-spring transition-[height,transform] duration-200 ${
            scrubbing
              ? compact
                ? 'h-[11px] scale-x-[1.01]'
                : 'h-[13px] scale-x-[1.015]'
              : compact
              ? 'h-[6px] group-hover:h-[8px]'
              : 'h-[7px] group-hover:h-[9px]'
          }`}
          style={{
            backgroundColor: trackBg,
            boxShadow: scrubbing ? '0 0 14px rgba(255,255,255,0.22)' : 'none',
          }}
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${pct}%`,
              backgroundColor: scrubbing ? '#ffffff' : fillBg,
              transition: scrubbing ? 'none' : 'width 120ms linear, background-color 180ms ease',
            }}
          />
        </div>
      </div>

      {renderFooter && (
        <div
          className={`mt-1.5 am-ios-spring transition-transform duration-200 ${
            scrubbing ? 'translate-y-0.5' : 'translate-y-0'
          }`}
        >
          {renderFooter({ scrubbing, displayValue })}
        </div>
      )}
    </div>
  );
}
