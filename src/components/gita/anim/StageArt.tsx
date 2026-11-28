"use client";

import type { Palette } from "@/lib/gita/types";

/**
 * Stylised SVG assets for the scene stage. No faces, no AI, no external files.
 * Each asset is drawn in a local coordinate space centred on (0, 0).
 */

export function Asset({ kind, ink }: { kind: string; ink: string }) {
  switch (kind) {
    case "sun":
      return (
        <g>
          <circle r="26" fill="var(--gold)" />
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i * Math.PI) / 4;
            return (
              <line
                key={i}
                x1={Math.cos(a) * 32}
                y1={Math.sin(a) * 32}
                x2={Math.cos(a) * 42}
                y2={Math.sin(a) * 42}
                stroke="var(--gold)"
                strokeWidth="3"
                strokeLinecap="round"
                opacity="0.8"
              />
            );
          })}
        </g>
      );
    case "moon":
      return (
        <g>
          <path d="M18 -24a26 26 0 1 0 0 48 20 20 0 1 1 0-48Z" fill="var(--gold)" opacity="0.92" />
        </g>
      );
    case "lotus":
      return (
        <g>
          <path d="M0 22C-4 6-8-4-14-10c-2 10 2 22 14 32Z" fill={ink} opacity="0.9" />
          <path d="M0 22C4 6 8-4 14-10c2 10-2 22-14 32Z" fill={ink} opacity="0.9" />
          <path d="M0 22C-2 4-1-10 0-20c1 10 2 24 0 42Z" fill={ink} />
          <path d="M0 24c-10-2-18 0-24 6 6 4 16 5 24 3Z" fill={ink} opacity="0.6" />
          <path d="M0 24c10-2 18 0 24 6-6 4-16 5-24 3Z" fill={ink} opacity="0.6" />
        </g>
      );
    case "diya":
      return (
        <g>
          <path d="M-22 12c0 10 10 16 22 16s22-6 22-16Z" fill={ink} />
          <ellipse cx="0" cy="12" rx="22" ry="4" fill={ink} opacity="0.7" />
          <path d="M0 8c-7-8-5-16 0-26 5 10 7 18 0 26Z" fill="var(--gold)" />
        </g>
      );
    case "wheel":
      return (
        <g>
          <circle r="34" fill="none" stroke={ink} strokeWidth="4" />
          <circle r="9" fill="none" stroke={ink} strokeWidth="3" />
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i * Math.PI) / 6;
            return (
              <line
                key={i}
                x1={Math.cos(a) * 10}
                y1={Math.sin(a) * 10}
                x2={Math.cos(a) * 32}
                y2={Math.sin(a) * 32}
                stroke={ink}
                strokeWidth="2.4"
              />
            );
          })}
        </g>
      );
    case "tree":
      return (
        <g>
          <path d="M-3 34C-3 16-4 0-4-8h8C4 0 3 16 3 34Z" fill={ink} />
          <circle cx="0" cy="-18" r="24" fill={ink} opacity="0.85" />
          <circle cx="-14" cy="-6" r="16" fill={ink} opacity="0.7" />
          <circle cx="14" cy="-6" r="16" fill={ink} opacity="0.7" />
        </g>
      );
    case "river":
      return (
        <g fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round" opacity="0.8">
          <path d="M-40 0c10-10 20 10 30 0s20 10 30 0" />
          <path d="M-36 14c10-8 20 8 28 0s18 8 26 0" opacity="0.6" />
        </g>
      );
    case "mountain":
      return (
        <g>
          <path d="M-46 30L-14-26 12 30Z" fill={ink} opacity="0.9" />
          <path d="M-6 30L22-14 46 30Z" fill={ink} opacity="0.7" />
        </g>
      );
    case "fire":
      return (
        <g>
          <path d="M0 26C-16 12-12-6 0-26 12-6 16 12 0 26Z" fill={ink} />
          <path d="M0 20C-8 10-6-2 0-14 6-2 8 10 0 20Z" fill="var(--gold)" opacity="0.9" />
        </g>
      );
    case "wind-lines":
      return (
        <g fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" opacity="0.75">
          <path d="M-44 -12c16-8 30 4 44-4" />
          <path d="M-40 2c14-6 26 6 40-2" />
          <path d="M-36 16c12-5 22 5 34-2" opacity="0.6" />
        </g>
      );
    case "clouds":
      return (
        <g fill={ink} opacity="0.8">
          <ellipse cx="-16" cy="0" rx="18" ry="9" />
          <ellipse cx="12" cy="-6" rx="16" ry="8" />
          <ellipse cx="26" cy="6" rx="14" ry="7" />
        </g>
      );
    case "bow":
      return (
        <g fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round">
          <path d="M-6 -40C22 -22 22 22 -6 40" />
          <path d="M-6 -40L-6 40" strokeWidth="2" opacity="0.8" />
        </g>
      );
    case "conch":
      return (
        <g>
          <path
            d="M-24 14c-8-14-4-30 8-34 14-4 26 6 26 18 0 10-8 16-16 16-6 0-10-2-12-6"
            fill="none"
            stroke={ink}
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path d="M-24 14c-6 4-12 4-16 0" fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round" />
        </g>
      );
    case "light-orb":
      return (
        <g>
          <circle r="34" fill={ink} opacity="0.18" />
          <circle r="22" fill={ink} opacity="0.35" />
          <circle r="12" fill="var(--gold)" />
        </g>
      );
    case "garment":
      return (
        <g>
          <path d="M-22 -20h44l-8 46h-28Z" fill={ink} opacity="0.9" />
          <path d="M-22 -20c6-8 16-10 22-10s16 2 22 10" fill="none" stroke={ink} strokeWidth="4" />
          <path d="M-14 26h28" stroke={ink} strokeWidth="3" opacity="0.6" />
        </g>
      );
    case "deha":
      return (
        <g fill={ink}>
          <circle cx="0" cy="-26" r="12" />
          <path d="M-14 -8c4-6 9-9 14-9s10 3 14 9l6 26h-40Z" />
          <path d="M-16 18h32l-4 14h-24Z" opacity="0.8" />
        </g>
      );
    case "krishna":
      return (
        <g fill={ink}>
          <circle cx="0" cy="-24" r="10" />
          <path d="M0 -34c8 0 12-6 8-12 8 4 10 14 4 20Z" opacity="0.85" />
          <path d="M-12 -8c3-6 7-9 12-9s9 3 12 9l5 24h-34Z" />
          <path d="M-14 16h28l-3 12h-22Z" opacity="0.8" />
        </g>
      );
    case "arjuna":
      return (
        <g fill={ink}>
          <circle cx="0" cy="-22" r="10" />
          <path d="M-12 -6c3-6 7-9 12-9s9 3 12 9l5 22h-34Z" />
          <path d="M-14 16h28l-3 12h-22Z" opacity="0.8" />
          <path d="M14 -10c10 2 16 10 14 20" fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" />
        </g>
      );
    case "chariot":
      return (
        <g stroke={ink} strokeWidth="3.5" fill="none" strokeLinecap="round">
          <path d="M-34 22h68l-6-24h-56Z" />
          <path d="M-28 -2c4-12 18-18 30-14" />
          <path d="M34 12l26-8" />
          <circle cx="-20" cy="34" r="12" />
          <circle cx="-20" cy="34" r="3" fill={ink} />
          <g opacity="0.8">
            {Array.from({ length: 6 }, (_, i) => {
              const a = (i * Math.PI) / 3;
              return (
                <line
                  key={i}
                  x1={-20 + Math.cos(a) * 4}
                  y1={34 + Math.sin(a) * 4}
                  x2={-20 + Math.cos(a) * 11}
                  y2={34 + Math.sin(a) * 11}
                  strokeWidth="1.6"
                />
              );
            })}
          </g>
          <circle cx="24" cy="34" r="12" />
          <circle cx="24" cy="34" r="3" fill={ink} />
        </g>
      );
    case "horse":
      return (
        <g fill={ink}>
          <path d="M-20 24l5-22c2-8 9-14 17-15l15-2 10-7 4 7-8 8-4 11 4 20h-9l-5-16h-11l-5 16h-9l3-16-6-2Z" />
        </g>
      );
    case "silhouette":
      return (
        <g fill={ink}>
          <circle cx="0" cy="-30" r="13" />
          <path d="M-16 -10c4-8 10-12 16-12s12 4 16 12l7 30h-46Z" />
          <path d="M-18 22h36l-4 16h-28Z" opacity="0.85" />
        </g>
      );
    case "cosmos":
      return (
        <g>
          {Array.from({ length: 26 }, (_, i) => {
            const x = ((i * 53) % 340) - 170;
            const y = ((i * 31) % 180) - 90;
            const r = 1 + ((i * 7) % 3);
            return <circle key={i} cx={x} cy={y} r={r} fill="var(--gold)" opacity={0.35 + (i % 3) * 0.2} />;
          })}
        </g>
      );
    default:
      return (
        <g>
          <circle r="18" fill={ink} opacity="0.3" />
          <circle r="8" fill={ink} />
        </g>
      );
  }
}

export function paletteOf(name: string, palettes: Record<string, Palette>): Palette {
  return palettes[name] ?? palettes.wisdom ?? { bg: "#2b2214", fg: "#fff4d6", accent: "#ffd166", particles: "rays" };
}
