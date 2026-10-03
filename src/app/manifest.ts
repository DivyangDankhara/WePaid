import type { MetadataRoute } from "next";

/**
 * A manifest has one colour per field, no light/dark variants. The launch
 * splash uses a dark neutral — the page's own dark background — so opening the
 * installed app at night doesn't flash white; in light mode it is a brief dark
 * splash before a white page. Once the page loads, the browser switches to the
 * `viewport.themeColor` pair (#ffffff / #0a0a0a) in the root layout.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "WePaid",
    short_name: "WePaid",
    description: "Household spending, tracked by the things you share.",
    start_url: "/home",
    display: "standalone",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    // PNGs in public/icons, rendered from icon.svg. Android builds the installed app from the 192/512
    // PNGs; "maskable" is full-bleed so its launcher can cut any shape without a white rim.
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
    shortcuts: [{ name: "Add expense", url: "/expenses/new", description: "Record something you just paid for" }],
  };
}
