// The icons before a menu's rows (styles/transcript.css .msg-menu), in drawings of our own.
export const copyIcon = (
  <svg className="icon" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M5 5h8.5v8.5H5zM2.5 11V2.5H11" />
  </svg>
)
/** A paperclip standing straight up, before Attach files, as 1.11.1 has it: 10 wide and 13 high. Its box stays the 12 of 1.3.0's
    recording, so the clip reaches a little out of it above and below (styles/overlays.css .clip). */
export const attachIcon = (
  <svg className="icon clip" viewBox="3 3 12 12" aria-hidden="true">
    <path d="M4.6 6.9v3.7a4.4 4.4 0 0 0 8.8 0V5.9a2.95 2.95 0 0 0-5.9 0v4.5a1.5 1.5 0 0 0 3 0V6.9" />
  </svg>
)
/** A cloud with an arrow down, as 1.11.1 has before Download. */
export const downloadIcon = (
  <svg className="icon" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M4.6 10.6a2.7 2.7 0 0 1-.4-5.3 4 4 0 0 1 7.6 0 2.7 2.7 0 0 1-.4 5.3M8 7.3v6.4M5.7 11.5L8 13.8l2.3-2.3" />
  </svg>
)
