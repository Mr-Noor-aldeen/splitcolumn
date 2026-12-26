# Split one column into several

> Part of a set of small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

An address sits in one cell with commas in it, a list of tags in another, and the import wants one column per part.

https://mr-noor-aldeen.github.io/splitcolumn/

## What it does

- Splits one column on the separator already in it: comma, semicolon, pipe, tab, a space, or anything you type.
- Names the new columns after the old one (`address 1`, `address 2`, ...) and puts them where the old column was.
- Uses the widest row to decide how many columns there are, and pads a shorter row with blanks.
- Can cap the number of columns: anything past the cap stays in the last column with its separator, so an address keeps the rest of the line instead of losing it.
- Trims the spaces around each part, or leaves them if you turn that off.
- Keeps the original column if you want it, drops it otherwise, and counts the padded and capped rows.

## What it does not do

It does not know that a comma in an address separates a street from a city, or that a third part is a postcode. The parts come out in the order they were written. A quoted comma inside a cell is one value, not a split, because the file itself says so.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Twenty-six checks: a comma split, the new headers, the widest row fixing the column count, a padded row, every row the same width, a cap keeping the rest with its spaces, capped rows counted, semicolon, pipe and space separators, a named separator, trimming on and off, a quoted comma kept whole, the original column dropped or kept, the new columns in the old position, a value with no separator, empty cells, the row total, a column that is not there, an empty file, the input not modified, a quoted part on the way out, and the Arabic comma.
