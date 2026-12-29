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

// TRIAL, only on a local copy or a preview. The address chooses how the home page
// scrolls: ?slivers and ?pause both open a picture once the scroll pauses, and
// ?slivers also shows a strip of every closed picture. ?older is what older
// phones get. A small switch at the bottom of the home page goes between them.
var trial = (function () {
  if (!/^localhost$|^127\.|^192\.168\.|\.local$|\.\w+-github-io\.pages\.dev$/.test(location.hostname)) return '';
  var mode = (/[?&](slivers|pause|older)\b/.exec(location.search) || ['', ''])[1];
  if (document.querySelector('[data-filter]')) {
    var bar = document.createElement('nav');
    bar.className = 'trial';
    bar.setAttribute('aria-label', 'Scrolling to try');
    [['slivers', 'Slivers'], ['pause', 'Plain titles'], ['', 'Live now']].forEach(function (one) {
      var link = document.createElement('a');
      link.href = '/' + (one[0] && '?' + one[0]);
      link.textContent = one[1];
      if (one[0] === mode) link.setAttribute('aria-current', 'true');
      bar.append(link);
    });
    document.body.append(bar);
  }
  if (mode === 'slivers' || mode === 'pause') {
    document.documentElement.classList.add('trying', mode);
    // In a short window clips and charts (the PNGs) shrink to fit. Photos are trimmed.
    document.querySelectorAll('.titles .picture :is(video, img[src$=".png"])').forEach(function (media) {
      media.closest('li').style.setProperty('--ratio', media.getAttribute('width') / media.getAttribute('height'));
    });
  }
  return mode;
})();

// Folding pictures: each one opens as its title is reached and closes as the
// next one opens. Safari scrolls ahead of scripts, so a script that moves rows
// while scrolling stutters. Here the whole movement is worked out in advance as
// CSS animations driven by the scroll position, and the browser plays them.
//
// Every row has a natural place, as if all pictures were open, so the page
// never changes height. The title being read is in its natural place. The others
// slide towards it by the height of the closed pictures in between.
var folding = (function () {
  // Safari does this outside the page's own thread from version 26.4, which is
  // also the first with grid-lanes. Older ones would stutter.
  var safari = 'GestureEvent' in window;
  var able = !trial && window.CSS && CSS.supports('animation-timeline: scroll()') &&
    (!safari || CSS.supports('display: grid-lanes')) &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!able) return null;
  var sheet = document.createElement('style');
  document.head.append(sheet);
  var parts = [];   // everything that moves, from top to bottom
  var turns = [];   // the scroll positions between which one picture closes and the next opens
  var moving = [];  // the elements with an animation, and their style at each frame
  var end = 0;
  var tapped = null; // after a tag is tapped: { at, reach, until }, see plan

  function top(el) { // on the page, ignoring the movement
    var y = 0;
    for (; el; el = el.offsetParent) y += el.offsetTop;
    return y;
  }
  // How far a turn has come, from 0 to 1. It starts and stops gently, or every
  // title would change speed at once.
  function done(turn, y) {
    var part = Math.max(0, Math.min(1, (y - turn.from) / (turn.to - turn.from)));
    var ramp = .15, most = 1 / (1 - ramp);
    if (part < ramp) return most * part * part / (2 * ramp);
    if (part > 1 - ramp) return 1 - most * (1 - part) * (1 - part) / (2 * ramp);
    return most * (part - ramp / 2);
  }
  function openness(n, y) { // how far open row n is, from 0 to 1
    if (n > turns.length) return 0;
    return Math.min(n ? done(turns[n - 1], y) : 1, turns[n] ? 1 - done(turns[n], y) : 1);
  }
  // Between two turns a picture is fully open, and the page moves at under half
  // speed, so there is time to look at it. The turns make up for it. Without
  // this the titles would creep backwards during a turn.
  var slower = .55;
  function drift(y) {
    if (!turns.length) return 0;
    var last = turns[0].from * slower / 2; // half as much before the first, for a quick start
    var sum = Math.min(y, turns[0].from) * slower / 2;
    turns.forEach(function (turn) {
      var next = turn.rest * slower / 2;
      if (y > turn.from) sum = last - (last + next) * done(turn, y);
      if (y > turn.to) sum = -next + Math.min(y - turn.to, turn.rest) * slower;
      last = next;
    });
    return sum;
  }
  // Where everything is at scroll position y, relative to its natural place
  function places(y) {
    var anchor = 0;
    turns.forEach(function (turn, n) { if (y > turn.from) anchor = n + 1; });
    var shut = parts.map(function (part) { return part.row < 0 ? 0 : 1 - openness(part.row, y); });
    var at = parts.findIndex(function (part) { return part.row === anchor; });
    var moved = [];
    moved[at] = 0;
    for (var i = at + 1; i < parts.length; i++) moved[i] = moved[i - 1] - shut[i - 1] * parts[i - 1].fold;
    for (i = at - 1; i >= 0; i--) moved[i] = moved[i + 1] + shut[i] * parts[i].fold;
    // The row being read, as a number that slides from one row to the next
    var focus = turns.reduce(function (sum, turn) { return sum + done(turn, y); }, 0);
    var slow = drift(y);
    moved = moved.map(function (place) { return place + slow; });
    // After a tag is tapped the posts are closed, and open as the page scrolls
    // away from there. What is above them, the tags included, isn't affected.
    if (tapped) {
      var away = Math.min(1, Math.abs(y - tapped.at) / tapped.reach);
      var up = 0;
      parts.forEach(function (part, i) {
        moved[i] -= up;
        if (part.row < 0 || part.el.dataset.tags === undefined) return;
        var closed = (1 - shut[i]) * (1 - away);
        shut[i] += closed;
        up += closed * part.fold;
      });
    }
    return { moved: moved, shut: shut, focus: focus };
  }
  // Titles fade with their distance from the one being read, but stay readable
  function brightness(distance) {
    var levels = [1, .84, .76, .72];
    var near = Math.min(3, Math.floor(distance));
    var far = Math.min(3, near + 1);
    return levels[near] + (levels[far] - levels[near]) * (Math.min(3, distance) - near);
  }

  function first(rows) { // the first post among the rows
    return rows.findIndex(function (row) { return row.dataset.tags !== undefined; });
  }

  // Work something out as if the first post never makes way for the next
  function before(rows, work) {
    var all = turns;
    turns = all.slice(0, first(rows));
    var result = work();
    turns = all;
    return result;
  }

  function animate(el, name) {
    el.style.animation = name ? name + ' linear both' : '';
    el.style.animationTimeline = name ? 'scroll(root)' : '';
  }

  return {
    // rows: the visible rows, in order. at: the scroll position at which the
    // posts are closed, after a tag is tapped
    plan: function (rows, screen, at) {
      tapped = null;
      var rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      document.documentElement.classList.add('folding');
      moving.forEach(function (one) { animate(one.el); });
      moving = [];
      parts = [];
      document.querySelectorAll('.site-header, main > :not(.scroll), .scroll > :is(h2, nav), .titles li').forEach(function (el) {
        if (el.hidden) return;
        var row = rows.indexOf(el);
        var picture = row < 0 ? null : el.querySelector('.picture');
        var height = picture ? picture.getBoundingClientRect().height : 0;
        parts.push({ el: el, row: row, picture: picture, height: height, fold: picture ? height + .8 * rem : 0 });
      });
      end = Math.max(1, document.documentElement.scrollHeight - screen);

      // While a picture is open its title is about a quarter down the screen. Half
      // way through its turn it is lower by half its height, but no lower than where
      // it would be with every picture above it closed, or a gap would open above
      // the header. Near the end of the page it is read lower for the same reason,
      // and so that the last title has its turn.
      var folds = rows.map(function (row, n) {
        return parts.find(function (part) { return part.row === n; }).fold;
      });
      var above = 0;
      var below = folds.reduce(function (sum, fold) { return sum + fold; }, 0);
      var middles = rows.map(function (row, n) {
        var place = top(row);
        below -= folds[n];
        var line = Math.max(
          Math.min(screen * .25 + row.offsetHeight / 2, screen * .6, place - above),
          screen - (end + screen - place - below) + Math.min(110, end / 4)
        );
        above += folds[n];
        return place - line;
      }).slice(1);
      turns = middles.map(function (middle, n) {
        var before = middle - (n ? middles[n - 1] : 0);
        var after = (n < middles.length - 1 ? middles[n + 1] : end) - middle;
        // Longer beside a tall picture, so rows never rush against the scroll
        var share = Math.min(.47, Math.max(.34, .8 * Math.max(folds[n], folds[n + 1]) / (before + after)));
        // The last one has nothing to make room for, and may take nearly all of what is left
        var rest = n < middles.length - 1 ? after * share : Math.min(after * .9, folds[n + 1] * .6);
        return { from: middle - before * share, middle: middle, to: middle + rest };
      });
      turns.forEach(function (turn, n) { turn.rest = turns[n + 1] ? turns[n + 1].from - turn.to : 0; });

      var tallest = at === undefined ? 0 : before(rows, function () { return places(at); }).shut.reduce(function (most, shut, i) {
        return parts[i].row < 0 || parts[i].el.dataset.tags === undefined || shut === 1 ? most : Math.max(most, parts[i].fold);
      }, 0);
      if (tallest) {
        tapped = { at: at, reach: Math.max(screen * .2, tallest * .65) };
        // The first picture opens fully before the next turn begins. Later turns
        // make way, until one is far enough on to stay as it was.
        var free = tapped.until = at + tapped.reach;
        turns.forEach(function (turn, n) {
          if (n < first(rows) || turn.from >= free) return;
          var late = free - turn.from;
          turn.from += late;
          turn.middle += late;
          turn.to += late;
          free = turn.to + screen * .05;
          tapped.until = turn.to;
        });
        end = Math.max(end, tapped.until);
      }

      // Between these positions everything moves in a straight line
      var steps = [0];
      turns.forEach(function (turn) {
        [0, .05, .1, .15, .85, .9, .95, 1].forEach(function (part) { steps.push(turn.from + (turn.to - turn.from) * part); });
        steps.push(Math.min(end, turn.to + turn.rest));
      });
      steps.push(end);
      if (tapped) {
        for (var n = -8; n <= 8; n++) steps.push(Math.max(0, Math.min(end, at + tapped.reach * n / 8)));
      }
      steps.sort(function (a, b) { return a - b; });
      steps = steps.filter(function (y, n) { return !n || y > steps[n - 1]; });
      var frames = steps.map(places);
      var rules = [];
      function follow(el, property, value) {
        if (!el) return;
        var values = frames.map(value);
        var name = 'follow-' + rules.length;
        rules.push('@keyframes ' + name + '{' + steps.map(function (y, n) {
          if (n && n < steps.length - 1 && values[n] === values[n - 1] && values[n] === values[n + 1]) return '';
          return (100 * y / end).toFixed(4) + '%{' + property(values[n]) + '}';
        }).join('') + '}');
        animate(el, name);
        moving.push({ el: el, style: function (frame) { return property(value(frame)).split(':'); } });
      }
      function slide(y) { return 'transform:translate3d(0,' + y.toFixed(2) + 'px,0)'; }
      parts.forEach(function (part, i) {
        follow(part.el, slide, function (frame) { return frame.moved[i]; });
        if (!part.picture) return;
        // 2px more than the picture, so rounding never leaves a hairline of it
        follow(part.picture, slide, function (frame) { return -frame.shut[i] * (part.height + 2); });
        follow(part.picture.firstElementChild, slide, function (frame) { return frame.shut[i] * (part.height + 2); });
        follow(part.el.querySelector('.title'), function (level) { return 'opacity:' + level.toFixed(3); },
          function (frame) { return brightness(Math.abs(frame.focus - part.row)); });
      });
      // The line draws itself in the first half of the opening, ahead of the picture
      var halves = [];
      steps.forEach(function (y, n) {
        if (n) halves.push((steps[n - 1] + y) / 2);
        halves.push(y);
      });
      steps = halves;
      frames = steps.map(places);
      parts.forEach(function (part, i) {
        if (part.picture) follow(part.el.querySelector('.line'), function (size) { return 'transform:scaleX(' + size.toFixed(3) + ')'; },
          function (frame) { return Math.min(1, 2 * (1 - frame.shut[i])); });
      });
      sheet.textContent = rules.join('\n');
    },
    // How much further the page must scroll for the posts to open, if it can't
    missing: function () { return tapped ? tapped.until - Math.max(1, document.documentElement.scrollHeight - innerHeight) : 0; },
    // Whether the page has scrolled far enough from a tap for them to be open
    opened: function (y) { return !!tapped && (y >= tapped.until || y <= tapped.at - tapped.reach); },
    // The visible row being read. A phone's address bar changes the length of
    // the scroll, and the browser stretches the animations to match.
    pick: function (y, length) {
      y = y * end / (length || end);
      var n = turns.findIndex(function (turn) { return y < turn.middle; });
      return n < 0 ? turns.length : n;
    },
    // The scroll position at which a row has just opened, with its title about a
    // quarter down the screen. In a short window a tall picture can push the title
    // off it by then, so stop while it still shows.
    open: function (n) {
      if (!n) return 0;
      var i = parts.findIndex(function (part) { return part.row === n; });
      var y = Math.ceil(turns[n - 1].to), natural = top(parts[i].el);
      while (y > turns[n - 1].middle + 1 && natural + places(y).moved[i] - y < 16) y--;
      return y;
    },
    // Where everything is on the screen at scroll position y, and how much of
    // its picture each row hides. The browser itself only knows a frame later.
    // So that it never paints the frame before, everything is also held there briefly.
    at: function (y) {
      var length = document.documentElement.scrollHeight - innerHeight;
      var frame = places(Math.min(end, y * end / (length || end)));
      moving.forEach(function (one) {
        var style = one.style(frame), still = {};
        still[style[0]] = [style[1], style[1]];
        one.el.animate(still, 80);
      });
      return parts.map(function (part, i) {
        return { el: part.el, top: top(part.el) + frame.moved[i] - y, shut: part.picture ? frame.shut[i] * (part.height + 2) : 0 };
      });
    },
    // The scroll position nearest y that puts something at a height on the
    // screen. With rows, while the first post is still the one being read.
    find: function (el, height, y, rows) {
      var i = parts.findIndex(function (part) { return part.el === el; });
      var natural = top(el), best = y, off = Infinity;
      function look() {
        var to = rows ? end + innerHeight : end;
        function miss(at) { return Math.abs(natural + places(at).moved[i] - at - height); }
        // In steps of 8 first. Nothing moves more than 2px on the screen per pixel
        // scrolled, so only places that come within 16px need a closer look.
        for (var step = 0; step <= to + 8; step += 8) {
          if (miss(step) > 16) continue;
          for (var at = Math.max(0, step - 7); at <= Math.min(to, step + 7); at++) {
            var total = miss(at) + Math.abs(at - y) / 1e4;
            if (total < off) { off = total; best = at; }
          }
        }
        if (off < Infinity) return;
        [0, Math.floor(to)].forEach(function (at) { // out of reach, so as near as possible
          if (miss(at) < off) { off = miss(at); best = at; }
        });
      }
      if (rows) before(rows, look);
      else look();
      return best;
    }
  };
})();

// Browsers without that, such as iOS before 26.4, open and close the pictures
// too, but only once the scroll has come to rest. While scrolling, nothing
// moves. Closed pictures take no space here. To open one, the page is laid out
// anew at once, everything is put back where it was with transforms, and it
// then slides to its new place. A finger can scroll on meanwhile.
var settling = (function () {
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (folding || still || !Element.prototype.animate) return null;
  var root = document.documentElement;
  var timing = { duration: 480, easing: 'cubic-bezier(.25, .1, .2, 1)' };
  var open = null, running = [];
  var rolling = new Map(); // the pictures on their way open or closed, with their animations

  function parts() {
    return Array.from(document.querySelectorAll('.site-header, main > :not(.scroll), .scroll > :is(h2, nav), .titles li'))
      .filter(function (el) { return !el.hidden; });
  }
  function move(el, from, to) {
    running.push(el.animate({ transform: [from, to] }, timing));
  }
  function slide(y) { return 'translate3d(0,' + y + 'px,0)'; }
  function sliver() { // how much of a closed picture shows, in pixels
    return trial === 'slivers' ? .75 * parseFloat(getComputedStyle(root).fontSize) : 0;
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
    // 2px more than the picture, so rounding never leaves a hairline of it
    var steps = [from, to].map(function (part) { return part > 1 ? height - part : height + 2; });
    var animations = [
      picture.animate({ transform: [slide(-steps[0]), slide(-steps[1])] }, timing),
      inner.animate({ transform: [slide(steps[0]), slide(steps[1])] }, timing)
    ];
    if (least) animations.push(inner.querySelector('a').animate({ transform: [from, to].map(function (part) {
      return slide(-.35 * height * Math.min(1, Math.max(0, (height - part) / (height - least))));
    }) }, timing));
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

// Lists of titles: the title being read lights up, with its picture.
var titles = (function () {
  var list = document.querySelector('.scroll');
  if (!list) return;
  var rows = Array.from(list.querySelectorAll('.titles li'));
  var lit = -1, timer;
  var shown = [], stops = [], reach = 0, extra = 0, end = 0, screen = 0, width = 0, cap;
  var pointed = false;  // a title is lit by the mouse or keyboard, not by scrolling
  var held = null;      // the scroll position at which a filter lit its first title
  var base = null;      // where the page was last at rest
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
      stopped = !video.paused;
      if (stopped) return video.pause();
      if (!settling) light(rows.indexOf(video.closest('li')));
      play(video);
    });
    label();
  });

  function light(i) {
    if (i === lit) return;
    // A folded picture has no size on screen, so the browser wouldn't load it in time
    if (folding || settling) rows.slice(Math.max(0, i - 2), i + 5).forEach(function (row) {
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
    if (!folding) shown.forEach(function (row, n) {
      row.classList.toggle('near', Math.abs(n - shown.indexOf(rows[i])) === 1);
    });
    clearTimeout(timer);
    if (settling && settling.open() !== rows[i]) return; // it starts once open
    start(i);
  }
  function start(i) {
    var video = rows[i].querySelector('video');
    // Wait a moment, so a quick flick doesn't start every clip on its way
    if (video) timer = setTimeout(function () { play(video); }, 150);
  }

  function tallest() { // the most height a picture may take, in pixels
    var picture = list.querySelector('.picture :is(img, video)');
    return picture && getComputedStyle(picture).maxHeight;
  }

  // Positions are read here only, never while scrolling
  function measure() {
    screen = innerHeight;
    shown = rows.filter(function (row) { return !row.hidden; });
    if (folding) return folding.plan(shown, screen);
    reach = screen * .4;
    stops = [];
    rows.forEach(function (row, i) {
      if (row.hidden) return;
      // Not getBoundingClientRect, which would follow a row that is still moving
      var top = 0;
      for (var el = row; el; el = el.offsetParent) top += el.offsetTop;
      stops.push({ i: i, top: top, bottom: top + row.offsetHeight });
    });
    // The space around the tags belongs half to the title before it
    stops.forEach(function (stop, n) {
      if (stops[n + 1]) stop.bottom = (stop.bottom + stops[n + 1].top) / 2;
    });
    end = Math.max(0, document.documentElement.scrollHeight - screen);
    extra = Math.max(0, stops[stops.length - 1].top + 1 - end - reach);
  }

  // The title being read is the one a little above the middle of the screen.
  // Over the last screen of the page the place is lower, so that the last title
  // has its turn, and at the top it is higher for the first one.
  function pick() {
    var y = Math.max(0, scrollY);
    if (folding) return rows.indexOf(shown[folding.pick(y, document.documentElement.scrollHeight - innerHeight)]);
    var first = settling ? Math.max(0, reach - stops[0].top - 20) * Math.max(0, 1 - 4 * y / screen) : 0;
    var line = y + reach - first + extra * Math.max(0, 1 - Math.max(0, end - y) / (Math.min(end, screen) || 1));
    var stop = stops.find(function (stop) { return stop.bottom > line; }) || stops[stops.length - 1];
    // Opening a picture changes the length of the page, and with it that place.
    // Reading on must still never lead back to an earlier title, or the reverse,
    // and a short scroll goes no further than the next one.
    var at = settling && base !== null ? shown.indexOf(settling.open()) : -1;
    // With all closed after a tap on a tag, the first post is the next one
    if (settling && base !== null && !settling.open()) at = shown.findIndex(function (row) { return row.dataset.tags !== undefined; }) - 1;
    if (trying && at >= 0) return next(at, stops.indexOf(stop), y);
    if (at < 0 || y === 0 || y === base) return stop.i;
    var far = 1 + Math.floor(Math.abs(y - base) / (screen * .2));
    var n = stops.indexOf(stop);
    return stops[y > base ? Math.min(Math.max(n, at), at + far) : Math.max(Math.min(n, at), at - far, 0)].i;
  }

  // TRIAL: a scroll leads to the very next title in its direction, as long as
  // that is still on the screen, so going a little too far never skips one.
  // More than a screen at once is a flick, and leads to the title where it ends.
  var trying = settling && document.documentElement.classList.contains('trying');
  var pulled = false; // the page is at its top, and was pulled or wheeled further
  function next(at, n, y) {
    if (y === base) return stops[pulled && y === 0 && at > 0 ? at - 1 : at].i;
    if (Math.abs(y - base) > screen) return stops[n].i;
    if (y > base) {
      // Its turn comes early enough that no scroll of half a screen gets past it
      // At the end of the page there is no more to scroll, so it comes at once
      var bottom = y + screen >= document.documentElement.scrollHeight - 2;
      if (n <= at) return stops[at + 1] && (bottom || stops[at + 1].top < y + screen * .55) ? stops[at + 1].i : stops[at].i;
      while (++at < n && stops[at].top < y);
    } else {
      if (n >= at) return stops[at].i;
      while (--at > n && stops[at].top + 60 > y + screen);
    }
    return stops[at].i;
  }

  // Without folding, the lit title opens when the page is at rest: no finger on
  // it and no scrolling for a moment
  var pause = trial ? 180 : 110; // long enough to lift the fingers between two flicks
  var touching = false, rest;
  var closed = false; // a tap on a tag closed the posts, until the page scrolls
  function settle(hold, was) {
    clearTimeout(rest);
    if (touching || closed || scrollY < 0 || !settling) return;
    if (settling.open() === rows[lit]) {
      base = scrollY;
      pulled = false;
      return;
    }
    // The picture opens below its title and could end up off the screen, mostly when
    // going up. The page then moves on to show it, which also leaves room to
    // scroll to the title above. At the top the header stays in view.
    var fit = trying && scrollY > 0 && (pointed || rows[lit] !== shown[0]);
    pulled = false;
    var moved = settling.show(rows[lit], hold || rows[lit], false, was, fit);
    // The page just scrolled by itself to stay in place. That is not a reason to light another.
    held = base = scrollY;
    measure();
    start(lit);
    return moved;
  }
  // Close the posts, unless a project is being read. tags stay where they were.
  function collapse(first, tags, was) {
    clearTimeout(rest);
    var project = settling.open();
    if (project && project.dataset.tags !== undefined) project = null;
    closed = !project;
    light(rows.indexOf(project || first));
    var moved = settling.show(project, tags, false, was);
    held = base = scrollY;
    measure();
    return moved;
  }
  function waitForRest() {
    clearTimeout(rest);
    // Once the posts have opened after a tap, they stay open on the way back
    if (folding) rest = setTimeout(function () {
      if (!folding.opened(scrollY)) return;
      measure();
      folding.at(scrollY);
    }, 250);
    if (settling) rest = setTimeout(function () { settle(); }, pause);
  }
  if (settling) {
    var from = 0; // where the finger came down
    addEventListener('touchstart', function (event) {
      touching = true;
      from = event.touches[0].clientY;
    }, { passive: true });
    ['touchend', 'touchcancel'].forEach(function (name) {
      addEventListener(name, function (event) {
        touching = event.touches.length > 0;
        if (trying && !touching && scrollY <= 0 && base === 0 && event.changedTouches[0].clientY - from > 40) {
          pulled = true;
          light(pick());
        }
        waitForRest();
      }, { passive: true });
    });
    // At the very top there is nothing left to scroll, so turning the wheel leads back to the first title
    addEventListener('wheel', function (event) {
      if (scrollY > 0 || event.deltaY >= 0 || lit === stops[0].i) return;
      if (trying && base === 0) pulled = true;
      light(trying ? pick() : stops[0].i);
      waitForRest();
    }, { passive: true });
  }

  function update() {
    waitForRest();
    var arrived = settling && scrollY <= 0 && held > 0; // the last few pixels to the top count
    if (held !== null && !arrived && Math.abs(scrollY - held) < (settling ? 16 : 40)) return;
    held = null;
    closed = false;
    if (pointed && document.activeElement.matches('.title:focus-visible')) return;
    pointed = false;
    light(pick());
  }
  function layout() {
    measure();
    if (pointed || held !== null) return;
    light(pick());
    if (settling && settling.open() !== rows[lit]) {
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
    // A link to the writing lands in the wrong place when pictures fold on the way
    var arrived = performance.getEntriesByType('navigation')[0];
    if (folding && location.hash === '#writing' && arrived && arrived.type === 'navigate') {
      scrollTo(0, folding.find(document.getElementById('writing'), 16, 0));
    }
  });
  addEventListener('pageshow', function (event) { if (event.persisted) layout(); });
  if (document.fonts) document.fonts.ready.then(layout);

  // Pointing at a title or reaching it with the keyboard lights it too. Titles
  // passing under a resting mouse don't count.
  var mouse = '';
  list.addEventListener('pointermove', function (event) {
    var at = event.clientX + ' ' + event.clientY;
    // Rows that fold would move away from under the pointer, so there it only brightens the title
    if (folding || settling || event.pointerType !== 'mouse' || at === mouse) return;
    mouse = at;
    var row = event.target.closest('.titles li');
    if (!row) return;
    pointed = true;
    light(rows.indexOf(row));
  });
  list.addEventListener('focusin', function (event) {
    if (!event.target.matches('.title:focus-visible')) return;
    if (folding) return scrollTo(0, folding.open(shown.indexOf(event.target.parentNode)));
    pointed = true;
    light(rows.indexOf(event.target.parentNode));
    closed = false;
    settle();
  });

  // Tapping a sliver opens it. Once open, it leads to the post.
  if (trial === 'slivers' && settling) list.addEventListener('click', function (event) {
    var row = event.target.closest('.picture') && event.target.closest('.titles li');
    if (!row || row === settling.open() || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    pointed = true;
    closed = false;
    light(rows.indexOf(row));
    settle();
  });

  width = innerWidth;
  cap = tallest();
  layout();
  list.classList.add('reading');

  // Show only the posts with a tag, or all of them, and light the newest. Without
  // a tag, the posts already shown under Projects stay out.
  var parts = rows.filter(function (row) { return row.dataset.tags !== undefined; });
  function leaves(row, tag) { return tag === '' ? row.dataset.project !== undefined : row.dataset.tags.split('|').indexOf(tag) === -1; }
  function apply(tag, tapped, tops) {
    var y = scrollY;
    var tags = list.querySelector('nav');
    var place = tags.getBoundingClientRect().top;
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
    // Keep the page long enough that the tags don't move under the finger
    list.style.minHeight = '';
    // (twice, because the list's height takes in the space below its last title)
    for (var pass = 0; tapped && pass < 2; pass++) {
      var missing = y + innerHeight - document.documentElement.scrollHeight;
      if (missing > 0) list.style.minHeight = list.offsetHeight + missing + 'px';
    }
    if (tapped) scrollTo(0, y);
    if (folding) {
      measure();
      if (tapped) {
        y = folding.find(tags, place, y, shown);
        folding.plan(shown, screen, y);
        // Enough page to open them by scrolling. A longer page changes the plan a little.
        for (var tries = 0; tries < 9 && folding.missing() > 0; tries++) {
          list.style.minHeight = Math.ceil(list.offsetHeight + folding.missing()) + 'px';
          if (tries === 8) break; // the page now has the length of the last plan
          measure();
          y = folding.find(tags, place, y, shown);
          folding.plan(shown, screen, y);
        }
        scrollTo(0, y);
      }
      return light(pick());
    }
    pointed = false;
    held = tapped ? y : null;
    measure();
    light(tapped ? rows.indexOf(parts.find(function (row) { return !row.hidden; })) : pick());
  }
  if (!folding && !settling) return apply;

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
  function shutBy(row) { // how much of its picture a row hides now
    var line = row.querySelector('.line'), picture = row.querySelector('.picture');
    return line.offsetTop + line.offsetHeight + row.getBoundingClientRect().top - picture.getBoundingClientRect().top;
  }
  function finish(tag) {
    wait = 0;
    var tops = new Map(), shut = new Map();
    var all = document.querySelectorAll('.site-header, main > :not(.scroll), .scroll > :is(h2, nav), .titles li');
    all.forEach(function (el) {
      if (el.hidden) return;
      tops.set(el, el.getBoundingClientRect().top);
      if (folding && el.matches('.titles li')) shut.set(el, shutBy(el));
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
    var now = folding ? folding.at(scrollY) : Array.from(all).filter(function (el) { return !el.hidden; }).map(function (el) {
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
      if (!shut.has(el)) return;
      var picture = el.querySelector('.picture');
      var more = shut.get(el) - part.shut; // roll its picture from how open it was
      glide(picture, -more);
      glide(picture.firstElementChild, more);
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
    if (tapped && (folding || settling)) slide(from);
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
