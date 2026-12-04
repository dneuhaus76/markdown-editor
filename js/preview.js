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
      runMermaid();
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

    // ---------- Scroll-sync (proportional, rAF-throttled) ----------
    function syncScroll(src, dst) {
      const max = src.scrollHeight - src.clientHeight;
      if (max <= 0) return;
      const ratio = src.scrollTop / max;
      const target = Math.round(ratio * (dst.scrollHeight - dst.clientHeight));
      if (Math.abs(dst.scrollTop - target) <= 1) return;
      dst.scrollTop = target;
    }
    let scrollRaf = null;
    editor.addEventListener('scroll', () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => { scrollRaf = null; syncScroll(editor, preview); });
    });
    preview.addEventListener('scroll', () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => { scrollRaf = null; syncScroll(preview, editor); });
    });

    // Expose to other modules via ctx.
    ctx.render = render;
    ctx.scheduleRender = scheduleRender;
    initMermaid();
  }

  window.PreviewModule = { init };
})();
