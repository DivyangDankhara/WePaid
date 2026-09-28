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
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
    shortcuts: [{ name: "Add expense", url: "/expenses/new", description: "Record something you just paid for" }],
  };
}
