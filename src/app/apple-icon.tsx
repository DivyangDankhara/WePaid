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
          background: "#ef6c22",
        }}
      >
        <svg width="132" height="132" viewBox="0 0 32 32" fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 15.5 16 6.5l11 9" />
          <path d="m10.5 20.5 4.5 4.5 8-8" />
        </svg>
      </div>
    ),
    size,
  );
}
