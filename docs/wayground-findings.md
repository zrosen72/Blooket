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

## Not checked yet

Self-paced Classic, Team, assigned / homework, practice, `showAnswers` off,
redemption, power-ups (enabled but none appeared), memes, and any question type
other than multiple choice.
