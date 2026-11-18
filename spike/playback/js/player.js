// Shared <video> probe used by the VOD and live probes.
(function () {
  var video = document.getElementById('video');

  SPIKE.video = video;

  SPIKE.stopVideo = function () {
    video.pause();
    video.removeAttribute('src');
    try { video.load(); } catch (e) {}
  };

  // Play url and resolve when it is playing (time advancing), errors, or stalls.
  SPIKE.playProbe = function (url, timeoutMs) {
    timeoutMs = timeoutMs || 20000;
    return new Promise(function (resolve) {
      SPIKE.stopVideo();
      var t0 = SPIKE.now();
      var out = { result: null, ms_to_loadedmetadata: null, ms_to_canplay: null, ms_to_playing: null };
      var done = false;
      function finish(result, extra) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        clearInterval(poll);
        video.removeEventListener('loadedmetadata', onMeta);
        video.removeEventListener('canplay', onCanPlay);
        video.removeEventListener('error', onError);
        out.result = result;
        if (extra) Object.keys(extra).forEach(function (k) { out[k] = extra[k]; });
        out.duration = isFinite(video.duration) ? Math.round(video.duration) : String(video.duration);
        out.videoSize = video.videoWidth + 'x' + video.videoHeight;
        resolve(out);
      }
      function onMeta() { if (out.ms_to_loadedmetadata == null) out.ms_to_loadedmetadata = SPIKE.round(SPIKE.now() - t0); }
      function onCanPlay() { if (out.ms_to_canplay == null) out.ms_to_canplay = SPIKE.round(SPIKE.now() - t0); }
      function onError() {
        var e = video.error;
        finish('error', { error_code: e && e.code, error_message: e && e.message });
      }
      video.addEventListener('loadedmetadata', onMeta);
      video.addEventListener('canplay', onCanPlay);
      video.addEventListener('error', onError);
      // "playing" can fire before frames move on some engines; wait for currentTime to advance.
      var startTime = null;
      var poll = setInterval(function () {
        if (video.readyState >= 2 && !video.paused) {
          if (startTime == null) startTime = video.currentTime;
          else if (video.currentTime > startTime + 0.2) {
            out.ms_to_playing = SPIKE.round(SPIKE.now() - t0);
            finish('playing');
          }
        }
      }, 50);
      var timer = setTimeout(function () { finish('stalled', { readyState: video.readyState, networkState: video.networkState }); }, timeoutMs);
      video.src = url;
      var p = video.play();
      if (p && p.catch) p.catch(function (e) { if (!done && e && e.name !== 'AbortError') out.play_rejected = e.name + ': ' + e.message; });
    });
  };

  SPIKE.trackInfo = function () {
    var a = [], t = [];
    var at = video.audioTracks, tt = video.textTracks;
    if (at) for (var i = 0; i < at.length; i++) a.push({ id: at[i].id, kind: at[i].kind, label: at[i].label, language: at[i].language, enabled: at[i].enabled });
    if (tt) for (var j = 0; j < tt.length; j++) t.push({ kind: tt[j].kind, label: tt[j].label, language: tt[j].language, mode: tt[j].mode });
    return { audioTracks: at ? a : 'unsupported', textTracks: tt ? t : 'unsupported' };
  };

  // Seek and resolve with ms until playback continues past the target.
  SPIKE.seekProbe = function (target) {
    return new Promise(function (resolve) {
      var t0 = SPIKE.now();
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; clearInterval(poll); resolve({ seek_to: target, result: 'stalled' }); } }, 20000);
      var poll = setInterval(function () {
        if (!video.seeking && video.currentTime > target + 0.3 && !video.paused) {
          done = true; clearInterval(poll); clearTimeout(timer);
          resolve({ seek_to: target, result: 'ok', ms_to_resume: SPIKE.round(SPIKE.now() - t0) });
        }
      }, 50);
      video.currentTime = target;
    });
  };

  SPIKE.wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
})();
