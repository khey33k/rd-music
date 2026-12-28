import { ListMusic } from 'lucide-react';
import type { Track } from '../types/music';

interface PlaylistArtworkProps {
  tracks: Track[];
  gradient: string;
  coverUrl?: (string) | undefined;
  size?: ('xs' | 'lg') | undefined;
}

export function PlaylistArtwork({
  tracks,
  gradient,
  coverUrl,
  size = 'lg',
}: PlaylistArtworkProps) {
  const uniqueCovers: string[] = [];
  const seen = new Set<string>();
  for (const t of tracks) {
    if (t.artworkUrl && !seen.has(t.artworkUrl)) {
      seen.add(t.artworkUrl);
      uniqueCovers.push(t.artworkUrl);
      if (uniqueCovers.length === 4) break;
    }
  }

  if (uniqueCovers.length >= 4) {
    return (
      <div className="w-full h-full grid grid-cols-2 grid-rows-2 overflow-hidden">
        {uniqueCovers.map((src, i) => (
          <img key={i} src={src} alt="" className="w-full h-full object-cover" loading="lazy" />
        ))}
      </div>
    );
  }

  const singleArt = uniqueCovers[0] || coverUrl;
  if (singleArt) {
    return <img src={singleArt} alt="" className="w-full h-full object-cover" loading="lazy" />;
  }

  return (
    <div
      className="w-full h-full flex items-center justify-center"
      style={{ background: gradient }}
    >
      <ListMusic className={size === 'xs' ? 'w-3 h-3 text-white' : 'w-20 h-20 text-white/85'} />
    </div>
  );
}
