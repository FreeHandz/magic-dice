# Magic Dice

Böngészős kockapárbaj varázslatokkal. Bot ellen vagy online, egy barátod ellen lehet vele játszani.

Élő változat: https://freehandz.github.io/magic-dice/

## Online játék

- Az egyik játékos a menüben az **Online játék létrehozása** gombra kattint, és elküldi a kapott linket.
- A barátja megnyitja a linket, beírja a nevét, és csatlakozik.
- A játék a házigazda böngészőjében fut. A két böngésző közvetlenül (WebRTC) kapcsolódik egymáshoz.
- A kapcsolat felépítéséhez a [PeerJS](https://peerjs.com/) ingyenes nyilvános szerverét használja, így külön szerverre nincs szükség.
- A házigazda oldalát nyitva kell tartani. Ha a vendég kilép, ugyanazzal a linkkel visszatérhet.

## Játék

Az első megnyitáskor egy rövid, 6 lépéses bevezető mutatja be a játékot. Később a fejléc **? Hogyan játssz** gombjával nézheted meg újra.

- Minden kör elején draft: az első körben 3, utána 2 lapot húzol; egyet megtartasz, a többit továbbadod.
- A támadó és a védekező sorban minden kocka dupla értéket ér; a mana sorban egyszereset.
- Teli (3 kockás) védekező sor a Villám és a Tűzgolyó sebzésének felét kivédi.
- 5 kockával dobsz, és a kockákat a 3x3-as rácsra teszed:
  - felső sor: mana
  - középső sor: támadás
  - alsó sor: védekezés
- Teli sor (3 kocka): +6. Ha a három kocka egyforma: még +6.
- Egy kockát átvihetsz a következő körre: ott plusz kockaként, eggyel nagyobb értékkel (legfeljebb 6) kapod meg.
- A lapokat manából játszod ki.
- A kör végén mindkét oldal felfedi a lépéseit, és ekkor számolódik a sebzés.
- Mindkét játékos 100 életponttal indul. Az nyer, aki előbb nullára viszi az ellenfele életpontját.
- Ha egyszerre esik ki mindkét játékos, az nyer, akinek több életpontja maradt (kevésbé ment mínuszba); ha ez is egyenlő, döntetlen.
- Fáradtság: a 10. körtől minden kör elején mindkét játékos egyre több életpontot veszít (1, 2, 3, ...).

## Helyi futtatás

```
node serve.js
```

Utána nyisd meg a http://localhost:8765 címet.

## Fájlok

- `index.html`, `style.css`: az oldal és a megjelenés
- `cards.js`: a lapok listája és a kártyaképek (SVG)
- `game.js`: a játékszabályok, a bot és a megjelenítés
- `onboarding.js`, `onboarding.css`: a bevezető
- `typography.css`: betűtípusok (Alegreya, Alegreya Sans, Cinzel) és olvashatóság
- `assets/bg.svg`: a háttérkép; a `node tools/gen-bg.js` paranccsal újragenerálható
