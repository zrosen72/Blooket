# BlookJS

Part of [SchoolGamesJS](../README.md). Rebuild the bookmarklet with `python3 build.py blooket` from the repo root.

BlookJS is a **client-side** Blooket script that adds an in-page
control panel for game automation, prize information,
and lobby inventory actions.

> **Disclaimer:** BlookJS interacts with Blooket's page runtime and game
> actions. Using third-party scripts may violate Blooket's rules or
> affect other players' experience. Use at your own discretion. Features
> can break when Blooket changes its website.

## Changelog
### Unreleased
- Runs lighter: removed the search for answer keys in page data, network responses, game messages and storage. It ran every 2 seconds and never found anything, because Blooket only sends the right answer after you answer. Learning from results and Import are unchanged. `BlookJS.answers.scan()` and `BlookJS.answers.sources()` are gone with it.
- The automation loop runs every 50 ms instead of 25 ms (and at most once per 40 ms when the game updates), and Auto Answer looks for the question every 100 ms instead of 40 ms.
- Tested on fake pages (Auto Answer, Target Richest, Auto Hack, Close Hacked); not measured in a real game.
- Auto Hack now hacks everyone by default: it no longer skips targets with less than 40% of your Crypto. To skip poor targets again, give a share, for example `BlookJS.crypto.autoHack(true, 40)`; `BlookJS.crypto.autoHack(true, 0)` goes back to hacking everyone.
- New **Auto Hack** switch (Crypto Hack tab, or `BlookJS.crypto.autoHack(true)`): when you hack someone, it guesses a password for you, never one already known to be wrong for that player. If the target has less than 40% of your Crypto, it leaves the hack without guessing instead (change the share with `BlookJS.crypto.autoHack(true, 25)` for 25%). It leaves the way the page does when there is nobody to hack; if Blooket doesn't let it leave after 3 tries, it guesses instead. Cyber Hack picks the target only after you claim the Hack prize, so this can't decide before claiming. Status shows the last hack (target, their Crypto, guessed or skipped); `BlookJS.crypto.lastHack()` returns it.
- New **Close Hacked** switch (Crypto Hack tab, or `BlookJS.crypto.closeHacked(true)`): closes the "you got hacked" pop-up as soon as it appears, the same way its own button does. Blooket won't let you claim a prize while it's open, so this also keeps Auto Prize going.
- Auto Hack guesses smarter: a player's real password is in every set of options offered when hacking them, so it first guesses passwords that were in every set so far, and once a guess is right it uses that password every time after. `BlookJS.crypto.hack.hints()` shows `likely` and `known`.
- Tested live in Cyber Hack: Auto Hack left a hack on a target with 50 Crypto against 240 on the first try, made exactly one guess on a target with more, and Close Hacked closed the pop-up every time. The smarter guessing order was tested on a fake page.
- The menu opens on the right tab even when the bookmarklet is clicked in the lobby, before the page title changes (`gold.` is Gold Quest, `cyber.` is Cyber Hack).
- Crypto Hack is now called **Cyber Hack** in Blooket (page title "Cyber Hack", at `cyber.blooket.com`). The menu opens on the Crypto Hack tab for it again. Checked in a real Cyber Hack lobby: the messages BlookJS uses (`prizeSelected`, `hackPasswordOptions`, `passwordGuessResult`) are unchanged.
- Cyber Hack has no Target Richest: you never choose whom to hack. After a Hack prize the page only asks for password options (`requestHackPasswordOptions`, empty), and the server answers with the target it picked (`hackPasswordOptions` with `targetPlayerName`). No message the page sends names a player.
- New **Target Richest** switch (Gold Quest tab, or `BlookJS.quest.targetRichest(true)`): on a Take or Swap prize it picks whoever has the most gold. It only picks from the players Blooket itself lists (still connected, not you), sends the pick once, and tries again, at the richest player at that moment, only if the screen is still up 1.5 seconds later (at most 3 times). A Swap is always with the richest, even if they have less than you: Blooket doesn't let you skip it, and the richest is still the best of the choices. Status now shows the richest player; `BlookJS.quest.richest()` and `BlookJS.quest.lastTarget()` return it from the console. Tested on a fake Gold Quest page; not yet in a real game.
- Moved into the `blooket/` folder of the SchoolGamesJS repo (renamed from `Blooket`). The bookmarklet is now `blooket/bookmarklet.js`, built with `build.py`.
- Auto Answer now looks for answer keys in data the browser already has before guessing: page (React) state, network responses (fetch/XHR), game-room state and messages, and local/session storage. Anything found is added to the learned-answer table.
- New console helpers: `BlookJS.answers.scan()`, `BlookJS.answers.sources()`, `BlookJS.answers.inspect()`.
- Import answers yourself: paste them into the new **Import** box on the General tab, or call `BlookJS.answers.import(...)`. Accepts one `Question | Answer` (or `Question<Tab>Answer`) per line, a JSON object of `{ "question": "answer" }`, or a question-set JSON with a `questions` list (`question`/`text` plus `correctAnswers`, as text or choice index).
- Auto Answer learns from wrong answers: a choice marked wrong is never guessed again for that question, and a right answer is learned even when the game doesn't show the answer key. Wrong choices are saved in localStorage under `blookjs-wrong`; see them with `BlookJS.answers.wrong()`. `BlookJS.answers.clear()` clears both lists.
- Learned answers now match questions that differ only in spacing or capitalization.
- The General tab's Status shows **Known answer** or **Guessing** for the question on screen.
- Fixed: Auto Answer didn't record its own pick when it answered by key press, so right/wrong feedback was sometimes lost.
- Fixed: typing in the menu could count as picking an answer.
- Removed unused variables (`catch (error)` bindings that were never read).
- Tested on a real Gold Quest game: Blooket sends one question at a time with no answer key (`text`, `answers`, `image`, `number`, `qType`), and nothing answer-shaped is in page state, game-room state, storage or network traffic. The correct answer only arrives in the feedback after you answer (`correctAnswers`), and that is where Auto Answer learns it.
- Fixed: sets that reuse one question text (e.g. "Name that Logo!") and differ only by image shared a single learned answer. Questions with an image are now stored as `text #imagefile`; plain text is still used as a fallback, so `Question | Answer` imports keep working. `BlookJS.answers.inspect()` shows the id, plus the known answer and any choices known to be wrong.
- Fixed: when the same question came up twice in a row, the second answer's feedback was not recorded.
- Tested live in Gold Quest: Auto Answer learned the correct answer from every question's feedback, keyed per logo image.
- Fixed: Auto Continue could get stuck on "Press Anywhere to Continue" after a wrong answer. Blooket ignores continue until its `incorrectTime` wait (3 seconds) is over, and Auto Continue gave up after about 2.4 seconds. It now waits out the penalty and keeps trying until the screen moves on.
- Gold Quest: with Auto Skip or Auto Prize on, the "No Players to Interact With" screen (Take/Swap with nobody to pick) is skipped right away instead of after about 10 seconds.
- Fixed: every so often a question showed "INCORRECT" with every choice greyed out as "?". Auto Answer kept pressing the number key until the result came back and, after 2 seconds, sent the answer again directly; when the page was slow to update or the network was slow, the server got a second answer, and Blooket replies to a second answer with "incorrect" and no answers. It now answers once and only retries while the page shows nothing was sent (at most 3 tries). That reply is also no longer recorded as a wrong choice, and answers are learned straight from the server's `answerResult` message.
- New **Known Only** switch (General tab, or `BlookJS.general.knownOnly(true)`): Auto Answer only answers questions it has a learned or imported answer for and leaves the rest to you. It still learns from the ones you answer, and picks up answers imported while a question is on screen. The Status line shows "Not known - your turn" for those questions.
- Checked live in Gold Quest: Blooket's server sends each question without its answer key (`showQuestion`) and only sends `correctAnswers` after you answer (`answerResult`); no other message or the room state carries it. So answers come from learning or importing; learned answers carry over between games with the same set.

### v0.14.1
Bug Fixes:
- Fixed bug where Auto Correct and Auto Answer conflict. Now you can learn answers fast instead of waiting for the dumb 3 second timer


## Features

-   Floating, draggable control panel with minimize, restore, and close
    controls
-   Tabs tailored to different Blooket activities
-   Live status section for the current game, stage, prize, and other
    available state
-   Toggle-based automation and manual action buttons
-   Status messages for action results and errors
-   A small minimized pill in the bottom left to reopen the menu
-   `Alt/Option+B` keyboard shortcut to show or hide the panel

## Tabs

### General

General-purpose controls intended to work across game modes.

-   **Random Answer** --- submits a randomly selected answer (answer key not stored on client anymore)
-   **Known Only** --- with Autoanswer on, only answers questions it
    already knows (learned or imported) and leaves the rest to you
-   **Auto Continue** --- automatically continues after you answer, as soon as Blooket allows it (after a wrong answer that's once its penalty wait is over)
-   **Status** --- displays the current game title, whether the
    question has been answered, and whether Auto Answer knows the
    answer or is guessing
-   **Import** --- paste a question set's answers (`Question | Answer`
    per line, or JSON) so Auto Answer knows them

### Lobby

Tools for the Market and Blooks pages.

-   **Batch Buy** --- buy a specified quantity of a named pack
-   Shows your available token balance, pack price, and estimated total
-   Processes large purchases in batches of up to 100 packs per request
-   Reports how many packs were bought, how many Blooks were opened, how
    many were new, and the remaining tokens
-   **Unlock All (fake)** --- displays unowned Blooks as unlocked
    locally; this is display-only and does not grant ownership on the
    server
-   **Sell Duplicates** --- sells extra copies while keeping one copy of
    each Blook
-   **Sell Commons** --- sells all Common Blooks
-   **Sell Uncommons and Below** --- sells Common and Uncommon Blooks
-   Protects high rarities when
    selling duplicates
-   Requires a second click within six seconds to confirm a bulk-selling
    action (protection)

### Gold Quest

Prize information and automation for Gold Quest.

-   **Reveal Contents** --- displays the pending prize on the pumpkin
    choices
-   **Skip Prize** --- attempts to move past the current prize
-   **Claim Prize** --- reveals and claims a prize
-   **Auto Reveal** --- displays prize information on the pumpkins
-   **Auto Skip** --- automatically skips losing outcomes and "Nothing"
    prizes
-   **Auto Prize** --- automatically selects and claims a prize, and
    skips the "No Players to Interact With" screen
-   **Dual Mode** --- combines Auto Skip and Auto Prize
-   **Target Richest** --- on Take or Swap, picks the player with the
    most gold
-   **Status** --- shows the current stage, pending prize, and Gold
    score

### Crypto Hack

Prize and hack-stage helpers for Crypto Hack.

-   **Reveal Contents** --- displays the current prize
-   **Skip Prize** --- attempts to skip the current prize
-   **Claim Prize** --- claims the current prize
-   **Skip Hack** --- sends a claim request configured to skip the hack
-   **Auto Reveal** --- displays prize information on the boxes
-   **Auto Skip** --- automatically skips configured prize types
-   **Auto Prize** --- automatically claims prizes
-   **Auto Hack** --- guesses hack passwords for you on every hack
-   **Close Hacked** --- closes the pop-up when you get hacked
-   **Dual Mode** --- combines Auto Skip and Auto Prize
-   **Status** --- shows the stage, prize, Crypto score, hack target,
    and remaining password options
-   **Hack hints** --- tracks incorrect guesses for a target and lists
    password options that have not been eliminated
-   **Password guessing** --- supports selecting a password option or
    using the first remaining hint

### Fishing Frenzy

Fishing automation and catch information.

-   **Reveal Contents** --- shows the next catch when available, or
    lists the top five estimated catches by odds
-   **Cast / Reel** --- attempts the action appropriate to the current
    fishing stage
-   **Claim Prize** --- attempts to claim the current catch
-   **Auto Fish** --- automates casting, reeling, and claiming
-   **Auto Reveal** --- shows the next online catch and its rarity when
    available
-   **Auto Skip** --- hides on-screen distractions in online fishing
-   **Dual Mode** --- combines Auto Fish and Auto Skip
-   **Remove time limit** --- removes the start-screen 30-minute maximum
    while enabled
-   **Status** --- displays the fishing stage, catch, and weight when
    available
-   **Catch odds** --- includes an internal odds table for multiple lure
    levels

## Panel controls

-   **Drag:** move the menu by dragging its header
-   **Minimize:** collapse the menu into the BlookJS pill
-   **Restore:** click the pill to reopen the menu
-   **Close:** remove the menu completely and stop all BlookJS hacks (or ***APIs***)
-   **Toggle visibility:** press `Alt+B`

The menu automatically selects a tab based on the current page or game
title when it starts.

## Installation and usage

BlookJS is supplied as a JavaScript snippet. The provided source does
not include a browser extension manifest, userscript metadata, or a
standalone installer, so installation depends on how you choose to load
the script.

1.  Open Blooket and navigate to the relevant game or page.
2.  Run the BlookJS script in the environment you use to load the
    snippet. (userscript, console, bookmarklet, etc.)
3.  Use the menu tabs to access the features available for the current
    page.
4.  Check the status area for feedback if an action cannot run.

Some actions require the relevant page to be open first. For example,
batch buying requires the Market page, selling and fake unlock require
the Blooks page, and game-specific features require the matching game
state to be available.

## Important notes

-   **Fake unlock is visual only.** It does not change server-side
    ownership. (just like show it to your friends or something idk)
-   Batch purchases check the displayed token balance and pack cost
    before buying.
-   Bulk selling asks for a second click within six seconds before it
    proceeds.
-   Some actions depend on Blooket's internal React state, message
    handlers, and page runtime. Website updates can make these features
    stop working.
-   The script does not include a separate backend or persistent
    settings store in the supplied source.
-   Use responsibly and follow the rules th- *blah blah blah nobody cares, use hacks however you like*

## Technical overview

-   **Language:** JavaScript
-   **Interface:** DOM-based floating panel using Shadow DOM for UI
    isolation
-   **Game integration:** reads page state and uses available game
    callbacks/messages
-   **Automation loop:** starts only while one or more automation
    options are enabled
-   **Cleanup:** closing the panel calls the script's destroy routine to
    remove its listeners, timers, and UI
-   **API:** oh yeah, this also comes with an API like BlookJS.quest or BlookJS.crypto, menu is just that with buttons

## Contributing

Just open a pull request
Yeah that's it

Pull requests have to be detailed and explain what was changed, removed, improved, or added.

## Project status
### Work In Progress

The script is known as **BlookJS**. Feature
availability depends on the current Blooket page and game state.
