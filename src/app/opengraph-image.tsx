import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Sharehold — household spending, by the things you share";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "linear-gradient(135deg, #ffffff 0%, #fff3ec 100%)",
          color: "#111111",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              background: "#e5602c",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="44" height="44" viewBox="0 0 32 32" fill="none">
              <path d="M5 15.5 16 6.5l11 9" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
              <rect x="8" y="15" width="6.5" height="11" rx="1.5" fill="#fff" />
              <rect x="17.5" y="15" width="6.5" height="11" rx="1.5" fill="#fff" />
            </svg>
          </div>
          <div style={{ fontSize: 40, fontWeight: 600, letterSpacing: -1 }}>Sharehold</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 68, fontWeight: 600, letterSpacing: -2, lineHeight: 1.05, maxWidth: 1000 }}>
            Know what the car really costs. And who has been paying for it.
          </div>
          <div style={{ fontSize: 28, color: "#52514e" }}>Household spending, tracked by the things you share.</div>
        </div>
      </div>
    ),
    size,
  );
}
