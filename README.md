# Markdown Editor

[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://dneuhaus76.github.io/markdown-editor/)
[![Docker Hub](https://img.shields.io/badge/docker-dneuhaus76%2Fmarkdown--editor-blue)](https://hub.docker.com/r/dneuhaus76/markdown-editor)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-green.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-0.1.023-blue)](VERSION)

A small, fast Markdown editor with split live preview, A4 printing, and local-first persistence. No framework, build step, or runtime dependencies.

**[Open the live app](https://dneuhaus76.github.io/markdown-editor/)**

---

## Highlights

- Live editor and preview split view
- A4 page preview and print-to-PDF
- Mermaid diagrams
- File import/export and local autosave
- Responsive desktop and mobile interface
- Docker image for amd64 and arm64

### A4 Page View & Print-to-PDF

Toggle the **A4** button to see your document with real page breaks at exactly 210 × 297 mm. The print stylesheet maps 1:1 to physical paper – no surprises when you hit `Ctrl+P`. Ideal for documents that must look right on paper (reports, letters, handouts).

![Screenshot](https://raw.githubusercontent.com/dneuhaus76/markdown-editor/main/_assets/screenshot.jpg)

<div class="page-break"></div>

### Mermaid Diagrams

Write a fenced code block with the `mermaid` language tag and the preview renders it as an interactive diagram:

```mermaid
graph LR
  A[Start] --> B{Decision}
  B -->|Yes| C[Done]
  B -->|No| A
```

Flowcharts, sequence diagrams, Gantt charts – all supported. The toolbar button inserts a ready-to-edit template.

### Split View with Live Preview

Editor on the left, rendered output on the right. Updates in real time as you type. On mobile: swipe between editor and preview, or use the toggle labels.

### Image Embedding

==Drag & drop an image into the editor== – it becomes a base64 Data-URI in your document. Paste from clipboard works too. The file is self-contained; no external image references to break.

---

### Task Lists with Clickable Checkboxes

```markdown
- [x] Write README
- [ ] Ship v1.0
```

Checkboxes are interactive in the preview – click to toggle, and the editor updates.

### Find & Replace

`Ctrl+F` / `Ctrl+H` with a dedicated search bar. Works across the full document, not just the visible viewport.


<div class="page-break"></div>
### Autosave & File System Access

- Autosaves to `localStorage` on every change.
- Import/export `.md` files.
- On Chromium: the File System Access API saves directly back to the open file (no "Save As" dialog).

### Dark Mode

Follows `prefers-color-scheme`. No toggle needed – it just works.

### Colors for Text and Background

Use a hex code or a plain color name. Only these two forms are accepted; all other CSS is ignored.

Text color with `<span>`:

```html
<span style="color:#b30000">red text</span>
```

Background block on its own line:

```html
<div style="background-color:#ff9900">highlighted block</div>
```

Table cell background – put the `<div>` into one cell:

```markdown
| <div style="background-color:#6699ff">Dune: Part One Re-Release</div> | normal cell |
|---|---|
```

Colors work everywhere in the document: paragraphs, headings, lists, and tables. The color applies to the whole block or cell. Inline formatting (bold, italic) still works inside colored text.

---

## Other Capabilities

| Feature | Detail |
|---|---|
| Toolbar | Burger menu with core actions + expandable panel; identical on desktop and mobile |
| Parser | Accepts both syntax variants: `*em*`/`_em_`, `**strong**`/`__strong__`, list markers `-`/`*`/`+` |
| Keyboard shortcuts | Bold, Italic, Link, Find, Replace, Undo, Print – all standard bindings |
| Heading IDs | `### Title {#id}` for anchor links |
| Highlight & sub/superscript | `==text==`, `H~2~O`, `x^2^` |
| Word/character counter | Status bar, always visible |
| Security | `sanitizeUrl()` blocks unsafe URL schemes (`javascript:`, `data:` in `<img>`) |
| Responsive | Touch targets ≥ 40 px, mobile-first CSS |

---

## Start

### Browser

Simply open `index.html` in any modern browser.

```bash
python3 -m http.server 8080
# → http://localhost:8080
```

### Docker

Pull the published image and start it:

```bash
docker run -d \
  --name markdown-editor \
  --restart unless-stopped \
  -p 8080:80 \
  dneuhaus76/markdown-editor
```

Or build the image locally:

```bash
docker build -t markdown-editor:0.x .
docker run -d --name markdown-editor --restart unless-stopped -p 8080:80 markdown-editor:0.x
# → http://localhost:8080
```

---

## Structure

```
index.html       Layout + toolbar
css/style.css    Styles, responsive, dark mode, A4 print, status bar
js/markdown.js   Mini Markdown parser (testable via node)
js/app.js        State, toolbar, autosave, import/export, images, search, Mermaid
tests/           Parser unit tests (not needed by application)
Dockerfile       nginx on Alpine (not needed by application)
docker-compose.yml (not needed by application)
```

---

## Platform Strategy

- **Linux / Desktop**: browser
- **Windows**: PWA or Tauri wrapper around the same base
- **Mobile**: PWA (responsive, touch-optimized)

---

## License

[GPL-3.0](LICENSE) (copyleft) – derivatives must stay open source.

Copyright (C) 2026 Daniel Neuhaus
