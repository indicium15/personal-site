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

// Lists of titles: the title being read lights up, with its picture. This only
// changes classes. Nothing is ever moved or resized, so scrolling stays with
// the browser and can't stutter.
var titles = (function () {
  var list = document.querySelector('.scroll');
  if (!list) return;
  var rows = Array.from(list.querySelectorAll('.titles li'));
  var lit = -1, timer;
  var stops = [], reach = 0, extra = 0, end = 0, screen = 0, width = 0;
  var pointed = false;  // a title is lit by the mouse or keyboard, not by scrolling
  var held = null;      // the scroll position at which a filter lit its first title
  var stopped = matchMedia('(prefers-reduced-motion: reduce)').matches; // the visitor doesn't want clips to play

  // A clip plays only while its title is lit
  function play(video) {
    if (!stopped) video.play().catch(function () {});
  }
  list.querySelectorAll('video').forEach(function (video) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'disc';
    video.closest('.picture').append(button);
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

  function light(i) {
    if (i === lit) return;
    if (lit >= 0) {
      rows[lit].classList.remove('lit');
      var old = rows[lit].querySelector('video');
      if (old) old.pause();
    }
    lit = i;
    rows[i].classList.add('lit');
    clearTimeout(timer);
    var video = rows[i].querySelector('video');
    // Wait a moment, so a quick flick doesn't start every clip on its way
    if (video) timer = setTimeout(function () { play(video); }, 150);
  }

  // Positions are read here only, never while scrolling
  function measure() {
    screen = innerHeight;
    reach = screen * .4;
    stops = [];
    rows.forEach(function (row, i) {
      if (row.hidden) return;
      var box = row.getBoundingClientRect();
      stops.push({ i: i, top: box.top + scrollY, bottom: box.bottom + scrollY });
    });
    end = Math.max(0, document.documentElement.scrollHeight - screen);
    extra = Math.max(0, stops[stops.length - 1].top + 1 - end - reach);
  }

  // The title being read is the one a little above the middle of the screen.
  // Over the last screen of the page the place is lower, so that the last title has its turn.
  function pick() {
    var y = Math.max(0, scrollY);
    var line = y + reach + extra * Math.max(0, 1 - Math.max(0, end - y) / (Math.min(end, screen) || 1));
    var stop = stops.find(function (stop) { return stop.bottom > line; }) || stops[stops.length - 1];
    return stop.i;
  }

  function update() {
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
    // A phone's address bar changes the height while scrolling. Ignore that.
    if (innerWidth === width) return;
    width = innerWidth;
    layout();
  });
  addEventListener('load', layout);
  if (document.fonts) document.fonts.ready.then(layout);

  // Pointing at a title or reaching it with the keyboard lights it too. Titles
  // passing under a resting mouse don't count.
  var mouse = '';
  list.addEventListener('pointermove', function (event) {
    var at = event.clientX + ' ' + event.clientY;
    if (event.pointerType !== 'mouse' || at === mouse) return;
    mouse = at;
    var row = event.target.closest('.titles li');
    if (!row) return;
    pointed = true;
    light(rows.indexOf(row));
  });
  list.addEventListener('focusin', function (event) {
    if (!event.target.matches('.title:focus-visible')) return;
    pointed = true;
    light(rows.indexOf(event.target.parentNode));
  });

  width = innerWidth;
  layout();
  list.classList.add('reading');

  // Show only the posts with a tag, or all of them, and light the newest
  return function (tag, tapped) {
    var y = scrollY;
    var parts = rows.filter(function (row) { return row.dataset.tags !== undefined; });
    parts.forEach(function (row) { row.hidden = tag !== '' && row.dataset.tags.split('|').indexOf(tag) === -1; });
    // Keep the page long enough that the tags don't move under the finger
    list.style.minHeight = '';
    var missing = y + innerHeight - document.documentElement.scrollHeight;
    if (tapped && missing > 0) list.style.minHeight = list.offsetHeight + missing + 'px';
    if (tapped) scrollTo(0, y);
    pointed = false;
    held = tapped ? y : null;
    measure();
    light(tapped ? rows.indexOf(parts.find(function (row) { return !row.hidden; })) : pick());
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

  function show(tag, tapped) {
    links.forEach(function (link) {
      if (link.dataset.tag === tag) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    titles(tag, tapped);
  }

  writing.addEventListener('click', function (event) {
    var link = event.target.closest('.tags a');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    var clear = link.hasAttribute('aria-current') || link.dataset.tag === '';
    var tag = clear ? '' : link.dataset.tag;
    show(tag, true);
    history.pushState({ tag: tag }, '', clear ? '/' : link.getAttribute('href'));
  });
  addEventListener('popstate', function (event) {
    show(event.state && event.state.tag || '');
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

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'note-ref';
    button.textContent = number;
    button.setAttribute('aria-label', 'Note ' + number);
    button.setAttribute('aria-controls', note.id);
    button.addEventListener('click', function () {
      note.classList.toggle('open');
      button.classList.toggle('open');
      label();
    });

    ref.parentNode.after(note);
    ref.replaceWith(button);
    buttons.push(button);
  });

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
