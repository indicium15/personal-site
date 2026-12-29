// The expected goals pitch in the 2022 URECA post. Its drawing is in _includes/xg-pitch.html.
// Positions are in metres: x is the distance from the goal line, y runs across
// the pitch from the left, and the middle of the goal is at x 0, y 34.
(function () {
  var figure = document.querySelector('.xg');
  if (!figure) return;
  var pitch = figure.querySelector('.xg-pitch');
  var svg = pitch.querySelector('svg');
  var line = pitch.querySelector('.xg-line');
  var shot = pitch.querySelector('.xg-shot');
  var value = figure.querySelector('.xg-value b');
  var label = figure.querySelector('.xg-value span');
  var view = svg.viewBox.baseVal;
  var still = matchMedia('(prefers-reduced-motion: reduce)');
  var at = { x: 12, y: 28 };
  var frame = 0;

  // The model from the paper, with the coefficients listed in the post.
  // Its angle is worked out from the squared distances, as it was in the original.
  function expectedGoals(x, y) {
    var distance = Math.hypot(x, y - 34);
    var angle = Math.atan2(Math.pow(y - 34, 2), Math.pow(x, 2)) * 180 / Math.PI;
    return 1 / (1 + Math.exp(-(0.2204 - 0.0281 * x - 0.0062 * y - 0.0998 * distance - 0.0081 * angle)));
  }

  function show(x, y) {
    at = { x: Math.max(0, Math.min(52.5, x)), y: Math.max(0, Math.min(68, y)) };
    var chance = expectedGoals(at.x, at.y) * 100;
    var percent = chance < 0.1 ? '<0.1%' : chance.toFixed(1) + '%';
    var from = 'from ' + Math.round(Math.hypot(at.x, at.y - 34)) + ' m out';
    value.textContent = percent;
    label.textContent = 'chance of a goal ' + from;
    line.setAttribute('d', 'M' + at.y + ' ' + at.x + 'L34 0');
    shot.style.left = (at.y - view.x) / view.width * 100 + '%';
    shot.style.top = (at.x - view.y) / view.height * 100 + '%';
    shot.setAttribute('aria-valuenow', chance.toFixed(1));
    shot.setAttribute('aria-valuetext', percent + ' ' + from);
  }

  function glide(to) {
    cancelAnimationFrame(frame);
    if (still.matches) return show(to.x, to.y);
    var from = at, start = performance.now();
    (function step() {
      var t = Math.min(1, Math.max(0, (performance.now() - start) / 250));
      var eased = 1 - Math.pow(1 - t, 3);
      show(from.x + (to.x - from.x) * eased, from.y + (to.y - from.y) * eased);
      if (t < 1) frame = requestAnimationFrame(step);
    })();
  }

  function place(event) {
    var box = svg.getBoundingClientRect();
    return {
      x: (event.clientY - box.top) / box.height * view.height + view.y,
      y: (event.clientX - box.left) / box.width * view.width + view.x
    };
  }

  // Only the shot itself is dragged, so a swipe that starts elsewhere on the
  // pitch still scrolls the page.
  var grip = null; // where on the shot it was taken hold of
  shot.addEventListener('pointerdown', function (event) {
    if (event.button || !event.isPrimary) return;
    cancelAnimationFrame(frame);
    var p = place(event);
    grip = { x: at.x - p.x, y: at.y - p.y };
    shot.setPointerCapture(event.pointerId);
  });
  shot.addEventListener('pointermove', function (event) {
    if (!grip || !event.isPrimary) return;
    var p = place(event);
    show(p.x + grip.x, p.y + grip.y);
  });
  shot.addEventListener('lostpointercapture', function () { grip = null; });

  pitch.addEventListener('click', function (event) {
    if (event.target !== shot) glide(place(event));
  });

  shot.addEventListener('keydown', function (event) {
    var step = event.shiftKey ? 5 : 1;
    var move = { ArrowUp: [-step, 0], ArrowDown: [step, 0], ArrowLeft: [0, -step], ArrowRight: [0, step] }[event.key];
    if (!move || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    cancelAnimationFrame(frame);
    show(at.x + move[0], at.y + move[1]);
  });

  show(at.x, at.y);
})();
