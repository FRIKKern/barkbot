# BarkBot TUI: the feature map

Every BarkBot feature from the user's side, from the journeys (`JOURNEYS.md`, J01 to J13) and the app's own
screens (`app/src`), and how the terminal demo has it:

- **real**: built from the repo's own data: recorded prompts and timings, captured cards, the app's words.
- **demo**: it works, but on something we made: our reply words at the recorded length, simulated states, a
  local file. The screen says so where it shows.
- **missing**: not in the demo.

Each row names the check in `features.ts` that uses it as a person would (keys and clicks) and reads the
screen after. `node features.ts [columns rows]` runs them all; they pass at 80x24, 120x40 and 200x60.

| Feature | Source | Before (v6) | Now (v7) | Check |
|---|---|---|---|---|
| Send a message; your bubble lands when Barkpark takes it; the working line; the reply | J01, traces | real | real | J01 |
| Replies arrive word by word, whole at their recorded time | J01, chat/turn.ts | demo (one turn only) | demo (every turn) | J01b |
| A typed message plays the closest recording, or says it is a demo | ours | demo | demo | J01c |
| The rail: bots, the open one, New Bot, Connect apps, You | J02, Rail.tsx | real | real | J02 |
| Hover a bot for its name; click to open it | Rail.tsx, tips.tsx | real (untested) | real | J02b |
| Switch bots (alt+1–9), go to one by name | Shortcuts.tsx | real | real | J02c |
| The details panel opens and closes: face, name, Activity, Library | J03, Details.tsx | real | real | J03 |
| The Computer card: Asleep, Waking up…, Working, Waiting for you, Unreachable | J04, routes/index.tsx | demo | demo | J04 |
| Stop a running reply | J05 (out of phase 1, 0012) | demo | demo | J05 |
| Close everything and come back: the conversation is there | J06 | missing | demo (state.json) | J06 |
| Attach a file with +; it shows as a card the bot reads | J07, recipes.mjs | missing | demo | J07 |
| Pictures: tiles with +N | J08, Cards.tsx | real (stand-ins) | real (stand-ins) | J08 |
| A picture opens large, ← → for the others | J08, Viewer.tsx | missing | demo (stand-ins) | J08, J09b |
| Library: what the bot saved, newest first; search | J09, Details.tsx | real | real | J09 |
| The bot asks before acting; nothing happens until you press | J10, Transcript.tsx | real | real | J10, J10b |
| A question with lettered choices; a letter answers | J11, Cards.tsx | real | real | J11 |
| A new bot greets you; renaming it leaves "Renamed to …" | J12, create-oracle trace | real | real | J12 |
| Activity shows open work (a pull request and its state) | J13 | missing | missing: no recorded turn links one | – |
| Turns: each turn and how long it took; enter shows it | Turns.tsx | real | real | UI-turns |
| Suggested: Create a routine, Hide | Details.tsx | real | real | UI-routine |
| Voice: 28 voices, the speed; Language | overlays/data.ts | real | real | UI-voice |
| Settings: sections and rows; start the computer | Settings.tsx | real (start: demo) | real (start: demo) | UI-settings, J04 |
| Connect apps and bot templates | ConnectApps.tsx | real | real | UI-apps |
| Create new Bot: its look. The app picks one of 13 shapes and 11 colours; here, a dog: 71 breeds in the 10 FCI groups and mixed, with search | NewBotDialog.tsx; ours | missing | demo | NB-breed-search, NB-browse |
| Make it yours: coat, second colour, marking, ears, tail, size, pose, tongue; the dog shows each change live | ours | – | demo | NB-look |
| Each breed drawn to its standard: build and head carriage, head (wedge, blocky with jowls, flat-faced, domed), coat (incl. the lion clip, a coat to the floor, a stand-off ruff), and its marks (blaze, chest, socks, tail tip, tan points, mask, saddle, spots, merle, brindle); the Chow's blue-black tongue; every breed whole in every pose, and with every ears, tail and size the creator offers | ours | – | demo | ART-every-breed, ART-every-option, `node artsheet.ts` |
| The creator's steps (Breed, Look, Name, Personality, Review) with progress, back and forth, a click on a step | ours | – | demo | NB-steps-mouse |
| Create new Bot's name (200 at most, "You already have a bot named …", Create waits for a name), First message, and a half-made bot kept when closed | NewBotDialog.tsx | real (name, first message) | real | J12, NB-draft |
| Personality at creation: the 28 voices and the speed | overlays/data.ts | – | demo (real lists) | NB-create-restart |
| Surprise me: a breed, a coat, a pose, a name and a voice | ours | – | demo | NB-surprise |
| The new Barkie in the rail with its own dog, kept after a restart | J06; ours | – | demo | NB-create-restart |
| Keyboard shortcuts | Shortcuts.tsx | real | real | UI-keys |
| ↑ in an empty prompt brings back the last message | Shortcuts.tsx | real | real | UI-history |
| Unreachable: nothing is sent, the words stay, the line says why | routes/index.tsx | real | real | UI-unreachable |
| Pictures as images where the terminal can (kitty graphics), half blocks elsewhere | ours | demo | demo | UI-images |

**Counts** (35 features). Pass 7: 18 real, 8 demo, 2 missing. Pass 8: 19 real, 15 demo, 1 missing. Closed in
pass 8: Create new Bot's look, now the Barkie creator. Still missing: J13's open work (no recorded turn links a
pull request).

**Bugs found and turned into checks:** the script's half-typed words mixed with yours (`BUG-takeover`); the
Computer card showed the last turn's time while a new one ran (`BUG-live-figure`); the rail's name card covered
the chat (`snap.ts rail`); a dog mark left a stitch behind as it scrolled (`snap.ts scroll`); the Library and
Activity lists did not scroll on a short screen (`J09`, `UI-turns` at 80x24); the wide rail's key hint wiped
"You" from its foot (`J02`); the creator's pose list was the avatars' chart table, so ← → on Pose broke
(`NB-look`); the dog's "wags" showed only on one frame of two (`NB-look`).
