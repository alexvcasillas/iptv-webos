// Shared helpers. Written in ES2015 without async/await, object spread or AbortController,
// so it runs on older webOS Chromium engines (webOS 4 = Chromium 53).
var SPIKE = (window.SPIKE = { config: null, catalog: null, busy: false });

SPIKE.log = function (text, cls) {
  var el = document.getElementById('log');
  var d = document.createElement('div');
  d.textContent = SPIKE.mask(text);
  if (cls) d.className = cls;
  el.appendChild(d);
  while (el.childNodes.length > 120) el.removeChild(el.firstChild);
};

SPIKE.status = function (t) {
  document.getElementById('status').textContent = t;
};

// Hide credentials anywhere they might appear (URLs, error messages).
SPIKE.mask = function (s) {
  s = String(s);
  var c = SPIKE.config;
  if (!c) return s;
  if (c.password) s = s.split(c.password).join('***');
  if (c.username) s = s.split(c.username).join('<user>');
  return s;
};

SPIKE.xhr = function (url, opts) {
  opts = opts || {};
  return new Promise(function (resolve, reject) {
    var x = new XMLHttpRequest();
    x.open(opts.method || 'GET', url, true);
    x.timeout = opts.timeout || 60000;
    if (opts.contentType) x.setRequestHeader('Content-Type', opts.contentType);
    x.onload = function () { resolve({ status: x.status, text: x.responseText }); };
    x.onerror = function () { reject(new Error('network error (CORS/mixed content/unreachable?)')); };
    x.ontimeout = function () { reject(new Error('timeout after ' + x.timeout + 'ms')); };
    x.send(opts.body || null);
  });
};

SPIKE.loadConfig = function () {
  return SPIKE.xhr('config.local.json', { timeout: 5000 }).then(function (r) {
    var c = JSON.parse(r.text);
    c.server = c.server.replace(/\/+$/, '');
    c.resultsUrl = (c.resultsUrl || '').replace(/\/+$/, '');
    SPIKE.config = c;
    return c;
  });
};

SPIKE.api = function (action, params) {
  var c = SPIKE.config;
  var url = c.server + '/player_api.php?username=' + encodeURIComponent(c.username) +
    '&password=' + encodeURIComponent(c.password);
  if (action) url += '&action=' + action;
  if (params) Object.keys(params).forEach(function (k) { url += '&' + k + '=' + encodeURIComponent(params[k]); });
  return url;
};

SPIKE.streamUrl = function (kind, id, ext) {
  var c = SPIKE.config;
  return c.server + '/' + kind + '/' + encodeURIComponent(c.username) + '/' + encodeURIComponent(c.password) + '/' + id + '.' + ext;
};

// report(probe, data): on screen + POST to the Mac. Never throws.
SPIKE.report = function (probe, data) {
  var json = SPIKE.mask(JSON.stringify({ probe: probe, ts: new Date().toISOString(), data: data }));
  var failed = data && (data.error || data.result === 'error' || data.result === 'stalled');
  SPIKE.log(probe + ' ' + json.slice(json.indexOf('"data":') + 7, 600), failed ? 'err' : 'ok');
  if (!SPIKE.config || !SPIKE.config.resultsUrl) return Promise.resolve();
  // text/plain avoids a CORS preflight.
  return SPIKE.xhr(SPIKE.config.resultsUrl + '/result', {
    method: 'POST', body: json, contentType: 'text/plain', timeout: 5000,
  }).catch(function (e) { SPIKE.log('results server POST failed: ' + e.message, 'err'); });
};

// Adult content filter: provider flag + category names.
SPIKE.ADULT = /adult|xxx|\+18|18\+|porn|erotic|for adults/i;
SPIKE.safe = function (items, categories) {
  var bad = {};
  (categories || []).forEach(function (c) { if (SPIKE.ADULT.test(c.category_name || '')) bad[c.category_id] = 1; });
  return (items || []).filter(function (x) {
    return String(x.is_adult) !== '1' && !bad[x.category_id] && !SPIKE.ADULT.test(x.name || '') && !/^\[[^\]]*\.(com|net)\]/i.test(x.name || '');
  });
};

SPIKE.now = function () { return performance.now(); };
SPIKE.round = function (n) { return Math.round(n); };

// Sequentially run fn over items (promise chain).
SPIKE.each = function (items, fn) {
  return items.reduce(function (p, item, i) {
    return p.then(function () { return fn(item, i); });
  }, Promise.resolve());
};
