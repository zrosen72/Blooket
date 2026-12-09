# Kahoot: what the player page receives

From one live game hosted by us (5 questions: quiz and true/false), recorded on
`kahoot.it` on 2026-12-08.

## Page

- React app. The Redux store is on a fiber's `props.store` (under `#root`).
- Current question: `features.gameSession.gameBlockState`
  (`gameBlockType`, `gameBlockTitle`, `gameBlockLayout`, `question.choices`,
  `question.numberOfChoices`, `numberOfAnswersAllowed`, `result`).
  `gameBlockIndex` / `questionIndex` is in the messages.
- Screens by path: `/start`, `/getready`, `/gameblock`, `/answer/result`,
  `/ranking`.
- Choice buttons: `button[data-functional-selector="answer-N"]`.
- Answer handler: `onSelectAnswer(index)` on the choices component. It
  dispatches `questionActions.gameBlockAnswer({type, choice})`.

## Messages (CometD over websocket; `data.content` is a JSON string)

| Channel | `data.id` | When | Fields |
|---|---|---|---|
| `/service/player` | 9 | game start | `gameId`, `gameOptions` (`randomAnswers`, `randomQuestions`, ...) |
| `/service/player` | 1 | get ready | `questionIndex`, `gameBlockType`, `layout`, `numberOfChoices`, `nextGameBlockData` (no text, no answers) |
| `/service/player` | 2 | question starts | `gameBlockIndex`, `type`, `layout`, `timeAvailable`, `numberOfChoices`; with text shown: `title`, `choices[].answer`, `media` |
| `/service/controller` | 45 (sent) | you answer | `{type, choice, questionIndex}` |
| `/service/player` | 8 | result | `isCorrect`, `choice`, `correctChoices` (indexes), `text` (your pick's text), `points`, `totalScore`, `rank` |
| `/service/player` | 13 | game over | `quizTitle`, `quizId`, `correctCount`, `incorrectCount`, `rank`, `totalScore` |

## The right answer

- Not sent before you answer. No field in the question messages or the store
  marks it.
- Sent with the result as `correctChoices`.
- With "show questions on players' devices" off, there is no question or
  choice text: only the type and the number of choices.
- `quizTitle` and `quizId` arrive only after the last question.

## The quiz's own page

`https://create.kahoot.it/details/<quizId>` (our quiz, viewed signed out) has a
"Show answers" button. Each question then has an `aria-label` like
`Quiz: What is 2+3. Correct answer: 5.` Choice order on the page matched the
indexes in the game (random answers off). It is a different origin from
`kahoot.it`, so a script on the game page cannot read it.

## Not checked yet

Multi-select, type answer, puzzle, slider, self-paced challenges, images, and a
game with random answer or question order.
