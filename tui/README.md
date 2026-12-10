# BarkBot in the terminal (demo)

A terminal version of the BarkBot app: the rail of bots, the conversation in bubbles, the composer and the
details panel, drawn with [tui](https://www.npmjs.com/package/tui). It is a demo. It plays canned turns built
from the recorded fixtures in this repo (prompts, timings, cards, the app's own words). It calls nothing live:
no chat host, no network, no token. Reply text is written to the recorded length and the screen says so.

![The main chat](shots/main-chat-v7.png)

![Create a Barkie](shots/creator-look.png)

## Run it

Needs Node 24 or newer (it runs the `.ts` files directly).

    cd tui
    npm ci
    node barkbot.ts

It keeps each bot's conversation in `state.json` beside it as it quits, and brings it back next time
(journey J06); `node barkbot.ts --fresh` starts from the recorded conversation again.

## Keys

- Type and press Enter to send; Tab moves between parts of the screen; Esc closes what is open
- `?` (on an empty prompt), Ctrl+/ or F1: all shortcuts
- Ctrl+F attach a file (the composer's +) · Ctrl+P prompts · Ctrl+B go to a bot
- Ctrl+N create a Barkie: a breed (71, in the FCI groups, with search), its look, a name, a voice, then Create;
  Ctrl+R in there: surprise me
- Ctrl+T apps · Ctrl+G settings · Enter on a picture opens it large, ← → for the others
- Ctrl+O show or hide the details panel · Ctrl+L wider or narrower rail · Ctrl+X stop a turn
- Ctrl+C quits

## Looks

- `node barkbot.ts` the current look (it checks whether the terminal can show pictures)
- `node barkbot.ts --look v4` the fourth pass (`barkbot-v4.ts`), to compare
- `node barkbot.ts --look code` the "Bark Code" pass (`barkbot-code.ts`), to compare

## Animal marks

`node marks.ts` shows Barkbot's mark with animal heads (round 2, direction A): an elghund, a beagle, a pug,
a poodle, a schnauzer and a corgi, an owl and a frog, each in the four states (sover, jobber, venter på deg,
utilgjengelig) and two sizes: a tile of nine rows and a mark of one row, four cells, for a list. Beside them,
a rail of bots with their one-row marks, and the amber rule: «venter på deg» on a yellow and an orange bot.
← → show the other heads when the window holds only some; `s` (or `--still`) shows each state's still, for
reduced motion; `--blocks` draws the tiles in half blocks in kitty and Ghostty too; q quits. Needs about
190 columns by 54 rows for everything at once; a smaller window shows fewer heads a page.

![The animal marks](shots/marks-dogs.png)

`marks.tape` is the VHS script that records `marks.gif` (and `marks.mp4`, which git ignores).

## Other files

- `data.ts` what the demo plays, and where each piece comes from
- `dogs.ts` the creator's breeds and the one hand that draws them all
- `artsheet.ts` writes `shots/breeds-sheet.png`, every breed standing in its standard coat, for review:
  `node artsheet.ts [stand|sit|bark|play] [breed-id,...] [out.png]`
- CI (`.github/workflows/tui-art.yml`) runs `ART-every-breed` on a pull request that changes the art, and
  `ART-every-option` (every ears, tail and size) on main and nightly. Locally: `node features.ts 120 40 ART-every-option`
- `FEATURES.md` every BarkBot feature (J01 to J13 and the app's screens), and whether the demo has it as real
  data, as a demo, or not at all
- `features.ts` uses each feature as a person would, with keys and clicks, and checks the screen:
  `node features.ts [columns rows]`
- `snap.ts` text snapshots through tui's test app: `node snap.ts [columns rows]`
- `demo.tape` the [VHS](https://github.com/charmbracelet/vhs) script that recorded `demo.gif`

This folder is not part of the app, its build, its checks or CI.
