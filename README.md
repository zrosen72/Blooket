# SchoolGamesJS

Client-side scripts for classroom quiz games. Each one adds an in-page
menu with automation for that game, and runs as a bookmarklet or from the
browser console.

> **Disclaimer:** these scripts interact with each game's page and game
> actions. Using third-party scripts may break a site's rules or affect
> other players. Use at your own discretion. Features can break whenever a
> site changes.

## Games

| Game | Script | Status | Docs |
|---|---|---|---|
| Blooket | [`blooket/BlookJS.js`](blooket/BlookJS.js) | Working | [blooket/README.md](blooket/README.md), [findings](docs/blooket-findings.md) |
| Quizlet | [`quizlet/QuizletJS.js`](quizlet/QuizletJS.js) | In progress (Quizlet Live) | [quizlet/README.md](quizlet/README.md) |
| Kahoot | `kahoot/` | Planned | [docs/kahoot-prompt.md](docs/kahoot-prompt.md) |
| Wayground (Quizizz) | `wayground/` | Planned | [docs/wayground-prompt.md](docs/wayground-prompt.md) |

## Layout

```
README.md          this overview
build.py           rebuilds every game's bookmarklet
LICENSE
blooket/           BlookJS: script, bookmarklet, docs and changelog
quizlet/           QuizletJS: script, bookmarklet, docs and changelog
docs/              plans and notes
```

Each game gets its own folder with one main script named `<Name>JS.js`,
its built `bookmarklet.js`, and a `README.md` with its features and
changelog.

## Using a script

1. Open the game's `bookmarklet.js` (for example
   [`blooket/bookmarklet.js`](blooket/bookmarklet.js)) and copy its whole
   contents.
2. Make a new bookmark in your browser and paste that as its URL.
3. Open the game and click the bookmark. The menu appears; `Alt/Option+B`
   shows or hides it.

You can also paste the main script (for example `blooket/BlookJS.js`) into
the browser console. Some sites' security settings block that; bookmarklets
still work.

## Building

After changing a game's script, rebuild its bookmarklet:

```bash
python3 build.py            # every game
python3 build.py blooket    # one game
```

It checks the script's syntax (with `node`, if installed) and that the
bookmarklet decodes back to the exact script.

## Contributing

Open a pull request that explains what was changed, removed, improved or
added, and add an entry to that game's changelog.
