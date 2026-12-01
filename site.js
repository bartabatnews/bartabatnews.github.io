document.documentElement.classList.add('js');
// Reveal on scroll
(function () {
  var els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    els.forEach(function (el) { el.classList.add('in'); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { threshold: 0.08 });
  els.forEach(function (el) { io.observe(el); });
})();

// Floating particles in the hero
(function () {
  var canvas = document.getElementById('stars');
  if (!canvas) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var ctx = canvas.getContext('2d');
  var w, h, parts;
  function resize() {
    w = canvas.width = canvas.offsetWidth;
    h = canvas.height = canvas.offsetHeight;
  }
  function make() {
    parts = [];
    var n = Math.min(70, Math.floor(w * h / 14000));
    for (var i = 0; i < n; i++) {
      parts.push({
        x: Math.random() * w, y: Math.random() * h,
        r: Math.random() * 2 + 0.6,
        vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25,
        a: Math.random() * 0.5 + 0.25
      });
    }
  }
  function tick() {
    ctx.clearRect(0, 0, w, h);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.x += p.vx; p.y += p.vy;
      if (p.x < -5) p.x = w + 5; if (p.x > w + 5) p.x = -5;
      if (p.y < -5) p.y = h + 5; if (p.y > h + 5) p.y = -5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(245,183,10,' + p.a + ')';
      ctx.fill();
    }
    requestAnimationFrame(tick);
  }
  resize(); make(); tick();
  window.addEventListener('resize', function () { resize(); make(); });
})();

// Live posts added by the site admins (Firestore, public read)
(function () {
  var boxes = document.querySelectorAll('[data-live]');
  if (!boxes.length) return;
  var URL = 'https://firestore.googleapis.com/v1/projects/bartabat-news/databases/(default)/documents:runQuery';
  function val(f, k) { return f && f[k] && (f[k].stringValue || ''); }
  function parse(rows) {
    return rows.filter(function (r) { return r.document; }).map(function (r) {
      var f = r.document.fields || {};
      var imgs = ((f.images && f.images.arrayValue && f.images.arrayValue.values) || []).map(function (v) { return v.stringValue; })
        .filter(function (s) { return /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(s || ''); });
      return { tag: val(f, 'tag'), text: val(f, 'text'), date: val(f, 'date'), video: val(f, 'video'), images: imgs };
    });
  }
  function render(posts) {
    boxes.forEach(function (box) {
      var n = parseInt(box.getAttribute('data-live'), 10) || 20;
      box.textContent = '';
      posts.slice(0, n).forEach(function (p) {
        var a = document.createElement('article'); a.className = 'post glass in';
        var h = document.createElement('div'); h.className = 'post-head';
        var t = document.createElement('span'); t.className = 'tag'; t.textContent = p.tag;
        var d = document.createElement('time'); d.textContent = p.date;
        h.appendChild(t); h.appendChild(d); a.appendChild(h);
        var ls = String(p.text).split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
        if (ls.length > 1 && ls[0].length <= 110) { var ti = document.createElement('h3'); ti.className = 'post-title'; ti.textContent = ls.shift(); a.appendChild(ti); }
        var tx = document.createElement('div'); tx.className = 'post-text post-body';
        ls.forEach(function (l) { var pp = document.createElement('p'); pp.textContent = l; tx.appendChild(pp); }); a.appendChild(tx);
        if (p.images.length) {
          var g = document.createElement('div'); g.className = 'post-gal';
          p.images.forEach(function (s) { var i = document.createElement('img'); i.src = s; i.alt = ''; i.loading = 'lazy'; g.appendChild(i); });
          a.appendChild(g);
        }
        if (/^https:\/\/(www\.)?facebook\.com\//.test(p.video || '')) {
          var w = document.createElement('div'); w.className = 'video-frame';
          var fr = document.createElement('iframe');
          fr.src = 'https://www.facebook.com/plugins/video.php?href=' + encodeURIComponent(p.video) + '&show_text=false';
          fr.setAttribute('allowfullscreen', ''); fr.setAttribute('scrolling', 'no'); fr.loading = 'lazy'; fr.title = 'فيديو';
          w.appendChild(fr); a.appendChild(w);
        }
        var ft = document.createElement('div'); ft.className = 'post-foot'; var sa = document.createElement('a'); sa.className = 'src'; sa.href = 'https://www.facebook.com/61591411717322'; sa.target = '_blank'; sa.rel = 'noopener'; sa.textContent = 'المصدر: صفحة برطباط نيوز'; ft.appendChild(sa); a.appendChild(ft);
        box.appendChild(a);
      });
    });
    setupMore();
  }
  try { var c = JSON.parse(sessionStorage.getItem('bt_live') || 'null'); if (c && Date.now() - c.t < 120000) { render(c.p); return; } } catch (e) {}
  fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'posts' }], orderBy: [{ field: { fieldPath: 'ts' }, direction: 'DESCENDING' }], limit: 20 } }) })
    .then(function (r) { return r.json(); })
    .then(function (rows) { var p = parse(rows); try { sessionStorage.setItem('bt_live', JSON.stringify({ t: Date.now(), p: p })); } catch (e) {} render(p); })
    .catch(function () {});
})();

function setupMore() {
  document.querySelectorAll('.post-body:not([data-m])').forEach(function (b) {
    b.setAttribute('data-m', '1');
    b.classList.add('clamp');
    if (b.scrollHeight <= b.clientHeight + 4) { b.classList.remove('clamp'); return; }
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'more-btn'; btn.textContent = 'عرض المزيد';
    btn.onclick = function () { var c = b.classList.toggle('clamp'); btn.textContent = c ? 'عرض المزيد' : 'عرض أقل'; };
    b.parentNode.insertBefore(btn, b.nextSibling);
  });
}
window.addEventListener('load', setupMore);

(function () {
  var btn = document.getElementById('theme-btn'); if (!btn) return;
  var root = document.documentElement;
  function paint() { var l = root.getAttribute('data-theme') === 'light'; btn.textContent = l ? '🌙 الوضع الداكن' : '☀️ الوضع الفاتح'; }
  btn.addEventListener('click', function () {
    var n = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    root.setAttribute('data-theme', n); try { localStorage.setItem('bt_theme', n); } catch (e) {} paint();
  });
  paint();
})();

/* anonymous visit counter: counts devices only (a yes/no flag on the device), no names, no cookies, no ids */
(function () {
  var BASE = 'https://firestore.googleapis.com/v1/projects/bartabat-news/databases/(default)/documents';
  var SHOW_PUBLIC = true; /* flip to true only when the owner decides the count is shown to everyone */
  var box = document.getElementById('visits');
  var today; try { today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }); } catch (e) { return; }
  function bump(id) {
    return fetch(BASE + ':commit', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes: [{ transform: { document: 'projects/bartabat-news/databases/(default)/documents/stats/' + id,
        fieldTransforms: [{ fieldPath: 'n', increment: { integerValue: '1' } }] } }] }) });
  }
  function get(id) {
    return fetch(BASE + '/stats/' + id).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { return d && d.fields && d.fields.n ? parseInt(d.fields.n.integerValue, 10) : 0; }).catch(function () { return 0; });
  }
  var jobs = [];
  try {
    if (!localStorage.getItem('bt_v2')) { localStorage.setItem('bt_v2', '1'); jobs.push(bump('total2')); }
    if (localStorage.getItem('bt_d2') !== today) { localStorage.setItem('bt_d2', today); jobs.push(bump('day2-' + today)); }
  } catch (e) {}
  Promise.all(jobs.map(function (p) { return p.catch(function () {}); })).then(function () {
    return Promise.all([get('day2-' + today), get('total2')]);
  }).then(function (v) {
    if (!SHOW_PUBLIC || !box || (!v[1] && !v[0])) return;
    function ar(n) { return String(n).replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); }
    box.innerHTML = 'الزوار: اليوم <b>' + ar(v[0]) + '</b> · الإجمالي <b>' + ar(v[1]) + '</b>';
    box.hidden = false;
  });
})();
