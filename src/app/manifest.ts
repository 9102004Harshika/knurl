import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Maison Knurl",
    short_name: "Maison Knurl",
    description:
      "Precision-machined acoustics, titanium timepieces, and sculptural desk instruments crafted for quiet permanence.",
    start_url: "/",
    display: "standalone",
    background_color: "#faf9f7",
    theme_color: "#4e0f1d",
    icons: [
      {
        src: "/icons/knurl-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/knurl-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icons/knurl-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
