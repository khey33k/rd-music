import { useState } from 'react';
import { Download, Loader2, Music2, Share2, X } from 'lucide-react';
import type { Track } from '../types/music';
import { useMusic } from '../context/MusicContext';
import { upgradeArtwork } from '../services/itunesApi';

type CardTheme = 'ambient' | 'dark' | 'red' | 'light';
type CardFormat = 'story' | 'square';

interface LyricShareModalProps {
  track: Track;
  lines: string[];
  onClose: () => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      out.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) out.push(current);
  return out;
}

async function loadImageCorsSafe(url: string): Promise<HTMLImageElement | null> {
  const tryLoad = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Image load error'));
      img.src = src;
    });

  try {
    return await tryLoad(url);
  } catch {
    // Fallback via proxy if host lacks CORS headers for canvas export
    try {
      if (url.startsWith('http')) {
        return await tryLoad(`/api/media-server/proxy?target=${encodeURIComponent(url)}`);
      }
    } catch {
      // ignore
    }
    return null;
  }
}

async function renderLyricCardBlob(
  track: Track,
  lines: string[],
  theme: CardTheme,
  format: CardFormat
): Promise<Blob> {
  const W = 1080;
  const H = format === 'story' ? 1920 : 1080;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponible');

  const artUrl = upgradeArtwork(track.artworkUrl, 600);
  const artImg = await loadImageCorsSafe(artUrl);

  const isLight = theme === 'light';

  // 1. Background
  if (theme === 'ambient' && artImg) {
    ctx.save();
    ctx.filter = 'blur(70px) saturate(170%) brightness(0.55)';
    const scale = Math.max(W / artImg.width, H / artImg.height) * 1.2;
    const dw = artImg.width * scale;
    const dh = artImg.height * scale;
    ctx.drawImage(artImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.restore();
    const overlay = ctx.createLinearGradient(0, 0, 0, H);
    overlay.addColorStop(0, 'rgba(15,15,18,0.28)');
    overlay.addColorStop(1, 'rgba(10,10,14,0.68)');
    ctx.fillStyle = overlay;
    ctx.fillRect(0, 0, W, H);
  } else if (theme === 'red') {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#FA233B');
    g.addColorStop(0.55, '#B91C4A');
    g.addColorStop(1, '#3B1D6E');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else if (theme === 'light') {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#FAFAFC');
    g.addColorStop(1, '#ECEEF2');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#1C1C1E');
    g.addColorStop(1, '#08080A');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Centered Apple Music Glass Lyric Card container
  const cardW = 920;
  const cardX = (W - cardW) / 2;
  const pad = 68;
  const maxTextW = cardW - pad * 2;

  const fontSize = lines.length <= 2 ? 60 : lines.length <= 3 ? 54 : 46;
  const lineHeight = Math.round(fontSize * 1.32);
  ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", sans-serif`;

  const wrappedBlocks: string[][] = lines.map((l) => wrapText(ctx, l, maxTextW));
  const totalWrappedLines = wrappedBlocks.reduce((sum, b) => sum + b.length, 0);
  const blockGaps = Math.max(0, wrappedBlocks.length - 1) * 26;
  const lyricsBlockH = totalWrappedLines * lineHeight + blockGaps;

  const headerH = 128;
  const footerH = 74;
  const cardH = Math.min(H - 160, pad * 2 + headerH + 44 + lyricsBlockH + 44 + footerH);
  const cardY = (H - cardH) / 2;

  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 48);
  ctx.fillStyle = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.12)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.18)';
  ctx.stroke();
  ctx.restore();

  // 3. Header: Artwork + Title + Artist
  const artSize = 112;
  const artX = cardX + pad;
  const artY = cardY + pad;
  if (artImg) {
    ctx.save();
    drawRoundedRect(ctx, artX, artY, artSize, artSize, 20);
    ctx.clip();
    ctx.drawImage(artImg, artX, artY, artSize, artSize);
    ctx.restore();
  }

  const textX = artX + artSize + 28;
  const textMaxW = cardW - pad * 2 - artSize - 28;
  ctx.fillStyle = isLight ? '#1D1D1F' : '#FFFFFF';
  ctx.font = '700 36px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
  let titleText = track.title;
  while (titleText.length > 3 && ctx.measureText(titleText).width > textMaxW) {
    titleText = titleText.slice(0, -2) + '…';
  }
  ctx.fillText(titleText, textX, artY + 46);

  ctx.fillStyle = isLight ? '#6E6E73' : 'rgba(255,255,255,0.72)';
  ctx.font = '500 30px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  let artistText = track.artist;
  while (artistText.length > 3 && ctx.measureText(artistText).width > textMaxW) {
    artistText = artistText.slice(0, -2) + '…';
  }
  ctx.fillText(artistText, textX, artY + 92);

  // 4. Selected Bold Lyrics
  ctx.fillStyle = isLight ? '#111113' : '#FFFFFF';
  ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", sans-serif`;
  let cursorY = artY + headerH + 46 + fontSize * 0.85;
  const maxCursorY = cardY + cardH - pad - footerH;

  for (const block of wrappedBlocks) {
    for (const line of block) {
      if (cursorY > maxCursorY) break;
      ctx.fillText(line, cardX + pad, cursorY);
      cursorY += lineHeight;
    }
    cursorY += 26;
  }

  // 5. Subtle Apple Music Watermark Footer
  const footY = cardY + cardH - pad;
  ctx.fillStyle = isLight ? '#FA233B' : 'rgba(255,255,255,0.75)';
  ctx.font = '700 28px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
  ctx.fillText('♪ Musique', cardX + pad, footY);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Impossible de générer l’image PNG'));
    }, 'image/png');
  });
}

export function LyricShareModal({ track, lines, onClose }: LyricShareModalProps) {
  const { showToast } = useMusic();
  const [theme, setTheme] = useState<CardTheme>('ambient');
  const [format, setFormat] = useState<CardFormat>('story');
  const [exporting, setExporting] = useState(false);

  const hdArt = upgradeArtwork(track.artworkUrl, 600);
  const isLight = theme === 'light';

  const handleShareOrDownload = async (preferNativeShare: boolean) => {
    setExporting(true);
    try {
      const blob = await renderLyricCardBlob(track, lines, theme, format);
      const safeName = `${track.artist}-${track.title}`.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 48);
      const file = new File([blob], `${safeName}-paroles.png`, { type: 'image/png' });

      if (
        preferNativeShare &&
        typeof navigator !== 'undefined' &&
        navigator.share &&
        navigator.canShare?.({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `${track.title} — ${track.artist}`,
          text: lines.join('\n'),
        });
        showToast('Carte de paroles partagée !');
        return;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Carte PNG téléchargée !');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        showToast('Impossible de partager la carte');
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4 bg-black/70 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="am-fade-scale w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[var(--am-bg-elevated)] border border-[var(--am-border-strong)] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--am-border)] flex items-center justify-between shrink-0">
          <h2 className="text-[16px] font-bold text-[var(--am-text)]">Partager les paroles</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[var(--am-bg-hover)] text-[var(--am-text-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto am-scroll">
          {/* Live Lyric Card Preview */}
          <div
            className={`relative rounded-2xl overflow-hidden p-5 mx-auto transition-all duration-300 shadow-xl ${
              format === 'story' ? 'aspect-[4/5] max-w-[300px]' : 'aspect-square max-w-[320px]'
            } flex flex-col justify-center`}
            style={{
              background:
                theme === 'red'
                  ? 'linear-gradient(135deg, #FA233B 0%, #B91C4A 55%, #3B1D6E 100%)'
                  : theme === 'light'
                  ? 'linear-gradient(180deg, #FAFAFC 0%, #E8EBF0 100%)'
                  : theme === 'dark'
                  ? 'linear-gradient(135deg, #1C1C1E 0%, #08080A 100%)'
                  : '#141418',
            }}
          >
            {theme === 'ambient' && (
              <>
                <img
                  src={hdArt}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover blur-2xl saturate-150 brightness-55 scale-125"
                />
                <div className="absolute inset-0 bg-black/25" />
              </>
            )}

            <div
              className={`relative z-10 rounded-2xl p-4 space-y-3 border ${
                isLight
                  ? 'bg-white/90 border-black/8 text-[#1D1D1F]'
                  : 'bg-white/14 backdrop-blur-xl border-white/18 text-white'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <img
                  src={hdArt}
                  alt={track.title}
                  className="w-10 h-10 rounded-lg object-cover shrink-0 shadow-sm"
                />
                <div className="min-w-0">
                  <p className="text-[13px] font-bold truncate leading-tight">{track.title}</p>
                  <p
                    className={`text-[11.5px] truncate leading-tight ${
                      isLight ? 'text-[#6E6E73]' : 'text-white/75'
                    }`}
                  >
                    {track.artist}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 py-1">
                {lines.map((line, i) => (
                  <p
                    key={i}
                    className="text-[15px] font-bold tracking-[-0.02em] leading-snug"
                  >
                    {line}
                  </p>
                ))}
              </div>

              <div
                className={`flex items-center gap-1 text-[11px] font-bold pt-1 ${
                  isLight ? 'text-[#FA233B]' : 'text-white/75'
                }`}
              >
                <Music2 className="w-3 h-3" />
                <span>Musique</span>
              </div>
            </div>
          </div>

          {/* Theme & Format Controls */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'ambient', label: 'Ambiance' },
                  { id: 'dark', label: 'Noir' },
                  { id: 'red', label: 'Rouge' },
                  { id: 'light', label: 'Clair' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  className={`px-3 py-1 rounded-full text-[12px] font-semibold cursor-pointer transition-all ${
                    theme === t.id
                      ? 'bg-[var(--am-accent)] text-white'
                      : 'bg-[var(--am-bg-subtle)] text-[var(--am-text-secondary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-full bg-[var(--am-bg-subtle)] p-0.5 text-[11.5px] font-semibold">
              <button
                type="button"
                onClick={() => setFormat('story')}
                className={`px-2.5 py-1 rounded-full cursor-pointer ${
                  format === 'story' ? 'bg-[var(--am-bg-elevated)] text-[var(--am-text)] shadow-xs' : 'text-[var(--am-text-secondary)]'
                }`}
              >
                9:16
              </button>
              <button
                type="button"
                onClick={() => setFormat('square')}
                className={`px-2.5 py-1 rounded-full cursor-pointer ${
                  format === 'square' ? 'bg-[var(--am-bg-elevated)] text-[var(--am-text)] shadow-xs' : 'text-[var(--am-text-secondary)]'
                }`}
              >
                1:1
              </button>
            </div>
          </div>

          {/* Share & Download Buttons */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={exporting}
              onClick={() => handleShareOrDownload(true)}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] text-white text-[13.5px] font-semibold cursor-pointer active:scale-95 transition-transform"
            >
              {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
              Partager
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => handleShareOrDownload(false)}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[var(--am-bg-subtle)] border border-[var(--am-border-strong)] hover:bg-[var(--am-bg-hover)] text-[var(--am-text)] text-[13.5px] font-semibold cursor-pointer active:scale-95 transition-transform"
            >
              <Download className="w-4 h-4 text-[var(--am-accent)]" />
              Enregistrer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
