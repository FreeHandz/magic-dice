'use strict';

// ---- Kártyák ----
// kind: 'target' = azonnal hat egy kiválasztott kockára (nem lehet a mana sorban)
//       'instant' = azonnal hat
//       'reveal' = a felfedéskor hat
const CARDS = {
  // Eredeti lapok
  reroll:    { name: 'Újradobás',      cost: 1,  glyph: '🔄', theme: 'arcane', kind: 'target',
               text: 'Dobj újra egy kockáddal, ami nincs a mana sorban.' },
  shatter:   { name: 'Rombolás',       cost: 2,  glyph: '💥', theme: 'fire',   kind: 'reveal',
               text: 'Az ellenfél legnagyobb védekező kockája elvész.' },
  shield:    { name: 'Pajzs',          cost: 2,  glyph: '🛡️', theme: 'holy',   kind: 'reveal',
               text: 'A védekezésed megduplázódik ebben a körben.' },
  rage:      { name: 'Düh',            cost: 10,  glyph: '🔥', theme: 'fire',   kind: 'reveal',
               text: 'A támadásod megduplázódik ebben a körben.' },
  curse:     { name: 'Átok',           cost: 3,  glyph: '💀', theme: 'shadow', kind: 'reveal',
               text: 'Tegyél rá kockákat. A következő 3 kör elején az ellenfél kockánként 4-et sebződik, utána a kockák visszatérnek a dobásodba.' },
  extra:     { name: 'Plusz kocka',    cost: 10, glyph: '🎲', theme: 'gold',   kind: 'reveal',
               text: 'A következő körtől végleg eggyel több kockával dobsz (legfeljebb 9 kockád lehet).' },

  // Új lapok
  flip:      { name: 'Kockafordítás',  cost: 2,  glyph: '🌗', theme: 'arcane', kind: 'target',
               text: 'Fordítsd a másik oldalára egy kockádat (7 − érték). Nem lehet a mana sorban.' },
  fate:      { name: 'Sorsfordító',    cost: 2,  glyph: '⭐', theme: 'holy',   kind: 'target',
               text: 'Egy kockád 6-os lesz. Nem lehet a mana sorban.' },
  lucky:     { name: 'Szerencsekocka', cost: 3,  glyph: '🍀', theme: 'nature', kind: 'instant',
               text: 'Azonnal dobsz egy plusz kockát ebben a körben.' },
  bolt:      { name: 'Villám',         cost: 3,  glyph: '⚡', theme: 'storm',  kind: 'reveal',
               text: '4 sebzés az ellenfélnek, a védekezés nem csökkenti.' },
  fireball:  { name: 'Tűzgolyó',       cost: 9,  glyph: '☄️', theme: 'fire',   kind: 'reveal',
               text: '9 sebzés az ellenfélnek, a védekezés nem csökkenti.' },
  heal:      { name: 'Gyógyítás',      cost: 6,  glyph: '💚', theme: 'nature', kind: 'reveal',
               text: 'Visszakapsz 6 életpontot (legfeljebb 50-ig).' },
  bloodlust: { name: 'Vérszomj',       cost: 4,  glyph: '🩸', theme: 'blood',  kind: 'reveal',
               text: '+10 támadás ebben a körben, de 4 életpontot veszítesz.' },
  stoneskin: { name: 'Kőbőr',          cost: 2,  glyph: '🪨', theme: 'earth',  kind: 'reveal',
               text: '+6 védekezés ebben a körben.' },
  sharpen:   { name: 'Élesítés',       cost: 5,  glyph: '🗡️', theme: 'storm',  kind: 'reveal',
               text: '+6 támadás ebben a körben.' },
  weaken:    { name: 'Gyengítés',      cost: 3,  glyph: '🥀', theme: 'shadow', kind: 'reveal',
               text: 'Az ellenfél legnagyobb támadó kockája elvész.' },
  freeze:    { name: 'Fagyasztás',     cost: 4,  glyph: '❄️', theme: 'ice',    kind: 'reveal',
               text: 'Az ellenfél támadása a felére csökken (lefelé kerekítve).' },
  pierce:    { name: 'Áttörés',        cost: 3,  glyph: '🏹', theme: 'blood',  kind: 'reveal',
               text: 'A támadásodat nem csökkenti az ellenfél védekezése.' },
  barrier:   { name: 'Varázsbura',     cost: 6,  glyph: '🔮', theme: 'arcane', kind: 'reveal',
               text: 'Ebben a körben nem sebez meg az ellenfél támadása.' },
  mirror:    { name: 'Tükörpajzs',     cost: 3,  glyph: '🪞', theme: 'ice',    kind: 'reveal',
               text: 'A téged ért támadási sebzés felét az ellenfél is megkapja.' },
  vampire:   { name: 'Vámpírharapás',  cost: 2,  glyph: '🦇', theme: 'blood',  kind: 'reveal',
               text: 'Az általad okozott támadási sebzés felét visszagyógyítod.' },
  poison:    { name: 'Méreg',          cost: 5,  glyph: '🐍', theme: 'poison', kind: 'reveal',
               text: 'Az ellenfél a következő 3 kör elején 2 sebzést kap.' },
  cleanse:   { name: 'Átoktörés',      cost: 1,  glyph: '🕊️', theme: 'holy',   kind: 'reveal',
               text: 'Az ellenfél Átkáról 2 kocka lekerül, és visszakerül a dobásába.' },
  wisdom:    { name: 'Bölcsesség',     cost: 1,  glyph: '📜', theme: 'gold',   kind: 'reveal',
               text: 'Húzz 2 lapot a kör végén.' },
  counter:   { name: 'Ellenvarázs',    cost: 4,  glyph: '🚫', theme: 'arcane', kind: 'reveal',
               text: 'Az ellenfél legdrágább, felfedéskor ható lapja hatástalan.' },

  // ---- 3. bővítés ----
  forge:     { name: 'Kockakovács',    cost: 1,  glyph: '🔨', theme: 'earth',  kind: 'target',
               text: 'Egy kockád értéke +1 (legfeljebb 6). Nem lehet a mana sorban.' },
  harmony:   { name: 'Harmónia',       cost: 3,  glyph: '🎵', theme: 'holy',   kind: 'reveal',
               text: 'A sorbónuszaid duplázódnak ebben a körben (a mana sornál a többlet a kör végén jár).' },
  discord:   { name: 'Széthúzás',      cost: 2,  glyph: '🌪️', theme: 'storm',  kind: 'reveal',
               text: 'Az ellenfél támadás és védekezés sorának bónuszai elvesznek ebben a körben.' },
  bloodpact: { name: 'Vérpakt',        cost: 0,  glyph: '🩸', theme: 'blood',  kind: 'instant',
               text: 'Azonnal +4 mana erre a körre. A felfedéskor 3 életpontot veszítesz.' },
  vision:    { name: 'Látomás',        cost: 1,  glyph: '👁️', theme: 'arcane', kind: 'instant',
               text: 'Megláthatod, mit dobott az ellenfél ebben a körben (csak a kockák értékét).' },
  capsule:   { name: 'Időkapszula',    cost: 2,  glyph: '⏳', theme: 'gold',   kind: 'instant',
               text: 'Ebben a körben 1 helyett 3 kockát vihetsz át a következő körre.' },
  second:    { name: 'Második esély',  cost: 2,  glyph: '🎲', theme: 'nature', kind: 'instant',
               text: 'A tálcádon lévő (még le nem tett) összes kockádat újradobod.' },
  seal:      { name: 'Pecsét',         cost: 1,  glyph: '🔒', theme: 'shadow', kind: 'reveal',
               text: 'Az ellenfél ebben a körben átvitelre félretett kockái elvesznek.' },
  manarune:  { name: 'Manarúna',       cost: 3,  glyph: '💠', theme: 'mana',   kind: 'reveal',
               text: 'A következő körtől minden kör elején +1 manát kapsz. Halmozódik.' },
  split:     { name: 'Hasítás',        cost: 2,  glyph: '✂️', theme: 'ice',    kind: 'target',
               text: 'Egy legalább 2-es kockádat két kockára vágod, az összegük az eredeti érték. Nem lehet a mana sorban.' },
};
const CARD_TYPES = Object.keys(CARDS);

// ---- Kártyaképek (SVG) ----

const THEMES = {
  fire:   ['#ff7a3d', '#5a1408'],
  ice:    ['#8be0ff', '#0b3352'],
  nature: ['#7be495', '#10361f'],
  arcane: ['#c49bff', '#24124a'],
  shadow: ['#a77bff', '#0d0718'],
  holy:   ['#ffd98a', '#4a3208'],
  blood:  ['#ff6b7a', '#3d0a12'],
  earth:  ['#e0b07a', '#33220f'],
  storm:  ['#9ad0ff', '#14204a'],
  mana:   ['#63b3ed', '#0a2547'],
  gold:   ['#f6d365', '#3d2c05'],
  poison: ['#a3e635', '#1f1235'],
};

function seededRandom(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const artCache = {};
function cardArt(type) {
  if (artCache[type]) return artCache[type];
  const c = CARDS[type];
  const [hi, lo] = THEMES[c.theme];
  const rnd = seededRandom(type);
  const cx = 50, cy = 31;

  // Hexagram a varázskörben
  const tri = off => [0, 1, 2].map(k => {
    const a = off + k * (Math.PI * 2 / 3);
    return `${(cx + 17 * Math.cos(a)).toFixed(1)},${(cy + 17 * Math.sin(a)).toFixed(1)}`;
  }).join(' ');

  const rays = Array.from({ length: 12 }, (_, k) => {
    const a = k * Math.PI / 6 + rnd() * 0.2;
    return `<line x1="${cx}" y1="${cy}" x2="${(cx + 70 * Math.cos(a)).toFixed(1)}" y2="${(cy + 70 * Math.sin(a)).toFixed(1)}"/>`;
  }).join('');

  const sparkles = Array.from({ length: 9 }, () => {
    const x = (rnd() * 100).toFixed(1), y = (rnd() * 60).toFixed(1), s = (0.6 + rnd() * 1.6).toFixed(2);
    return `<path transform="translate(${x} ${y}) scale(${s})" d="M0,-2 L0.5,-0.5 L2,0 L0.5,0.5 L0,2 L-0.5,0.5 L-2,0 L-0.5,-0.5 Z"/>`;
  }).join('');

  return (artCache[type] = `<svg class="art-svg" viewBox="0 0 100 60" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <radialGradient id="bg-${type}" cx="50%" cy="52%" r="75%">
        <stop offset="0" stop-color="${hi}" stop-opacity=".95"/>
        <stop offset=".4" stop-color="${lo}"/>
        <stop offset="1" stop-color="#06030d"/>
      </radialGradient>
      <filter id="glow-${type}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
    </defs>
    <rect width="100" height="60" fill="url(#bg-${type})"/>
    <g stroke="${hi}" stroke-width=".4" opacity=".22">${rays}</g>
    <g fill="none" stroke="${hi}" opacity=".55">
      <circle cx="${cx}" cy="${cy}" r="23" stroke-width=".6" stroke-dasharray="1.6 1.2"/>
      <circle cx="${cx}" cy="${cy}" r="19.5" stroke-width=".35"/>
      <polygon points="${tri(-Math.PI / 2)}" stroke-width=".4"/>
      <polygon points="${tri(Math.PI / 2)}" stroke-width=".4"/>
    </g>
    <circle cx="${cx}" cy="${cy}" r="16" fill="${hi}" opacity=".6" filter="url(#glow-${type})"/>
    <g fill="#fff" opacity=".85">${sparkles}</g>
    <text x="${cx}" y="${cy + 1}" text-anchor="middle" dominant-baseline="central" font-size="32"
      font-family="'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif">${c.glyph}</text>
  </svg>`);
}
