import type { Metadata, Viewport } from "next";
import { Geist_Mono, Mukta } from "next/font/google";
import { publicUrl } from "@/interface/web/public-url";
import { ServiceWorkerRegistration } from "@/ui/web/components/service-worker";
import { ThemeProvider } from "@/ui/web/components/theme-provider";
import { Toaster } from "@/ui/web/components/ui/sonner";
import "@/ui/web/styles/globals.css";

// Mukta (Ek Type, an Indian foundry): Latin and Devanagari, a native ₹, and tabular figures for money.
const mukta = Mukta({ variable: "--font-sans", subsets: ["latin", "latin-ext", "devanagari"], weight: ["400", "500", "600", "700", "800"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  // Absolute og:image / twitter:image links point at the real site, not localhost.
  metadataBase: publicUrl(),
  title: { default: "WePaid", template: "%s · WePaid" },
  description: "Who paid for the car this year? Household spending, tracked by the things you share.",
  applicationName: "WePaid",
  appleWebApp: { capable: true, title: "WePaid", statusBarStyle: "default" },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf5f9" },
    { media: "(prefers-color-scheme: dark)", color: "#130b13" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${mukta.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ThemeProvider>
          {children}
          <Toaster position="top-center" />
        </ThemeProvider>
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
