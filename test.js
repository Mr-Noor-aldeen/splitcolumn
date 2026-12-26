/* Run with: node test.js */
const assert = require('assert');
const S = require('./core.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (err) { console.error('FAIL ' + name); console.error('     ' + err.message); process.exitCode = 1; }
}

const ROWS = S.parseCsv('name,address\nAna,"Rua A 1, Lisbon, 1000"\nBen,Berlin');

test('a comma separated column becomes several columns', () => {
  const out = S.splitColumn(ROWS, { column: 1, separator: 'comma' });
  assert.deepStrictEqual(out.rows[1], ['Ana', 'Rua A 1', 'Lisbon', '1000']);
});

test('the new headers are named after the old one', () => {
  const out = S.splitColumn(ROWS, { column: 1, separator: 'comma' });
  assert.deepStrictEqual(out.headers, ['address 1', 'address 2', 'address 3']);
});

test('the widest row decides how many columns there are', () => {
  assert.strictEqual(S.splitColumn(ROWS, { column: 1, separator: 'comma' }).parts, 3);
});

test('a row with fewer parts is padded with blanks', () => {
  const out = S.splitColumn(ROWS, { column: 1, separator: 'comma' });
  assert.deepStrictEqual(out.rows[2], ['Ben', 'Berlin', '', '']);
  assert.strictEqual(out.padded, 1);
});

test('every row ends up the same width', () => {
  const out = S.splitColumn(ROWS, { column: 1, separator: 'comma' });
  const width = out.rows[0].length;
  assert.ok(out.rows.every(function (row) { return row.length === width; }));
});

test('a cap keeps the rest in the last column, spaces and all', () => {
  const out = S.splitColumn(ROWS, { column: 1, separator: 'comma', cap: 2 });
  assert.deepStrictEqual(out.rows[1], ['Ana', 'Rua A 1', 'Lisbon, 1000']);
});

test('the rows that hit the cap are counted', () => {
  assert.strictEqual(S.splitColumn(ROWS, { column: 1, separator: 'comma', cap: 2 }).merged, 1);
});

test('a semicolon separator works', () => {
  assert.deepStrictEqual(S.partsOf('a; b; c', ';'), ['a', 'b', 'c']);
});

test('a pipe separator works', () => {
  assert.deepStrictEqual(S.partsOf('a|b', '|'), ['a', 'b']);
});

test('a space separator works', () => {
  assert.deepStrictEqual(S.partsOf('Ana Maria Silva', ' '), ['Ana', 'Maria', 'Silva']);
});

test('a named separator is turned into the real one', () => {
  assert.strictEqual(S.separatorFor('comma'), ',');
  assert.strictEqual(S.separatorFor('tab'), '\t');
  assert.strictEqual(S.separatorFor(';'), ';');
});

test('parts are trimmed by default', () => {
  assert.deepStrictEqual(S.partsOf(' a , b ', ','), ['a', 'b']);
});

test('trimming can be turned off', () => {
  assert.deepStrictEqual(S.partsOf(' a , b ', ',', { trim: false }), [' a ', ' b ']);
});

test('a quoted comma inside a cell is one value, not a split', () => {
  const rows = S.parseCsv('name,note\nAna,"a, b"');
  assert.deepStrictEqual(rows[1], ['Ana', 'a, b']);
});

test('the original column is dropped unless it is kept', () => {
  const out = S.splitColumn(ROWS, { column: 1, separator: 'comma' });
  assert.strictEqual(out.rows[0][1], 'address 1');
  const kept = S.splitColumn(ROWS, { column: 1, separator: 'comma', keepOriginal: true });
  assert.deepStrictEqual(kept.rows[0], ['name', 'address', 'address 1', 'address 2', 'address 3']);
});

test('the new columns go where the old one was', () => {
  const rows = S.parseCsv('id,tags,city\n1,"a, b",Rome');
  const out = S.splitColumn(rows, { column: 1, separator: 'comma' });
  assert.deepStrictEqual(out.rows[0], ['id', 'tags 1', 'tags 2', 'city']);
  assert.deepStrictEqual(out.rows[1], ['1', 'a', 'b', 'Rome']);
});

test('a value with no separator gives one column', () => {
  const rows = S.parseCsv('name,address\nAna,Lisbon');
  const out = S.splitColumn(rows, { column: 1, separator: 'comma' });
  assert.strictEqual(out.parts, 1);
  assert.deepStrictEqual(out.rows[0], ['name', 'address 1']);
});

test('empty cells are counted apart and stay empty', () => {
  const rows = S.parseCsv('name,address\nAna,"a, b"\nBen,');
  const out = S.splitColumn(rows, { column: 1, separator: 'comma' });
  assert.strictEqual(out.empty, 1);
  assert.deepStrictEqual(out.rows[2], ['Ben', '', '']);
});

test('the row total is counted', () => {
  assert.strictEqual(S.splitColumn(ROWS, { column: 1, separator: 'comma' }).total, 2);
});

test('a column that is not there is refused with a reason', () => {
  assert.match(S.splitColumn(ROWS, { column: 9 }).reason, /not in the file/);
});

test('an empty file is refused with a reason', () => {
  assert.match(S.splitColumn([], {}).reason, /empty/);
});

test('the input is not modified', () => {
  S.splitColumn(ROWS, { column: 1, separator: 'comma' });
  assert.strictEqual(ROWS[1][1], 'Rua A 1, Lisbon, 1000');
});

test('a part holding a comma is quoted on the way out', () => {
  const out = S.splitColumn(ROWS, { column: 1, separator: 'comma', cap: 2 });
  assert.ok(S.toCsv(out.rows).indexOf('"Lisbon, 1000"') > -1);
});

test('Arabic text splits on the Arabic comma', () => {
  assert.deepStrictEqual(S.partsOf('عمّان، الأردن', '،'), ['عمّان', 'الأردن']);
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = S.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = S.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

console.log('\n' + passed + ' checks passed');
if (passed !== 26) { console.error('expected 26 checks, ran ' + passed); process.exitCode = 1; }
