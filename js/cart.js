/* «Собери набор»: cart (localStorage), add-to-set animation, drawer with the 3D box builder and Telegram order. */
(function(){
  var KB = window.__KB; if (!KB) return;
  var TG = 'https://t.me/shokoklubnika', KEY = 'kvsh-set-v1', SCRIPT_SRC = document.currentScript && document.currentScript.src;
  // number of places in every box (counted on the layout photos; editable): berries beyond this do not fit
  var CAP = { kraft20: 10, kraft10: 4, goldheart: 11, redL: 13, redM: 10, redS: 7 };
  // displayed berry count where it differs from the number of places (kraft 20×12 holds 8–10 berries, up to 10 places in the builder)
  var CAP_LABEL = { kraft20: '8–10 ягод' };
  var BOXES = [
    { id: 'kraft20',   name: 'Крафт с окном 20×12', size: '20×12×4 см',   c1: '#c39a6b', c2: '#fff2f8', shape: 'window' },
    { id: 'kraft10',   name: 'Мини крафт с окном',  size: '10×8×3,5 см',  c1: '#c39a6b', c2: '#fff2f8', shape: 'window' },
    { id: 'goldheart', name: 'Золотое сердце',      size: '21,5×20×5 см', c1: '#d6aa52', c2: '#ffffff', shape: 'heart' },
    { id: 'redL',      name: 'Красное сердце L',    size: '21×19×9 см',   c1: '#c3141c', c2: '#ffffff', shape: 'heart' },
    { id: 'redM',      name: 'Красное сердце M',    size: '18×17×7,5 см', c1: '#c3141c', c2: '#ffffff', shape: 'heart' },
    { id: 'redS',      name: 'Красное сердце S',    size: '15,5×14×6 см', c1: '#c3141c', c2: '#ffffff', shape: 'heart' }
  ];
  var BP = KB.boxPrices || {};
  var money = function(v){ return (Math.round(v * 100) / 100).toString().replace('.', ',') + '\u00a0р'; };
  var byId = {}; KB.list.forEach(function(b){ byId[b.id] = b; });
  var st = { items: {}, box: 'kraft20' };
  try { var sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv && sv.items){ for (var k in sv.items) if (byId[k] && sv.items[k] > 0) st.items[k] = Math.min(99, sv.items[k] | 0); if (BOXES.some(function(b){ return b.id === sv.box; })) st.box = sv.box; } } catch (e) {}
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function total(){ var n = 0; for (var k in st.items) n += st.items[k]; return n; }
  function cap(){ return CAP[st.box] || 12; }
  function bigger(){ var best = null; BOXES.forEach(function(b){ if (CAP[b.id] > cap() && (!best || CAP[b.id] < CAP[best.id])) best = b; }); return best; }
  function plural(n, a, b, c){ var m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; }
  function berries(n){ return n + ' ' + plural(n, 'ягода', 'ягоды', 'ягод'); }
  function boxBerries(id){ return CAP_LABEL[id] || berries(CAP[id]); }
  function fullMsg(){ var bg = bigger(); return 'Коробка заполнена: ' + (CAP_LABEL[st.box] ? boxBerries(st.box) : cap() + ' из ' + cap()) + '. ' + (bg ? 'Хотите больше — выберите «' + bg.name + '» (' + boxBerries(bg.id) + ').' : 'Это самая большая коробка. Нужно больше — напишите нам, соберём второй набор.'); }
  function boxObj(){ for (var i = 0; i < BOXES.length; i++) if (BOXES[i].id === st.box) return BOXES[i]; return BOXES[0]; }
  function customText(){ var lines = ['Здравствуйте! Нужна коробка другой формы или размера.']; var any = false;
    KB.list.forEach(function(b){ if (st.items[b.id]){ if (!any){ lines.push('Хочу положить в неё:'); any = true; } lines.push('— ' + b.plain + ' × ' + st.items[b.id]); } });
    lines.push(any ? 'Всего ягод: ' + total() + '.' : 'Сколько ягод нужно — подскажу.'); lines.push('Повод / пожелания к коробке: '); return lines.join('\n'); }
  function $(s, r){ return (r || document).querySelector(s); }
  function icon(id, shape){
    var gid = 'bxG_' + id;
    if (shape === 'window'){
      var mini = id === 'kraft10';
      var bx = mini ? 10 : 5, bw = mini ? 28 : 38, by = mini ? 10 : 9, bh = mini ? 28 : 30;
      var wx = mini ? 15.5 : 11.5, ww = mini ? 17 : 25, wy = mini ? 15.5 : 14.5, wh = mini ? 17 : 19;
      return '<svg viewBox="0 0 48 48" aria-hidden="true">' +
        '<defs>' +
          '<linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e5be90"/><stop offset="55%" stop-color="#c9955d"/><stop offset="100%" stop-color="#a56e39"/></linearGradient>' +
          '<linearGradient id="' + gid + 'w" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="55%" stop-color="#fff0f8"/><stop offset="100%" stop-color="#ffd5ec"/></linearGradient>' +
        '</defs>' +
        '<rect x="' + bx + '" y="' + (by + 2) + '" width="' + bw + '" height="' + bh + '" rx="5" fill="rgba(90,32,10,.16)"/>' +
        '<rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" rx="5" fill="url(#' + gid + ')" stroke="#8c5827" stroke-opacity=".35" stroke-width="1"/>' +
        '<rect x="' + (bx + 1.5) + '" y="' + (by + 1.5) + '" width="' + (bw - 3) + '" height="' + (bh - 3) + '" rx="3.8" fill="none" stroke="rgba(255,244,230,.55)" stroke-width="1"/>' +
        '<rect x="' + wx + '" y="' + wy + '" width="' + ww + '" height="' + wh + '" rx="3" fill="url(#' + gid + 'w)" stroke="rgba(140,88,39,.3)" stroke-width="1"/>' +
        '<path d="M' + (wx + 2.5) + ' ' + (wy + wh - 3) + 'L' + (wx + ww * 0.48) + ' ' + (wy + 2.5) + 'H' + (wx + ww * 0.68) + 'L' + (wx + 6.5) + ' ' + (wy + wh - 3) + 'Z" fill="rgba(255,255,255,.85)"/>' +
        '<circle cx="' + (wx + ww * 0.66) + '" cy="' + (wy + wh * 0.62) + '" r="2.2" fill="#ff3db8" fill-opacity=".35"/>' +
      '</svg>';
    }
    var gold = id === 'goldheart';
    var sc = id === 'redS' ? 0.86 : id === 'redM' ? 0.93 : 1;
    var s1 = gold ? '#ffe9a3' : '#ff5e7e';
    var s2 = gold ? '#e0ab43' : '#e0163b';
    var s3 = gold ? '#9f6a14' : '#8c071f';
    var stCol = gold ? 'rgba(130,82,12,.38)' : 'rgba(110,6,26,.35)';
    return '<svg viewBox="0 0 48 48" aria-hidden="true">' +
      '<defs>' +
        '<linearGradient id="' + gid + '" x1="15%" y1="5%" x2="85%" y2="95%"><stop offset="0%" stop-color="' + s1 + '"/><stop offset="52%" stop-color="' + s2 + '"/><stop offset="100%" stop-color="' + s3 + '"/></linearGradient>' +
      '</defs>' +
      '<g transform="translate(24 24) scale(' + sc + ') translate(-24 -24)">' +
        '<path d="M24 43C11.8 34.8 5.5 26.6 5.5 18.7 5.5 12.6 10.1 8.8 15.3 8.8c3.7 0 6.7 2 8.7 4.9 2-2.9 5-4.9 8.7-4.9 5.2 0 9.8 3.8 9.8 9.9 0 7.9-6.3 16.1-18.5 24.3Z" fill="rgba(90,10,40,.16)"/>' +
        '<path d="M24 41.2C11.8 33 5.5 24.8 5.5 16.9 5.5 10.8 10.1 7 15.3 7c3.7 0 6.7 2 8.7 4.9 2-2.9 5-4.9 8.7-4.9 5.2 0 9.8 3.8 9.8 9.9 0 7.9-6.3 16.1-18.5 24.3Z" fill="url(#' + gid + ')" stroke="' + stCol + '" stroke-width="1"/>' +
        '<path d="M11.2 15.2c.5-3.2 2.9-5.1 5.8-5.1 1.6 0 3 .6 4.1 1.7" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="2.4" stroke-linecap="round"/>' +
        '<circle cx="10.8" cy="19.6" r="1.3" fill="rgba(255,255,255,.65)"/>' +
      '</g>' +
    '</svg>';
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
          '<div class="set-empty" id="setEmpty">Добавьте клубнику — она появится в коробке</div><div class="set-fill" id="setFill" aria-live="polite"><b id="fillN"></b><i><s id="fillBar"></s></i><span id="fillT"></span></div></div>' +
        '<div class="set-side">' +
          '<div class="set-sec set-sec-berries">' +
            '<div class="set-sh"><h3>Клубника в наборе</h3><b class="set-cnt" id="setCnt"></b></div>' +
            '<div class="set-prog" id="setProg" aria-hidden="true"><span id="sideBar"></span></div>' +
            '<p class="set-warn" id="setWarn" role="alert"></p>' +
            '<ul class="set-list" id="setList"></ul>' +
            '<div class="set-add" id="setAdd"></div>' +
          '</div>' +
          '<div class="set-sec set-sec-boxes">' +
            '<div class="set-sh"><h3>Выберите коробку</h3></div>' +
            '<div class="boxes" id="boxList" role="radiogroup" aria-label="Коробка"></div>' +
            '<a class="bx-custom" id="customBox" target="_blank" rel="noopener noreferrer" href="' + TG + '"><i aria-hidden="true">✦</i><span><b>Коробка своей формы</b>Нужна другая форма или размер? Напишите нам — подберём коробку под ваш повод и количество ягод.</span><em aria-hidden="true">→</em></a>' +
          '</div>' +
          '<div class="set-sum none" id="setSum" aria-live="polite"></div>' +
          '<p class="set-note">Сроки и доставку уточним в Telegram. Не нашли подходящую коробку? <a id="customBox2" target="_blank" rel="noopener noreferrer" href="' + TG + '">Закажите коробку своей формы</a>.</p>' +
          '<div class="set-cta"><a class="btn btn-solid" id="setSend" target="_blank" rel="noopener noreferrer" href="' + TG + '">Отправить в Telegram</a><button class="btn btn-ghost2" type="button" id="setCopy">Скопировать заказ</button></div>' +
        '</div>' +
      '</div>' +
    '</section>';
  document.body.appendChild(dr);
  var boxList = $('#boxList'), list = $('#setList'), addRow = $('#setAdd');
  boxList.innerHTML = BOXES.map(function(b){ return '<button type="button" role="radio" class="bx" data-box="' + b.id + '">' + icon(b.id, b.shape) + '<span class="bx-in"><b>' + b.name + '</b><em>' + b.size + ' · ' + boxBerries(b.id) + '</em>' + (BP[b.id] ? '<u class="bxp">' + money(BP[b.id]) + '</u>' : '') + '</span></button>'; }).join('');
  addRow.innerHTML = '<span class="set-add-lbl">Добавить ещё:</span><div class="set-mini">' + KB.list.map(function(b){ return '<button type="button" class="mini" data-add="' + b.id + '" title="' + b.plain + '" aria-label="Добавить: ' + b.plain + '"><img data-src="' + b.poster + '" alt=""></button>'; }).join('') + '</div>';
  /* box prices (from the BOX_PRICES constant in index.html): fixed price per box, independent of the chocolate */
  function boxPrice(){ return BP[st.box] || 0; }
  function boxCount(){ return 1; }            // the builder holds one box
  function sums(){ var n = total(), boxes = n ? boxCount() : 0, price = boxPrice(); return { price: price, boxes: boxes, now: price * boxes, n: n }; }
  function boxName(){ for (var i = 0; i < BOXES.length; i++) if (BOXES[i].id === st.box) return BOXES[i].name; return ''; }
  function orderText(){
    var lines = ['Здравствуйте! Хочу собрать набор клубники в шоколаде.', 'Коробка: «' + boxName() + '» (' + boxObj().size + ') — ' + (CAP_LABEL[st.box] || cap() + ' мест') + ', заполнено ' + Math.min(total(), cap()) + ' из ' + cap() + '.'];
    KB.list.forEach(function(b){ var q = st.items[b.id]; if (!q) return; lines.push('— ' + b.plain + ' × ' + q); });
    lines.push('Всего ягод: ' + total() + '.');
    var S = sums(); lines.push('Цена коробки: ' + money(S.price) + '.');
    if (S.n) lines.push('Итого: ' + money(S.now) + (S.boxes > 1 ? ' (' + S.boxes + ' × ' + money(S.price) + ')' : '') + '.');
    if (total() > cap()) lines.push('Не помещается в коробку: ' + (total() - cap()) + ' — подскажите, как лучше (вторая коробка или другая).');
    else if (total() < cap()) lines.push('Свободных мест: ' + (cap() - total()) + '.');
    lines.push('Подскажите, пожалуйста, сроки и доставку.'); return lines.join('\n');
  }
  function render(){
    var n = total(); badge.textContent = n; badge.classList.toggle('on', n > 0); cartBtn.setAttribute('aria-label', 'Набор: ' + n + ' шт.');
    var c = cap(), over = n > c, left = c - n, pct = Math.min(100, n / c * 100) + '%';
    var cnt = $('#setCnt'); cnt.textContent = n + ' из ' + c; cnt.classList.toggle('full', n === c); cnt.classList.toggle('over', over);
    var prog = $('#setProg'); prog.classList.toggle('full', n === c); prog.classList.toggle('over', over); $('#sideBar').style.width = pct;
    $('#fillN').textContent = Math.min(n, c) + ' из ' + c; $('#fillBar').style.width = pct;
    $('#fillT').textContent = over ? 'Не помещается: ' + (n - c) : left > 0 ? 'Можно добавить ещё: ' + left : 'Коробка заполнена ✓';
    var fe = $('#setFill'); fe.classList.toggle('full', n === c); fe.classList.toggle('over', over);
    var bg = bigger(), w = $('#setWarn');
    w.textContent = over ? 'В коробку «' + boxName() + '» помещается ' + boxBerries(st.box) + ', а в наборе ' + n + '. Уберите ' + (n - c) + (bg && CAP[bg.id] >= n ? ' или выберите «' + bg.name + '» (' + boxBerries(bg.id) + ').' : ' или напишите нам — соберём вторую коробку.') : '';
    w.classList.toggle('on', over);
    [].forEach.call(dr.querySelectorAll('[data-inc],[data-add]'), function(el){ el.classList.toggle('dis', n >= c); el.setAttribute('aria-disabled', n >= c); });
    $('#setEmpty').classList.toggle('on', !n);
    [].forEach.call(boxList.children, function(el){ var on = el.getAttribute('data-box') === st.box; el.classList.toggle('on', on); el.setAttribute('aria-checked', on); });
    list.innerHTML = KB.list.filter(function(b){ return st.items[b.id]; }).map(function(b){
      return '<li><span class="set-th"><img src="' + b.poster + '" alt=""></span><span class="snm">' + b.plain + '</span><span class="qty"><button type="button" class="q-dec" data-dec="' + b.id + '" aria-label="Меньше">−</button><b>' + st.items[b.id] + '</b><button type="button" class="q-inc" data-inc="' + b.id + '" aria-label="Больше">+</button></span><button type="button" class="rm" data-rm="' + b.id + '" aria-label="Убрать">×</button></li>';
    }).join('') || '<li class="none">Пока пусто. Нажмите «Добавить в набор» под любой клубникой или выберите ниже.</li>';
    var S = sums(), se = $('#setSum'); se.classList.toggle('none', !S.n);
    se.classList.toggle('none', !S.price);
    se.innerHTML = S.price ? '<span>Итого</span><b>' + money(S.price * boxCount()) + '</b><em>' + boxName() + ' — ' + money(S.price) + ' за коробку' + (S.n ? '' : ' · добавьте клубнику') + '</em>' : '';
    var ch = TG + '?text=' + encodeURIComponent(customText()); $('#customBox').href = ch; $('#customBox2').href = ch;
    var send = $('#setSend'); send.href = TG + '?text=' + encodeURIComponent(orderText()); send.classList.toggle('off', !n);
    save(); sync(true);
  }
  /* ---------- 3D ---------- */
  var viewer = null, vP = null;
  function loadViewer(){
    if (vP) return vP;
    var base = SCRIPT_SRC || (location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '') + 'js/cart.js');
    vP = import(new URL('box3d.js', base).href).then(function(M){
      viewer = M.createViewer($('#boxCv')); viewer.setBox(st.box, cap()); sync(false); $('#boxLd').classList.add('gone'); window.__box = viewer; window.__boxReady = true; return viewer;
    }).catch(function(e){ $('#boxLd').innerHTML = 'Не удалось загрузить 3D — набор всё равно можно отправить';  });
    return vP;
  }
  function sync(drop){ if (!viewer) return; viewer.setBox(st.box, cap()); viewer.setItems(KB.list.filter(function(b){ return st.items[b.id]; }).map(function(b){ return { id: b.id, qty: st.items[b.id], poster: b.poster, aspect: b.aspect, bx: b.bx }; }), drop); }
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
    if ((id = t.getAttribute('data-box'))){ st.box = id; render(); if (viewer) viewer.toggleLid(true), lidLabel(); if (total() > cap()) toast(null, 'В эту коробку помещается ' + boxBerries(st.box) + ', а в наборе ' + total() + '.'); return; }
    if ((id = t.getAttribute('data-inc')) || (id = t.getAttribute('data-add'))){ if (total() >= cap()){ toast(null, fullMsg()); var fe = $('#setFill'); if (fe.animate) fe.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 320 }); return; } st.items[id] = Math.min(99, (st.items[id] || 0) + 1); render(); if (viewer){ viewer.toggleLid(true); lidLabel(); } return; }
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
  function add(id, fromEl){
    if (total() >= cap()){ toast(null, fullMsg()); return false; }
    st.items[id] = Math.min(99, (st.items[id] || 0) + 1); render(); var b = byId[id]; if (fromEl) fly(fromEl, b.poster); toast(b.plain); return true;
  }
  var tEl = document.createElement('div'); tEl.className = 'set-toast'; tEl.setAttribute('role', 'status'); document.body.appendChild(tEl); var tT = 0;
  function toast(name, msg){ var n = total(), c = cap(); tEl.classList.toggle('warn', !!msg); tEl.innerHTML = (msg ? msg : '«' + name + '» в наборе · ' + Math.min(n, c) + ' из ' + c) + ' <button type="button">' + (msg ? 'Сменить коробку' : 'Открыть набор') + '</button>'; tEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function(){ tEl.classList.remove('on'); }, 2600); }
  tEl.addEventListener('click', function(e){ if (e.target.closest('button')){ tEl.classList.remove('on'); open(); } });
  document.addEventListener('click', function(e){
    var t = e.target.closest('[data-addset]'); if (!t) return; e.preventDefault();
    var id = t.getAttribute('data-addset'); if (id === 'active') id = KB.list[KB.active()].id;
    var src = t.getAttribute('data-addset') === 'active' ? KB.el(KB.active()) : (t.closest('.card') && t.closest('.card').querySelector('.ph img')) || t;
    add(id, src);
  });
  window.__cart = { open: open, close: close, add: add, cap: cap, CAP: CAP, total: total, state: function(){ return JSON.parse(JSON.stringify(st)); }, text: orderText, sums: sums, boxPrice: boxPrice, customText: customText, BOXES: BOXES };
  render();
  if (/[?&]set=open(?:&|$)/.test(location.search)){ try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {} setTimeout(open, 0); }   // link from the 404 page: open the box builder
})();
