(function () {
  'use strict';
  var CFG = window.CW_CONFIG;
  var $ = function (id) { return document.getElementById(id); };
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('cw_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('cw_' + k, JSON.stringify(v)); } catch (e) {} }
  };

  var LEVELS = [
    { min: -50, label: 'চমৎকার', color: '#34d399', near: 'আপনি রাউটারের খুব কাছে আছেন' },
    { min: -65, label: 'ভালো', color: '#22d3ee', near: 'আপনি রাউটারের কাছাকাছি আছেন' },
    { min: -75, label: 'দুর্বল', color: '#fb923c', near: 'আপনি রাউটার থেকে একটু দূরে আছেন' },
    { min: -999, label: 'খুব খারাপ', color: '#f43f5e', near: 'আপনি রাউটার থেকে অনেক দূরে আছেন' }
  ];
  function levelOf(r) { for (var i = 0; i < LEVELS.length; i++) if (r >= LEVELS[i].min) return LEVELS[i]; return LEVELS[3]; }
  function rgba(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }

  // ---- Capacitor (APK) প্লাগিন ----
  var plugin = null;
  try {
    var cap = window.Capacitor;
    var native = cap && (cap.isNativePlatform ? cap.isNativePlatform() : (cap.getPlatform && cap.getPlatform() !== 'web'));
    if (native) plugin = cap.registerPlugin ? cap.registerPlugin('WifiSignal') : (cap.Plugins && cap.Plugins.WifiSignal);
  } catch (e) { plugin = null; }

  var S = {
    rssi: null, connected: false, link: 0, ssid: '',
    sound: store.get('sound', true), dark: store.get('dark', false),
    speed: { running: false, done: false, down: null, up: null, ping: null },
    sites: [
      { name: 'Facebook', url: 'https://www.facebook.com/favicon.ico', ms: undefined },
      { name: 'YouTube', url: 'https://www.youtube.com/favicon.ico', ms: undefined },
      { name: 'Google', url: 'https://www.google.com/generate_204', ms: undefined }
    ]
  };

  // ---- বীপ ----
  var ac = null;
  function unlockAudio() {
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {}
  }
  document.addEventListener('pointerdown', unlockAudio);
  function beep() {
    try {
      unlockAudio(); if (!ac) return;
      var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.3);
    } catch (e) {}
  }
  setInterval(function () {
    if (S.sound && S.connected && S.rssi !== null && S.rssi < CFG.BEEP_BELOW) beep();
  }, 1500);

  // ---- রেন্ডার ----
  function soundSvg(on) {
    return '<path d="M4 9v6h4l5 4V5L8 9H4z" fill="#fff"/>' + (on
      ? '<path d="M16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>'
      : '<path d="M17 9l5 6M22 9l-5 6" stroke="#ff7a8a" stroke-width="2.2" stroke-linecap="round"/>');
  }
  function render() {
    var root = document.documentElement;
    root.setAttribute('data-theme', S.dark ? 'dark' : 'default');
    var ok = S.connected && S.rssi !== null;
    var lv = ok ? levelOf(S.rssi) : null;
    var color = ok ? lv.color : '#94a3b8';
    root.style.setProperty('--lvl', color);
    root.style.setProperty('--lvla', rgba(color, S.dark ? 0.3 : 0.75));
    $('dbm').textContent = ok ? S.rssi : '--';
    var l = $('lvl'); l.textContent = ok ? lv.label : 'সংযুক্ত নেই'; l.style.background = color;
    $('near').textContent = ok ? lv.near : 'রাউটারের WiFi তে সংযুক্ত হোন';
    var frac = ok ? Math.min(1, Math.max(0, (-S.rssi - 30) / 60)) : 1;
    var d = 104 * (0.2 + 0.7 * frac), a = 40 * Math.PI / 180;
    $('dev').style.transform = 'translate(' + (d * Math.cos(a)) + 'px,' + (-d * Math.sin(a)) + 'px)';
    $('link').style.transform = 'rotate(-40deg) scale(' + d + ',1)';
    var info = [];
    if (!plugin) info.push('ডেমো মোড');
    if (S.ssid) info.push('নেটওয়ার্ক: ' + S.ssid);
    if (S.link > 0) info.push('লিংক ' + S.link + ' Mbps');
    $('netinfo').textContent = info.join(' · ');
    $('beepBanner').classList.toggle('hidden', !(ok && lv === LEVELS[3] && S.sound));
    $('demo').classList.toggle('hidden', !!plugin);
    $('sndIcon').innerHTML = soundSvg(S.sound);
    $('swDark').checked = S.dark; $('swSound').checked = S.sound;
    renderSpeed();
  }

  function f1(v) { return v === null || v === undefined ? '--' : v.toFixed(1); }
  function analysis() {
    var ok = S.connected && S.rssi !== null, sp = S.speed;
    if (!ok) return ['WiFi তে সংযুক্ত নেই। রাউটারের WiFi তে সংযুক্ত হয়ে আবার চেষ্টা করুন।', '#fecdd3'];
    if (sp.running && sp.down === null) return ['স্পীড বিশ্লেষণ চলছে, একটু অপেক্ষা করুন...', '#e2e8f0'];
    if (sp.down === null) return [sp.done ? 'ইন্টারনেট স্পীড মাপা যায়নি। সংযোগ পরীক্ষা করুন বা হেল্পলাইনে কল করুন।' : '"আবার টেস্ট" চাপলে স্পীড বিশ্লেষণ হবে।', '#fecdd3'];
    var lv = levelOf(S.rssi), slow = sp.down < 5;
    if (lv === LEVELS[3]) return [slow ? 'রাউটার থেকে অনেক দূরে! স্পীড কমে গেছে — রাউটারের কাছে আসুন।' : 'রাউটার থেকে অনেক দূরে আছেন। আরও দূরে গেলে সংযোগ কেটে যেতে পারে।', '#fecdd3'];
    if (lv === LEVELS[2]) return [slow ? 'সিগন্যাল দুর্বল ও স্পীড কম — রাউটারের একটু কাছে আসলে স্পীড বাড়বে।' : 'সিগন্যাল কিছুটা দুর্বল। রাউটারের কাছে গেলে আরও ভালো হবে।', '#fed7aa'];
    if (slow) return ['সিগন্যাল ভালো, কিন্তু ইন্টারনেট স্পীড কম। সমস্যা লাইনে হতে পারে — আমাদের হেল্পলাইনে যোগাযোগ করুন।', '#fde68a'];
    if (sp.down >= 20) return ['আপনার ইন্টারনেট দারুণ চলছে। ভিডিও, গেম ও ভিডিও কল নির্বিঘ্নে চালানো যাবে।', '#a7f3d0'];
    return ['ইন্টারনেট ভালো চলছে। ব্রাউজিং ও ভিডিও দেখার জন্য যথেষ্ট।', '#a7f3d0'];
  }
  function renderSpeed() {
    var sp = S.speed;
    $('sDown').textContent = f1(sp.down); $('sUp').textContent = f1(sp.up);
    $('sPing').textContent = sp.ping === null ? '--' : sp.ping;
    $('btnTest').disabled = sp.running; $('btnTest').textContent = sp.running ? 'টেস্ট চলছে...' : 'আবার টেস্ট';
    var m = analysis(); var el = $('msg'); el.textContent = m[0]; el.style.color = m[1];
  }
  function renderSites() {
    var h = '';
    S.sites.forEach(function (s) {
      var c = '#94a3b8', st = 'যাচাই হচ্ছে', t = '--';
      if (s.ms === null) { c = '#f43f5e'; st = 'বন্ধ'; }
      else if (s.ms !== undefined) {
        t = s.ms + ' ms';
        if (s.ms < 120) { c = '#34d399'; st = 'চালু'; } else if (s.ms < 300) { c = '#fb923c'; st = 'ধীর'; } else { c = '#f43f5e'; st = 'খুব ধীর'; }
      }
      h += '<div class="site"><span class="dot" style="background:' + c + ';box-shadow:0 0 10px ' + c + '"></span><span class="n">' + s.name + '</span><span class="s" style="color:' + c + '">' + st + '</span><span class="t">' + t + '</span></div>';
    });
    $('sites').innerHTML = h;
  }

  // ---- নেটওয়ার্ক টেস্ট ----
  function ping(url, timeout) {
    var c = new AbortController(), t0 = performance.now();
    var to = setTimeout(function () { c.abort(); }, timeout || 4000);
    return fetch(url + (url.indexOf('?') > -1 ? '&' : '?') + 't=' + Date.now(), { mode: 'no-cors', cache: 'no-store', signal: c.signal })
      .then(function () { clearTimeout(to); return Math.round(performance.now() - t0); })
      .catch(function () { clearTimeout(to); return null; });
  }
  function checkSites() {
    return Promise.all(S.sites.map(function (s) { return ping(s.url, 4000).then(function (ms) { s.ms = ms; }); })).then(renderSites);
  }
  async function downloadMbps() {
    var n = 0, t0 = performance.now(), c = new AbortController();
    var to = setTimeout(function () { c.abort(); }, 12000);
    try {
      var res = await fetch('https://speed.cloudflare.com/__down?bytes=6000000&r=' + Date.now(), { cache: 'no-store', signal: c.signal });
      var rd = res.body.getReader();
      for (;;) { var r = await rd.read(); if (r.done) break; n += r.value.length; }
    } catch (e) { /* সময় শেষ হলে যতটুকু এসেছে তা দিয়েই হিসাব */ }
    clearTimeout(to);
    var s = (performance.now() - t0) / 1000;
    return n > 200000 ? n * 8 / s / 1e6 : null;
  }
  async function uploadMbps() {
    var t0 = performance.now();
    try {
      await fetch('https://speed.cloudflare.com/__up', { method: 'POST', body: new Uint8Array(2000000), cache: 'no-store' });
      return 2000000 * 8 / ((performance.now() - t0) / 1000) / 1e6;
    } catch (e) { return null; }
  }
  async function runSpeed() {
    if (S.speed.running) return;
    S.speed = { running: true, done: false, down: null, up: null, ping: null }; renderSpeed();
    var best = null;
    for (var i = 0; i < 3; i++) { var p = await ping('https://www.google.com/generate_204', 3000); if (p !== null && (best === null || p < best)) best = p; }
    S.speed.ping = best; renderSpeed();
    S.speed.down = await downloadMbps(); renderSpeed();
    S.speed.up = await uploadMbps();
    S.speed.running = false; S.speed.done = true; renderSpeed();
  }

  // ---- WiFi পোলিং ----
  async function pollWifi() {
    if (plugin) {
      try {
        var r = await plugin.get();
        S.connected = !!r.connected; S.rssi = r.connected ? r.rssi : null;
        S.link = r.linkSpeed || 0; S.ssid = r.ssid || '';
      } catch (e) {}
    } else {
      S.connected = true; S.rssi = parseInt($('demoRange').value, 10);
    }
    render();
  }

  // ---- কোম্পানির তথ্য ----
  function getJson(u) { return fetch(u, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  async function loadCompany() {
    var base = CFG.API_BASE ? CFG.API_BASE.replace(/\/?$/, '/') : (plugin ? '' : '');
    var apiUrl = CFG.API_BASE ? base + 'api/company.php' : (plugin ? null : 'api/company.php');
    var res = await Promise.allSettled([apiUrl ? getJson(apiUrl) : Promise.reject(), getJson('https://ipwho.is/')]);
    var ip = '', isp = '', own = false;
    if (res[0].status === 'fulfilled') { ip = res[0].value.ip || ''; own = !!res[0].value.own_network; }
    if (res[1].status === 'fulfilled' && res[1].value.success !== false) {
      var v = res[1].value; ip = ip || v.ip || '';
      isp = v.connection ? (v.connection.isp || v.connection.org || '') : '';
    }
    if (!own && isp) own = CFG.ISP_KEYWORDS.some(function (k) { return isp.toLowerCase().indexOf(k.toLowerCase()) > -1; });
    $('cIp').textContent = ip ? ('আপনার আইপি: ' + ip + (isp ? ' · ' + isp : '')) : 'আইপি তথ্য পাওয়া যায়নি';
    $('cOwn').classList.toggle('hidden', !own);
  }

  // ---- ইভেন্ট ----
  $('cName').textContent = CFG.COMPANY.name;
  $('cCall').setAttribute('href', 'tel:' + CFG.COMPANY.helpline);
  $('about').textContent = 'Crazy WIFI v1.0 · ' + CFG.COMPANY.name + ' · হেল্পলাইন ' + CFG.COMPANY.helpline;
  $('btnSound').onclick = function () { S.sound = !S.sound; store.set('sound', S.sound); unlockAudio(); render(); };
  $('swSound').onchange = function () { S.sound = this.checked; store.set('sound', S.sound); unlockAudio(); render(); };
  $('swDark').onchange = function () { S.dark = this.checked; store.set('dark', S.dark); render(); };
  $('btnTest').onclick = runSpeed;
  $('demoRange').oninput = pollWifi;
  $('btnSettings').onclick = function () { location.hash = '#settings'; };
  $('btnBack').onclick = function () { if (history.length > 1) history.back(); else location.hash = ''; };
  function route() {
    var s = location.hash === '#settings';
    $('home').classList.toggle('hidden', s); $('settings').classList.toggle('hidden', !s);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  route(); renderSites(); render();
  if (plugin) { try { plugin.requestPermissions().catch(function () {}); } catch (e) {} }
  pollWifi(); setInterval(pollWifi, 1000);
  checkSites(); setInterval(checkSites, 8000);
  loadCompany(); runSpeed();
})();
