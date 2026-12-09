"use client";

/**
 * Shown only when the root layout itself fails, so it brings its own document and cannot rely on
 * the app's CSS or theme: inline styles that follow the system scheme, like public/offline.html.
 */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        {/* React hoists the title and meta into <head>. */}
        <title>Something went wrong · WePaid</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>{`
          :root { color-scheme: light dark; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
          body { margin: 0; min-height: 100dvh; display: flex; align-items: center; justify-content: center; padding: 24px; text-align: center; }
          main { max-width: 22rem; display: flex; flex-direction: column; align-items: center; gap: 12px; }
          h1 { margin: 0; font-size: 1.5rem; }
          p { margin: 0; opacity: 0.75; line-height: 1.5; }
          button { margin-top: 8px; min-height: 48px; padding: 0 28px; border: 0; border-radius: 12px; font: inherit; font-weight: 600; background: CanvasText; color: Canvas; cursor: pointer; }
          button:focus-visible { outline: 2px solid CanvasText; outline-offset: 3px; }
        `}</style>
        <main>
          <h1>Something went wrong</h1>
          <p>WePaid couldn&apos;t load this page. {error.digest ? `Reference ${error.digest}.` : "Check your connection and try again."}</p>
          <button type="button" onClick={() => retry()}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
