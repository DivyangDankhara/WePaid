import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#e5602c",
        }}
      >
        <svg width="132" height="132" viewBox="0 0 32 32" fill="none">
          <path d="M5 15.5 16 6.5l11 9" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          <rect x="8" y="15" width="6.5" height="11" rx="1.5" fill="#fff" />
          <rect x="17.5" y="15" width="6.5" height="11" rx="1.5" fill="#fff" />
        </svg>
      </div>
    ),
    size,
  );
}
