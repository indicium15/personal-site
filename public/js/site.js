// Light and dark button. The choice is remembered on this device; applyTheme is in head.html.
(function () {
  var button = document.querySelector('.theme-toggle');
  applyTheme();
  button.addEventListener('click', function () {
    var theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', theme); } catch (e) {}
    applyTheme();
  });
})();

// The drawing on a clip's button
function playIcon(paused) {
  return '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="' + (paused ? 'M3 1l8 5-8 5z' : 'M2 1h2v10H2zM8 1h2v10H8z') + '"/></svg>';
}

// Reading progress on posts: full when the end of the article reaches the bottom of the window.
(function () {
  var bar = document.querySelector('.progress');
  var article = document.querySelector('article');
  if (!bar || !article) return;

  function update() {
    var end = article.getBoundingClientRect().bottom + window.scrollY - window.innerHeight;
    var done = end > 0 ? Math.min(1, Math.max(0, window.scrollY / end)) : 1;
    bar.style.transform = 'scaleX(' + done + ')';
  }
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  addEventListener('load', update);
  update();
})();

// Closed pictures show as slivers. Once the scroll has come to rest, an orange
// line crosses the title being read, its picture opens and the last one closes.
// While scrolling, nothing moves: Safari scrolls ahead of scripts, so a script
// that moves rows then stutters. To open one, the page is laid out anew at once,
// everything is put back where it was with transforms, and it then slides to its
// new place. A finger can scroll on meanwhile.
var settling = (function () {
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still || !Element.prototype.animate || !document.querySelector('.scroll')) return null;
  var root = document.documentElement;
  var timing = { duration: 480, easing: 'cubic-bezier(.25, .1, .2, 1)' };
  var open = null, running = [];
  var rolling = new Map(); // the pictures on their way open or closed, with their animations

  function parts() {
    return Array.from(document.querySelectorAll('.site-header, main > :not(.scroll), .side, .books, .titles li'))
      .filter(function (el) { return !el.hidden; });
  }
  function move(el, from, to) {
    running.push(el.animate({ transform: [from, to] }, timing));
  }
  function slide(y) { return 'translate3d(0,' + y + 'px,0)'; }
  function sliver() { // how much of a closed picture shows, in pixels: --sliver in site.css
    return .75 * parseFloat(getComputedStyle(root).fontSize);
  }
  function showing(row) { // how much of its picture a row shows now, even half way
    return row.querySelector('.picture').getBoundingClientRect().bottom - row.querySelector('.line').getBoundingClientRect().bottom;
  }
  function stop(row) {
    (rolling.get(row) || []).forEach(function (animation) { animation.cancel(); });
    rolling.delete(row);
    row.classList.remove('closing');
  }
  // Unroll a picture from the line above it, or roll it back, from as far as it
  // was. A closed sliver shows a strip from further down the picture, which
  // slides into place as it opens.
  function roll(row, from, to) {
    var picture = row.querySelector('.picture'), inner = picture.firstElementChild;
    var height = picture.offsetHeight, least = sliver();
    var steps = [height - from, height - to]; // what is hidden
    var animations = [
      picture.animate({ transform: [slide(-steps[0]), slide(-steps[1])] }, timing),
      inner.animate({ transform: [slide(steps[0]), slide(steps[1])] }, timing),
      inner.querySelector('a').animate({ transform: steps.map(function (hidden) {
        return slide(-.35 * height * Math.min(1, Math.max(0, hidden / (height - least))));
      }) }, timing)
    ];
    rolling.set(row, animations);
    animations[0].onfinish = function () { stop(row); };
  }

  root.classList.add('settling');
  return {
    open: function () { return open; },
    // Open a row and close the last one, while hold stays where it is on the
    // screen, or where it was: { top, y, tops } with y the scroll position and
    // tops where everything was. Without a row, all are closed.
    // With fit, the page moves on as far as the row needs to show whole.
    show: function (row, hold, now, was, fit) {
      if (row === open && !was) return false;
      var all = parts();
      var before = all.map(function (el) { return was && was.tops ? was.tops.get(el) : el.getBoundingClientRect().top; });
      var y0 = was ? was.y : scrollY;
      var held = (was ? was.top : hold.getBoundingClientRect().top) + y0;
      var list = document.querySelector('.scroll');
      list.style.minHeight = '';
      running.forEach(function (animation) { animation.cancel(); });
      running = [];
      var last = open === row ? null : open;
      var next = open === row ? null : row;
      // Either may still be moving, and then carries on from where it is
      var lastFrom = last && !last.hidden ? showing(last) : 0;
      var nextFrom = next ? showing(next) : 0;
      if (last) stop(last);
      if (next) stop(next);
      if (last) last.classList.remove('open');
      if (next) next.classList.add('open');
      open = row;
      var drift = hold.getBoundingClientRect().top + scrollY - held; // the browser may have scrolled a shorter page
      var y = Math.max(0, y0 + drift);
      if (fit && row) {
        var box = row.getBoundingClientRect(), place = box.top + scrollY;
        y = Math.max(y, Math.min(place - 16, place + box.height + 16 - innerHeight));
        // The books stay where they are, unless that takes the title off the screen
        if (hold.matches('.books')) y = Math.min(y, place - 16);
      }
      // Enough page to stay in place, and to scroll on if there are more titles
      var rows = all.filter(function (el) { return el.matches('.titles li'); });
      var missing = y + innerHeight + (row === rows[rows.length - 1] ? 0 : 80) - root.scrollHeight;
      if (missing > 0) list.style.minHeight = list.offsetHeight + missing + 'px';
      // By a distance, so that scrolling the page hears about later still counts
      if (Math.abs(y - scrollY) >= 1) scrollBy(0, y - scrollY);
      if (now) return true;
      var after = all.map(function (el) { return el.getBoundingClientRect().top; });
      all.forEach(function (el, i) {
        var y = before[i] - after[i];
        if (Math.abs(y) >= 1) move(el, slide(y), 'none');
      });
      if (next) roll(next, nextFrom, next.querySelector('.picture').offsetHeight);
      if (last && !last.hidden) {
        last.classList.add('closing');
        roll(last, lastFrom, sliver());
      }
      return true;
    }
  };
})();

// Projects on the home page. All their pictures are open, in dim olive. The one
// being read is in full colour, with the orange line under its title, and its clip
// plays. It changes while the page scrolls, without waiting for it to rest, and
// there is always one lit while the projects are in view. Nothing moves or resizes.
var projects = (function () {
  var rows = Array.from(document.querySelectorAll('.projects li'));
  var lit = null, bounds = [], due = false, timer, mouse = null;
  var api = { rows: rows, stopped: matchMedia('(prefers-reduced-motion: reduce)').matches };
  if (!rows.length) return api;
  api.light = function (row) {
    if (row === lit) return;
    if (lit) {
      lit.classList.remove('lit');
      lit.querySelector('video').pause();
    }
    lit = row;
    clearTimeout(timer);
    if (!row) return;
    row.classList.add('lit');
    // A quick flick past shouldn't start every clip on its way
    timer = setTimeout(function () {
      if (!api.stopped) row.querySelector('video').play().catch(function () {});
    }, 120);
  };
  // Positions are read here only, never while scrolling
  function measure() {
    bounds = rows.map(function (row) {
      var box = row.getBoundingClientRect();
      return { top: box.top + scrollY, bottom: box.bottom + scrollY };
    });
    follow();
  }
  // The one under a line a little above the middle of the screen. The space between
  // two belongs half to each. At the top of the page it is always the first.
  function follow() {
    due = false;
    var line = scrollY + innerHeight * .45;
    var n = bounds.findIndex(function (box, i) {
      return line < (bounds[i + 1] ? (box.bottom + bounds[i + 1].top) / 2 : box.bottom + innerHeight * .1);
    });
    api.light(n < 0 ? null : rows[n]);
  }
  addEventListener('scroll', function () {
    if (!due) requestAnimationFrame(follow);
    due = true;
  }, { passive: true });
  addEventListener('resize', measure);
  addEventListener('load', measure);
  addEventListener('pageshow', measure);
  if (document.fonts) document.fonts.ready.then(measure);
  // Pointing at one lights it too, but not when it scrolls by under a resting mouse
  document.querySelector('.projects').addEventListener('pointermove', function (event) {
    if (event.pointerType !== 'mouse') return;
    var moved = mouse && Math.abs(event.clientX - mouse.x) + Math.abs(event.clientY - mouse.y) > 2;
    mouse = { x: event.clientX, y: event.clientY };
    var row = event.target.closest('.projects li');
    if (moved && row) api.light(row);
  });
  document.querySelector('.projects').addEventListener('focusin', function (event) {
    if (event.target.matches('.title:focus-visible')) api.light(event.target.closest('li'));
  });
  rows.forEach(function (row) {
    var video = row.querySelector('video');
    row.style.setProperty('--ratio', video.getAttribute('width') / video.getAttribute('height'));
  });
  // Get the clips ready once the page itself has loaded, so that they start at once
  addEventListener('load', function () {
    if (!api.stopped) rows.forEach(function (row) { row.querySelector('video').preload = 'auto'; });
  });
  measure();
  return api;
})();

// Lists of titles: the title being read lights up, with its picture.
var titles = (function () {
  var list = document.querySelector('.scroll');
  if (!list) return;
  var rows = Array.from(list.querySelectorAll('.titles:not(.projects) li')); // projects open by themselves, see above
  var lit = -1, timer;
  var spot = .45;       // the reading spot: how far down the screen, a little above the middle
  var shown = [], stops = [], screen = 0, width = 0, cap;
  var pointed = false;  // a title is lit by a tap, the pointer or the keyboard, not by scrolling
  var held = null;      // the scroll position at which a filter lit its first title
  var seen = scrollY;   // the last scroll position heard of
  var base = null;      // where the page was last at rest
  var home = 0;         // where it was when the open title opened
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var stopped = still; // the visitor doesn't want clips to play

  // A clip plays only while its title is lit
  function play(video) {
    if (!stopped) video.play().catch(function () {});
  }
  list.querySelectorAll('video').forEach(function (video) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'disc';
    video.closest('.picture').firstElementChild.append(button);
    function label() {
      button.innerHTML = playIcon(video.paused);
      button.setAttribute('aria-label', (video.paused ? 'Play' : 'Pause') + ' video: ' + video.getAttribute('aria-label'));
    }
    video.addEventListener('play', label);
    video.addEventListener('pause', label);
    button.addEventListener('click', function () {
      stopped = projects.stopped = !video.paused;
      if (stopped) return video.pause();
      if (video.closest('.projects')) projects.light(video.closest('li'));
      else if (!settling) light(rows.indexOf(video.closest('li')));
      play(video);
    });
    label();
  });

  function light(i) {
    if (i === lit) return;
    // A closed picture has almost no size on screen, so the browser wouldn't load it in time
    if (settling) rows.slice(Math.max(0, i - 2), i + 5).forEach(function (row) {
      var image = row.querySelector('img');
      if (image) image.loading = 'eager';
    });
    if (lit >= 0) {
      rows[lit].classList.remove('lit');
      var old = rows[lit].querySelector('video');
      if (old) old.pause();
    }
    lit = i;
    rows[i].classList.add('lit');
    shown.forEach(function (row, n) {
      row.classList.toggle('near', Math.abs(n - shown.indexOf(rows[i])) === 1);
    });
    clearTimeout(timer);
    if (settling && settling.open() !== rows[i]) return; // it starts once open
    start(i);
  }
  function start(i, after) {
    var video = rows[i].querySelector('video');
    // Wait a moment, so a quick flick doesn't start every clip on its way
    if (video) timer = setTimeout(function () { play(video); }, after || 150);
  }

  function tallest() { // the most height a picture may take, in pixels
    var picture = list.querySelector('.picture :is(img, video)');
    return picture && getComputedStyle(picture).maxHeight;
  }

  // Not getBoundingClientRect, which would follow a row that is still moving
  function place(el) {
    for (var top = 0; el; el = el.offsetParent) top += el.offsetTop;
    return top;
  }
  // Positions are read here only, never while scrolling
  function measure() {
    screen = innerHeight;
    shown = rows.filter(function (row) { return !row.hidden; });
    stops = [];
    rows.forEach(function (row, i) {
      if (row.hidden) return;
      var top = place(row);
      stops.push({ i: i, top: top, middle: top + row.querySelector('.title').offsetHeight / 2, bottom: top + row.offsetHeight });
    });
  }

  // The title being read is the one nearest the reading spot. At the top of the
  // page the spot is higher, and over its last screen it moves down, so that the
  // first and the last title have their turn. All are positions on the page.
  function reading(y, end) {
    var first = stops[0].middle, last = stops[stops.length - 1].middle, range = Math.min(end, screen) || 1;
    var raise = Math.max(0, screen * spot - first) * Math.max(0, 1 - 4 * y / screen);
    var lower = Math.max(0, last - end - screen * spot) * Math.max(0, 1 - (end - y) / range);
    return y + screen * spot - raise + lower;
  }
  function nearest(at) { // a number in stops
    return stops.reduce(function (best, stop, n) {
      return Math.abs(stop.middle - at) < Math.abs(stops[best].middle - at) ? n : best;
    }, 0);
  }
  // With reduced motion every picture is open, and the row under the spot is the one
  function under(y, end) {
    var line = screen * .4, last = stops[stops.length - 1];
    line += y + Math.max(0, last.top + 1 - end - line) * Math.max(0, 1 - Math.max(0, end - y) / (Math.min(end, screen) || 1));
    // The space around the tags belongs half to the title before it
    var stop = stops.find(function (stop, n) { return (stops[n + 1] ? (stop.bottom + stops[n + 1].top) / 2 : stop.bottom) > line; });
    return (stop || last).i;
  }
  function pick() {
    var y = Math.max(0, scrollY), end = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    if (!settling) return under(y, end);
    if (base === null) {
      // A link to a part of the page, such as /#writing, leads to its first title
      var part = list.querySelector(':target');
      var first = part && stops.find(function (stop) { return stop.top >= place(part); });
      return (first || stops[nearest(reading(y, end))]).i;
    }
    var at = demo ? 0 : shown.indexOf(settling.open());
    // With all closed after a tap on a tag, the first post is the next one
    var none = at < 0;
    if (none) at = shown.findIndex(function (row) { return row.dataset.tags !== undefined; }) - 1;
    if (y === base) {
      // The page may have been scrolled before it had loaded
      if (none || demo && y > 0) return stops[nearest(reading(y, end))].i;
      return stops[pulled && y === 0 && at > 0 ? at - 1 : at].i;
    }
    if (y === 0 && !byHand) return stops[0].i;
    // The open title rarely rests right at the spot. The spot starts out from there
    // and is back in its place after a third of a screen, or at the end of the page.
    // After a tap on a tag it can be off the screen, and then it doesn't count.
    var gone = none || stops[at].middle < home || stops[at].middle > home + screen;
    var off = gone ? 0 : stops[at].middle - reading(home, end);
    var room = Math.min(screen / 3, y > home ? end - home : home);
    var n = nearest(reading(y, end) + off * Math.max(0, 1 - Math.abs(y - home) / Math.max(1, room)));
    // Scrolling on never leads back. A small scroll leads to the very next title,
    // so going a little too far never skips one.
    var most = gone && !none || Math.abs(y - base) > screen * .25 ? stops.length : 1;
    n = y > base ? Math.min(Math.max(n, at), at + most) : Math.max(Math.min(n, at), at - most);
    return stops[Math.max(0, Math.min(n, stops.length - 1))].i;
  }
  var pulled = false; // the page is at its top, and was pulled or wheeled further
  // Whether the page is scrolled by wheel or touch. At its top those can still
  // lead back a title at a time. Keys and the scrollbar can't, so they go to the first.
  var byHand = false;

  // The lit title opens when the page is at rest: no finger on it and no
  // scrolling for a moment, and then the time the line takes
  var pause = 80, burn = 400; // in milliseconds
  var touching = false, rest;
  var closed = false; // a tap on a tag closed the posts, until the page scrolls
  var demo = false; // the page has just loaded, with all closed, and will open the first one
  // Posts stay closed until the first of them has scrolled into view
  function early() {
    return projects.rows.length > 0 && !pointed && !list.querySelector(':target') && scrollY + screen * .8 < stops[0].top;
  }
  function settle(hold, was) {
    clearTimeout(rest);
    if (early()) return void (base = Math.max(0, scrollY));
    if (touching || closed && !aimed || scrollY < 0 || !settling) return;
    unlight();
    closed = aimed = false;
    if (settling.open() === rows[lit]) {
      base = scrollY;
      pulled = false;
      if (innerHeight !== screen) measure(); // a phone's address bar came or went
      return;
    }
    // The picture opens below its title and could end up off the screen, mostly when
    // going up. The page then moves on to show it, which also leaves room to
    // scroll to the title above. At the top the header stays in view.
    var fit = pointed || scrollY > 0 && rows[lit] !== shown[0];
    pulled = demo = false;
    // Someone who has scrolled all the way down is looking at the books, so the
    // last title opens above them instead of pushing them away
    var books = list.querySelector('.books');
    if (books && !hold && !pointed && rows[lit] === shown[shown.length - 1] && books.getBoundingClientRect().bottom <= innerHeight) hold = books;
    var moved = settling.show(rows[lit], hold || rows[lit], false, was, fit);
    // The page just scrolled by itself to stay in place. That is not a reason to light another.
    held = base = home = scrollY;
    measure();
    start(lit, 480); // once it is open, or the clip makes the opening stutter
    return moved;
  }
  // Close the posts, unless a project is being read. tags stay where they were.
  function collapse(first, tags, was) {
    clearTimeout(rest);
    unlight();
    demo = aimed = false;
    var project = settling.open();
    if (project && project.dataset.tags !== undefined) project = null;
    closed = !project;
    light(rows.indexOf(project || first));
    var moved = settling.show(project, tags, false, was);
    held = base = home = scrollY;
    measure();
    return moved;
  }
  function waitForRest() {
    clearTimeout(rest);
    if (!settling || struck && struck.size) return; // titles are on their way out, see below
    // The last few pixels of a scroll come slowly. The line carries on through
    // them, and only goes back for another title or a real scroll.
    if (burning && (burning !== rows[lit] || Math.abs(scrollY - lighted) > screen * .25)) unlight();
    if (burning) rest = setTimeout(function () { late() || settle(); }, Math.max(pause, burnt - performance.now()));
    else rest = setTimeout(function () { late() || fuse(); }, pause);
  }
  // The line crosses the title like a fuse. Its picture starts to open just before
  // the line gets to the end, so that the two are one movement.
  var burning = null, lighted = 0, burnt = 0;
  function fuse() {
    if (early() || touching || closed && !aimed || scrollY < 0 || settling.open() === rows[lit]) return settle();
    burning = rows[lit];
    lighted = scrollY;
    burnt = performance.now() + burn * .85;
    burning.style.setProperty('--fuse', burn + 'ms');
    burning.classList.add('fuse');
    // Get the picture ready meanwhile, so that it doesn't hold up the opening
    var media = burning.querySelector('.picture :is(video, img)');
    if (media && media.matches('video')) media.preload = 'auto';
    else if (media) media.decode().catch(function () {});
    rest = setTimeout(function () { late() || settle(); }, burn * .85);
  }
  function unlight() {
    if (burning) burning.classList.remove('fuse');
    burning = null;
  }
  if (settling) {
    var from = 0; // where the finger came down
    addEventListener('touchstart', function (event) {
      touching = byHand = true;
      from = event.touches[0].clientY;
    }, { passive: true });
    ['touchend', 'touchcancel'].forEach(function (name) {
      addEventListener(name, function (event) {
        touching = event.touches.length > 0;
        if (!touching && scrollY <= 0 && base === 0 && event.changedTouches[0].clientY - from > 40) {
          pulled = true;
          light(pick());
        }
        waitForRest();
      }, { passive: true });
    });
    ['keydown', 'mousedown'].forEach(function (name) {
      addEventListener(name, function () { byHand = false; }, { passive: true });
    });
    // At the very top there is nothing left to scroll, so turning the wheel leads back a title
    addEventListener('wheel', function (event) {
      byHand = true;
      if (scrollY > 0 || event.deltaY >= 0 || lit === stops[0].i) return;
      if (base === 0) pulled = true;
      light(pick());
      waitForRest();
    }, { passive: true });
  }

  // On a busy device a timer can run before the page has heard of the latest scroll
  function late() {
    if (Math.abs(scrollY - seen) < 2) return false;
    update();
    return true;
  }
  function update() {
    seen = scrollY;
    scrolled = performance.now();
    clearTimeout(aim);
    list.classList.remove('pointing');
    follow();
    waitForRest();
  }
  function follow() {
    var arrived = settling && scrollY <= 0 && held > 0; // the last few pixels to the top count
    if (held !== null && !arrived && Math.abs(scrollY - held) < (settling ? 16 : 40)) return;
    held = null;
    closed = aimed = false;
    if (pointed && document.activeElement.matches('.title:focus-visible')) return;
    pointed = false;
    light(pick());
  }
  function layout() {
    measure();
    if (pointed || held !== null) return;
    light(pick());
    if (settling && !demo && !early() && settling.open() !== rows[lit]) {
      settling.show(rows[lit], rows[lit], true);
      measure();
      start(lit);
    }
  }
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', function () {
    // A phone's address bar changes the height while scrolling, but not the
    // size of the pictures. Ignore that.
    if (innerWidth === width && tallest() === cap) return;
    width = innerWidth;
    cap = tallest();
    layout();
  });
  addEventListener('load', function () {
    layout();
    // The browser has scrolled to its place by now, so the first scroll counts from here
    if (settling && base === null) base = home = Math.max(0, scrollY);
  });
  addEventListener('pageshow', function (event) { if (event.persisted) layout(); });
  if (document.fonts) document.fonts.ready.then(layout);

  // Pointing at a title or reaching it with the keyboard lights it too. Titles
  // passing under a resting mouse don't count.
  var mouse = null, moved = false, scrolled = 0;
  var aim, aimed = false; // the pointer rests on a closed title, whose line then runs
  var before = -1;        // the title that was lit until then
  addEventListener('pointermove', function (event) {
    if (event.pointerType !== 'mouse') return;
    var x = event.clientX, y = event.clientY;
    moved = mouse ? Math.abs(x - mouse.x) + Math.abs(y - mouse.y) > 2 : !settling;
    if (moved || !mouse) mouse = { x: x, y: y };
  }, true);
  list.addEventListener('pointermove', function (event) {
    if (event.pointerType !== 'mouse' || !moved) return;
    var row = event.target.closest('.titles:not(.projects) li');
    if (!settling) {
      if (!row) return;
      pointed = true;
      return light(rows.indexOf(row));
    }
    // A hand that scrolls can shake the pointer
    if (performance.now() - scrolled < 150) return;
    list.classList.add('pointing');
    if (aimed && row === rows[lit]) return;
    leave();
    if (!row || row === settling.open() || event.buttons || struck.size) return;
    // Crossing the list on the way somewhere else opens nothing
    aim = setTimeout(function () {
      clearTimeout(rest);
      unlight();
      before = lit;
      pointed = aimed = true;
      light(rows.indexOf(row));
      fuse();
    }, 100);
  });
  list.addEventListener('pointerleave', function (event) {
    if (settling && event.pointerType === 'mouse') leave();
  });
  // The pointer has moved off before its title opened, so things go on as before
  function leave() {
    clearTimeout(aim);
    if (!aimed) return;
    aimed = pointed = false;
    unlight();
    light(before);
    waitForRest();
  }
  list.addEventListener('focusin', function (event) {
    if (!event.target.matches('.titles:not(.projects) .title:focus-visible')) return;
    pointed = true;
    light(rows.indexOf(event.target.parentNode));
    closed = false;
    settle();
  });

  // Tapping a sliver opens it. Once open, it leads to the post.
  if (settling) list.addEventListener('click', function (event) {
    var row = event.target.closest('.picture') && event.target.closest('.titles:not(.projects) li');
    if (!row || row === settling.open() || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    pointed = true;
    closed = false;
    light(rows.indexOf(row));
    settle();
  });

  if (settling) {
    // In a short window clips and charts (the PNGs) shrink to fit. Photos are trimmed.
    list.querySelectorAll('.picture :is(video, img[src$=".png"])').forEach(function (media) {
      media.closest('li').style.setProperty('--ratio', media.getAttribute('width') / media.getAttribute('height'));
    });
    // After a reload, or Back, the same title is open in the same place
    function key() { return 'open:' + location.pathname; }
    addEventListener('pagehide', function () {
      var row = rows.indexOf(settling.open());
      try { sessionStorage.setItem(key(), JSON.stringify({ row: row, of: rows.length, y: scrollY, width: innerWidth, least: list.style.minHeight })); } catch (e) {}
    });
    var arrived = performance.getEntriesByType('navigation')[0], kept = null;
    try { kept = JSON.parse(sessionStorage.getItem(key())); } catch (e) {}
    if (kept && arrived && /reload|back_forward/.test(arrived.type) && kept.y > 0 && kept.width === innerWidth && kept.of === rows.length && rows[kept.row] && !rows[kept.row].hidden) {
      measure();
      light(kept.row);
      settling.show(rows[kept.row], rows[kept.row], true);
      list.style.minHeight = kept.least;
      scrollTo(0, kept.y);
      held = base = home = scrollY;
      start(kept.row);
    }
    // On arriving at the top, all are closed and the first one opens by itself, to show how it works
    demo = !projects.rows.length && list.matches('[data-filter]') && !location.hash && scrollY <= 0 &&
      !(arrived && (arrived.type === 'back_forward' || arrived.type === 'reload' && kept && kept.y > 0));
    if (demo) (function begin() {
      if (document.hidden) return document.addEventListener('visibilitychange', begin, { once: true });
      if (demo) rest = setTimeout(function () { late() || fuse(); }, 600);
    })();
  }

  width = innerWidth;
  cap = tallest();
  layout();
  list.classList.add('reading');
  // Only what happens from now on moves, not the closing of all pictures before the first frame
  requestAnimationFrame(function () {
    requestAnimationFrame(function () { document.documentElement.classList.add('begun'); });
  });

  // Show only the posts with a tag, or all of them, and light the newest. Without
  // a tag, the posts already shown under Projects stay out.
  var parts = rows.filter(function (row) { return row.dataset.tags !== undefined; });
  function leaves(row, tag) { return tag === '' ? row.dataset.project !== undefined : row.dataset.tags.split('|').indexOf(tag) === -1; }
  function apply(tag, tapped, tops) {
    var y = scrollY;
    // The tags may be stuck to the top of the screen, far down their section. They stay
    // there, and the page goes back to where the section, with its first post, starts.
    var tags = list.querySelector('#writing');
    var side = tags.querySelector('.side'), look = getComputedStyle(side);
    var place = side.getBoundingClientRect().top;
    // In a short window the end of the section pushes them off the top. They come back whole.
    if (look.position === 'sticky') place = Math.max(place, parseFloat(look.top));
    parts.forEach(function (row) { row.hidden = leaves(row, tag); });
    if (settling) {
      measure();
      pointed = false;
      held = null;
      closed = false;
      if (tapped) return collapse(parts.find(function (row) { return !row.hidden; }), tags, { top: place, y: y, tops: tops });
      light(pick());
      return settle(tags);
    }
    if (tapped) y = Math.max(0, scrollY + tags.getBoundingClientRect().top - place);
    // Keep the page long enough that the tags don't move under the finger
    list.style.minHeight = '';
    // (twice, because the list's height takes in the space below its last title)
    for (var pass = 0; tapped && pass < 2; pass++) {
      var missing = y + innerHeight - document.documentElement.scrollHeight;
      if (missing > 0) list.style.minHeight = list.offsetHeight + missing + 'px';
    }
    if (tapped) scrollTo(0, y);
    pointed = false;
    held = tapped ? scrollY : null;
    measure();
    light(tapped ? rows.indexOf(parts.find(function (row) { return !row.hidden; })) : pick());
  }
  if (!settling) return apply;

  // Tapping a tag first draws the line through the titles on screen that don't
  // match, and fades them. Then the rest close up and the new ones fade in.
  // This moves things with translate, which adds to the transforms they have.
  var struck = new Map(); // the rows on their way out, with their lines and animations
  var gliding = [], due = 0, wait;
  function release(row, back) {
    var out = struck.get(row);
    if (!out) return;
    var opacity = getComputedStyle(row).opacity;
    out.lines.forEach(function (line) { line.remove(); });
    out.fade.cancel();
    row.classList.remove('leaving');
    struck.delete(row);
    if (back) row.animate({ opacity: [opacity, 1] }, 120);
  }
  function strike(row, delay) {
    var box = row.getBoundingClientRect();
    var text = document.createRange();
    text.selectNodeContents(row.querySelector('.title'));
    var rects = Array.from(text.getClientRects()).filter(function (rect) { return rect.width > 1; });
    var total = rects.reduce(function (sum, rect) { return sum + rect.width; }, 0);
    var done = 0;
    var lines = rects.map(function (rect) { // one for each line of the title, drawn in turn
      var line = document.createElement('i');
      line.className = 'strike';
      line.style.cssText = 'left:' + (rect.left - box.left) + 'px;top:' + (rect.top - box.top + rect.height * .54) + 'px;width:' + rect.width + 'px';
      row.append(line);
      line.animate({ transform: ['scaleX(0)', 'none'] }, { delay: delay + 180 * done / total, duration: 180 * rect.width / total, fill: 'backwards' });
      done += rect.width;
      return line;
    });
    row.classList.add('leaving');
    struck.set(row, { lines: lines, fade: row.animate({ opacity: [1, 0] }, { delay: delay + 160, duration: 140, fill: 'both' }) });
  }
  function finish(tag) {
    wait = 0;
    var tops = new Map();
    var all = document.querySelectorAll('.site-header, main > :not(.scroll), .side, .books, .titles li');
    all.forEach(function (el) {
      if (el.hidden) return;
      tops.set(el, el.getBoundingClientRect().top);
    });
    gliding.forEach(function (animation) { animation.cancel(); });
    gliding = [];
    struck.forEach(function (out, row) { release(row); });
    var moved = apply(tag, true, tops);
    var timing = { duration: 280, easing: 'cubic-bezier(.25, .1, .2, 1)' };
    function glide(el, from) {
      if (Math.abs(from) < 1) return;
      gliding.push(el.animate({ translate: ['0 ' + from + 'px', '0 0'] }, timing));
    }
    var now = Array.from(all).filter(function (el) { return !el.hidden; }).map(function (el) {
      return { el: el, top: el.getBoundingClientRect().top };
    });
    now.forEach(function (part) {
      var el = part.el;
      if (!tops.has(el)) {
        // once the others are mostly out of the way
        gliding.push(el.animate({ opacity: [0, 1] }, { delay: moved === true ? 260 : 150, duration: 200, fill: 'backwards' }));
        return;
      }
      if (moved === true) return; // opening a picture moved everything already
      glide(el, tops.get(el) - part.top);
    });
  }
  return function (tag, tapped) {
    clearTimeout(wait);
    if (!tapped) {
      struck.forEach(function (out, row) { release(row); });
      return apply(tag);
    }
    clearTimeout(rest); // nothing opens meanwhile
    unlight();
    struck.forEach(function (out, row) { if (!leaves(row, tag)) release(row, true); });
    var fresh = parts.filter(function (row) {
      if (row.hidden || struck.has(row) || !leaves(row, tag)) return false;
      var box = row.getBoundingClientRect();
      return box.bottom > 0 && box.top < innerHeight;
    });
    fresh.forEach(function (row, n) { strike(row, 60 * n / fresh.length); });
    var clock = performance.now();
    if (fresh.length) due = clock + 360;
    if (!struck.size || due <= clock) return finish(tag);
    wait = setTimeout(function () { finish(tag); }, due - clock);
  };
})();

// Home page: filter the writing list in place. Without JavaScript the same
// links open the tag pages, and the address always matches what is shown.
(function () {
  var writing = document.querySelector('[data-filter]');
  if (!writing) {
    // Back can land on a filtered address without loading its page, for
    // example after a reload. Load it, so the list matches the address.
    var path = location.pathname;
    addEventListener('popstate', function () {
      if (location.pathname !== path) location.reload();
    });
    return;
  }
  var links = Array.from(writing.querySelectorAll('.tags a'));

  // The filled box behind the current tag slides over to the next one
  var nav = writing.querySelector('nav');
  var box = document.createElement('i');
  box.className = 'box';
  function current() { return box.isConnected ? box : nav.querySelector('[aria-current]'); }
  function slide(from) {
    var to = nav.querySelector('[aria-current]').getBoundingClientRect();
    var frame = nav.getBoundingClientRect();
    box.getAnimations().forEach(function (animation) { animation.onfinish = null; animation.cancel(); });
    box.style.cssText = 'left:' + (to.left - frame.left) + 'px;top:' + (to.top - frame.top) + 'px;width:' + to.width + 'px;height:' + to.height + 'px';
    nav.append(box);
    nav.classList.add('sliding');
    box.animate({ transform: ['translate(' + (from.left - to.left) + 'px,' + (from.top - to.top) + 'px) scaleX(' + from.width / to.width + ')', 'none'] },
      { duration: 280, easing: 'cubic-bezier(.25, .1, .2, 1)' }).onfinish = function () {
      box.remove();
      nav.classList.remove('sliding');
    };
  }

  function show(tag, tapped) {
    var from = current().getBoundingClientRect();
    links.forEach(function (link) {
      if (link.dataset.tag === tag) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    if (tapped && settling) slide(from);
    titles(tag, tapped);
  }

  writing.addEventListener('click', function (event) {
    var link = event.target.closest('.tags a');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    var clear = link.hasAttribute('aria-current') || link.dataset.tag === '';
    var tag = clear ? '' : link.dataset.tag;
    // First, so that Back returns to where the page was before it moves
    history.pushState({ tag: tag }, '', clear ? '/' : link.getAttribute('href'));
    show(tag, true);
  });
  addEventListener('popstate', function (event) {
    show(event.state && event.state.tag || '');
  });
})();

// Long code: only the first lines show, until the button under them is pressed.
// Without JavaScript all of it shows.
(function () {
  document.querySelectorAll('article div.highlighter-rouge').forEach(function (block) {
    var code = block.querySelector('.highlight'), pre = block.querySelector('pre');
    var lines = pre.textContent.trimEnd().split('\n').length;
    if (lines <= 15) return;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'unfold';
    button.innerHTML = '<span>Show all ' + lines + ' lines</span>';
    block.append(button);
    block.classList.add('folded');

    function open() {
      if (!block.classList.contains('folded')) return;
      var from = code.offsetHeight;
      block.classList.remove('folded');
      code.scrollTop = 0;
      function done() {
        button.remove();
        block.classList.remove('unfolding');
      }
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || !code.animate) return done();
      block.classList.add('unfolding');
      var timing = { duration: 330, easing: 'cubic-bezier(.25, .1, .2, 1)' };
      code.animate({ height: [from + 'px', code.offsetHeight + 'px'] }, timing).onfinish = done;
      button.animate({ height: [button.offsetHeight + 'px', '0px'], opacity: [1, 0] }, timing);
    }
    button.addEventListener('click', function () {
      // The button goes away, so the keyboard carries on from the code
      pre.tabIndex = -1;
      pre.focus({ preventScroll: true });
      open();
    });
    // Searching the page, or selecting text, can reach the hidden lines
    code.addEventListener('scroll', open);
  });
})();

// Side notes: put each footnote beside its number. Without JavaScript they stay at the end of the post.
(function () {
  var refs = document.querySelectorAll('article sup a.footnote');
  if (!refs.length) return;
  var wide = matchMedia('(min-width: 1260px)');
  var buttons = [];

  refs.forEach(function (ref, i) {
    var footnote = document.getElementById(decodeURIComponent(ref.hash.slice(1)));
    if (!footnote || ref.closest('.footnotes')) return;
    var number = ref.textContent;

    var note = document.createElement('div');
    note.className = 'note';
    note.id = 'note-' + (i + 1);
    note.append.apply(note, footnote.cloneNode(true).childNodes);
    note.querySelectorAll('.reversefootnote').forEach(function (back) {
      var line = back.parentNode;
      back.remove();
      if (line !== note && !line.textContent.trim() && !line.children.length) line.remove();
    });
    var mark = document.createElement('b');
    mark.textContent = number;
    var first = note.firstElementChild;
    (first && first.tagName === 'P' ? first : note).prepend(mark);
    var line = document.createElement('i');
    line.className = 'line';
    note.prepend(line);
    note.addEventListener('animationend', function (event) {
      if (event.target === note) note.classList.remove('point');
    });

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'note-ref';
    button.textContent = number;
    button.setAttribute('aria-label', 'Note ' + number);
    button.setAttribute('aria-controls', note.id);
    button.addEventListener('click', function () {
      if (wide.matches) return point(note);
      button.classList.toggle('open');
      label();
      unroll(note, button.classList.contains('open'));
    });

    ref.parentNode.after(note);
    ref.replaceWith(button);
    buttons.push(button);
  });

  // In the text a note unrolls from the orange line above it, and rolls back
  // up. The text before it stays where it is.
  function unroll(note, open) {
    if (note.rolling) return note.rolling.forEach(function (animation) { animation.reverse(); });
    var still = matchMedia('(prefers-reduced-motion: reduce)').matches || !note.animate;
    if (still) return note.classList.toggle('open', open);
    note.classList.add('open');
    var style = getComputedStyle(note);
    var full = { height: style.height, marginTop: style.marginTop, marginBottom: style.marginBottom, paddingTop: style.paddingTop };
    var line = note.querySelector('.line');
    var timing = { duration: 330, easing: 'cubic-bezier(.25, .1, .2, 1)', direction: open ? 'normal' : 'reverse', fill: 'both' };
    note.style.overflow = 'hidden';
    note.rolling = [
      note.animate([{ height: '0px', marginTop: '0px', marginBottom: '0px', paddingTop: '2px' }, full], timing),
      line.animate([{ transform: 'scaleX(0)' }, { transform: 'none', offset: .6 }, { transform: 'none' }], timing)
    ];
    note.rolling[0].onfinish = function () {
      var button = document.querySelector('[aria-controls="' + note.id + '"]');
      note.classList.toggle('open', button.classList.contains('open'));
      note.style.overflow = '';
      note.rolling.forEach(function (animation) { animation.cancel(); });
      note.rolling = null;
    };
  }
  // In the margin it is always there. The line draws above it and it lights up
  // for a moment, so the eye finds it.
  function point(note) {
    note.classList.remove('point');
    note.offsetWidth; // start again if it is still lit
    note.classList.add('point');
  }

  // In the margin a note is always visible, so there is nothing to expand.
  function label() {
    buttons.forEach(function (button) {
      if (wide.matches) button.removeAttribute('aria-expanded');
      else button.setAttribute('aria-expanded', button.classList.contains('open'));
    });
  }
  wide.addEventListener('change', label);
  label();
  document.documentElement.classList.add('has-notes');
})();

// Videos in posts: a small play and pause button. Tapping the video does the same.
(function () {
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.querySelectorAll('article video').forEach(function (video) {
    var name = video.getAttribute('aria-label');
    var box = document.createElement('span');
    box.className = 'video';
    video.replaceWith(box);

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'disc';
    box.append(video, button);

    function measure() {
      if (video.videoWidth) box.style.setProperty('--ratio', video.videoWidth / video.videoHeight);
    }
    video.addEventListener('loadedmetadata', measure);
    measure();

    function label() {
      button.innerHTML = playIcon(video.paused);
      button.setAttribute('aria-label', (video.paused ? 'Play' : 'Pause') + ' video' + (name ? ': ' + name : ''));
    }
    function toggle() {
      if (video.paused) video.play().catch(label);
      else video.pause();
    }
    video.addEventListener('play', label);
    video.addEventListener('pause', label);
    video.addEventListener('click', toggle);
    button.addEventListener('click', toggle);

    // Moving the element pauses it, so start again unless motion is unwanted.
    video.autoplay = !still;
    if (still) video.pause();
    else video.play().catch(label);
    label();
  });
})();

// Images: tap one to see it whole on a plain page, then tap or pinch to zoom in and drag to move.
(function () {
  var images = document.querySelectorAll('article img');
  if (!images.length || !window.HTMLDialogElement || !window.PointerEvent) return;

  var viewer = document.createElement('dialog');
  viewer.className = 'viewer';
  viewer.tabIndex = -1;
  viewer.innerHTML =
    '<div class="stage"><img alt="" draggable="false"></div>' +
    '<button class="disc close" type="button" aria-label="Close"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke-width="2"/></svg></button>' +
    '<button class="zoom-toggle" type="button"><svg viewBox="0 0 12 12" aria-hidden="true"><path stroke-width="2"/></svg><span></span></button>';
  document.body.append(viewer);
  var stage = viewer.querySelector('.stage');
  var large = viewer.querySelector('img');
  var toggle = viewer.querySelector('.zoom-toggle');

  var source, focus;      // the image in the post, and the point tapped on it (0 to 1)
  var width, height;      // size when the whole image fits
  var scale, x, y;        // zoom, and distance of the image's centre from the middle of the screen
  var pointers = new Map(), moved, pinch;

  function draw(smooth) {
    var maxX = Math.max(0, (width * scale - stage.clientWidth) / 2);
    var maxY = Math.max(0, (height * scale - stage.clientHeight) / 2);
    x = Math.min(maxX, Math.max(-maxX, x));
    y = Math.min(maxY, Math.max(-maxY, y));
    large.classList.toggle('smooth', !!smooth);
    large.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
    var zoomed = scale > 1.01;
    viewer.classList.toggle('zoomed', zoomed);
    toggle.querySelector('path').setAttribute('d', zoomed ? 'M1 6h10' : 'M1 6h10M6 1v10');
    toggle.querySelector('span').textContent = zoomed ? 'Zoom out' : 'Zoom in';
    toggle.setAttribute('aria-label', zoomed ? 'Zoom out' : 'Zoom in');
  }

  // Fit the whole image beside the buttons: between them when the screen is
  // tall, and to their left when it is short, such as a phone on its side.
  function fit() {
    var ratio = source.naturalWidth / source.naturalHeight;
    var short = stage.clientHeight < 500;
    width = Math.min(
      Math.max(source.naturalWidth, source.clientWidth) * 1.5,
      stage.clientWidth - (short ? 120 : 16),
      (stage.clientHeight - (short ? 16 : 136)) * ratio
    );
    height = width / ratio;
    large.style.width = width + 'px';
    large.style.height = height + 'px';
    scale = 1;
    x = y = 0;
    draw();
  }

  // Zoom while keeping the point px, py (from the middle of the screen) in place.
  function zoomAt(next, px, py, smooth) {
    next = Math.min(8, Math.max(1, next));
    x = px - (px - x) * next / scale;
    y = py - (py - y) * next / scale;
    scale = next;
    draw(smooth);
  }
  function switchZoom(px, py) {
    if (scale > 1.01) zoomAt(1, 0, 0, true);
    else zoomAt(Math.min(3.5, Math.max(2, source.naturalWidth / width)), px, py, true);
  }
  function fromMiddle(event) {
    var box = stage.getBoundingClientRect();
    return { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 };
  }

  stage.addEventListener('pointerdown', function (event) {
    if (event.button) return;
    stage.setPointerCapture(event.pointerId);
    if (!pointers.size) moved = 0;
    pointers.set(event.pointerId, fromMiddle(event));
    pinch = null;
  });
  stage.addEventListener('pointermove', function (event) {
    var last = pointers.get(event.pointerId);
    if (!last) return;
    var now = fromMiddle(event);
    pointers.set(event.pointerId, now);
    moved += Math.abs(now.x - last.x) + Math.abs(now.y - last.y);
    if (pointers.size === 1) {
      if (moved < 8) return;
      x += now.x - last.x;
      y += now.y - last.y;
      draw();
    } else if (pointers.size === 2) {
      moved = Infinity;
      var both = Array.from(pointers.values());
      var next = {
        gap: Math.hypot(both[0].x - both[1].x, both[0].y - both[1].y) || 1,
        x: (both[0].x + both[1].x) / 2,
        y: (both[0].y + both[1].y) / 2
      };
      if (pinch) {
        x += next.x - pinch.x;
        y += next.y - pinch.y;
        zoomAt(scale * next.gap / pinch.gap, next.x, next.y);
      }
      pinch = next;
    }
  });
  function lift(event) {
    if (!pointers.delete(event.pointerId)) return;
    pinch = null;
    if (event.type !== 'pointerup' || pointers.size || moved >= 8) return;
    var at = fromMiddle(event);
    var onImage = Math.abs(at.x - x) <= width * scale / 2 && Math.abs(at.y - y) <= height * scale / 2;
    if (onImage) switchZoom(at.x, at.y);
    else viewer.close();
  }
  stage.addEventListener('pointerup', lift);
  stage.addEventListener('pointercancel', lift);
  stage.addEventListener('wheel', function (event) {
    event.preventDefault();
    var at = fromMiddle(event);
    if (event.ctrlKey) return zoomAt(scale * Math.exp(-event.deltaY / 100), at.x, at.y);
    x -= event.deltaX;
    y -= event.deltaY;
    draw();
  }, { passive: false });

  toggle.addEventListener('click', function () {
    switchZoom((focus.x - .5) * width, (focus.y - .5) * height);
  });
  viewer.addEventListener('keydown', function (event) {
    var step = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[event.key];
    if (!step) return;
    event.preventDefault();
    x += step[0];
    y += step[1];
    draw(true);
  });
  viewer.querySelector('.close').addEventListener('click', function () { viewer.close(); });
  addEventListener('resize', function () { if (viewer.open) fit(); });

  images.forEach(function (image) {
    if (image.closest('a')) return;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'zoom';
    button.setAttribute('aria-label', 'Enlarge image' + (image.alt ? ': ' + image.alt : ''));
    image.replaceWith(button);
    button.append(image);

    function measure() {
      if (image.naturalWidth) button.style.setProperty('--ratio', image.naturalWidth / image.naturalHeight);
    }
    image.addEventListener('load', measure);
    measure();

    button.addEventListener('click', function (event) {
      if (!image.naturalWidth) return;
      var box = image.getBoundingClientRect();
      var byKeyboard = !event.detail;
      source = image;
      focus = byKeyboard ? { x: .5, y: .5 } : { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
      large.src = image.currentSrc || image.src;
      large.alt = image.alt;
      viewer.setAttribute('aria-label', image.alt || 'Image');
      pointers.clear();
      document.documentElement.classList.add('viewing');
      viewer.showModal();
      // Focus the view itself, so no outline is drawn on a button until Tab is pressed.
      viewer.focus();
      fit();
      viewer.addEventListener('close', function () {
        document.documentElement.classList.remove('viewing');
        // Turning the phone moves the text, so go back to the image if it has left the screen.
        var now = image.getBoundingClientRect();
        if (now.bottom < 0 || now.top > innerHeight) image.scrollIntoView({ block: 'center' });
        if (byKeyboard) button.focus({ preventScroll: true });
      }, { once: true });
    });
  });
})();
