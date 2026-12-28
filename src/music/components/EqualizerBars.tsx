export function EqualizerBars({
  playing = true,
  color = '#ffffff',
  size = 'sm',
}: {
  playing?: (boolean) | undefined;
  color?: (string) | undefined;
  size?: ('sm' | 'md') | undefined;
}) {
  const h = size === 'sm' ? 'h-3.5' : 'h-4';
  const w = size === 'sm' ? 'w-[2.5px]' : 'w-[3px]';

  return (
    <div className={`inline-flex items-end gap-[2px] ${h}`} aria-hidden="true">
      <span
        className={`${w} rounded-full ${playing ? 'am-eq-bar-1' : 'h-[35%]'}`}
        style={{ backgroundColor: color }}
      />
      <span
        className={`${w} rounded-full ${playing ? 'am-eq-bar-2' : 'h-[60%]'}`}
        style={{ backgroundColor: color }}
      />
      <span
        className={`${w} rounded-full ${playing ? 'am-eq-bar-3' : 'h-[45%]'}`}
        style={{ backgroundColor: color }}
      />
      <span
        className={`${w} rounded-full ${playing ? 'am-eq-bar-4' : 'h-[28%]'}`}
        style={{ backgroundColor: color }}
      />
    </div>
  );
}
