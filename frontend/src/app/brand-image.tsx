/**
 * The share card (Open Graph / Twitter, 1200×630) and the Apple touch icon, drawn with next/og.
 * Images can't read globals.css, so the Sage and paper light values are repeated here.
 */
import { ImageResponse } from "next/og";

const PAPER = "#f7f5f0";
const PINE = "#1f3a33";
const BODY = "#3d4a45";
const MUTED = "#5f6b66";
const CLAY = "#a84f33";
const MIST = "#e6ece7";

function Mark({ size }: { size: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.22,
        background: PINE,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <svg width={size * 0.72} height={size * 0.72} viewBox="0 0 64 64">
        <path
          d="M6 33h13l6-13 9 26 6-17 4 4h14"
          fill="none"
          stroke={PAPER}
          strokeWidth={5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function shareCard() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: PAPER,
        fontFamily: "serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <Mark size={72} />
        <span style={{ fontSize: 48, color: PINE }}>CaseFlow</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <span
          style={{
            fontSize: 22,
            color: CLAY,
            letterSpacing: 4,
            textTransform: "uppercase",
            fontFamily: "sans-serif",
          }}
        >
          For general-medicine clinics
        </span>
        <span style={{ fontSize: 72, lineHeight: 1.05, color: PINE, maxWidth: 900 }}>
          Structured case taking, from the front desk to the prescription.
        </span>
        <span style={{ fontSize: 28, color: BODY, fontFamily: "sans-serif" }}>
          Visits · prescriptions with a QR check · appointments · patient portal
        </span>
      </div>
      <div style={{ display: "flex", height: 10, borderRadius: 999, background: MIST }}>
        <div style={{ width: "38%", background: PINE, borderRadius: 999 }} />
      </div>
      <span
        style={{
          position: "absolute",
          right: 72,
          top: 84,
          fontSize: 22,
          color: MUTED,
          fontFamily: "sans-serif",
        }}
      >
        College project
      </span>
    </div>,
    { width: 1200, height: 630 },
  );
}

export function touchIcon() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", background: PINE }}>
      <Mark size={180} />
    </div>,
    { width: 180, height: 180 },
  );
}
