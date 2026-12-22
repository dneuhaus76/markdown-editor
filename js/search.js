// Markdown-Editor – GPL-3.0 (see LICENSE)
// Find & Replace bar.
(function () {
  'use strict';

  function init(ctx) {
    if (!ctx || !ctx.editor) return;
    const { editor } = ctx;
    let searchBar = null;
    let searchMatches = [];
    let currentMatchIdx = -1;
    // Cursor position saved while the bar is open. The editor keeps its
    // selection even though focus sits in the search input.
    let savedSelStart = 0, savedSelEnd = 0;
    let jumpedToMatch = false;

    function createSearchBar() {
      if (searchBar) return searchBar;
      searchBar = document.createElement('div');
      searchBar.className = 'search-bar';
      searchBar.innerHTML = `
        <div class="search-row">
          <input type="text" class="search-input" placeholder="Search..." />
          <span class="search-count">0/0</span>
          <button class="search-btn" title="Previous (Shift+Enter)" data-action="prev">\u2191</button>
          <button class="search-btn" title="Next (Enter)" data-action="next">\u2193</button>
          <button class="search-btn close-btn" title="Close (Esc)" data-action="close">\u00d7</button>
        </div>
        <div class="replace-row" style="display: none;">
          <input type="text" class="replace-input" placeholder="Replace with..." />
          <button class="search-btn" title="Replace" data-action="replace">Replace</button>
          <button class="search-btn" title="Replace all" data-action="replaceAll">All</button>
        </div>
      `;
      document.body.appendChild(searchBar);

      const sInput = searchBar.querySelector('.search-input');
      const rInput = searchBar.querySelector('.replace-input');
      const countEl = searchBar.querySelector('.search-count');
      const replaceRow = searchBar.querySelector('.replace-row');

      function updateMatches() {
        const q = sInput.value;
        searchMatches = [];
        currentMatchIdx = -1;
        jumpedToMatch = false;
        if (!q) { countEl.textContent = '0/0'; return; }
        const val = editor.value;
        const lval = val.toLowerCase();
        const lq = q.toLowerCase();
        let pos = 0;
        while ((pos = lval.indexOf(lq, pos)) !== -1) {
          searchMatches.push({ start: pos, end: pos + q.length });
          pos += q.length;
        }
        if (searchMatches.length === 0) { countEl.textContent = '0/0'; return; }
        const curPos = editor.selectionStart;
        const idx = searchMatches.findIndex(m => m.start >= curPos);
        currentMatchIdx = idx !== -1 ? idx : 0;
        // Only update the counter – do NOT jump. Jump happens on Enter.
        countEl.textContent = (currentMatchIdx + 1) + '/' + searchMatches.length;
      }

      function jumpToMatch(idx) {
        if (searchMatches.length === 0) { countEl.textContent = '0/0'; return; }
        if (idx < 0) idx = searchMatches.length - 1;
        if (idx >= searchMatches.length) idx = 0;
        currentMatchIdx = idx;
        const m = searchMatches[currentMatchIdx];
        // Keep editor focused so the selection is visible and it scrolls into view.
        editor.focus();
        editor.setSelectionRange(m.start, m.end);
        jumpedToMatch = true;
        countEl.textContent = (currentMatchIdx + 1) + '/' + searchMatches.length;
      }

      sInput.addEventListener('input', () => updateMatches());
      sInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          // First Enter: jump to the highlighted match.
          // Subsequent Enters: navigate forward/backward.
          if (!jumpedToMatch) {
            jumpToMatch(currentMatchIdx);
          } else {
            jumpToMatch(e.shiftKey ? currentMatchIdx - 1 : currentMatchIdx + 1);
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          closeSearch();
        }
      });

      rInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); replaceOne(); }
        else if (e.key === 'Escape') { e.preventDefault(); closeSearch(); }
      });

      // Editor keydown: navigate matches while the search bar is open.
      editor.addEventListener('keydown', (e) => {
        if (!searchBar || searchBar.style.display === 'none') return;
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          jumpToMatch(currentMatchIdx + 1);
        } else if (e.key === 'Enter' && e.shiftKey) {
          e.preventDefault();
          jumpToMatch(currentMatchIdx - 1);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          closeSearch();
        }
      });

      searchBar.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        const act = btn.dataset.action;
        if (act === 'next') jumpToMatch(currentMatchIdx + 1);
        if (act === 'prev') jumpToMatch(currentMatchIdx - 1);
        if (act === 'close') closeSearch();
        if (act === 'replace') replaceOne();
        if (act === 'replaceAll') replaceAll();
      });

      return searchBar;
    }

    function openSearch(showReplace) {
      const bar = createSearchBar();
      const replaceRow = bar.querySelector('.replace-row');
      replaceRow.style.display = showReplace ? 'flex' : 'none';
      bar.style.display = 'block';
      savedSelStart = editor.selectionStart;
      savedSelEnd = editor.selectionEnd;
      jumpedToMatch = false;
      const sInput = bar.querySelector('.search-input');
      const sel = editor.value.slice(savedSelStart, savedSelEnd);
      if (sel && !sel.includes('\n')) sInput.value = sel;
      sInput.focus();
      sInput.select();
      sInput.dispatchEvent(new Event('input', { bubbles: true }));
      // No match yet: keep the original cursor position in the editor.
      if (!jumpedToMatch) editor.setSelectionRange(savedSelStart, savedSelEnd);
    }

    function closeSearch() {
      if (!searchBar) return;
      searchBar.style.display = 'none';
      jumpedToMatch = false;
      editor.focus();
    }

    function replaceOne() {
      if (!searchBar) return;
      if (currentMatchIdx < 0 || currentMatchIdx >= searchMatches.length) return;
      const m = searchMatches[currentMatchIdx];
      const rInput = searchBar.querySelector('.replace-input');
      ctx.pushUndo();
      editor.setRangeText(rInput.value, m.start, m.end, 'select');
      ctx.scheduleRender(); ctx.scheduleSave(); ctx.updateCount();
      // Re-sync matches after replacement (length may have changed).
      searchBar.querySelector('.search-input').dispatchEvent(new Event('input', { bubbles: true }));
    }

    function replaceAll() {
      if (!searchBar) return;
      const sInput = searchBar.querySelector('.search-input');
      const rInput = searchBar.querySelector('.replace-input');
      const q = sInput.value;
      if (!q) return;
      const val = editor.value;
      ctx.pushUndo();
      const lval = val.toLowerCase();
      const lq = q.toLowerCase();
      const parts = [];
      let lastIdx = 0, pos = 0, count = 0;
      while ((pos = lval.indexOf(lq, lastIdx)) !== -1) {
        const orig = val.slice(pos, pos + q.length);
        let rep = rInput.value;
        if (orig === orig.toUpperCase() && orig !== orig.toLowerCase()) rep = rep.toUpperCase();
        else if (orig[0] === orig[0].toUpperCase() && orig[0] !== orig[0].toLowerCase()) rep = rep.charAt(0).toUpperCase() + rep.slice(1);
        parts.push(val.slice(lastIdx, pos), rep);
        lastIdx = pos + q.length;
        count++;
      }
      parts.push(val.slice(lastIdx));
      if (count > 0) {
        editor.value = parts.join('');
        ctx.scheduleRender(); ctx.scheduleSave(); ctx.updateCount();
        searchMatches = [];
        currentMatchIdx = -1;
        searchBar.querySelector('.search-count').textContent = '0/0';
      }
    }

    // Expose to ctx.
    ctx.openSearch = openSearch;
    ctx.closeSearch = closeSearch;
  }

  window.SearchModule = { init };
})();
