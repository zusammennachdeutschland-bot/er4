/* أصوات اللعبة — كلها مولّدة في المتصفح، مفيش ملفات */
window.SFX = (function () {
  var ctx = null, on = localStorage.getItem('er4.snd') !== '0';
  function ac() {
    if (!ctx) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(f0, f1, dur, type, vol, at) {
    if (!on) return; var c = ac(); if (!c) return;
    var t = c.currentTime + (at || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.08, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, f0, f1) {
    if (!on) return; var c = ac(); if (!c) return;
    var n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = c.createBufferSource(); s.buffer = buf;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(f0 || 800, c.currentTime);
    if (f1) bp.frequency.exponentialRampToValueAtTime(f1, c.currentTime + dur);
    bp.Q.value = 1.2;
    var g = c.createGain(); g.gain.value = vol || 0.08;
    s.connect(bp); bp.connect(g); g.connect(c.destination); s.start();
  }
  return {
    get on() { return on; },
    toggle: function () { on = !on; localStorage.setItem('er4.snd', on ? '1' : '0'); if (on) this.click(); return on; },
    click: function () { tone(660, 520, 0.06, 'square', 0.05); },
    launch: function () { noise(0.42, 0.09, 500, 1600); tone(160, 720, 0.42, 'sawtooth', 0.07); },
    wrong: function () { tone(220, 110, 0.3, 'square', 0.07); },
    land: function () { tone(523, 523, 0.22, 'sine', 0.09, 0); tone(659, 659, 0.22, 'sine', 0.09, 0.12); tone(784, 784, 0.3, 'sine', 0.1, 0.24); }
  };
})();
document.addEventListener('click', function (e) {
  var t = e.target;
  if (t && t.closest && t.closest('button,a') && !t.closest('#mute')) window.SFX && window.SFX.click();
}, true);
