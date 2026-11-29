/* Kedatangan Jepang ke Indonesia — interaksi halaman */
(function(){
'use strict';
var NS = 'http://www.w3.org/2000/svg';
var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function $(s, r){ return (r||document).querySelector(s); }
function $$(s, r){ return Array.prototype.slice.call((r||document).querySelectorAll(s)); }
function el(tag, attrs, parent){
  var e = document.createElementNS(NS, tag);
  for (var k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
function store(k, v){ try{ if(v===undefined) return localStorage.getItem(k); localStorage.setItem(k, v); }catch(e){ return null; } }

/* ================= PETA ================= */
function drawBase(svg, base, hl){
  el('rect', {x:-base.w*2, y:-base.h*2, width:base.w*5, height:base.h*5, 'class':'sea'}, svg);
  el('path', {d:base.grat, 'class':'grat', 'vector-effect':'non-scaling-stroke'}, svg);
  var g = el('g', {}, svg);
  base.land.forEach(function(c){
    var cls = 'land' + (hl && hl[c.n] ? ' ' + hl[c.n] : '');
    var p = el('path', {d:c.d, 'class':cls, 'vector-effect':'non-scaling-stroke'}, g);
    var t = el('title', {}, p); t.textContent = c.n;
  });
}
function routePath(pts, bend){
  if (pts.length === 2){
    var a = pts[0], b = pts[1];
    var mx = (a[0]+b[0])/2, my = (a[1]+b[1])/2, dx = b[0]-a[0], dy = b[1]-a[1];
    var c = bend == null ? .18 : bend;
    var cx = mx - dy*c, cy = my + dx*c;
    return {d:'M'+a[0]+','+a[1]+' Q'+cx.toFixed(1)+','+cy.toFixed(1)+' '+b[0]+','+b[1], ang:Math.atan2(b[1]-cy, b[0]-cx), end:b};
  }
  var d = 'M'+pts[0][0]+','+pts[0][1];
  for (var i=0;i<pts.length-1;i++){
    var p0 = pts[i-1]||pts[i], p1 = pts[i], p2 = pts[i+1], p3 = pts[i+2]||p2;
    var c1 = [p1[0]+(p2[0]-p0[0])/6, p1[1]+(p2[1]-p0[1])/6];
    var c2 = [p2[0]-(p3[0]-p1[0])/6, p2[1]-(p3[1]-p1[1])/6];
    d += ' C'+c1[0].toFixed(1)+','+c1[1].toFixed(1)+' '+c2[0].toFixed(1)+','+c2[1].toFixed(1)+' '+p2[0]+','+p2[1];
    if (i===pts.length-2) var ang = Math.atan2(p2[1]-c2[1], p2[0]-c2[0]);
  }
  return {d:d, ang:ang, end:pts[pts.length-1]};
}

function MapModule(root, def){
  var self = this;
  this.def = def; this.base = MAPS[def.base]; this.root = root;
  var base = this.base;
  root.innerHTML = '';
  var stage = document.createElement('div'); stage.className = 'stage';
  stage.style.setProperty('--ar', (base.w/base.h).toFixed(3));
  root.appendChild(stage);
  var svg = el('svg', {'class':'map', viewBox:'0 0 '+base.w+' '+base.h, preserveAspectRatio:'xMidYMid meet', role:'img', 'aria-label':'Peta interaktif'});
  stage.appendChild(svg);
  drawBase(svg, base, def.hl);
  this.gR = el('g', {}, svg); this.gH = el('g', {}, svg); this.gM = el('g', {}, svg);
  this.svg = svg; this.stage = stage;
  this.view = [0,0,base.w,base.h];

  var z = document.createElement('div'); z.className = 'zoom';
  z.innerHTML = '<button aria-label="Perbesar peta">+</button><button aria-label="Perkecil peta">−</button><button aria-label="Kembalikan tampilan" title="Kembalikan tampilan">⟲</button>';
  stage.appendChild(z);
  var zb = $$('button', z);
  zb[0].onclick = function(){ self.zoomBy(.65); };
  zb[1].onclick = function(){ self.zoomBy(1.5); };
  zb[2].onclick = function(){ self.goView(self.curView, true); };
  var hint = document.createElement('div'); hint.className = 'hint'; hint.textContent = 'Seret peta untuk menggeser'; stage.appendChild(hint);

  // panel
  var panel = document.createElement('div'); panel.className = 'panel';
  panel.innerHTML = '<div class="when"></div><h4></h4><div class="txt"></div>' +
    (def.free ? '' : '<div class="ctrl"><button class="prev">Sebelumnya</button><button class="next play">Lanjut</button><button class="auto">Putar otomatis</button></div><div class="dots"></div>');
  root.appendChild(panel);
  this.panel = panel;
  if (!def.free){
    var dots = $('.dots', panel);
    def.steps.forEach(function(s, i){
      var b = document.createElement('button'); b.setAttribute('aria-label', 'Langkah '+(i+1)+': '+s.title);
      b.onclick = function(){ self.stop(); self.show(i); };
      dots.appendChild(b);
    });
    $('.prev', panel).onclick = function(){ self.stop(); self.show(self.i-1); };
    $('.next', panel).onclick = function(){ self.stop(); self.show(self.i+1); };
    $('.auto', panel).onclick = function(){ self.timer ? self.stop() : self.play(); };
  }

  // pan
  var drag = null;
  svg.addEventListener('pointerdown', function(e){
    if (e.target.closest('.mk')) return;
    drag = {x:e.clientX, y:e.clientY, v:self.view.slice(), id:e.pointerId};
    svg.classList.add('dragging');
  });
  window.addEventListener('pointermove', function(e){
    if (!drag || e.pointerId !== drag.id) return;
    var u = self.upp();
    self.view = [drag.v[0]-(e.clientX-drag.x)*u, drag.v[1]-(e.clientY-drag.y)*u, drag.v[2], drag.v[3]];
    self.applyView();
  });
  function end(){ drag = null; svg.classList.remove('dragging'); }
  window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  svg.addEventListener('wheel', function(e){
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault(); self.zoomBy(e.deltaY > 0 ? 1.2 : .83);
  }, {passive:false});

  if (window.ResizeObserver) new ResizeObserver(function(){ self.applyView(); }).observe(stage);

  if (def.free){
    this.renderFree();
  } else {
    this.i = -1;
    this.started = false;
    this.show(0, true);
  }
}
MapModule.prototype.upp = function(){
  var r = this.svg.getBoundingClientRect();
  if (!r.width) return 1;
  return Math.max(this.view[2]/r.width, this.view[3]/r.height);
};
MapModule.prototype.applyView = function(){
  var v = this.view;
  this.svg.setAttribute('viewBox', v.map(function(n){return n.toFixed(1);}).join(' '));
  var k = this.upp();
  this.svg.style.setProperty('--k', k.toFixed(3));
  $$('[data-x]', this.svg).forEach(function(g){
    g.setAttribute('transform', 'translate('+g.getAttribute('data-x')+','+g.getAttribute('data-y')+')'+(g.hasAttribute('data-r')?' rotate('+g.getAttribute('data-r')+')':'')+' scale('+k.toFixed(3)+')');
  });
};
MapModule.prototype.fitView = function(spec){
  var b = this.base, pts = b.pts;
  if (!spec) return [0,0,b.w,b.h];
  var xs=[], ys=[];
  spec.fit.forEach(function(p){ if (pts[p]){ xs.push(pts[p][0]); ys.push(pts[p][1]); } });
  var pad = spec.pad || 30;
  var x0 = Math.min.apply(0,xs)-pad, x1 = Math.max.apply(0,xs)+pad, y0 = Math.min.apply(0,ys)-pad, y1 = Math.max.apply(0,ys)+pad;
  var r = this.stage.getBoundingClientRect();
  var asp = r.width && r.height ? r.width/r.height : b.w/b.h;
  var w = x1-x0, h = y1-y0, cx = (x0+x1)/2, cy = (y0+y1)/2;
  if (w/h > asp) h = w/asp; else w = h*asp;
  return [cx-w/2, cy-h/2, w, h];
};
MapModule.prototype.goView = function(spec, animate){
  var self = this, to = this.fitView(spec), from = this.view.slice();
  if (!animate || reduce){ this.view = to; this.applyView(); return; }
  var t0 = performance.now(), dur = 900;
  cancelAnimationFrame(this.raf);
  (function step(t){
    var p = Math.min(1, (t-t0)/dur), e = p<.5 ? 4*p*p*p : 1-Math.pow(-2*p+2,3)/2;
    self.view = from.map(function(f,i){ return f + (to[i]-f)*e; });
    self.applyView();
    if (p<1) self.raf = requestAnimationFrame(step);
  })(t0);
};
MapModule.prototype.zoomBy = function(f){
  var v = this.view, cx = v[0]+v[2]/2, cy = v[1]+v[3]/2;
  var w = Math.max(this.base.w/14, Math.min(this.base.w*1.4, v[2]*f));
  var h = w * v[3]/v[2];
  this.view = [cx-w/2, cy-h/2, w, h];
  this.applyView();
};
MapModule.prototype.addMarker = function(m, opts){
  var self = this, xy = this.base.pts[m.p]; if (!xy) return;
  var g = el('g', {'class':'mk '+m.t+(opts.old?' old':''), 'data-x':xy[0], 'data-y':xy[1], tabindex:m.i?'0':'-1'}, this.gM);
  if (!opts.old && !opts.quiet) el('circle', {r:7, 'class':'pulse'}, g);
  if (m.s){
    el('path', {d:'M0,-9 L2.6,-3 9,-3 4,1.2 6,8 0,4 -6,8 -4,1.2 -9,-3 -2.6,-3Z', 'class':'star'}, g);
  } else {
    el('circle', {r:5.5, 'class':'dot'}, g);
  }
  if (m.l && !opts.nolabel){
    var a = m.a || 'r', tx=9, ty=4, anc='start';
    if (a==='l'){ tx=-9; anc='end'; } else if (a==='t'){ tx=0; ty=-12; anc='middle'; } else if (a==='b'){ tx=0; ty=19; anc='middle'; }
    var t = el('text', {x:tx, y:ty, 'text-anchor':anc}, g); t.textContent = m.l;
    if (m.d){ var d = el('text', {x:tx, y:ty+13, 'text-anchor':anc, 'class':'d'}, g); d.textContent = m.d; }
  }
  if (m.i){
    var open = function(){ self.showInfo(m); };
    g.addEventListener('click', open);
    g.addEventListener('keydown', function(e){ if (e.key==='Enter'||e.key===' '){ e.preventDefault(); open(); } });
  }
  return g;
};
MapModule.prototype.addRoute = function(r, opts){
  var pts = this.base.pts, list = r.f.map(function(p){ return pts[p]; });
  if (list.some(function(p){ return !p; })) return;
  var rp = routePath(list, r.c);
  var p = el('path', {d:rp.d, 'class':'route '+r.t+(opts.old?' old':''), pathLength:'1'}, this.gR);
  var col = {jp:'#C8102E', nl:'#E8892B', al:'#7FB8E6', id:'#2FA58A'}[r.t];
  var h = el('g', {'class':'head', 'data-x':rp.end[0], 'data-y':rp.end[1], 'data-r':(rp.ang*180/Math.PI).toFixed(1)}, this.gH);
  el('path', {d:'M-6,0 L-18,-6.5 L-14.5,0 L-18,6.5Z', fill:col, opacity:opts.old?.5:1}, h);
  if (opts.old || reduce || opts.instant){ p.classList.add('drawn'); p.style.transition = 'none'; }
  else {
    h.style.opacity = 0;
    p.getBoundingClientRect();
    var delay = opts.delay || 0;
    p.style.transitionDelay = delay+'ms';
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ p.classList.add('drawn'); h.style.transition = 'opacity .3s '+(delay+1100)+'ms'; h.style.opacity = 1; }); });
  }
  return p;
};
MapModule.prototype.clear = function(){ this.gR.innerHTML=''; this.gH.innerHTML=''; this.gM.innerHTML=''; };
MapModule.prototype.show = function(i, first){
  var steps = this.def.steps;
  if (i<0 || i>=steps.length) return;
  this.i = i;
  this.clear();
  var self = this, mk = {}, order = [];
  for (var s=0; s<=i; s++){
    (steps[s].routes||[]).forEach(function(r, ri){ self.addRoute(r, {old:s<i, delay:ri*350, instant:first}); });
    (steps[s].markers||[]).forEach(function(m){ if(!mk[m.p]) order.push(m.p); mk[m.p] = {m:m, cur:s===i}; });
  }
  order.forEach(function(p){ self.addMarker(mk[p].m, {old:!mk[p].cur}); });
  var st = steps[i];
  this.curView = st.view;
  this.goView(st.view, !first);
  this.renderPanel(st);
  var dots = $$('.dots button', this.panel);
  dots.forEach(function(d, k){ d.className = k===i ? 'on' : (k<i ? 'past' : ''); });
  $('.prev', this.panel).disabled = i===0;
  $('.next', this.panel).disabled = i===steps.length-1;
  $('.next', this.panel).textContent = i===steps.length-1 ? 'Selesai' : 'Lanjut';
};
MapModule.prototype.renderPanel = function(st){
  $('.when', this.panel).textContent = st.when;
  $('h4', this.panel).textContent = st.title;
  $('.txt', this.panel).innerHTML = st.html;
};
MapModule.prototype.showInfo = function(m){
  var self = this;
  $('.when', this.panel).textContent = 'Kisah dari ' + m.l;
  $('h4', this.panel).textContent = m.l;
  $('.txt', this.panel).innerHTML = (m.i.charAt(0)==='<' ? m.i : '<p>'+m.i+'</p>');
  if (!this.def.free){
    var b = document.createElement('button'); b.className = 'tk'; b.textContent = '← Kembali ke langkah ' + (this.i+1);
    b.onclick = function(){ self.renderPanel(self.def.steps[self.i]); };
    $('.txt', this.panel).appendChild(b);
  }
  $$('.mk', this.svg).forEach(function(g){ g.classList.remove('sel'); });
};
MapModule.prototype.renderFree = function(){
  var self = this, d = this.def;
  this.curView = d.view;
  this.renderPanel(d.intro);
  d.markers.forEach(function(m){ self.addMarker(m, {quiet:false}); });
  requestAnimationFrame(function(){ self.goView(d.view, false); });
};
MapModule.prototype.play = function(){
  var self = this, b = $('.auto', this.panel);
  b.textContent = 'Jeda';
  if (this.i >= this.def.steps.length-1) this.show(0);
  else this.show(this.i+1);
  this.timer = setInterval(function(){
    if (self.i >= self.def.steps.length-1) return self.stop();
    self.show(self.i+1);
  }, 5200);
};
MapModule.prototype.stop = function(){
  clearInterval(this.timer); this.timer = null;
  var b = this.panel && $('.auto', this.panel); if (b) b.textContent = 'Putar otomatis';
};

function initMaps(){
  $$('.mapmod[data-map]').forEach(function(node){
    var def = DATA.maps[node.getAttribute('data-map')];
    if (def) node._map = new MapModule(node, def);
  });
  // ketika peta pertama kali terlihat, posisikan ulang tampilan (ukuran sudah final)
  if ('IntersectionObserver' in window){
    var io = new IntersectionObserver(function(es){
      es.forEach(function(e){
        if (e.isIntersecting && e.target._map && !e.target._seen){
          e.target._seen = true;
          var m = e.target._map;
          m.goView(m.curView, false);
          if (!m.def.free){ m.show(m.i); }
        }
      });
    }, {threshold:.35});
    $$('.mapmod[data-map]').forEach(function(n){ io.observe(n); });
  }
}

/* ================= HERO ================= */
function initHero(){
  var host = $('#heroMap'); if (!host) return;
  var def = DATA.hero, base = MAPS[def.base];
  var svg = el('svg', {viewBox:'0 0 '+base.w+' '+base.h, preserveAspectRatio:'xMidYMid slice', 'class':'map'});
  host.appendChild(svg);
  host.classList.add('mapmod'); host.style.display = 'block'; host.style.borderRadius = 0;
  drawBase(svg, base, def.hl);
  var fake = {base:base, svg:svg, gR:el('g',{},svg), gH:el('g',{},svg), gM:el('g',{},svg), view:[0,0,base.w,base.h], stage:host};
  fake.upp = function(){
    var r = svg.getBoundingClientRect(); if(!r.width) return 1;
    return Math.min(base.w/r.width, base.h/r.height);
  };
  fake.applyView = MapModule.prototype.applyView;
  def.routes.forEach(function(r, i){ MapModule.prototype.addRoute.call(fake, r, {delay:300 + i*450}); });
  def.markers.forEach(function(m){ MapModule.prototype.addMarker.call(fake, m, {nolabel:true}); });
  fake.applyView();
  window.addEventListener('resize', function(){ fake.applyView(); });
}

/* ================= TOKOH ================= */
var GROUP = {jepang:'Jepang', belanda:'Belanda', sekutu:'Sekutu', indonesia:'Indonesia'};
function openTokoh(id){
  var t = DATA.tokoh[id]; if (!t) return;
  var body = $('#tokohBody');
  body.innerHTML = '<img src="assets/tokoh/'+t.img+'.jpg" alt="Potret '+t.n+'"><div class="tx"><div class="side">'+GROUP[t.g]+'</div><h3 id="tmName">'+t.n+'</h3><div class="role">'+t.r+'</div><ul>'+t.f.map(function(f){return '<li>'+f+'</li>';}).join('')+'</ul></div>';
  openDialog($('#tokohModal'));
}
function initTokoh(){
  var grid = $('#tokohGrid');
  Object.keys(DATA.tokoh).forEach(function(id){
    var t = DATA.tokoh[id];
    var b = document.createElement('button');
    b.className = 'tcard '+t.g; b.setAttribute('data-tokoh', id); b.setAttribute('data-g', t.g);
    b.innerHTML = '<img src="assets/tokoh/'+t.img+'.jpg" alt="" loading="lazy"><div class="tx"><b>'+t.n+'</b><span>'+t.r+'</span></div>';
    grid.appendChild(b);
  });
  $$('#tokohFilter button').forEach(function(b){
    b.onclick = function(){
      $$('#tokohFilter button').forEach(function(x){ x.setAttribute('aria-pressed', x===b); });
      var f = b.getAttribute('data-f');
      $$('.tcard', grid).forEach(function(c){ c.hidden = !(f==='semua' || c.getAttribute('data-g')===f); });
    };
  });
  document.addEventListener('click', function(e){
    var t = e.target.closest('[data-tokoh]');
    if (t){ e.preventDefault(); openTokoh(t.getAttribute('data-tokoh')); }
  });
}

/* ================= DIALOG & LIGHTBOX ================= */
function openDialog(d){
  if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open','');
  document.body.style.overflow = 'hidden';
}
function closeDialog(d){
  if (typeof d.close === 'function') d.close(); else d.removeAttribute('open');
  document.body.style.overflow = '';
}
function initDialogs(){
  $$('dialog').forEach(function(d){
    d.addEventListener('click', function(e){ if (e.target === d || e.target.hasAttribute('data-dclose')) closeDialog(d); });
    d.addEventListener('close', function(){ document.body.style.overflow = ''; });
  });
  document.addEventListener('click', function(e){
    var img = e.target.closest('figure img');
    if (!img) return;
    $('#lbImg').src = img.currentSrc || img.src; $('#lbImg').alt = img.alt;
    $('#lbCap').textContent = img.getAttribute('data-cap') || '';
    openDialog($('#lightbox'));
  });
}

/* ================= NAVIGASI ================= */
function initNav(){
  var drawer = $('#drawer'), btn = $('#menuBtn');
  function set(open){
    drawer.classList.toggle('open', open);
    drawer.setAttribute('aria-hidden', !open);
    btn.setAttribute('aria-expanded', open);
    if (open) setTimeout(function(){ $('.close', drawer).focus(); }, 50);
  }
  btn.onclick = function(){ set(true); };
  $$('[data-close]', drawer).forEach(function(x){ x.onclick = function(){ set(false); btn.focus(); }; });
  $$('a', drawer).forEach(function(a){ a.addEventListener('click', function(){ set(false); }); });
  document.addEventListener('keydown', function(e){ if (e.key==='Escape' && drawer.classList.contains('open')) set(false); });

  var prog = $('#prog'), totop = $('#totop');
  function onScroll(){
    var h = document.documentElement, max = h.scrollHeight - h.clientHeight;
    prog.style.width = (max>0 ? h.scrollTop/max*100 : 0) + '%';
    totop.classList.toggle('show', h.scrollTop > 900);
  }
  window.addEventListener('scroll', onScroll, {passive:true}); onScroll();
  totop.onclick = function(){ window.scrollTo({top:0, behavior: reduce?'auto':'smooth'}); };

  if ('IntersectionObserver' in window){
    var where = $('#where'), links = $$('#toc a');
    var io = new IntersectionObserver(function(es){
      es.forEach(function(e){
        if (!e.isIntersecting) return;
        var id = e.target.id;
        where.textContent = e.target.getAttribute('data-title');
        links.forEach(function(a){ a.classList.toggle('active', a.getAttribute('href') === '#'+id); });
      });
    }, {rootMargin:'-45% 0px -50% 0px'});
    $$('[data-title]').forEach(function(s){ io.observe(s); });
  }
}

/* ================= ANGKA & BAR ================= */
function initCounters(){
  var nums = $$('[data-count]'), bars = $$('.fill[data-w]');
  function run(n){
    var target = +n.getAttribute('data-count'), t0 = performance.now(), dur = reduce ? 0 : 1400;
    (function step(t){
      var p = dur ? Math.min(1,(t-t0)/dur) : 1, e = 1-Math.pow(1-p,3);
      n.textContent = Math.round(target*e).toLocaleString('id-ID');
      if (p<1) requestAnimationFrame(step);
    })(t0);
  }
  if (!('IntersectionObserver' in window)){ nums.forEach(run); bars.forEach(function(b){ b.style.width = b.getAttribute('data-w')+'%'; }); return; }
  var io = new IntersectionObserver(function(es){
    es.forEach(function(e){
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      if (e.target.hasAttribute('data-count')) run(e.target);
      else e.target.style.width = e.target.getAttribute('data-w')+'%';
    });
  }, {threshold:.5});
  nums.concat(bars).forEach(function(n){ io.observe(n); });
}

/* ================= KOMPONEN KECIL ================= */
function initBits(){
  // Hakko Ichiu
  var hk = $('#hakko'), hb = $('#hakkoBtn');
  hb.onclick = function(){ var on = hk.classList.toggle('on'); hb.textContent = on ? 'Sembunyikan' : 'Tampilkan delapan arah'; };
  if ('IntersectionObserver' in window){
    var io = new IntersectionObserver(function(es){ if (es[0].isIntersecting){ setTimeout(function(){ hk.classList.add('on'); hb.textContent='Sembunyikan'; }, 400); io.disconnect(); } }, {threshold:.6});
    io.observe(hk);
  }
  // tabs
  $$('[data-tabs]').forEach(function(t){
    var tabs = $$('[role=tab]', t), panels = $$('[role=tabpanel]', t);
    tabs.forEach(function(b, i){
      b.onclick = function(){
        tabs.forEach(function(x, k){ x.setAttribute('aria-selected', k===i); panels[k].hidden = k!==i; });
      };
    });
  });
  // flip
  var fl = $('#flip');
  function flip(){ var on = fl.classList.toggle('on'); fl.setAttribute('aria-pressed', on); }
  fl.onclick = flip;
  fl.onkeydown = function(e){ if (e.key==='Enter'||e.key===' '){ e.preventDefault(); flip(); } };
  // flip height follows content
  function fitFlip(){
    var faces = $$('.flip-face', fl), h = 0;
    faces.forEach(function(f){ f.style.position='relative'; h = Math.max(h, f.offsetHeight); f.style.position=''; });
    $('.flip-inner', fl).style.minHeight = h+'px';
  }
  fitFlip(); window.addEventListener('resize', fitFlip);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitFlip);
}

function initSorter(){
  var items = DATA.sorter.slice(), i = 0, score = 0;
  var card = $('#sortCard'), fb = $('#sortFb'), sc = $('#sortScore'), btns = $$('#sorter .opts button');
  var label = {pro:'Pro Jepang', anti:'Antipati', net:'Netral'};
  function render(){
    if (i >= items.length){
      card.innerHTML = '<b>Selesai!</b> Skor kamu '+score+' dari '+items.length+'.<small>Ingat: satu orang bisa berubah sikap seiring waktu. Sikap di sini adalah sikap mereka pada akhir 1941–awal 1942.</small>';
      btns.forEach(function(b){ b.disabled = true; });
      fb.innerHTML = '<button class="tk" id="sortAgain">Ulangi latihan</button>';
      $('#sortAgain').onclick = function(){ i=0; score=0; btns.forEach(function(b){ b.disabled=false; }); fb.textContent=''; render(); };
    } else {
      card.innerHTML = items[i].q + '<small>'+items[i].w+'</small>';
    }
    sc.textContent = score+' / '+i;
  }
  btns.forEach(function(b){
    b.onclick = function(){
      if (i >= items.length) return;
      var it = items[i], ok = b.getAttribute('data-v') === it.a;
      if (ok) score++;
      fb.innerHTML = (ok ? '<b style="color:var(--id)">Tepat.</b> ' : '<b style="color:var(--red)">Belum tepat.</b> ') + it.w + ' termasuk sikap <b>'+label[it.a]+'</b>.';
      i++; render();
    };
  });
  render();
}

function initTimeline(){
  var tl = $('#tl');
  DATA.timeline.forEach(function(t){
    var d = document.createElement('div'); d.className = 'tl-item '+t.t+(t.k?' key':'');
    d.innerHTML = '<div class="d">'+t.d+'</div><p>'+t.x+'</p>';
    tl.appendChild(d);
  });
  $('#tlPrev').onclick = function(){ tl.scrollBy({left:-tl.clientWidth*.8, behavior:'smooth'}); };
  $('#tlNext').onclick = function(){ tl.scrollBy({left:tl.clientWidth*.8, behavior:'smooth'}); };
}

function initQuiz(){
  var box = $('#quiz'), Q = DATA.quiz, i = 0, score = 0, answered = false;
  var best = +(store('kj-best')||0);
  function render(){
    if (i >= Q.length){
      if (score > best){ best = score; store('kj-best', best); }
      var pct = Math.round(score/Q.length*100);
      var msg = pct>=85 ? 'Luar biasa! Kamu menguasai materi ini.' : pct>=65 ? 'Bagus! Baca ulang bagian yang masih keliru.' : 'Ayo pelajari lagi peta dan linimasanya, lalu coba sekali lagi.';
      box.innerHTML = '<div class="result"><div class="qn">Hasil kamu</div><div class="big">'+score+'/'+Q.length+'</div><p>'+msg+'</p><p style="color:#9FB3C4;font-size:.9rem">Skor terbaik di perangkat ini: '+best+'/'+Q.length+'</p><button class="btn btn-red" id="qAgain">Ulangi kuis</button></div>';
      $('#qAgain').onclick = function(){ i=0; score=0; render(); };
      return;
    }
    var q = Q[i]; answered = false;
    box.innerHTML = '<div class="bar2"><i style="width:'+(i/Q.length*100)+'%"></i></div><div class="qn">Soal '+(i+1)+' dari '+Q.length+'</div><div class="q">'+q.q+'</div><div class="opts">'+
      q.o.map(function(o, k){ return '<button data-k="'+k+'">'+String.fromCharCode(65+k)+'. '+o+'</button>'; }).join('') +
      '</div><div class="ex"></div><div class="nav"><span>Skor: '+score+'</span><button class="btn btn-red" id="qNext" disabled>'+(i===Q.length-1?'Lihat hasil':'Soal berikutnya')+'</button></div>';
    $$('.opts button', box).forEach(function(b){
      b.onclick = function(){
        if (answered) return; answered = true;
        var k = +b.getAttribute('data-k');
        $$('.opts button', box).forEach(function(x){ x.disabled = true; if (+x.getAttribute('data-k')===q.a) x.classList.add('ok'); });
        if (k === q.a) score++; else b.classList.add('no');
        $('.ex', box).innerHTML = (k===q.a ? '<b>Benar.</b> ' : '<b>Kurang tepat.</b> ') + q.e;
        $('.nav span', box).textContent = 'Skor: '+score;
        var n = $('#qNext'); n.disabled = false; n.focus({preventScroll:true});
      };
    });
    $('#qNext').onclick = function(){ i++; render(); };
  }
  render();
}

function initGloss(){
  var dl = $('#gloss'), q = $('#glossQ');
  DATA.gloss.forEach(function(g){
    var d = document.createElement('div'); d.innerHTML = '<dt>'+g[0]+'</dt><dd>'+g[1]+'</dd>';
    d.setAttribute('data-s', (g[0]+' '+g[1]).toLowerCase());
    dl.appendChild(d);
  });
  q.addEventListener('input', function(){
    var v = q.value.trim().toLowerCase();
    $$('div', dl).forEach(function(d){ d.hidden = v && d.getAttribute('data-s').indexOf(v) < 0; });
  });
}


function initSubs(){
  var au = $('#speechAudio'), box = $('#subs'); if (!au || !box || !DATA.speech) return;
  var S = DATA.speech, en = $('#subEn'), id = $('#subId'), scr = $('.subs-screen', box), list = $('#subsList'), cur = -2;
  function fmt(t){ var m = Math.floor(t/60), s = Math.floor(t%60); return m+':'+(s<10?'0':'')+s; }
  box.setAttribute('data-m', store('kj-subs') || 'both');
  $$('.subs-mode button', box).forEach(function(b){
    b.setAttribute('aria-pressed', b.getAttribute('data-m') === box.getAttribute('data-m'));
    b.onclick = function(){
      box.setAttribute('data-m', b.getAttribute('data-m')); store('kj-subs', b.getAttribute('data-m'));
      $$('.subs-mode button', box).forEach(function(x){ x.setAttribute('aria-pressed', x===b); });
    };
  });
  S.forEach(function(c, i){
    var li = document.createElement('li'); li.tabIndex = 0;
    li.innerHTML = '<span class="t">'+fmt(c[0])+'</span><span><span class="en">'+c[2]+'</span><span class="id">'+c[3]+'</span></span>';
    function go(){ au.currentTime = c[0] + .05; var p = au.play(); if (p && p.catch) p.catch(function(){}); render(true); }
    li.onclick = go;
    li.onkeydown = function(e){ if (e.key==='Enter'||e.key===' '){ e.preventDefault(); go(); } };
    list.appendChild(li);
  });
  var items = $$('li', list);
  $('#subsToggle').onclick = function(){
    var open = list.hidden; list.hidden = !open;
    this.setAttribute('aria-expanded', open);
    this.textContent = open ? 'Sembunyikan transkrip' : 'Tampilkan transkrip lengkap';
    if (open && cur >= 0) items[cur].scrollIntoView({block:'nearest'});
  };
  function find(t){
    for (var i=0;i<S.length;i++){ if (t >= S[i][0] && t < S[i][1]) return i; if (t < S[i][0]) return -1; }
    return -1;
  }
  function render(force){
    var i = find(au.currentTime);
    if (i === cur && !force) return;
    cur = i;
    items.forEach(function(li, k){ li.classList.toggle('on', k===i); });
    if (i < 0){ en.textContent = ''; id.textContent = ''; scr.classList.remove('cue'); return; }
    en.textContent = S[i][2]; id.textContent = S[i][3];
    scr.classList.toggle('cue', S[i][2].charAt(0) === '[');
    if (!list.hidden){
      var li = items[i], top = li.offsetTop - list.offsetTop;
      if (top < list.scrollTop || top > list.scrollTop + list.clientHeight - li.offsetHeight) list.scrollTop = top - 40;
    }
  }
  au.addEventListener('timeupdate', function(){ render(false); });
  au.addEventListener('seeked', function(){ render(true); });
}

/* pastikan hanya satu video/audio diputar */
function initMedia(){
  document.addEventListener('play', function(e){
    $$('video, audio').forEach(function(m){ if (m !== e.target) m.pause(); });
  }, true);
}

function boot(){
  initNav(); initHero(); initMaps(); initTokoh(); initDialogs(); initCounters();
  initBits(); initSorter(); initTimeline(); initQuiz(); initGloss(); initMedia(); initSubs();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
