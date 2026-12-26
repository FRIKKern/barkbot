# What still differs from Grok Bot 1.11.1

BarkBot is built to look and work like Grok Bot, the real app. This page says where you would still notice a difference, what you meet first at the top. Read in BarkBot's code on 26 December 2026. That day the four windows, the main view, the menus, the Library and a whole day of use were held to our pictures and films of 1.11.1. Barkpark is the server BarkBot talks to. Numbers such as 1.3.0 are older versions of Grok Bot, and "not recorded" means that we have no picture or measurement of it. "The owner" is the person who decides for BarkBot.

```
+- 1 the window ---------------------------------------+
| bots |  conversation                 |  right panel  |
|      |  the bot's message   4        |  Suggested  9 |
|      |  what it is doing    2        |  Computer  10 |
|   11 |                               |  Voice chat   |
| you  |  +---------------------+      |  Library   13 |
| 5 6 7|  | + 9   message 3   8 |      |               |
+-----------------------------------------------------+
```
The numbers are the rows of the table.

What each thing waits for is one of four:

- **The owner:** a choice to make.
- **Barkpark:** the server has to do it first.
- **A recording:** a new film or picture of the real app.
- **On purpose:** nothing. It is meant to be so.

## What you meet, first things first

| # | What | In Grok Bot | In BarkBot | Why | Waits for |
|---|---|---|---|---|---|
| 1 | The window | An app of its own | A web page. It carries what Chrome and Edge ask for to install it in a window of its own, and Safari to add it to the Dock | BarkBot runs in a browser | On purpose. Nothing more to build: you install it once. It has not been tried beside the real window |
| 2 | The bot's own words for what it is doing, such as "Explaining ocean tides" | Came after about 2.4 seconds in an older version, 0.79.3 | The moving mark, the tool it uses and "Typing…" are shown. The bot's own words came 6 to 12 seconds after the message when measured in November, usually after the answer had begun, and are then left out | Barkpark sends them late | Barkpark, then a recording |
| 3 | Enter while the bot is answering | Not recorded | Nothing is sent. Your words stay in the box, and a line says "… is still answering. Send this after." If nothing has been heard of the bot for two minutes, your message goes all the same. While a card waits for your answer it stays, however long that takes, and the line says "… is waiting for your answer in the conversation". Only if Barkpark has also lost track of the bot does it go then, after the two minutes | Barkpark cannot hold a message until the bot is done | Barkpark, then a recording |
| 4 | Pointing at the bot's message | React, Reply, More | Reply and More | There is nowhere to save a reaction, and a button must not look as if it works. So React is left out until it works | Barkpark |
| 5 | Your picture, bottom left | Had a blue dot when it was recorded | No such dot. Ours comes only when a bot you have hidden has news | What it means on 1.11.1 is not known. On 1.0.3 a dot there was named "New update available" | The owner |
| 6 | The menu on your picture | Not recorded on 1.11.1 | The seven rows of 1.3.0. Weekly usage shows a dash for its figure. That row, Upgrade plan, Add account and Log out only say "not in BarkBot yet" | Which rows 1.11.1 has is not recorded | The owner, for the names of the rows |
| 7 | You, in Settings | Your name, e-mail and picture (1.3.0) | Grey bars and a plain figure | Where they should come from is not chosen | The owner, for name and picture |
| 8 | Voice chat, the button in the message box | Not recorded | Reads the bot's answers aloud with your computer's own voices. You still type or dictate | Built without a recording | A recording |
| 9 | Create a routine, Teach a task, connecting an app, a bot's Knowledge, and Generate and Upload for its picture | All of them are there. What a press leads to is not recorded, except that apps can be connected (1.3.0) | They are there too, but a press or the page says that it is not in BarkBot yet, or that the app can't be connected yet | What acts outside the page waits for a decision ([0005](decisions/0005-recreate-first.md)) | The owner, then a recording |
| 10 | The bot's computer, starting | "Waking up…" in 0.79.3 | Never says so. It says Asleep, Working, Waiting for you or Unreachable | Barkpark does not tell us that it is starting | Barkpark, then a recording |
| 11 | The edge of the bot list | 1.3.0 had a "Resize sidebar" handle | The list has one width | Not built, and not tried on 1.11.1 | A recording |
| 12 | The rest of Settings | Pages and choices that were there in 1.3.0, and Microphone in 0.79.3. What they do is not recorded | Vault and Usage & billing hold only a line, "not in BarkBot yet". Approvals, Execution on this computer, Add rule, Microphone, and the switches for texts and traffic say the same when pressed | What acts outside the page waits for a decision ([0005](decisions/0005-recreate-first.md)) | The owner, then a recording |
| 13 | The Library with things in it | Rows 36 high with the same small grey sheet before each name, no time and no button at rest, under the heading "Older", and no number on the tab. One button of three lines, right of the tabs, for choosing a kind of thing | Higher rows with the picture itself, the time, and a button that shows the thing in the conversation. Four words, All, Pictures, Files and Links, no headings, and the number of things on the tab | Ours shows more. The rest of theirs is not recorded | The owner for the rows and the number, a recording for the button and the headings |

The New Bot window no longer has a "First message" box: Grok Bot has none.

## Smaller things, seen side by side

| Where | In Grok Bot | In BarkBot | Waits for |
|---|---|---|---|
| The card beside a bot you point at | Its name and last words | The same, and how long ago, such as "5 min ago" | The owner |
| Create new Bot, over the buttons | Nothing | A line, "Runs on" and the computer's name, so the window is 24 higher | The owner |
| Create new Bot, the look it opens on | A violet triangle, in the one film there is | A blue hexagon, or the first look no bot has | A recording of it opened several times |
| A picture opened large, before you type | The message box has its edge at rest | The box is ready to type in, so its edge is brighter | A recording that shows where the typing goes |
| Pictures sent together, in the Library | An order of its own: green before red, where red was sent first | The last one first | A recording: the rule is not known |

## What nobody has compared

Here BarkBot may be the same or not. Where it had to be something, it is our own guess. All of it waits for a recording, but for the last two.

- **While the bot answers,** and the Send button, on 1.11.1. Only older versions are recorded. BarkBot has no Stop button, as 1.0.3 had none ([0012](decisions/0012-j05-out-of-phase-1.md)).
- **Not recorded open on 1.11.1:** Settings, the menu on your picture and its Support menu, Connect apps, the Library with nothing in it, the list of languages, a bot's Knowledge, and the field for its description.
- **No press recorded on 1.11.1:** React, Reply, Share, Create a routine, Hide, the microphone, voice chat, the bot's computer, Teach a task, and the arrow by the bot's words under a large picture.
- **Never seen in any version:**
  - the card where the bot asks for permission (1.0.3 did not ask when we tried)
  - a question where you pick several answers, before and after you answer
  - the size of a file over 1 KB: "12KB" and "1.2MB" are written as we think
  - two bots on the same voice in the Voice window
  - a new bot's first greeting, and the line that says it got a new name: BarkBot has neither
- **Parts of the Library with things in it.** One picture of it, at rest, was taken on 1.11.1, from the tabs down. Ours has its search field from it, and the card the names lie in. Not recorded: what stands above the tabs, the search in use, a row under the pointer, what the button of three lines opens, and which headings there are besides "Older".
- **The light theme,** windows narrower than 720 pixels, the shape of the mouse pointer, and exactly how things move.
- **Small labels and waits:** a label after a long rest on the gear, Share or a tab (they were watched for one second, and Close has its label after two), how long the pointer rests before a bot's card comes, and whether the microphone's label stays while it is held down.
- **Ours, with nothing to hold them to:** the label on a voice in the Voice window (which of your computer's voices it is, or sounds like; the label on the voice in the right panel is recorded), the short word when a picture is zoomed by the keys, such as "125%", and Undo beside Reset in the avatar editor.
- **The edge of Cancel and Create in Create new Bot:** ours is faint, as in 1.3.0. The film of 1.11.1 seems to show none, but it is half size and can miss a thin line.
- **The conversation's scroll bar when it is dragged,** how short it gets in a very long conversation, and whether it is there with the pointer beside the message box. At rest and under the pointer it is drawn as the pictures of 1.11.1 show it.
- **The newest parts of BarkBot, beside Grok Bot:** BarkBot in its own window, all the bots' pictures in the Voice window, and the answered card for several choices.
- **A screen with one pixel to a point** waits for a look at BarkBot on one. The cards in the right panel were 1 lower in height in our test picture than in Grok Bot's. By reckoning that is the test browser, which draws our edges as half pixels, and nothing is to be mended.
- **The list of every control,** [`parity/interactions.json`](../parity/interactions.json), waits for us. It is old: some differences in it are mended. Run `npm run interactions` before you quote it.

## Different on purpose

| What | Why | Where it is decided or written down |
|---|---|---|
| In the right panel our own cards, Notifications, Open work and Turns, are folded under one line, More | Grok Bot has three cards: Suggested, Computer and Voice chat. Ours are useful, but should not stand among them | Decided. [`Details.tsx`](../app/src/components/Details.tsx) |
| The bots' faces, the shapes and the logos are our own drawings, and the main bot is a Labrador | The real art is not ours to copy | [0005](decisions/0005-recreate-first.md), [the mark](brand/mark/README.md) |
| Another font, so some words are 2 to 4 pixels wider | The real font is not ours to copy | [0005](decisions/0005-recreate-first.md), [0013](decisions/0013-time-row-stand-in-font.md) |
| Our own landscape at the top of a bot's page | The same | [0005](decisions/0005-recreate-first.md), [`BotPage.tsx`](../app/src/components/BotPage.tsx) |
| Stronger grey words in the message box, a stronger edge round the chosen voice, a stronger ring round the chosen shape and colour, and switches you can see when they are off | The real ones are too faint for many to see | [The recording](../fixtures/oracle-1.11.1/interactions.json), items N4, N5 and F12 in [PARITY.md](PARITY.md), [`gate-kept.mjs`](../scripts/lib/gate-kept.mjs) |
| Tab stops at one message, not at all of them. Alt with the up or down arrow goes to the others | Grok Bot stops at every message and each of its buttons, so a hundred messages take hundreds of presses | Item N2 in [PARITY.md](PARITY.md) |
| The bot's picture in the right panel, reached by Tab, has a blue ring as well as its pencil | Grok Bot shows the pencil alone, so the keyboard's place is hard to see | [`details.css`](../app/src/styles/details.css) |
| The blue dot on your own picture has a thin dark ring | Blue on light blue is lost without it | [`rail.css`](../app/src/styles/rail.css) |
| A sent picture's menu has Copy as well as Download | An addition of ours | [`grok-1.11.1.mjs`](../scripts/lib/grok-1.11.1.mjs) |
| Under a question the message box says "Choose an answer above" | In BarkBot you answer with the choices. In 1.0.3 the box said "Type your answer, or talk about something else" | Item Q2 in [PARITY.md](PARITY.md) |
| At most four files in a message | Barkpark's limit | [`Composer.tsx`](../app/src/components/Composer.tsx) |

## The measured part

A test compares BarkBot with 54 recorded screens. In the stored results 3123 of 3149 checks pass, and [`gate-kept.mjs`](../scripts/lib/gate-kept.mjs) gives the reason for each of the other 26. The screens are from 1.3.0, six of them from 1.2.3, and what was seen to be different on 1.11.1 is laid over them ([0014](decisions/0014-baseline-grok-1.11.1.md)). So a pass does not say that 1.11.1 was looked at.

[PARITY.md](PARITY.md) lists every part and its state. This page is written by hand: when a difference goes away, take its line out.
