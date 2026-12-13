// Háttérkép generálása: node tools/gen-bg.js  ->  assets/bg.svg
const fs = require('fs');
const path = require('path');

const W = 1600, H = 900;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Csillagok
let stars = '';
for (let i = 0; i < 170; i++) {
  const x = rnd() * W, y = rnd() * 520, r = rnd() < 0.08 ? 1.8 : 0.4 + rnd() * 1.1;
  stars += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="#fff" opacity="${(0.35 + rnd() * 0.65).toFixed(2)}"/>`;
}

// Varázsló (jobbra néz, talppont az origó)
function wizard(x, y, dir, glow, id) {
  return `
  <g transform="translate(${x} ${y}) scale(${dir} 1)">
    <circle cx="47" cy="-180" r="46" fill="url(#orb-${id})" filter="url(#blur8)"/>
    <path d="M-14,-108 C-50,-80 -72,-30 -84,0 L-38,0 C-30,-40 -22,-80 -14,-108 Z" fill="#0a0716"/>
    <path d="M-38,0 C-30,-40 -20,-80 -14,-112 L12,-112 C18,-80 26,-40 40,0 Z" fill="#07050f"/>
    <path d="M-30,-10 C-22,-50 -14,-86 -10,-108" stroke="${glow}" stroke-opacity=".18" stroke-width="2" fill="none"/>
    <circle cx="0" cy="-121" r="12" fill="#07050f"/>
    <path d="M-7,-117 L9,-117 L2,-90 Z" fill="#1c1830"/>
    <ellipse cx="0" cy="-131" rx="27" ry="5" fill="#07050f"/>
    <path d="M-16,-132 L16,-132 C11,-160 22,-186 44,-202 C12,-188 -6,-166 -16,-132 Z" fill="#07050f"/>
    <path d="M6,-102 L36,-130 L42,-123 L12,-93 Z" fill="#07050f"/>
    <line x1="20" y1="2" x2="47" y2="-172" stroke="#100b1e" stroke-width="5" stroke-linecap="round"/>
    <circle cx="47" cy="-180" r="8" fill="${glow}"/>
    <circle cx="47" cy="-180" r="4" fill="#fff"/>
  </g>`;
}

const left = { x: 300, y: 640, glow: '#5ef2e0' };
const right = { x: 1300, y: 640, glow: '#ffa64d' };
const lo = { x: left.x + 47, y: left.y - 180 };
const ro = { x: right.x - 47, y: right.y - 180 };
const mid = { x: 800, y: 330 };

// Villám-szerű sugár
function beam(a, b, steps, jitter) {
  let d = `M${a.x},${a.y}`;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t + (rnd() - 0.5) * jitter;
    d += ` L${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return d + ` L${b.x},${b.y}`;
}

// Kastély
function castle(cx, base) {
  const parts = [];
  const tower = (x, w, h, roof) => {
    parts.push(`<rect x="${x}" y="${base - h}" width="${w}" height="${h}"/>`);
    parts.push(`<polygon points="${x - 3},${base - h} ${x + w / 2},${base - h - roof} ${x + w + 3},${base - h}"/>`);
  };
  parts.push(`<rect x="${cx - 70}" y="${base - 40}" width="140" height="40"/>`);
  tower(cx - 82, 18, 70, 28);
  tower(cx + 64, 18, 70, 28);
  tower(cx - 30, 22, 95, 36);
  tower(cx + 8, 22, 82, 30);
  tower(cx - 6, 14, 120, 40);
  const windows = [[cx - 74, base - 52], [cx + 71, base - 50], [cx - 22, base - 78], [cx + 16, base - 64], [cx - 1, base - 100], [cx - 40, base - 22], [cx + 34, base - 24]]
    .map(([x, y]) => `<rect x="${x}" y="${y}" width="3" height="6" fill="#ffd27a" opacity=".85"/>`).join('');
  return `<g fill="#120b28">${parts.join('')}</g>${windows}`;
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#06041a"/>
      <stop offset=".45" stop-color="#1b0f45"/>
      <stop offset=".75" stop-color="#3a1d63"/>
      <stop offset="1" stop-color="#22123d"/>
    </linearGradient>
    <radialGradient id="moonGlow"><stop offset="0" stop-color="#f7efd2" stop-opacity=".55"/><stop offset="1" stop-color="#f7efd2" stop-opacity="0"/></radialGradient>
    <radialGradient id="burst"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="#f0d9ff" stop-opacity=".9"/><stop offset=".6" stop-color="#a66bff" stop-opacity=".35"/><stop offset="1" stop-color="#a66bff" stop-opacity="0"/></radialGradient>
    <radialGradient id="orb-l"><stop offset="0" stop-color="${left.glow}" stop-opacity=".9"/><stop offset="1" stop-color="${left.glow}" stop-opacity="0"/></radialGradient>
    <radialGradient id="orb-r"><stop offset="0" stop-color="${right.glow}" stop-opacity=".9"/><stop offset="1" stop-color="${right.glow}" stop-opacity="0"/></radialGradient>
    <linearGradient id="beamL" x1="0" x2="1"><stop offset="0" stop-color="${left.glow}"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
    <linearGradient id="beamR" x1="1" x2="0"><stop offset="0" stop-color="${right.glow}"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
    <filter id="blur3"><feGaussianBlur stdDeviation="3"/></filter>
    <filter id="blur8"><feGaussianBlur stdDeviation="8"/></filter>
    <filter id="blur20"><feGaussianBlur stdDeviation="20"/></filter>
  </defs>

  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  ${stars}

  <circle cx="1210" cy="160" r="170" fill="url(#moonGlow)"/>
  <circle cx="1210" cy="160" r="58" fill="#f4ecd2"/>
  <circle cx="1192" cy="146" r="10" fill="#e2d8b8"/>
  <circle cx="1228" cy="178" r="7" fill="#e2d8b8"/>
  <circle cx="1222" cy="138" r="4" fill="#e2d8b8"/>
  <ellipse cx="1150" cy="190" rx="180" ry="12" fill="#2a1850" opacity=".55" filter="url(#blur3)"/>
  <ellipse cx="380" cy="120" rx="240" ry="14" fill="#2a1850" opacity=".5" filter="url(#blur3)"/>

  <polygon fill="#1f1348" points="0,560 120,470 220,520 340,430 470,510 580,450 700,500 800,400 900,490 1020,440 1140,520 1260,450 1380,510 1500,460 1600,520 1600,900 0,900"/>
  ${castle(800, 470)}
  <polygon fill="#160d34" points="0,620 160,560 300,600 450,540 600,610 760,560 900,600 1050,550 1200,610 1360,560 1500,600 1600,580 1600,900 0,900"/>
  <ellipse cx="800" cy="640" rx="900" ry="60" fill="#5b3f99" opacity=".18" filter="url(#blur20)"/>

  <g opacity=".95">
    <path d="${beam(lo, mid, 14, 26)}" stroke="${left.glow}" stroke-width="10" fill="none" opacity=".35" filter="url(#blur8)"/>
    <path d="${beam(lo, mid, 14, 18)}" stroke="url(#beamL)" stroke-width="3" fill="none" stroke-linejoin="round"/>
    <path d="${beam(ro, mid, 14, 26)}" stroke="${right.glow}" stroke-width="10" fill="none" opacity=".35" filter="url(#blur8)"/>
    <path d="${beam(ro, mid, 14, 18)}" stroke="url(#beamR)" stroke-width="3" fill="none" stroke-linejoin="round"/>
  </g>
  <circle cx="${mid.x}" cy="${mid.y}" r="110" fill="url(#burst)"/>
  <circle cx="${mid.x}" cy="${mid.y}" r="16" fill="#fff"/>

  <path fill="#0b0718" d="M0,900 L0,630 L120,612 L210,638 L330,640 L392,655 L430,700 L460,780 L520,900 Z"/>
  <path fill="#0b0718" d="M1600,900 L1600,630 L1480,612 L1390,638 L1270,640 L1208,655 L1170,700 L1140,780 L1080,900 Z"/>

  ${wizard(left.x, left.y, 1, left.glow, 'l')}
  ${wizard(right.x, right.y, -1, right.glow, 'r')}

  <ellipse cx="800" cy="860" rx="700" ry="70" fill="#3b2670" opacity=".35" filter="url(#blur20)"/>
</svg>`;

const out = path.join(__dirname, '..', 'assets', 'bg.svg');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, svg);
console.log('kész:', out, svg.length, 'bájt');
