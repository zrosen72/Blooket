# Wayground: what the player page receives

From one live game hosted by us (16 multiple-choice questions with images,
8 answered before the host ended it), recorded on `wayground.com/join` on
2026-12-08. One player.

Game options: `jumble`, `jumbleAnswers`, `mirror`, `powerups`, `timer_3:
"classic"` on; `showAnswers_2: "always"`; `redemption: "no"`, `memes: false`,
`studentLeaderboard: false`. Questions moved with the host's screen
("Waiting for others to answer...").

## Page

- Vue 3 app mounted on `#root`. `#root.__vue_app__` is not set; use
  `#root._vnode.component`.
- Pinia: `...component.appContext.config.globalProperties.$pinia`, state in
  `$pinia.state.value`.
- `gameQuestions`: `list` (id -> question, the whole quiz), `currentId`,
  `questionResponses`, `questionResponseStatuses`.
- A question: `id`, `type` (`"MCQ"`), `text` (HTML), `media[]` (`type`, `url`),
  `options[]` (`id`, `text` as HTML, `media`), `answer`.
- `answer` is an index into `options`.
- `player`: `rank`, `score`, `accuracy`. `gameData`: `players[]` (`rank`,
  `score`), `gameOptions`, `accuracy`.
- Choice elements: `.option[data-cy="option-N"]`, with `.is-selectable` while
  they can be picked. `N` is the index in `options`, not the screen position.
  `element.click()` submits.
- After the result each choice has `correctanswerslist="N"` (empty before).
- Components: `Question` (emits `onAnswer`) -> `OptionsContainer` (props
  `question`, `options`, `selectedOptIndices`, `correctAnswersList`,
  `isAllowedToSubmitAnswer`).

## Network

| Request | When | Right answers |
|---|---|---|
| `POST /play-api/v5/join` | joining | None. `room.questions` holds all questions; `structure.answer` is blank |
| `POST /play-api/v4/proceedGame` | you answer | `question.structure.answer`, for that question only |
| `.../games/<hash>/rejoin` (`/_gameapi`) | after the host ended the game | Only for the 8 questions answered; blank for the other 8 |
| `POST /play-api/player-summary` | summary screen | No answer fields seen |

`proceedGame` sends `response: {questionId, questionType, response (option
index), timeTaken, ...}` and returns `response.isCorrect`, `response.result`
(`"CORRECT"` / `"INCORRECT"`), `response.score` and
`question.structure.answer`.

The socket is socket.io (`42["event",payload]`): `gameStarted`,
`proceedHostGame`, `updateQuestionState` (`state` `active` / `reveal`,
`metadata.remainingTime`, `structure` always `{}`). No answers seen on it.

## The right answer

- Not in the browser before you answer: every `list[id].answer` is `-1`.
- After you answer, it arrives with the result (about 0.2 s alone in the game)
  and `list[id].answer` changes to the right index, even when you were wrong.
- So this is the Blooket case: learn from results, plus Import and Known Only.
- Key answers by question text plus image: several questions share their text
  ("Which logo it this?").

## Screens

- Between questions: no click needed; the next one appeared about 8 s after the
  result.
- Game over: a "Continue to summary" button. The summary lists the attempted
  questions with their answers.

## The quiz's own page

The player page gives the quiz's name and says it is public, but not a usable
id: `gameData.quizId` is empty. `quizVersionId` and the game URL's last part
are encrypted-looking strings; neither was decoded. The quiz's own page has not
been opened, so whether it shows answers is unknown.

## Self-paced game

A second game from the same quiz, recorded the same day: `mirror: false`,
`timer: "off"`, `redemption: "yes"`, `powerups: "yes"`,
`studentLeaderboard: true`. 8 questions answered (all wrong on purpose or by
chance) before the host ended it. The recorder was installed after joining,
so the join response was missed; the store again had `answer: -1` for all 16.

- Same page, same Pinia stores, same `.option[data-cy="option-N"]` elements
  and `.click()` to answer.
- Answers go to `POST /_gameapi/main/public/v1/games/<roomHash>/proceed`
  instead of `/play-api/v4/proceedGame`. Same request body. The reply is
  wrapped: `{success, data: {response, question, player, leaderboard, ...}}`.
  `data.question.structure.answer` is the right index; `data.response.result`
  is `"INCORRECT"` / `"CORRECT"`.
- `list[id].answer` changed from `-1` to the right index about 0.1 s after the
  click, as in the live game.
- The result shows about 2 s, then the next question appears with no click.
- After the 8th answer a full-screen **Redemption Question** screen appeared
  ("Reattempt a question you got wrong... choose wisely") with three cards to
  pick from. It needs a click; `gameQuestions.currentId` was `""` during it.
  It was not clicked (the game ended), so the redemption attempt itself was
  not seen.
- `POST .../replace-powerups` was called once; `powerup.list` holds the
  player's power-ups (`name`, `status`), e.g. `glitch`, `streak-booster`,
  `double-jeopardy`. None were used.
- After the game, `rejoin` again had answers only for answered questions.

## Not checked yet

Team, assigned / homework, practice, `showAnswers` off, the redemption attempt
itself, using power-ups, memes, and any question type other than multiple
choice.
