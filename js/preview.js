// Markdown-Editor – GPL-3.0 (see LICENSE)
// Preview: render, paper pagination (A4/Letter), Mermaid, scroll-sync, print handlers.
(function () {
  'use strict';

  const PAPER_MODES = ['normal', 'a4', 'letter'];
  const PAPER_HEIGHTS = { a4: MDConfig.A4_HEIGHT_MM, letter: MDConfig.LETTER_HEIGHT_MM };
  const PAPER_LABELS = { normal: 'normal', a4: 'A4', letter: 'Letter' };

  function init(ctx) {
    if (!ctx || !ctx.editor || !ctx.preview) return;
    const { editor, preview } = ctx;
    let paperMode = 'normal';

    // ---------- Mermaid (lazy) ----------
    function initMermaid() {
      if (window.mermaid) {
        mermaid.initialize({ startOnLoad: false, theme: 'default' });
      }
    }
    async function runMermaid() {
      if (!window.mermaid) return;
      try { await mermaid.run({ nodes: preview.querySelectorAll('.mermaid') }); }
      catch (e) { console.warn('Mermaid render failed:', e.message); }
    }

    // ---------- Paper pagination ----------
    function paginate(html, heightMm) {
      const sheet = document.createElement('div');
      sheet.className = 'paper-sheet a4-measure';
      sheet.innerHTML = html;
      preview.appendChild(sheet);
      const cs = getComputedStyle(sheet);
      const budget = heightMm * MDConfig.PX_PER_MM - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const pages = [];
      let cur = [], used = 0;
      for (const el of sheet.children) {
        if (el.classList.contains('page-break')) {
          if (cur.length) { pages.push(cur); cur = []; used = 0; }
          continue;
        }
        const s = getComputedStyle(el);
        const h = Math.round(el.getBoundingClientRect().height + parseFloat(s.marginTop) + parseFloat(s.marginBottom));
        if (used + h > budget && cur.length) { pages.push(cur); cur = []; used = 0; }
        cur.push(el);
        used += h;
      }
      pages.push(cur);
      sheet.remove();
      if (!pages.length) pages.push([]);
      return pages.map(p => '<div class="paper-sheet">' + p.map(el => el.outerHTML).join('') + '</div>').join('\n');
    }

    // ---------- Render ----------
    function render() {
      const html = Markdown.parse(editor.value);
      if (paperMode === 'normal') {
        preview.innerHTML = html;
      } else {
        preview.innerHTML = paginate(html, PAPER_HEIGHTS[paperMode]);
      }
      runMermaid().then(() => {
        // Mermaid-Render ist asynchron: erst nach Abschluss die Sync-Map
        // neu vermessen (Diagramm-Höhen sind sonst noch nicht final).
        mapDirty = true;
        syncScroll('editor');
      });
      // Content changed -> old map positions are stale; force a rebuild.
      mapDirty = true;
      syncScroll('editor'); // keep both panes aligned after the DOM changed
    }
    let renderTimer = null;
    function scheduleRender() {
      clearTimeout(renderTimer);
      renderTimer = setTimeout(render, MDConfig.RENDER_DEBOUNCE_MS);
    }

    // ---------- Paper size cycling button ----------
    const btnPaper = document.getElementById('btn-paper');
    if (btnPaper) {
      btnPaper.addEventListener('click', () => {
        const idx = PAPER_MODES.indexOf(paperMode);
        paperMode = PAPER_MODES[(idx + 1) % PAPER_MODES.length];
        applyPaperMode();
        render();
      });
    }

    function applyPaperMode() {
      preview.classList.toggle('a4-page', paperMode !== 'normal');
      preview.classList.toggle('paper-letter', paperMode === 'letter');
      if (btnPaper) {
        btnPaper.dataset.mode = paperMode;
        btnPaper.title = 'Page size: ' + PAPER_LABELS[paperMode];
        btnPaper.classList.toggle('active', paperMode !== 'normal');
      }
      // @page cannot be set via a selector – inject a style tag for Letter.
      let tag = document.getElementById('paper-page-style');
      if (paperMode === 'letter') {
        if (!tag) {
          tag = document.createElement('style');
          tag.id = 'paper-page-style';
          document.head.appendChild(tag);
        }
        tag.textContent = '@media print { @page { size: Letter; margin: 20mm 15mm; } }';
      } else if (tag) {
        tag.remove();
      }
    }

    // ---------- Print: auto paper + mobile preview ----------
    const mobileQuery = window.matchMedia('(max-width: 768px)');
    let printState = null;
    window.addEventListener('beforeprint', () => {
      printState = { mode: paperMode, view: document.body.dataset.view };
      if (paperMode === 'normal') {
        paperMode = 'a4';
        applyPaperMode();
      }
      if (mobileQuery.matches) document.body.dataset.view = 'preview';
      render();
    });
    window.addEventListener('afterprint', () => {
      if (!printState) return;
      const st = printState; printState = null;
      paperMode = st.mode;
      applyPaperMode();
      if (mobileQuery.matches) document.body.dataset.view = st.view;
      render();
    });

    // ---------- Scroll-sync (blockwise, rAF-throttled) ----------
    // Proportional sync drifts when blocks have different heights (headings,
    // tables, code, paper sheets). Markdown.collectBlocks() gives the source
    // line range of each top-level block; the preview children map 1:1 to
    // those blocks in normal mode. Interpolate inside blocks, clamp at the
    // edges, fall back to proportional if anything does not line up.
    let mapDirty = true;   // preview DOM changed -> rebuild on next scroll
    let syncBlock = null;  // { line, top, bottom } per preview element, ascending

    function buildSyncMap() {
      mapDirty = false;
      syncBlock = null;
      const kids = preview.children;
      if (!kids.length) return;
      const ranges = Markdown.collectBlocks(editor.value);
      if (!ranges.length) return; // empty document
      if (ranges.length !== kids.length) {
        // Derived DOM (paper sheets) -> proportional fallback is expected there.
        // In normal mode a mismatch means parser/sync drift: make it visible.
        if (paperMode === 'normal') {
          console.warn('Sync: block count mismatch (source=' + ranges.length + ', preview=' + kids.length + ') -> proportional fallback');
        }
        return;
      }
      const pTop = preview.getBoundingClientRect().top;
      const out = [];
      for (let k = 0; k < kids.length; k++) {
        const top = kids[k].getBoundingClientRect().top - pTop;
        out.push({ line: ranges[k][0], top: top, bottom: top + kids[k].offsetHeight });
      }
      syncBlock = out;
    }

    function proportionalTarget(src, dstMax) {
      const srcMax = Math.max(1, src.scrollHeight - src.clientHeight);
      return Math.round((src.scrollTop / srcMax) * dstMax);
    }

    function editorScrollTarget() {
      const dstMax = Math.max(0, preview.scrollHeight - preview.clientHeight);
      if (!syncBlock) return proportionalTarget(editor, dstMax);
      const lineCount = Math.max(1, editor.value.split('\n').length);
      const srcMax = Math.max(1, editor.scrollHeight - editor.clientHeight);
      const pos = (editor.scrollTop / srcMax) * (lineCount - 1);
      let i = 0;
      while (i < syncBlock.length - 1 && syncBlock[i + 1].line <= pos) i++;
      const cur = syncBlock[i];
      const next = syncBlock[i + 1];
      if (!next) return cur.top;
      // Map the position inside the block to its rendered height. Interpolating
      // between block anchors alone drifts up to half a block height.
      const span = Math.max(1, next.line - cur.line);
      const frac = Math.min(1, Math.max(0, (pos - cur.line) / span));
      const blockPx = cur.bottom - cur.top;
      return Math.round(cur.top + Math.min(frac, 1) * blockPx);
    }

    function previewScrollTarget() {
      const srcMax = Math.max(1, editor.scrollHeight - editor.clientHeight);
      if (!syncBlock) return proportionalTarget(preview, srcMax);
      const lineCount = Math.max(1, editor.value.split('\n').length);
      const top = preview.scrollTop;
      let i = 0;
      while (i < syncBlock.length - 1 && syncBlock[i + 1].top <= top) i++;
      const cur = syncBlock[i];
      const next = syncBlock[i + 1];
      let pos;
      if (top <= cur.top) pos = cur.line;
      else if (!next || top >= cur.bottom) pos = next.line;
      else pos = cur.line + ((top - cur.top) / Math.max(1, next.top - cur.top)) * (next.line - cur.line);
      return Math.round((pos / Math.max(1, lineCount - 1)) * srcMax);
    }

    let syncLock = 0; // programmatic-scroll guard: suppress the scroll event we just caused
    function syncScroll(direction) {
      const view = document.body.dataset.view;
      if (view === 'editor') return; // mobile: preview pane hidden
      if (mapDirty) buildSyncMap();
      if (view === 'preview') return; // mobile: editor pane hidden
      if (syncLock) return; // echo of our own programmatic scroll -> ignore
      const target = direction === 'preview' ? previewScrollTarget() : editorScrollTarget();
      const dst = direction === 'preview' ? editor : preview;
      if (Math.abs(dst.scrollTop - target) > 1) {
        syncLock = 1;
        dst.scrollTop = target;
        setTimeout(() => { syncLock = 0; }, 0);
      }
    }

    let scrollRaf = null;
    function requestSync(direction) {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => { scrollRaf = null; syncScroll(direction); });
    }
    editor.addEventListener('scroll', () => requestSync('editor'));
    preview.addEventListener('scroll', () => requestSync('preview'));
    window.addEventListener('resize', () => { mapDirty = true; requestSync(); });

    // Expose to other modules via ctx.
    ctx.render = render;
    ctx.scheduleRender = scheduleRender;
    initMermaid();
  }

  window.PreviewModule = { init };
})();
