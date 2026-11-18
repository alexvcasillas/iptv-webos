// Entry: device probe on load, then probe groups picked with the remote.
(function () {
  var KEY = { LEFT: 37, RIGHT: 39, OK: 13, BACK: 461, ONE: 49, TWO: 50, THREE: 51 };
  var buttons = Array.prototype.slice.call(document.querySelectorAll('.btn'));
  var focus = 0;

  function paint() {
    buttons.forEach(function (b, i) { b.classList.toggle('focus', i === focus); });
  }

  // Yes/no question answered on the remote: OK = yes, Back = no.
  var pendingAnswer = null;
  SPIKE.ask = function (question, timeoutMs) {
    SPIKE.log(question + '   [OK = yes · BACK = no]', 'ask');
    var ov = document.getElementById('ask');
    ov.textContent = question + '\nOK = yes · BACK = no';
    ov.style.display = 'block';
    return new Promise(function (resolve) {
      var t = setTimeout(function () { ov.style.display = 'none'; pendingAnswer = null; resolve('no_answer'); }, timeoutMs || 20000);
      pendingAnswer = function (a) { clearTimeout(t); ov.style.display = 'none'; pendingAnswer = null; resolve(a); };
    });
  };

  function ensureCatalog() {
    return SPIKE.catalog ? Promise.resolve(SPIKE.catalog) : SPIKE.probeCatalog();
  }

  var groups = {
    catalog: function () { return SPIKE.probeCatalog(); },
    vod: function () { return ensureCatalog().then(function (c) { return SPIKE.probeVod(SPIKE.safe(c.vod, c.vodCategories), SPIKE.safe(c.series, c.seriesCategories)); }); },
    live: function () { return ensureCatalog().then(function (c) { return SPIKE.probeLive(SPIKE.safe(c.live, c.liveCategories), c.liveCategories); }); },
  };

  function run(name) {
    if (SPIKE.busy) return;
    SPIKE.busy = true;
    SPIKE.status('running: ' + name);
    groups[name]()
      .catch(function (e) { return SPIKE.report(name + '.fatal', { error: SPIKE.mask(e && e.stack || e) }); })
      .then(function () { SPIKE.busy = false; SPIKE.status('done: ' + name); });
  }

  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    if (pendingAnswer && (k === KEY.OK || k === KEY.BACK)) {
      e.preventDefault();
      pendingAnswer(k === KEY.OK ? 'yes' : 'no');
      return;
    }
    if (k === KEY.LEFT) focus = Math.max(0, focus - 1);
    else if (k === KEY.RIGHT) focus = Math.min(buttons.length - 1, focus + 1);
    else if (k === KEY.OK) run(buttons[focus].getAttribute('data-group'));
    else if (k >= KEY.ONE && k <= KEY.THREE) { focus = k - KEY.ONE; run(buttons[focus].getAttribute('data-group')); }
    else if (k === KEY.BACK && !SPIKE.busy && window.close) window.close();
    paint();
  });

  window.addEventListener('error', function (e) {
    SPIKE.report('window.error', { error: e.message + ' @' + e.filename + ':' + e.lineno });
  });

  paint();
  SPIKE.loadConfig()
    .then(function () { SPIKE.status('ready'); return SPIKE.probeDevice(); })
    .catch(function (e) { SPIKE.status('config error'); SPIKE.log('config.local.json: ' + e.message, 'err'); });
})();
