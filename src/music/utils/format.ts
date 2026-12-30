export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatRemaining(currentTime: number, duration: number): string {
  if (!Number.isFinite(duration) || duration <= 0) return '-0:00';
  const remaining = Math.max(0, duration - currentTime);
  return `-${formatTime(remaining)}`;
}

export function formatTotalDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '0 min';
  const totalMins = Math.round(seconds / 60);
  if (totalMins < 60) return `${totalMins} min`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs} h ${mins} min` : `${hrs} h`;
}

export const PLAYLIST_GRADIENTS = [
  'linear-gradient(135deg, #FA233B 0%, #FB5C74 52%, #FF9A76 100%)',
  'linear-gradient(135deg, #5E5CE6 0%, #BF5AF2 55%, #FF375F 100%)',
  'linear-gradient(135deg, #0A84FF 0%, #30D158 100%)',
  'linear-gradient(135deg, #FF9F0A 0%, #FF375F 100%)',
  'linear-gradient(135deg, #32ADE6 0%, #5E5CE6 100%)',
  'linear-gradient(135deg, #30B0C7 0%, #007AFF 100%)',
  'linear-gradient(135deg, #FF2D55 0%, #AF52DE 100%)',
];

export function generateFallbackArtwork(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  const palettes: [string, string][] = [
    ['#FA233B', '#FB5C74'],
    ['#5E5CE6', '#BF5AF2'],
    ['#0A84FF', '#64D2FF'],
    ['#FF9F0A', '#FF375F'],
    ['#30D158', '#00C7BE'],
    ['#AF52DE', '#FF2D55'],
    ['#2C2C2E', '#48484A'],
  ];
  const [c1, c2] = palettes[Math.abs(hash) % palettes.length] ?? ['#FA233B', '#FB5C74'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/><path fill="rgba(255,255,255,0.88)" d="M196 76v104.5c0 16.2-11.2 27.6-27.8 29.4-15.2 1.7-28.4-6.6-30-19.5-1.6-13.2 9.1-24.4 24.4-26.2 6.8-.8 12.8.5 17.6 3.1v-54.6l-68 15.2v74.8c0 16.2-11.2 27.6-27.8 29.4-15.2 1.7-28.4-6.6-30-19.5-1.6-13.2 9.1-24.4 24.4-26.2 6.8-.8 12.8.5 17.6 3.1V101.6c0-7 4.7-13 11.7-14.6l73.5-17.2c8.1-1.9 14.4 2.5 14.4 6.2z"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Sanitizes user-supplied image/audio URLs to block javascript:, vbscript:, and HTML data URLs */
export function sanitizeMediaUrl(raw: string | undefined, fallback = ''): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/')) return trimmed;
  if (/^blob:/i.test(trimmed)) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);/i.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    // invalid URL
  }
  return fallback;
}
