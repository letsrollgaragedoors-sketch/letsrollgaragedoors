/* Let's Roll Garage Doors: site search (pages, towns, neighborhoods and zip codes).
   Loaded with defer on every page. The index (js/search-index.json) is fetched the first time search opens.
   Rebuild the index after page changes: python tools/build_search_index.py */
(function () {
  'use strict';

  var INDEX_URL = '/js/search-index.json?v=20261212';
  var TEL = 'tel:+15129474451';
  var PHONE = '(512) 947-4451';
  var data = null, loading = null, overlay, input, list, status, opener = null, sel = -1, shown = [];

  var css = '.nav-search{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;flex:0 0 44px;background:none;border:2px solid #10213d;color:#10213d;cursor:pointer;padding:0;transition:background .25s ease}' +
    '.nav-search:hover,.nav-search:focus-visible{background:#6cc4f0}.nav-search svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round}' +
    '@media(max-width:900px){.nav-search{margin-left:auto}.nav-search+.burger{margin-left:10px}}' +
    '.sr-ov{position:fixed;inset:0;z-index:10001;background:rgba(16,33,61,.82);display:flex;justify-content:center;align-items:flex-start;padding:clamp(12px,8vh,80px) 14px 14px;opacity:0;transition:opacity .2s ease}' +
    '.sr-ov[hidden]{display:none}.sr-ov.sr-on{opacity:1}' +
    '.sr-box{width:100%;max-width:640px;max-height:calc(100vh - 28px);overflow:auto;background:#f7f4ec;border:3px solid #10213d;box-shadow:10px 10px 0 #6cc4f0;font-family:Archivo,system-ui,sans-serif;color:#10213d}' +
    '.sr-top{display:flex;gap:0;border-bottom:3px solid #10213d;position:sticky;top:0;background:#f7f4ec;z-index:1}' +
    '.sr-in{flex:1;min-width:0;border:0;background:#fff;padding:16px 16px;font:600 17px Archivo,system-ui,sans-serif;color:#10213d;outline:none}' +
    '.sr-in::placeholder{color:#5b6475;font-weight:500}' +
    '.sr-x{width:56px;border:0;border-left:3px solid #10213d;background:#10213d;color:#f7f4ec;font-size:24px;cursor:pointer}.sr-x:hover{background:#6cc4f0;color:#10213d}' +
    '.sr-hint{padding:12px 16px 4px;font:500 11px "IBM Plex Mono",ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;color:#5b6475}' +
    '.sr-list{list-style:none;margin:0;padding:6px 0 10px}' +
    '.sr-item a{display:block;padding:11px 16px;text-decoration:none;color:#10213d;border-left:5px solid transparent}' +
    '.sr-item.sr-sel a,.sr-item a:hover{background:#e8dcc0;border-left-color:#6cc4f0}' +
    '.sr-t{display:block;font:400 16px "Archivo Black",Archivo,sans-serif;text-transform:uppercase;letter-spacing:-.01em;line-height:1.15}' +
    '.sr-k{display:inline-block;margin-left:8px;font:500 10px "IBM Plex Mono",ui-monospace,monospace;letter-spacing:.1em;background:#10213d;color:#f7f4ec;padding:2px 6px;vertical-align:2px}' +
    '.sr-d{display:block;margin-top:4px;font-size:13.5px;line-height:1.4;color:#2c3a55}' +
    '.sr-none{padding:16px;font-size:15px;line-height:1.5}.sr-none a{color:#10213d;font-weight:800;text-decoration:underline;text-decoration-color:#6cc4f0;text-decoration-thickness:3px}' +
    '.sr-chips{display:flex;flex-wrap:wrap;gap:8px;padding:8px 16px 18px}.sr-chip{border:2px solid #10213d;background:#fff;color:#10213d;padding:7px 11px;font:700 13px Archivo,system-ui,sans-serif;cursor:pointer}.sr-chip:hover{background:#6cc4f0}' +
    '@media(prefers-reduced-motion:reduce){.sr-ov,.nav-search{transition:none}}';

  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function load() {
    if (data) return Promise.resolve(data);
    if (!loading) loading = fetch(INDEX_URL).then(function (r) { return r.json(); }).then(function (j) { data = j; return j; });
    return loading;
  }

  function build() {
    overlay = document.createElement('div');
    overlay.className = 'sr-ov';
    overlay.hidden = true;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Search the site');
    overlay.innerHTML = '<div class="sr-box"><div class="sr-top"><input class="sr-in" type="search" placeholder="Search a service, town or zip code" aria-label="Search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">' +
      '<button type="button" class="sr-x" aria-label="Close search">&times;</button></div><div class="sr-hint" aria-live="polite"></div><ul class="sr-list" role="listbox"></ul></div>';
    document.body.appendChild(overlay);
    input = overlay.querySelector('.sr-in');
    list = overlay.querySelector('.sr-list');
    status = overlay.querySelector('.sr-hint');
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    overlay.querySelector('.sr-x').addEventListener('click', close);
    input.addEventListener('input', run);
    input.addEventListener('keydown', onKey);
    list.addEventListener('click', function (e) {
      var chip = e.target.closest && e.target.closest('.sr-chip');
      if (chip) { input.value = chip.getAttribute('data-q'); run(); input.focus(); }
    });
  }

  function open(from) {
    if (!overlay) build();
    opener = from || document.activeElement;
    overlay.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(function () { overlay.classList.add('sr-on'); });
    input.value = '';
    home();
    input.focus();
    load().then(function () { if (!input.value) home(); }).catch(function () {
      status.textContent = '';
      list.innerHTML = '<li class="sr-none">Search is not available right now. Call us at <a href="' + TEL + '">' + PHONE + '</a>.</li>';
    });
  }

  function close() {
    if (!overlay || overlay.hidden) return;
    overlay.classList.remove('sr-on');
    document.body.style.overflow = '';
    setTimeout(function () { overlay.hidden = true; }, 200);
    if (opener && opener.focus) try { opener.focus(); } catch (e) {}
  }

  function home() {
    status.textContent = 'Try a zip code, a town or a service';
    shown = []; sel = -1;
    var chips = ['spring repair', 'opener', 'emergency', 'new door', 'service areas', '78660'];
    list.innerHTML = '<li class="sr-chips">' + chips.map(function (c) { return '<button type="button" class="sr-chip" data-q="' + c + '">' + c + '</button>'; }).join('') + '</li>';
  }

  function render(items, hint) {
    shown = items; sel = items.length ? 0 : -1;
    status.textContent = hint || '';
    list.innerHTML = items.map(function (it, i) {
      return '<li class="sr-item' + (i === 0 ? ' sr-sel' : '') + '" role="option"><a href="' + it.u + '"><span class="sr-t">' + esc(it.t) +
        '<span class="sr-k">' + esc(it.k) + '</span></span>' + (it.d ? '<span class="sr-d">' + esc(it.d) + '</span>' : '') + '</a></li>';
    }).join('');
  }

  function run() {
    var q = input.value.trim().toLowerCase();
    if (!q) { home(); return; }
    if (!data) { status.textContent = 'Loading'; load().then(run); return; }
    // zip codes
    if (/^\d{1,5}$/.test(q)) {
      var hits = Object.keys(data.zips).filter(function (z) { return z.indexOf(q) === 0; }).slice(0, 8);
      if (hits.length) {
        render(hits.map(function (z) { return { u: data.zips[z][1], t: z + ' ' + data.zips[z][0], k: 'Zip code', d: 'We serve this zip code. See garage door repair in ' + data.zips[z][0] + '.' }; }),
          q.length === 5 ? 'We serve this zip code' : 'Zip codes starting with ' + q);
        return;
      }
      if (q.length === 5) {
        status.textContent = '';
        shown = []; sel = -1;
        list.innerHTML = '<li class="sr-none">We do not see ' + esc(q) + ' on our list, but we may still be able to help. Call us at <a href="' + TEL + '">' + PHONE + '</a> or <a href="/service-areas.html">see all our service areas</a>.</li>';
        return;
      }
    }
    var toks = q.replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
    var phrase = toks.join(' ');
    var out = [];
    data.pages.forEach(function (p) {
      var t = p.t.toLowerCase(), score = 0, ok = true;
      toks.forEach(function (w) {
        var s = 0;
        if (t.indexOf(w) === 0) s += 10; else if (t.indexOf(' ' + w) > -1) s += 8; else if (t.indexOf(w) > -1) s += 5;
        if (p.w.indexOf(w) > -1) s += 4;
        if (p.d.toLowerCase().indexOf(w) > -1) s += 1;
        if (!s) ok = false;
        score += s;
      });
      var exact = toks.length > 1 && (t.indexOf(phrase) > -1 || p.w.indexOf(phrase) > -1);
      if (exact) score += 20;
      if (ok) { if (p.k === 'Service area' || p.k === 'Service') score += 1; out.push({ s: score, p: p, x: exact }); }
    });
    // a multi-word search that matches a phrase exactly (like "star ranch") shows only those pages
    if (toks.length > 1 && out.some(function (o) { return o.x; })) out = out.filter(function (o) { return o.x; });
    out.sort(function (a, b) { return b.s - a.s; });
    out = out.slice(0, 8).map(function (o) { return o.p; });
    if (!out.length) {
      status.textContent = '';
      shown = []; sel = -1;
      list.innerHTML = '<li class="sr-none">No pages found for "' + esc(input.value.trim()) + '". Try a town, a service or a zip code, or call us at <a href="' + TEL + '">' + PHONE + '</a>.</li>';
      return;
    }
    render(out, out.length + (out.length === 1 ? ' result' : ' results'));
  }

  function onKey(e) {
    if (e.key === 'Escape') { close(); return; }
    if (!shown.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
      var items = list.querySelectorAll('.sr-item');
      for (var i = 0; i < items.length; i++) items[i].classList.toggle('sr-sel', i === sel);
      if (items[sel]) items[sel].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && sel > -1) {
      e.preventDefault();
      location.href = shown[sel].u;
    }
  }

  function init() {
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
    var bar = document.querySelector('.nav-in');
    if (bar) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'nav-search';
      b.setAttribute('aria-label', 'Search the site');
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>';
      b.addEventListener('click', function () { open(b); });
      var before = bar.querySelector('.nav-phone') || bar.querySelector('.burger');
      bar.insertBefore(b, before);
    }
    var mm = document.getElementById('mmenu');
    if (mm) {
      var a = document.createElement('a');
      a.href = '#search';
      a.textContent = 'Search';
      a.addEventListener('click', function (e) {
        e.preventDefault();
        mm.classList.remove('open');
        var bg = document.getElementById('burger');
        if (bg) bg.setAttribute('aria-expanded', 'false');
        setTimeout(function () { open(bg); }, 450); // let the menu finish sliding away first
      });
      var first = mm.querySelector('a');
      mm.insertBefore(a, first);
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && !/^(input|textarea|select)$/i.test((e.target.tagName || '')) && !e.target.isContentEditable && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        open();
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
