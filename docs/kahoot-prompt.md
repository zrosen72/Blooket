# Prompt for a new chat: KahootJS

Paste everything below the line into the new chat (or tell it to read `docs/kahoot-prompt.md`).

---

I want to build **KahootJS**, a client-side script for **Kahoot** (the player page at `kahoot.it`). It should work like my other two scripts in this repo, **BlookJS** (Blooket) and **QuizletJS** (Quizlet Live). The main goal is an **Auto Answer that picks the right answer**, plus a floating menu.

## Where things are

- Repo: `zrosen72/SchoolGamesJS` (private on GitHub), cloned at `/Users/zacharyrosen719/Documents/GitHub/Blooket`, branch `main`. There is one folder per game; see the root `README.md`.
- `quizlet/QuizletJS.js` (~950 lines) is the newest and cleanest script. **Use it as the template** for structure:
  - the tabbed menu (Play / Game / Review);
  - remembered settings;
  - Highlight;
  - the Missed list;
  - Export;
  - the API;
  - `destroy()`.
- `blooket/BlookJS.js` (~2,800 lines) is the one to copy when the answer is **not** in the browser. Reuse its parts for:
  - learning from feedback;
  - the answer and wrong-answer tables;
  - Import;
  - Known Only mode;
  - Auto Continue.
- Read both before writing code. Don't modify anything in `blooket/` or `quizlet/`.
- Put the new code in a **`kahoot/`** folder:
  - `kahoot/KahootJS.js`;
  - its built `kahoot/bookmarklet.js`;
  - `kahoot/README.md`, with features and a changelog (an entry for each change, same style as the other two).
- When it works, change Kahoot's row in the Games table of the root `README.md` and add `kahoot/` to its Layout.

## Rules (important)

- **Only use data my browser already receives**, or data Kahoot shows publicly in its own pages (for example a quiz that's public on Kahoot, or one I own and open while signed in).
- Don't try to get into Kahoot's servers. Don't guess at or probe private or undocumented endpoints, and don't bypass logins or paywalls. If the answer only exists on the server, say so and fall back to learning, importing, or a public quiz page (see below).
- **No bots, mass joining, fake players or flooding games.** One player, me, in games I'm in.
- Never type passwords or sign in for me. If something needs my login, ask me.
- **Investigate and report what you find before building big features.**
- Commit to `main` when a piece is done and tested. **This machine can't push** (no GitHub sign-in, no `gh`), so tell me when to push and I'll push from GitHub Desktop.

## How the other two found the answer (read this first)

- **Quizlet Live: the answer is in the browser.**
  - The Redux store, found by walking React fibers for a `props.store` whose `getState().live` exists, holds the whole set, every team's progress and the scores.
  - The question is sent as a full card, so the right choice is the one with the same card id.
  - The answer handler is `onSubmitAnswer` on the view component. See `readLive()`, `liveData()` and `submit()` in `quizlet/QuizletJS.js`.
- **Blooket: the answer is not in the browser.**
  - Answers are checked on the server.
  - I confirmed this by logging every websocket message, the room state, storage, network requests (`performance.getEntriesByType("resource")`) and the site's own downloaded JS.
  - So BlookJS learns the right answer from the result shown after answering, remembers it in localStorage (keyed by question text plus image), and accepts imported answers.

Find out which of these Kahoot is, for each mode, before building anything big.

## What I expect you'll find (verify; don't assume)

- `kahoot.it` is a React app. The game probably runs over a **CometD/Bayeux websocket**, with messages whose data carries a JSON string. Log what actually arrives:
  - when the question starts;
  - when you answer;
  - when the result shows.
- In a normal live game the **player screen often shows only coloured shapes**. The question text and answer text are on the host's screen unless the host turns on showing them on players' devices. Check what the player page receives in both cases.
- The right answer is probably sent to players **only after** they answer or the timer ends ("correct / incorrect" plus the right choice). If so, the live-game approach is BlookJS's:
  - learn from that result and remember it for next time (the same quiz is often replayed);
  - Import;
  - Known Only.
- **A public kahoot's page** (the quiz's own page on Kahoot, opened in my browser) may show its questions and which answers are correct.
  - If the game page tells the player which quiz is being played (a quiz id or title in what the browser receives), check whether that quiz's public page lists the answers.
  - If it does, an "Open quiz / Load answers" step that reads the **page Kahoot itself shows me** is allowed.
  - Calling Kahoot's internal APIs directly, or guessing ids, is not. Report what you find and ask me before building this.
- **Points depend on speed**, so answering fast matters. Keep QuizletJS's Delay setting, but its default should be 0.
- Kahoot accepts one answer per question. Still, answer exactly once and never blind-retry, like the other two do.
- Question types to handle, each only if it shows up and is safe:
  - quiz (2–6 choices);
  - true/false;
  - multi-select;
  - type answer;
  - puzzle (put in order);
  - slider.

  Polls, word clouds, open-ended and drop-pin have no right answer: leave them alone or pick nothing.
- There's also **self-paced / assigned (challenge)** mode, where students play on their own. Check it separately; it may load the questions differently.

## What to reuse

From **QuizletJS**:
- `rootFiber()`, `walk()` and the Redux store lookup;
- the per-question `key` and `handled` set (answer once);
- `submit()`;
- Highlight (`tileNodes()`, `setLit()`), which outlines the right tile so I can click it myself;
- the Missed list and Export;
- remembered settings (`quizletjs-settings`, so `kahootjs-settings`);
- the tabbed menu;
- `window.QuizletJS`, so `window.KahootJS`;
- `destroy()`. Running the script again destroys the old copy first.

From **BlookJS**:
- `answerTable`, `rememberAnswer()`, `normalize()`, `qid()`/`infoId()` (key by text plus image);
- `knownAnswerIndex()`, `guessIndex()` (never re-guess a known-wrong choice), `wrongTable`/`rememberWrong()`;
- `recordFeedback()`/`handleAnswerResult()`;
- `importAnswers()` (accepts `Question | Answer` lines, tab-separated lines, `{question: answer}` JSON; Quizlet's Export output imports straight in);
- **Known Only** (`gflags.known`);
- `continueTick()`;
- the **Known answer / Guessing / Not known - your turn** status line.

## Build the bookmarklet (every time KahootJS.js changes)

```bash
cd /Users/zacharyrosen719/Documents/GitHub/Blooket && python3 build.py kahoot
```

`build.py` finds the folder's `*JS.js` script, runs `node --check` on it, writes `kahoot/bookmarklet.js`, and checks it decodes back exactly. ESLint isn't installed, and downloading it with `npx` gets blocked here.

## Lessons from building BlookJS and QuizletJS

1. **Testing on the real site:** use **Claude in Chrome** (the `mcp__claude-in-chrome__*` tools; I'll connect the extension). Its `javascript_tool` runs in the page like DevTools' console, so use it to inspect data and messages.
2. **You can't load the script into the page yourself.** Blooket's Content-Security-Policy blocked `eval`, external scripts, localhost and CDNs; Kahoot may too. Chrome exempts **bookmarklets**, so **I click the bookmarklet** in the right tab, and you take over from there. Check with `typeof window.KahootJS` first.
3. **To log websocket traffic** without changing the page's code, look for the socket or CometD client in React props/state or the Redux store. A wrapper installed after the page connected misses earlier messages, so I may need to click the bookmarklet before joining. Say which.
4. **Fake test pages are fast:**
   - write a small HTML page in your scratchpad that copies the real data shapes (a fake React fiber tree or store with the real prop names);
   - serve it with `python3 -m http.server --bind 127.0.0.1`;
   - open it in the built-in browser (`mcp__Claude_Browser__*`);
   - run scripted tests.

   Files outside the project folder only render as static snapshots there, so serve them over http.
5. **Don't open a second tab on the same live game.** In Blooket that disconnected me.
6. **Hosting:** I'll host a Kahoot from my account (on another device or tab, my choice) and give you the PIN. Joining a game I host is fine. Don't join anyone else's games.
7. Watch for the page's own timers, extra screens that need a click (podium, "get ready", nickname, avatar), and slow networks.

## Plan (do in this order, reporting after each step)

1. **Investigate** with Claude in Chrome in a game I host (I'll give you the PIN), with "show questions on players' devices" both off and on. Also check a self-paced challenge if I make one. For each, find:
   - where the current question, its type, choices and answer handler live (React props, Redux store, websocket messages);
   - what's sent when you answer, and what comes back;
   - whether the right answer is in the browser **before** answering;
   - whether the page names the quiz (id or title), and whether that quiz's public page shows correct answers.

   Write up what you find (field names, message shapes, evidence) before building.
2. **Core:** a `kahoot/KahootJS.js` skeleton from QuizletJS's structure: menu, store/fiber walking, settings, API, `destroy()`.
3. **Answer source**, depending on step 1:
   - **in the browser:** read it directly, like QuizletJS;
   - **not in the browser:** BlookJS-style learning from results, plus Import and Known Only;
   - **public quiz page:** propose it to me first.
4. **Auto Answer** per question type, answering once, with Highlight, Delay (default 0) and Known Only. Add Auto Continue only if there are screens that need clicking.
5. **Game and Review tabs:**
   - Scoreboard/rank if the page has it;
   - Missed list;
   - Export (`Question | Answer` lines) of everything learned or loaded.
6. **Test** on a fake page and in a real game I host, then README + changelog, bookmarklet, root README row, commit, and tell me to push.

## Environment notes

- macOS, zsh. `node` and `python3` are available; `gh` and ESLint are not.
- Use your scratchpad for temporary files and fake pages. Put downloaded site JS in its own empty folder and only read it as text; never run it.
- I'm signed in to Kahoot and GitHub in Chrome, not on this machine's command line.
