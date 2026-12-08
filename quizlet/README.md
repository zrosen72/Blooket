# QuizletJS

Part of [SchoolGamesJS](../README.md). Rebuild the bookmarklet with `python3 build.py quizlet` from the repo root.

QuizletJS is a **client-side** script for Quizlet that adds a floating menu.
So far it covers **Quizlet Live** only. It uses only data the page has
already received.

> **Disclaimer:** QuizletJS interacts with Quizlet's page and game
> actions. Using third-party scripts may violate Quizlet's rules or
> affect other players' experience. Use at your own discretion. Features
> can break when Quizlet changes its website.

## Changelog
### v0.1.0
- First version: floating menu and Auto Answer for Quizlet Live, individual and team games.
- Quizlet Live sends the question as a full card, so the right choice is the one with the same card id. No guessing or learning is needed.
- Each question is answered at most once, even if the reply is slow. A wrong answer in an individual game puts you back to 0, so there are no blind retries.
- In team games it answers only when the card is one of yours, and otherwise shows which teammate has it.
- Tested in real Quizlet Live games, individual and team.

## Features

-   Floating, draggable menu with minimize and close controls
-   `Alt/Option+B` shows or hides it
-   **Auto Answer** --- answers as soon as a card of yours is the right
    one; leaves alone any question you click yourself
-   **Delay** --- seconds to wait before answering
-   **Answer Now** --- answers the current question once
-   **Status** --- mode, prompt, right answer, and who has the card

## Console

```js
QuizletJS.live.autoAnswer(true, 1500) // on, with a 1.5 second delay
QuizletJS.live.answerNow()
QuizletJS.answers.inspect()           // the question on screen and its answer
QuizletJS.menu.toggle()
QuizletJS.destroy()                   // remove everything
```
