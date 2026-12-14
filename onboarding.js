'use strict';
// ---- Bevezető: első megnyitáskor (és a „Hogyan játssz?” gombra) lépésenként elmagyarázza a játékot ----

const TUTORIAL_KEY = 'md-tutorial-seen';

function tutDice(vals) { return `<div class="tut-dice">${vals.map(v => dieHtml(v, -1)).join('')}</div>`; }
function tutRow(cls, ico, label, vals, sum, note) {
  return `<div class="tut-row ${cls}">
    <span class="tut-row-label">${ico} ${label}</span>
    ${tutDice(vals)}
    <span class="tut-row-sum">${sum}</span>
    <span class="tut-row-note">${note}</span>
  </div>`;
}
function tutCard(type) { return cardHtml({ type, uid: -1 }, 'tut-card'); }

const TUTORIAL_STEPS = [
  {
    title: 'Üdv a Magic Dice-ban!',
    body: () => `
      <p class="tut-lead">Kockapárbaj két varázsló között. <b>Az nyer, aki előbb 0-ra viszi az ellenfele életpontját.</b></p>
      <div class="tut-hp">
        <div><b>Te</b><div class="tut-bar"><span style="width:100%"></span></div><small>${NUM.hp} életpont</small></div>
        <div class="tut-vs">⚔</div>
        <div><b>Ellenfél</b><div class="tut-bar"><span style="width:35%" class="low"></span></div><small>még 35</small></div>
      </div>
      <p>Mindketten <b>egyszerre és titokban</b> léptek, aztán egyszerre fedtek fel. Nem kell várni a másikra, és nem látjátok egymás lépését.</p>
      <p class="tut-small">A bevezető kb. 1 perc. Bármikor újranézheted a fejléc <b>? Hogyan játssz</b> gombjával.</p>`,
  },
  {
    title: 'Egy kör három részből áll',
    body: () => `
      <ol class="tut-steps">
        <li><span class="tut-num">I</span><div><b>Lapválasztás</b><br>Kapsz néhány lapot (az első körben 3-at, utána 2-t). Egyet megtartasz, a többit átadod az ellenfélnek.</div></li>
        <li><span class="tut-num">II</span><div><b>Elhelyezés</b><br>Dobsz a kockáiddal (kezdetben 5). A kockákat sorokba teszed, és lapokat játszhatsz ki. Ha kész vagy: <span class="tut-btn-end">Kör vége</span></div></li>
        <li><span class="tut-num">III</span><div><b>Felfedés</b><br>Mindkettőtök lépése kiderül, és a játék kiszámolja a sebzést. Középen, egy táblázatban látod, mi történt.</div></li>
      </ol>`,
  },
  {
    title: 'A kockák helye: három sor',
    body: () => `
      <p>Kattints egy kockára a tálcán, aztán egy sorra (vagy húzd oda). Minden sorba 3 kocka fér.</p>
      <div class="tut-rows">
        ${tutRow('mana', '💧', 'Mana', [4, 2], '6', 'A kockák összege mana lesz: ebből fizeted a lapokat.')}
        ${tutRow('attack', '⚔', 'Támadás', [5, 6], '22', `A kockák összegének <b>${NUM.fightDie}-szerese</b> a sebzésed.`)}
        ${tutRow('defense', '🛡', 'Védekezés', [3], '6', `A kockák összegének <b>${NUM.fightDie}-szerese</b> levonódik az ellenfél támadásából.`)}
      </div>
      <ul class="tut-tips">
        <li><b>Teli sor</b> (3 kocka): +${NUM.fullRow} bónusz. <b>Három egyforma</b> kocka: még +${NUM.sameRow}.</li>
        <li>A <b>tálcán hagyott</b> kocka elvész: mindig tedd le mindet.</li>
        <li>Példa: 22 támadás és 6 védekezés esetén <b>16</b> sebzést kap az ellenfél.</li>
      </ul>`,
  },
  {
    title: 'Lapok és mana',
    body: () => `
      <div class="tut-cards">${tutCard('bolt')}${tutCard('shield')}${tutCard('muscle')}</div>
      <ul class="tut-tips">
        <li>A kék körben a lap <b>ára</b>. Manából fizeted: a mana sorod összegéből és a félretett manádból.</li>
        <li>A <b>kezedben lévő lapra kattintva</b> kijátszod, újabb kattintással visszaveszed, amíg le nem adtad a kört.</li>
        <li>Három fajtája van: <b>azonnali</b> (rögtön hat, pl. újradob egy kockát), <b>felfedéskor ható</b> (pl. Villám) és <b>képesség</b> (aranykeret: a meccs végéig veled marad).</li>
        <li>Az el nem költött mana megmarad a következő körre. A kezedben legfeljebb ${typeof HAND_LIMIT !== 'undefined' ? HAND_LIMIT : 7} lap lehet.</li>
      </ul>`,
  },
  {
    title: 'Még néhány szabály',
    body: () => `
      <ul class="tut-tips big">
        <li><b>📦 Átvitel:</b> egy kockát félretehetsz. Ebben a körben nem számít, de a következő körben <b>+${NUM.carryBonus}</b> értékkel visszakapod plusz kockaként.</li>
        <li><b>☠ Átok:</b> az Átok lapra kockákat teszel. Ezek a következő 3 körben minden kör elején sebeznek, aztán visszajönnek.</li>
        <li><b>⏳ Fáradtság:</b> a ${typeof FATIGUE_ROUND !== 'undefined' ? FATIGUE_ROUND : 10}. körtől mindkét játékos egyre több életpontot veszít (1, 2, 3…), így a meccs biztosan véget ér.</li>
        <li><b>🤝 Ha egyszerre estek el,</b> az nyer, akinek kevésbé ment mínuszba az életpontja.</li>
      </ul>`,
  },
  {
    title: 'Ennyi! Pár hasznos fogás',
    body: () => `
      <ul class="tut-tips big">
        <li><b>Vidd az egeret</b> bármire (lap, sor, szám): megjelenik a hozzá tartozó szabály.</li>
        <li><b>Billentyűk:</b> <kbd>1</kbd>–<kbd>5</kbd> a kijelölt kockát a mana / támadás / védekezés / Átok / Átvitel sorba teszi, <kbd>Szóköz</kbd> befejezi a kört.</li>
        <li>Középen a <b>teendő-kártya</b> mindig megmondja, mi a következő lépés.</li>
        <li>Az első meccshez a <b>bot elleni játék</b> a legjobb: Botond türelmes ellenfél.</li>
      </ul>
      <p class="tut-lead center">Jó szórakozást!</p>`,
  },
];

let tutStep = 0;

function renderTutorial() {
  const ov = document.getElementById('tutorial');
  const s = TUTORIAL_STEPS[tutStep];
  const last = tutStep === TUTORIAL_STEPS.length - 1;
  ov.querySelector('.tut-title').textContent = s.title;
  ov.querySelector('.tut-body').innerHTML = s.body();
  ov.querySelector('.tut-dots').innerHTML = TUTORIAL_STEPS.map((_, k) =>
    `<button class="tut-dot${k === tutStep ? ' on' : ''}" data-tut-go="${k}" aria-label="${k + 1}. lépés"></button>`).join('');
  ov.querySelector('.tut-count').textContent = `${tutStep + 1} / ${TUTORIAL_STEPS.length}`;
  ov.querySelector('[data-tut="prev"]').disabled = tutStep === 0;
  ov.querySelector('[data-tut="next"]').textContent = last ? 'Kezdjük!' : 'Tovább →';
  ov.querySelector('[data-tut="skip"]').hidden = last;
}

function openTutorial(step = 0) {
  tutStep = step;
  renderTutorial();
  document.getElementById('tutorial').hidden = false;
  document.querySelector('#tutorial [data-tut="next"]').focus();
}

function closeTutorial() {
  document.getElementById('tutorial').hidden = true;
  localStorage.setItem(TUTORIAL_KEY, '1');
}

function initTutorial() {
  const ov = document.getElementById('tutorial');
  ov.addEventListener('click', e => {
    const b = e.target.closest('[data-tut], [data-tut-go]');
    if (e.target === ov) return closeTutorial();
    if (!b) return;
    if (b.dataset.tutGo !== undefined) { tutStep = +b.dataset.tutGo; return renderTutorial(); }
    const a = b.dataset.tut;
    if (a === 'skip' || a === 'close') closeTutorial();
    else if (a === 'prev' && tutStep > 0) { tutStep--; renderTutorial(); }
    else if (a === 'next') {
      if (tutStep === TUTORIAL_STEPS.length - 1) closeTutorial();
      else { tutStep++; renderTutorial(); }
    }
  });
  // a bevezető alatt a játék billentyűi ne fussanak
  document.addEventListener('keydown', e => {
    if (ov.hidden) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') closeTutorial();
    else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); ov.querySelector('[data-tut="next"]').click(); }
    else if (e.key === 'ArrowLeft' && tutStep > 0) { tutStep--; renderTutorial(); }
  }, true);

  document.querySelectorAll('[data-open-tutorial]').forEach(b =>
    b.addEventListener('click', e => { e.stopPropagation(); openTutorial(); }));

  // első megnyitáskor magától indul (meghívó linkkel érkezőnek is)
  if (!localStorage.getItem(TUTORIAL_KEY)) openTutorial();
}

initTutorial();
