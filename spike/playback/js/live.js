// Live probe: .m3u8 vs .ts start time per channel, then zap timing.
(function () {
  var PREFER = /espa|spain|\bes\b|sport|deport|liga|dazn|movistar/i;

  function pickChannels(live, categories) {
    var names = {};
    (categories || []).forEach(function (c) { names[c.category_id] = c.category_name; });
    var preferred = live.filter(function (ch) { return PREFER.test(names[ch.category_id] || '') || PREFER.test(ch.name || ''); });
    var pool = preferred.length >= 5 ? preferred : preferred.concat(live);
    var picks = [], seen = {};
    // Spread across the pool so we don't test five feeds of the same channel.
    for (var i = 0; picks.length < 5 && i < pool.length; i += Math.max(1, Math.floor(pool.length / 7))) {
      var ch = pool[i];
      if (!seen[ch.stream_id]) { seen[ch.stream_id] = 1; picks.push({ id: ch.stream_id, name: ch.name, category: names[ch.category_id] || null }); }
    }
    return picks;
  }

  SPIKE.probeLive = function (live, categories) {
    var channels = pickChannels(live || [], categories);
    var score = { m3u8: [], ts: [] };
    return SPIKE.each(channels, function (ch) {
      return SPIKE.each(['m3u8', 'ts'], function (fmt) {
        SPIKE.status('Live: ' + ch.name + ' .' + fmt);
        return SPIKE.playProbe(SPIKE.streamUrl('live', ch.id, fmt), 20000).then(function (p) {
          if (p.result === 'playing') score[fmt].push(p.ms_to_playing);
          return SPIKE.report('live.sample', { channel: ch.name, category: ch.category, fmt: fmt, play: p })
            .then(function () { return p.result === 'playing' ? SPIKE.wait(10000) : null; });
        });
      });
    }).then(function () {
      SPIKE.stopVideo();
      var best = score.m3u8.length > score.ts.length ? 'm3u8'
        : score.ts.length > score.m3u8.length ? 'ts'
        : (median(score.m3u8) <= median(score.ts) ? 'm3u8' : 'ts');
      if (!score[best].length) return SPIKE.report('live.zap', { error: 'no format played' });
      var zaps = [];
      return SPIKE.each(channels, function (ch) {
        SPIKE.status('Zap (' + best + '): ' + ch.name);
        return SPIKE.playProbe(SPIKE.streamUrl('live', ch.id, best), 20000).then(function (p) {
          zaps.push({ channel: ch.name, result: p.result, ms_to_playing: p.ms_to_playing });
        });
      }).then(function () {
        SPIKE.stopVideo();
        return SPIKE.report('live.zap', { fmt: best, zaps: zaps });
      });
    });
  };

  function median(a) {
    if (!a.length) return Infinity;
    var s = a.slice().sort(function (x, y) { return x - y; });
    return s[Math.floor(s.length / 2)];
  }
})();
