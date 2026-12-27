/** The link works even before the page hydrates. Use the same layout as ChatLoadFailure. */
export function NotFound() {
  return (
    <main className="load-failed">
      <h1>There is no page here</h1>
      <p>BarkBot has nothing at this address. Your bots and what you have written to them are not changed.</p>
      <a href="/">Open BarkBot</a>
    </main>
  )
}
