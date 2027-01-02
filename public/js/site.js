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

// Lists of titles, one spotlight for the whole page. All pictures are open, in dim
// olive. The title being read has its picture in full colour and the orange line
// under it, and its clip plays. It changes while the page scrolls, without waiting
// for it to rest. Nothing moves or resizes.
var titles = (function () {
  var list = document.querySelector('.scroll');
  if (!list) return;
  var rows = Array.from(list.querySelectorAll('.titles li'));
  var lit = -1, timer;
  var stops = [], screen = 0, width = 0, cap;
  var pointed = false;  // a title is lit by the pointer or the keyboard, not by scrolling
  var held = null;      // the scroll position at which a link or a tag lit its first title
  var scrolled = 0;     // when the page last scrolled
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var stopped = still;  // the visitor doesn't want clips to play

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
      stopped = !video.paused;
      if (stopped) return video.pause();
      light(rows.indexOf(video.closest('li')));
      play(video);
    });
    label();
  });
  // Once the page itself has loaded, get the lit clip and the next one ready, so
  // that they start at once
  function prepare() {
    if (stopped || document.readyState !== 'complete') return;
    rows.slice(lit, lit + 2).forEach(function (row) {
      var video = row.querySelector('video');
      if (video) video.preload = 'auto';
    });
  }

  function light(i) {
    if (i === lit) return;
    if (lit >= 0) {
      rows[lit].classList.remove('lit');
      var old = rows[lit].querySelector('video');
      if (old) old.pause();
    }
    lit = i;
    rows[i].classList.add('lit');
    prepare();
    clearTimeout(timer);
    var video = rows[i].querySelector('video');
    // Wait a moment, so a quick flick doesn't start every clip on its way
    if (video) timer = setTimeout(function () { play(video); }, 150);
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
    stops = [];
    rows.forEach(function (row, i) {
      if (row.hidden) return;
      var top = place(row);
      stops.push({ i: i, top: top, bottom: top + row.offsetHeight });
    });
  }

  // The row under a line half way down the screen is the one being read. At the top
  // of the page the line starts at the first row, also where the list starts high up,
  // as on tag pages, and over the last screen it moves down to reach the last row.
  function pick() {
    var y = Math.max(0, scrollY), end = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    var line = screen * .5, last = stops[stops.length - 1];
    line -= Math.max(0, line - stops[0].top - 1) * Math.max(0, 1 - 4 * y / screen);
    var reach = last.top + .7 * (last.bottom - last.top) - end;
    // A page too short to scroll stays at its first row
    var lower = end > 0 ? Math.max(0, 1 - Math.max(0, end - y) / Math.min(end, screen)) : 0;
    line += y + Math.max(0, reach - line) * lower;
    // The space around the tags belongs half to the title before it
    function edge(n) { return (stops[n].bottom + stops[n + 1].top) / 2; }
    var n = 0, now = stops.findIndex(function (stop) { return stop.i === lit; });
    while (n < stops.length - 1 && edge(n) <= line) n++;
    // Right between two, a small movement back and forth doesn't switch them each time
    if (now >= 0 && Math.abs(n - now) === 1 && y > 0 && y < end && Math.abs(line - edge(Math.min(n, now))) < 20) n = now;
    return stops[n].i;
  }
  function update() {
    scrolled = performance.now();
    if (held !== null && Math.abs(scrollY - held) < 40) return;
    held = null;
    if (pointed && document.activeElement.matches('.title:focus-visible')) return;
    pointed = false;
    light(pick());
  }
  function layout() {
    measure();
    if (!pointed && held === null) light(pick());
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
    prepare();
    // A link to a part of the page, such as /#writing, leads to its first title.
    // After a reload, or Back, the page can be anywhere.
    var part = list.querySelector(':target'), arrived = performance.getEntriesByType('navigation')[0];
    var first = part && arrived && arrived.type === 'navigate' && stops.find(function (stop) { return stop.top >= place(part); });
    if (!first) return;
    light(first.i);
    held = scrollY;
  });
  addEventListener('pageshow', function (event) { if (event.persisted) layout(); });

  // Back from a post lights the one that was opened, which isn't always the one the
  // scroll would light. Its place in the list is kept with the page's place in the history.
  list.addEventListener('click', function (event) {
    var row = event.target.closest('.titles li');
    if (!row || !event.target.closest('a')) return;
    history.replaceState(Object.assign({}, history.state, { opened: rows.indexOf(row) }), '');
  });
  function reopen() {
    var row = history.state && rows[history.state.opened];
    if (!row || row.hidden) return;
    var box = row.getBoundingClientRect();
    if (box.bottom <= 0 || box.top >= innerHeight) return;
    light(rows.indexOf(row));
    held = scrollY;
  }
  addEventListener('pageshow', function () {
    // After the browser has put the page back where it was
    requestAnimationFrame(function () { requestAnimationFrame(reopen); });
  });
  if (document.fonts) document.fonts.ready.then(layout);

  // Pointing at a title or reaching it with the keyboard lights it too. Titles
  // passing under a resting mouse don't count, and neither does a hand that shakes
  // the pointer while it scrolls.
  var mouse = null, moved = false;
  addEventListener('pointermove', function (event) {
    if (event.pointerType !== 'mouse') return;
    var x = event.clientX, y = event.clientY;
    moved = !!mouse && Math.abs(x - mouse.x) + Math.abs(y - mouse.y) > 2;
    if (moved || !mouse) mouse = { x: x, y: y };
  }, true);
  list.addEventListener('pointermove', function (event) {
    if (event.pointerType !== 'mouse' || !moved) return;
    var row = event.target.closest('.titles li');
    if (!row || performance.now() - scrolled < 150) return;
    pointed = true;
    light(rows.indexOf(row));
  });
  list.addEventListener('focusin', function (event) {
    if (!event.target.matches('.title:focus-visible')) return;
    pointed = true;
    light(rows.indexOf(event.target.parentNode));
  });
  // The keyboard scrolls the page to its title, which then stays lit. The wheel
  // or a finger takes over again.
  ['wheel', 'touchstart'].forEach(function (name) {
    addEventListener(name, function () { pointed = false; }, { passive: true });
  });

  // In a short window clips and charts (the PNGs) shrink to fit. Photos are trimmed.
  list.querySelectorAll('li:not(.small) .picture :is(video, img[src$=".png"])').forEach(function (media) {
    media.closest('li').style.setProperty('--ratio', media.getAttribute('width') / media.getAttribute('height'));
  });

  width = innerWidth;
  cap = tallest();
  layout();
  list.classList.add('reading');
  // Only what happens from now on is animated, not the dimming before the first frame
  requestAnimationFrame(function () {
    requestAnimationFrame(function () { list.classList.add('begun'); });
  });

  // Show only the posts with a tag, or all of them, and light the newest. Without
  // a tag, the posts already shown under Projects stay out.
  var parts = rows.filter(function (row) { return row.dataset.tags !== undefined; });
  function leaves(row, tag) { return tag === '' ? row.dataset.project !== undefined : row.dataset.tags.split('|').indexOf(tag) === -1; }
  function apply(tag, tapped) {
    // The tags may be stuck to the top of the screen, far down their section. They stay
    // there, and the page goes back to where the section, with its first post, starts.
    var tags = list.querySelector('#writing');
    var side = tags.querySelector('.side'), look = getComputedStyle(side);
    var place = side.getBoundingClientRect().top;
    // In a short window the end of the section pushes them off the top. They come back whole.
    if (look.position === 'sticky') place = Math.max(place, parseFloat(look.top));
    parts.forEach(function (row) { row.hidden = leaves(row, tag); });
    var y = Math.max(0, scrollY + tags.getBoundingClientRect().top - place);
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
  if (still || !Element.prototype.animate) return apply;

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
    var all = document.querySelectorAll('.site-header, main > :not(.scroll), .side, .cities, .books, .titles li');
    all.forEach(function (el) {
      if (el.hidden) return;
      tops.set(el, el.getBoundingClientRect().top);
    });
    gliding.forEach(function (animation) { animation.cancel(); });
    gliding = [];
    struck.forEach(function (out, row) { release(row); });
    apply(tag, true);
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
        gliding.push(el.animate({ opacity: [0, 1] }, { delay: 150, duration: 200, fill: 'backwards' }));
        return;
      }
      glide(el, tops.get(el) - part.top);
    });
  }
  return function (tag, tapped) {
    clearTimeout(wait);
    if (!tapped) {
      struck.forEach(function (out, row) { release(row); });
      return apply(tag);
    }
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

// Photos on the home page: a slideshow of the places, only while the photo is on screen.
// The line under the lit name fills in 3 seconds (site.css) and then the next place
// comes, once its photo has loaded. Nothing moves or resizes.
(function () {
  var box = document.querySelector('.cities');
  if (!box) return;
  var names = Array.from(box.querySelectorAll('li')), views = Array.from(box.querySelectorAll('.view img'));
  var list = box.querySelector('ul'), view = box.querySelector('.view'), button = document.createElement('button');
  // It starts paused for visitors who don't want motion
  var paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lit = 0, visible = false, held = false, wait;

  // The first round shows the photo picked for each place. Once a place has faded out, a
  // random one of its other photos takes over for the next round, already loaded. All of
  // them have their turn before one comes back.
  var places = views.map(function (img) {
    var files = img.dataset.photos.split(' ').filter(Boolean), photos = {};
    var first = img.getAttribute('src').replace(/^.*\/|-small\.jpg$/g, '');
    photos[first] = img;
    return { files: files, photos: photos, now: first, left: [], timer: 0 };
  });
  function change(i) {
    var place = places[i];
    function others(file) { return file !== place.now; }
    if (i === lit) return;
    if (!place.left.length) place.left = place.files.filter(others);
    if (!place.left.length) return;
    var file = place.left.splice(Math.floor(Math.random() * place.left.length), 1)[0];
    var photo = place.photos[file];
    if (!photo) {
      photo = place.photos[file] = new Image(600, 800);
      photo.alt = '';
      photo.src = '/assets/photos/' + file + '-small.jpg';
    }
    photo.decode().then(function () {
      if (i === lit || photo === views[i]) return;
      views[i].replaceWith(photo);
      views[i] = photo;
      place.now = file;
    }, function () { delete place.photos[file]; });
  }

  function light(i) {
    clearTimeout(wait);
    if (i === lit) return;
    clearTimeout(places[lit].timer);
    places[lit].timer = setTimeout(change, 1000, lit);
    [names, views].forEach(function (all) {
      all[lit].classList.remove('on');
      all[i].classList.add('on');
    });
    lit = i;
    link();
  }
  function link() { view.href = names[lit].querySelector('a').href; }
  function go(by) { light((lit + by + names.length) % names.length); }
  function next() {
    clearTimeout(wait);
    if (held) return;
    if (box.classList.contains('playing') && views[(lit + 1) % names.length].complete) go(1);
    else wait = setTimeout(next, 300);
  }
  function run() {
    box.classList.toggle('playing', visible && !paused && !held && !document.hidden);
    box.classList.toggle('held', held);
  }
  box.addEventListener('animationend', function (event) {
    if (event.target.matches('.line')) next();
  });
  new IntersectionObserver(function (entries) {
    visible = entries[entries.length - 1].isIntersecting;
    run();
  }, { threshold: .5 }).observe(view);
  document.addEventListener('visibilitychange', run);

  button.type = 'button';
  button.className = 'disc';
  view.after(button);
  function label() {
    button.innerHTML = playIcon(paused);
    button.setAttribute('aria-label', (paused ? 'Play' : 'Pause') + ' the slideshow of places');
  }
  button.addEventListener('click', function () {
    paused = !paused;
    label();
    run();
  });

  // Pointing at a name, or reaching it with the keyboard, shows its place and keeps it
  // until the pointer or the keyboard leaves. A name that scrolls under a resting mouse
  // doesn't count.
  function hold(target) {
    var name = target.closest('.cities li');
    if (!name) return;
    held = true;
    light(names.indexOf(name));
    run();
  }
  function release() {
    held = !!list.querySelector('a:focus-visible');
    run();
  }
  var mouse = null, moved = false;
  addEventListener('pointermove', function (event) {
    if (event.pointerType !== 'mouse') return;
    moved = !!mouse && Math.abs(event.clientX - mouse.x) + Math.abs(event.clientY - mouse.y) > 2;
    if (moved || !mouse) mouse = { x: event.clientX, y: event.clientY };
  }, true);
  list.addEventListener('pointermove', function (event) {
    if (event.pointerType === 'mouse' && moved) hold(event.target);
  });
  list.addEventListener('pointerleave', release);
  list.addEventListener('focusin', function (event) {
    if (event.target.matches(':focus-visible')) hold(event.target);
  });
  list.addEventListener('focusout', function () { setTimeout(release); });

  // A swipe on the photo goes to the place before or after. It doesn't open the photo.
  var start = null, swiped = false;
  view.addEventListener('pointerdown', function (event) {
    start = event.isPrimary ? event.clientX : null;
    swiped = false;
  });
  view.addEventListener('pointerup', function (event) {
    if (start === null || !event.isPrimary) return;
    var by = event.clientX - start;
    start = null;
    swiped = Math.abs(by) > 40;
    if (swiped) go(by < 0 ? 1 : -1);
  });
  view.addEventListener('pointercancel', function () { start = null; });
  view.addEventListener('click', function (event) {
    if (swiped) event.preventDefault();
    swiped = false;
  });
  label();
  link();
})();

// Tags that filter a page. The filled box behind the current one slides over to the next.
function chooser(nav) {
  var links = Array.from(nav.querySelectorAll('.tags a'));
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
  return function (tag, tapped) {
    var from = current().getBoundingClientRect();
    links.forEach(function (link) {
      if (link.dataset.tag === tag) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    if (tapped && !matchMedia('(prefers-reduced-motion: reduce)').matches && box.animate) slide(from);
  };
}

// Home page: filter the writing list in place. Without JavaScript the same
// links open the tag pages. The address says which tag is chosen, such as
// /?tag=football#writing, so that Back from a post, or a reload, finds the same list.
(function () {
  var writing = document.querySelector('[data-filter]');
  if (!writing) return;
  var links = Array.from(writing.querySelectorAll('.tags a'));
  var choose = chooser(writing.querySelector('nav'));
  function show(tag, tapped) {
    choose(tag, tapped);
    titles(tag, tapped);
  }
  function asked() { // the tag in the address, if there is such a tag
    var tag = new URLSearchParams(location.search).get('tag') || '';
    return links.some(function (link) { return link.dataset.tag === tag; }) ? tag : '';
  }

  writing.addEventListener('click', function (event) {
    var link = event.target.closest('.tags a');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    var clear = link.hasAttribute('aria-current') || link.dataset.tag === '';
    var tag = clear ? '' : link.dataset.tag;
    // First, so that Back returns to where the page was before it moves
    history.pushState(null, '', clear ? '/' : '/?tag=' + encodeURIComponent(tag) + '#writing');
    show(tag, true);
  });
  addEventListener('popstate', function () { show(asked()); });
  if (asked()) show(asked());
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

// Photos page: tapping a place in the list, on top or on laptops on the left, fades out what's
// shown and fades in its photos, one after another. Without JavaScript the same links lead
// down the page, and the address always matches what is shown.
(function () {
  var nav = document.querySelector('.places');
  if (!nav) return;
  var album = nav.parentNode, content = nav.nextElementSibling, places = Array.from(document.querySelectorAll('.place'));
  var names = places.map(function (place) { return place.id; });
  var choose = chooser(nav), going = '', leaving = null, turn = 0;

  function asked() { // the place in the address, if any
    var name = location.hash.slice(1);
    return names.indexOf(name) >= 0 ? name : '';
  }
  function apply(name) {
    if (leaving) leaving.cancel();
    leaving = null;
    going = name;
    album.style.minHeight = '';
    places.forEach(function (place, i) {
      place.hidden = name !== '' && names[i] !== name;
      // The chosen tag already says the name. Screen readers still get it as a heading.
      place.querySelector('h2').classList.toggle('unseen', name !== '');
    });
  }
  function onScreen(el) {
    var box = el.getBoundingClientRect();
    return box.width > 0 && box.bottom > 0 && box.top < innerHeight;
  }
  function show(name) {
    if (name === going) return;
    going = name;
    var now = ++turn;
    choose(name, true);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !album.animate) return finish();
    var next = places.filter(function (place, i) { return !name || names[i] === name; });
    // Fetch the first new photos while the old ones leave
    var first = Array.from(next[0].querySelectorAll('.shots img')).slice(0, 4);
    first.forEach(function (image) { image.loading = 'eager'; });
    if (!leaving) leaving = content.animate({ opacity: [1, 0] }, { duration: 220, easing: 'ease-out', fill: 'forwards' });
    var ready = Promise.all(first.slice(0, 2).map(function (image) { return image.decode().catch(function () {}); }));
    var late = new Promise(function (done) { setTimeout(done, 1200); });
    Promise.all([new Promise(function (done) { setTimeout(done, 240); }), Promise.race([ready, late])]).then(function () {
      if (now === turn) finish();
    });

    function finish() {
      var y = scrollY, look = getComputedStyle(nav);
      // Beside the photos the list may be stuck to the top of the screen, far down the
      // page. It stays there, and the page goes back to where the photos start.
      if (look.position === 'sticky') y = Math.min(y, Math.max(0, y + album.getBoundingClientRect().top - parseFloat(look.top)));
      apply(name);
      // Keep the page long enough that the list doesn't move under the finger
      var missing = y + innerHeight - document.body.getBoundingClientRect().height;
      if (missing > 0) album.style.minHeight = album.offsetHeight + missing + 'px';
      // (and again, because of the margins around it)
      missing = y + innerHeight - document.documentElement.scrollHeight;
      if (missing > 0) album.style.minHeight = album.offsetHeight + missing + 'px';
      scrollTo(0, y);
      if (!album.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      Array.from(content.querySelectorAll('.place h2, .shots .row > *, .rights')).filter(onScreen).forEach(function (el, n) {
        el.animate({ opacity: [0, 1] }, { delay: Math.min(50 * n, 400), duration: 400, easing: 'ease-out', fill: 'backwards' });
      });
    }
  }
  function sync() { // without animation: on arrival and on Back
    turn++;
    var name = asked();
    choose(name);
    apply(name);
  }

  nav.addEventListener('click', function (event) {
    var link = event.target.closest('.tags a');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    var clear = link.hasAttribute('aria-current') || link.dataset.tag === '';
    var name = clear ? '' : link.dataset.tag;
    if (name === asked()) return;
    history.pushState(null, '', clear ? location.pathname : link.getAttribute('href'));
    show(name);
  });
  addEventListener('popstate', function () {
    // Closing a photo is a step back too, with the same place in the address
    if (asked() !== going) sync();
  });
  // Or the browser scrolls past the list of places to the one in the address
  places.forEach(function (place) { place.removeAttribute('id'); });
  sync();
  // The browser may already have gone down to the place in the address
  if (going && performance.getEntriesByType('navigation')[0].type === 'navigate') scrollTo(0, 0);
})();

// Photos can't be saved with a right click, a long press or by dragging them. This
// only stops casual copying. site.css does the same for the long press on iPhones.
['contextmenu', 'dragstart'].forEach(function (name) {
  document.addEventListener(name, function (event) {
    if (event.target.closest && event.target.closest('.shots, .view, .viewer.photo')) event.preventDefault();
  });
});

// Images: tap one to see it whole on a plain page, then tap or pinch to zoom in and drag to move.
// On the photos page a swipe, an arrow key or a button goes on to the next photo.
(function () {
  var images = document.querySelectorAll('article img, .shots img');
  if (!images.length || !window.HTMLDialogElement || !window.PointerEvent) return;

  var viewer = document.createElement('dialog');
  viewer.className = 'viewer';
  viewer.tabIndex = -1;
  viewer.innerHTML =
    '<div class="stage"><img alt="" draggable="false"></div>' +
    '<button class="disc close" type="button" aria-label="Close"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke-width="2"/></svg></button>' +
    '<button class="zoom-toggle" type="button"><svg viewBox="0 0 12 12" aria-hidden="true"><path stroke-width="2"/></svg><span></span></button>';
  var photos = Array.from(document.querySelectorAll('.shots img'));
  var where, before, after;
  if (photos.length) {
    viewer.insertAdjacentHTML('beforeend',
      '<p class="where" aria-live="polite"></p>' +
      '<button class="disc step before" type="button" aria-label="Previous photo"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M8 1L3 6l5 5" stroke-width="2"/></svg></button>' +
      '<button class="disc step after" type="button" aria-label="Next photo"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 1l5 5-5 5" stroke-width="2"/></svg></button>');
    where = viewer.querySelector('.where');
    before = viewer.querySelector('.before');
    after = viewer.querySelector('.after');
    before.addEventListener('click', function () { step(-1); });
    after.addEventListener('click', function () { step(1); });
  }
  document.body.append(viewer);
  var stage = viewer.querySelector('.stage');
  var large = viewer.querySelector('img');
  var toggle = viewer.querySelector('.zoom-toggle');

  var source, focus;      // the image in the post, and the point tapped on it (0 to 1)
  var width, height;      // size when the whole image fits
  var scale, x, y;        // zoom, and distance of the image's centre from the middle of the screen
  var pointers = new Map(), moved, pinch;
  var pulled = 0;         // how far a whole photo has been swiped sideways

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

  // The size of the picture shown large. A photo's page has a smaller copy, but
  // its attributes give the size of the large one.
  function full() {
    return source.dataset.full ?
      { width: +source.getAttribute('width'), height: +source.getAttribute('height') } :
      { width: source.naturalWidth, height: source.naturalHeight };
  }

  // Fit the whole image beside the buttons: between them when the screen is
  // tall, and to their left when it is short, such as a phone on its side.
  function fit() {
    var size = full(), ratio = size.width / size.height;
    var short = stage.clientHeight < 500;
    // The buttons beside a photo need room too, where they aren't under it
    var beside = short || source.dataset.full && matchMedia('(hover: hover)').matches;
    width = Math.min(
      Math.max(size.width, source.clientWidth) * 1.5,
      stage.clientWidth - (beside ? 120 : 16),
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
    else zoomAt(Math.min(3.5, Math.max(2, full().width / width)), px, py, true);
  }
  // The photos to go through: only those of the chosen place, if there is one
  function open() {
    return photos.filter(function (photo) { return !photo.closest('.place').hidden; });
  }
  // Show an image. A photo starts as the small copy that the page already has, and
  // the ones on either side of it are fetched, ready for a swipe.
  function show(image) {
    source = image;
    focus = { x: .5, y: .5 };
    var small = image.currentSrc || image.src;
    // A new element each time. One that is given another picture keeps showing the
    // old one until the new one has arrived.
    var fresh = new Image();
    fresh.draggable = false;
    large.replaceWith(fresh);
    large = fresh;
    large.style.background = image.dataset.full ? 'center / 100% 100% url("' + small + '")' : '';
    large.src = image.dataset.full || small;
    large.alt = image.alt;
    viewer.setAttribute('aria-label', image.alt || 'Image');
    viewer.classList.toggle('photo', !!image.dataset.full);
    if (!image.dataset.full) return;
    var near = open(), i = near.indexOf(image);
    where.textContent = image.closest('.shots').dataset.place;
    before.hidden = i === 0;
    after.hidden = i === near.length - 1;
    [near[i + 1], near[i - 1]].forEach(function (photo) { if (photo) new Image().src = photo.dataset.full; });
  }
  function step(by) {
    var near = open(), next = near[near.indexOf(source) + by];
    if (!next) return draw(true);
    // The button just pressed may go away with the last photo
    if (document.activeElement !== viewer) viewer.focus();
    show(next);
    fit();
    large.style.setProperty('--from', 60 * by + 'px');
    large.classList.add('arriving');
  }
  function fromMiddle(event) {
    var box = stage.getBoundingClientRect();
    return { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 };
  }

  stage.addEventListener('pointerdown', function (event) {
    if (event.button) return;
    stage.setPointerCapture(event.pointerId);
    if (!pointers.size) moved = pulled = 0;
    pointers.set(event.pointerId, fromMiddle(event));
    pinch = null;
    // With a second finger it's a pinch, and no swipe or tap until all have left
    if (pointers.size > 1) {
      moved = Infinity;
      if (pulled) { pulled = 0; draw(); }
    }
  });
  stage.addEventListener('pointermove', function (event) {
    var last = pointers.get(event.pointerId);
    if (!last) return;
    var now = fromMiddle(event);
    pointers.set(event.pointerId, now);
    moved += Math.abs(now.x - last.x) + Math.abs(now.y - last.y);
    if (pointers.size === 1) {
      if (moved < 8) return;
      if (source.dataset.full && scale <= 1.01 && moved < Infinity) {
        pulled += now.x - last.x;
        large.classList.remove('smooth', 'arriving');
        large.style.transform = 'translate(' + pulled + 'px,0)';
        return;
      }
      x += now.x - last.x;
      y += now.y - last.y;
      draw();
    } else if (pointers.size === 2) {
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
    var swiped = pulled;
    pulled = 0;
    if (swiped) {
      if (event.type === 'pointerup' && Math.abs(swiped) > 40) step(swiped < 0 ? 1 : -1);
      else draw(true);
      return;
    }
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
    var move = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[event.key];
    if (!move) return;
    event.preventDefault();
    if (source.dataset.full && scale <= 1.01) return move[0] && step(move[0] < 0 ? 1 : -1);
    x += move[0];
    y += move[1];
    draw(true);
  });
  viewer.querySelector('.close').addEventListener('click', function () { viewer.close(); });
  addEventListener('resize', function () { if (viewer.open) fit(); });

  // An open image is a step in the history, so that Back closes it instead of leaving the
  // page. Closing it another way takes that step back. The page stays where it is, because
  // the browser would otherwise return it to where it was when the image was opened.
  function viewing() { return !!(history.state && history.state.viewing); }
  function enter() {
    history.scrollRestoration = 'manual';
    history.pushState({ viewing: true }, '');
  }
  function leave() { if (viewing()) history.back(); }
  addEventListener('popstate', function () {
    if (viewing()) {
      // Forward doesn't open the image again
      if (!viewer.open) history.back();
      return;
    }
    if (viewer.open) viewer.close();
    setTimeout(function () { if (!viewing()) history.scrollRestoration = 'auto'; }, 100);
  });
  // After a reload the image is closed, so its step goes too
  if (viewing()) history.back();

  images.forEach(function (image) {
    if (image.closest('a')) return;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'zoom';
    button.setAttribute('aria-label', 'Enlarge image' + (image.alt ? ': ' + image.alt : ''));
    if (image.dataset.full) {
      button.classList.toggle('across', image.classList.contains('across'));
      button.style.setProperty('--r', image.style.getPropertyValue('--r'));
    }
    image.replaceWith(button);
    button.append(image);

    function measure() {
      if (image.naturalWidth) button.style.setProperty('--ratio', image.naturalWidth / image.naturalHeight);
    }
    image.addEventListener('load', measure);
    measure();

    button.addEventListener('click', function (event) {
      if (!image.naturalWidth && !image.dataset.full) return;
      var box = image.getBoundingClientRect();
      var byKeyboard = !event.detail;
      show(image);
      focus = byKeyboard ? { x: .5, y: .5 } : { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
      pointers.clear();
      document.documentElement.classList.add('viewing');
      viewer.showModal();
      // Focus the view itself, so no outline is drawn on a button until Tab is pressed.
      viewer.focus();
      fit();
      enter();
      viewer.addEventListener('close', function () {
        document.documentElement.classList.remove('viewing');
        leave();
        // Turning the phone moves the text, so go back to the image if it has left the screen.
        // On the photos page, go to the last one seen.
        var now = source.getBoundingClientRect();
        if (now.bottom < 0 || now.top > innerHeight) source.scrollIntoView({ block: 'center' });
        if (byKeyboard) source.parentNode.focus({ preventScroll: true });
      }, { once: true });
    });
  });
})();
