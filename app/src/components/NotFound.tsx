/** An address that is no page of BarkBot's (router.tsx). Drawn as the page for bots that could not be loaded (ChatLoadFailure.tsx), and by the server
 *  too: its one way on is a plain link, so it works before the page's own code does. Before, the router's own two words stood here, with nothing to press. */
export function NotFound() {
  return (
    <main className="load-failed">
      <h1>There is no page here</h1>
      <p>BarkBot has nothing at this address. Your bots and what you have written to them are not changed.</p>
      <a href="/">Open BarkBot</a>
    </main>
  )
}
