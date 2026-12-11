# Barkbot's mark: how the animals came about

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="bilder/linjetegning-dark.webp">
  <img src="bilder/linjetegning-light.webp" alt="The chosen style, Linjetegning: a Labrador, a Corgi, a Pug, a Frog and a Snail drawn as one line in the bot's colour, in Barkbot's rail, header, working line and Details tile.">
</picture>

**Decision (2026-12-11): «Linjetegning».** It uses five animals: Labrador, Corgi, Mops (pug), Frosk (frog) and Snegl (snail). Each is drawn as one 2 px line in the bot's colour, with a light fill. Every animal has four states, and you can read each one without text:

- **sover** (asleep): eyes closed, z's rising.
- **jobber** (working): the animal's own motion.
- **venter på deg** (waiting for you): an amber dot in an ink ring, big eyes and two quick hops.
- **utilgjengelig** (unreachable): the same drawing, dotted.

This folder keeps the record: the owner's words, what each round made, and the source of every demo. Open any `index.html` straight from disk. The pages fetch nothing from the network.

```
2026-12-10  round 1   3 directions          ─► "animals, many proposals"
            round 2   5 agents, 5 styles    ─► "different styles, always dogs + other animals"
            all       one sheet, 33 animals
            terminal  the heads in tui      (branch demo/tui-animal-marks)
2026-12-11  choice    Linjetegning          ─► README flock (separate PR), then app, terminal, favicon
```

## 1 · Round 1: three directions

> «https://github.com/FRIKKern/barkbot We need the animation svg … to me reimagined in BarkUI and feel»

The starting point was the grey tile that squashes and leans while the bot works ([before](bilder/runde-1-for-light.webp)). One designer drew three directions on BarkUI's 2 px stitch grid. In all three, shapes move only in whole stitches, and only light and opacity ease.

| A · Ansikt (face) | B · Strikk (knitting) | C · Lykt (lantern) |
|---|---|---|
| ![Direction A: the tile gets two eyes](bilder/runde-1-A-light.webp) | ![Direction B: knitting on a needle](bilder/runde-1-B-light.webp) | ![Direction C: a small breathing light](bilder/runde-1-C-light.webp) |

A and C read best at 20 px. Amber means only "waiting for you". The designer flagged that yellow and orange bots clash with that amber, which became the *amber rule* in round 2. Source: [`runde-1/`](runde-1/index.html).

## 2 · Round 2: five styles, always dogs

> «Søtt, riktig vei - men jeg vil at disse hodene skal være dyr, samme stil omtrent - gi mange ulike forslag - send ut 5 agenter for å komme med hver sin greie»

> «We want different styles - always mix between dog + dog races + other animals»

Five designers started with one animal group each. Partway through, the owner asked for styles instead, so every style now mixes several dog breeds with a few other animals. The folder names are the animal groups from before that change.

| Style | Folder | Animals | "Waiting for you" | Weakest point |
|---|---|---|---|---|
| [Ren piksel](bilder/ren-piksel-light.webp) | [`hunder/`](runde-2/hunder/index.html) | Spiss, Beagle, Puddel, Mops · Katt, Ugle | brings you a ringed amber ball | Puddel and Katt need colour at 20 px |
| [Strikk og sting](bilder/strikk-og-sting-light.webp) | [`skog/`](runde-2/skog/index.html) | Spisshund, Støver, Puddel, Schnauzer · Ugle, Pinnsvin | knitted tag, amber «!» on ink | the knit shows only at 34 px |
| [Myk og rund](bilder/myk-og-rund-light.webp) | [`hav/`](runde-2/hav/index.html) | Corgi, Mops, Beagle, Puddel · Sel, Lunde | amber speech bubble knocks twice | the puffin at 20 px |
| [**Linjetegning**](bilder/linjetegning-light.webp) | [`sma-rare/`](runde-2/sma-rare/index.html) | Labrador, Corgi, Mops · Frosk, Snegl | amber dot in an ink ring, two hops | the corgi reads as a cat or fox at 20–24 px |
| [System og personlighet](bilder/system-light.webp) | [`system/`](runde-2/system/index.html) | 6 dogs · Ugle, Sel, Bie, Frosk | ringed bubble, ink on warm coats | 10 animals × 2 sizes to maintain |

In «System og personlighet», the bot's id picks its animal. Three in four are dogs, and two neighbours in the rail never share an animal.

<details><summary>Linjetegning up close: the Labrador, and the amber rule on yellow and orange bots</summary>

![The Labrador in every size and state](bilder/linjetegning-labrador-light.webp)
![The waiting signal on grey, yellow and orange bots](bilder/linjetegning-ravregelen-light.webp)

</details>

## 3 · All of them on one sheet

> «Jeg vil se en SVG demo med alle versjoner»

![Every animal from the five styles in four states, plus waiting on a yellow bot](bilder/alle-light.webp)

The animated sheet came out at 1.2 MB, so it stays in the local archive. [`runde-2/_alle/build.mjs`](runde-2/_alle/build.mjs) rebuilds it from the five pages ([dark still](bilder/alle-dark.webp)).

## 4 · In the terminal

> «Har også lyst til å se for meg et forslag som bruker VVercel TUI» / «Jeg mener det TUI pakken som vi har brukt i det siste»

![Terminal demo: four dogs in four states, as large tiles and one-row marks](bilder/terminal-hunder.webp)

The terminal demo has eight heads, each as a 9-row tile and as a mark that fits one row. It lives on the branch [`demo/tui-animal-marks`](https://github.com/FRIKKern/barkbot/tree/demo/tui-animal-marks/tui), with a gif in `tui/marks.gif`. Run it with `cd tui && npm ci && node marks.ts`.

## 5 · The choice

> «file:///…/sma-rare/index.html Denne - vi vil lage en versjon dedikert til Barkbot readme» (2026-12-11)

> «We need to store all the results aswell - so we can pick up later or watch back at the process of building this» (2026-12-11)

Next steps: the README flock (`docs/images/brand/marks-*.svg`, separate PR), then the mark in the app's rail, header and working line, the terminal demo in Linjetegning style, and a favicon.

## What is here, and what is not

- **Here:** each demo page with its JS and Geist font (OFL, licence next to it), and the scripts that built and shot them. Light stills are in [`bilder/`](bilder/). Each has a `-dark` twin.
- **Not here:** videos, the full screenshot sets (light and dark, 1440 and 390 px), full-page shots, the 1.2 MB animated sheets and the terminal video. They stay in the owner's local archive, which also holds a watch-back page of the whole process.
- **Shooting again:** run `npm ci` in [`tools/`](tools/package.json). Then run each style's `shoot.sh` or `run-shoot.sh`. The scripts wait for machine load under 24 and share one lock, so only one browser runs at a time. Paths were made relative to this folder; nothing else changed.
