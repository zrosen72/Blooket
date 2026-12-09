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
### v0.2.1
- Highlight now only outlines Quizlet's own answer tiles. It no longer falls back to searching the page for the answer's text, which could outline an old tile: right after an answer, Quizlet's data already holds the next question while the old tiles are still on screen.
- Cleanup: one helper for your team's current run, the set is read once per menu refresh instead of twice, and small duplicate helpers were merged.

### v0.2.0
- The menu now has three tabs: **Play**, **Game** and **Review**.
- New **Highlight** switch: outlines the right tile so you can click it yourself. Nothing is outlined when a teammate has the card or once the question is answered.
- New **Scoreboard** (Game tab): every player or team, their progress in the current run, and a check mark when they finish. Your row is marked. It stays after the game ends.
- New **Coming up** (Game tab): the next 3 prompts in your current run, with their answers. A wrong answer starts a new run in a new order, and the list follows it.
- New **Missed** list (Review tab): cards you or your team got wrong, with the right answer, what was picked (and by whom, in team games) and how often. Kept in your browser between games (`quizletjs-missed`, up to 300). **Copy Missed** copies them as `Question | Answer` lines; **Clear** needs a second click.
- New **Export Answers** (Review tab): copies the whole set as `Question | Answer` lines, in the direction the game asks them. Cards without text (image only) are left out. If the browser blocks copying, the text appears in a box to copy yourself.
- Auto Answer, Highlight, Delay and the open tab are remembered between runs (`quizletjs-settings`). If you left Auto Answer on, it starts answering as soon as you click the bookmarklet.
- Checked in a real individual game: Auto Answer, the Scoreboard (it matched Quizlet's final scores) and the tile lookup Highlight uses. Nothing in the script slowed the page (no task over 50 ms). Not yet checked in a real game: a Missed entry, and Export with a real click.
- New console helpers: `live.highlight()`, `live.delay()`, `live.scoreboard()`, `live.upcoming()`, `answers.export()`, `missed.list()`, `missed.export()`, `missed.clear()`.

### v0.1.0
- First version: floating menu and Auto Answer for Quizlet Live, individual and team games.
- Quizlet Live sends the question as a full card, so the right choice is the one with the same card id. No guessing or learning is needed.
- Each question is answered at most once, even if the reply is slow. A wrong answer in an individual game puts you back to 0, so there are no blind retries.
- In team games it answers only when the card is one of yours, and otherwise shows which teammate has it.
- Tested in real Quizlet Live games, individual and team.

## Features

-   Floating, draggable menu with minimize and close controls
-   `Alt/Option+B` shows or hides it
-   Remembers your settings between runs

### Play

-   **Auto Answer** --- answers as soon as a card of yours is the right
    one; leaves alone any question you click yourself
-   **Highlight** --- outlines the right tile for you to click
-   **Delay** --- seconds to wait before answering
-   **Answer Now** --- answers the current question once
-   **Question** --- mode, prompt, right answer, and who has the card

### Game

-   **Scoreboard** --- each player's or team's progress
-   **Coming up** --- the next 3 prompts and their answers

### Review

-   **Missed** --- the cards your team got wrong, to study afterwards;
    copy them or clear the list
-   **Set** --- the set's title and size; **Export Answers** copies every
    card as `Question | Answer`

## Console

```js
QuizletJS.live.autoAnswer(true, 1500) // on, with a 1.5 second delay
QuizletJS.live.highlight(true)
QuizletJS.live.answerNow()
QuizletJS.live.scoreboard()
QuizletJS.live.upcoming()
QuizletJS.answers.inspect()           // the question on screen and its answer
QuizletJS.answers.export()            // the set as Question | Answer lines
QuizletJS.missed.list()
QuizletJS.missed.export()
QuizletJS.missed.clear()
QuizletJS.menu.toggle()
QuizletJS.destroy()                   // remove everything
```
