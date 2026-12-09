# Prompt for a new chat: WaygroundJS

Paste everything below the line into the new chat (or tell it to read `docs/wayground-prompt.md`).

---

I want to build **WaygroundJS**, a client-side script for **Wayground** (the site that used to be **Quizizz**; `quizizz.com` now goes to `wayground.com`). It should work like the other scripts in this repo:

- **BlookJS** (Blooket);
- **QuizletJS** (Quizlet Live);
- **KahootJS** (Kahoot, in progress).

The main goal is an **Auto Answer that picks the right answer**, plus a floating menu.

## Where things are

- Repo: `zrosen72/SchoolGamesJS` (private on GitHub), cloned at `/Users/zacharyrosen719/Documents/GitHub/SchoolGamesJS`, branch `main`. There is one folder per game; see the root `README.md`.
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
- `docs/kahoot-findings.md` is a good model for the write-up I want after investigating. `kahoot/` may exist by the time you start; read it if it does.
- Read the scripts before writing code. Don't modify `blooket/`, `quizlet/` or `kahoot/`.
- Put the new code in a **`wayground/`** folder:
  - `wayground/WaygroundJS.js`;
  - its built `wayground/bookmarklet.js`;
  - `wayground/README.md`, with features and a changelog (an entry for each change, same style as the others).
- Write the investigation up in `docs/wayground-findings.md`.
- When it works, add a Wayground row to the Games table and `wayground/` to the Layout in the root `README.md`.

## Rules (important)

- **Only use data my browser already receives**, or data Wayground shows publicly in its own pages (for example a public quiz's page, or a quiz I own and open while signed in).
- Don't try to get into Wayground's servers. Don't guess at or probe private or undocumented endpoints, and don't bypass logins or paywalls.
- If data in the browser is encoded, you may decode it **in the page**, with what the page itself has. Report it to me first.
- If the answer only exists on the server, say so and fall back to learning, importing, or a public quiz page (see below).
- **No bots, mass joining, fake players or flooding games.** One player, me, in games I'm in.
- Never type passwords or sign in for me. If something needs my login, ask me.
- **Investigate and report what you find before building big features.**
- Commit to `main` when a piece is done and tested. **This machine can't push** (no GitHub sign-in, no `gh`), so tell me when to push and I'll push from GitHub Desktop.

## What we learned from the other three games

| Game | Is the right answer in the browser before answering? | How the script gets it |
|---|---|---|
| Quizlet Live | **Yes.** The question arrives as a full card; the right choice has the same card id. | Read it from the Redux store (a fiber's `props.store`, `getState().live`). |
| Blooket | **No.** Checked on the server; the result says which was right. | Learn from each result, remember it in localStorage (keyed by text plus image), Import, Known Only. |
| Kahoot | **No.** `correctChoices` arrives only with the result. Question text reaches players only if the host shows it. | Learn from results. The quiz's public page shows answers, but it is on another site, so the game page can't read it. |

Find out which of these Wayground is, **separately for each mode** (see below), before building anything big.

## What I expect you'll find (verify; don't assume)

- **Framework.** Quizizz's player page has historically been a **Vue** app, not React.
  - Check for `__vue__` / `__vue_app__` on elements, and for a Pinia or Vuex store, before reusing the React fiber walking from QuizletJS.
  - If it's React, `rootFiber()`/`walk()` apply as they are. If it's Vue, write the equivalent walk over component instances and their props/state.
- **Player view.**
  - Unlike Kahoot, players normally see the **full question text and choices** on their own screen.
  - Each player moves at their own pace (questions in a random order per player, by default).
  - Players get feedback right after each answer.
- **Where the questions come from.**
  - The whole quiz may be loaded into the page when the game starts, instead of one question at a time. Check whether the right answers come with it, maybe encoded or under an unclear field name.
  - Log every network response the page gets (`performance.getEntriesByType("resource")`, and the responses themselves if the page keeps them) and every websocket message.
- **Modes to check:**
  - **live game**, Classic and Team;
  - **assigned / homework**, where students play on their own with no host;
  - any **practice / solo** mode.

  They may load questions and check answers differently.
- **Question types to handle**, each only if it shows up and is safe:
  - multiple choice;
  - multi-select (checkboxes);
  - fill-in-the-blank / typed answer;
  - match;
  - reorder;
  - drag-and-drop;
  - dropdown;
  - categorize.

  Polls, open-ended, draw and other ungraded types have no right answer: leave them alone.
- **Game features that affect answering:**
  - **Points depend on speed and streaks**, so Delay should default to 0.
  - **Redemption questions** and "**try again**" let you answer a missed question again. That is a legitimate second answer, so handle it on purpose. Otherwise answer exactly once.
  - **Power-ups** (50-50, double points, and so on) and **memes / leaderboard screens** between questions may need a click. That's Auto Continue, BlookJS's `continueTick()`.
- **The quiz's own page.**
  - A public quiz on Wayground has its own page, which may show the right answers (sometimes only when signed in as a teacher).
  - It might be on the **same site** as the game page; with Kahoot it wasn't.
  - If the game page knows the quiz id, check whether that quiz's page shows answers. Ask me before building anything that uses it.

## What to reuse

From **QuizletJS**:
- the store/component walking idea;
- the per-question `key` and `handled` set (answer once);
- `submit()`;
- Highlight (`tileNodes()`, `setLit()`), which outlines the right choice so I can click it myself;
- the Missed list and Export;
- remembered settings (`quizletjs-settings`, so `waygroundjs-settings`);
- the tabbed menu;
- `window.QuizletJS`, so `window.WaygroundJS`;
- `destroy()`. Running the script again destroys the old copy first.

From **BlookJS**:
- `answerTable`, `rememberAnswer()`, `normalize()`, `qid()`/`infoId()` (key by text plus image);
- `knownAnswerIndex()`, `guessIndex()` (never re-guess a known-wrong choice), `wrongTable`/`rememberWrong()`;
- `recordFeedback()`/`handleAnswerResult()`;
- `importAnswers()` (accepts `Question | Answer` lines, tab-separated lines, `{question: answer}` JSON, so QuizletJS's Export imports straight in);
- **Known Only** (`gflags.known`);
- `continueTick()`;
- the **Known answer / Guessing / Not known - your turn** status line.

For multi-select and typed answers, store **all** right answers for a question, not just one.

## Build the bookmarklet (every time WaygroundJS.js changes)

```bash
cd /Users/zacharyrosen719/Documents/GitHub/SchoolGamesJS && python3 build.py wayground
```

`build.py` finds the folder's `*JS.js` script, runs `node --check` on it, writes `wayground/bookmarklet.js`, and checks it decodes back exactly. ESLint isn't installed, and downloading it with `npx` gets blocked here.

## Lessons from building the other scripts

1. **Testing on the real site:** use **Claude in Chrome** (the `mcp__claude-in-chrome__*` tools; I'll connect the extension). Its `javascript_tool` runs in the page like DevTools' console, so use it to inspect data and messages.
2. **You can't load the script into the page yourself.** Strict Content-Security-Policies blocked `eval`, external scripts, localhost and CDNs on the other sites. Chrome exempts **bookmarklets**, so **I click the bookmarklet** in the right tab, and you take over from there. Check with `typeof window.WaygroundJS` first.
3. **Some data only goes by once.** Network responses and websocket messages sent before the script ran are gone, so:
   - look for them in the page's store or components first;
   - if you need to watch them live, tell me to click the bookmarklet **before** joining or starting.
4. **Fake test pages are fast:**
   - write a small HTML page in your scratchpad that copies the real data shapes (real field and prop names);
   - serve it with `python3 -m http.server --bind 127.0.0.1`;
   - open it in the built-in browser (`mcp__Claude_Browser__*`);
   - run scripted tests.

   Files outside the project folder only render as static snapshots there, so serve them over http.
5. **Don't open a second tab on the same live game.** In Blooket that disconnected me.
6. **Hosting:** I'll host a Wayground game or assign one from my account and give you the code or link. Joining a game I host is fine. Don't join anyone else's games.
7. **Double answers.** In Blooket a second answer came back "incorrect" with no right answer and greyed out the screen, which poisoned what the script learned. Ignore empty or odd results instead of learning from them.
8. **Watch for:**
   - the page's own timers;
   - extra screens that need a click;
   - questions that share text but differ by image;
   - random choice order (key answers by **text**, never by position);
   - slow networks.

## Plan (do in this order, reporting after each step)

1. **Investigate** with Claude in Chrome in a game I host (I'll give you the code), then an assigned quiz if I make one. For each mode, find:
   - the framework, and where the current question, its type, choices and answer handler live;
   - whether the whole quiz is loaded up front, and in what shape;
   - what's sent when you answer, and what comes back;
   - whether the right answer is in the browser **before** answering;
   - whether the page names the quiz, and whether that quiz's own page shows correct answers.

   Write it up in `docs/wayground-findings.md` (field names, message shapes, evidence), and report before building.
2. **Core:** a `wayground/WaygroundJS.js` skeleton from QuizletJS's structure: menu, store/component walking, settings, API, `destroy()`.
3. **Answer source**, depending on step 1:
   - **in the browser:** read it directly, like QuizletJS;
   - **not in the browser:** BlookJS-style learning from results, plus Import and Known Only;
   - **the quiz's own page:** propose it to me first.
4. **Auto Answer** per question type, answering once (redemption excepted), with Highlight, Delay (default 0), Known Only, and Auto Continue for the screens between questions.
5. **Game and Review tabs:**
   - Scoreboard/rank if the page has it;
   - Missed list;
   - Export (`Question | Answer` lines) of everything read or learned.
6. **Test** on a fake page and in a real game I host, then README + changelog, bookmarklet, root README row, commit, and tell me to push.

## Environment notes

- macOS, zsh. `node` and `python3` are available; `gh` and ESLint are not.
- Use your scratchpad for temporary files and fake pages. Put downloaded site JS in its own empty folder and only read it as text; never run it.
- I'm signed in to Wayground and GitHub in Chrome, not on this machine's command line.
