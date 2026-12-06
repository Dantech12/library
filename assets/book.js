/* Runs inside each book page: receives reading settings from the library and reports reading progress.
   Two ways to read:
   - "book": the text is laid out in pages, like a printed book (two facing pages on wide screens),
     and turned with a click or tap on the page edges, a swipe, the arrow keys or the mouse wheel.
   - "scroll": one long page. */
(function () {
  'use strict';
  var root = document.documentElement;
  var parentWin = window.parent !== window ? window.parent : null;
  var reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var mode = 'scroll';
  var restoring = false, lastRestore = null, userMoved = false;

  function apply(d) {
    if (d.fontSize) root.style.setProperty('--book-fs', d.fontSize + 'px');
    if (d.page) root.setAttribute('data-page', d.page);
  }

  function maxScroll() { return Math.max(1, document.documentElement.scrollHeight - window.innerHeight); }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  // ---- Pages ("book" mode) -----------------------------------------------------
  // The body is laid out in columns one page tall; each screen shows one page (phones) or two
  // facing pages (wide screens), and the body slides sideways to show the current one.
  var L = { cols: 1, colStep: 1, step: 1, padX: 0 };
  var page = 0, pages = 1, turning = false, endMark = null;

  function body() { return document.body; }

  function layout() {
    var W = window.innerWidth, H = window.innerHeight;
    var spread = W >= 860 && W > H * 1.15;
    var cols = spread ? 2 : 1;
    var padX = spread ? Math.round(clamp(W * 0.045, 36, 64)) : Math.round(clamp(W * 0.06, 18, 32));
    var padY = H < 560 ? 22 : 40;
    var gap = padX * 2;
    var colW = Math.floor((W - 2 * padX - (cols - 1) * gap) / cols);
    root.style.setProperty('--bk-padx', padX + 'px');
    root.style.setProperty('--bk-pady', padY + 'px');
    root.style.setProperty('--bk-gap', gap + 'px');
    root.style.setProperty('--bk-colw', colW + 'px');
    root.style.setProperty('--bk-cols', String(cols));
    root.classList.toggle('bk-spread', spread);
    L = { cols: cols, colStep: colW + gap, step: cols * (colW + gap), padX: padX, W: W, H: H };

    if (!endMark || !endMark.parentNode) {
      endMark = document.createElement('div');
      endMark.setAttribute('aria-hidden', 'true');
      endMark.style.cssText = 'height:0;margin:0;padding:0;break-before:avoid';
      body().appendChild(endMark);
    }
    pages = pageOfLeft(offsetLeft(endMark)) + 1;
  }

  // Left edge of an element in the untransformed layout.
  function offsetLeft(el) { return el.getBoundingClientRect().left + page * L.step; }
  function pageOfLeft(x) {
    var col = Math.max(0, Math.floor((x - L.padX + 2) / L.colStep));
    return Math.floor(col / L.cols);
  }

  function show(n, slide) {
    page = clamp(n, 0, pages - 1);
    var b = body();
    b.style.transition = slide && !reduceMotion ? 'transform .38s cubic-bezier(.2,.75,.25,1)' : 'none';
    b.style.transform = 'translate3d(' + (-page * L.step) + 'px,0,0)';
    info();
  }

  function frac() {
    if (mode === 'book') return pages > 1 ? page / (pages - 1) : 0;
    return window.scrollY / maxScroll();
  }

  function relayout(f) {
    if (mode !== 'book') return;
    body().style.transform = 'none';
    page = 0;
    layout();
    show(Math.round(f * (pages - 1)));
  }

  // The page number and count, for the library's page counter.
  function info() {
    if (parentWin) parentWin.postMessage({ elib: 'pages', page: page + 1, pages: pages, frac: frac(), spread: L.cols === 2 }, '*');
  }

  var reportT;
  function report() {
    if (!parentWin) return;
    clearTimeout(reportT);
    reportT = setTimeout(function () { parentWin.postMessage({ elib: 'progress', frac: frac() }, '*'); }, 300);
  }

  function goTo(n) {
    if (mode !== 'book' || turning) return;
    userMoved = true;
    show(n);
    report();
  }

  function turn(dir) {
    if (mode !== 'book' || turning) return;
    // The screen changed size (e.g. a tablet was turned) and the resize event hasn't arrived yet.
    if (window.innerWidth !== L.W || window.innerHeight !== L.H) relayout(frac());
    var n = page + dir;
    if (n < 0 || n >= pages) return nudge(dir);
    userMoved = true;
    if (L.cols === 1 || reduceMotion || !root.animate) {
      show(n, L.cols === 1);
      report();
      return;
    }
    // Two facing pages: a sheet of paper turns over the spine, like a real book. The text changes
    // underneath while the sheet stands upright, so it lands on the new page.
    turning = true;
    var next = dir > 0;
    var dur = 640;
    var sheet = document.createElement('div');
    sheet.className = 'bk-sheet ' + (next ? 'bk-next' : 'bk-prev');
    sheet.innerHTML = '<i class="bk-f"></i><i class="bk-b"></i>';
    root.appendChild(sheet);
    var ease = 'cubic-bezier(.45,.05,.55,.95)';
    var a = sheet.animate([
      { transform: 'perspective(2400px) rotateY(0deg)' },
      { transform: 'perspective(2400px) rotateY(' + (next ? -180 : 180) + 'deg)' }
    ], { duration: dur, easing: ease, fill: 'forwards' });
    sheet.firstChild.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur / 2, easing: 'ease-in', fill: 'forwards' });
    sheet.lastChild.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur / 2, delay: dur / 2, easing: 'ease-in', fill: 'both' });
    var swapped = false;
    function swap() { if (!swapped) { swapped = true; show(n); } }
    setTimeout(swap, dur / 2);
    function done() { swap(); if (sheet.parentNode) sheet.parentNode.removeChild(sheet); turning = false; report(); }
    a.onfinish = done;
    setTimeout(done, dur + 400); // in case the animation is interrupted
  }

  // At the first or last page: a small push to show there is nothing further.
  function nudge(dir) {
    var b = body();
    if (reduceMotion || !b.animate) return;
    var x = -page * L.step;
    b.animate([
      { transform: 'translate3d(' + x + 'px,0,0)' },
      { transform: 'translate3d(' + (x - dir * 14) + 'px,0,0)' },
      { transform: 'translate3d(' + x + 'px,0,0)' }
    ], { duration: 260, easing: 'ease-out' });
  }

  function goToElement(el) {
    if (!el) return;
    goTo(pageOfLeft(offsetLeft(el)));
  }

  function setMode(m, f) {
    mode = m === 'book' ? 'book' : 'scroll';
    root.setAttribute('data-mode', mode);
    if (mode === 'book') {
      relayout(f);
    } else {
      body().style.transform = '';
      body().style.transition = '';
      restoring = true;
      setTimeout(function () {
        window.scrollTo(0, f * maxScroll());
        setTimeout(function () { restoring = false; }, 200);
      }, 0);
      if (parentWin) parentWin.postMessage({ elib: 'pages', page: 0, pages: 0, frac: f }, '*');
    }
  }

  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d) return;
    if (d.elib === 'turn') return turn(d.dir > 0 ? 1 : -1);
    if (d.elib !== 'settings') return;
    // Keep the reader at the same place in the book when the text size or layout changes.
    var f = frac();
    if (typeof d.restore === 'number') { lastRestore = d.restore; f = d.restore; }
    apply(d);
    setMode(d.mode || mode, f);
  });

  var t;
  window.addEventListener('scroll', function () {
    if (restoring || !parentWin || mode === 'book') return;
    userMoved = true;
    clearTimeout(t);
    t = setTimeout(function () {
      parentWin.postMessage({ elib: 'progress', frac: window.scrollY / maxScroll() }, '*');
    }, 300);
  }, { passive: true });

  var resizeT;
  window.addEventListener('resize', function () {
    if (mode !== 'book') return;
    var f = frac();
    clearTimeout(resizeT);
    resizeT = setTimeout(function () { relayout(f); }, 150);
  });

  document.addEventListener('keydown', function (e) {
    // Pressing Escape inside the book also closes it.
    if (e.key === 'Escape' && parentWin) return parentWin.postMessage({ elib: 'close' }, '*');
    if (mode !== 'book' || e.altKey || e.ctrlKey || e.metaKey) return;
    var k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !e.shiftKey)) { e.preventDefault(); turn(1); }
    else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp' || (k === ' ' && e.shiftKey)) { e.preventDefault(); turn(-1); }
    else if (k === 'Home') { e.preventDefault(); goTo(0); }
    else if (k === 'End') { e.preventDefault(); goTo(pages - 1); }
  });

  // Links to other parts of the same book stay inside; links to the web open in a new tab.
  // In book mode a click or tap near the left or right edge turns the page.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (a) {
      var href = a.getAttribute('href');
      if (/^https?:/i.test(href)) { a.setAttribute('target', '_blank'); return; }
      if (mode === 'book' && a.hash && a.pathname === location.pathname) {
        var id = decodeURIComponent(a.hash.slice(1));
        e.preventDefault();
        goToElement(document.getElementById(id) || document.getElementsByName(id)[0]);
      }
      return;
    }
    if (mode !== 'book' || String(window.getSelection ? window.getSelection() : '')) return;
    var x = e.clientX / window.innerWidth;
    if (x < 0.3) turn(-1); else if (x > 0.7) turn(1);
  });

  // Swipe left or right on touch screens.
  var touch = null;
  document.addEventListener('touchstart', function (e) {
    if (mode !== 'book' || e.touches.length !== 1) { touch = null; return; }
    touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (!touch || mode !== 'book') return;
    var p = e.changedTouches[0], dx = p.clientX - touch.x, dy = p.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) turn(dx < 0 ? 1 : -1);
  }, { passive: true });

  // Mouse wheel and touchpad: one page per movement.
  var lastWheel = 0;
  window.addEventListener('wheel', function (e) {
    if (mode !== 'book') return;
    var d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    var now = Date.now(), quiet = now - lastWheel > 250;
    lastWheel = now;
    if (quiet && Math.abs(d) >= 4) turn(d > 0 ? 1 : -1);
  }, { passive: true });

  function ready() { if (parentWin) parentWin.postMessage({ elib: 'ready' }, '*'); }
  if (document.readyState !== 'loading') ready(); else document.addEventListener('DOMContentLoaded', ready);
  // Pictures change the page height as they load, so return to the saved place once everything is in.
  window.addEventListener('load', function () {
    var f = userMoved ? frac() : (lastRestore || 0);
    if (mode === 'book') { relayout(f); return; }
    if (lastRestore && !userMoved) { restoring = true; window.scrollTo(0, lastRestore * maxScroll()); setTimeout(function () { restoring = false; }, 200); }
  });
})();
