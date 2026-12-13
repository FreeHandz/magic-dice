# Magic Dice

Böngészős kockapárbaj varázslatokkal. Jelenleg egy játékos játszik egy bot ellen.

## Játék

- Minden kör elején draft: 3 lapot húzol, egyet megtartasz, a többit továbbadod.
- 5 kockával dobsz, és a kockákat a 3x3-as rácsra teszed:
  - felső sor: mana
  - középső sor: támadás
  - alsó sor: védekezés
- A lapokat manából játszod ki.
- A kör végén mindkét oldal felfedi a lépéseit, és ekkor számolódik a sebzés.
- Mindkét játékos 40 életponttal indul. Az nyer, aki előbb nullára viszi az ellenfele életpontját.

## Helyi futtatás

```
node serve.js
```

Utána nyisd meg a http://localhost:8765 címet.

## Fájlok

- `index.html`, `style.css`: az oldal és a megjelenés
- `cards.js`: a lapok listája és a kártyaképek (SVG)
- `game.js`: a játékszabályok, a bot és a megjelenítés
- `assets/bg.svg`: a háttérkép; a `node tools/gen-bg.js` paranccsal újragenerálható
