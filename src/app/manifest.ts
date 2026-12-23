import type { MetadataRoute } from "next";

// Rend le site installable sur l'écran d'accueil (Android, iPhone, ordinateur).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Appli Golf",
    short_name: "Appli Golf",
    description: "Départs, membres, compétitions et index de votre club de golf",
    lang: "fr",
    start_url: "/compte",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#166534",
    icons: [
      { src: "/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icone-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
