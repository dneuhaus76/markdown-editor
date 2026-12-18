// Markdown-Editor – GPL-3.0 (see LICENSE)
// Minimal Markdown parser (line-based, no dependencies).
// Supports: headings, bold/italic/strikethrough, inline code, fenced code blocks,
// links, images, unordered/ordered lists, tables, blockquotes, hr, paragraphs.

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Sanitize URL: positive list. Only http(s), mailto, and raster image data URIs pass.
// SVG data URIs are blocked: an embedded SVG can carry script content (XSS).
// Any other scheme (javascript:, vbscript:, file:) is neutralized to '#'.
// Relative paths (no scheme) are allowed.
function sanitizeUrl(url) {
  const trimmed = url.trim();
  if (/^(https?:|mailto:)/i.test(trimmed)) return trimmed;
  // Raster formats only. svg+xml and similar scriptable types are rejected.
  if (/^data:image\/(png|jpe?g|gif|webp|bmp|avif)[;,]/i.test(trimmed)) return trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return trimmed; // relative path
  return '#'; // unsafe scheme → neutralize
}

// Inline formatting. Code spans run first so their content is not formatted.
function inline(text) {
  let out = escapeHtml(text);
  // Code spans are protected via placeholders so later rules do not format their content.
  const codes = [];
  out = out.replace(/`([^`]+)`/g, (_, c) => {
    codes.push('<code>' + c + '</code>');
    return '\x00' + (codes.length - 1) + '\x00';
  });
  // Whitelisted inline HTML (restored after escaping; code spans are already protected).
  out = out.replace(/&lt;u&gt;/g, '<u>').replace(/&lt;\/u&gt;/g, '</u>');
  out = out.replace(/&lt;br\s*\/\s*&gt;|&lt;br&gt;/g, '<br>');
  // Color spans: <span style="color:#hex">…</span> (display only, no other styles)
  out = out.replace(/&lt;span\s+style=&quot;color:\s*(#[0-9a-fA-F]{3,8}|[a-zA-Z]+)&quot;\s*&gt;([\s\S]*?)&lt;\/span&gt;/g,
    '<span style="color:$1">$2</span>');
  // alt is already escaped once by escapeHtml(text) above: raw alt text could
  // close the attribute and inject handlers. Do not escape it a second time.
  out = out.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, url) => '<img src="' + sanitizeUrl(url.trim()) + '" alt="' + alt + '">');
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text, url) => '<a href="' + sanitizeUrl(url.trim()) + '" target="_blank" rel="noopener">' + text + '</a>');
  // Bold-italic first (***…*** / ___…___), then bold (**…** / __…), then italic.
  out = out.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  out = out.replace(/(^|[^A-Za-z0-9_*])___([^_]+)___/g, '$1<strong><em>$2</em></strong>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^A-Za-z0-9_*])__([^_]+)__(?![A-Za-z0-9])/g, '$1<strong>$2</strong>');
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  // Underscore italic: only at a word boundary (no letter/digit before or after),
  // so identifiers like my_var_name stay untouched.
  out = out.replace(/(^|[^A-Za-z0-9_])_([^_\n]+)_(?![A-Za-z0-9])/g, '$1<em>$2</em>');
  out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  out = out.replace(/==([^=]+)==/g, '<mark>$1</mark>');
  // Sub/superscript: after ~~strikethrough~~ so single tildas do not collide.
  out = out.replace(/~([^~\s][^~]*)~/g, '<sub>$1</sub>');
  out = out.replace(/\^([^^\s][^^]*)\^/g, '<sup>$1</sup>');
  return out.replace(/\x00(\d+)\x00/g, (_, n) => codes[Number(n)]);
}

// Split a table row into cells; trims and drops empty outer cells from leading/trailing pipes.
function splitRow(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
}

// Cell background color: <div style="background-color:#hex">text</div> as the whole cell content.
// Returns null when the cell holds anything else, so normal cells stay untouched.
const BG_CELL_RE = /^<div\s+style="background-color:\s*(#[0-9a-fA-F]{3,8}|[a-zA-Z]+)"\s*>([\s\S]*?)<\/div>$/;

// A color value is safe only as a bare hex code or plain name. Values with extra
// declarations (e.g. ";background-image:url(...)") are rejected: they must not leak into an attribute.
function isValidBgColor(color) {
  return /^#[0-9a-fA-F]{3,8}$/.test(color) || /^[a-zA-Z]+$/.test(color);
}

function parseBgCell(cell) {
  const m = cell.match(BG_CELL_RE);
  if (!m) return null;
  // Defense in depth: even if the regex were loosened later, only valid colors pass.
  if (!isValidBgColor(m[1])) return null;
  return { bg: m[1], inner: inline(m[2]) };
}

// Render one table cell; applies background-color when the cell uses the div syntax.
function renderCell(tag, cell) {
  const bg = parseBgCell(cell);
  if (!bg) return '<' + tag + '>' + inline(cell) + '</' + tag + '>';
  return '<' + tag + ' style="background-color:' + bg.bg + '">' + bg.inner + '</' + tag + '>';
}

// Build nested lists from consecutive list lines (2 spaces or 1 tab per indent level).
function buildList(lines) {
  const lvl = (l) => l.match(/^\s*/)[0].replace(/\t/g, '  ').length >> 1;
  const base = Math.min.apply(null, lines.map(lvl));
  const tagOf = (l) => /^\s*\d+\.\s+/.test(l) ? 'ol' : 'ul';
  let html = '', cur = null, i = 0;
  const close = () => { if (cur) { html += '</' + cur + '>'; cur = null; } };
  while (i < lines.length) {
    const line = lines[i];
    if (i > 0 && lvl(line) > base) { i++; continue; } // orphan deep line – skip
    const tag = tagOf(line);
    if (cur !== tag) { close(); html += '<' + tag + '>'; cur = tag; }
    const content = line.replace(/^\s*(?:[-*+]|\d+\.)\s+/, '');
    i++;
    const nested = [];
    while (i < lines.length && lvl(lines[i]) > base) nested.push(lines[i++]);
    // Task list: - [ ] open / - [x] done (checkbox is clickable in the preview)
    const task = content.match(/^\[([ xX])\]\s+(.*)$/);
    const li = task
      ? '<li class="task"><input type="checkbox" data-task' + (/^[xX]$/.test(task[1]) ? ' checked' : '') + '> ' + inline(task[2])
      : '<li>' + inline(content);
    html += li + (nested.length ? buildList(nested) : '') + '</li>';
  }
  close();
  return html;
}

const MAX_BLOCKQUOTE_DEPTH = 32;

// Block-start patterns. Single source of truth: parseInner() uses them to
// split blocks, and collectBlocks() reuses them for scroll-sync line mapping.
// Order matters: heading before hr before blockquote before table before list.
const BLOCK_START_RE = /^(?:#{1,6}\s|```|\s*<div\s+class="page-break">\s*<\/div>\s*$|\s*<div\s+style="background-color:\s*(?:#[0-9a-fA-F]{3,8}|[a-zA-Z]+)"\s*>[\s\S]*<\/div>\s*$|^>\s?|\s*\|?[\s:|-]+\|[\s:|-]*$|^\s*(?:[-*+]|\d+\.)\s+)/;
const HR_RE = /^\s*(?:---+|\*\*\*+)\s*$/;
const TABLE_SEP_RE = /^\s*\|?[\s:|-]+\|[\s:|-]*$/;

// Collect source line ranges of top-level blocks (used by the scroll-sync).
function collectBlocks(md) {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const ranges = [];
  let i = 0;
  const n = lines.length;
  while (i < n) {
    const line = lines[i];
    if (/^```/.test(line)) {
      const open = i;
      i++;
      while (i < n && !/^```/.test(lines[i])) i++;
      ranges.push([open, Math.min(i, n - 1)]); // closing fence, or EOF
      i++;
      continue;
    }
    if (HR_RE.test(line)) {
      ranges.push([i, i]);
      i++;
      continue;
    }
    // Quote/table/list: the parser merges consecutive matching lines into one element,
    // so the range must cover all of them (1:1 with preview children).
    if (/^>\s?/.test(line)) {
      const start = i;
      while (i < n && /^>\s?/.test(lines[i])) i++;
      ranges.push([start, i - 1]);
      continue;
    }
    if ((line.includes('|') && i + 1 < n && TABLE_SEP_RE.test(lines[i + 1]) && lines[i + 1].includes('-'))) {
      const start = i;
      i += 2; // header + separator
      while (i < n && lines[i].includes('|') && lines[i].trim() !== '') i++;
      ranges.push([start, i - 1]);
      continue;
    }
    if (/^\s*(?:[-*+]|\d+\.)\s+/.test(line)) {
      const start = i;
      while (i < n && /^\s*(?:[-*+]|\d+\.)\s+/.test(lines[i])) i++;
      ranges.push([start, i - 1]);
      continue;
    }
    if (/^(#{1,6})\s/.test(line) ||
        /^\s*<div\s+class="page-break">\s*<\/div>\s*$/.test(line) ||
        /^\s*<div\s+style="background-color:\s*(?:#[0-9a-fA-F]{3,8}|[a-zA-Z]+)"\s*>[\s\S]*<\/div>\s*$/.test(line)) {
      ranges.push([i, i]);
      i++;
      continue;
    }
    if (line.trim() === '') { i++; continue; }
    const start = i;
    i++;
    while (i < n && lines[i].trim() !== '' && !BLOCK_START_RE.test(lines[i])) i++;
    ranges.push([start, i - 1]);
  }
  return ranges;
}

function parse(md) {
  if (typeof md !== 'string') throw new TypeError('markdown: input must be a string');
  return parseInner(md, 0);
}

function parseInner(md, depth) {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block (language tag: mermaid → diagram, else plain code)
    if (/^```/.test(line)) {
      const lang = line.slice(3).trim().toLowerCase();
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++; // skip closing fence (or EOF)
      if (lang === 'mermaid') {
        out.push('<div class="mermaid">\n' + escapeHtml(buf.join('\n')) + '\n</div>');
      } else {
        out.push('<pre><code>' + escapeHtml(buf.join('\n')) + '</code></pre>');
      }
      continue;
    }

    // Heading (optional anchor ID: ### Title {#custom-id})
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      let text = h[2];
      let id = '';
      const idm = text.match(/\s*\{#([A-Za-z0-9_-]+)\}\s*$/);
      if (idm) { id = idm[1]; text = text.slice(0, text.length - idm[0].length); }
      out.push('<h' + h[1].length + (id ? ' id="' + id + '"' : '') + '>' + inline(text) + '</h' + h[1].length + '>');
      i++;
      continue;
    }

    // Horizontal rule
    if (HR_RE.test(line)) {
      out.push('<hr>');
      i++;
      continue;
    }

    // Page break (block-level HTML, whitelisted; own line)
    if (/^\s*<div\s+class="page-break">\s*<\/div>\s*$/.test(line)) {
      out.push('<div class="page-break"></div>');
      i++;
      continue;
    }

    // Background-color block: <div style="background-color:#hex">…</div> (single line)
    const bgMatch = line.match(/^\s*<div\s+style="background-color:\s*(#[0-9a-fA-F]{3,8}|[a-zA-Z]+)"\s*>\s*(.*?)\s*<\/div>\s*$/);
    if (bgMatch) {
      out.push('<div class="bg-block" style="background-color:' + bgMatch[1] + '">' + inline(bgMatch[2]) + '</div>');
      i++;
      continue;
    }

    // Blockquote (recursive, depth-limited to prevent stack overflow)
    if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
      if (depth >= MAX_BLOCKQUOTE_DEPTH) {
        out.push('<blockquote>' + escapeHtml(buf.join('\n')) + '</blockquote>');
      } else {
        out.push('<blockquote>' + parseInner(buf.join('\n'), depth + 1) + '</blockquote>');
      }
      continue;
    }

    // Table: header row followed by a separator row
    if (line.includes('|') && i + 1 < lines.length &&
        TABLE_SEP_RE.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      const header = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(splitRow(lines[i++]));
      }
      let t = '<table><thead><tr>';
      for (const c of header) t += renderCell('th', c);
      t += '</tr></thead><tbody>';
      for (const r of rows) {
        t += '<tr>';
        for (const c of r) t += renderCell('td', c);
        t += '</tr>';
      }
      t += '</tbody></table>';
      out.push(t);
      continue;
    }

    // Lists (unordered / ordered), nested via indentation
    if (/^\s*(?:[-*+]|\d+\.)\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*(?:[-*+]|\d+\.)\s+/.test(lines[i])) {
        items.push(lines[i++]);
      }
      out.push(buildList(items));
      continue;
    }

    // Blank line
    if (line.trim() === '') {
      i++;
      continue;
    }

    // Paragraph: collect until blank line or next block start
    const buf = [line];
    i++;
    while (i < lines.length && lines[i].trim() !== '' && !BLOCK_START_RE.test(lines[i])) {
      buf.push(lines[i++]);
    }
    out.push('<p>' + inline(buf.join(' ')) + '</p>');
  }

  return out.join('\n');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { parse, inline, escapeHtml, collectBlocks };
} else {
  // collectBlocks ist Pflicht: preview.js ruft es bei jedem Render auf
  // (Scroll-Sync-Map). Fehlt es, stirbt der Drag&Drop-Import im catch.
  window.Markdown = { parse, inline, collectBlocks };
}
