import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
const MusicApp = lazy(() => import("../music/MusicApp"));
export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Musique — Votre bibliothèque" },
    { name: "description", content: "Votre bibliothèque musicale, vos playlists et votre lecteur personnel." },
    { property: "og:title", content: "Musique — Votre bibliothèque" },
    { property: "og:description", content: "Votre bibliothèque musicale et votre lecteur personnel." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Index,
});
function Index() {
  return (
    <ClientOnly
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-black text-white/70 text-sm">
          Chargement de Musique…
        </div>
      }
    >
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-black text-white/70 text-sm">
            Chargement de Musique…
          </div>
        }
      >
        <MusicApp />
      </Suspense>
    </ClientOnly>
  );
}
