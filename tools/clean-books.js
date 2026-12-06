/*
  Removes the source website's name, licence notice and links from every book file in books/.

  The website already does this as it sends each book, so this is only needed for copies of the
  library used without the website (on a USB stick, a shared drive or another computer).
  Run from the library folder:
        node tools/clean-books.js
  Safe to run again: books that are already clean are left alone.
*/
'use strict';
const fs = require('fs'), path = require('path');
const { cleanBookHtml } = require('../server/book-clean');

const BOOKS = path.join(__dirname, '..', 'books');
if (!fs.existsSync(BOOKS)) { console.error('No books folder here. Run this in the library folder that has the books.'); process.exit(1); }
let changed = 0, total = 0;
for (const id of fs.readdirSync(BOOKS)) {
  const file = path.join(BOOKS, id, 'index.html');
  if (!fs.existsSync(file)) continue;
  total++;
  const html = fs.readFileSync(file, 'utf8');
  const clean = cleanBookHtml(html);
  if (clean !== html) { fs.writeFileSync(file, clean); changed++; }
}
console.log(`Cleaned ${changed} of ${total} books.`);
