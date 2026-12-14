'use strict';

// ---- Számértékek (egy helyen, hogy könnyű legyen hangolni) ----
const NUM = {
  hp: 100,          // kezdő életpont
  fullRow: 6,      // teli sor bónusza
  sameRow: 6,      // három egyforma kocka egy sorban: még ennyi
  curse: 12,       // Átok: sebzés kockánként, körönként
  bolt: 12,         // Villám
  fireball: 27,     // Tűzgolyó
  heal: 18,         // Gyógyítás
  bloodlust: 30,   // Vérszomj: +támadás
  bloodlustHp: 12,  // Vérszomj: saját életpont-veszteség
  sharpen: 18,      // Élesítés
  stoneskin: 18,    // Kőbőr
  poison: 6,       // Méreg: sebzés körönként (3 körig)
  pactHp: 9,       // Vérpakt: életpont-veszteség
  buyCost: 4,      // Extra húzás: egy plusz lap ára
  carryBonus: 1,   // az átvitt kocka értéke ennyivel nő (legfeljebb 6)
  fightDie: 2,     // a támadó és védekező sor kockái ennyiszeres értéket érnek
  muscle: 4,       // Izomerő: +támadás minden körben
  hide: 4,         // Kemény bőr: +védekezés minden körben
  medic: 5,        // Medikus: gyógyulás átvitt kockánként
  runes: 5,        // Elfeledett rúnák: +sorbónusz
};

// ---- Kártyák ----
// ability: true = képesség: kijátszás után a meccs végéig veled marad
// kind: 'target' = azonnal hat egy kiválasztott kockára (nem lehet a mana sorban)
//       'instant' = azonnal hat
//       'reveal' = a felfedéskor hat
const CARDS = {
  // Eredeti lapok
  reroll:    { name: 'Újradobás',      cost: 2,  glyph: '🔄', theme: 'arcane', kind: 'target',
               text: 'Dobj újra egy kockáddal, ami nincs a mana sorban.' },
  shatter:   { name: 'Rombolás',       cost: 4,  glyph: '💥', theme: 'fire',   kind: 'reveal',
               text: 'Az ellenfél legnagyobb védekező kockája elvész.' },
  shield:    { name: 'Pajzs',          cost: 3,  glyph: '🛡️', theme: 'holy',   kind: 'reveal',
               text: 'A védekezésed megduplázódik ebben a körben.' },
  rage:      { name: 'Düh',            cost: 13,  glyph: '🔥', theme: 'fire',   kind: 'reveal',
               text: 'A támadásod megduplázódik ebben a körben.' },
  curse:     { name: 'Átok',           cost: 9,  glyph: '💀', theme: 'shadow', kind: 'reveal',
               text: `Tegyél rá kockákat. A következő 3 kör elején az ellenfél kockánként ${NUM.curse} sebzést kap, utána a kockák visszatérnek a dobásodba.` },
  extra:     { name: 'Plusz kocka',    cost: 11, glyph: '🎲', theme: 'gold',   kind: 'reveal', ability: true,
               text: 'A következő körtől végleg eggyel több kockával dobsz (legfeljebb 9 kockád lehet).' },

  // Új lapok
  flip:      { name: 'Kockafordítás',  cost: 2,  glyph: '🌗', theme: 'arcane', kind: 'target',
               text: 'Fordítsd a másik oldalára egy kockádat (7 − érték). Nem lehet a mana sorban.' },
  fate:      { name: 'Sorsfordító',    cost: 3,  glyph: '⭐', theme: 'holy',   kind: 'target',
               text: 'Egy kockád 6-os lesz. Nem lehet a mana sorban.' },
  lucky:     { name: 'Szerencsekocka', cost: 3,  glyph: '🍀', theme: 'nature', kind: 'instant',
               text: 'Azonnal dobsz egy plusz kockát ebben a körben.' },
  bolt:      { name: 'Villám',         cost: 6,  glyph: '⚡', theme: 'storm',  kind: 'reveal',
               text: `${NUM.bolt} sebzés az ellenfélnek, a védekezés nem csökkenti.` },
  fireball:  { name: 'Tűzgolyó',       cost: 14,  glyph: '☄️', theme: 'fire',   kind: 'reveal',
               text: `${NUM.fireball} sebzés az ellenfélnek, a védekezés nem csökkenti.` },
  heal:      { name: 'Gyógyítás',      cost: 9,  glyph: '💚', theme: 'nature', kind: 'reveal',
               text: `Visszakapsz ${NUM.heal} életpontot (legfeljebb ${NUM.hp}-ig).` },
  bloodlust: { name: 'Vérszomj',       cost: 8,  glyph: '🩸', theme: 'blood',  kind: 'reveal',
               text: `+${NUM.bloodlust} támadás ebben a körben, de ${NUM.bloodlustHp} életpontot veszítesz.` },
  stoneskin: { name: 'Kőbőr',          cost: 4,  glyph: '🪨', theme: 'earth',  kind: 'reveal',
               text: `+${NUM.stoneskin} védekezés ebben a körben.` },
  sharpen:   { name: 'Élesítés',       cost: 8,  glyph: '🗡️', theme: 'storm',  kind: 'reveal',
               text: `+${NUM.sharpen} támadás ebben a körben.` },
  weaken:    { name: 'Gyengítés',      cost: 4,  glyph: '🥀', theme: 'shadow', kind: 'reveal',
               text: 'Az ellenfél legnagyobb támadó kockája elvész.' },
  freeze:    { name: 'Fagyasztás',     cost: 5,  glyph: '❄️', theme: 'ice',    kind: 'reveal',
               text: 'Az ellenfél támadása a felére csökken (lefelé kerekítve).' },
  pierce:    { name: 'Áttörés',        cost: 5,  glyph: '🏹', theme: 'blood',  kind: 'reveal',
               text: 'A támadásodat nem csökkenti az ellenfél védekezése.' },
  barrier:   { name: 'Varázsbura',     cost: 8,  glyph: '🔮', theme: 'arcane', kind: 'reveal',
               text: 'Ebben a körben nem sebez meg az ellenfél támadása.' },
  mirror:    { name: 'Tükörpajzs',     cost: 3,  glyph: '🪞', theme: 'ice',    kind: 'reveal',
               text: 'A téged ért támadási sebzés felét az ellenfél is megkapja.' },
  vampire:   { name: 'Vámpírharapás',  cost: 3,  glyph: '🦇', theme: 'blood',  kind: 'reveal',
               text: 'Az általad okozott támadási sebzés felét visszagyógyítod.' },
  poison:    { name: 'Méreg',          cost: 8,  glyph: '🐍', theme: 'poison', kind: 'reveal',
               text: `Az ellenfél a következő 3 kör elején ${NUM.poison} sebzést kap.` },
  cleanse:   { name: 'Átoktörés',      cost: 2,  glyph: '🕊️', theme: 'holy',   kind: 'reveal',
               text: 'Az ellenfél Átkáról 2 kocka lekerül, és visszakerül a dobásába.' },
  wisdom:    { name: 'Bölcsesség',     cost: 4,  glyph: '📜', theme: 'gold',   kind: 'reveal',
               text: 'Húzz 2 lapot a kör végén.' },
  counter:   { name: 'Ellenvarázs',    cost: 6,  glyph: '🚫', theme: 'arcane', kind: 'reveal',
               text: 'Az ellenfél legdrágább, felfedéskor ható lapja hatástalan.' },

  // ---- 3. bővítés ----
  forge:     { name: 'Kockakovács',    cost: 2,  glyph: '🔨', theme: 'earth',  kind: 'target',
               text: 'Egy kockád értéke +1 (legfeljebb 6). Nem lehet a mana sorban.' },
  harmony:   { name: 'Harmónia',       cost: 4,  glyph: '🎵', theme: 'holy',   kind: 'reveal',
               text: 'A sorbónuszaid duplázódnak ebben a körben (a mana sornál a többlet a kör végén jár).' },
  discord:   { name: 'Széthúzás',      cost: 3,  glyph: '🌪️', theme: 'storm',  kind: 'reveal',
               text: 'Az ellenfél támadás és védekezés sorának bónuszai elvesznek ebben a körben.' },
  bloodpact: { name: 'Vérpakt',        cost: 1,  glyph: '🩸', theme: 'blood',  kind: 'instant',
               text: `Azonnal +4 mana erre a körre. A felfedéskor ${NUM.pactHp} életpontot veszítesz.` },
  vision:    { name: 'Látomás',        cost: 3,  glyph: '👁️', theme: 'arcane', kind: 'instant',
               text: 'Megláthatod, mit dobott az ellenfél ebben a körben, és milyen lapok vannak nála (a kezében és amit már kijátszott).' },
  capsule:   { name: 'Időkapszula',    cost: 3,  glyph: '⏳', theme: 'gold',   kind: 'instant',
               text: 'Ebben a körben 1 helyett 3 kockát vihetsz át a következő körre.' },
  second:    { name: 'Második esély',  cost: 2,  glyph: '🎲', theme: 'nature', kind: 'instant',
               text: 'A tálcádon lévő (még le nem tett) összes kockádat újradobod.' },
  seal:      { name: 'Pecsét',         cost: 2,  glyph: '🔒', theme: 'shadow', kind: 'reveal',
               text: 'Az ellenfél ebben a körben átvitelre félretett kockái elvesznek.' },
  manarune:  { name: 'Manarúna',       cost: 4,  glyph: '💠', theme: 'mana',   kind: 'reveal', ability: true,
               text: 'A következő körtől minden kör elején +1 manát kapsz. Halmozódik.' },
  split:     { name: 'Hasítás',        cost: 2,  glyph: '✂️', theme: 'ice',    kind: 'target',
               text: 'Egy legalább 2-es kockádat két kockára vágod, az összegük az eredeti érték. Nem lehet a mana sorban.' },
  empower:   { name: 'Erősítés',       cost: 20, glyph: '💪', theme: 'gold',   kind: 'reveal', ability: true,
               text: 'A következő körtől végleg kettővel több kockával dobsz (legfeljebb 9 kockád lehet).' },

  // Képességek
  muscle:    { name: 'Izomerő',        cost: 6,  glyph: '🦾', theme: 'fire',   kind: 'reveal', ability: true,
               text: `A következő körtől minden körben +${NUM.muscle} támadás. Halmozódik.` },
  hide:      { name: 'Kemény bőr',     cost: 5,  glyph: '🐢', theme: 'earth',  kind: 'reveal', ability: true,
               text: `A következő körtől minden körben +${NUM.hide} védekezés. Halmozódik.` },
  fortune:   { name: 'Szerencse kovácsa', cost: 2, glyph: '🎯', theme: 'nature', kind: 'reveal', ability: true,
               text: 'A következő körtől minden körben egyszer ingyen újradobhatsz egy kockát (nem a mana sorban). A képesség jelzésére kattintva használod.' },
  medic:     { name: 'Medikus',        cost: 10, glyph: '⚕️', theme: 'holy',   kind: 'reveal', ability: true,
               text: `A következő körtől minden átvitt kocka után ${NUM.medic} életpontot gyógyulsz.` },
  runes:     { name: 'Elfeledett rúnák', cost: 10, glyph: '📿', theme: 'arcane', kind: 'reveal', ability: true,
               text: `A következő körtől minden sorbónuszod +${NUM.runes}-tel nagyobb.` },
  buyer:     { name: 'Extra húzás',    cost: 3,  glyph: '🛒', theme: 'gold',   kind: 'reveal', ability: true,
               text: `A következő körtől körönként egyszer ${NUM.buyCost} manáért húzhatsz egy plusz lapot (a kör végén kapod meg). A képesség jelzésére kattintva veszed meg.` },
  combo:     { name: 'Mana kombó',     cost: 2,  glyph: '🔷', theme: 'mana',   kind: 'reveal', ability: true,
               text: 'A következő körtől: ha a mana sorodban 3 egyforma kocka van, a kör végén 2 lapot húzol.' },

  dispel:    { name: 'Feloldás',       cost: 6,  glyph: '🕊️', theme: 'holy',   kind: 'reveal',
               text: 'Az ellenfél egy általad választott képessége elvész (Plusz kocka és Erősítés esetén a kockák is, Manarúnánál a mana). Kijátszáskor választasz.' },
  purify:    { name: 'Tisztítás',      cost: 3,  glyph: '🌿', theme: 'nature', kind: 'reveal',
               text: 'Rólad lekerül minden Átok és Méreg: az Átok kockái visszakerülnek a gazdájukhoz.' },
  wall:      { name: 'Fal',            cost: 6,  glyph: '🧱', theme: 'earth',  kind: 'reveal',
               text: 'Ebben a körben varázslat nem sebez meg: a Villám, a Tűzgolyó és az ellenfél Tükörpajzsa rád hatástalan.' },
  lastbreath:{ name: 'Utolsó lehelet', cost: 4,  glyph: '🌬️', theme: 'storm',  kind: 'reveal',
               text: 'Ha ebben a körben 0-ra esnél, 1 életponttal maradsz.' },
  silence:   { name: 'Némítás',        cost: 4,  glyph: '🤐', theme: 'shadow', kind: 'reveal',
               text: 'A következő körben az ellenfél nem játszhat ki azonnali lapot, és nem vihet át kockát.' },
};
const ABILITY_TYPES = ['muscle', 'hide', 'fortune', 'medic', 'runes', 'buyer', 'combo']; // a neve alatt jelzett képességek
// minden képesség, amit a Feloldás elvehet
const DISPELLABLE = [...ABILITY_TYPES, 'extra', 'empower', 'manarune'];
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
// Fametszet-hatású kép: a lap jele tintával nyomva, pergamen alapon,
// körülötte gravírozott sugarak és varázskör. A téma színe adja a tintát.
function cardArt(type) {
  if (artCache[type]) return artCache[type];
  const c = CARDS[type];
  const [hi, lo] = THEMES[c.theme];
  const rnd = seededRandom(type);
  const cx = 50, cy = 31;
  const PARCH = '#f1e5c6';
  const rgb = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16) / 255);
  const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
  const L = rgb(lo), H = rgb(hi), P = rgb(PARCH);
  // 4 tónus: mély tinta, színes tinta, halvány szín, pergamen
  const tones = [mix(L, [0, 0, 0], 0.25), mix(L, H, 0.45), mix(H, P, 0.55), P];
  const fn = ch => `<feFunc${'RGB'[ch]} type="discrete" tableValues="${tones.map(t => t[ch].toFixed(3)).join(' ')}"/>`;

  const tri = off => [0, 1, 2].map(k => {
    const a = off + k * (Math.PI * 2 / 3);
    return `${(cx + 17 * Math.cos(a)).toFixed(1)},${(cy + 17 * Math.sin(a)).toFixed(1)}`;
  }).join(' ');

  // sűrű, finom sugarak, mint egy rézmetszeten
  const rays = Array.from({ length: 48 }, (_, k) => {
    const a = k * Math.PI / 24 + (rnd() - 0.5) * 0.03;
    const r0 = 24 + rnd() * 2;
    return `<line x1="${(cx + r0 * Math.cos(a)).toFixed(1)}" y1="${(cy + r0 * Math.sin(a)).toFixed(1)}" x2="${(cx + 70 * Math.cos(a)).toFixed(1)}" y2="${(cy + 70 * Math.sin(a)).toFixed(1)}" stroke-width="${(0.18 + rnd() * 0.25).toFixed(2)}"/>`;
  }).join('');

  const stars = Array.from({ length: 6 }, () => {
    const a = rnd() * Math.PI * 2, r = 27 + rnd() * 14;
    const x = (cx + r * Math.cos(a) * 1.4).toFixed(1), y = (cy + r * Math.sin(a) * 0.75).toFixed(1), s = (0.5 + rnd() * 0.8).toFixed(2);
    return `<path transform="translate(${x} ${y}) scale(${s})" d="M0,-2.4 L0.45,-0.45 L2.4,0 L0.45,0.45 L0,2.4 L-0.45,0.45 L-2.4,0 L-0.45,-0.45 Z"/>`;
  }).join('');

  return (artCache[type] = `<svg class="art-svg" viewBox="0 0 100 60" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <radialGradient id="wash-${type}" cx="50%" cy="52%" r="60%">
        <stop offset="0" stop-color="${hi}" stop-opacity=".38"/>
        <stop offset=".55" stop-color="${hi}" stop-opacity=".1"/>
        <stop offset="1" stop-color="${lo}" stop-opacity=".25"/>
      </radialGradient>
      <filter id="ink-${type}" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
        <feColorMatrix type="saturate" values="0"/>
        <feComponentTransfer>${fn(0)}${fn(1)}${fn(2)}</feComponentTransfer>
        <feMorphology operator="erode" radius=".25" in="SourceAlpha" result="a"/>
        <feComposite in2="a" operator="in"/>
      </filter>
    </defs>
    <rect width="100" height="60" fill="${PARCH}"/>
    <rect width="100" height="60" fill="url(#wash-${type})"/>
    <g stroke="${lo}" opacity=".45">${rays}</g>
    <g fill="none" stroke="${lo}" opacity=".7">
      <circle cx="${cx}" cy="${cy}" r="23" stroke-width=".5" stroke-dasharray=".8 1.4"/>
      <circle cx="${cx}" cy="${cy}" r="20.5" stroke-width=".55"/>
      <circle cx="${cx}" cy="${cy}" r="19.6" stroke-width=".25"/>
      <polygon points="${tri(-Math.PI / 2)}" stroke-width=".35"/>
      <polygon points="${tri(Math.PI / 2)}" stroke-width=".35"/>
    </g>
    <circle cx="${cx}" cy="${cy}" r="15.5" fill="${PARCH}" opacity=".85"/>
    <g fill="${lo}" opacity=".75">${stars}</g>
    <text x="${cx}" y="${cy + 1}" text-anchor="middle" dominant-baseline="central" font-size="25" filter="url(#ink-${type})"
      font-family="'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif">${c.glyph}</text>
  </svg>`);
}
