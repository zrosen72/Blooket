#!/usr/bin/env python3
"""Rebuild the bookmarklet for each game script in this repo.

Each game lives in its own folder with one main script named like `BlookJS.js`
(any `*JS.js` file). This writes `<folder>/bookmarklet.js` next to it as
`javascript:(function(){...})();`, URL-encoded, and checks it decodes back exactly.

    python3 build.py            # every game
    python3 build.py blooket    # one game
"""

import pathlib
import shutil
import subprocess
import sys
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent
SAFE = "()'*!~._-"


def build(script: pathlib.Path) -> None:
    source = script.read_text(encoding="utf-8")
    wrapped = "(function(){" + source + "})();"
    bookmarklet = "javascript:" + urllib.parse.quote(wrapped, safe=SAFE)
    if urllib.parse.unquote(bookmarklet[len("javascript:"):]) != wrapped:
        sys.exit(f"{script}: bookmarklet does not decode back to the script")
    if shutil.which("node"):
        check = subprocess.run(["node", "--check", str(script)], capture_output=True, text=True)
        if check.returncode != 0:
            sys.exit(f"{script}: syntax error\n{check.stderr}")
    out = script.parent / "bookmarklet.js"
    out.write_text(bookmarklet, encoding="utf-8")
    print(f"{out.relative_to(ROOT)}: {len(bookmarklet):,} bytes from {script.name}")


def main() -> None:
    wanted = set(sys.argv[1:])
    games = sorted(p for p in ROOT.iterdir() if p.is_dir() and not p.name.startswith(".") and p.name != "docs")
    if wanted:
        unknown = wanted - {g.name for g in games}
        if unknown:
            sys.exit("unknown game folder: " + ", ".join(sorted(unknown)))
        games = [g for g in games if g.name in wanted]
    built = 0
    for game in games:
        scripts = sorted(game.glob("*JS.js"))
        if len(scripts) > 1:
            sys.exit(f"{game.name}: more than one *JS.js script: " + ", ".join(s.name for s in scripts))
        if scripts:
            build(scripts[0])
            built += 1
    if not built:
        sys.exit("no game scripts found")


if __name__ == "__main__":
    main()
