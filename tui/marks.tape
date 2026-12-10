# Run from tui/ with Node 24 on PATH: vhs marks.tape. It writes marks.gif and marks.mp4: the animal heads
# in their four states, both sizes, the rail and the amber rule, about twenty seconds.
Output "marks.gif"
Output "marks.mp4"
Set Shell zsh
Set FontSize 14
Set Width 1960
Set Height 1000
Set Framerate 30
Set Theme { "background": "#121212", "foreground": "#ededed", "black": "#121212", "brightBlack": "#5a5a5a", "white": "#d4d4d4", "brightWhite": "#ffffff", "red": "#ff6166", "blue": "#52a8ff" }
Env COLORTERM "truecolor"
Hide
Type "clear && node marks.ts"
Enter
Sleep 1.2s
Show
# The dogs: elghund, beagle, mops, puddel.
Sleep 8.5s
Screenshot "shots/marks-dogs.png"
Right
# Schnauzer, corgi, the owl and the frog.
Sleep 8.5s
Screenshot "shots/marks-more.png"
# Reduced motion: each state's still.
Type "s"
Sleep 2.5s
Screenshot "shots/marks-still.png"
Type "q"
Sleep 0.2s
