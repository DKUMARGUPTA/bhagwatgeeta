"use client";

import { cn } from "@/lib/utils";

/**
 * Bundled SVG artwork. No external images, no CDN, no AI.
 * Stylised silhouettes and symbols only — no detailed faces.
 */

export function LotusMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("h-8 w-8", className)} aria-hidden="true">
      <defs>
        <linearGradient id="lotus-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--gold)" />
          <stop offset="55%" stopColor="var(--saffron)" />
          <stop offset="100%" stopColor="var(--sindoor)" />
        </linearGradient>
      </defs>
      <path
        d="M32 6C26 18 22 26 22 34c0 8 4 15 10 19 6-4 10-11 10-19 0-8-4-16-10-28Z"
        fill="url(#lotus-g)"
      />
      <path
        d="M32 53C24 45 15 41 6 41c6 8 15 14 26 16 11-2 20-8 26-16-9 0-18 4-26 12Z"
        fill="url(#lotus-g)"
        opacity="0.85"
      />
      <path d="M32 54C28 44 22 38 13 35c4 10 10 17 19 21Z" fill="var(--sindoor)" opacity="0.55" />
      <path d="M32 54C36 44 42 38 51 35c-4 10-10 17-19 21Z" fill="var(--sindoor)" opacity="0.55" />
      <circle cx="32" cy="30" r="2.4" fill="var(--gold)" opacity="0.9" />
    </svg>
  );
}

export function ChakraRing({
  className,
  spokes = 12,
}: {
  className?: string;
  spokes?: number;
}) {
  const lines = Array.from({ length: spokes }, (_, i) => {
    const angle = (i * Math.PI * 2) / spokes;
    const x1 = 50 + Math.cos(angle) * 12;
    const y1 = 50 + Math.sin(angle) * 12;
    const x2 = 50 + Math.cos(angle) * 40;
    const y2 = 50 + Math.sin(angle) * 40;
    return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />;
  });

  return (
    <svg viewBox="0 0 100 100" className={cn("h-10 w-10", className)} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <circle cx="50" cy="50" r="42" opacity="0.5" />
        <circle cx="50" cy="50" r="11" />
        <g opacity="0.8">{lines}</g>
      </g>
    </svg>
  );
}

export function PeacockFeather({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 170" className={cn("h-16 w-auto", className)} aria-hidden="true">
      <defs>
        <linearGradient id="feather-g" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#1f6b52" />
          <stop offset="55%" stopColor="#2f8f6a" />
          <stop offset="100%" stopColor="#c9a227" />
        </linearGradient>
        <radialGradient id="feather-eye" cx="0.5" cy="0.45" r="0.6">
          <stop offset="0%" stopColor="#0d2b22" />
          <stop offset="55%" stopColor="#1f6b52" />
          <stop offset="100%" stopColor="#8fd0b0" />
        </radialGradient>
      </defs>
      <path
        d="M60 166C40 132 28 100 34 66 40 34 54 14 60 4c6 10 20 30 26 62 6 34-6 66-26 100Z"
        fill="url(#feather-g)"
        opacity="0.9"
      />
      <path
        d="M60 166C50 130 44 96 46 62 48 34 54 16 60 6"
        fill="none"
        stroke="#c9a227"
        strokeWidth="2"
        opacity="0.7"
      />
      <ellipse cx="60" cy="66" rx="19" ry="26" fill="url(#feather-eye)" />
      <ellipse cx="60" cy="66" rx="11" ry="16" fill="#0d2b22" opacity="0.65" />
      <ellipse cx="60" cy="64" rx="5" ry="7" fill="#d7efdf" opacity="0.55" />
      <g stroke="#2f8f6a" strokeWidth="1.4" opacity="0.55" fill="none">
        <path d="M46 120C36 112 30 102 30 92" />
        <path d="M74 120C84 112 90 102 90 92" />
        <path d="M42 140C32 132 26 122 26 112" />
        <path d="M78 140C88 132 94 122 94 112" />
      </g>
    </svg>
  );
}

export function DiyaFlame({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={cn("h-10 w-10", className)} aria-hidden="true">
      <defs>
        <linearGradient id="diya-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--sindoor)" />
          <stop offset="100%" stopColor="#6d1f1a" />
        </linearGradient>
        <linearGradient id="flame-g" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#ff8a2b" />
          <stop offset="55%" stopColor="#ffc24b" />
          <stop offset="100%" stopColor="#fff3c4" />
        </linearGradient>
      </defs>
      <path d="M12 52c0 10 12 18 28 18s28-8 28-18Z" fill="url(#diya-body)" />
      <ellipse cx="40" cy="52" rx="28" ry="5.5" fill="#f3d9a4" opacity="0.9" />
      <path
        className="animate-flicker origin-bottom"
        d="M40 50c-8-10-6-20 0-30 6 10 8 20 0 30Z"
        fill="url(#flame-g)"
      />
      <ellipse cx="40" cy="49" rx="6" ry="2.4" fill="#7a2418" opacity="0.55" />
    </svg>
  );
}

export function OrnamentRule({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)} aria-hidden="true">
      <span className="saffron-rule h-px flex-1 opacity-70" />
      <LotusMark className="h-4 w-4 opacity-80" />
      <span className="saffron-rule h-px flex-1 opacity-70" />
    </div>
  );
}

export function HeroScene({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 480 250"
      className={cn("w-full", className)}
      role="img"
      aria-label="Kurukshetra at dusk — sun, chariot, bow and birds"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5d1712" />
          <stop offset="45%" stopColor="#9c2f1f" />
          <stop offset="78%" stopColor="#d4762a" />
          <stop offset="100%" stopColor="#e8a24a" />
        </linearGradient>
        <radialGradient id="sun-g" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#fff6d8" />
          <stop offset="45%" stopColor="#ffd98a" />
          <stop offset="100%" stopColor="#ffb347" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hill-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3a1410" />
          <stop offset="100%" stopColor="#2a0f0c" />
        </linearGradient>
        <linearGradient id="fg-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2a0f0c" />
          <stop offset="100%" stopColor="#1a0907" />
        </linearGradient>
      </defs>

      <rect width="480" height="250" fill="url(#sky-g)" />

      {/* drifting clouds */}
      <g className="animate-cloud-drift" fill="#fff1d4" opacity="0.3">
        <ellipse cx="92" cy="38" rx="52" ry="10" />
        <ellipse cx="150" cy="52" rx="38" ry="8" />
        <ellipse cx="404" cy="26" rx="46" ry="9" />
      </g>
      <g className="animate-cloud-drift" fill="#ffe3ad" opacity="0.22" style={{ animationDelay: "-8s", animationDuration: "21s" }}>
        <ellipse cx="220" cy="70" rx="44" ry="8" />
        <ellipse cx="430" cy="60" rx="36" ry="7" />
      </g>

      {/* twinkling stars */}
      <g fill="#fff6d8">
        <circle cx="46" cy="34" r="1.8" className="animate-twinkle" />
        <circle cx="120" cy="22" r="1.4" className="animate-twinkle" style={{ animationDelay: "0.9s" }} />
        <circle cx="206" cy="40" r="1.6" className="animate-twinkle" style={{ animationDelay: "1.7s" }} />
        <circle cx="262" cy="26" r="1.3" className="animate-twinkle" style={{ animationDelay: "2.3s" }} />
        <circle cx="446" cy="44" r="1.5" className="animate-twinkle" style={{ animationDelay: "1.2s" }} />
        <circle cx="66" cy="66" r="1.2" className="animate-twinkle" style={{ animationDelay: "2.8s" }} />
      </g>

      <circle cx="348" cy="86" r="86" fill="url(#sun-g)" opacity="0.55" />
      <circle cx="348" cy="86" r="30" fill="#ffe9b0" opacity="0.95" />

      <g
        className="svg-view animate-spin-slow"
        style={{ transformOrigin: "348px 86px", animationDuration: "70s" }}
        stroke="#ffe3ad"
        strokeWidth="1.2"
        opacity="0.35"
      >
        <path d="M348 12V40" />
        <path d="M348 132V160" />
        <path d="M274 86H302" />
        <path d="M394 86H422" />
        <path d="M296 34L316 54" />
        <path d="M380 118L400 138" />
        <path d="M400 34L380 54" />
        <path d="M316 118L296 138" />
      </g>

      <path
        d="M0 176c60-26 118-34 182-22 54 10 96 4 138-12 56-22 104-20 160-2v110H0Z"
        fill="url(#hill-g)"
        opacity="0.9"
      />
      <path
        d="M0 206c74-20 132-16 198-4 66 12 128 6 186-10 34-9 66-8 96-2v60H0Z"
        fill="url(#fg-g)"
      />

      <g className="animate-bob" stroke="#2a0f0c" strokeWidth="1.4" fill="none" opacity="0.55">
        <path d="M96 150c6-4 12-4 18 0" />
        <path d="M120 142c5-3 10-3 15 0" />
        <path d="M386 150c6-4 12-4 18 0" />
      </g>

      <g transform="translate(150 196)">
        <circle r="30" fill="none" stroke="#f6e3c0" strokeWidth="2.4" opacity="0.85" />
        <circle r="7" fill="none" stroke="#f6e3c0" strokeWidth="2" opacity="0.85" />
        <g stroke="#f6e3c0" strokeWidth="1.6" opacity="0.7">
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i * Math.PI) / 6;
            return (
              <line
                key={i}
                x1={Math.cos(a) * 8}
                y1={Math.sin(a) * 8}
                x2={Math.cos(a) * 28}
                y2={Math.sin(a) * 28}
              />
            );
          })}
        </g>
      </g>

      <g stroke="#f6e3c0" strokeWidth="2.4" fill="none" opacity="0.9" strokeLinecap="round">
        <path d="M182 196h72l-6-26h-60Z" />
        <path d="M188 170c6-16 24-24 40-20" />
        <path d="M254 182l34-10" />
        <path d="M288 150v-46" />
      </g>
      <path d="M288 104c14 4 20 14 18 26-8-6-14-6-18-4Z" fill="#f6e3c0" opacity="0.8" />
      <circle cx="288" cy="150" r="3" fill="#f6e3c0" opacity="0.9" />

      <g fill="#1a0907" opacity="0.95">
        <path d="M322 208l6-26c2-10 10-17 20-18l18-2 12-8 4 8-10 10-4 12 4 24h-10l-6-18h-12l-6 18h-10l4-18-8-2Z" />
        <path
          d="M370 210l6-24c2-9 9-15 18-16l16-2 10-7 4 7-9 9-3 11 3 22h-9l-5-16h-11l-5 16h-9l3-16-7-2Z"
          opacity="0.75"
        />
      </g>

      <g stroke="#f6e3c0" strokeWidth="2" fill="none" opacity="0.55" strokeLinecap="round">
        <path d="M116 214c-16-18-16-42 0-60" />
        <path d="M116 154l0 60" strokeWidth="1" opacity="0.6" />
      </g>

      <g stroke="#2a0f0c" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.8">
        <path d="M210 66c6-6 12-6 18 0" />
        <path d="M238 54c5-5 10-5 15 0" />
        <path d="M188 46c4-4 8-4 12 0" />
      </g>

      <g transform="translate(414 214)" opacity="0.9">
        <path
          d="M0 0c-6-10-10-16-10-22 0-5 3-9 10-12 7 3 10 7 10 12 0 6-4 12-10 22Z"
          fill="#f6e3c0"
        />
        <path
          d="M0 0c-8-4-14-4-20 0 4 5 11 8 20 9 9-1 16-4 20-9-6-4-12-4-20 0Z"
          fill="#f6e3c0"
          opacity="0.7"
        />
      </g>
    </svg>
  );
}

export function PetalField({ count = 6 }: { count?: number }) {
  const petals = Array.from({ length: count }, (_, i) => ({
    left: `${8 + i * 15}%`,
    delay: `${i * 2.1}s`,
    duration: `${12 + (i % 3) * 3}s`,
    size: 8 + (i % 3) * 4,
  }));
  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-0 top-[32%] overflow-hidden opacity-70"
      aria-hidden="true"
    >
      {petals.map((p, i) => (
        <span
          key={i}
          className="absolute top-0 rounded-[60%_40%_55%_45%] bg-saffron/30"
          style={{
            left: p.left,
            width: p.size,
            height: p.size * 1.6,
            animation: `petal-drift ${p.duration} linear ${p.delay} infinite`,
          }}
        />
      ))}
    </div>
  );
}
