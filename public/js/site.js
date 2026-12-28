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
  if (!writing) return;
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
  var refs = document.querySelectorAll('article a.footnote');
  if (!refs.length) return;
  var wide = matchMedia('(min-width: 1260px)');
  var buttons = [];

  refs.forEach(function (ref, i) {
    var text = document.getElementById(decodeURIComponent(ref.hash.slice(1))).querySelector('p').cloneNode(true);
    text.querySelectorAll('.reversefootnote').forEach(function (back) { back.remove(); });

    var note = document.createElement('span');
    note.className = 'note';
    note.id = 'note-' + (i + 1);
    note.innerHTML = '<b>' + (i + 1) + '</b>' + text.innerHTML.trim();

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'note-ref';
    button.textContent = i + 1;
    button.setAttribute('aria-label', 'Note ' + (i + 1));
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
