// Device probe: model, webOS version, engine, and media capabilities.
(function () {
  var bridges = []; // keep PalmServiceBridge objects alive until they call back

  function luna(uri, params) {
    return new Promise(function (resolve) {
      if (!window.PalmServiceBridge) return resolve({ error: 'no PalmServiceBridge' });
      var b = new window.PalmServiceBridge();
      bridges.push(b);
      var done = false;
      b.onservicecallback = function (msg) {
        if (done) return;
        done = true;
        try { resolve(JSON.parse(msg)); } catch (e) { resolve({ raw: msg }); }
      };
      b.call(uri, JSON.stringify(params || {}));
      setTimeout(function () { if (!done) { done = true; resolve({ error: 'timeout' }); } }, 3000);
    });
  }

  function mediaSupport() {
    var v = document.createElement('video');
    var types = {
      'video/mp4; codecs="avc1.640028, mp4a.40.2"': 0,
      'video/mp4; codecs="hev1.1.6.L120.90"': 0,
      'video/mp4; codecs="hvc1.1.6.L120.90"': 0,
      'video/mp4; codecs="ac-3"': 0,
      'video/mp4; codecs="ec-3"': 0,
      'audio/mp4; codecs="dtsc"': 0,
      'video/x-matroska': 0,
      'video/webm': 0,
      'video/mp2t': 0,
      'application/vnd.apple.mpegurl': 0,
      'application/x-mpegURL': 0,
    };
    var out = {};
    Object.keys(types).forEach(function (t) {
      out[t] = {
        canPlayType: v.canPlayType(t),
        mse: !!(window.MediaSource && window.MediaSource.isTypeSupported && window.MediaSource.isTypeSupported(t)),
      };
    });
    return out;
  }

  SPIKE.probeDevice = function () {
    var info = {
      userAgent: navigator.userAgent,
      screen: screen.width + 'x' + screen.height,
      window: window.innerWidth + 'x' + window.innerHeight,
      devicePixelRatio: window.devicePixelRatio,
      deviceInfo: null,
      audioTracksApi: 'audioTracks' in HTMLMediaElement.prototype,
      textTracksApi: 'textTracks' in HTMLMediaElement.prototype,
      mediaSource: !!window.MediaSource,
      indexedDB: !!window.indexedDB,
      worker: !!window.Worker,
      hardwareConcurrency: navigator.hardwareConcurrency,
      deviceMemory: navigator.deviceMemory,
      media: mediaSupport(),
    };
    try { info.deviceInfo = JSON.parse(window.PalmSystem.deviceInfo); } catch (e) { info.deviceInfo = { error: String(e) }; }
    return Promise.all([
      luna('luna://com.webos.service.tv.systemproperty/getSystemInfo', { keys: ['modelName', 'firmwareVersion', 'UHD', 'sdkVersion', 'boardType'] }),
      luna('luna://com.webos.service.config/getConfigs', { configNames: ['tv.model.edidType', 'tv.hw.SoCChipType'] }),
    ]).then(function (r) {
      info.systemInfo = r[0];
      info.configs = r[1];
      return SPIKE.report('device', info);
    });
  };
})();
