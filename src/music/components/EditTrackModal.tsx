import { useEffect, useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { lookupBestMetadata } from '../services/metadataEnricher';
import { sanitizeMediaUrl } from '../utils/format';

export function EditTrackModal() {
  const { editingTrack, setEditingTrack, updateTrackMetadata, showToast } = useMusic();

  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [releaseYear, setReleaseYear] = useState('');
  const [artworkUrl, setArtworkUrl] = useState('');
  const [autoSearching, setAutoSearching] = useState(false);

  useEffect(() => {
    if (editingTrack) {
      setTitle(editingTrack.title);
      setArtist(editingTrack.artist);
      setAlbum(editingTrack.album);
      setReleaseYear(editingTrack.releaseYear || '');
      setArtworkUrl(editingTrack.artworkUrl);
    }
  }, [editingTrack]);

  if (!editingTrack) return null;

  const handleAutoLookup = async () => {
    setAutoSearching(true);
    try {
      const meta = await lookupBestMetadata(title, artist, editingTrack.duration);
      if (meta) {
        setTitle(meta.title);
        setArtist(meta.artist);
        setAlbum(meta.album);
        if (meta.releaseYear) setReleaseYear(meta.releaseYear);
        if (meta.artworkUrl) setArtworkUrl(meta.artworkUrl);
        showToast('Infos officielles trouvées !');
      } else {
        showToast('Aucune correspondance trouvée — modifiez le titre/artiste puis réessayez.');
      }
    } finally {
      setAutoSearching(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeArtwork = sanitizeMediaUrl(artworkUrl, editingTrack.artworkUrl);
    await updateTrackMetadata(editingTrack.id, {
      title: title.trim() || editingTrack.title,
      artist: artist.trim() || editingTrack.artist,
      album: album.trim() || editingTrack.album,
      releaseYear: releaseYear.trim() || undefined,
      artworkUrl: safeArtwork || editingTrack.artworkUrl,
    });
    setEditingTrack(null);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55 backdrop-blur-md"
      onClick={() => setEditingTrack(null)}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="am-fade-scale w-full max-w-md rounded-2xl bg-[var(--am-bg-elevated)] border border-[var(--am-border-strong)] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--am-border)] flex items-center justify-between">
          <h2 className="text-[16px] font-bold">Modifier les infos</h2>
          <button
            type="button"
            onClick={() => setEditingTrack(null)}
            className="p-1.5 rounded-full hover:bg-[var(--am-bg-hover)] text-[var(--am-text-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Preview + Auto-fill */}
          <div className="flex items-center gap-4">
            <img
              src={sanitizeMediaUrl(artworkUrl, editingTrack.artworkUrl)}
              alt={title}
              className="w-20 h-20 rounded-xl object-cover shadow-md bg-[var(--am-bg-subtle)] shrink-0"
            />
            <div className="flex-1 min-w-0 space-y-2">
              <p className="text-[13px] font-semibold truncate">{title || 'Sans titre'}</p>
              <button
                type="button"
                onClick={handleAutoLookup}
                disabled={autoSearching}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--am-accent-soft)] text-[var(--am-accent)] text-[12.5px] font-semibold cursor-pointer active:scale-95 transition-transform"
              >
                {autoSearching ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                Auto-remplir (Deezer)
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[12px] font-semibold text-[var(--am-text-secondary)] mb-1">
                Titre
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--am-bg-subtle)] border border-[var(--am-border-strong)] text-[14px] focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-semibold text-[var(--am-text-secondary)] mb-1">
                  Artiste
                </label>
                <input
                  type="text"
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--am-bg-subtle)] border border-[var(--am-border-strong)] text-[14px] focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[var(--am-text-secondary)] mb-1">
                  Année
                </label>
                <input
                  type="text"
                  value={releaseYear}
                  onChange={(e) => setReleaseYear(e.target.value)}
                  placeholder="2024"
                  className="w-full px-3 py-2 rounded-xl bg-[var(--am-bg-subtle)] border border-[var(--am-border-strong)] text-[14px] focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40"
                />
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[var(--am-text-secondary)] mb-1">
                Album
              </label>
              <input
                type="text"
                value={album}
                onChange={(e) => setAlbum(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--am-bg-subtle)] border border-[var(--am-border-strong)] text-[14px] focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-[var(--am-text-secondary)] mb-1">
                URL de la pochette
              </label>
              <input
                type="text"
                value={artworkUrl}
                onChange={(e) => setArtworkUrl(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--am-bg-subtle)] border border-[var(--am-border-strong)] text-[12.5px] font-mono focus:outline-none focus:ring-2 focus:ring-[var(--am-accent)]/40"
              />
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--am-border)] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setEditingTrack(null)}
            className="px-4 py-2 rounded-lg text-[13.5px] font-medium text-[var(--am-text-secondary)] hover:bg-[var(--am-bg-hover)] cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-[var(--am-accent)] hover:bg-[var(--am-accent-hover)] text-white text-[13.5px] font-semibold cursor-pointer"
          >
            Enregistrer
          </button>
        </div>
      </form>
    </div>
  );
}
