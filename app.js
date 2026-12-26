(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE = [
    'id,name,address,tags',
    '1,Ana,"Rua Augusta 12, Lisbon, 1100-053","vip, returning"',
    '2,Ben,"Hauptstrasse 5, Berlin",new',
    '3,Cara,"Via Roma 8, Milan, 20121","vip, wholesale, net 30"'
  ].join('\n');

  var state = { rows: null, output: null, fileName: 'data.csv' };

  function toCSV(rows) {
    return '\uFEFF' + rows.map(function (row) {
      return row.map(function (cell) {
        var s = String(cell == null ? '' : cell);
        return /[",\r\n]/.test(s) || /^[+=@]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n') + '\r\n';
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function buildControls() {
    var head = SPLITCOLUMN.headerNames(state.rows);
    var select = $('column');
    select.innerHTML = '';
    head.forEach(function (name, index) {
      var option = document.createElement('option');
      option.value = String(index);
      option.textContent = name;
      select.appendChild(option);
    });
    var guess = 0;
    var found = false;
    head.forEach(function (name, index) {
      if (!found && /address|tags|note|categ|list/i.test(name)) { guess = index; found = true; }
    });
    select.value = String(guess);
  }

  function options() {
    var separator = $('separator').value;
    if (separator === 'custom') separator = $('custom').value || ',';
    var cap = $('cap').value;
    return {
      column: $('column').value,
      separator: separator,
      cap: cap === 'all' ? 0 : Number(cap),
      keepOriginal: $('keep').checked,
      trim: $('trim').checked
    };
  }

  function load(text, name) {
    var rows = SPLITCOLUMN.parseCsv(text);
    if (!rows.length) { alert('That file is empty.'); return; }
    state.rows = rows;
    if (name) state.fileName = name;
    buildControls();
    $('workspace').classList.remove('hidden');
    $('result').classList.remove('hidden');
    render();
    $('workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function render() {
    if (!state.rows) return;
    var out = SPLITCOLUMN.splitColumn(state.rows, options());
    if (out.reason) {
      $('summary').innerHTML = '<span class="warn">' + escapeHtml(out.reason) + '</span>';
      $('preview').innerHTML = '';
      $('download').disabled = true;
      state.output = null;
      return;
    }

    var summary = 'Split into <span class="count">' + out.parts + '</span> column' + (out.parts === 1 ? '' : 's') +
      ' across <span class="count">' + out.total + '</span> ' + (out.total === 1 ? 'row' : 'rows') + '.';
    if (out.padded) summary += ' <span class="count">' + out.padded + '</span> ' + (out.padded === 1 ? 'row had' : 'rows had') + ' fewer parts and ' + (out.padded === 1 ? 'was' : 'were') + ' padded with blanks.';
    if (out.merged) summary += ' <span class="count">' + out.merged + '</span> rows had more parts than the limit, so the rest stayed in the last column.';
    if (out.empty) summary += ' <span class="count">' + out.empty + '</span> ' + (out.empty === 1 ? 'cell was' : 'cells were') + ' empty.';
    $('summary').innerHTML = summary;

    var rows = out.rows;
    var html = '<tr>' + (rows[0] || []).map(function (name) { return '<th>' + escapeHtml(name) + '</th>'; }).join('') + '</tr>';
    var limit = Math.min(rows.length, 11);
    for (var r = 1; r < limit; r++) {
      html += '<tr>' + rows[r].map(function (cell) { return '<td class="mono">' + escapeHtml(cell) + '</td>'; }).join('') + '</tr>';
    }
    $('preview').innerHTML = html;
    $('more').textContent = rows.length > limit ? 'Showing the first ' + (limit - 1) + ' rows. The download has all of them.' : '';
    state.output = toCSV(rows);
    $('download').disabled = false;
  }

  // Reads a file as text. UTF-8 first, and only when the bytes are not valid UTF-8 does it
  // fall back: Windows-1256 when the high bytes look Arabic, Windows-1252 otherwise.
  // Reads a file as text. The sniffing lives in core.js so it can be tested: UTF-8
  // first, then the UTF-16 byte order marks Excel writes, then the code-page guess.
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var result = SPLITCOLUMN.decodeBytes(new Uint8Array(reader.result));
      done(result.text, result.encoding);
    };
    reader.readAsArrayBuffer(file);
  }

  function showEncoding(encoding) {
    var note = $('encoding-note');
    if (!note) return;
    if (encoding === 'utf-8') {
      note.textContent = '';
      note.classList.add('hidden');
      return;
    }
    note.textContent = 'Read as ' + encoding + '. If the text looks wrong, save the file as CSV UTF-8 and load it again.';
    note.classList.remove('hidden');
  }

  $('drop').addEventListener('click', function () { $('file').click(); });
  $('drop').addEventListener('dragover', function (e) { e.preventDefault(); $('drop').classList.add('hot'); });
  $('drop').addEventListener('dragleave', function () { $('drop').classList.remove('hot'); });
  $('drop').addEventListener('drop', function (e) {
    e.preventDefault();
    $('drop').classList.remove('hot');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      var file = e.dataTransfer.files[0];
      readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
    }
  });
  $('file').addEventListener('change', function () {
    if (!this.files || !this.files[0]) return;
    var file = this.files[0];
    readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
  });
  $('sample').addEventListener('click', function () { load(SAMPLE, 'sample-addresses.csv'); });
  $('paste-toggle').addEventListener('click', function () { $('paste-wrap').classList.toggle('hidden'); });
  $('paste-go').addEventListener('click', function () {
    if (!$('paste').value.trim()) return;
    load($('paste').value, 'pasted.csv');
  });
  ['column', 'separator', 'custom', 'cap', 'keep', 'trim'].forEach(function (id) {
    $(id).addEventListener('change', function () { if (state.rows) render(); });
  });
  $('separator').addEventListener('change', function () {
    $('custom').classList.toggle('hidden', $('separator').value !== 'custom');
  });

  $('download').addEventListener('click', function () {
    if (!state.output) return;
    var blob = new Blob([state.output], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = state.fileName.replace(/\.(csv|txt)$/i, '') + '-split.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  });

  $('reset').addEventListener('click', function () {
    state.rows = null;
    state.output = null;
    $('workspace').classList.add('hidden');
    $('result').classList.add('hidden');
    $('paste').value = '';
    $('file').value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
