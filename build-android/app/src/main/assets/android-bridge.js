// Android Bridge – exposes native file I/O to the WebView app.
(function () {
  'use strict';

  // Called by MainActivity.readAndLoadFile() after the page is loaded.
  window.loadFile = function (content, filename) {
    var editor = document.getElementById('editor');
    if (!editor) return;
    editor.value = content;
    if (filename) {
      document.body.dataset.filename = filename;
    }
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  };

  // Intercept at document level (capture phase) so the event never reaches
  // btn-import / btn-export and editor-io.js handlers do not fire.
  document.addEventListener('click', function (e) {
    if (typeof Android === 'undefined') return;
    var id = e.target.id;
    if (id === 'btn-import' && Android.openFile) {
      e.stopPropagation();
      e.preventDefault();
      Android.openFile();
    } else if (id === 'btn-export' && Android.saveFile) {
      e.stopPropagation();
      e.preventDefault();
      var editor = document.getElementById('editor');
      var name = document.body.dataset.filename || 'document.md';
      Android.saveFile(editor.value, name);
    }
  }, true);
})();
