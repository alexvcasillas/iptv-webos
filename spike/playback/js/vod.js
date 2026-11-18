// VOD probe: does each container/codec play, tracks, audio switch, seek/resume.
(function () {
  var PER_CONTAINER = 6;

  function codecs(info) {
    info = info || {};
    var v = info.video || {}, a = info.audio || {};
    return { video_codec: v.codec_name || null, profile: v.profile || null, height: v.height || null, audio_codec: a.codec_name || null, channels: a.channels || null };
  }

  function pickMovies(vod) {
    var byExt = {};
    vod.forEach(function (v) {
      var ext = v.container_extension || 'mp4';
      (byExt[ext] = byExt[ext] || []).push(v);
    });
    var picks = [];
    Object.keys(byExt).forEach(function (ext) {
      var list = byExt[ext];
      // Spread picks across the list (newest uploads often differ from old ones).
      for (var i = 0; i < PER_CONTAINER && i < list.length; i++) picks.push(list[Math.floor(i * list.length / PER_CONTAINER)]);
    });
    return picks;
  }

  function movieSample(v) {
    return SPIKE.xhr(SPIKE.api('get_vod_info', { vod_id: v.stream_id }), { timeout: 15000 })
      .then(function (r) { try { return JSON.parse(r.text); } catch (e) { return {}; } })
      .catch(function () { return {}; })
      .then(function (j) {
        var ext = (j.movie_data && j.movie_data.container_extension) || v.container_extension || 'mp4';
        return { kind: 'movie', name: v.name, id: v.stream_id, ext: ext, meta: codecs(j.info), url: SPIKE.streamUrl('movie', v.stream_id, ext) };
      });
  }

  function episodeSamples(series) {
    if (!series.length) return Promise.resolve([]);
    var s = series[Math.floor(series.length / 3)];
    return SPIKE.xhr(SPIKE.api('get_series_info', { series_id: s.series_id }), { timeout: 15000 })
      .then(function (r) { return JSON.parse(r.text); })
      .then(function (j) {
        var eps = [];
        var seasons = j.episodes ? Object.keys(j.episodes) : [];
        seasons.forEach(function (k) { eps = eps.concat(j.episodes[k]); });
        return eps.slice(0, 3).map(function (e) {
          var ext = e.container_extension || 'mp4';
          return { kind: 'episode', name: s.name + ' ' + (e.title || e.episode_num), id: e.id, ext: ext, meta: codecs(e.info), url: SPIKE.streamUrl('series', e.id, ext) };
        });
      })
      .catch(function (e) { return SPIKE.report('vod.series_info', { error: e.message }).then(function () { return []; }); });
  }

  function trySwitchAudio() {
    var at = SPIKE.video.audioTracks;
    if (!at || at.length < 2) return Promise.resolve({ switch: 'n/a (' + (at ? at.length : 'no api') + ' tracks)' });
    var cur = -1;
    for (var i = 0; i < at.length; i++) if (at[i].enabled) cur = i;
    var next = (cur + 1) % at.length;
    var before = SPIKE.video.currentTime;
    try { at[next].enabled = true; } catch (e) { return Promise.resolve({ switch: 'threw: ' + e.message }); }
    return SPIKE.wait(2500).then(function () {
      var advancing = SPIKE.video.currentTime > before + 1;
      if (advancing) return { advancing: true, recovery: 'none needed' };
      // Try to recover: first play(), then a tiny seek, recording which one works.
      var t1 = SPIKE.video.currentTime;
      var p = SPIKE.video.play();
      return Promise.resolve(p).catch(function () {}).then(function () { return SPIKE.wait(2500); }).then(function () {
        if (SPIKE.video.currentTime > t1 + 1) return { advancing: false, recovery: 'play()' };
        var t2 = SPIKE.video.currentTime;
        SPIKE.video.currentTime = t2 + 0.1;
        return SPIKE.wait(3500).then(function () {
          return { advancing: false, recovery: SPIKE.video.currentTime > t2 + 1 ? 'seek' : 'failed', paused: SPIKE.video.paused, readyState: SPIKE.video.readyState };
        });
      });
    }).then(function (rec) {
      var advancing = rec.advancing;
      var enabledNow = [];
      for (var j = 0; j < at.length; j++) if (at[j].enabled) enabledNow.push(at[j].language || at[j].label || j);
      return SPIKE.ask('Did the spoken LANGUAGE change just now?', 20000).then(function (heard) {
        return { switch_to: at[next].language || at[next].label || next, enabled_after: enabledNow, still_playing: advancing, recovery: rec.recovery, paused: rec.paused, readyState: rec.readyState, sound_changed: heard };
      });
    });
  }

  function runSample(s) {
    SPIKE.status('VOD: ' + s.kind + ' .' + s.ext + ' ' + s.name);
    var res = { kind: s.kind, ext: s.ext, name: s.name, meta: s.meta };
    return SPIKE.playProbe(s.url, 20000).then(function (p) {
      res.play = p;
      if (p.result !== 'playing') return res;
      res.tracks = SPIKE.trackInfo();
      // Seek into the film first (also the resume test), so the switch lands on dialogue.
      var d = SPIKE.video.duration;
      var target = isFinite(d) && d > 0 ? Math.min(900, Math.floor(d / 2)) : 900;
      return SPIKE.seekProbe(target).then(function (seek) {
        res.seek = seek;
        var at = SPIKE.video.audioTracks;
        if (!at || at.length < 2) return { switch: 'n/a (' + (at ? at.length : 'no api') + ' tracks)' };
        SPIKE.status('Listen: original audio…');
        return SPIKE.wait(4000).then(function () { SPIKE.status('Switching audio now'); return trySwitchAudio(); });
      }).then(function (sw) { res.audioSwitch = sw; return res; });
    }).then(function (r) {
      SPIKE.stopVideo();
      return SPIKE.report('vod.sample', r);
    });
  }

  SPIKE.probeVod = function (vod, series) {
    var movies = pickMovies(vod || []);
    return Promise.all(movies.map(movieSample))
      .then(function (ms) { return episodeSamples(series || []).then(function (eps) { return ms.concat(eps); }); })
      .then(function (samples) {
        SPIKE.log('VOD samples: ' + samples.length);
        return SPIKE.each(samples, runSample);
      });
  };
})();
