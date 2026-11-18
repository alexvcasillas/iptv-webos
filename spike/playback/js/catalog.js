// Catalog probe: API reachability, list sizes, fetch/parse timing, posters.
(function () {
  var LISTS = ['get_vod_categories', 'get_vod_streams', 'get_series_categories', 'get_series', 'get_live_categories', 'get_live_streams'];

  function fetchList(action) {
    var t0 = SPIKE.now();
    return SPIKE.xhr(SPIKE.api(action), { timeout: 60000 }).then(function (r) {
      var t1 = SPIKE.now();
      var parsed;
      try { parsed = JSON.parse(r.text); } catch (e) {
        return SPIKE.report('catalog.' + action, { error: 'parse failed: ' + e.message, status: r.status, head: r.text.slice(0, 200) }).then(function () { return []; });
      }
      var t2 = SPIKE.now();
      var arr = Array.isArray(parsed) ? parsed : [];
      return SPIKE.report('catalog.' + action, {
        status: r.status,
        ms_fetch: SPIKE.round(t1 - t0),
        bytes: r.text.length,
        ms_parse: SPIKE.round(t2 - t1),
        count: arr.length,
        sample_keys: arr[0] ? Object.keys(arr[0]) : [],
        sample: arr[0] || parsed,
      }).then(function () { return arr; });
    }).catch(function (e) {
      return SPIKE.report('catalog.' + action, { error: e.message, ms: SPIKE.round(SPIKE.now() - t0) }).then(function () { return []; });
    });
  }

  function loadImage(url) {
    return new Promise(function (resolve) {
      var img = new Image();
      var t0 = SPIKE.now();
      var t = setTimeout(function () { resolve({ ok: false, why: 'timeout' }); }, 10000);
      img.onload = function () { clearTimeout(t); resolve({ ok: true, ms: SPIKE.now() - t0, w: img.naturalWidth, h: img.naturalHeight }); };
      img.onerror = function () { clearTimeout(t); resolve({ ok: false, why: 'error' }); };
      img.src = url;
    });
  }

  function hostOf(u) { var m = /^[a-z]+:\/\/([^/:]+)/i.exec(u || ''); return m ? m[1] : '?'; }

  function probePosters(vod, series) {
    var urls = vod.map(function (v) { return v.stream_icon; }).filter(Boolean).slice(0, 10)
      .concat(series.map(function (s) { return s.cover; }).filter(Boolean).slice(0, 10));
    return Promise.all(urls.map(loadImage)).then(function (res) {
      var ms = res.filter(function (r) { return r.ok; }).map(function (r) { return r.ms; }).sort(function (a, b) { return a - b; });
      var hosts = {};
      urls.forEach(function (u) { var h = hostOf(u); hosts[h] = (hosts[h] || 0) + 1; });
      var schemes = {};
      urls.forEach(function (u) { var s = (u.split(':')[0] || '?'); schemes[s] = (schemes[s] || 0) + 1; });
      return SPIKE.report('catalog.posters', {
        tried: urls.length,
        loaded: ms.length,
        failed: urls.length - ms.length,
        median_ms: ms.length ? SPIKE.round(ms[Math.floor(ms.length / 2)]) : null,
        sizes: res.filter(function (r) { return r.ok; }).slice(0, 5).map(function (r) { return r.w + 'x' + r.h; }),
        hosts: hosts,
        schemes: schemes,
      });
    });
  }

  function countBy(arr, key) {
    var out = {};
    arr.forEach(function (x) { var k = x[key] == null ? '(none)' : String(x[key]); out[k] = (out[k] || 0) + 1; });
    return out;
  }

  SPIKE.probeCatalog = function () {
    var t0 = SPIKE.now();
    return SPIKE.xhr(SPIKE.api(), { timeout: 20000 }).then(function (r) {
      var j;
      try { j = JSON.parse(r.text); } catch (e) { j = null; }
      if (!j || !j.user_info || Number(j.user_info.auth) !== 1) {
        return SPIKE.report('catalog.auth', { result: 'auth_failed', status: r.status, head: r.text.slice(0, 200) }).then(function () { throw new Error('auth failed'); });
      }
      var u = j.user_info, s = j.server_info || {};
      return SPIKE.report('catalog.auth', {
        ok: true, status: r.status, ms: SPIKE.round(SPIKE.now() - t0),
        status_text: u.status, exp_date: u.exp_date, is_trial: u.is_trial,
        max_connections: u.max_connections, active_cons: u.active_cons,
        allowed_output_formats: u.allowed_output_formats,
        server: { url: s.url, port: s.port, https_port: s.https_port, protocol: s.server_protocol, timezone: s.timezone },
      });
    }).then(function () {
      var out = {};
      return SPIKE.each(LISTS, function (action) {
        return fetchList(action).then(function (arr) { out[action] = arr; });
      }).then(function () { return out; });
    }).then(function (out) {
      var cat = {
        vod: out.get_vod_streams, series: out.get_series, live: out.get_live_streams,
        vodCategories: out.get_vod_categories, seriesCategories: out.get_series_categories, liveCategories: out.get_live_categories,
      };
      SPIKE.catalog = cat;
      return SPIKE.report('catalog.containers', { vod: countBy(cat.vod, 'container_extension') })
        .then(function () { return probePosters(cat.vod, cat.series); })
        .then(function () { return cat; });
    });
  };
})();
