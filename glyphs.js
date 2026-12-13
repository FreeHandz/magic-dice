// Rajzolt, egyszínű ikonok az emojik helyett.
// Az oldalon megjelenő szövegben az emojikat automatikusan ezekre cseréli,
// így a játéklogika szövegei (napló, hatások) változatlanok maradhatnak.
(() => {
  const S = body => `<svg viewBox="0 0 16 16" aria-hidden="true">${body}</svg>`;
  const G = {
    drop: S('<path d="M8 1.6C6.6 3.6 3.6 7.2 3.6 10a4.4 4.4 0 0 0 8.8 0C12.4 7.2 9.4 3.6 8 1.6Z"/><path d="M6 10.6a2 2 0 0 0 1.6 1.8" class="thin"/>'),
    sword: S('<path d="M13.8 2.2 13 4.9 6.7 11.2 4.8 9.3 11.1 3Z"/><path d="M3.4 8.6l4 4M4.9 11.1l-2.3 2.3"/><circle cx="2.2" cy="13.8" r=".7" class="fill"/>'),
    shield: S('<path d="M8 1.7 13 3.4v4.1c0 3.3-2.1 5.5-5 6.8-2.9-1.3-5-3.5-5-6.8V3.4Z"/><path d="M8 4.2v7.6M5.4 7h5.2" class="thin"/>'),
    skull: S('<path d="M8 1.9A5.1 5.1 0 0 0 2.9 7c0 1.8.9 3.1 2.1 3.7v2.6h6v-2.6c1.2-.6 2.1-1.9 2.1-3.7A5.1 5.1 0 0 0 8 1.9Z"/><circle cx="6" cy="7.4" r="1.1" class="fill"/><circle cx="10" cy="7.4" r="1.1" class="fill"/><path d="M7 13.3v-1.6M9 13.3v-1.6" class="thin"/>'),
    chest: S('<path d="M2.4 7.2h11.2v6.2H2.4ZM2.4 7.2C2.4 4.6 4.8 3 8 3s5.6 1.6 5.6 4.2"/><path d="M6.9 6.4h2.2v2.6H6.9Z" class="thin"/>'),
    die: S('<rect x="2.4" y="2.4" width="11.2" height="11.2" rx="2.2"/><circle cx="5.4" cy="5.4" r="1" class="fill"/><circle cx="8" cy="8" r="1" class="fill"/><circle cx="10.6" cy="10.6" r="1" class="fill"/>'),
    heart: S('<path d="M8 13.6S2.4 10.2 2.4 6.2A2.9 2.9 0 0 1 8 5.1a2.9 2.9 0 0 1 5.6 1.1c0 4-5.6 7.4-5.6 7.4Z"/>'),
    target: S('<circle cx="8" cy="8" r="5.6"/><circle cx="8" cy="8" r="3" class="thin"/><circle cx="8" cy="8" r=".9" class="fill"/>'),
    eye: S('<path d="M1.4 8S4 3.6 8 3.6 14.6 8 14.6 8 12 12.4 8 12.4 1.4 8 1.4 8Z"/><circle cx="8" cy="8" r="2.1"/><circle cx="8" cy="8" r=".7" class="fill"/>'),
    card: S('<rect x="3.6" y="1.8" width="8.8" height="12.4" rx="1.2"/><path d="M8 5.4 9.8 8 8 10.6 6.2 8Z" class="thin"/>'),
    star: S('<path d="M8 1.4c.5 3.4 1.2 4.1 4.6 4.6-3.4.5-4.1 1.2-4.6 4.6-.5-3.4-1.2-4.1-4.6-4.6 3.4-.5 4.1-1.2 4.6-4.6Z" class="fill"/><path d="M12.6 10.4c.2 1.3.5 1.6 1.8 1.8-1.3.2-1.6.5-1.8 1.8-.2-1.3-.5-1.6-1.8-1.8 1.3-.2 1.6-.5 1.8-1.8Z" class="fill"/>'),
    crown: S('<path d="M2.6 12.6h10.8M3.1 11 2 4.8l3.4 2.9L8 2.8l2.6 4.9L14 4.8 12.9 11Z"/>'),
    hourglass: S('<path d="M3.8 1.8h8.4M3.8 14.2h8.4M5 1.8c0 3.2 6 3.2 6 6.2s-6 3-6 6.2M11 1.8c0 3.2-6 3.2-6 6.2s6 3 6 6.2"/>'),
    bolt: S('<path d="M9.2 1.4 3.6 9h4.2l-1 5.6L12.4 7H8.2Z"/>'),
    cross: S('<circle cx="8" cy="8" r="5.6"/><path d="M4 12 12 4"/>'),
    serpent: S('<path d="M2.4 13c2.6 0 3-3.4 5.4-3.4S10.4 13 12.6 11 11 6.8 9.4 6.4 8.6 3 10.6 2.8c1.2-.1 2 .6 2 .6"/><circle cx="11.4" cy="3.6" r=".6" class="fill"/>'),
    arrow: S('<path d="M2.4 13.6 13.2 2.8M13.2 2.8H9.6M13.2 2.8v3.6M2.4 13.6l.4-2.4M2.4 13.6l2.4-.4"/>'),
    scales: S('<path d="M8 2v11.6M4.6 13.6h6.8M3 4.4h10M3 4.4 1.4 8.6a1.8 1.8 0 0 0 3.2 0ZM13 4.4l-1.6 4.2a1.8 1.8 0 0 0 3.2 0Z"/>'),
  };

  // Emoji -> ikon. A "text" érték sima tipográfiai jelet ad (betűtípussal rajzolva).
  const MAP = {
    '💧': ['drop', 'mana'], '🩸': ['drop', 'blood'], '⚔': ['sword', 'atk'], '🛡': ['shield', 'def'],
    '☠': ['skull', 'curse'], '💀': ['skull', 'curse'], '📦': ['chest', 'keep'], '🎲': ['die'],
    '❤': ['heart', 'blood'], '💚': ['heart', 'heal'], '🎯': ['target'], '👁': ['eye'], '🃏': ['card'],
    '✨': ['star', 'gold'], '🔮': ['star', 'gold'], '💠': ['star', 'mana'], '🕊': ['star', 'gold'],
    '🪞': ['star'], '🦇': ['star', 'blood'], '📜': ['star', 'gold'], '⚕': ['heart', 'heal'],
    '🏆': ['crown', 'gold'], '⏳': ['hourglass'], '⚡': ['bolt', 'gold'], '💥': ['star', 'atk'],
    '🚫': ['cross', 'atk'], '🗑': ['cross'], '🔒': ['cross', 'curse'], '🐍': ['serpent', 'heal'],
    '🏹': ['arrow', 'atk'], '🤝': ['scales'],
  };
  const KEEP = new Set(['✔', '✕', '✦', '⚠', '❄', '•', '…']);
  const RE = /\p{Extended_Pictographic}️?/gu;

  const html = ch => {
    const base = ch.replace('️', '');
    const m = MAP[base];
    if (m) return `<i class="gl${m[1] ? ' gl-' + m[1] : ''}">${G[m[0]]}</i>`;
    if (KEEP.has(base)) return `<i class="gl-t">${base}︎</i>`;
    return `<i class="gl">${G.star}</i>`;
  };

  function swap(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => {
        const p = n.parentNode;
        if (!p || p.closest?.('script, style, textarea, svg, .gl, .gl-t')) return NodeFilter.FILTER_REJECT;
        RE.lastIndex = 0;
        return RE.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const n of nodes) {
      const tpl = document.createElement('template');
      tpl.innerHTML = n.nodeValue.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(RE, html);
      n.replaceWith(tpl.content);
    }
  }

  window.GLYPHS = G;
  window.glyphify = swap;
  const start = () => {
    swap(document.body);
    new MutationObserver(muts => {
      for (const m of muts) {
        if (m.type === 'characterData') { if (m.target.parentNode) swap(m.target.parentNode); }
        else m.addedNodes.forEach(n => {
          if (n.nodeType === 1) swap(n);
          else if (n.nodeType === 3 && n.parentNode) swap(n.parentNode);
        });
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
