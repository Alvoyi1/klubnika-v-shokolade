/* «Собери набор»: cart (localStorage), add-to-set animation, drawer with the 3D box builder and Telegram order. */
(function(){
  var KB = window.__KB; if (!KB) return;
  var TG = 'https://t.me/Alvoyil', KEY = 'kvsh-set-v1', SCRIPT_SRC = document.currentScript && document.currentScript.src;
  var BOXES = [
    { id: 'pinkheart',  name: 'Розовое сердце',   c1: '#ec5f97', c2: '#f39abb', shape: 'heart' },
    { id: 'whiteheart', name: 'Белое сердце',     c1: '#ffffff', c2: '#eef3f7', shape: 'heart' },
    { id: 'oval',       name: 'Розовая овальная', c1: '#f3a7b9', c2: '#ffffff', shape: 'oval' },
    { id: 'round',      name: 'Круглая шляпная',  c1: '#e8dccb', c2: '#f4ece1', shape: 'round' },
    { id: 'window',     name: 'Белая с окошком',  c1: '#ffffff', c2: '#cfeeff', shape: 'window' },
    { id: 'whitebox',   name: 'Белая классика',   c1: '#ffffff', c2: '#eef3f7', shape: 'rect' }
  ];
  var byId = {}; KB.list.forEach(function(b){ byId[b.id] = b; });
  var st = { items: {}, box: 'pinkheart' };
  try { var sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv && sv.items){ for (var k in sv.items) if (byId[k] && sv.items[k] > 0) st.items[k] = Math.min(99, sv.items[k] | 0); if (BOXES.some(function(b){ return b.id === sv.box; })) st.box = sv.box; } } catch (e) {}
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function total(){ var n = 0; for (var k in st.items) n += st.items[k]; return n; }
  function $(s, r){ return (r || document).querySelector(s); }
  function icon(shape, c1, c2){
    var p = { heart: '<path d="M24 41C12 33 6 25 6 17.5 6 11.6 10.4 8 15.4 8c3.6 0 6.6 1.9 8.6 4.8C26 9.9 29 8 32.6 8 37.6 8 42 11.6 42 17.5 42 25 36 33 24 41Z"/>', oval: '<ellipse cx="24" cy="25" rx="19" ry="13"/>', round: '<circle cx="24" cy="24" r="16"/>', window: '<rect x="7" y="9" width="34" height="30" rx="2.5"/>', rect: '<rect x="7" y="9" width="34" height="30" rx="2.5"/>' }[shape];
    var extra = shape === 'window' ? '<rect x="14" y="15.5" width="20" height="17" rx="1.5" fill="' + c2 + '" stroke="none"/>' : shape === 'oval' ? '<path d="M5.6 28.5c4 5.4 11 8.5 18.4 8.5s14.4-3.1 18.4-8.5" fill="none" stroke="#fff" stroke-width="3"/>' : '';
    return '<svg viewBox="0 0 48 48" aria-hidden="true"><g fill="' + c1 + '" stroke="rgba(58,13,36,.18)" stroke-width="1.2">' + p + '</g>' + extra + '</svg>';
  }
  /* ---------- markup ---------- */
  var cartBtn = $('#cartBtn'), badge = $('#cartN');
  var dr = document.createElement('div'); dr.id = 'set'; dr.setAttribute('aria-hidden', 'true');
  dr.innerHTML =
    '<div class="set-bg" data-close></div>' +
    '<section class="set-p" role="dialog" aria-modal="true" aria-labelledby="setT">' +
      '<header class="set-h"><div><span class="set-k">Ваш набор</span><h2 id="setT">Собери набор</h2></div><button class="set-x" type="button" data-close aria-label="Закрыть">×</button></header>' +
      '<div class="set-body">' +
        '<div class="set-stage"><canvas id="boxCv" aria-label="3D-модель коробки. Тяните, чтобы повернуть"></canvas><div class="set-load" id="boxLd"><i></i>Готовим коробку…</div>' +
          '<div class="set-tools"><button type="button" class="chip" id="lidBtn">Закрыть крышку</button><span class="set-tip">Тяните, чтобы повернуть</span></div>' +
          '<div class="set-empty" id="setEmpty">Добавьте клубнику — она упадёт в коробку</div></div>' +
        '<div class="set-side">' +
          '<h3>Форма коробки</h3><div class="boxes" id="boxList" role="radiogroup" aria-label="Форма коробки"></div>' +
          '<h3>Клубника в наборе <b id="setCnt"></b></h3><ul class="set-list" id="setList"></ul>' +
          '<div class="set-add" id="setAdd"></div>' +
          '<p class="set-note">Вместимость коробки и цену подтвердим в Telegram.</p>' +
          '<div class="set-cta"><a class="btn btn-solid" id="setSend" target="_blank" rel="noopener" href="' + TG + '">Отправить в Telegram</a><button class="btn btn-ghost2" type="button" id="setCopy">Скопировать заказ</button></div>' +
        '</div>' +
      '</div>' +
    '</section>';
  document.body.appendChild(dr);
  var boxList = $('#boxList'), list = $('#setList'), addRow = $('#setAdd');
  boxList.innerHTML = BOXES.map(function(b){ return '<button type="button" role="radio" class="bx" data-box="' + b.id + '">' + icon(b.shape, b.c1, b.c2) + '<span>' + b.name + '</span></button>'; }).join('');
  addRow.innerHTML = '<span>Добавить ещё:</span><div class="set-mini">' + KB.list.map(function(b){ return '<button type="button" class="mini" data-add="' + b.id + '" title="' + b.plain + '" aria-label="Добавить: ' + b.plain + '"><img data-src="' + b.poster + '" alt=""></button>'; }).join('') + '</div>';
  function boxName(){ for (var i = 0; i < BOXES.length; i++) if (BOXES[i].id === st.box) return BOXES[i].name; return ''; }
  function orderText(){
    var lines = ['Здравствуйте! Хочу собрать набор клубники в шоколаде.', 'Коробка: «' + boxName() + '».'];
    KB.list.forEach(function(b){ if (st.items[b.id]) lines.push('— ' + b.plain + ' × ' + st.items[b.id]); });
    lines.push('Всего ягод: ' + total() + '.', 'Подскажите, пожалуйста, цену и сроки.'); return lines.join('\n');
  }
  function render(){
    var n = total(); badge.textContent = n; badge.classList.toggle('on', n > 0); cartBtn.setAttribute('aria-label', 'Набор: ' + n + ' шт.');
    $('#setCnt').textContent = n ? '· ' + n : '';
    $('#setEmpty').classList.toggle('on', !n);
    [].forEach.call(boxList.children, function(el){ var on = el.getAttribute('data-box') === st.box; el.classList.toggle('on', on); el.setAttribute('aria-checked', on); });
    list.innerHTML = KB.list.filter(function(b){ return st.items[b.id]; }).map(function(b){
      return '<li><img src="' + b.poster + '" alt=""><span class="snm">' + b.plain + '</span><span class="qty"><button type="button" data-dec="' + b.id + '" aria-label="Меньше">−</button><b>' + st.items[b.id] + '</b><button type="button" data-inc="' + b.id + '" aria-label="Больше">+</button></span><button type="button" class="rm" data-rm="' + b.id + '" aria-label="Убрать">×</button></li>';
    }).join('') || '<li class="none">Пока пусто — нажмите «Добавить в набор» под клубникой.</li>';
    var send = $('#setSend'); send.href = TG + '?text=' + encodeURIComponent(orderText()); send.classList.toggle('off', !n);
    save(); sync(true);
  }
  /* ---------- 3D ---------- */
  var viewer = null, vP = null;
  function loadViewer(){
    if (vP) return vP;
    var base = SCRIPT_SRC || (location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '') + 'js/cart.js');
    vP = import(new URL('box3d.js', base).href).then(function(M){
      viewer = M.createViewer($('#boxCv')); viewer.setBox(st.box); sync(false); $('#boxLd').classList.add('gone'); window.__box = viewer; window.__boxReady = true; return viewer;
    }).catch(function(e){ $('#boxLd').innerHTML = 'Не удалось загрузить 3D — набор всё равно можно отправить'; console.warn(e); });
    return vP;
  }
  function sync(drop){ if (!viewer) return; viewer.setBox(st.box); viewer.setItems(KB.list.filter(function(b){ return st.items[b.id]; }).map(function(b){ return { id: b.id, qty: st.items[b.id], poster: b.poster, aspect: b.aspect, bx: b.bx }; }), drop); }
  /* ---------- open / close ---------- */
  var lastFocus = null;
  function open(){ [].forEach.call(dr.querySelectorAll('img[data-src]'), function(im){ im.src = im.getAttribute('data-src'); im.removeAttribute('data-src'); }); lastFocus = document.activeElement; dr.classList.add('open'); dr.setAttribute('aria-hidden', 'false'); document.documentElement.classList.add('set-open'); loadViewer().then(function(v){ if (v) v.start(); }); setTimeout(function(){ var x = $('.set-x'); if (x) x.focus({ preventScroll: true }); }, 60); }
  function close(){ dr.classList.remove('open'); dr.setAttribute('aria-hidden', 'true'); document.documentElement.classList.remove('set-open'); if (viewer) setTimeout(function(){ if (!dr.classList.contains('open')) viewer.stop(); }, 600); if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); }
  cartBtn.addEventListener('click', open);
  cartBtn.addEventListener('pointerenter', function(){ if (!vP) import(new URL('three.module.min.js', SCRIPT_SRC || location.href).href).catch(function(){}); }, { once: true });
  dr.addEventListener('click', function(e){
    var t = e.target.closest('[data-close],[data-box],[data-inc],[data-dec],[data-rm],[data-add]'); if (!t) return;
    if (t.hasAttribute('data-close')) return close();
    var id;
    if ((id = t.getAttribute('data-box'))){ st.box = id; render(); if (viewer) viewer.toggleLid(true), lidLabel(); return; }
    if ((id = t.getAttribute('data-inc')) || (id = t.getAttribute('data-add'))){ st.items[id] = Math.min(99, (st.items[id] || 0) + 1); render(); if (viewer){ viewer.toggleLid(true); lidLabel(); } return; }
    if ((id = t.getAttribute('data-dec'))){ st.items[id] = (st.items[id] || 0) - 1; if (st.items[id] <= 0) delete st.items[id]; render(); return; }
    if ((id = t.getAttribute('data-rm'))){ delete st.items[id]; render(); return; }
  });
  function lidLabel(){ $('#lidBtn').textContent = viewer && !viewer.lidOpen ? 'Открыть крышку' : 'Закрыть крышку'; }
  $('#lidBtn').addEventListener('click', function(){ if (viewer){ viewer.toggleLid(); lidLabel(); } });
  addEventListener('keydown', function(e){ if (e.key === 'Escape' && dr.classList.contains('open')) close(); });
  $('#setSend').addEventListener('click', function(e){ if (!total()){ e.preventDefault(); return; } });
  $('#setCopy').addEventListener('click', function(){
    var txt = orderText(), b = this;
    function done(ok){ b.textContent = ok ? 'Скопировано ✓' : 'Выделите и скопируйте'; setTimeout(function(){ b.textContent = 'Скопировать заказ'; }, 2200); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function(){ done(true); }, fallback); else fallback();
    function fallback(){ var ta = document.createElement('textarea'); ta.value = txt; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} ta.remove(); done(ok); }
  });
  /* ---------- add to set (from hero + cards) with a fly-to-cart animation ---------- */
  function fly(fromEl, poster){
    var r = fromEl.getBoundingClientRect(), c = cartBtn.getBoundingClientRect(); if (!r.width || !c.width) return;
    var im = document.createElement('img'); im.src = poster; im.className = 'flyb'; var h = Math.min(r.height, 220), w = h * .733;
    im.style.cssText = 'left:' + (r.left + r.width / 2 - w / 2) + 'px;top:' + (r.top + r.height / 2 - h / 2) + 'px;width:' + w + 'px;height:' + h + 'px';
    document.body.appendChild(im);
    var dx = c.left + c.width / 2 - (r.left + r.width / 2), dy = c.top + c.height / 2 - (r.top + r.height / 2), s = 34 / h;
    if (!im.animate){ im.remove(); bump(); return; }
    var a = im.animate([{ transform: 'translate(0,0) scale(1) rotate(0)', opacity: 1 }, { transform: 'translate(' + dx * .45 + 'px,' + (dy * .45 - 120) + 'px) scale(' + (.55 + s * .45) + ') rotate(-14deg)', opacity: 1, offset: .55 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ') rotate(-30deg)', opacity: .2 }], { duration: 820, easing: 'cubic-bezier(.45,0,.2,1)' });
    a.onfinish = function(){ im.remove(); bump(); };
  }
  function bump(){ if (cartBtn.animate) cartBtn.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }
  function add(id, fromEl){ st.items[id] = Math.min(99, (st.items[id] || 0) + 1); render(); var b = byId[id]; if (fromEl) fly(fromEl, b.poster); toast(b.plain); }
  var tEl = document.createElement('div'); tEl.className = 'set-toast'; tEl.setAttribute('role', 'status'); document.body.appendChild(tEl); var tT = 0;
  function toast(name){ tEl.innerHTML = '«' + name + '» в наборе · <button type="button">Открыть набор</button>'; tEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function(){ tEl.classList.remove('on'); }, 2600); }
  tEl.addEventListener('click', function(e){ if (e.target.closest('button')){ tEl.classList.remove('on'); open(); } });
  document.addEventListener('click', function(e){
    var t = e.target.closest('[data-addset]'); if (!t) return; e.preventDefault();
    var id = t.getAttribute('data-addset'); if (id === 'active') id = KB.list[KB.active()].id;
    var src = t.getAttribute('data-addset') === 'active' ? KB.el(KB.active()) : (t.closest('.card') && t.closest('.card').querySelector('.ph img')) || t;
    add(id, src);
  });
  window.__cart = { open: open, close: close, add: add, state: function(){ return JSON.parse(JSON.stringify(st)); }, text: orderText };
  render();
})();
