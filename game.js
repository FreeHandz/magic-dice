'use strict';
// A lapok definíciója és képei: cards.js

// ---- Szabályok ----
const MAX_HP = 40;
const START_DICE = 5;
const DRAFT_SIZE = 3;
const HAND_LIMIT = 5;
const HUMAN = 0;
const BOT = 1;

// A rács sorai felülről lefelé: mezők 0-2, 3-5, 6-8
const ROWS = [
  { key: 'mana', label: 'Mana', ico: '💧' },
  { key: 'attack', label: 'Támadás', ico: '⚔' },
  { key: 'defense', label: 'Védekezés', ico: '🛡' },
];
const CURSE_ROW = 3;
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

// ---- Állapot ----
// Kör: [Átok/Méreg sebzés] -> 'draft' -> ['discard'] -> 'roll' -> 'rolling' -> 'place' -> 'reveal' | 'over'
let state;
let rolling = false;
let uidSeq = 0;
let noticeTimer = null;

function newPlayer(name) {
  return {
    name,
    hp: MAX_HP,
    mana: 0,
    diceCount: START_DICE,
    curse: 0,       // Átok kártyáin lévő kockák száma (sebzés az ellenfélnek körönként)
    poison: 0,      // ennyi körön át kap még 2 méregsebzést
    hand: [],
    played: [],
    dice: [],
    slots: Array(9).fill(null),
    curseDice: [],
  };
}

function newGame() {
  const prevName = state ? state.players[HUMAN].name : 'Játékos';
  state = {
    players: [newPlayer(prevName), newPlayer('Bot')],
    round: 1,
    phase: 'draft',
    selected: null,
    targeting: null, // célzó lap uid-ja
    draft: null,
    winner: null,
    last: null,
    notice: '',
    log: [],
  };
  startRound();
}

// ---- Segédfüggvények ----

const rollDie = () => 1 + Math.floor(Math.random() * 6);
const makeCard = type => ({ uid: ++uidSeq, type });
const drawCard = () => makeCard(CARD_TYPES[Math.floor(Math.random() * CARD_TYPES.length)]);
const cost = c => CARDS[c.type].cost;
const kindOf = c => CARDS[c.type].kind;
const cardName = c => CARDS[c.type].name;
const sumCells = (p, cells) => cells.reduce((s, k) => s + (p.slots[k] === null ? 0 : p.dice[p.slots[k]]), 0);
const rowSum = (p, r) => sumCells(p, [0, 1, 2].map(c => r * 3 + c));
const spent = p => p.played.reduce((s, c) => s + cost(c), 0);
const available = p => p.mana + rowSum(p, 0) - spent(p);
const countPlayed = (p, t) => p.played.filter(c => c.type === t).length;
const hasPlayed = (p, t) => countPlayed(p, t) > 0;
const trayDice = p => p.dice.map((_, i) => i).filter(i => !p.slots.includes(i) && !p.curseDice.includes(i));
const curseMax = p => p.dice.length - 1;
const onMana = (p, d) => MANA_CELLS.includes(p.slots.indexOf(d));
const human = () => state.players[HUMAN];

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
  return 'tray';
}

function flash(text) {
  state.notice = text;
  renderCenter();
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { state.notice = ''; renderCenter(); }, 3000);
}

// ---- Kör eleje: Átok és Méreg, majd draft ----

function startRound() {
  const hits = [0, 0];
  state.players.forEach((p, i) => {
    const o = state.players[1 - i];
    if (p.curse) {
      o.hp = Math.max(0, o.hp - p.curse);
      hits[1 - i] += p.curse;
      state.log.unshift(`${state.round}. kör eleje: ${p.name} Átka → ${o.name} −${p.curse} (${o.hp})`);
    }
  });
  state.players.forEach((p, i) => {
    if (p.poison > 0) {
      p.hp = Math.max(0, p.hp - 2);
      p.poison--;
      hits[i] += 2;
      state.log.unshift(`${state.round}. kör eleje: Méreg → ${p.name} −2 (${p.hp})`);
    }
  });
  render();
  hits.forEach((h, i) => h && showFloat(i, -h));
  if (checkOver()) return render();
  startDraft();
}

function checkOver() {
  const [me, bot] = state.players;
  if (me.hp > 0 && bot.hp > 0) return false;
  state.phase = 'over';
  state.winner = me.hp === 0 && bot.hp === 0 ? 'draw' : me.hp === 0 ? BOT : HUMAN;
  return true;
}

// ---- Draft: egy körben minden lapfajtából csak egy kerül a draftba ----

function startDraft() {
  const types = shuffle([...CARD_TYPES]).slice(0, DRAFT_SIZE * 2);
  state.draft = {
    packs: [types.slice(0, DRAFT_SIZE).map(makeCard), types.slice(DRAFT_SIZE).map(makeCard)],
    pick: 1,
  };
  state.phase = 'draft';
  render();
}

function humanPick(uid) {
  const d = state.draft;
  if (state.phase !== 'draft' || !d) return;
  const [me, bot] = state.players;
  const i = d.packs[0].findIndex(c => c.uid === uid);
  if (i < 0) return;

  me.hand.push(d.packs[0].splice(i, 1)[0]);
  bot.hand.push(d.packs[1].splice(botChooseCard(bot, d.packs[1]), 1)[0]);
  d.packs.reverse(); // a maradékot továbbadjuk
  d.pick++;

  if (d.packs[0].length === 1) {
    const gift = d.packs[0].pop();
    me.hand.push(gift);
    bot.hand.push(d.packs[1].pop());
    state.draft = null;
    botDiscard(bot);
    state.phase = me.hand.length > HAND_LIMIT ? 'discard' : 'roll';
    flash(`Az utolsó lapot is megkaptad: ${cardName(gift)}.`);
  }
  render();
}

function discardCard(uid) {
  if (state.phase !== 'discard') return;
  const me = human();
  const i = me.hand.findIndex(c => c.uid === uid);
  if (i < 0) return;
  const [card] = me.hand.splice(i, 1);
  state.log.unshift(`${state.round}. kör: ${me.name} eldobta: ${cardName(card)}`);
  if (me.hand.length <= HAND_LIMIT) state.phase = 'roll';
  render();
}

// ---- Dobás ----

async function roll() {
  if (rolling || state.phase !== 'roll') return;
  rolling = true;

  for (const p of state.players) {
    p.dice = Array(p.diceCount).fill(1);
    p.slots.fill(null);
    p.curseDice = [];
    p.played = [];
  }
  state.selected = null;
  state.targeting = null;
  state.last = null;
  state.phase = 'rolling';
  render();

  const me = human();
  const end = performance.now() + 650;
  while (performance.now() < end) {
    me.dice = me.dice.map(rollDie);
    renderTray(HUMAN);
    await wait(70);
  }

  me.dice = Array.from({ length: me.diceCount }, rollDie);
  const bot = state.players[BOT];
  bot.dice = Array.from({ length: bot.diceCount }, rollDie);
  botPlan(bot, me);

  rolling = false;
  state.phase = 'place';
  state.selected = 0;
  render();
}

// ---- Elhelyezés ----

function place(die, target) {
  if (state.phase !== 'place') return;
  const p = human();
  const from = locate(p, die);
  if (from === target) return;

  if (target === 'curse') {
    if (!hasPlayed(p, 'curse')) return;
    if (p.curseDice.length >= curseMax(p)) return flash('Legalább egy kockának a dobásodban kell maradnia.');
    if (typeof from === 'number') p.slots[from] = null;
    p.curseDice.push(die);
  } else {
    const occupant = p.slots[target];
    if (from === 'curse') p.curseDice = p.curseDice.filter(x => x !== die);
    else if (typeof from === 'number') p.slots[from] = occupant;
    p.slots[target] = die;
  }
  selectNextInTray();
  render();
}

function placeInRow(r) {
  if (state.phase !== 'place') return;
  const p = human();
  const die = state.selected ?? trayDice(p)[0];
  if (die === undefined || die === null) return;
  if (r === CURSE_ROW) return place(die, 'curse');
  const free = [0, 1, 2].map(c => r * 3 + c).find(k => p.slots[k] === null);
  if (free === undefined) return;
  place(die, free);
}

function unplace(die) {
  if (state.phase !== 'place') return;
  const p = human();
  const from = locate(p, die);
  if (typeof from === 'number') p.slots[from] = null;
  else if (from === 'curse') p.curseDice = p.curseDice.filter(x => x !== die);
  state.selected = die;
  render();
}

function selectNextInTray() {
  const tray = trayDice(human());
  state.selected = tray.length ? tray[0] : null;
}

// ---- Lapok kijátszása ----

function playCard(uid) {
  if (state.phase !== 'place') return;
  const p = human();
  const idx = p.hand.findIndex(c => c.uid === uid);
  if (idx < 0) return;
  const card = p.hand[idx];

  if (state.targeting === uid) { state.targeting = null; return render(); }
  if (available(p) < cost(card)) return flash(notEnough(card, p));

  if (kindOf(card) === 'target') {
    state.targeting = uid;
    return render();
  }

  p.hand.splice(idx, 1);
  state.targeting = null;
  if (kindOf(card) === 'instant') {
    card.locked = true;
    p.played.push(card);
    applyInstant(p, card);
  } else {
    p.played.push(card);
    if (card.type === 'curse') flash('Átok: tegyél kockákat az Átok sorba (vagy 4-es billentyű).');
  }
  render();
}

function applyInstant(p, card) {
  if (card.type === 'lucky') {
    p.dice.push(rollDie());
    if (p === human()) {
      state.selected = p.dice.length - 1;
      flash(`Szerencsekocka: plusz egy ${p.dice[p.dice.length - 1]}-es a tálcán.`);
    }
  }
}

// Célzó lap hatása egy kockára
function applyTarget(p, type, die) {
  const old = p.dice[die];
  if (type === 'reroll') p.dice[die] = rollDie();
  else if (type === 'flip') p.dice[die] = 7 - old;
  else if (type === 'fate') p.dice[die] = 6;
  return old;
}

function targetDie(die) {
  const p = human();
  const idx = p.hand.findIndex(c => c.uid === state.targeting);
  if (idx < 0) { state.targeting = null; return render(); }
  const card = p.hand[idx];
  if (onMana(p, die)) return flash('A mana sorban lévő kockára ez a lap nem használható.');
  if (available(p) < cost(card)) { state.targeting = null; render(); return flash(notEnough(card, p)); }
  p.hand.splice(idx, 1);
  card.locked = true;
  p.played.push(card);
  state.targeting = null;
  const old = applyTarget(p, card.type, die);
  render();
  flash(`${cardName(card)}: ${old} → ${p.dice[die]}`);
  const el = sideEl(HUMAN).querySelector(`.die[data-die="${die}"]`);
  if (el) el.classList.add('rerolled');
}

function unplayCard(uid) {
  if (state.phase !== 'place') return;
  const p = human();
  const i = p.played.findIndex(c => c.uid === uid);
  if (i < 0) return;
  const card = p.played[i];
  if (card.locked) return flash(`A(z) ${cardName(card)} már hatott, nem vehető vissza.`);
  p.played.splice(i, 1);
  p.hand.push(card);
  if (card.type === 'curse' && !hasPlayed(p, 'curse')) p.curseDice = [];
  render();
}

const notEnough = (card, p) =>
  `Nincs elég manád: a(z) ${cardName(card)} ${cost(card)} manába kerül, neked ${Math.max(0, available(p))} van.`;

// ---- Kiértékelés ----

function endTurn() {
  if (state.phase !== 'place') return;
  const me = human();
  if (available(me) < 0) {
    return flash('Nincs elég manád a kijátszott lapokra. Tegyél több kockát a mana sorba, vagy vegyél vissza egy lapot.');
  }
  state.targeting = null;
  const P = state.players;
  const effects = [];

  // 0. Ellenvarázs: az ellenfél legdrágább, felfedéskor ható lapja hatástalan
  const cancelled = [new Set(), new Set()];
  P.forEach((p, i) => {
    const o = P[1 - i];
    for (let n = countPlayed(p, 'counter'); n > 0; n--) {
      const cand = o.played.filter(c => kindOf(c) === 'reveal' && c.type !== 'counter' && !cancelled[1 - i].has(c.uid));
      if (!cand.length) break;
      const best = cand.reduce((a, b) => (cost(b) > cost(a) ? b : a));
      cancelled[1 - i].add(best.uid);
      effects.push(`🚫 ${p.name} Ellenvarázsa hatástalanítja: ${o.name} – ${cardName(best)}`);
    }
  });
  const act = (i, t) => P[i].played.filter(c => c.type === t && !cancelled[i].has(c.uid)).length;

  // 1. Rombolás / Gyengítés: kockák elvesznek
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
  const liveSum = (i, cells) => cells.map(c => P[i].slots[c])
    .filter(d => d !== null && !destroyed[i].includes(d))
    .reduce((s, d) => s + P[i].dice[d], 0);

  // 2. Támadás és védekezés: fix bónuszok, majd duplázás, majd Fagyasztás
  const stats = P.map((p, i) => {
    const rageMul = 2 ** act(i, 'rage');
    const shieldMul = 2 ** act(i, 'shield');
    let attack = (liveSum(i, ATTACK_CELLS) + 6 * act(i, 'sharpen') + 10 * act(i, 'bloodlust')) * rageMul;
    const defense = (liveSum(i, DEFENSE_CELLS) + 6 * act(i, 'stoneskin')) * shieldMul;
    return { mana: rowSum(p, 0), attack, defense, rageMul, shieldMul, spent: spent(p) };
  });
  P.forEach((p, i) => {
    for (let k = 0; k < act(1 - i, 'freeze'); k++) stats[i].attack = Math.floor(stats[i].attack / 2);
    stats[i].frozen = act(1 - i, 'freeze');
  });

  // 3. Támadási sebzés (atkDmg[i] = amennyit i kap)
  const atkDmg = [0, 1].map(i => {
    const o = 1 - i;
    const def = act(o, 'pierce') ? 0 : stats[i].defense;
    stats[o].pierce = act(o, 'pierce') > 0;
    let d = Math.max(0, stats[o].attack - def);
    if (d && act(i, 'barrier')) { effects.push(`🔮 ${P[i].name} Varázsburája elnyelt ${d} sebzést`); d = 0; }
    return d;
  });

  // 4. Életpont-változások (egyszerre)
  const delta = [-atkDmg[0], -atkDmg[1]];
  P.forEach((p, i) => {
    const o = P[1 - i];
    if (act(i, 'mirror') && atkDmg[i]) {
      const r = Math.floor(atkDmg[i] / 2);
      delta[1 - i] -= r;
      effects.push(`🪞 Tükörpajzs: ${o.name} −${r}`);
    }
    if (act(i, 'vampire') && atkDmg[1 - i]) {
      const h = Math.floor(atkDmg[1 - i] / 2);
      delta[i] += h;
      effects.push(`🦇 Vámpírharapás: ${p.name} +${h}`);
    }
    const direct = 4 * act(i, 'bolt') + 9 * act(i, 'fireball');
    if (direct) { delta[1 - i] -= direct; effects.push(`⚡ Varázssebzés: ${o.name} −${direct}`); }
    if (act(i, 'bloodlust')) { delta[i] -= 4 * act(i, 'bloodlust'); effects.push(`🩸 Vérszomj: ${p.name} −${4 * act(i, 'bloodlust')}`); }
    if (act(i, 'heal')) { delta[i] += 6 * act(i, 'heal'); effects.push(`💚 Gyógyítás: ${p.name} +${6 * act(i, 'heal')}`); }
  });
  P.forEach((p, i) => { p.hp = Math.max(0, Math.min(MAX_HP, p.hp + delta[i])); });

  // 5. Mana, Manalopás
  P.forEach((p, i) => { p.mana = p.mana + stats[i].mana - stats[i].spent; });
  const steal = [0, 1].map(i => Math.min(6 * act(i, 'manasteal'), P[1 - i].mana));
  P.forEach((p, i) => {
    if (!steal[i]) return;
    p.mana += steal[i];
    P[1 - i].mana -= steal[i];
    effects.push(`💧 Manalopás: ${p.name} +${steal[i]} mana`);
  });

  // 6. Tartós hatások: Átok, Átoktörés, Plusz kocka, Méreg, Bölcsesség
  P.forEach((p, i) => {
    if (act(i, 'curse')) { p.curse += p.curseDice.length; p.diceCount -= p.curseDice.length; }
    p.diceCount += act(i, 'extra');
  });
  P.forEach((p, i) => {
    const o = P[1 - i];
    const removed = Math.min(o.curse, 2 * act(i, 'cleanse'));
    if (removed) { o.curse -= removed; o.diceCount += removed; effects.push(`🕊️ Átoktörés: ${o.name} Átkáról ${removed} kocka lekerült`); }
    if (act(i, 'poison')) { o.poison += 3 * act(i, 'poison'); effects.push(`🐍 Méreg: ${o.name} a következő körökben sebződik`); }
    for (let k = 0; k < 2 * act(i, 'wisdom'); k++) p.hand.push(drawCard());
    if (act(i, 'wisdom')) effects.push(`📜 Bölcsesség: ${p.name} +${2 * act(i, 'wisdom')} lap`);
  });

  state.last = { stats, atkDmg, delta, destroyed, cancelled, effects };
  state.selected = null;

  const cardsTxt = p => (p.played.length ? ` [${p.played.map(cardName).join(', ')}]` : '');
  state.log.unshift(
    `${state.round}. kör: ${me.name} ${fmt(delta[HUMAN])} (${me.hp})${cardsTxt(me)}, ` +
    `${P[BOT].name} ${fmt(delta[BOT])} (${P[BOT].hp})${cardsTxt(P[BOT])}`
  );

  if (!checkOver()) state.phase = 'reveal';
  render();
  delta.forEach((d, i) => d && showFloat(i, d));
}

const fmt = n => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');

function nextRound() {
  if (state.phase !== 'reveal') return;
  state.round++;
  for (const p of state.players) {
    p.dice = [];
    p.slots.fill(null);
    p.curseDice = [];
    p.played = [];
  }
  state.last = null;
  startRound();
}

// ---- Bot ----

function botCardValue(bot, card) {
  const v = {
    extra: bot.diceCount < 7 ? 7 : 1, curse: 5, fireball: 5.5, barrier: 4, pierce: 4.5, rage: 4.5,
    shield: 3.5, freeze: 4, counter: 3.5, vampire: 3.5, mirror: 3, poison: 4, bolt: 4, fate: 4,
    lucky: 4, heal: 3.5, sharpen: 3.5, stoneskin: 3, bloodlust: 3, shatter: 3, weaken: 3,
    cleanse: 2, manasteal: 2.5, wisdom: 2.5, flip: 2.5, reroll: 2,
  };
  return v[card.type] ?? 3;
}

function botChooseCard(bot, pack) {
  let best = 0, bestScore = -Infinity;
  pack.forEach((c, i) => {
    const s = botCardValue(bot, c) + Math.random() * 2.5;
    if (s > bestScore) { bestScore = s; best = i; }
  });
  return best;
}

function botDiscard(bot) {
  while (bot.hand.length > HAND_LIMIT) {
    let worst = 0;
    bot.hand.forEach((c, i) => { if (botCardValue(bot, c) < botCardValue(bot, bot.hand[worst])) worst = i; });
    bot.hand.splice(worst, 1);
  }
}

// Elhelyezés + lapok kijátszása (a játékos nem látja a felfedésig)
function botPlan(bot, opp) {
  const n = bot.dice.length;
  const order = bot.dice.map((_, i) => i).sort((x, y) => bot.dice[y] - bot.dice[x]);

  const wanted = bot.hand.length ? Math.max(...bot.hand.map(cost)) : 0;
  const need = wanted - bot.mana;
  let m = need > 10 ? 2 : need > 0 ? 1 : (Math.random() < 0.25 ? 1 : 0);
  const rest = n - m;
  let a, d;
  if (bot.hp <= opp.hp - 8) { d = Math.min(3, Math.ceil(rest / 2)); a = Math.min(3, rest - d); }
  else { a = Math.min(3, Math.ceil(rest / 2)); d = Math.min(3, rest - a); }
  let left = n - m - a - d;
  while (left > 0 && m < 3) { m++; left--; }

  const fight = [];
  let ra = a, rd = d;
  while (ra || rd) {
    if (ra) { fight.push(1); ra--; }
    if (rd) { fight.push(2); rd--; }
  }
  const manaQ = Array(m).fill(0);
  const queue = need > 6 ? [...manaQ, ...fight] : [...fight, ...manaQ];
  const used = [0, 0, 0];
  queue.forEach((row, k) => { bot.slots[row * 3 + used[row]++] = order[k]; });

  // Lapok, értékes lapok előre
  let avail = bot.mana + rowSum(bot, 0);
  const fightDice = () => [...ATTACK_CELLS, ...DEFENSE_CELLS].map(c => bot.slots[c]).filter(x => x !== null);
  const weakest = () => {
    const f = fightDice();
    return f.length ? f.reduce((x, y) => (bot.dice[y] < bot.dice[x] ? y : x)) : null;
  };
  const atk = () => rowSum(bot, 1);
  const def = () => rowSum(bot, 2);

  const wants = {
    reroll: () => { const w = weakest(); return w !== null && bot.dice[w] <= 2; },
    flip: () => { const w = weakest(); return w !== null && bot.dice[w] <= 2; },
    fate: () => { const w = weakest(); return w !== null && bot.dice[w] <= 3; },
    lucky: () => true,
    extra: () => bot.diceCount < 7,
    curse: () => n >= 5,
    rage: () => atk() >= 8,
    shield: () => def() >= 8,
    sharpen: () => atk() > 0,
    stoneskin: () => def() > 0 || bot.hp < 25,
    bloodlust: () => bot.hp > 15 && atk() >= 4,
    heal: () => bot.hp <= MAX_HP - 6,
    barrier: () => bot.hp <= 22,
    mirror: () => bot.hp <= 30,
    vampire: () => atk() >= 8,
    cleanse: () => opp.curse > 0,
    manasteal: () => opp.mana >= 4,
    pierce: () => atk() >= 8,
    counter: () => Math.random() < 0.5,
  };

  const hand = [...bot.hand].sort((x, y) => botCardValue(bot, y) - botCardValue(bot, x));
  for (const card of hand) {
    if (avail < cost(card)) continue;
    const want = wants[card.type];
    if (want && !want()) continue;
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

// ---- Megjelenítés ----

const sideEl = i => document.querySelector(`.side[data-player="${i}"]`);

function buildSides() {
  [HUMAN, BOT].forEach(i => {
    const el = sideEl(i);
    el.innerHTML = `
      <div class="side-head">
        <div class="name-row">
          <input class="name" maxlength="20" spellcheck="false" ${i === BOT ? 'readonly tabindex="-1"' : ''}>
          <span class="mana-badge" title="Összegyűjtött mana">💧 <b class="mana-val">0</b></span>
        </div>
        <div class="hp"><div class="hp-fill"></div><div class="hp-text"></div></div>
        <div class="chips"></div>
        ${i === HUMAN ? '<div class="mana-info"></div>' : ''}
      </div>
      <div class="field">
        ${ROWS.map((r, ri) => `
          <div class="row ${r.key}">
            <div class="row-label" data-row="${ri}" title="${i === HUMAN ? `Kiválasztott kocka ide (${ri + 1})` : ''}">
              <span class="ico">${r.ico}</span>${r.label}
            </div>
            ${[0, 1, 2].map(c => `<div class="cell" data-cell="${ri * 3 + c}"></div>`).join('')}
            <div class="row-val"></div>
          </div>`).join('')}
        <div class="row curse" hidden>
          <div class="row-label" data-row="${CURSE_ROW}" title="${i === HUMAN ? 'Kiválasztott kocka az Átokra (4)' : ''}">
            <span class="ico">☠</span>Átok
          </div>
          <div class="curse-zone"></div>
          <div class="row-val"></div>
        </div>
      </div>
      <div class="tray"></div>
      ${i === HUMAN ? `
        <div class="actions">
          <button class="btn roll">Dobás</button>
          <button class="btn end">Kör vége</button>
        </div>` : ''}
      <div class="cards-area">
        <div class="cards-label">Kijátszva</div>
        <div class="played"></div>
        <div class="cards-label hand-label">Kéz</div>
        <div class="hand"></div>
      </div>
    `;
  });

  const el = sideEl(HUMAN);
  el.querySelector('.roll').addEventListener('click', roll);
  el.querySelector('.end').addEventListener('click', endTurn);

  const nameInput = el.querySelector('.name');
  nameInput.addEventListener('input', () => {
    human().name = nameInput.value.trim() || 'Játékos';
    renderCenter();
  });
  nameInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') nameInput.blur();
    e.stopPropagation();
  });

  el.addEventListener('click', e => {
    if (state.phase !== 'place') return;
    const cardEl = e.target.closest('.card');
    if (cardEl) {
      const uid = +cardEl.dataset.uid;
      if (cardEl.closest('.hand')) playCard(uid);
      else if (cardEl.closest('.played')) unplayCard(uid);
      return;
    }

    const dieEl = e.target.closest('.die');
    if (dieEl && state.targeting !== null) return targetDie(+dieEl.dataset.die);

    const labelEl = e.target.closest('.row-label');
    if (labelEl) return placeInRow(+labelEl.dataset.row);

    const cellEl = e.target.closest('.cell');
    const zoneEl = e.target.closest('.curse-zone');
    const p = human();

    if (cellEl) {
      const cell = +cellEl.dataset.cell;
      const occupant = p.slots[cell];
      if (occupant !== null) return unplace(occupant);
      if (state.selected !== null) return place(state.selected, cell);
      return;
    }
    if (zoneEl) {
      if (dieEl) return unplace(+dieEl.dataset.die);
      if (state.selected !== null) return place(state.selected, 'curse');
      return;
    }
    if (dieEl) {
      const d = +dieEl.dataset.die;
      state.selected = state.selected === d ? null : d;
      render();
    }
  });

  el.addEventListener('dragstart', e => {
    const dieEl = e.target.closest('.die');
    if (!dieEl || state.phase !== 'place') return e.preventDefault();
    e.dataTransfer.setData('text/plain', dieEl.dataset.die);
    e.dataTransfer.effectAllowed = 'move';
  });
  el.addEventListener('dragover', e => {
    const target = e.target.closest('.cell, .tray, .curse-zone');
    if (!target || state.phase !== 'place') return;
    e.preventDefault();
    el.querySelectorAll('.over').forEach(x => x.classList.remove('over'));
    target.classList.add('over');
  });
  el.addEventListener('dragleave', e => {
    const target = e.target.closest('.cell, .tray, .curse-zone');
    if (target && !target.contains(e.relatedTarget)) target.classList.remove('over');
  });
  el.addEventListener('drop', e => {
    e.preventDefault();
    el.querySelectorAll('.over').forEach(x => x.classList.remove('over'));
    const die = +e.dataTransfer.getData('text/plain');
    const cellEl = e.target.closest('.cell');
    if (cellEl) place(die, +cellEl.dataset.cell);
    else if (e.target.closest('.curse-zone')) place(die, 'curse');
    else if (e.target.closest('.tray')) unplace(die);
  });

  document.getElementById('draft-cards').addEventListener('click', e => {
    const cardEl = e.target.closest('.card');
    if (!cardEl) return;
    if (state.phase === 'discard') discardCard(+cardEl.dataset.uid);
    else humanPick(+cardEl.dataset.uid);
  });
}

function dieHtml(value, idx, o = {}) {
  const on = PIPS[value];
  const cls = ['die', o.selected && 'selected', o.rolling && 'rolling', o.destroyed && 'destroyed',
    o.target && 'target', o.locked && 'locked'].filter(Boolean).join(' ');
  return `<div class="${cls}" data-die="${idx}" ${o.draggable ? 'draggable="true"' : ''}>` +
    Array.from({ length: 9 }, (_, k) => `<span class="pip${on.includes(k) ? ' on' : ''}"></span>`).join('') +
    '</div>';
}
const backHtml = (rolling = false) => `<div class="die back${rolling ? ' rolling' : ''}">?</div>`;

function cardHtml(card, extraCls = '') {
  const c = CARDS[card.type];
  return `<div class="card t-${c.theme} ${extraCls}" data-uid="${card.uid}" title="${esc(c.name)}: ${esc(c.text)}">
    <div class="card-top"><span class="card-name">${c.name}</span><span class="card-cost">${c.cost}</span></div>
    <div class="card-art">${cardArt(card.type)}</div>
    <div class="card-text">${c.text}</div>
  </div>`;
}
const cardBackHtml = () => '<div class="card back"><span>✦</span></div>';

function dieOpts(p, i, d) {
  const interactive = i === HUMAN && state.phase === 'place';
  const revealed = state.phase === 'reveal' || state.phase === 'over';
  const targeting = interactive && state.targeting !== null;
  return {
    selected: interactive && !targeting && state.selected === d,
    rolling: state.phase === 'rolling',
    draggable: interactive && !targeting,
    target: targeting && !onMana(p, d),
    locked: targeting && onMana(p, d),
    destroyed: revealed && state.last && state.last.destroyed[i].includes(d),
  };
}

function renderTray(i) {
  const p = state.players[i];
  const visible = i === HUMAN || state.phase === 'reveal' || state.phase === 'over';
  const tray = sideEl(i).querySelector('.tray');
  tray.innerHTML = p.dice.map((v, k) => {
    if (p.slots.includes(k) || p.curseDice.includes(k)) return '<div class="slot"></div>';
    return `<div class="slot">${visible ? dieHtml(v, k, dieOpts(p, i, k)) : backHtml(state.phase === 'rolling')}</div>`;
  }).join('');
}

function render() {
  const revealed = state.phase === 'reveal' || state.phase === 'over';

  state.players.forEach((p, i) => {
    const el = sideEl(i);
    const visible = i === HUMAN || revealed;
    const interactive = i === HUMAN && state.phase === 'place';

    renderTray(i);

    el.querySelectorAll('.cell').forEach(c => {
      const k = +c.dataset.cell;
      const d = p.slots[k];
      c.classList.toggle('hidden', !visible && p.dice.length > 0);
      c.innerHTML = !visible || d === null ? '' : dieHtml(p.dice[d], d, dieOpts(p, i, d));
    });
    const vals = el.querySelectorAll('.row-val');
    ROWS.forEach((_, r) => {
      let txt = '';
      if (visible && p.dice.length) {
        if (revealed && state.last) txt = [state.last.stats[i].mana, state.last.stats[i].attack, state.last.stats[i].defense][r];
        else txt = rowSum(p, r);
      }
      vals[r].textContent = txt;
    });

    const curseRow = el.querySelector('.row.curse');
    const showCurse = visible && hasPlayed(p, 'curse') && p.dice.length > 0;
    curseRow.hidden = !showCurse;
    if (showCurse) {
      el.querySelector('.curse-zone').innerHTML = p.curseDice.map(d => dieHtml(p.dice[d], d, dieOpts(p, i, d))).join('') ||
        (interactive ? '<span class="zone-hint">Ide tedd a kockákat</span>' : '');
      vals[CURSE_ROW].textContent = p.curseDice.length;
    }

    const nameInput = el.querySelector('.name');
    if (document.activeElement !== nameInput) nameInput.value = p.name;
    el.querySelector('.mana-val').textContent = p.mana;
    const pct = (p.hp / MAX_HP) * 100;
    const fill = el.querySelector('.hp-fill');
    fill.style.width = pct + '%';
    fill.className = 'hp-fill' + (pct <= 25 ? ' low' : pct <= 50 ? ' mid' : '');
    el.querySelector('.hp-text').textContent = `${p.hp} / ${MAX_HP}`;
    el.querySelector('.chips').innerHTML =
      `<span class="chip">🎲 ${p.diceCount} kocka</span>` +
      (p.curse ? `<span class="chip curse">☠ Átok: −${p.curse}/kör az ellenfélnek</span>` : '') +
      (p.poison ? `<span class="chip poison">🐍 Mérgezett: még ${p.poison} kör</span>` : '');

    if (i === HUMAN) {
      const info = el.querySelector('.mana-info');
      if (state.phase === 'place') {
        const av = available(p);
        info.innerHTML = `Elkölthető: ${p.mana} + ${rowSum(p, 0)} (mana sor) − ${spent(p)} (lapok) = ` +
          `<b class="${av < 0 ? 'neg' : ''}">${av}</b>`;
      } else info.innerHTML = '';
    }

    const playedEl = el.querySelector('.played');
    const handEl = el.querySelector('.hand');
    const cancelledSet = revealed && state.last ? state.last.cancelled[i] : new Set();
    playedEl.innerHTML = visible
      ? p.played.map(c => cardHtml(c, [c.locked && 'locked', cancelledSet.has(c.uid) && 'cancelled'].filter(Boolean).join(' '))).join('')
      : '';
    if (i === HUMAN) {
      const av = available(p);
      handEl.innerHTML = p.hand.map(c => cardHtml(c, [
        !interactive && 'inactive',
        interactive && cost(c) > av && 'unaffordable',
        state.targeting === c.uid && 'targeting',
      ].filter(Boolean).join(' '))).join('');
      el.querySelector('.hand-label').textContent = `Kéz (${p.hand.length}/${HAND_LIMIT})`;
    } else {
      const hidden = p.hand.length + (revealed ? 0 : p.played.length);
      handEl.innerHTML = cardBackHtml().repeat(hidden);
      el.querySelector('.hand-label').textContent = `Kéz (${hidden})`;
    }
    el.querySelector('.cards-area').classList.toggle('no-played', !(visible && p.played.length));

    el.classList.toggle('interactive', interactive);
    el.classList.toggle('targeting', interactive && state.targeting !== null);
    el.classList.toggle('has-selection', interactive && state.selected !== null);
    el.classList.toggle('active', i === HUMAN && ['draft', 'discard', 'roll', 'place'].includes(state.phase));
    el.classList.toggle('winner', state.winner === i);
  });

  const h = sideEl(HUMAN);
  h.querySelector('.roll').disabled = state.phase !== 'roll';
  h.querySelector('.end').disabled = state.phase !== 'place';

  renderDraft();
  renderCenter();
}

function renderDraft() {
  const overlay = document.getElementById('draft');
  const d = state.draft;
  const me = human();
  const discarding = state.phase === 'discard';
  overlay.hidden = !discarding && (state.phase !== 'draft' || !d);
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

  document.getElementById('draft-title').textContent = `${state.round}. kör — kártyahúzás (${d.pick}/${DRAFT_SIZE})`;
  document.getElementById('draft-sub').textContent = d.pick > 1
    ? `Ezeket ${state.players[BOT].name} adta át. Válassz egyet, a másikat visszaadod.`
    : 'Válassz egy lapot. A maradék kettőt továbbadod az ellenfelednek.';
  document.getElementById('draft-cards').innerHTML = d.packs[0].map(c => cardHtml(c, 'big')).join('');
  document.getElementById('draft-hand').innerHTML =
    me.hand.length ? me.hand.map(c => cardHtml(c, 'mini')).join('') : '<span class="muted">Még üres.</span>';
  document.getElementById('draft-hand-label').textContent = `A kezed (${me.hand.length}/${HAND_LIMIT})`;
}

function renderCenter() {
  const [me, bot] = state.players;
  const msg = document.getElementById('message');
  const clash = document.getElementById('clash');

  document.getElementById('round').textContent = `${state.round}. kör`;

  switch (state.phase) {
    case 'draft':
    case 'discard':
      msg.innerHTML = state.phase === 'draft' ? 'Kártyahúzás…' : 'Lapok eldobása…';
      clash.innerHTML = '';
      break;
    case 'roll':
      msg.innerHTML = `Dobj ${me.diceCount} kockával!`;
      clash.innerHTML = '';
      break;
    case 'rolling':
      msg.innerHTML = 'Gurulnak a kockák…';
      break;
    case 'place': {
      if (state.targeting !== null) {
        const card = me.hand.find(c => c.uid === state.targeting);
        msg.innerHTML = `<b>${card ? cardName(card) : ''}:</b> kattints egy kockára (a mana sorban lévőkre nem lehet).<br><small>Esc vagy a lapra kattintás: mégse</small>`;
      } else {
        const left = trayDice(me).length;
        msg.innerHTML = `Helyezd el a kockáidat, játssz ki lapokat, majd <b>Kör vége</b>.<br>` +
          `<small>${left ? `Még ${left} kocka a tálcán (ezek elvesznek). ` : ''}${esc(bot.name)} már döntött.</small>`;
      }
      clash.innerHTML = '';
      break;
    }
    case 'reveal':
    case 'over': {
      if (state.last) {
        const { stats, atkDmg, effects } = state.last;
        clash.innerHTML =
          clashLine(me.name, stats[HUMAN], bot.name, stats[BOT], atkDmg[BOT]) +
          clashLine(bot.name, stats[BOT], me.name, stats[HUMAN], atkDmg[HUMAN]) +
          effects.map(t => `<div class="clash-line effect"><span>${esc(t)}</span></div>`).join('') +
          `<div class="clash-line"><span>💧 Mana: ${esc(me.name)} +${stats[HUMAN].mana}−${stats[HUMAN].spent}, ` +
          `${esc(bot.name)} +${stats[BOT].mana}−${stats[BOT].spent}</span></div>` +
          playedLine(bot);
      } else clash.innerHTML = '';
      if (state.phase === 'over') {
        msg.innerHTML = state.winner === 'draw'
          ? '🤝 Döntetlen — mindketten elestetek!'
          : `🏆 <b>${esc(state.players[state.winner].name)}</b> nyert!`;
      } else {
        msg.innerHTML = 'Felfedés — így alakult a kör.';
      }
    }
  }

  if (state.notice) msg.innerHTML = `<span class="notice">${esc(state.notice)}</span>`;

  document.getElementById('next').hidden = state.phase !== 'reveal';
  document.getElementById('restart').hidden = state.phase !== 'over';
  document.getElementById('log').innerHTML = state.log.map(l => `<li>${esc(l)}</li>`).join('');
}

function clashLine(attName, att, defName, def, dmg) {
  const tags = [];
  if (att.rageMul > 1) tags.push(`×${att.rageMul}`);
  if (att.frozen) tags.push('❄ fél');
  const defTags = [];
  if (def.shieldMul > 1) defTags.push(`×${def.shieldMul}`);
  if (att.pierce) defTags.push('áttörve');
  const t = a => (a.length ? ` <small>(${a.join(', ')})</small>` : '');
  return `<div class="clash-line">
    <span>${esc(attName)} <span class="a">⚔ ${att.attack}${t(tags)}</span> vs
      <span class="d">🛡 ${def.defense}${t(defTags)}</span> ${esc(defName)}</span>
    <span class="res ${dmg ? 'hurt' : 'zero'}">${dmg ? '−' + dmg : '0'}</span>
  </div>`;
}

function playedLine(p) {
  if (!p.played.length) return `<div class="clash-line"><span>${esc(p.name)} nem játszott ki lapot.</span></div>`;
  return `<div class="clash-line"><span>${esc(p.name)} lapjai: <b>${p.played.map(cardName).join(', ')}</b></span></div>`;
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

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---- Események ----

document.getElementById('next').addEventListener('click', nextRound);
document.getElementById('restart').addEventListener('click', newGame);

document.addEventListener('keydown', e => {
  if (state.phase === 'draft' && ['1', '2', '3'].includes(e.key)) {
    const c = state.draft.packs[0][+e.key - 1];
    if (c) humanPick(c.uid);
    return;
  }
  if (state.phase === 'discard') {
    const c = human().hand[+e.key - 1];
    if (c) discardCard(c.uid);
    return;
  }
  if (e.key === 'Escape' && state.targeting !== null) { state.targeting = null; return render(); }
  if (['1', '2', '3', '4'].includes(e.key)) return placeInRow(+e.key - 1);
  if (e.key !== ' ' && e.key !== 'Enter') return;
  e.preventDefault();
  if (state.phase === 'roll') roll();
  else if (state.phase === 'place') endTurn();
  else if (state.phase === 'reveal') nextRound();
  else if (state.phase === 'over') newGame();
});

buildSides();
newGame();
