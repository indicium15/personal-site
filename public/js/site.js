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
  var rows = Array.from(writing.querySelectorAll('.posts li'));

  function show(tag) {
    var year = '';
    rows.forEach(function (row) {
      row.hidden = tag !== '' && row.dataset.tags.split('|').indexOf(tag) === -1;
      if (row.hidden) return;
      row.firstElementChild.textContent = row.dataset.year === year ? '' : row.dataset.year;
      year = row.dataset.year;
    });
    links.forEach(function (link) {
      if (link.dataset.tag === tag) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  }

  writing.addEventListener('click', function (event) {
    var link = event.target.closest('.tags a');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    var clear = link.hasAttribute('aria-current') || link.dataset.tag === '';
    var tag = clear ? '' : link.dataset.tag;
    show(tag);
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

// Videos: a small play and pause button. Tapping the video does the same.
(function () {
  var icons = { play: 'M3 1l8 5-8 5z', pause: 'M2 1h2v10H2zM8 1h2v10H8z' };
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.querySelectorAll('article video').forEach(function (video) {
    var name = video.getAttribute('aria-label');
    var box = document.createElement('span');
    box.className = 'video';
    box.style.cssText = video.style.cssText;
    video.removeAttribute('style');
    video.replaceWith(box);

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'disc';
    box.append(video, button);

    function label() {
      var action = video.paused ? 'play' : 'pause';
      button.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="' + icons[action] + '"/></svg>';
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

// Images: tap one to enlarge it, then tap again, press Escape or use the button to close it.
(function () {
  var images = document.querySelectorAll('article img');
  if (!images.length || !window.HTMLDialogElement) return;

  var viewer = document.createElement('dialog');
  viewer.className = 'viewer';
  viewer.innerHTML = '<button class="disc" type="button" aria-label="Close"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke-width="2"/></svg></button><img alt="">';
  var large = viewer.querySelector('img');
  viewer.addEventListener('click', function () { viewer.close(); });
  document.body.append(viewer);

  // As large as the window allows. Narrow windows get up to two and a half
  // screens of width, because charts are unreadable at the width of a phone.
  function open(image, event) {
    var ratio = image.naturalWidth / image.naturalHeight;
    if (!ratio) return;
    var narrow = innerWidth < 700;
    var width = Math.min(
      Math.max(image.naturalWidth, image.clientWidth * 1.5),
      narrow ? innerWidth * 2.5 : innerWidth - 32,
      (innerHeight - 32) * ratio
    );
    large.src = image.currentSrc || image.src;
    large.alt = image.alt;
    // Tall images grow too, and scroll.
    if (!narrow) width = Math.max(width, Math.min(image.clientWidth * 1.5, innerWidth - 32));
    large.style.width = width + 'px';
    viewer.setAttribute('aria-label', image.alt || 'Image');

    // Show the part that was tapped, or the middle when opened by keyboard.
    var box = image.getBoundingClientRect();
    var x = event.detail ? (event.clientX - box.left) / box.width : .5;
    var y = event.detail ? (event.clientY - box.top) / box.height : 0;
    viewer.showModal();
    viewer.scrollTo(x * width - viewer.clientWidth / 2, y * width / ratio - viewer.clientHeight / 2);
  }

  images.forEach(function (image) {
    if (image.closest('a')) return;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'zoom';
    button.setAttribute('aria-label', 'Enlarge image' + (image.alt ? ': ' + image.alt : ''));
    image.replaceWith(button);
    button.append(image);
    button.addEventListener('click', function (event) { open(image, event); });
  });
})();
