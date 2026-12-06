# Run from tui/ with Node 24 on PATH: vhs demo.tape. It writes demo.gif and shots/*-v7.png.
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
Sleep 2s
Wait+Screen@20s /Hello there!/
Sleep 1.5s
Screenshot "shots/main-chat-v7.png"
Wait+Screen@40s /Nothing happens until you press/
Sleep 0.6s
Screenshot "shots/approval-v7.png"
Wait+Screen@40s /Explaining ocean tides/
Sleep 1.5s
Screenshot "shots/computer-v7.png"
Wait+Screen@30s /Mediterranean/
Sleep 1.5s
Tab
Tab
Tab
Tab
Sleep 0.3s
Right
Sleep 1.5s
Screenshot "shots/library-v7.png"
Escape
Ctrl+B
Sleep 0.5s
Type "groo"
Enter
Sleep 1.5s
Screenshot "shots/empty-v7.png"
Sleep 1s
Ctrl+B
Sleep 0.5s
Type "ora"
Enter
Sleep 0.5s
Ctrl+F
Sleep 0.8s
Down
Enter
Sleep 0.3s
Type "Name the colour of each square in one line."
Sleep 0.6s
Screenshot "shots/attach-v7.png"
Enter
Wait+Screen@20s /Red, green, blue, yellow and purple/
Sleep 1.5s
Screenshot "shots/images-v7.png"
Sleep 2s
Tab
Tab
Enter
Sleep 1s
Screenshot "shots/viewer-v7.png"
Right
Sleep 1s
Escape
Sleep 1s
Ctrl+C
