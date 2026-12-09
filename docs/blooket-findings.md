# Blooket: what the player page receives, and what the server controls

From live games hosted by us on 2026-12-08: Gold Quest (several games) and
Cyber Hack (formerly Crypto Hack), plus the game code the page downloads.

## Connection

- React app. The game context is a fiber's `props.value` with `room`, `send`
  and `userId`.
- The game runs in a Colyseus room. Player state is in `room.state.players`
  (a map by user id); every player's `name`, `score`, `stage` and `sessionId`
  are visible to everyone.
- Incoming messages go through `room.dispatchMessage(type, message)`; outgoing
  ones through `send(type, payload)`.

## The right answer

- Not sent before you answer. `showQuestion` has `text`, `answers`, `image`,
  `number`, `qType`, `answerTypes`, `audio`, and nothing that marks the right
  choice. Nothing in page state, room state, storage or network responses does
  either.
- Sent after you answer, in `answerResult`:
  `{isCorrect, correctAnswers, incorrectTime}`.
- A second answer to the same question gets
  `{isCorrect: false, correctAnswers: []}` and greys out the choices.
- So BlookJS learns answers from results and imports, keyed by question text
  plus image file (sets like "Name that Logo!" reuse one text).

## Gold Quest

| Message (sent) | Payload | What it does |
|---|---|---|
| `playerAnswerQuestion` | `{answer}` | answers the question |
| `playerAnswerNext` | `{}` | moves on after feedback |
| `playerGetNewQuestion` | `{}` | skips the current prize |
| `revealPrize` / `claimPrize` | `{}` | picks a chest and takes its prize |
| `swapOrTake` | `{targetUserId}` | picks whom to Take from or Swap with |

- The prize is chosen by the server (`pendingPrizeIndex`, `prizeOptionsIndices`
  in your player state). `claimPrize` carries no amount.
- Blooket's own Take/Swap screen lists the other connected players (with a
  `sessionId`) sorted by score, and sends `swapOrTake` with the one clicked.
  `targetUserId: ""` is what its "No Players to Interact With" button sends.

## Cyber Hack (formerly Crypto Hack)

- Runs at `cyber.blooket.com`; page title "Cyber Hack".
- Prizes arrive in `prizeSelected` (`{type, val, rate, blook, text}`; types
  include `credits`, `mult`, `hack`).
- **You don't choose whom to hack.** After claiming a Hack prize the page sends
  `requestHackPasswordOptions {}` and the server replies `hackPasswordOptions`
  with `targetPlayerName` and `passwordIndexes`. No sent message names a player.
- One guess per hack: `submitPasswordGuess {passwordIndex}`, answered by
  `passwordGuessResult {correct, creditsStolen}`.
- The target's real password is not sent: each player's `passwordIndex` is not
  in the synced state. But it is always one of the offered options, so it is in
  every option set offered against that player (seen live: `[19, 44, 116]`, then
  `[119, 116, 44]`).
- Leaving a hack without guessing: `playerGetNewQuestion {}` (what the page
  sends when there is nobody to hack) worked live on the first try.
- Being hacked sets your `defensiveHackType`, `defensiveHackerName` and
  `defensiveHackAmount`; `completeDefensiveHack {}` closes the pop-up. While it is
  open, `claimPrize` is refused.

## Can the client change balances?

No. Tested live in Gold Quest by sending made-up messages through the game
connection, with the score checked before and after each:

| Sent | Result |
|---|---|
| `setScore`, `updateScore`, `setGold`, `playerSetScore`, `cheat` with `{score: 999999}` | ignored, no reply, score unchanged |
| `claimPrize {skipHack: false, score: 999999, val: 999999}` (not on the prize stage) | ignored |
| `revealPrize {score: 999999}` | ignored |

- No message the client sends carries an amount. Prizes, Take/Swap results and
  hack amounts (`creditsStolen`) are worked out by the server.
- Other players' balances change only through the game's own Take/Swap and
  hacks, under the server's rules.
- Older versions of Blooket kept game state in a database clients could write
  to, which is why old hacks could set gold. That no longer works.
- Not tested: claiming a real prize on the prize stage with extra fields. The
  code shows the server uses its own `pendingPrizeIndex`, so it should make no
  difference.

## Notes

- Opening a second tab on the same live game disconnects (error 4003).
- Blooket's Content-Security-Policy blocks loading scripts from elsewhere;
  bookmarklets still run.
