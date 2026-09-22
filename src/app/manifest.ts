import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sharehold",
    short_name: "Sharehold",
    description: "Household spending, tracked by the things you share.",
    start_url: "/home",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#e5602c",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
    shortcuts: [{ name: "Add expense", url: "/expenses/new", description: "Record something you just paid for" }],
  };
}
