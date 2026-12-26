/* Splitting one column into several, by whatever separates the parts. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SPLITCOLUMN = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var NAMED = { comma: ',', semicolon: ';', pipe: '|', tab: '\t', space: ' ' };

  function parseCsv(text) {
    var source = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var firstLine = source.split(/\r?\n/)[0] || '';
    var delimiter = ',';
    var best = 0;
    [',', ';', '\t', '|'].forEach(function (candidate) {
      var count = firstLine.split(candidate).length - 1;
      if (count > best) { best = count; delimiter = candidate; }
    });
    var rows = [], row = [], field = '', inQuotes = false, i = 0;
    while (i < source.length) {
      var ch = source[i];
      if (inQuotes) {
        if (ch === '"') {
          if (source[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; i++; continue; }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function toCsv(rows) {
    return rows.map(function (row) {
      return row.map(function (cell) {
        var text = cell == null ? '' : String(cell);
        return /[",\n\r]/.test(text) || /^\s|\s$/.test(text) || /^[+=@]/.test(text)
          ? '"' + text.replace(/"/g, '""') + '"'
          : text;
      }).join(',');
    }).join('\n');
  }

  function headerNames(rows) {
    return (rows && rows[0] ? rows[0] : []).map(function (name, i) {
      return String(name == null || name === '' ? 'column ' + (i + 1) : name);
    });
  }

  function separatorFor(name) {
    if (name === undefined || name === null) return ',';
    if (NAMED[name] !== undefined) return NAMED[name];
    return String(name);
  }

  // The parts of one cell, with an optional cap: anything past the cap goes back into the last part.
  function partsOf(value, separator, options) {
    options = options || {};
    var text = String(value == null ? '' : value);
    var parts = text.split(separator);
    if (options.trim !== false) parts = parts.map(function (part) { return part.trim(); });
    var cap = options.cap ? Number(options.cap) : 0;
    if (cap && parts.length > cap) {
      // The rest comes from the original text, so a space after a comma is not lost.
      var at = -1;
      for (var i = 0; i < cap - 1; i++) at = text.indexOf(separator, at + 1);
      var rest = text.slice(at + separator.length);
      var head = parts.slice(0, cap - 1);
      head.push(options.trim !== false ? rest.trim() : rest);
      parts = head;
    }
    return parts;
  }

  function splitColumn(rows, options) {
    options = options || {};
    var column = Number(options.column);
    var separator = separatorFor(options.separator);
    var out = {
      rows: [], column: column, headers: [], parts: 0, total: 0, empty: 0,
      padded: 0, merged: 0, widest: 0, reason: ''
    };
    if (!rows || !rows.length) { out.reason = 'that file is empty'; return out; }
    if (isNaN(column) || column < 0 || column >= (rows[0] || []).length) {
      out.reason = 'that column is not in the file';
      return out;
    }

    var cap = options.cap ? Number(options.cap) : 0;
    var all = [];
    var widest = 0;
    for (var r = 1; r < rows.length; r++) {
      var raw = rows[r][column];
      if (String(raw == null ? '' : raw).trim() === '') { out.empty++; all.push(null); continue; }
      var parts = partsOf(raw, separator, { trim: options.trim, cap: cap });
      if (cap && String(raw).split(separator).length > cap) out.merged++;
      widest = Math.max(widest, parts.length);
      all.push(parts);
    }
    if (cap && widest > cap) widest = cap;
    out.widest = widest;
    out.parts = widest;

    var base = headerNames(rows)[column];
    for (var c = 1; c <= widest; c++) out.headers.push(base + ' ' + c);

    var keepOriginal = options.keepOriginal === true;
    var insertAt = keepOriginal ? column + 1 : column;

    out.rows = rows.map(function (row, index) {
      if (index === 0) {
        var head = row.slice();
        if (!keepOriginal) head.splice(column, 1);
        return head.slice(0, insertAt).concat(out.headers, head.slice(insertAt));
      }
      out.total++;
      var parts = all[index - 1];
      var values = [];
      for (var i = 0; i < widest; i++) values.push(parts && parts[i] !== undefined ? parts[i] : '');
      if (parts && parts.length < widest) out.padded++;
      var cells = row.slice();
      if (!keepOriginal) cells.splice(column, 1);
      return cells.slice(0, insertAt).concat(values, cells.slice(insertAt));
    });

    return out;
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    parseCsv: parseCsv,
    toCsv: toCsv,
    headerNames: headerNames,
    separatorFor: separatorFor,
    partsOf: partsOf,
    splitColumn: splitColumn,
    decodeBytes: decodeBytes
  };
});
