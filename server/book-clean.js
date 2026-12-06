/*
  Removes the source website's name, licence notice and links from a book page, so readers see only
  the book. Used by the website when it sends a book, by tools/add-books.js for new books, and by
  tools/clean-books.js to clean the book files themselves (for copies on USB sticks or other devices).
*/
'use strict';

function cleanBookHtml(html) {
  return String(html)
    // The source's own header and licence footer around the book.
    .replace(/<header[^>]*id="pg-header"[\s\S]*?<\/header>/gi, '')
    .replace(/<footer[^>]*id="pg-footer"[\s\S]*?<\/footer>/gi, '')
    .replace(/<section[^>]*\bid="pg-(?:header|footer)"[\s\S]*?<\/section>/gi, '')
    // " | Project Gutenberg" after the title.
    .replace(/(<title>[\s\S]*?)\s*\|\s*Project Gutenberg\s*(<\/title>)/i, '$1$2')
    // Tags in the page head that name or link to the source.
    .replace(/<meta\b[^>]*gutenberg[^>]*>\s*/gi, '')
    .replace(/<link\b[^>]*gutenberg[^>]*>\s*/gi, '')
    .replace(/<link[^>]*rel="icon"[^>]*>\s*/gi, '')
    // Style rules for the removed header and footer.
    .replace(/#pg-(?:header|footer)[^{}]*\{[^{}]*\}\s*/gi, '')
    .replace(/<!--[\s\S]*?-->/g, (c) => (/gutenberg/i.test(c) ? '' : c));
}

module.exports = { cleanBookHtml };
