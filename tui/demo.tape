# Run from tui/ with Node 24 on PATH: vhs demo.tape. It writes demo.gif and the creator shots.
Output "demo.gif"
Set Shell zsh
Set FontSize 15
Set Width 1700
Set Height 940
Set Theme { "background": "#0a0a0a", "foreground": "#ededed", "black": "#0a0a0a", "brightBlack": "#5a5a5a", "white": "#d4d4d4", "brightWhite": "#ffffff", "red": "#ff6166", "blue": "#52a8ff" }
Hide
Type "clear && node barkbot.ts --fresh"
Enter
Sleep 0.4s
Show
Sleep 1.6s
Escape
Sleep 1s
Ctrl+N
Sleep 1.2s
Down@350ms 14
Sleep 0.8s
Screenshot "shots/creator-breeds.png"
Down@350ms 16
Sleep 0.6s
Escape
Sleep 0.3s
Ctrl+N
Sleep 0.4s
Type@120ms "corgi"
Sleep 0.8s
Enter
Sleep 0.8s
Right@400ms 3
Down
Right@400ms 2
Down
Right@400ms 1
Down 4
Right@600ms 1
Sleep 0.8s
Screenshot "shots/creator-look.png"
Down 2
Enter
Sleep 0.4s
Type@90ms "Biscuit"
Enter
Type@40ms "Say hi in one short sentence."
Enter
Sleep 0.4s
Down@250ms 6
Enter
Sleep 1.2s
Screenshot "shots/creator-review.png"
Enter
Wait+Screen@20s /Hello there!/
Sleep 2s
Screenshot "shots/roster-with-new-barkie.png"
Sleep 1s
Ctrl+C
