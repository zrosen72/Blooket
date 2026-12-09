# Prompt for a new chat: QuizletJS (then Kahoot)

Paste everything below the line into the new chat (or tell it to read `docs/quizlet-prompt.md`).

---

I want to build **QuizletJS**, a client-side script for Quizlet that works like my Blooket script **BlookJS**, and later a Kahoot version. Start with Quizlet. The main goal is an **Auto Answer that picks the right answer**, plus a floating menu.

## Where things are

- Repo: `zrosen72/SchoolGamesJS` (private on GitHub; formerly `Blooket`), cloned at `/Users/zacharyrosen719/Documents/GitHub/Blooket`, branch `main`. One folder per game; see the root `README.md`.
- `blooket/BlookJS.js` (~2,700 lines) is the Blooket script. **Base QuizletJS on it**: read it first and reuse its patterns (listed below). Don't modify anything in `blooket/`.
- `blooket/README.md` is BlookJS's docs and changelog; follow the same style.
- Put the new code in a **`quizlet/`** folder: `quizlet/QuizletJS.js`, its built `quizlet/bookmarklet.js`, and `quizlet/README.md` (features + changelog, with an entry for each change). Update the Games table in the root `README.md` when Quizlet works.

## Rules (important)

- Only use data my browser already receives, or data Quizlet shows publicly (a public set's page). Don't try to get into Quizlet's or Kahoot's servers, don't guess or probe private/undocumented endpoints, and don't bypass logins or paywalls. If the answer only exists on the server, say so and fall back to learning or importing (see below).
- Never type passwords or sign in for me. If something needs my login, ask me.
- Investigate and report what you find **before** building big features.
- Commit to `main` when a piece is done and tested. **This machine can't push** (no GitHub sign-in, no `gh`), so tell me when to push and I'll push from GitHub Desktop.

## What to reuse from blooket/BlookJS.js (read these parts)

- **Finding the page's data through React:** `rootFiber()`, `walk()`, `readQuestion()`. They find the React root (`__reactContainer$…` on `#root`/`#__next`), then walk fibers' `memoizedProps` / hook `memoizedState` to find the component that holds the current question and its `sendAnswer`. Quizlet is also a React (Next.js) app, so the same approach should work; also check `__NEXT_DATA__` and any app/Redux store on the page.
- **Answer memory:** `answerTable` / `rememberAnswer()` / `saveAnswers()` in localStorage, `normalize()`, and `qid()` / `infoId()` (a question id of `text #imagefile`, because Blooket sets reuse one question text with different images). `knownAnswerIndex()`, `guessIndex()` (never re-guess known-wrong choices), `wrongTable` / `rememberWrong()`.
- **Import:** `importAnswers()` / `importEntries()` (accepts `Question | Answer` lines, tab-separated lines, `{question: answer}` JSON, or question-set JSON) plus the Import box in the menu. For Quizlet, a set's term/definition list maps straight onto this.
- **Auto Answer loop:** `randomAnswerTick()`, including **Known Only** mode (`gflags.known`: only answer known questions, leave the rest to the player).
- **Answer exactly once:** `answerSentOnPage()` and the `answered.tries` logic. Blooket's server answers a *second* answer with "incorrect" and an empty list, which greyed out the screen and poisoned learning. Assume Quizlet/Kahoot might punish double answers too: answer once, retry only if the page shows nothing was sent.
- **Auto Continue:** `continueTick()`, which waits out the wrong-answer penalty (`incorrectTime`) and keeps retrying, instead of giving up after a few tries.
- **Learning from feedback:** `recordFeedback()` and `handleAnswerResult()`, which learn the right answer from what's shown or sent after answering.
- **Menu:** `buildMenu()` with `toggleRow`, `infoList`, `actionButton`, `section`, `field`, drawn in a Shadow DOM so the site's CSS can't touch it. Alt/Option+B toggles it. A status line shows **Known answer / Guessing / Not known - your turn**.
- **Public API on `window`** (`window.BlookJS`, so `window.QuizletJS`) with console helpers like `answers.inspect()`, `answers.sources()`, `answers.import()`, `answers.wrong()`.
- **Cleanup:** `destroy()` removes every listener, timer, wrapper and the menu. Running the script again first destroys the old copy.

## Build the bookmarklet (every time QuizletJS.js changes)

```bash
cd /Users/zacharyrosen719/Documents/GitHub/Blooket && python3 build.py quizlet
```

`build.py` finds the folder's `*JS.js` script, runs `node --check` on it, writes `quizlet/bookmarklet.js`, and checks it decodes back exactly. ESLint isn't installed, and downloading it with `npx` gets blocked here.

## Lessons from building BlookJS (save yourself the time)

1. **Testing in the real site:** use **Claude in Chrome** (the `mcp__claude-in-chrome__*` tools; I'll connect the extension). Your `javascript_tool` runs in the page like DevTools' console, so use it to inspect data and messages.
2. **You can't load the script into the page yourself.** Blooket's Content-Security-Policy blocked `eval`, external scripts, `fetch` to localhost, iframes to localhost, and jsDelivr. Quizlet likely has a strict CSP too. Chrome exempts **bookmarklets**, so **I click the bookmarklet** in the right tab, and you take over from there. Check with `typeof window.QuizletJS` first.
3. **Fake test pages are fast:** write a small HTML page in your scratchpad that copies the real site's data shapes (a fake React fiber tree with the real prop names), serve it with `python3 -m http.server --bind 127.0.0.1`, open it in the built-in browser (`mcp__Claude_Browser__*`), and run scripted tests (compare old vs new versions). Files outside the project folder only render as static snapshots in the built-in browser, so serve them over http.
4. **Check the real data before assuming.** In Blooket, the previous attempt guessed at field names; the real data showed the answer key never reaches the browser. I confirmed it by logging every websocket message (`room.dispatchMessage`), the room state, storage, network requests (`performance.getEntriesByType("resource")`), and the site's own downloaded JS (`curl` into an empty scratch folder, then `grep`). Do the same kind of sweep for Quizlet, especially **Quizlet Live**.
5. **Opening a second tab on the same live game disconnected me** (Blooket error 4003). Don't do that during a live game.
6. Questions can share text and differ only by image. Key answers per image too.
7. Watch for the page's own timers (wrong-answer penalties), extra screens that need a click, and slow-network cases.

## Plan for Quizlet (do in this order, reporting after each step)

1. **Investigate** with Claude in Chrome on a set I open (I'll give you a link). For each study mode (**Flashcards, Learn, Test, Match**, plus any games like Blast/Gravity, and **Quizlet Live** if I can host one), find:
   - where the set's terms/definitions live in the page (React props, `__NEXT_DATA__`, store, network responses);
   - where the current question, its choices and its answer handler live;
   - what happens when you answer (DOM, React state, network requests or websocket messages);
   - whether the right answer is in the browser **before** answering.

   Write up what you find (files, field names, evidence) before building.
2. **Core:** `quizlet/QuizletJS.js` skeleton reusing BlookJS's menu, fiber walking, answer memory, import, API and `destroy()`.
3. **Set reader:** load the current set's term/definition pairs into the answer table automatically (both directions, since Learn/Test can ask term→definition or definition→term), plus an "Export answers" button that produces BlookJS-compatible `Question | Answer` lines.
4. **Auto Answer per mode:** multiple choice, true/false, written (type the answer), and Match (pair tiles). Answer once, with Known Only, optional delay, and Auto Continue.
5. **Quizlet Live:** only if step 1 shows the answer reaches the browser, or the set's terms are available to me publicly; otherwise learn from feedback like BlookJS.
6. **Test** each mode on a fake page and on the real site, then README + changelog, bookmarklet, commit, and tell me to push.

## Later: Kahoot

Now has its own prompt: `docs/kahoot-prompt.md`.

Same approach, in a new `kahoot/` folder with `kahoot/KahootJS.js`. In a live Kahoot game the answers are probably checked on Kahoot's server, like Blooket. Investigate what the player page receives (websocket messages) before building, and only use a quiz's answers if the quiz itself is public on Kahoot or I own it. Never guess at private APIs.

## Environment notes

- macOS, zsh. `node` and `python3` are available; `gh` and ESLint are not.
- Use your scratchpad for temporary files and fake pages; put downloaded site JS in its own empty folder and only read it as text, never run it.
- I'm signed in to Quizlet and GitHub in Chrome, not on this machine's command line.
