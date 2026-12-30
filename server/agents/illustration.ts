/** Deterministic, code-drawn editorial illustration used when no image model is configured. */

function escapeXml(text: string): string {
  return text.replace(/[<>&'"]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[ch] ?? ch);
}

function hashString(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTES: Record<string, [string, string, string, string]> = {
  Politics: ['#1d2a38', '#48627a', '#e7d9c4', '#b08a52'],
  World: ['#1d3038', '#3f6a70', '#e6dccb', '#b58a5a'],
  Economy: ['#1c282c', '#4a6468', '#e8dfcf', '#c39a5c'],
  Technology: ['#14232b', '#2e5866', '#d9e1de', '#d39a4f'],
  'Health & Science': ['#1f2c29', '#4d6f65', '#ece5d8', '#c28b5a'],
  Environment: ['#17272f', '#416878', '#e3e6e1', '#c9a66b'],
  National: ['#202b35', '#536878', '#e9e1d4', '#b88f5e'],
  Justice: ['#1d2228', '#4b5661', '#e7e1d8', '#b08e63'],
  Culture: ['#2a1d1c', '#7b3c37', '#ecdfce', '#c7a15d'],
};

function motif(category: string, width: number, height: number, rand: () => number): string {
  const cx = width * 0.63;
  const horizon = height * 0.67;
  const parts: string[] = [];
  switch (category) {
    case 'Environment': {
      for (let i = 0; i < 7; i += 1) {
        const y = height * 0.56 + i * 46;
        const amp = 34 + rand() * 26;
        parts.push(
          `<path d="M0 ${y} C ${width * 0.16} ${y - amp}, ${width * 0.28} ${y + amp}, ${width * 0.45} ${y - amp * 0.3} S ${width * 0.74} ${y + amp}, ${width} ${y - amp * 0.5}" fill="none" stroke="rgba(255,255,255,${0.2 - i * 0.017})" stroke-width="${16 - i}" stroke-linecap="round"/>`,
        );
      }
      for (let i = 0; i < 9; i += 1) {
        const x = width * 0.08 + rand() * width * 0.65;
        const y = height * 0.08 + rand() * 120;
        parts.push(
          `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${(180 + rand() * 180).toFixed(0)}" ry="${(36 + rand() * 34).toFixed(0)}" fill="rgba(10,20,28,${(0.12 + rand() * 0.13).toFixed(2)})"/>`,
        );
      }
      break;
    }
    case 'Technology': {
      for (let i = 0; i < 15; i += 1) {
        const x = width * 0.48 + rand() * width * 0.56;
        const y = height * 0.06 + rand() * height * 0.88;
        parts.push(
          `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${(60 + rand() * 150).toFixed(0)}" height="${(40 + rand() * 100).toFixed(0)}" rx="6" fill="none" stroke="rgba(255,255,255,${(0.14 + rand() * 0.18).toFixed(2)})" stroke-width="2"/>`,
        );
      }
      for (let i = 0; i < 6; i += 1) {
        const y = horizon - 40 + i * 55;
        parts.push(
          `<path d="M ${cx - 260} ${y} H ${cx - 50} V ${y - 80} H ${cx + 240}" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2"/>`,
        );
        for (let j = 0; j < 5; j += 1) {
          parts.push(`<circle cx="${cx - 240 + j * 120}" cy="${y}" r="5" fill="#e6b36a" opacity="${0.5 + rand() * 0.4}"/>`);
        }
      }
      break;
    }
    case 'Economy': {
      const bars = 12;
      for (let i = 0; i < bars; i += 1) {
        const barH = 90 + rand() * 420;
        const x = width * 0.44 + i * 58;
        parts.push(
          `<rect x="${x.toFixed(0)}" y="${(height * 0.86 - barH).toFixed(0)}" width="34" height="${barH.toFixed(0)}" fill="rgba(255,255,255,${(0.1 + rand() * 0.18).toFixed(2)})"/>`,
        );
      }
      const pts: string[] = [];
      for (let i = 0; i <= 10; i += 1) {
        pts.push(`${width * 0.44 + i * 68},${(height * 0.34 + Math.sin(i * 1.2) * 90 + rand() * 60).toFixed(0)}`);
      }
      parts.push(
        `<polyline points="${pts.join(' ')}" fill="none" stroke="#e9c58c" stroke-width="5" stroke-linejoin="round" opacity="0.8"/>`,
      );
      parts.push(`<line x1="${width * 0.42}" y1="${height * 0.86}" x2="${width * 0.97}" y2="${height * 0.86}" stroke="rgba(255,255,255,0.35)" stroke-width="2"/>`);
      break;
    }
    case 'Health & Science': {
      for (let k = 0; k < 2; k += 1) {
        const points: string[] = [];
        for (let i = 0; i <= 60; i += 1) {
          const t = i / 60;
          const x = width * 0.47 + t * width * 0.5;
          const y = height * 0.5 + Math.sin(t * Math.PI * 5 + k * Math.PI) * height * 0.26;
          points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
        }
        parts.push(
          `<polyline points="${points.join(' ')}" fill="none" stroke="rgba(255,255,255,${k === 0 ? 0.5 : 0.28})" stroke-width="${k === 0 ? 9 : 6}" stroke-linecap="round"/>`,
        );
      }
      for (let i = 0; i <= 12; i += 1) {
        const t = i / 12;
        const x = width * 0.47 + t * width * 0.5;
        const yA = height * 0.5 + Math.sin(t * Math.PI * 5) * height * 0.26;
        const yB = height * 0.5 + Math.sin(t * Math.PI * 5 + Math.PI) * height * 0.26;
        parts.push(`<line x1="${x.toFixed(0)}" y1="${yA.toFixed(0)}" x2="${x.toFixed(0)}" y2="${yB.toFixed(0)}" stroke="rgba(255,255,255,0.22)" stroke-width="3"/>`);
      }
      break;
    }
    case 'Justice': {
      parts.push(`<line x1="${cx}" y1="${height * 0.16}" x2="${cx}" y2="${height * 0.82}" stroke="rgba(255,255,255,0.5)" stroke-width="6"/>`);
      parts.push(`<line x1="${cx - 230}" y1="${height * 0.3}" x2="${cx + 230}" y2="${height * 0.3}" stroke="rgba(255,255,255,0.5)" stroke-width="6"/>`);
      for (const side of [-1, 1]) {
        const px = cx + side * 220;
        const py = height * 0.3;
        parts.push(`<line x1="${px}" y1="${py}" x2="${px - 70}" y2="${py + 150}" stroke="rgba(255,255,255,0.4)" stroke-width="3"/>`);
        parts.push(`<line x1="${px}" y1="${py}" x2="${px + 70}" y2="${py + 150}" stroke="rgba(255,255,255,0.4)" stroke-width="3"/>`);
        parts.push(`<path d="M ${px - 95} ${py + 150} Q ${px} ${py + 220} ${px + 95} ${py + 150} Z" fill="rgba(233,197,140,0.55)"/>`);
      }
      parts.push(`<rect x="${cx - 110}" y="${height * 0.82}" width="220" height="16" rx="4" fill="rgba(255,255,255,0.45)"/>`);
      for (let i = 0; i < 9; i += 1) {
        parts.push(`<rect x="${width * 0.42 + i * 100}" y="${height * 0.1}" width="7" height="${height * 0.86}" fill="rgba(0,0,0,0.16)"/>`);
      }
      break;
    }
    case 'Culture': {
      parts.push(`<polygon points="${width * 0.42},${height * 0.08} ${width * 0.98},${height * 0.08} ${width * 0.8},${height * 0.96} ${width * 0.52},${height * 0.96}" fill="rgba(255,255,255,0.1)"/>`);
      for (let row = 0; row < 7; row += 1) {
        for (let col = 0; col < 10; col += 1) {
          if (rand() > 0.74) continue;
          const x = width * 0.44 + col * 56 + (row % 2) * 18;
          const y = height * 0.64 + row * 44;
          parts.push(`<rect x="${x}" y="${y}" width="40" height="32" rx="8" fill="rgba(0,0,0,0.24)"/>`);
          parts.push(`<rect x="${x + 4}" y="${y - 20}" width="32" height="26" rx="7" fill="rgba(0,0,0,0.2)"/>`);
        }
      }
      parts.push(`<rect x="${width * 0.46}" y="${height * 0.16}" width="${width * 0.46}" height="${height * 0.36}" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.3)" stroke-width="4"/>`);
      break;
    }
    case 'World': {
      parts.push(`<circle cx="${cx}" cy="${height * 0.46}" r="${height * 0.31}" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.5)" stroke-width="4"/>`);
      for (let i = 1; i <= 4; i += 1) {
        const rx = (height * 0.31 * i) / 5;
        parts.push(`<ellipse cx="${cx}" cy="${height * 0.46}" rx="${rx}" ry="${height * 0.31}" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2.5"/>`);
      }
      for (let i = -2; i <= 2; i += 1) {
        const y = height * 0.46 + i * (height * 0.31) * 0.38;
        const half = Math.sqrt(Math.max(0, (height * 0.31) ** 2 - (y - height * 0.46) ** 2));
        parts.push(`<line x1="${cx - half}" y1="${y}" x2="${cx + half}" y2="${y}" stroke="rgba(255,255,255,0.28)" stroke-width="2.5"/>`);
      }
      parts.push(`<path d="M ${width * 0.08} ${height * 0.8} Q ${width * 0.36} ${height * 0.68} ${width * 0.6} ${height * 0.74} T ${width} ${height * 0.72}" fill="none" stroke="rgba(255,255,255,0.24)" stroke-width="3"/>`);
      break;
    }
    case 'Politics':
    case 'National':
    default: {
      // A classical civic dome built from columns and arcs.
      parts.push(`<path d="M ${cx - 240} ${height * 0.48} A 240 190 0 0 1 ${cx + 240} ${height * 0.48} Z" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.42)" stroke-width="4"/>`);
      parts.push(`<rect x="${cx - 270}" y="${height * 0.48}" width="540" height="28" fill="rgba(255,255,255,0.34)"/>`);
      for (let i = 0; i < 9; i += 1) {
        const x = cx - 230 + i * 56;
        parts.push(`<rect x="${x}" y="${height * 0.5}" width="26" height="${height * 0.27}" fill="rgba(255,255,255,0.26)"/>`);
      }
      parts.push(`<rect x="${cx - 280}" y="${height * 0.77}" width="560" height="28" fill="rgba(255,255,255,0.32)"/>`);
      parts.push(`<line x1="${cx}" y1="${height * 0.14}" x2="${cx}" y2="${height * 0.22}" stroke="rgba(255,255,255,0.5)" stroke-width="5"/>`);
      parts.push(`<circle cx="${cx}" cy="${height * 0.13}" r="12" fill="rgba(233,197,140,0.8)"/>`);
      for (let i = 0; i < 5; i += 1) {
        parts.push(`<rect x="${cx - 260 + i * 130}" y="${height * 0.05}" width="4" height="${height * 0.09}" fill="rgba(255,255,255,0.14)"/>`);
      }
    }
  }
  return parts.join('\n');
}

export interface FallbackIllustrationInput {
  headline: string;
  category: string;
  date: string;
  dek?: string;
}

export function renderFallbackIllustration(input: FallbackIllustrationInput): string {
  const width = 1536;
  const height = 1024;
  const seed = hashString(`${input.headline}|${input.category}|${input.date}`);
  const rand = mulberry32(seed);
  const palette = PALETTES[input.category] ?? PALETTES.National;
  const [ink, mid, paper, accent] = palette;
  const label = 'EDITORIAL ILLUSTRATION';
  const safeHeadline = escapeXml(input.headline.length > 88 ? `${input.headline.slice(0, 86)}…` : input.headline);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(input.headline)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${mid}"/>
      <stop offset="0.58" stop-color="${ink}"/>
      <stop offset="1" stop-color="#0d1419"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.68" cy="0.38" r="0.52">
      <stop offset="0" stop-color="${accent}" stop-opacity="0.5"/>
      <stop offset="0.55" stop-color="${accent}" stop-opacity="0.1"/>
      <stop offset="1" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="grain" width="9" height="9" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.1" fill="rgba(255,255,255,0.11)"/>
      <circle cx="6.5" cy="6.5" r="0.9" fill="rgba(0,0,0,0.16)"/>
    </pattern>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.5" stop-color="${ink}" stop-opacity="0"/>
      <stop offset="1" stop-color="#0c1116" stop-opacity="0.94"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg)"/>
  <rect width="${width}" height="${height}" fill="url(#glow)"/>
  <g opacity="0.95">${motif(input.category, width, height, rand)}</g>
  <rect width="${width}" height="${height}" fill="url(#grain)" opacity="0.5"/>
  <rect width="${width}" height="${height}" fill="url(#fade)"/>
  <g font-family="Georgia, 'Times New Roman', serif" fill="${paper}">
    <text x="86" y="132" font-family="Arial, Helvetica, sans-serif" font-size="23" letter-spacing="7" fill="${accent}">${escapeXml(input.category.toUpperCase())}</text>
    <line x1="86" y1="158" x2="470" y2="158" stroke="${paper}" stroke-opacity="0.45" stroke-width="2"/>
    <text x="86" y="874" font-size="60" font-weight="700" font-style="italic">The Daily Chronicle</text>
    <text x="88" y="920" font-family="Arial, Helvetica, sans-serif" font-size="21" letter-spacing="3.5" fill="${paper}" fill-opacity="0.82">${escapeXml(input.date)} · ${label}</text>
  </g>
  <text x="88" y="976" font-family="Arial, Helvetica, sans-serif" font-size="20" fill="${paper}" fill-opacity="0.5">${safeHeadline}</text>
</svg>`;
}
