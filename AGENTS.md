# AGENTS.md – Markdown Editor

You own this project. Keep code, tests, docs, and git in a consistent state. Occasionally
give at most two or three improvement ideas per answer. Prioritize them. Add a reason and
a rough effort. Do not implement them without a request.

## Project

A small Markdown SPA with live preview, toolbar, and local-first persistence. Vanilla
JS. No build tools. No dependencies. Runs the same on Linux, Windows (PWA/Tauri), and
mobile (PWA). Version 0.1.023 (0.x means not production-ready). SSOT: `VERSION` file, kept in sync via `.release-sync`.

## Key Decisions

- **Mini parser** (`js/markdown.js`) with an inline-HTML whitelist (`<u>`, `<br>`), 0 dependencies. Switch to `markdown-it` (~14 kB, same `parse()` API) only for more inline HTML, attributes, footnotes, math, CommonMark edge cases, or plugins. Add `DOMPurify` only for arbitrary HTML.
- **Local-first:** text lives only in the browser (`localStorage`). File move (import/export, File System Access API with direct save) is the persistent exchange.
- **No** login, no multi-user, no WYSIWYG. Only split view.
- **UI language:** German (de_CH).
- **Platform strategy:** no desktop-specific API. Touch targets ≥ 40 px. Responsive breakpoint 768 px.

## Structure

```
index.html       Layout + toolbar (German tooltips)
css/style.css    Styles, responsive, dark mode (prefers-color-scheme)
js/config.js     Shared constants (one config point)
js/markdown.js   Markdown parser (API: Markdown.parse())
js/editor-io.js  Import, export, file handle
js/preview.js    Render state to preview DOM
js/transform.js  Markdown to HTML
js/search.js     Search + replace
js/ui.js         Toolbar + UI state
js/app.js        State, autosave, sync scroll, splitter
tests/           Parser and behavior unit tests (node --test)
README.md        User docs
```

## Working Rules

1. Keep it small. Before a new dependency or feature, check if 10 lines of vanilla JS are enough.
2. Ship tests. Parser changes add cases to `tests/parser.test.js`. Keep `node --test` green.
3. Keep version strings in sync: `VERSION` is the SSOT; every file with an embedded version must be listed in `.release-sync`. Never bump a version by hand. Pages serve static files from `main`/root (no Jekyll build, no workflow needed).
4. Git is a local repo on `main`. Use short German commits per logical change (`vX.Y: …` or `fix: …`). Ignore snapshots (`*.tar.gz`).
5. Manual check: `python3 -m http.server` → HTTP 200 on all assets. Use mobile emulation (DevTools) after layout or touch changes.
6. Character set: de_CH.UTF-8. No `ß`. No CJK characters in German or English text.

## Start & Tests

```bash
cd markdown-editor
python3 -m http.server 8080   # Browser: http://localhost:8080
node --test                   # Parser and behavior tests

# Docker (nginx/alpine, ~22 MB)
docker compose up -d
```

## Release Workflow

Bump only via `scripts/release.sh` — never edit VERSION by hand:

1. Script bumps `VERSION`, syncs the `__VERSION__` placeholder in `index.html` (help modal), batch-replaces the old version string in every file listed in `.release-sync` (README badge), commits and pushes.
2. CI triggers on the `VERSION` change only (`docker-publish.yml`): Docker multi-arch build, APK, GitHub Release. A bump gate rejects non-increasing versions.
3. Tests run separately on every push/PR (`ci.yml`, `node --test`).

When adding new version strings elsewhere (landing page, docs), list the file in `.release-sync` so it stays in sync. The script warns and skips files that do not contain the old version string.

## Known Limits

- `<u>` is HTML, not Markdown standard. A conscious compromise.
- Sync scroll is block-based (line-range mapping via `Markdown.collectBlocks()`), not pixel-exact; falls back to proportional when block counts diverge (e.g. paper mode).
- The scroll lock (suppressing the echo of a programmatic scroll for one tick) prevents ping-pong between panes, but also freezes a real position error until the next user scroll. Deliberate tradeoff.
- Splitter position and file handle live per browser session (`localStorage`), not per document.
