'use strict';
// A lapok definíciója és képei: cards.js
//
// Felépítés:
//  - Motor (G): a teljes játékállapot. Bot elleni játékban és online játékban a házigazdánál fut.
//  - Nézet (V): amit egy játékos láthat (az ellenfél rejtett lépései nélkül). A vendég csak ezt kapja meg.
//  - Munkapéldány (W): a saját kör szerkesztése (kockák, lapok) a "Kör vége" előtt.

// ---- Szabályok ----
const MAX_HP = NUM.hp;
const HPK = MAX_HP / 50;        // a bot életpont-küszöbeinek skálája
const DMGK = NUM.fullRow / 3;    // a bot értékeléseinek sebzés-skálája
const MAX_DICE = 9; // legfeljebb ennyi kocka (az Átkon lévőkkel együtt)
const FULL_ROW_BONUS = NUM.fullRow;  // 3 kocka egy sorban
const SAME_ROW_BONUS = NUM.sameRow;  // ...és mindhárom egyforma
const START_DICE = 5;
const DRAFT_FIRST = 3; // az első körben ennyi lapot kap mindenki
const DRAFT_SIZE = 2;  // utána körönként ennyit
const draftSize = round => (round === 1 ? DRAFT_FIRST : DRAFT_SIZE);
const HAND_LIMIT = 7;
const BOT = 1;

const ROWS = [
  { key: 'mana', label: 'Mana', ico: '💧' },
  { key: 'attack', label: 'Támadás', ico: '⚔' },
  { key: 'defense', label: 'Védekezés', ico: '🛡' },
];
const CURSE_ROW = 3;
const KEEP_ROW = 4;
const MANA_CELLS = [0, 1, 2];
const ATTACK_CELLS = [3, 4, 5];
const DEFENSE_CELLS = [6, 7, 8];

const PIPS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const PEER_PREFIX = 'magicdice-v1-';

// ---- Segédfüggvények ----

let uidSeq = 0;
const rollDie = () => 1 + Math.floor(Math.random() * 6);
const makeCard = type => ({ uid: ++uidSeq, type });
const drawCard = () => makeCard(CARD_TYPES[Math.floor(Math.random() * CARD_TYPES.length)]);
const cost = c => CARDS[c.type].cost;
const kindOf = c => CARDS[c.type].kind;
const cardName = c => CARDS[c.type].name;
const sumCells = (p, cells) => cells.reduce((s, k) => s + (p.slots[k] === null ? 0 : p.dice[p.slots[k]]), 0);
// a támadó és védekező sorban a kockák NUM.fightDie-szoros értéket érnek, a mana sorban egyszereset
const dieMul = r => (r === 0 ? 1 : NUM.fightDie);
const rowSum = (p, r) => sumCells(p, [0, 1, 2].map(c => r * 3 + c)) * dieMul(r);
// Teli sor: +3, ha mindhárom kocka egyforma: még +3
const bonusOf = vals => (vals.length < 3 ? 0 : FULL_ROW_BONUS + (vals.every(v => v === vals[0]) ? SAME_ROW_BONUS : 0));
const rowVals = (p, r) => [0, 1, 2].map(c => p.slots[r * 3 + c]).filter(d => d !== null).map(d => p.dice[d]);
// Képességek (Izomerő, Kemény bőr, ...): hány darab van a játékosnál
const abil = (p, t) => (p.abilities && p.abilities[t]) || 0;
// Sorbónusz az Elfeledett rúnákkal együtt
const bonusWith = (p, vals) => { const b = bonusOf(vals); return b ? b + NUM.runes * abil(p, 'runes') : 0; };
const rowBonus = (p, r) => bonusWith(p, rowVals(p, r));
const rowTotal = (p, r) => rowSum(p, r) + rowBonus(p, r);
const spent = p => p.played.reduce((s, c) => s + cost(c), 0) + (p.buy || 0) * NUM.buyCost;
// Vérpakt: +4 mana azonnal
const pactMana = p => 4 * p.played.filter(c => c.type === 'bloodpact').length;
const available = p => p.mana + rowTotal(p, 0) + pactMana(p) - spent(p);
// Átvihető kockák száma (Időkapszulával 3)
const keepLimit = p => 1 + 2 * p.played.filter(c => c.type === 'capsule').length;
const countPlayed = (p, t) => p.played.filter(c => c.type === t).length;
const hasPlayed = (p, t) => countPlayed(p, t) > 0;
const trayDice = p => p.dice.map((_, i) => i).filter(i => !p.slots.includes(i) && !p.curseDice.includes(i) && !(p.keep || []).includes(i));
const onMana = (p, d) => MANA_CELLS.includes(p.slots.indexOf(d));
const clone = o => JSON.parse(JSON.stringify(o));

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function locate(p, d) {
  const s = p.slots.indexOf(d);
  if (s !== -1) return s;
  if (p.curseDice.includes(d)) return 'curse';
  if ((p.keep || []).includes(d)) return 'keep';
  return 'tray';
}

// Azonnali lapok hatása
function applyInstant(p, card) {
  if (card.type === 'lucky') p.dice.push(rollDie());
  if (card.type === 'second') trayDice(p).forEach(d => { p.dice[d] = rollDie(); });
}
function applyTarget(p, type, die) {
  const old = p.dice[die];
  if (type === 'reroll') p.dice[die] = rollDie();
  else if (type === 'flip') p.dice[die] = 7 - old;
  else if (type === 'fate') p.dice[die] = 6;
  else if (type === 'forge') p.dice[die] = Math.min(6, old + 1);
  else if (type === 'split' && old >= 2) { p.dice[die] = Math.ceil(old / 2); p.dice.push(Math.floor(old / 2)); }
  return old;
}

// =====================================================================
// MOTOR
// =====================================================================

function newPlayer(name) {
  return {
    name,
    hp: MAX_HP,
    mana: 0,
    diceCount: START_DICE,
    abilities: {},  // megszerzett képességek: típus → darab
    curse: 0,       // az Átkon lévő kockák száma összesen
    curses: [],     // Átkok: { n: kockák, left: hátralévő körök }
    poison: 0,
    hand: [],
    played: [],
    dice: [],
    slots: Array(9).fill(null),
    curseDice: [],
    keep: [],       // ebben a körben átvitelre félretett kockák
    carry: [],      // a következő körre átvitt kockák értéke
    carried: [],    // a dobásban az átvitt kockák indexe
    rune: 0,        // Manarúna: ennyi mana jár minden kör elején
    prePlayed: [],  // Látomás: már a lépés leadása előtt kijátszott lap
    peek: false,    // Látomás: látja az ellenfél dobását
  };
}

function createGame(names) {
  const G = {
    gameId: Math.random().toString(36).slice(2, 10),
    round: 1,
    phase: 'draft', // draft -> [discard] -> place -> reveal -> ... | over
    players: names.map(newPlayer),
    draft: null,
    submitted: [false, false],
    ready: [false, false],
    last: null,
    log: [],
    winner: null,
    rollId: 0,
    events: [],
    eventSeq: 0,
  };
  startRound(G);
  return G;
}

function addEvent(G, player, amount) {
  G.events.push({ id: ++G.eventSeq, player, amount });
  if (G.events.length > 12) G.events.shift();
}

// Átok: ennyi sebzés kockánként, minden kör elején, ennyi körön át; utána a kockák visszatérnek
const CURSE_DMG = NUM.curse;
const CURSE_ROUNDS = 3;
const FATIGUE_ROUND = 10; // ettől a körtől fáradtság: 1, 2, 3, ... HP körönként
const fatigueDmg = round => Math.max(0, round - FATIGUE_ROUND + 1);
const syncCurse = p => { p.curse = p.curses.reduce((s, c) => s + c.n, 0); };

function startRound(G) {
  const P = G.players;
  const hits = [0, 0];
  P.forEach((p, i) => {
    if (!p.curse) return;
    const o = P[1 - i];
    const dmg = CURSE_DMG * p.curse;
    setHp(o, o.hp - dmg);
    hits[1 - i] += dmg;
    G.log.unshift(`${G.round}. kör eleje: ${p.name} Átka → ${o.name} −${dmg} (${o.hp})`);
    // lejárt Átkok kockái visszatérnek
    let back = 0;
    p.curses.forEach(c => { c.left--; if (c.left <= 0) back += c.n; });
    p.curses = p.curses.filter(c => c.left > 0);
    syncCurse(p);
    if (back) {
      p.diceCount += back;
      G.log.unshift(`${G.round}. kör eleje: ${p.name} Átkáról ${back} kocka visszatért`);
    }
  });
  P.forEach((p, i) => {
    if (p.poison <= 0) return;
    setHp(p, p.hp - NUM.poison);
    p.poison--;
    hits[i] += NUM.poison;
    G.log.unshift(`${G.round}. kör eleje: Méreg → ${p.name} −${NUM.poison} (${p.hp})`);
  });
  P.forEach(p => {
    if (!p.rune) return;
    p.mana += p.rune;
    G.log.unshift(`${G.round}. kör eleje: Manarúna → ${p.name} +${p.rune} mana`);
  });
  // Fáradtság: a FATIGUE_ROUND. körtől mindkét játékos egyre többet veszít
  const tired = fatigueDmg(G.round);
  if (tired) P.forEach((p, i) => {
    setHp(p, p.hp - tired);
    hits[i] += tired;
    G.log.unshift(`${G.round}. kör eleje: Fáradtság → ${p.name} −${tired} (${p.hp})`);
  });
  hits.forEach((h, i) => h && addEvent(G, i, -h));
  if (checkOver(G)) return;
  startDraft(G);
}

// Életpont beállítása 0 és MAX_HP közé; 0 alatt megjegyzi, mennyire ment mínuszba
function setHp(p, v) {
  if (v <= 0) p.under = v;
  p.hp = Math.max(0, Math.min(MAX_HP, v));
}

function checkOver(G) {
  const [a, b] = G.players;
  if (a.hp > 0 && b.hp > 0) return false;
  G.phase = 'over';
  G.ready = [false, false];
  G.tiebreak = false;
  if (a.hp === 0 && b.hp === 0) {
    // mindketten elestek: az nyer, akinek több életpontja maradt (kevésbé ment mínuszba)
    const ua = a.under || 0, ub = b.under || 0;
    G.winner = ua === ub ? 'draw' : ua > ub ? 0 : 1;
    G.tiebreak = G.winner !== 'draw';
  } else G.winner = a.hp === 0 ? 1 : 0;
  return true;
}

// Draft: egy körben minden lapfajtából csak egy kerül a két csomagba
function startDraft(G) {
  const n = draftSize(G.round);
  const types = shuffle([...CARD_TYPES]).slice(0, n * 2);
  G.draft = {
    packs: [types.slice(0, n).map(makeCard), types.slice(n).map(makeCard)],
    size: n,
    pick: 1,
    choice: [null, null],
  };
  G.phase = 'draft';
}

// Mindkét játékos választ, majd a csomagok helyet cserélnek
function draftPick(G, i, uid) {
  const d = G.draft;
  if (G.phase !== 'draft' || !d || d.choice[i] !== null) return;
  if (!d.packs[i].some(c => c.uid === uid)) return;
  d.choice[i] = uid;
  if (d.choice.includes(null)) return;

  [0, 1].forEach(k => {
    const idx = d.packs[k].findIndex(c => c.uid === d.choice[k]);
    G.players[k].hand.push(d.packs[k].splice(idx, 1)[0]);
  });
  d.packs.reverse();
  d.pick++;
  d.choice = [null, null];

  if (d.packs[0].length === 1) {
    [0, 1].forEach(k => G.players[k].hand.push(d.packs[k].pop()));
    G.draft = null;
    if (G.players.some(p => p.hand.length > HAND_LIMIT)) G.phase = 'discard';
    else rollAll(G);
  }
}

function discardCard(G, i, uid) {
  if (G.phase !== 'discard') return;
  const p = G.players[i];
  if (p.hand.length <= HAND_LIMIT) return;
  const idx = p.hand.findIndex(c => c.uid === uid);
  if (idx < 0) return;
  p.hand.splice(idx, 1);
  G.log.unshift(`${G.round}. kör: ${p.name} eldobott egy lapot`);
  if (G.players.every(q => q.hand.length <= HAND_LIMIT)) rollAll(G);
}

function rollAll(G) {
  for (const p of G.players) {
    p.dice = Array.from({ length: p.diceCount }, rollDie);
    p.carried = [];
    for (const v of p.carry || []) {
      p.dice.push(Math.min(6, v + NUM.carryBonus)); // az átvitt kocka +1 értéket kap
      p.carried.push(p.dice.length - 1);
    }
    p.carry = [];
    p.prePlayed = [];
    p.peek = false;
    p.slots = Array(9).fill(null);
    p.curseDice = [];
    p.keep = [];
    p.played = [];
    p.buy = 0;
  }
  G.submitted = [false, false];
  G.phase = 'place';
  G.rollId++;
}

// Látomás: a lap azonnal kijátszódik, és a játékos látja az ellenfél dobását
function peekCard(G, i, uid) {
  if (G.phase !== 'place' || G.submitted[i]) return;
  const p = G.players[i];
  const idx = p.hand.findIndex(c => c.uid === uid && c.type === 'vision');
  if (idx < 0 || p.muted) return;
  p.prePlayed.push({ ...p.hand.splice(idx, 1)[0], locked: true });
  p.peek = true;
}

// Egy játékos leadja a körét: { dice, slots, curseDice, played: [uid] }
function submitTurn(G, i, turn) {
  if (G.phase !== 'place' || G.submitted[i]) return 'Most nem adhatsz le lépést.';
  const p = G.players[i];
  if (!turn || !Array.isArray(turn.played) || !Array.isArray(turn.dice) ||
      !Array.isArray(turn.slots) || !Array.isArray(turn.curseDice)) return 'Hibás lépés.';

  const cards = [...p.prePlayed]; // a Látomás már ki van játszva
  for (const uid of turn.played) {
    if (cards.some(c => c.uid === uid)) continue;
    const c = p.hand.find(h => h.uid === uid);
    if (!c) return 'Ismeretlen lap.';
    cards.push(c);
  }
  const n = p.dice.length + cards.filter(c => c.type === 'lucky').length;
  const nMax = n + cards.filter(c => c.type === 'split').length;
  if (turn.dice.length < n || turn.dice.length > nMax || !turn.dice.every(v => Number.isInteger(v) && v >= 1 && v <= 6)) return 'Hibás kockák.';
  if (turn.slots.length !== 9) return 'Hibás elhelyezés.';
  const keep = Array.isArray(turn.keep) ? turn.keep : [];
  if (keep.length > keepLimit({ played: cards })) return 'Túl sok átvitt kocka.';
  const used = new Set();
  for (const d of [...turn.slots.filter(x => x !== null), ...turn.curseDice, ...keep]) {
    if (!Number.isInteger(d) || d < 0 || d >= turn.dice.length || used.has(d)) return 'Hibás elhelyezés.';
    used.add(d);
  }
  if (turn.curseDice.length && !cards.some(c => c.type === 'curse')) return 'Átok nélkül nem tehetsz kockát az Átokra.';
  if (turn.curseDice.length > turn.dice.length - 1) return 'Legalább egy kockának a dobásodban kell maradnia.';
  if (p.muted && cards.some(c => kindOf(c) !== 'reveal')) return 'Némítás alatt nem játszhatsz ki azonnali lapot.';
  if (p.muted && keep.length) return 'Némítás alatt nem vihetsz át kockát.';
  // Feloldás: a kiválasztott képesség
  const picks = turn.dispel && typeof turn.dispel === 'object' ? turn.dispel : {};
  const buy = turn.buy ? 1 : 0;
  if (buy > abil(p, 'buyer')) return 'Nincs Extra húzás képességed.';
  if (available({ mana: p.mana, dice: turn.dice, slots: turn.slots, played: cards, buy }) < 0) return 'Nincs elég manád.';
  p.buy = buy;

  p.dice = [...turn.dice];
  p.slots = [...turn.slots];
  p.curseDice = [...turn.curseDice];
  p.keep = [...keep];
  p.hand = p.hand.filter(c => !cards.includes(c));
  p.played = cards.map(c => ({ ...c, locked: kindOf(c) !== 'reveal', ...(c.type === 'dispel' && DISPELLABLE.includes(picks[c.uid]) ? { pick: picks[c.uid] } : {}) }));
  p.prePlayed = [];
  G.submitted[i] = true;
  if (G.submitted.every(Boolean)) resolve(G);
  return null;
}

// Felfedés és kiértékelés
function resolve(G) {
  const P = G.players;
  const effects = [];
  P.forEach(p => { p.muted = false; }); // az előző körös Némítás lejár

  // 0. Ellenvarázs
  const cancelled = [[], []];
  P.forEach((p, i) => {
    const o = P[1 - i];
    for (let n = countPlayed(p, 'counter'); n > 0; n--) {
      const cand = o.played.filter(c => kindOf(c) === 'reveal' && c.type !== 'counter' && !cancelled[1 - i].includes(c.uid));
      if (!cand.length) break;
      const best = cand.reduce((a, b) => (cost(b) > cost(a) ? b : a));
      cancelled[1 - i].push(best.uid);
      effects.push(`🚫 ${p.name} Ellenvarázsa hatástalanítja: ${o.name} – ${cardName(best)}`);
    }
  });
  const act = (i, t) => P[i].played.filter(c => c.type === t && !cancelled[i].includes(c.uid)).length;

  // 1. Rombolás / Gyengítés
  const destroyed = [[], []];
  const removeLargest = (v, cells) => {
    const o = P[v];
    const cand = cells.map(c => o.slots[c]).filter(d => d !== null && !destroyed[v].includes(d));
    if (cand.length) destroyed[v].push(cand.reduce((a, b) => (o.dice[b] > o.dice[a] ? b : a)));
  };
  P.forEach((p, i) => {
    for (let k = 0; k < act(i, 'shatter'); k++) removeLargest(1 - i, DEFENSE_CELLS);
    for (let k = 0; k < act(i, 'weaken'); k++) removeLargest(1 - i, ATTACK_CELLS);
  });
  const liveVals = (i, cells) => cells.map(c => P[i].slots[c])
    .filter(d => d !== null && !destroyed[i].includes(d)).map(d => P[i].dice[d]);
  // Sorbónusz: Harmónia duplázza, az ellenfél Széthúzása eltörli (támadás, védekezés)
  const harmonyMul = i => 2 ** act(i, 'harmony');
  const fightBonus = (i, cells) => (act(1 - i, 'discord') ? 0 : bonusWith(P[i], liveVals(i, cells)) * harmonyMul(i));
  const liveSum = (i, cells) => liveVals(i, cells).reduce((s, v) => s + v, 0) * NUM.fightDie + fightBonus(i, cells);

  // 2. Támadás / védekezés
  const stats = P.map((p, i) => {
    const rageMul = 2 ** act(i, 'rage');
    const shieldMul = 2 ** act(i, 'shield');
    const attack = (liveSum(i, ATTACK_CELLS) + NUM.sharpen * act(i, 'sharpen') + NUM.bloodlust * act(i, 'bloodlust') + NUM.muscle * abil(p, 'muscle')) * rageMul;
    const defense = (liveSum(i, DEFENSE_CELLS) + NUM.stoneskin * act(i, 'stoneskin') + NUM.hide * abil(p, 'hide')) * shieldMul;
    const manaBonus = rowBonus(p, 0) * harmonyMul(i);
    const bonus = [manaBonus, fightBonus(i, ATTACK_CELLS), fightBonus(i, DEFENSE_CELLS)];
    return { mana: rowSum(p, 0) + manaBonus + pactMana(p), attack, defense, bonus, rageMul, shieldMul, spent: spent(p), frozen: 0, pierce: false };
  });
  P.forEach((p, i) => {
    for (let k = 0; k < act(1 - i, 'freeze'); k++) stats[i].attack = Math.floor(stats[i].attack / 2);
    stats[i].frozen = act(1 - i, 'freeze');
    stats[i].pierce = act(i, 'pierce') > 0;
  });

  // 3. Támadási sebzés (atkDmg[i] = amennyit i kap)
  const atkDmg = [0, 1].map(i => {
    const o = 1 - i;
    const def = stats[o].pierce ? 0 : stats[i].defense;
    let d = Math.max(0, stats[o].attack - def);
    if (d && act(i, 'barrier')) { effects.push(`🔮 ${P[i].name} Varázsburája elnyelt ${d} sebzést`); d = 0; }
    return d;
  });

  // 4. Életpontok
  const delta = [-atkDmg[0], -atkDmg[1]];
  P.forEach((p, i) => {
    const o = P[1 - i];
    if (act(i, 'mirror') && atkDmg[i] && !act(1 - i, 'wall')) {
      const r = Math.floor(atkDmg[i] / 2);
      delta[1 - i] -= r;
      effects.push(`🪞 Tükörpajzs: ${o.name} −${r}`);
    }
    if (act(i, 'vampire') && atkDmg[1 - i]) {
      const h = Math.floor(atkDmg[1 - i] / 2);
      delta[i] += h;
      effects.push(`🦇 Vámpírharapás: ${p.name} +${h}`);
    }
    let direct = NUM.bolt * act(i, 'bolt') + NUM.fireball * act(i, 'fireball');
    // teli (3 kockás) védekező sor a közvetlen sebzés felét kivédi
    const warded = direct && liveVals(1 - i, DEFENSE_CELLS).length === 3;
    if (warded) direct = Math.ceil(direct / 2);
    if (direct && act(1 - i, 'wall')) { effects.push(`🧱 Fal: ${o.name} kivédte a varázssebzést (${direct})`); direct = 0; }
    if (direct) { delta[1 - i] -= direct; effects.push(`⚡ Varázssebzés: ${o.name} −${direct}${warded ? ' (a teli védekező sor felét kivédte)' : ''}`); }
    if (act(i, 'bloodlust')) { delta[i] -= NUM.bloodlustHp * act(i, 'bloodlust'); effects.push(`🩸 Vérszomj: ${p.name} −${NUM.bloodlustHp * act(i, 'bloodlust')}`); }
    const pact = countPlayed(p, 'bloodpact');
    if (pact) { delta[i] -= NUM.pactHp * pact; effects.push(`🩸 Vérpakt: ${p.name} −${NUM.pactHp * pact}`); }
    if (act(i, 'heal')) { delta[i] += NUM.heal * act(i, 'heal'); effects.push(`💚 Gyógyítás: ${p.name} +${NUM.heal * act(i, 'heal')}`); }
  });
  P.forEach((p, i) => {
    if (p.hp + delta[i] <= 0 && act(i, 'lastbreath')) {
      delta[i] = 1 - p.hp;
      effects.push(`🌬️ Utolsó lehelet: ${p.name} 1 életponttal talpon maradt`);
    }
    setHp(p, p.hp + delta[i]);
  });

  // 5. Mana
  P.forEach((p, i) => { p.mana = p.mana + stats[i].mana - stats[i].spent; });

  // 6. Tartós hatások
  P.forEach((p, i) => {
    if (act(i, 'curse') && p.curseDice.length) {
      p.curses.push({ n: p.curseDice.length, left: CURSE_ROUNDS });
      syncCurse(p);
      p.diceCount -= p.curseDice.length;
    }
    const want = act(i, 'extra') + 2 * act(i, 'empower');
    if (want) {
      const add = Math.min(want, MAX_DICE - p.diceCount - p.curse);
      p.diceCount += Math.max(0, add);
      if (add < want) effects.push(`🎲 ${p.name} elérte a ${MAX_DICE} kockás maximumot`);
    }
    p.rune += act(i, 'manarune');
    if (act(i, 'manarune')) effects.push(`💠 Manarúna: ${p.name} mostantól körönként +${p.rune} manát kap`);
  });
  P.forEach((p, i) => {
    const o = P[1 - i];
    let removed = 0;
    for (let k = 2 * act(i, 'cleanse'); k > 0 && o.curse > 0; k--) {
      // a legtovább tartó Átokról vesz le
      const c = o.curses.reduce((a, b) => (b.left > a.left ? b : a));
      c.n--; removed++;
      o.curses = o.curses.filter(x => x.n > 0);
      syncCurse(o);
    }
    if (removed) { o.diceCount += removed; effects.push(`🕊️ Átoktörés: ${o.name} Átkáról ${removed} kocka lekerült`); }
    if (act(i, 'purify') && (o.curse > 0 || p.poison > 0)) {
      const back = o.curse;
      o.curses = [];
      syncCurse(o);
      o.diceCount += back;
      p.poison = 0;
      effects.push(`🌿 Tisztítás: ${p.name} megszabadult az Átoktól és a Méregtől${back ? ` (${back} kocka visszakerült: ${o.name})` : ''}`);
    }
    if (act(i, 'poison')) { o.poison += 3 * act(i, 'poison'); effects.push(`🐍 Méreg: ${o.name} a következő körökben sebződik`); }
    for (let k = 0; k < 2 * act(i, 'wisdom'); k++) p.hand.push(drawCard());
    if (act(i, 'wisdom')) effects.push(`📜 Bölcsesség: ${p.name} +${2 * act(i, 'wisdom')} lap`);
    if (p.buy) { p.hand.push(drawCard()); effects.push(`🛒 Extra húzás: ${p.name} +1 lap (${NUM.buyCost} mana)`); }
    const mv = rowVals(p, 0);
    if (abil(p, 'combo') && mv.length === 3 && mv.every(v => v === mv[0])) {
      for (let k = 0; k < 2 * abil(p, 'combo'); k++) p.hand.push(drawCard());
      effects.push(`🔷 Mana kombó: ${p.name} +${2 * abil(p, 'combo')} lap`);
    }
  });

  P.forEach((p, i) => {
    const vals = (p.keep || []).map(d => p.dice[d]).filter(v => v !== undefined);
    if (vals.length && act(1 - i, 'seal')) {
      p.carry = [];
      effects.push(`🔒 Pecsét: ${p.name} átvitt kockái (${vals.join(', ')}) elvesztek`);
      return;
    }
    p.carry = vals;
    if (vals.length) effects.push(`📦 ${p.name} átvisz a következő körre: ${vals.join(', ')}`);
  });

  // Medikus: gyógyulás átvitt kockánként
  P.forEach((p, i) => {
    const heal = NUM.medic * abil(p, 'medic') * p.carry.length;
    if (!heal || p.hp <= 0) return;
    const before = p.hp;
    p.hp = Math.min(MAX_HP, p.hp + heal);
    delta[i] += p.hp - before;
    if (p.hp > before) effects.push(`⚕️ Medikus: ${p.name} +${p.hp - before} (${p.carry.length} átvitt kocka)`);
  });

  // Új képességek: a következő körtől hatnak
  P.forEach((p, i) => {
    for (const t of DISPELLABLE) {
      const n = act(i, t);
      if (!n) continue;
      p.abilities = { ...p.abilities, [t]: abil(p, t) + n };
      effects.push(`✨ ${p.name} új képessége: ${CARDS[t].name}${p.abilities[t] > 1 ? ` (×${p.abilities[t]})` : ''}`);
    }
  });

  // Feloldás: az ellenfél legdrágább képessége elvész
  P.forEach((p, i) => {
    const o = P[1 - i];
    for (const card of p.played.filter(c => c.type === 'dispel' && !cancelled[i].includes(c.uid))) {
      const owned = DISPELLABLE.filter(t => abil(o, t) > 0);
      if (!owned.length) { effects.push(`🕊️ Feloldás: ${o.name} nem rendelkezik képességgel`); break; }
      // a kijátszó választása; ha az már nincs meg, a legdrágább
      const t = owned.includes(card.pick) ? card.pick : owned.reduce((a, b) => (CARDS[b].cost > CARDS[a].cost ? b : a));
      o.abilities = { ...o.abilities, [t]: abil(o, t) - 1 };
      if (t === 'extra') o.diceCount = Math.max(1, o.diceCount - 1);
      if (t === 'empower') o.diceCount = Math.max(1, o.diceCount - 2);
      if (t === 'manarune') o.rune = Math.max(0, o.rune - 1);
      effects.push(`🕊️ Feloldás: ${o.name} elveszítette ezt a képességét: ${CARDS[t].name}`);
    }
  });

  P.forEach((p, i) => { if (act(i, 'silence')) { P[1 - i].muted = true; effects.push(`🤐 Némítás: ${P[1 - i].name} a következő körben nem játszhat ki azonnali lapot és nem vihet át kockát`); } });

  G.last = { stats, atkDmg, delta, destroyed, cancelled, effects };
  const cardsTxt = p => (p.played.length ? ` [${p.played.map(cardName).join(', ')}]` : '');
  G.log.unshift(
    `${G.round}. kör: ${P[0].name} ${fmt(delta[0])} (${P[0].hp})${cardsTxt(P[0])}, ` +
    `${P[1].name} ${fmt(delta[1])} (${P[1].hp})${cardsTxt(P[1])}`
  );
  if (G.log.length > 60) G.log.length = 60;
  delta.forEach((d, i) => d && addEvent(G, i, d));
  G.ready = [false, false];
  if (!checkOver(G)) G.phase = 'reveal';
}

const fmt = n => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');

function readyNext(G, i) {
  if (G.phase !== 'reveal' && G.phase !== 'over') return;
  G.ready[i] = true;
  if (!G.ready.every(Boolean)) return;
  if (G.phase === 'over') {
    const fresh = createGame(G.players.map(p => p.name));
    fresh.eventSeq = G.eventSeq;
    for (const k of Object.keys(G)) delete G[k];
    Object.assign(G, fresh);
    return;
  }
  G.round++;
  for (const p of G.players) {
    p.dice = [];
    p.slots = Array(9).fill(null);
    p.curseDice = [];
    p.keep = [];
    p.carried = [];
    p.played = [];
    p.buy = 0;
  }
  G.last = null;
  startRound(G);
}

function renamePlayer(G, i, name) {
  const n = String(name || '').trim().slice(0, 20);
  if (n) G.players[i].name = n;
}

// Amit az i. játékos láthat
function viewFor(G, i) {
  const hidden = ['draft', 'discard', 'place'].includes(G.phase);
  const players = G.players.map((p, k) => {
    const base = { name: p.name, hp: p.hp, mana: p.mana, diceCount: p.diceCount, curse: p.curse, curseLeft: p.curses.reduce((m, c) => Math.max(m, c.left), 0), poison: p.poison, carried: p.carried, rune: p.rune, abilities: p.abilities || {}, muted: !!p.muted };
    if (k === i) {
      const played = G.phase === 'place' && !G.submitted[k] ? [...p.prePlayed, ...p.played] : p.played;
      return { ...base, hand: p.hand, handCount: p.hand.length, dice: p.dice, slots: p.slots, curseDice: p.curseDice, played, keep: p.keep, carry: p.carry };
    }
    if (hidden) {
      return {
        ...base, hand: null, handCount: p.hand.length + p.played.length + p.prePlayed.length,
        dice: [], diceHidden: p.dice.length, slots: Array(9).fill(null), curseDice: [], played: [], keep: [], carry: [],
        // Látomás: a néző látja ennek a játékosnak a dobását
        peekDice: G.phase === 'place' && G.players[i].peek ? [...p.dice] : null,
        peekCards: G.phase === 'place' && G.players[i].peek ? [...p.prePlayed, ...p.played, ...p.hand] : null,
      };
    }
    return { ...base, hand: null, handCount: p.hand.length, dice: p.dice, slots: p.slots, curseDice: p.curseDice, played: p.played, keep: p.keep, carry: p.carry };
  });
  const d = G.draft;
  return clone({
    me: i,
    gameId: G.gameId,
    round: G.round,
    phase: G.phase,
    players,
    draft: d ? { pack: d.packs[i], pick: d.pick, size: d.size, chosen: d.choice[i], oppChosen: d.choice[1 - i] !== null } : null,
    submitted: G.submitted,
    ready: G.ready,
    last: G.last,
    log: G.log,
    winner: G.winner,
    tiebreak: !!G.tiebreak,
    rollId: G.rollId,
    events: G.events,
  });
}

// =====================================================================
// BOT
// =====================================================================

function botCardValue(bot, card) {
  const v = {
    extra: bot.diceCount < 7 ? 7 : 1, empower: bot.diceCount < 7 ? 8 : 1,
    muscle: 5, hide: 4.5, fortune: 4, medic: 4, runes: 4.5, buyer: 4, combo: 3, dispel: 3.5, purify: 2.5, wall: 3, lastbreath: 2.5, silence: 3, curse: 5, fireball: 5.5, barrier: 4, pierce: 4.5, rage: 4.5,
    shield: 2.5, freeze: 4, counter: 3.5, vampire: 3.5, mirror: 3, poison: 4, bolt: 4, fate: 4,
    lucky: 4, heal: 3.5, sharpen: 3.5, stoneskin: 3, bloodlust: 3, shatter: 3, weaken: 3,
    cleanse: 2, wisdom: 2.5, flip: 2.5, reroll: 2,
    forge: 2.5, harmony: 3, discord: 3, bloodpact: 2.5, vision: 0.5, capsule: 0.5, second: 1, seal: 1.5, manarune: 4, split: 1,
  };
  return v[card.type] ?? 3;
}

function botChooseCard(bot, pack) {
  let best = 0, bestScore = -Infinity;
  pack.forEach((c, i) => {
    const s = botCardValue(bot, c) + Math.random() * 2.5;
    if (s > bestScore) { bestScore = s; best = i; }
  });
  return pack[best];
}

function botWorstCard(bot) {
  return bot.hand.reduce((w, c) => (botCardValue(bot, c) < botCardValue(bot, w) ? c : w));
}

// Kockák elhelyezése: queue[k] = a k. legnagyobb kocka sora (0 mana, 1 támadás, 2 védekezés, -1 tálca)
function botPlace(bot, queue) {
  const order = bot.dice.map((_, i) => i).sort((x, y) => bot.dice[y] - bot.dice[x]);
  const used = [0, 0, 0];
  queue.forEach((row, k) => { if (row >= 0 && k < order.length && used[row] < 3) bot.slots[row * 3 + used[row]++] = order[k]; });
}

// Az egyszerű bot elosztása (ezt használja ellenfél-modellként is)
function botDefaultQueue(bot, opp) {
  const n = bot.dice.length;
  const wanted = [...bot.hand].sort((x, y) => botCardValue(bot, y) - botCardValue(bot, x))
    .slice(0, 2).reduce((s, c) => s + cost(c), 0);
  const need = wanted - bot.mana;
  let m = need > 5 ? 2 : need > 0 ? 1 : (Math.random() < 0.25 ? 1 : 0);
  const rest = n - m;
  let a, d;
  if (bot.hp <= opp.hp - 8 * HPK) { d = Math.min(3, Math.ceil(rest / 2)); a = Math.min(3, rest - d); }
  else { a = Math.min(3, Math.ceil(rest / 2)); d = Math.min(3, rest - a); }
  if (rest === 3 && Math.random() < 0.5) { if (a >= d) { a = 3; d = 0; } else { d = 3; a = 0; } }
  let left = n - m - a - d;
  while (left > 0 && m < 3) { m++; left--; }
  const fight = [];
  while (a || d) { if (a) { fight.push(1); a--; } if (d) { fight.push(2); d--; } }
  const manaQ = Array(m).fill(0);
  return need > 3 ? [...manaQ, ...fight] : [...fight, ...manaQ];
}

// Lapok kijátszása. policy: 'wants' (szabályok szerint), 'all', 'random' (mask szerint), 'none'
function botPlayCards(bot, opp, policy = 'wants', mask = {}) {
  const n = bot.dice.length;
  let avail = bot.mana + rowTotal(bot, 0);
  const fightDice = () => [...ATTACK_CELLS, ...DEFENSE_CELLS].map(c => bot.slots[c]).filter(x => x !== null);
  const weakest = () => {
    const f = fightDice();
    return f.length ? f.reduce((x, y) => (bot.dice[y] < bot.dice[x] ? y : x)) : null;
  };
  const atk = () => rowTotal(bot, 1);
  const def = () => rowTotal(bot, 2);

  const wants = {
    reroll: () => { const w = weakest(); return w !== null && bot.dice[w] <= 2; },
    flip: () => { const w = weakest(); return w !== null && bot.dice[w] <= 2; },
    fate: () => { const w = weakest(); return w !== null && bot.dice[w] <= 3; },
    extra: () => bot.diceCount + bot.curse < MAX_DICE,
    empower: () => bot.diceCount + bot.curse < MAX_DICE - 1,
    muscle: () => true, hide: () => true, fortune: () => true, medic: () => true, runes: () => true,
    buyer: () => true, combo: () => true, dispel: () => DISPELLABLE.some(t => abil(opp, t) > 0),
    purify: () => opp.curse > 0 || bot.poison > 0, wall: () => bot.hp <= 40 * HPK && Math.random() < 0.6,
    lastbreath: () => bot.hp <= 30 * HPK, silence: () => Math.random() < 0.6,
    curse: () => n >= 5,
    rage: () => atk() >= 6,
    shield: () => def() >= 9,
    sharpen: () => atk() > 0,
    stoneskin: () => def() > 0 || bot.hp < 25 * HPK,
    bloodlust: () => bot.hp > 15 * HPK && atk() >= 4,
    heal: () => bot.hp <= MAX_HP - NUM.heal,
    barrier: () => bot.hp <= 28 * HPK,
    mirror: () => bot.hp <= 36 * HPK,
    vampire: () => atk() >= 6,
    cleanse: () => opp.curse > 0,
    pierce: () => atk() >= 6,
    counter: () => Math.random() < 0.7,
    forge: () => { const w = weakest(); return w !== null && bot.dice[w] <= 5; },
    harmony: () => [0, 1, 2].some(r => rowBonus(bot, r) > 0),
    discord: () => Math.random() < 0.6,
    seal: () => Math.random() < 0.3,
    vision: () => false, capsule: () => false, second: () => false, split: () => false,
    bloodpact: () => false, // külön kezeljük: elsőként, ha van mire költeni
  };

  // Vérpakt: ha van elég életereje és van mire költeni, előbb ezt játssza ki
  const pact = bot.hand.find(c => c.type === 'bloodpact');
  if (policy !== 'none' && pact && !bot.muted && bot.hp > 20 * HPK && bot.hand.some(c => c.type !== 'bloodpact' && cost(c) > avail)) {
    bot.hand.splice(bot.hand.indexOf(pact), 1);
    bot.played.push({ ...pact, locked: true });
    avail += 4;
  }

  const hand = [...bot.hand].sort((x, y) => botCardValue(bot, y) - botCardValue(bot, x));
  for (const card of hand) {
    if (avail < cost(card)) continue;
    if (bot.muted && kindOf(card) !== 'reveal') continue;
    if (policy === 'none') continue;
    if (policy === 'random' && !(mask[card.uid] ?? (mask[card.uid] = Math.random() < 0.5))) continue;
    const want = wants[card.type];
    if (policy !== 'random' && policy !== 'all' && want && !want()) continue;
    if (policy === 'all' && ['vision', 'capsule', 'second', 'bloodpact'].includes(card.type)) continue;
    bot.hand.splice(bot.hand.indexOf(card), 1);
    bot.played.push(card);
    avail -= cost(card);

    if (kindOf(card) === 'target') {
      card.locked = true;
      applyTarget(bot, card.type, weakest());
    } else if (card.type === 'lucky') {
      card.locked = true;
      applyInstant(bot, card);
      const nd = bot.dice.length - 1;
      const free = [...ATTACK_CELLS, ...DEFENSE_CELLS, ...MANA_CELLS].find(k => bot.slots[k] === null);
      if (free !== undefined) bot.slots[free] = nd;
    } else if (card.type === 'curse') {
      const pool = [...fightDice(), ...trayDice(bot)];
      if (pool.length) {
        const low = pool.reduce((x, y) => (bot.dice[y] < bot.dice[x] ? y : x));
        const at = bot.slots.indexOf(low);
        if (at !== -1) bot.slots[at] = null;
        bot.curseDice.push(low);
      }
    }
  }
}

// Extra húzás: ha van rá mana és hely a kézben, vesz egy lapot
function botBuy(bot) {
  bot.buy = 0;
  if (abil(bot, 'buyer') && bot.hand.length < HAND_LIMIT && available(bot) >= NUM.buyCost) bot.buy = 1;
}

// Szerencse kovácsa: a leggyengébb harci kockát újradobja
function botFortune(bot) {
  for (let k = 0; k < abil(bot, 'fortune'); k++) {
    // három egyforma kockás sorból nem dob újra (a bónusz elveszne)
    const sameRow = r => { const v = rowVals(bot, r); return v.length === 3 && v.every(x => x === v[0]); };
    const f = [1, 2].filter(r => !sameRow(r)).flatMap(r => [0, 1, 2].map(k => bot.slots[r * 3 + k])).filter(x => x !== null);
    if (!f.length) return;
    const w = f.reduce((x, y) => (bot.dice[y] < bot.dice[x] ? y : x));
    if (bot.dice[w] <= 3) bot.dice[w] = rollDie();
  }
}

// A tálcán maradt legnagyobb kockát átviszi a következő körre
function botKeep(bot) {
  if (bot.muted) { bot.keep = []; return; }
  const spare = trayDice(bot);
  if (spare.length) bot.keep = [spare.reduce((x, y) => (bot.dice[y] > bot.dice[x] ? y : x))];
  // Medikus: ha nincs szabad kocka, a leggyengébb harci kockát viszi át a gyógyulásért
  else if (abil(bot, 'medic')) {
    const f = [...ATTACK_CELLS, ...DEFENSE_CELLS].filter(c => bot.slots[c] !== null);
    if (f.length) {
      const cell = f.reduce((x, y) => (bot.dice[bot.slots[y]] < bot.dice[bot.slots[x]] ? y : x));
      bot.keep = [bot.slots[cell]];
      bot.slots[cell] = null;
    }
  }
}

// Egyszerű bot (ellenfél-modell)
function botPlan(bot, opp) {
  botPlace(bot, botDefaultQueue(bot, opp));
  botFortune(bot);
  botPlayCards(bot, opp, 'wants');
  botBuy(bot);
  botKeep(bot);
}

// ---------------------------------------------------------------------
// Erős bot: jelölt tervek kipróbálása szimulációval.
// Az ellenfél rejtett kockáit és lapjait nem nézi meg: véletlenszerű becslésekkel számol.
// ---------------------------------------------------------------------
const BOT_CFG = { candidates: 120, samples: 16 };
const BOT_W = { mana: 0.9, manaOver: 0.3, card: 0.5, cardCost: 0.1, die: 7, rune: 2.5, carry: 0.6 };

const clonePlayer = p => JSON.parse(JSON.stringify(p));

// Egy játékos helyzetének értéke (életpontban mérve), o az ellenfele
function botWorth(p, o) {
  const W = { ...BOT_W };
  for (const k of ['mana', 'manaOver', 'card', 'cardCost', 'die', 'rune', 'carry']) W[k] *= DMGK;
  let v = p.hp;
  v += Math.min(p.mana, 12) * W.mana + Math.max(0, p.mana - 12) * W.manaOver;
  v += p.hand.reduce((s, c) => s + W.card + W.cardCost * cost(c), 0);
  v += W.die * (p.diceCount + p.curse - 5);
  v += p.curses.reduce((s, c) => s + c.n * CURSE_DMG * c.left, 0); // még járó Átok-sebzés
  v += NUM.poison * o.poison;                                                // az ellenfélen lévő Méreg
  v += W.rune * p.rune;
  v += 10 * abil(p, 'muscle') + 8 * abil(p, 'hide') + 6 * abil(p, 'fortune') + 8 * abil(p, 'medic') + 10 * abil(p, 'runes') + 6 * abil(p, 'buyer') + 3 * abil(p, 'combo');
  v += (p.carry || []).reduce((s, x) => s + W.carry * x, 0);
  return v;
}

// Véletlen jelölt terv
function botRandomOpt(n) {
  const queue = [];
  const cap = [3, 3, 3];
  const weights = [Math.random(), Math.random() + 0.3, Math.random() + 0.3];
  const total = weights.reduce((x, y) => x + y);
  for (let k = 0; k < n; k++) {
    let r = Math.random() * total, row = 0;
    while (row < 2 && (r -= weights[row]) > 0) row++;
    if (!cap[row]) row = [0, 1, 2].find(x => cap[x]) ?? -1;
    if (row >= 0) cap[row]--;
    queue.push(row);
  }
  // néha a sor elejére a legnagyobbakat a támadásba/védekezésbe rendezi
  if (Math.random() < 0.5) queue.sort((x, y) => (x === 0) - (y === 0));
  const policy = ['wants', 'wants', 'all', 'random', 'random', 'none'][Math.floor(Math.random() * 6)];
  return { queue, policy, mask: {} };
}

function botPlanSmart(G, bi) {
  const bot = G.players[bi], opp = G.players[1 - bi];
  const n = bot.dice.length;
  const opts = [{ queue: botDefaultQueue(bot, opp), policy: 'wants', mask: {} }];
  for (let k = 0; k < BOT_CFG.candidates; k++) opts.push(botRandomOpt(n));

  // az ellenfél lehetséges lépései (rejtett adatok nélkül)
  const samples = [];
  for (let s = 0; s < BOT_CFG.samples; s++) {
    const o = clonePlayer(opp);
    const carried = o.carried || [];
    o.dice = o.dice.map((v, i) => (carried.includes(i) ? v : rollDie()));
    o.hand = Array.from({ length: opp.hand.length + (opp.prePlayed || []).length }, drawCard);
    o.prePlayed = [];
    o.slots = Array(9).fill(null); o.played = []; o.curseDice = []; o.keep = [];
    botPlan(o, bot);
    samples.push(o);
  }

  let best = null, bestScore = -Infinity;
  for (const opt of opts) {
    const b = clonePlayer(bot);
    botPlace(b, opt.queue);
    botFortune(b);
    botPlayCards(b, opp, opt.policy, opt.mask);
    botBuy(b);
    botKeep(b);
    if (spent(b) > b.mana + rowTotal(b, 0) + pactMana(b)) continue;
    let score = 0;
    for (const o of samples) {
      const P = bi === 0 ? [clonePlayer(b), clonePlayer(o)] : [clonePlayer(o), clonePlayer(b)];
      const g = { round: G.round, phase: 'place', players: P, log: [], events: [], eventSeq: 0, ready: [true, true], submitted: [true, true], winner: null };
      resolve(g);
      const me = P[bi], op = P[1 - bi];
      if (g.phase === 'over') score += g.winner === bi ? 1000 : g.winner === 'draw' ? 0 : -1000;
      score += botWorth(me, op) - botWorth(op, me);
    }
    if (score > bestScore) { bestScore = score; best = opt; }
  }

  // a választott terv végrehajtása (a véletlen hatások itt újra dobódnak, így nincs csalás)
  botPlace(bot, best.queue);
  botFortune(bot);
  botPlayCards(bot, opp, best.policy, best.mask);
  botBuy(bot);
  botKeep(bot);
}

// A bot minden helyzetben megteszi a magáét
function botAct(G) {
  for (let guard = 0; guard < 30; guard++) {
    const bot = G.players[BOT], opp = G.players[0];
    if (G.phase === 'draft' && G.draft && G.draft.choice[BOT] === null) {
      draftPick(G, BOT, botChooseCard(bot, G.draft.packs[BOT]).uid);
      continue;
    }
    if (G.phase === 'discard' && bot.hand.length > HAND_LIMIT) {
      discardCard(G, BOT, botWorstCard(bot).uid);
      continue;
    }
    if (G.phase === 'place' && !G.submitted[BOT]) {
      botPlanSmart(G, BOT);
      G.submitted[BOT] = true;
      if (G.submitted.every(Boolean)) resolve(G);
      continue;
    }
    if ((G.phase === 'reveal' || G.phase === 'over') && !G.ready[BOT]) {
      readyNext(G, BOT);
      continue;
    }
    break;
  }
}

// =====================================================================
// VEZÉRLÉS: bot / házigazda / vendég
// =====================================================================

let mode = null;   // 'bot' | 'host' | 'guest'
let G = null;      // motor (bot és házigazda)
let V = null;      // a saját nézet
let W = null;      // saját kör munkapéldánya
let ME = 0;
let peer = null;
let conn = null;
let hostCode = null;
let joinTimer = null;

const ui = {
  selected: null,
  targeting: null,
  dispelPick: null, // Feloldás: ennek a lapnak még nincs kiválasztott célja
  notice: '',
  noticeTimer: null,
  seenEvents: 0,
  gameId: null,
  rollId: -1,
  rollingUntil: 0,
  anim: null,       // éppen futó felfedési animáció
  revealKey: null,  // melyik kör felfedését játszottuk már le
  caption: '',      // a középső üzenet felülírása animáció közben
  justPlayed: null, // az épp kijátszott lap (felvillan)
  logOpen: new Set(), // a naplóban kinyitott korábbi körök
};

const OPP = () => 1 - ME;
const myName = () => (localStorage.getItem('md-name') || '').trim() || 'Játékos';

// Saját művelet: vendégként elküldjük, egyébként helyben alkalmazzuk
function act(action) {
  if (mode === 'guest') {
    if (conn && conn.open) conn.send({ t: 'act', ...action });
    else flash('Nincs kapcsolat a házigazdával.');
    return;
  }
  const err = applyAction(ME, action);
  if (err) flash(err);
}

function applyAction(i, a) {
  if (!G) return null;
  let err = null;
  switch (a.a) {
    case 'pick': draftPick(G, i, a.uid); break;
    case 'discard': discardCard(G, i, a.uid); break;
    case 'submit': err = submitTurn(G, i, a.turn); break;
    case 'ready': readyNext(G, i); break;
    case 'name': renamePlayer(G, i, a.name); break;
    case 'peek': peekCard(G, i, a.uid); break;
  }
  if (mode === 'bot') botAct(G);
  broadcast();
  return err;
}

function broadcast() {
  onView(viewFor(G, ME));
  if (mode === 'host' && conn && conn.open) conn.send({ t: 'view', view: viewFor(G, 1) });
}

function onView(v) {
  const prev = V && V.gameId === v.gameId && V.phase === 'place'
    ? V.players.map((p, i) => ({ hp: p.hp, mana: p.mana }))
    : null;
  if (v.gameId !== ui.gameId) {
    ui.gameId = v.gameId;
    ui.rollId = -1;
    // korábbi események (pl. újracsatlakozáskor) ne játszódjanak le újra
    ui.seenEvents = Math.max(0, ...v.events.map(e => e.id));
  }
  V = v;
  ME = v.me;

  if (v.phase === 'place' && v.rollId !== ui.rollId) {
    ui.rollId = v.rollId;
    const me = v.players[ME];
    W = {
      mana: me.mana,
      dice: [...me.dice],
      slots: [...me.slots],
      curseDice: [...me.curseDice],
      keep: [...(me.keep || [])],
      carried: [...(me.carried || [])],
      played: [...me.played],
      hand: [...me.hand],
      fortuneUsed: 0,
      buy: 0,
      dispel: {},
    };
    ui.dispelPick = null;
    ui.selected = 0;
    ui.targeting = null;
    ui.rollingUntil = performance.now() + 650;
    animateRoll();
  }
  if (v.phase !== 'place') { ui.targeting = null; }

  const revealKey = (v.phase === 'reveal' || v.phase === 'over') && v.last ? `${v.gameId}:${v.round}` : null;
  const startAnim = revealKey && revealKey !== ui.revealKey && prev;
  if (revealKey) ui.revealKey = revealKey;
  if (startAnim) {
    // a sebzéseket az animáció mutatja meg, a lebegő számok nem futnak külön
    ui.seenEvents = Math.max(ui.seenEvents, ...v.events.map(e => e.id));
    playReveal(prev);
    return;
  }

  render();

  for (const e of v.events) {
    if (e.id > ui.seenEvents) {
      ui.seenEvents = e.id;
      showFloat(e.player, e.amount);
    }
  }
}

async function animateRoll() {
  while (performance.now() < ui.rollingUntil) {
    renderTray(ME);
    await wait(70);
  }
  render();
}

// ---- Indítás: bot ----

function startBotGame() {
  mode = 'bot';
  ME = 0;
  G = createGame([myName(), 'Botond a bot']);
  botAct(G);
  hideMenu();
  setConnLabel('');
  broadcast();
}

// ---- Indítás: házigazda ----

const PEER_OPTS = { debug: 1 };

function randomCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 5 }, () => abc[Math.floor(Math.random() * abc.length)]).join('');
}

function peerReady() {
  if (typeof Peer === 'undefined') {
    menuStatus('Az online modul nem töltődött be. Ellenőrizd az internetkapcsolatot, és töltsd újra az oldalt.');
    return false;
  }
  return true;
}

function peerErrorText(e) {
  switch (e && e.type) {
    case 'peer-unavailable': return 'Nincs ilyen kódú játék. Ellenőrizd a kódot, és hogy a barátod oldala még nyitva van-e.';
    case 'network': case 'server-error': case 'socket-error': case 'socket-closed':
      return 'Hálózati hiba: nem érhető el a kapcsolódási szerver. Próbáld újra kicsit később.';
    case 'browser-incompatible': return 'Ez a böngésző nem támogatja az online játékot.';
    default: return 'Kapcsolódási hiba: ' + ((e && (e.type || e.message)) || 'ismeretlen');
  }
}

function hostGame() {
  if (!peerReady()) return;
  mode = 'host';
  ME = 0;
  const hostName = myName();
  hostCode = randomCode();
  menuStatus('Játék létrehozása…');
  peer = new Peer(PEER_PREFIX + hostCode, PEER_OPTS);

  peer.on('open', () => {
    const link = `${location.origin}${location.pathname}?join=${hostCode}`;
    document.getElementById('host-box').hidden = false;
    document.getElementById('host-link').value = link;
    document.getElementById('host-code').textContent = hostCode;
    document.getElementById('menu-buttons').hidden = true;
    document.getElementById('join-row').hidden = true;
    menuStatus('');
    setConnLabel(`Online · házigazda · kód: ${hostCode}`);
  });

  peer.on('connection', c => {
    if (conn && conn.open) {
      c.on('open', () => { c.send({ t: 'error', msg: 'Ez a játék már tele van.' }); setTimeout(() => c.close(), 500); });
      return;
    }
    conn = c;
    c.on('data', msg => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'hello') {
        if (!G) {
          G = createGame([hostName, String(msg.name || 'Vendég').slice(0, 20)]);
          hideMenu();
        } else {
          renamePlayer(G, 1, msg.name);
        }
        hideBanner();
        broadcast();
      } else if (msg.t === 'act') {
        const err = applyAction(1, msg);
        if (err && conn && conn.open) conn.send({ t: 'error', msg: err });
      }
    });
    c.on('close', () => {
      if (conn === c) conn = null;
      if (G) showBanner('A barátod kapcsolata megszakadt. Ha újra megnyitja a meghívó linket, folytathatjátok.');
    });
  });

  peer.on('disconnected', () => { if (peer && !peer.destroyed) peer.reconnect(); });
  peer.on('error', e => {
    if (e.type === 'unavailable-id') { peer.destroy(); hostGame(); return; }
    if (G) showBanner(peerErrorText(e));
    else menuStatus(peerErrorText(e));
  });
}

// ---- Indítás: vendég ----

function joinGame(code) {
  code = String(code || '').trim().toUpperCase();
  if (!code) return menuStatus('Írd be a barátodtól kapott kódot.');
  if (!peerReady()) return;
  mode = 'guest';
  menuStatus('Csatlakozás…');
  peer = new Peer(PEER_OPTS);

  clearTimeout(joinTimer);
  joinTimer = setTimeout(() => {
    if (!V) menuStatus('Nem sikerült csatlakozni. Ellenőrizd a kódot, vagy kérd meg a barátodat, hogy hozzon létre új játékot.');
  }, 15000);

  peer.on('open', () => {
    conn = peer.connect(PEER_PREFIX + code, { reliable: true });
    conn.on('open', () => {
      conn.send({ t: 'hello', name: myName() });
      setConnLabel(`Online · vendég · kód: ${code}`);
    });
    conn.on('data', msg => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'view') {
        clearTimeout(joinTimer);
        hideMenu();
        hideBanner();
        onView(msg.view);
      } else if (msg.t === 'error') {
        if (V) flash(msg.msg); else menuStatus(msg.msg);
      }
    });
    conn.on('close', () => {
      if (V) showBanner('Megszakadt a kapcsolat a házigazdával. Töltsd újra az oldalt az újracsatlakozáshoz.');
      else menuStatus('A házigazda bontotta a kapcsolatot.');
    });
  });
  peer.on('error', e => {
    if (V) showBanner(peerErrorText(e));
    else menuStatus(peerErrorText(e));
  });
}

// =====================================================================
// HELYI SZERKESZTÉS (saját kör)
// =====================================================================

const isRolling = () => performance.now() < ui.rollingUntil;
const canEdit = () => !!(V && W && V.phase === 'place' && !V.submitted[ME] && !isRolling());

function flash(text) {
  ui.notice = text;
  renderCenter();
  clearTimeout(ui.noticeTimer);
  ui.noticeTimer = setTimeout(() => { ui.notice = ''; renderCenter(); }, 3000);
}

function place(die, target) {
  if (!canEdit()) return;
  const p = W;
  const from = locate(p, die);
  if (from === target) return;

  if (target === 'keep') {
    if (V.players[ME].muted) return flash('Némítás alatt nem vihetsz át kockát.');
    const limit = keepLimit(p);
    if (p.keep.length >= limit) {
      if (limit > 1) return flash(`Legfeljebb ${limit} kockát vihetsz át.`);
      p.keep = []; // az előzőleg félretett kocka visszakerül a tálcára
    }
    if (typeof from === 'number') p.slots[from] = null;
    else if (from === 'curse') p.curseDice = p.curseDice.filter(x => x !== die);
    p.keep.push(die);
  } else if (target === 'curse') {
    if (!hasPlayed(p, 'curse')) return;
    if (from === 'keep') p.keep = p.keep.filter(x => x !== die);
    if (p.curseDice.length >= p.dice.length - 1) return flash('Legalább egy kockának a dobásodban kell maradnia.');
    if (typeof from === 'number') p.slots[from] = null;
    p.curseDice.push(die);
  } else {
    const occupant = p.slots[target];
    if (from === 'curse') p.curseDice = p.curseDice.filter(x => x !== die);
    else if (from === 'keep') p.keep = p.keep.filter(x => x !== die);
    else if (typeof from === 'number') p.slots[from] = occupant;
    p.slots[target] = die;
  }
  selectNextInTray();
  render();
}

function placeInRow(r) {
  if (!canEdit()) return;
  const die = ui.selected ?? trayDice(W)[0];
  if (die === undefined || die === null) return;
  if (r === CURSE_ROW) return place(die, 'curse');
  if (r === KEEP_ROW) return place(die, 'keep');
  const free = [0, 1, 2].map(c => r * 3 + c).find(k => W.slots[k] === null);
  if (free === undefined) return;
  place(die, free);
}

function unplace(die) {
  if (!canEdit()) return;
  const from = locate(W, die);
  if (typeof from === 'number') W.slots[from] = null;
  else if (from === 'curse') W.curseDice = W.curseDice.filter(x => x !== die);
  else if (from === 'keep') W.keep = W.keep.filter(x => x !== die);
  ui.selected = die;
  render();
}

function selectNextInTray() {
  const tray = trayDice(W);
  ui.selected = tray.length ? tray[0] : null;
}

function playCard(uid) {
  if (!canEdit()) return;
  const p = W;
  const idx = p.hand.findIndex(c => c.uid === uid);
  if (idx < 0) return;
  const card = p.hand[idx];

  if (ui.targeting === uid) { ui.targeting = null; return render(); }
  if (available(p) < cost(card)) return flash(notEnough(card, p));
  if (V.players[ME].muted && kindOf(card) !== 'reveal') return flash('Némítás alatt nem játszhatsz ki azonnali lapot.');
  if ((card.type === 'extra' || card.type === 'empower') && V.players[ME].diceCount + V.players[ME].curse + p.played.reduce((n, c) => n + (c.type === 'extra' ? 1 : c.type === 'empower' ? 2 : 0), 0) >= MAX_DICE) {
    return flash(`Már elérted a ${MAX_DICE} kockás maximumot.`);
  }

  if (kindOf(card) === 'target') {
    ui.targeting = uid;
    return render();
  }

  p.hand.splice(idx, 1);
  ui.targeting = null;
  ui.justPlayed = card.uid;
  setTimeout(() => { if (ui.justPlayed === card.uid) ui.justPlayed = null; }, 600);
  if (kindOf(card) === 'instant') {
    const c = { ...card, locked: true };
    p.played.push(c);
    applyInstant(p, c);
    if (card.type === 'lucky') {
      ui.selected = p.dice.length - 1;
      flash(`Szerencsekocka: plusz egy ${p.dice[p.dice.length - 1]}-es a tálcán.`);
    } else if (card.type === 'second') {
      selectNextInTray();
      flash(`Második esély: újradobva ${trayDice(p).length} kocka a tálcán.`);
      sideEl(ME).querySelectorAll('.tray .die').forEach(d => d.classList.add('rerolled'));
    } else if (card.type === 'bloodpact') {
      flash('Vérpakt: +4 mana erre a körre. A felfedéskor 3 életpontot veszítesz.');
    } else if (card.type === 'capsule') {
      flash('Időkapszula: ebben a körben 3 kockát vihetsz át (5-ös billentyű vagy az Átvitel sor).');
    } else if (card.type === 'vision') {
      act({ a: 'peek', uid: card.uid });
      flash('Látomás: az ellenfél dobása és lapjai megjelentek a térfelén.');
    }
  } else {
    p.played.push(card);
    if (card.type === 'curse') flash('Átok: tegyél kockákat az Átok sorba (vagy 4-es billentyű).');
    if (card.type === 'dispel') {
      const owned = DISPELLABLE.filter(t => abil(V.players[OPP()], t) > 0);
      if (owned.length === 1) { W.dispel[card.uid] = owned[0]; flash(`Feloldás: ${CARDS[owned[0]].name}`); }
      else if (owned.length > 1) ui.dispelPick = card.uid;
      else flash('Az ellenfélnek most nincs képessége (ha a felfedésig szerez, a legdrágábbat veszed el).');
    }
  }
  render();
}

function targetDie(die) {
  const p = W;
  if (ui.targeting === 'fortune') {
    if (onMana(p, die)) return flash('A mana sorban lévő kockát nem dobhatod újra.');
    const old = p.dice[die];
    p.dice[die] = rollDie();
    p.fortuneUsed++;
    ui.targeting = null;
    render();
    return flash(`🎯 Szerencse kovácsa: ${old} → ${p.dice[die]}`);
  }
  const idx = p.hand.findIndex(c => c.uid === ui.targeting);
  if (idx < 0) { ui.targeting = null; return render(); }
  const card = p.hand[idx];
  if (onMana(p, die)) return flash('A mana sorban lévő kockára ez a lap nem használható.');
  if (card.type === 'split' && p.dice[die] < 2) return flash('Az 1-es kockát nem lehet kettévágni.');
  if (card.type === 'forge' && p.dice[die] === 6) return flash('Ez a kocka már 6-os.');
  if (available(p) < cost(card)) { ui.targeting = null; render(); return flash(notEnough(card, p)); }
  p.hand.splice(idx, 1);
  p.played.push({ ...card, locked: true });
  ui.targeting = null;
  ui.justPlayed = card.uid;
  setTimeout(() => { if (ui.justPlayed === card.uid) ui.justPlayed = null; }, 600);
  const old = applyTarget(p, card.type, die);
  render();
  flash(card.type === 'split'
    ? `Hasítás: ${old} → ${p.dice[die]} + ${p.dice[p.dice.length - 1]} (az új kocka a tálcán)`
    : `${cardName(card)}: ${old} → ${p.dice[die]}`);
  const el = sideEl(ME).querySelector(`.die[data-die="${die}"]`);
  if (el) el.classList.add('rerolled');
}

function unplayCard(uid) {
  if (!canEdit()) return;
  const p = W;
  const i = p.played.findIndex(c => c.uid === uid);
  if (i < 0) return;
  const card = p.played[i];
  if (card.locked) return flash(`A(z) ${cardName(card)} már hatott, nem vehető vissza.`);
  p.played.splice(i, 1);
  p.hand.push(card);
  if (W.dispel) delete W.dispel[uid];
  if (ui.dispelPick === uid) ui.dispelPick = null;
  if (card.type === 'curse' && !hasPlayed(p, 'curse')) p.curseDice = [];
  render();
}

const notEnough = (card, p) =>
  `Nincs elég manád: a(z) ${cardName(card)} ${cost(card)} manába kerül, neked ${Math.max(0, available(p))} van.`;

function endTurn() {
  if (!canEdit()) return;
  if (available(W) < 0) {
    return flash('Nincs elég manád a kijátszott lapokra. Tegyél több kockát a mana sorba, vagy vegyél vissza egy lapot.');
  }
  ui.targeting = null;
  act({
    a: 'submit',
    turn: { dice: W.dice, slots: W.slots, curseDice: W.curseDice, keep: W.keep, played: W.played.map(c => c.uid), buy: W.buy || 0, dispel: W.dispel || {} },
  });
}

function pickDraft(uid) {
  if (!V || V.phase !== 'draft' || !V.draft || V.draft.chosen !== null) return;
  act({ a: 'pick', uid });
}

function discard(uid) {
  if (!V || V.phase !== 'discard') return;
  act({ a: 'discard', uid });
}

function readyUp() {
  if (!V || (V.phase !== 'reveal' && V.phase !== 'over') || V.ready[ME]) return;
  act({ a: 'ready' });
}

// =====================================================================
// MEGJELENÍTÉS
// =====================================================================

// A saját térfél mindig bal oldalt van
const sideEl = i => document.querySelector(`.side[data-player="${i === ME ? 0 : 1}"]`);

// Egy játékos megjelenítendő adatai (saját kör közben a munkapéldány)
function pv(i) {
  const p = V.players[i];
  if (i === ME && W && V.phase === 'place') {
    return { ...p, dice: W.dice, slots: W.slots, curseDice: W.curseDice, keep: W.keep, played: W.played, hand: W.hand };
  }
  return p;
}

function buildSides() {
  [0, 1].forEach(pos => {
    const el = document.querySelector(`.side[data-player="${pos}"]`);
    const mine = pos === 0;
    el.innerHTML = `
      <div class="side-head">
        <div class="name-row">
          <input class="name" maxlength="20" spellcheck="false" ${mine ? '' : 'readonly tabindex="-1"'}>
          <span class="mana-badge" data-tip="${TIPS.manaBank}">💧 <b class="mana-val">0</b></span>
        </div>
        <div class="hp" data-tip="${TIPS.hp}"><div class="hp-fill"></div><div class="hp-text"></div></div>
        <div class="chips"></div>
        ${mine ? '<div class="mana-info"></div>' : ''}
      </div>
      <div class="field">
        ${ROWS.map((r, ri) => `
          <div class="row ${r.key}">
            <div class="row-label" data-row="${ri}" data-tip="${TIPS[r.key]}${mine ? `<br><i>Kattints ide vagy nyomd meg: ${ri + 1}</i>` : ''}">
              <span class="ico">${r.ico}</span>${r.label}
            </div>
            ${[0, 1, 2].map(c => `<div class="cell" data-cell="${ri * 3 + c}"></div>`).join('')}
            <div class="row-val" data-tip="${TIPS.bonus}"></div>
            <svg class="row-ring" hidden></svg>
          </div>`).join('')}
        <div class="row curse" hidden>
          <div class="row-label" data-row="${CURSE_ROW}" data-tip="${TIPS.curse}${mine ? '<br><i>Billentyű: 4</i>' : ''}">
            <span class="ico">☠</span>Átok
          </div>
          <div class="curse-zone"></div>
          <div class="row-val"></div>
        </div>
        <div class="row keep" hidden>
          <div class="row-label" data-row="${KEEP_ROW}" data-tip="${TIPS.keep}${mine ? '<br><i>Billentyű: 5</i>' : ''}">
            <span class="ico">📦</span>Átvitel
          </div>
          <div class="keep-zone"></div>
          <div class="row-val"></div>
        </div>
      </div>
      <div class="tray" data-tip="${TIPS.tray}"></div>
      ${mine ? '<div class="actions"><button class="btn end">Kör vége</button></div>' : ''}
      <div class="cards-area">
        <div class="cards-label" data-tip="${TIPS.played}">Kijátszva</div>
        <div class="played"></div>
        <div class="cards-label hand-label" data-tip="${TIPS.hand}">Kéz</div>
        <div class="hand"></div>
      </div>
    `;
  });

  const el = document.querySelector('.side[data-player="0"]');
  el.querySelector('.end').addEventListener('click', endTurn);

  const nameInput = el.querySelector('.name');
  nameInput.addEventListener('change', () => {
    const n = nameInput.value.trim();
    if (!n) return;
    localStorage.setItem('md-name', n);
    act({ a: 'name', name: n });
  });
  nameInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') nameInput.blur();
    e.stopPropagation();
  });

  el.addEventListener('click', e => {
    if (!canEdit()) return;
    if (e.target.closest('[data-fortune]')) return useFortune();
    if (e.target.closest('[data-buy]')) return toggleBuy();
    const cardEl = e.target.closest('.card');
    if (cardEl) {
      const uid = +cardEl.dataset.uid;
      if (cardEl.closest('.hand')) playCard(uid);
      else if (cardEl.closest('.played')) unplayCard(uid);
      return;
    }

    const dieEl = e.target.closest('.die');
    if (dieEl && ui.targeting !== null) return targetDie(+dieEl.dataset.die);

    const labelEl = e.target.closest('.row-label');
    if (labelEl) return placeInRow(+labelEl.dataset.row);

    const cellEl = e.target.closest('.cell');
    const zoneEl = e.target.closest('.curse-zone, .keep-zone');

    if (cellEl) {
      const cell = +cellEl.dataset.cell;
      const occupant = W.slots[cell];
      if (occupant !== null) return unplace(occupant);
      if (ui.selected !== null) return place(ui.selected, cell);
      return;
    }
    if (zoneEl) {
      if (dieEl) return unplace(+dieEl.dataset.die);
      if (ui.selected !== null) return place(ui.selected, zoneEl.classList.contains('keep-zone') ? 'keep' : 'curse');
      return;
    }
    if (dieEl) {
      const d = +dieEl.dataset.die;
      ui.selected = ui.selected === d ? null : d;
      render();
    }
  });

  el.addEventListener('dragstart', e => {
    const dieEl = e.target.closest('.die');
    if (!dieEl || !canEdit()) return e.preventDefault();
    e.dataTransfer.setData('text/plain', dieEl.dataset.die);
    e.dataTransfer.effectAllowed = 'move';
  });
  el.addEventListener('dragover', e => {
    const target = e.target.closest('.cell, .tray, .curse-zone, .keep-zone');
    if (!target || !canEdit()) return;
    e.preventDefault();
    el.querySelectorAll('.over').forEach(x => x.classList.remove('over'));
    target.classList.add('over');
  });
  el.addEventListener('dragleave', e => {
    const target = e.target.closest('.cell, .tray, .curse-zone, .keep-zone');
    if (target && !target.contains(e.relatedTarget)) target.classList.remove('over');
  });
  el.addEventListener('drop', e => {
    e.preventDefault();
    el.querySelectorAll('.over').forEach(x => x.classList.remove('over'));
    const die = +e.dataTransfer.getData('text/plain');
    const cellEl = e.target.closest('.cell');
    if (cellEl) place(die, +cellEl.dataset.cell);
    else if (e.target.closest('.curse-zone')) place(die, 'curse');
    else if (e.target.closest('.keep-zone')) place(die, 'keep');
    else if (e.target.closest('.tray')) unplace(die);
  });

  document.getElementById('draft-cards').addEventListener('click', e => {
    const cardEl = e.target.closest('.card');
    if (!cardEl) return;
    if (V && V.phase === 'discard') discard(+cardEl.dataset.uid);
    else pickDraft(+cardEl.dataset.uid);
  });
}

function dieHtml(value, idx, o = {}) {
  const on = PIPS[value];
  const cls = ['die', o.selected && 'selected', o.rolling && 'rolling', o.destroyed && 'destroyed',
    o.target && 'target', o.locked && 'locked', o.carried && 'carried'].filter(Boolean).join(' ');
  return `<div class="${cls}" data-die="${idx}" ${o.draggable ? 'draggable="true"' : ''}>` +
    Array.from({ length: 9 }, (_, k) => `<span class="pip${on.includes(k) ? ' on' : ''}"></span>`).join('') +
    '</div>';
}
const backHtml = (rolling = false) => `<div class="die back${rolling ? ' rolling' : ''}">?</div>`;

// A játékos képességei a neve alatt; a Szerencse kovácsa itt használható
function abilityChips(p, isMe) {
  const ab = p.abilities || {};
  return [...ABILITY_TYPES, 'extra', 'empower'].filter(t => ab[t]).map(t => {
    const c = CARDS[t];
    const n = ab[t] > 1 ? ` ×${ab[t]}` : '';
    if (t === 'buyer' && isMe && V.phase === 'place' && canEdit() && W) {
      return `<span class="chip ability usable${W.buy ? ' spent' : ''}" data-buy="1" data-tip="<b>${c.name}</b><br>${esc(c.text)}">${c.glyph} ${W.buy ? `megvéve (−${NUM.buyCost} mana) · visszavonás` : `plusz lap: ${NUM.buyCost} mana`}</span>`;
    }
    if (t === 'fortune' && isMe && V.phase === 'place' && canEdit() && W) {
      const left = ab[t] - (W.fortuneUsed || 0);
      return `<span class="chip ability usable${left ? '' : ' spent'}" data-fortune="1" data-tip="<b>${c.name}</b><br>${esc(c.text)}">${c.glyph} ${c.name}: ${left ? `újradobás (${left})` : 'elhasználva'}</span>`;
    }
    return `<span class="chip ability" data-tip="<b>Képesség: ${c.name}</b><br>${esc(c.text)}">${c.glyph} ${c.name}${n}</span>`;
  }).join('');
}

function toggleBuy() {
  if (!canEdit() || !W) return;
  if (W.buy) { W.buy = 0; return render(); }
  if (available(W) < NUM.buyCost) return flash(`Az Extra húzáshoz ${NUM.buyCost} mana kell.`);
  W.buy = 1;
  render();
  flash(`🛒 A kör végén kapsz egy plusz lapot (−${NUM.buyCost} mana).`);
}

function useFortune() {
  if (!canEdit() || !W) return;
  const left = abil(V.players[ME], 'fortune') - (W.fortuneUsed || 0);
  if (left <= 0) return flash('Ebben a körben már használtad a Szerencse kovácsát.');
  ui.targeting = ui.targeting === 'fortune' ? null : 'fortune';
  render();
}

function cardHtml(card, extraCls = '') {
  const c = CARDS[card.type];
  if (c.ability) extraCls += ' ability';
  return `<div class="card t-${c.theme} ${extraCls}" data-uid="${card.uid}" title="${esc(c.name)}: ${esc(c.text)}">
    <div class="card-top"><span class="card-name${c.name.split(' ').some(w => w.length >= 14) ? ' long' : ''}">${c.name}</span></div>
    <div class="card-art">${cardArt(card.type)}<span class="card-cost" title="Mana költség">${c.cost}</span></div>
    <div class="card-text">${c.ability ? '<span class="ability-tag">Képesség</span> ' : ''}${c.text}</div>
  </div>`;
}
const cardBackHtml = () => '<div class="card back"><span>✦</span></div>';

function dieOpts(p, i, d) {
  const interactive = i === ME && canEdit();
  const revealed = V.phase === 'reveal' || V.phase === 'over';
  const targeting = interactive && ui.targeting !== null;
  return {
    selected: interactive && !targeting && ui.selected === d,
    draggable: interactive && !targeting,
    target: targeting && !onMana(p, d),
    locked: targeting && onMana(p, d),
    destroyed: revealed && V.last && V.last.destroyed[i].includes(d),
    carried: (p.carried || []).includes(d),
  };
}

function renderTray(i) {
  if (!V) return;
  const p = pv(i);
  const visible = i === ME || V.phase === 'reveal' || V.phase === 'over';
  const tray = sideEl(i).querySelector('.tray');
  if (!visible && p.peekDice) {
    tray.innerHTML = '<span class="peek-label" data-tip="Látomás: ennyit dobott az ellenfél. Azt nem látod, hova teszi a kockákat.">👁️</span>' +
      p.peekDice.map(v => `<div class="slot">${dieHtml(v, -1, {}).replace('class="die', 'class="die peeked')}</div>`).join('');
    return;
  }
  if (!visible) {
    const n = V.phase === 'place' ? (p.diceHidden || 0) : 0;
    tray.innerHTML = Array.from({ length: n }, () => `<div class="slot">${backHtml(isRolling())}</div>`).join('');
    return;
  }
  const rolling = i === ME && isRolling();
  tray.innerHTML = p.dice.map((v, k) => {
    if (!rolling && (p.slots.includes(k) || p.curseDice.includes(k) || (p.keep || []).includes(k))) return '<div class="slot"></div>';
    const still = rolling && (p.carried || []).includes(k); // az átvitt kocka nem gurul
    const opts = rolling && !still ? { rolling: true } : dieOpts(p, i, k);
    return `<div class="slot">${dieHtml(rolling && !still ? rollDie() : v, k, opts)}</div>`;
  }).join('');
}

function render() {
  if (!V) return;
  const revealed = V.phase === 'reveal' || V.phase === 'over';

  [0, 1].forEach(i => {
    const el = sideEl(i);
    const p = pv(i);
    const isMe = i === ME;
    const visible = isMe || revealed;
    const interactive = isMe && canEdit();
    const hasDice = visible ? p.dice.length > 0 && !(isMe && isRolling()) : (p.diceHidden || 0) > 0;

    renderTray(i);

    el.querySelectorAll('.cell').forEach(c => {
      const k = +c.dataset.cell;
      const d = p.slots[k];
      c.classList.toggle('hidden', !visible && hasDice);
      c.innerHTML = !visible || d === null || (isMe && isRolling()) ? '' : dieHtml(p.dice[d], d, dieOpts(p, i, d));
    });
    const vals = el.querySelectorAll('.row-val');
    const rowEls = el.querySelectorAll('.row');
    ROWS.forEach((_, r) => {
      let txt = '', bonus = 0;
      if (visible && hasDice && !(isMe && isRolling())) {
        if (revealed && V.last) {
          txt = [V.last.stats[i].mana, V.last.stats[i].attack, V.last.stats[i].defense][r];
          bonus = V.last.stats[i].bonus ? V.last.stats[i].bonus[r] : 0;
        } else {
          txt = rowTotal(p, r);
          bonus = rowBonus(p, r);
        }
      }
      const html = txt === '' ? '' : `${txt}${bonus ? `<span class="bonus">+${bonus}</span>` : ''}`;
      if (vals[r].innerHTML !== html) {
        vals[r].innerHTML = html;
        if (txt !== '' && !ui.anim) bump(vals[r]);
      }
      drawRing(rowEls[r], bonus);
    });

    const curseRow = el.querySelector('.row.curse');
    const showCurse = visible && hasDice && hasPlayed(p, 'curse');
    curseRow.hidden = !showCurse;
    if (showCurse) {
      el.querySelector('.curse-zone').innerHTML = p.curseDice.map(d => dieHtml(p.dice[d], d, dieOpts(p, i, d))).join('') ||
        (interactive ? '<span class="zone-hint">Ide tedd a kockákat</span>' : '');
      vals[CURSE_ROW].textContent = p.curseDice.length;
    }

    const keepRow = el.querySelector('.row.keep');
    const keepDice = p.keep || [];
    const showKeep = visible && hasDice && (keepDice.length > 0 || (isMe && V.phase === 'place'));
    keepRow.hidden = !showKeep;
    if (showKeep) {
      const limit = isMe && W && V.phase === 'place' ? keepLimit(p) : 1;
      el.querySelector('.keep-zone').innerHTML = keepDice.length && !(isMe && isRolling())
        ? keepDice.map(d => dieHtml(p.dice[d], d, dieOpts(p, i, d))).join('')
        : (interactive ? `<span class="zone-hint">Ide tett kocka${limit > 1 ? ` (max. ${limit})` : ''} a következő körben is a tiéd marad</span>` : '');
      vals[KEEP_ROW].textContent = limit > 1 ? `${keepDice.length}/${limit}` : '';
    }

    const nameInput = el.querySelector('.name');
    if (document.activeElement !== nameInput) nameInput.value = p.name;
    const hp = ui.anim ? ui.anim.hp[i] : p.hp;
    el.querySelector('.mana-val').textContent = ui.anim ? ui.anim.mana[i] : p.mana;
    const pct = (hp / MAX_HP) * 100;
    const fill = el.querySelector('.hp-fill');
    fill.style.width = pct + '%';
    fill.className = 'hp-fill' + (pct <= 25 ? ' low' : pct <= 50 ? ' mid' : '');
    el.querySelector('.hp-text').textContent = `${hp} / ${MAX_HP}`;

    let status = '';
    if (mode !== 'bot' && !isMe) {
      if (V.phase === 'draft' && V.draft) status = V.draft.oppChosen ? '✔ választott' : '… választ';
      else if (V.phase === 'discard') status = p.handCount > HAND_LIMIT ? '… lapot dob el' : '✔ kész';
      else if (V.phase === 'place') status = V.submitted[i] ? '✔ leadta a lépését' : '… gondolkodik';
      else if (V.phase === 'reveal' || V.phase === 'over') status = V.ready[i] ? '✔ továbblépne' : '';
    }
    el.querySelector('.chips').innerHTML =
      `<span class="chip" data-tip="${TIPS.dice}">🎲 ${p.diceCount} kocka</span>` +
      (isMe && p.carry && p.carry.length ? `<span class="chip keep" data-tip="${TIPS.keep}">📦 Átvitt kocka: ${p.carry.join(', ')}</span>` : '') +
      (p.rune ? `<span class="chip rune" data-tip="${TIPS.rune}">💠 Manarúna: +${p.rune}/kör</span>` : '') +
      abilityChips(p, isMe) +
      (p.muted ? `<span class="chip curse" data-tip="<b>Némítás</b><br>Ebben a körben nem játszhat ki azonnali lapot, és nem vihet át kockát.">🤐 Némítva</span>` : '') +
      (p.curse ? `<span class="chip curse" data-tip="${TIPS.curse}">☠ Átok: −${CURSE_DMG * p.curse}/kör az ellenfélnek (még ${p.curseLeft} kör)</span>` : '') +
      (p.poison ? `<span class="chip poison" data-tip="${TIPS.poison}">🐍 Mérgezett: még ${p.poison} kör</span>` : '') +
      (status ? `<span class="chip status">${status}</span>` : '');

    if (isMe) {
      const info = el.querySelector('.mana-info');
      if (V.phase === 'place' && W) {
        const av = available({ ...p, mana: p.mana });
        const html = `Elkölthető: ${p.mana} + ${rowTotal(p, 0)} (mana sor) − ${spent(p)} (lapok) = ` +
          `<b class="${av < 0 ? 'neg' : ''}">${av}</b>`;
        if (info.innerHTML !== html) { info.innerHTML = html; bump(info.querySelector('b')); }
      } else info.innerHTML = '';
    }

    const playedEl = el.querySelector('.played');
    const handEl = el.querySelector('.hand');
    const cancelled = revealed && V.last ? V.last.cancelled[i] : [];
    playedEl.innerHTML = visible
      ? p.played.map(c => cardHtml(c, [c.locked && 'locked', cancelled.includes(c.uid) && (!ui.anim || ui.anim.cancelShown) && 'cancelled',
          ui.justPlayed === c.uid && 'just-played'].filter(Boolean).join(' '))).join('')
      : '';
    if (isMe) {
      const av = available(p);
      handEl.innerHTML = p.hand.map(c => cardHtml(c, [
        !interactive && 'inactive',
        interactive && cost(c) > av && 'unaffordable',
        ui.targeting === c.uid && 'targeting',
      ].filter(Boolean).join(' '))).join('');
      el.querySelector('.hand-label').textContent = `Kéz (${p.hand.length}/${HAND_LIMIT})`;
    } else {
      handEl.innerHTML = p.peekCards ? p.peekCards.map(c => cardHtml(c, 'mini peeked')).join('') : cardBackHtml().repeat(p.handCount);
      el.querySelector('.hand-label').textContent = p.peekCards ? `Kéz (${p.handCount}) · 👁️ Látomás` : `Kéz (${p.handCount})`;
    }
    el.querySelector('.cards-area').classList.toggle('no-played', !(visible && p.played.length));

    el.classList.toggle('interactive', interactive);
    el.classList.toggle('targeting', interactive && ui.targeting !== null);
    el.classList.toggle('has-selection', interactive && ui.selected !== null);
    el.classList.toggle('active', isMe ? myTurnToAct() : false);
    el.classList.toggle('winner', V.winner === i);
  });

  const endBtn = sideEl(ME).querySelector('.end');
  endBtn.disabled = !canEdit();
  endBtn.textContent = V.phase === 'place' && V.submitted[ME] ? 'Leadva ✔' : 'Kör vége';

  renderOverlay();
  renderCenter();
}

function myTurnToAct() {
  if (!V) return false;
  if (V.phase === 'draft') return V.draft && V.draft.chosen === null;
  if (V.phase === 'discard') return V.players[ME].hand.length > HAND_LIMIT;
  if (V.phase === 'place') return !V.submitted[ME];
  return !V.ready[ME];
}

function renderOverlay() {
  const overlay = document.getElementById('draft');
  const me = V.players[ME];
  const discarding = V.phase === 'discard' && me.hand.length > HAND_LIMIT;
  const drafting = V.phase === 'draft' && V.draft;
  overlay.hidden = !discarding && !drafting;
  if (overlay.hidden) return;
  overlay.querySelector('.modal').classList.toggle('discarding', discarding);
  document.getElementById('draft-mana').textContent = me.mana;

  if (discarding) {
    const over = me.hand.length - HAND_LIMIT;
    document.getElementById('draft-title').textContent = `Túl sok lap — dobj el ${over} lapot`;
    document.getElementById('draft-sub').textContent =
      `Legfeljebb ${HAND_LIMIT} lap lehet a kezedben. Kattints arra, amelyiket eldobod.`;
    document.getElementById('draft-cards').innerHTML = me.hand.map(c => cardHtml(c, 'discard')).join('');
    return;
  }

  const d = V.draft;
  const opp = V.players[OPP()].name;
  document.getElementById('draft-title').textContent = `${V.round}. kör — kártyahúzás (${d.pick}/${d.size})`;
  document.getElementById('draft-sub').textContent = d.chosen !== null
    ? `Várakozás: ${opp} még választ…`
    : d.pick > 1
      ? `Ezeket ${opp} adta át. Válassz egyet, a többit visszaadod.`
      : d.size > 2 ? 'Válassz egy lapot. A maradékot továbbadod az ellenfelednek.' : 'Válassz egy lapot. A másikat továbbadod az ellenfelednek.';
  document.getElementById('draft-cards').innerHTML = d.pack.map(c =>
    cardHtml(c, ['big', d.chosen === c.uid && 'chosen', d.chosen !== null && d.chosen !== c.uid && 'dimmed'].filter(Boolean).join(' '))
  ).join('');
  document.getElementById('draft-hand').innerHTML =
    me.hand.length ? me.hand.map(c => cardHtml(c, 'mini')).join('') : '<span class="muted">Még üres.</span>';
  document.getElementById('draft-hand-label').textContent = `A kezed (${me.hand.length}/${HAND_LIMIT})`;
}

function renderCenter() {
  if (!V) return;
  const me = V.players[ME];
  const opp = V.players[OPP()];
  const msg = document.getElementById('message');
  const clash = document.getElementById('clash');

  const rEl = document.getElementById('round');
  const tiredNext = fatigueDmg(V.round + 1);
  rEl.textContent = `${V.round}. kör` + (fatigueDmg(V.round) ? ` · 😩 Fáradtság −${fatigueDmg(V.round)}` : '');
  rEl.title = tiredNext ? `Fáradtság: a következő kör elején mindkét játékos ${tiredNext} életpontot veszít` : `A(z) ${FATIGUE_ROUND}. körtől fáradtság: mindkét játékos körönként egyre több életpontot veszít (1, 2, 3, ...)`;
  const phaseIdx = { draft: 0, discard: 0, place: 1, reveal: 2, over: 2 }[V.phase];
  document.querySelectorAll('#phases .ph').forEach((el, k) => {
    el.classList.toggle('active', k === phaseIdx);
    el.classList.toggle('done', k < phaseIdx);
  });

  switch (V.phase) {
    case 'draft':
      msg.innerHTML = '🃏 <b>Lapválasztás</b><br><small>Válassz egy lapot a felugró ablakban.</small>';
      clash.innerHTML = '';
      break;
    case 'discard':
      msg.innerHTML = me.hand.length > HAND_LIMIT ? '🗑️ <b>Túl sok lap</b><br><small>Dobj el a felugró ablakban.</small>' : `⏳ <b>Várakozás</b><br><small>${esc(opp.name)} lapot dob el…</small>`;
      clash.innerHTML = '';
      break;
    case 'place': {
      if (isRolling()) msg.innerHTML = '🎲 <b>Gurulnak a kockák…</b>';
      else if (V.submitted[ME]) {
        msg.innerHTML = `✔ <b>Leadtad a lépésed</b><br><small>${V.submitted[OPP()] ? 'Mindjárt jön a felfedés…' : `Várakozás: ${esc(opp.name)} még gondolkodik…`}</small>`;
      } else if (ui.dispelPick) {
        const owned = DISPELLABLE.filter(t => abil(V.players[OPP()], t) > 0);
        msg.innerHTML = `🕊️ <b>Feloldás</b><br><small>Melyik képességét veszed el?</small><div class="dispel-picks">` +
          owned.map(t => `<button class="btn small" data-dispel-pick="${t}">${CARDS[t].glyph} ${CARDS[t].name}${abil(V.players[OPP()], t) > 1 ? ` ×${abil(V.players[OPP()], t)}` : ''}</button>`).join('') + '</div>';
      } else if (ui.targeting !== null) {
        const card = W && W.hand.find(c => c.uid === ui.targeting);
        msg.innerHTML = `🎯 <b>${ui.targeting === 'fortune' ? 'Szerencse kovácsa' : card ? cardName(card) : ''}</b><br><small>Kattints egy kockára (a mana sorban lévőkre nem lehet). Esc: mégse.</small>`;
      } else {
        const left = W ? trayDice(W).length : 0;
        msg.innerHTML = `🎲 <b>Te jössz</b><br><small>Helyezd el a kockáidat, játssz ki lapokat, majd kattints a <b>Kör vége</b> gombra.</small>` +
          (left ? `<div class="msg-warn">⚠ Még ${left} kocka a tálcán (ezek elvesznek, ha ott maradnak)</div>` : '') +
          `<div class="msg-opp">${esc(opp.name)}: ${V.submitted[OPP()] ? '✔ már döntött' : '… még gondolkodik'}</div>`;
      }
      clash.innerHTML = '';
      break;
    }
    case 'reveal':
    case 'over': {
      if (V.last) {
        clash.innerHTML = scoreboard();
      } else clash.innerHTML = '';
      if (V.phase === 'over') {
        const tb = V.tiebreak ? '<br><small>Mindketten elestetek, de neki több életpontja maradt.</small>' : '';
        msg.innerHTML = V.winner === 'draw'
          ? '🤝 <b>Döntetlen</b><br><small>Mindketten elestetek, ugyanannyi életponttal!</small>'
          : V.winner === ME ? `🏆 <b>Nyertél!</b>${tb.replace('neki', 'neked') || '<br><small>Gratulálok!</small>'}` : `💀 <b>${esc(opp.name)} nyert</b>${tb || '<br><small>Legközelebb sikerül!</small>'}`;
      } else {
        msg.innerHTML = '✨ <b>Felfedés</b><br><small>Lent látod, hogyan alakult a kör.</small>';
      }
    }
  }

  if (ui.anim && ui.caption) msg.innerHTML = `<span class="caption">${ui.caption}</span>`;
  if (ui.notice) msg.innerHTML = `<span class="notice">${esc(ui.notice)}</span>`;

  const next = document.getElementById('next');
  const restart = document.getElementById('restart');
  next.hidden = V.phase !== 'reveal';
  restart.hidden = V.phase !== 'over';
  const waiting = V.ready[ME] && !V.ready[OPP()];
  next.disabled = restart.disabled = !!V.ready[ME];
  next.textContent = waiting ? `Várakozás: ${opp.name}…` : 'Következő kör';
  restart.textContent = waiting ? `Várakozás: ${opp.name}…` : 'Új játék';
  if (ui.anim) {
    next.hidden = V.phase !== 'reveal';
    restart.hidden = V.phase !== 'over';
    next.disabled = restart.disabled = false;
    next.textContent = restart.textContent = 'Kihagyás ⏭';
  }
  renderLog();
  msg.dataset.phase = V.phase;
}

// A kör eredménye két oszlopban (te | ellenfél); animáció közben lépésenként telik meg
function scoreboard() {
  const L = V.last;
  const ids = [ME, OPP()];
  const P = V.players;
  const shown = step => !ui.anim || ui.anim.shown.has(step);
  const dash = '<span class="pending">·</span>';
  const cell = (step, html) => (shown(step) ? html : dash);
  const tag = t => (t ? ` <small class="tag">${t}</small>` : '');
  const row = (label, tip, f) => `<tr><th data-tip="${tip}">${label}</th>${ids.map(i => `<td>${f(i)}</td>`).join('')}</tr>`;

  const atk = i => {
    const s = L.stats[i], t = [];
    if (s.rageMul > 1) t.push('×' + s.rageMul);
    if (s.frozen) t.push('❄ felezve');
    if (s.bonus && s.bonus[1]) t.push('+' + s.bonus[1] + ' bónusz');
    return cell('atk' + i, `<b class="a">${s.attack}</b>${tag(t.join(', '))}`);
  };
  const def = i => {
    const s = L.stats[i], t = [];
    if (s.shieldMul > 1) t.push('×' + s.shieldMul);
    if (L.stats[1 - i].pierce) t.push('🏹 áttörve');
    if (s.bonus && s.bonus[2]) t.push('+' + s.bonus[2] + ' bónusz');
    return cell('atk' + (1 - i), `<b class="d">${s.defense}</b>${tag(t.join(', '))}`);
  };
  const dealt = i => cell('atk' + i, L.atkDmg[1 - i] ? `<b class="hurt">${L.atkDmg[1 - i]}</b>` : '<span class="zero">0 (kivédve)</span>');
  const hp = i => cell('eff', `<b>${P[i].hp}</b> ${L.delta[i] ? `<small class="${L.delta[i] < 0 ? 'hurt' : 'heal'}">(${fmt(L.delta[i])})</small>` : '<small class="zero">(±0)</small>'}`);
  const mana = i => cell('mana', `<b class="m">${P[i].mana}</b> <small>(+${L.stats[i].mana} / −${L.stats[i].spent})</small>`);
  const cards = i => cell('cards', P[i].played.length
    ? P[i].played.map(c => `<span class="mini-chip t-${CARDS[c.type].theme}${L.cancelled[i].includes(c.uid) && (!ui.anim || ui.anim.cancelShown) ? ' cancelled' : ''}" data-tip="${esc(cardName(c))}: ${esc(CARDS[c.type].text)}">${CARDS[c.type].glyph} ${cardName(c)}</span>`).join('')
    : '<span class="zero">–</span>');

  const effects = shown('eff') && L.effects.length
    ? `<ul class="score-effects">${L.effects.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '';

  return `<div class="score">
    <div class="box-title">⚔ ${V.round}. kör eredménye</div>
    <table class="score-table">
      <thead><tr><th></th>${ids.map(i => `<th class="${i === ME ? 'me' : 'opp'}">${esc(P[i].name)}${i === ME ? ' <small>(te)</small>' : ''}</th>`).join('')}</tr></thead>
      <tbody>
        ${row('🃏 Lapok', 'A felfedett lapok. Az áthúzottat Ellenvarázs hatástalanította.', cards)}
        ${row('⚔ Támadás', 'A támadás sor értéke a lapok és a bónuszok után.', atk)}
        ${row('🛡 Védekezés', 'Ennyivel kevesebbet sebez rád az ellenfél támadása.', def)}
        ${row('🎯 Sebez', 'Okozott támadási sebzés: saját támadás − ellenfél védekezése (legalább 0).', dealt)}
        ${row('❤ Élet', 'Az életpont a kör végén, zárójelben a változás (a varázslatokkal együtt).', hp)}
        ${row('💧 Mana', 'Gyűjtött mana a kör végén; zárójelben a termelt és az elköltött mana.', mana)}
      </tbody>
    </table>
    ${effects}
  </div>`;
}

// Napló: körönként csoportosítva, a legutóbbi kör nyitva
function renderLog() {
  const box = document.getElementById('log');
  // animáció közben az aktuális kör összesítője még ne látszódjon
  const entries = V.log.filter(l => !(ui.anim && l.startsWith(`${V.round}. kör:`) && !l.includes('eldobott')));
  const key = entries.join('|');
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  const groups = new Map();
  for (const l of entries) {
    const m = l.match(/^(\d+)\. kör( eleje)?: (.*)$/);
    const r = m ? +m[1] : 0;
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(m ? { start: !!m[2], text: m[3] } : { start: false, text: l });
  }
  const fmtText = t => esc(t)
    .replace(/\[(.*?)\]/g, '<span class="log-cards">$1</span>')
    .replace(/(−\d+)/g, '<b class="hurt">$1</b>')
    .replace(/(\+\d+)/g, '<b class="heal">$1</b>')
    .replace(/±0/g, '<span class="zero">±0</span>');
  const icon = e => (/eldobott/.test(e.text) ? '🗑️' : !e.start ? '⚔' : /Átka|Átkáról/.test(e.text) ? '☠' : /Méreg/.test(e.text) ? '🐍' : /Manarúna/.test(e.text) ? '💠' : '•');
  const rounds = [...groups.keys()].sort((a, b) => b - a);
  box.innerHTML = rounds.length ? rounds.map((r, k) => {
    // a kör eleji események előre, az összesítő a végére
    const items = groups.get(r).slice().reverse();
    return `<details class="log-round" ${k === 0 || ui.logOpen.has(r) ? 'open' : ''} data-round="${r}">
      <summary>${r}. kör</summary>
      <ul>${items.map(e => `<li class="${e.start ? 'start' : /eldobott/.test(e.text) ? 'minor' : 'sum'}"><span class="ico">${icon(e)}</span><span>${e.start ? '<small class="tag">kör eleje</small> ' : !/eldobott/.test(e.text) ? '<b>Eredmény:</b> ' : ''}${fmtText(e.text)}</span></li>`).join('')}</ul>
    </details>`;
  }).join('') : '<div class="zero">Még nem történt semmi.</div>';
}

function showFloat(i, amount) {
  const el = sideEl(i);
  const tag = document.createElement('div');
  tag.className = 'dmg' + (amount > 0 ? ' heal' : '');
  tag.textContent = amount > 0 ? `+${amount}` : `−${-amount}`;
  el.appendChild(tag);
  if (amount < 0) {
    el.classList.remove('hit');
    void el.offsetWidth;
    el.classList.add('hit');
  }
  setTimeout(() => tag.remove(), 1300);
}

// =====================================================================
// FELFEDÉSI ANIMÁCIÓ: lapok → támadások → hatások → mana
// =====================================================================

function bump(el) {
  if (!el) return;
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
}

// Várakozás, ami kihagyáskor azonnal véget ér
function pause(ms) {
  return new Promise(res => {
    if (!ui.anim || ui.anim.skip) return res();
    // időzítővel (nem requestAnimationFrame-mel), hogy háttérfülön se akadjon meg
    const t0 = Date.now();
    const tick = () => (!ui.anim || ui.anim.skip || Date.now() - t0 >= ms ? res() : setTimeout(tick, 40));
    setTimeout(tick, 40);
  });
}

const center = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

// Repülő gömb egyik elemtől a másikig
function fly(fromEl, toEl, cls, label = '', ms = 650, delay = 0) {
  return new Promise(res => {
    if (!fromEl || !toEl || !ui.anim || ui.anim.skip) return res();
    const [x0, y0] = center(fromEl), [x1, y1] = center(toEl);
    const o = document.createElement('div');
    o.className = 'fx-orb ' + cls;
    o.textContent = label;
    document.body.appendChild(o);
    const lift = Math.min(120, Math.abs(x1 - x0) * 0.25 + 30);
    const a = o.animate([
      { transform: `translate(${x0}px, ${y0}px) scale(0.4)`, opacity: 0 },
      { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - lift}px) scale(1)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${x1}px, ${y1}px) scale(1.25)`, opacity: 1 },
    ], { duration: ms, delay, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'both' });
    let done = false;
    const finish = () => { if (done) return; done = true; o.remove(); res(); };
    a.onfinish = a.oncancel = finish;
    setTimeout(finish, ms + delay + 150); // háttérfülön az animáció nem fejeződik be magától
    const skipper = setInterval(() => { if (!ui.anim || ui.anim.skip) { clearInterval(skipper); a.cancel(); } else if (done) clearInterval(skipper); }, 60);
  });
}

// Ideiglenes kiemelés egy elemen
function flashEl(el, cls, ms = 900) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), ms);
}

function caption(html) {
  ui.caption = html;
  renderCenter();
}

const rowEl = (i, r) => sideEl(i).querySelectorAll('.field .row')[r];

async function playReveal(prev) {
  const L = V.last;
  const P = V.players;
  const me = ME, op = OPP();
  const A = ui.anim = { hp: prev.map(p => p.hp), mana: prev.map(p => p.mana), shown: new Set(), skip: false, cancelShown: false };
  const step = k => { A.shown.add(k); renderCenter(); };

  render();
  document.querySelector('.board').classList.add('revealing');

  // 1. Az ellenfél kockái felfordulnak
  caption('✨ <b>Felfedés!</b> Lássuk, mit léptetek…');
  sideEl(op).querySelectorAll('.field .die, .curse-zone .die, .keep-zone .die').forEach((d, k) => {
    d.style.animationDelay = (k * 60) + 'ms';
    d.classList.add('flip-in');
  });
  await pause(700);

  // 2. Kijátszott lapok
  const anyCards = P[me].played.length + P[op].played.length;
  if (anyCards) {
    caption('🃏 <b>Kijátszott lapok</b>');
    for (const i of [me, op]) {
      const els = sideEl(i).querySelectorAll('.played .card');
      for (const c of els) { flashEl(c, 'reveal-pop', 700); await pause(260); }
    }
    step('cards');
    if (L.cancelled.some(x => x.length)) {
      A.cancelShown = true;
      render();
      caption('🚫 <b>Ellenvarázs!</b> Egy lap hatástalanná vált.');
      await pause(900);
    }
    await pause(400);
  } else step('cards');

  // 3. Rombolás / Gyengítés
  if (L.destroyed.some(x => x.length)) {
    caption('💥 <b>Kockák semmisülnek meg</b> (Rombolás / Gyengítés)');
    [0, 1].forEach(i => L.destroyed[i].forEach(d => {
      const el = sideEl(i).querySelector(`.field .die[data-die="${d}"]`);
      if (el) flashEl(el, 'smash', 900);
    }));
    await pause(1000);
  }

  // 4. Támadások
  for (const att of [me, op]) {
    const def = 1 - att;
    const sa = L.stats[att], sd = L.stats[def];
    const dmg = L.atkDmg[def];
    const atkRow = rowEl(att, 1), defRow = rowEl(def, 2);
    if (!sa.attack) {
      caption(`⚔ <b>${esc(P[att].name)}</b> nem támadott.`);
      step('atk' + att);
      await pause(700);
      continue;
    }
    flashEl(atkRow, 'fx-glow', 1400);
    caption(`⚔ <b>${esc(P[att].name)}</b> támad: <span class="a">${sa.attack}</span>`);
    await pause(450);
    flashEl(defRow, 'fx-glow-def', 1400);
    await fly(atkRow.querySelector('.row-val'), sd.defense && !sa.pierce ? defRow.querySelector('.row-val') : sideEl(def).querySelector('.hp'), 'atk', '⚔', 700);
    if (sd.defense && !sa.pierce) {
      flashEl(defRow, 'fx-block', 600);
      caption(`🛡 <b>${esc(P[def].name)}</b> véd: <span class="d">${sd.defense}</span> → ` +
        (dmg ? `<span class="hurt">${dmg} sebzés</span>` : '<b>teljesen kivédve!</b>'));
    } else {
      caption(sa.pierce ? `🏹 Áttörés! A védekezés nem számít → <span class="hurt">${dmg} sebzés</span>`
        : `Nincs védekezés → <span class="hurt">${dmg} sebzés</span>`);
    }
    if (dmg) {
      if (sd.defense && !sa.pierce) await fly(defRow.querySelector('.row-val'), sideEl(def).querySelector('.hp'), 'atk small', '', 350);
      A.hp[def] = Math.max(0, A.hp[def] - dmg);
      render();
      showFloat(def, -dmg);
    } else {
      showFloatText(def, 'Kivédve!', 'blocked');
    }
    step('atk' + att);
    await pause(900);
  }

  // 5. Egyéb hatások (Villám, Gyógyítás, Tükörpajzs…)
  const rest = [0, 1].map(i => L.delta[i] + L.atkDmg[i]);
  if (L.effects.length || rest.some(Boolean)) {
    caption('🔮 <b>Varázslatok hatása</b>');
    step('eff');
    for (const i of [me, op]) {
      if (!rest[i]) continue;
      A.hp[i] = P[i].hp;
      render();
      showFloat(i, rest[i]);
      await pause(500);
    }
    await pause(700);
  } else step('eff');

  // 6. Mana
  const flows = [];
  for (const i of [me, op]) {
    const gain = L.stats[i].mana, spentM = L.stats[i].spent;
    const badge = sideEl(i).querySelector('.mana-badge');
    if (gain) {
      const n = Math.min(6, Math.max(2, Math.round(gain / 2)));
      for (let k = 0; k < n; k++) flows.push(fly(rowEl(i, 0).querySelector('.row-val'), badge, 'mana', '', 600, k * 70));
    }
    if (spentM) flows.push(fly(badge, sideEl(i).querySelector('.cards-label'), 'spend', '', 600, 200));
  }
  if (flows.length) {
    caption(`💧 <b>Mana:</b> ${esc(P[me].name)} +${L.stats[me].mana} / −${L.stats[me].spent}`);
    step('mana');
    await Promise.all(flows);
  } else step('mana');
  A.mana = P.map(p => p.mana);
  [me, op].forEach(i => bump(sideEl(i).querySelector('.mana-badge')));
  render();
  await pause(500);

  // vége
  document.querySelector('.board').classList.remove('revealing');
  ui.anim = null;
  ui.caption = '';
  render();
}

function showFloatText(i, text, cls) {
  const tag = document.createElement('div');
  tag.className = 'dmg ' + cls;
  tag.textContent = text;
  sideEl(i).appendChild(tag);
  setTimeout(() => tag.remove(), 1300);
}

// Teli sor: animált keret a három kocka körül
function drawRing(rowEl, bonus) {
  const ring = rowEl.querySelector('.row-ring');
  if (!ring) return;
  // SVG elemen a hidden csak attribútumként működik
  if (!bonus) { ring.setAttribute('hidden', ''); ring.dataset.b = ''; return; }
  const cells = rowEl.querySelectorAll('.cell');
  const a = cells[0], b = cells[2];
  const pad = 5;
  const x = a.offsetLeft - pad, y = a.offsetTop - pad;
  const w = b.offsetLeft + b.offsetWidth - a.offsetLeft + 2 * pad, h = a.offsetHeight + 2 * pad;
  Object.assign(ring.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  const key = `${bonus}|${w}|${h}`;
  if (ring.dataset.b === key && !ring.hasAttribute('hidden')) return;
  const fresh = !ring.dataset.b || ring.dataset.b.split('|')[0] !== String(bonus);
  ring.dataset.b = key;
  ring.removeAttribute('hidden');
  ring.setAttribute('viewBox', `0 0 ${w} ${h}`);
  ring.classList.toggle('same', bonus >= FULL_ROW_BONUS + SAME_ROW_BONUS);
  ring.innerHTML = `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="13" pathLength="100"${fresh ? ' class="draw"' : ''}/>`;
}

const TIPS = {
  hp: `<b>Életpont</b><br>Mindkét játékos ${MAX_HP} életponttal indul. Aki 0-ra esik, veszít.`,
  manaBank: '<b>Összegyűjtött mana</b><br>A mana sor értéke minden körben hozzáadódik. Ebből fizeted a lapokat, a maradék a következő körökre is megmarad.',
  mana: '<b>Mana sor</b><br>Az ide tett kockák összege manát ad, amit már ebben a körben elkölthetsz.<br>A mana sorban lévő kockára nem hat az Újradobás, a Kockafordítás és a Sorsfordító.',
  attack: `<b>Támadás sor</b><br>Minden kocka ${NUM.fightDie}-szeres értéket ér, ezek összege a támadásod. Az ellenfél ennyit sebződik, mínusz az ő védekezése (legalább 0).`,
  defense: `<b>Védekezés sor</b><br>Minden kocka ${NUM.fightDie}-szeres értéket ér, ezek összege a védekezésed. Ennyivel kevesebbet sebez rád az ellenfél támadása.<br>Ha a sorban 3 kocka van, a Villám és a Tűzgolyó sebzésének felét is kivédi.`,
  bonus: `<b>Sorbónusz</b><br>Ha egy sorban 3 kocka van: +${FULL_ROW_BONUS}.<br>Ha a három kocka egyforma: még +${SAME_ROW_BONUS}.<br>Ha a Rombolás vagy a Gyengítés elvesz egy kockát, a bónusz is elvész.`,
  curse: `<b>Átok</b><br>Az ide tett kockák ${CURSE_ROUNDS} körre kikerülnek a dobásodból. Ezalatt minden kör elején az ellenfél kockánként ${CURSE_DMG} sebzést kap, utána a kockák visszatérnek.`,
  keep: '<b>Átvitel</b><br>Egy kockát félretehetsz (Időkapszulával hármat): ebben a körben nem számít, de a következő körben eggyel nagyobb értékkel (legfeljebb 6) a dobásod mellé kapod (plusz kockaként). Az ellenfél Pecsétje elveheti.',
  rune: '<b>Manarúna</b><br>Minden kör elején ennyi manát kapsz ingyen.',
  tray: '<b>Tálca</b><br>Az itt maradt kockák ebben a körben nem számítanak, és elvesznek.',
  dice: 'Ennyi kockával dobsz körönként. A Plusz kocka növeli, az Átok csökkenti.',
  poison: `<b>Méreg</b><br>Minden kör elején ${NUM.poison} sebzés, amíg tart.`,
  played: '<b>Kijátszott lapok</b><br>Az azonnali lapok (pl. Újradobás) már hatottak. A többi a felfedéskor hat. Kattintással visszaveheted, amíg le nem adod a kört.',
  hand: `<b>Kéz</b><br>Legfeljebb ${HAND_LIMIT} lap lehet nálad. A többletet a húzás után el kell dobnod. A ki nem játszott lapok megmaradnak.`,
  rules: `<b>Szabályok röviden</b><br>
    • Az első körben 3, utána minden kör elején 2 lapot húztok: választasz egyet, a többit továbbadod.<br>
    • Ezután dobsz, és a kockákat a mana, támadás és védekezés sorba teszed. Lapokat is kijátszhatsz.<br>
    • Mindketten egyszerre lépnek, és a lépések a felfedésig rejtve maradnak.<br>
    • Sebzés = támadás − az ellenfél védekezése.<br>
    • Teli sor: +${FULL_ROW_BONUS}. Három egyforma kocka egy sorban: még +${SAME_ROW_BONUS}.<br>
    • Egy kockát átvihetsz a következő körre.<br>
    • ${MAX_HP} életponttal indultok. Aki 0-ra esik, veszít.`,
};

// Egyetlen lebegő súgódoboz minden [data-tip] elemhez
function initTips() {
  const tip = document.createElement('div');
  tip.id = 'tip';
  tip.hidden = true;
  document.body.appendChild(tip);
  let cur = null;
  const show = el => {
    cur = el;
    tip.innerHTML = el.dataset.tip;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    let x = r.left + r.width / 2 - t.width / 2;
    x = Math.max(8, Math.min(window.innerWidth - t.width - 8, x));
    let y = r.top - t.height - 8;
    if (y < 8) y = r.bottom + 8;
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  };
  document.addEventListener('mouseover', e => {
    const el = e.target.closest('[data-tip]');
    if (el === cur) return;
    if (!el || !el.dataset.tip) { cur = null; tip.hidden = true; return; }
    show(el);
  });
  document.addEventListener('scroll', () => { cur = null; tip.hidden = true; }, true);
  // érintőképernyőn: hosszú nyomás helyett a „?” gombra koppintás
  document.getElementById('btn-rules').addEventListener('click', e => {
    e.stopPropagation();
    if (cur === e.currentTarget && !tip.hidden) { cur = null; tip.hidden = true; } else show(e.currentTarget);
  });
  document.getElementById('btn-rules').dataset.tip = TIPS.rules;
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---- Menü és kapcsolat UI ----

function menuStatus(text) { document.getElementById('menu-status').textContent = text; }
function hideMenu() { document.getElementById('menu').hidden = true; }
function setConnLabel(text) {
  const el = document.getElementById('conn');
  el.textContent = text;
  el.hidden = !text;
}
function showBanner(text) {
  const b = document.getElementById('banner');
  b.textContent = text;
  b.hidden = false;
}
function hideBanner() { document.getElementById('banner').hidden = true; }

function initMenu() {
  const nameInput = document.getElementById('menu-name');
  nameInput.value = localStorage.getItem('md-name') || '';
  const saveName = () => {
    const n = nameInput.value.trim();
    if (n) localStorage.setItem('md-name', n);
  };
  nameInput.addEventListener('input', saveName);

  document.getElementById('btn-bot').addEventListener('click', () => { saveName(); startBotGame(); });
  document.getElementById('btn-host').addEventListener('click', () => { saveName(); hostGame(); });
  document.getElementById('btn-join').addEventListener('click', () => { saveName(); joinGame(document.getElementById('menu-code').value); });
  document.getElementById('menu-code').addEventListener('keydown', e => {
    if (e.key === 'Enter') { saveName(); joinGame(e.target.value); }
  });
  document.getElementById('btn-copy').addEventListener('click', async () => {
    const link = document.getElementById('host-link');
    try { await navigator.clipboard.writeText(link.value); }
    catch { link.select(); document.execCommand('copy'); }
    document.getElementById('btn-copy').textContent = 'Másolva ✔';
  });
  document.getElementById('btn-leave').addEventListener('click', () => {
    if (mode && mode !== 'bot' && !confirm('Biztosan kilépsz? Az online játék megszakad.')) return;
    location.href = location.pathname;
  });

  const code = new URLSearchParams(location.search).get('join');
  if (code) {
    document.getElementById('menu-code').value = code.toUpperCase();
    document.getElementById('join-hint').hidden = false;
    document.getElementById('btn-host').hidden = true;
    nameInput.focus();
  }
}

// ---- Billentyűk ----

const nextOrSkip = () => (ui.anim ? (ui.anim.skip = true) : readyUp());
document.getElementById('next').addEventListener('click', nextOrSkip);
document.getElementById('restart').addEventListener('click', nextOrSkip);

// Feloldás: képesség kiválasztása a középső panelen
document.addEventListener('click', e => {
  const b = e.target.closest('[data-dispel-pick]');
  if (!b || !ui.dispelPick || !W) return;
  W.dispel[ui.dispelPick] = b.dataset.dispelPick;
  ui.dispelPick = null;
  flash(`Feloldás: ${CARDS[b.dataset.dispelPick].name}`);
  render();
});

document.addEventListener('keydown', e => {
  if (!V || !document.getElementById('menu').hidden) return;
  if (e.target.tagName === 'INPUT') return;
  if (V.phase === 'draft' && V.draft && ['1', '2', '3'].includes(e.key)) {
    const c = V.draft.pack[+e.key - 1];
    if (c) pickDraft(c.uid);
    return;
  }
  if (V.phase === 'discard') {
    const c = V.players[ME].hand[+e.key - 1];
    if (c) discard(c.uid);
    return;
  }
  if (e.key === 'Escape' && ui.targeting !== null) { ui.targeting = null; return render(); }
  if (['1', '2', '3', '4', '5'].includes(e.key)) return placeInRow(+e.key - 1);
  if (e.key !== ' ' && e.key !== 'Enter') return;
  e.preventDefault();
  if (V.phase === 'place') endTurn();
  else nextOrSkip();
});

document.getElementById('log').addEventListener('toggle', e => {
  const r = +e.target.dataset.round;
  if (e.target.open) ui.logOpen.add(r); else ui.logOpen.delete(r);
}, true);

buildSides();
initTips();
initMenu();
