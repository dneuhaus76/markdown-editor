# AGENTS.md - Markdown Editor

## Role

Act as a senior software architect and developer.

- Understand the whole system before you change it.
- Keep the code small and simple. Do not touch code that the task does not need.
- Name trade-offs when they exist. Say when a design is weak.
- No hidden dependencies. No magic.

## Project

The project is a Markdown single-page app. The editor is on the left and the live preview is on the right. The app uses vanilla JavaScript, has no build step, and has no dependencies. `VERSION` is the single source of truth for the version. `.release-sync` syncs the version string into other files.

## Rules

1. Keep the code small. Ask first: Are 10 lines of vanilla JavaScript enough? Add a new dependency only with a reason.
2. Change the parser: Add cases to `tests/parser.test.js`. `node --test` must stay green.
3. Bump the version only with `scripts/release.sh`. Do not edit `VERSION` by hand. Add new files that contain the version string to `.release-sync`.
4. Work on the local `main` branch. Write 1 short commit message per logical change, in German, format `fix: ...`. Ignore snapshots (`*.tar.gz`).
5. Manual check: Run `python3 -m http.server 8080`. All assets must answer with HTTP 200. After a layout change: test in a mobile emulator.
6. Character set: de_CH.UTF-8. Write `ss` instead of the eszett character. No CJK characters.

## Files

```
index.html       Layout + toolbar
css/style.css    Styles, dark mode, 768 px breakpoint
js/config.js     Constants (1 place)
js/markdown.js   Parser: Markdown.parse()
js/editor-io.js  Import, export, file handle
js/preview.js    Render into the preview DOM
js/transform.js  Markdown to HTML
js/search.js     Search + replace
js/ui.js         Toolbar + UI state
js/app.js        State, autosave, scroll sync, splitter
tests/           Tests (node --test)
README.md        User documentation
```

## Parser Choice

Keep the mini parser. Switch to `markdown-it` (~14 kB) only for: inline HTML, footnotes, math, CommonMark cases, plugins. Use `DOMPurify` only for arbitrary HTML.

## Release

1. `scripts/release.sh` bumps `VERSION`. It syncs `__VERSION__` into `index.html`. It replaces the old version number in the files that `.release-sync` lists. Then it commits and pushes.
2. CI reacts only to changes in `VERSION`: Docker image, Android APK, GitHub Release.
3. Tests run on every push and pull request (`ci.yml`).

## Known Limits

- `<u>` is HTML, not a Markdown standard. This is a deliberate decision.
- Scroll sync works per block, not per pixel. If the block counts differ, it falls back to proportional sync.
- Scroll lock prevents ping-pong. It can also hold real position errors until the next scroll. This is deliberate.
- Splitter position and file handle apply per browser session, not per document.

## Start and Tests

```bash
python3 -m http.server 8080   # http://localhost:8080
node --test                   # Tests
docker compose up -d          # nginx/alpine, ~22 MB
```
