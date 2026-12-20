/* Интерактивная доска: тап и перетаскивание, подсветка, стрелки, анимация, превращение. */
(function () {
  const FILES = 'abcdefgh';

  function Board(container, opts) {
    opts = opts || {};
    const wrap = document.createElement('div');
    wrap.className = 'board-wrap';
    const el = document.createElement('div');
    el.className = 'board';
    wrap.appendChild(el);
    container.appendChild(wrap);

    const self = {
      el, wrap,
      orientation: opts.orientation || 'w',
      chess: null,
      last: null,
      selected: null,
      interactive: false,
      movableColor: null,       // 'w' | 'b' | null (обе)
      onMove: opts.onMove || null,
      marks: {},                // sq -> class
      arrows: [],
      showDots: opts.showDots !== false,
    };

    const sqEls = {};
    const svgNS = 'http://www.w3.org/2000/svg';
    let svg;

    function build() {
      el.innerHTML = '';
      for (let r = 0; r < 8; r++) {
        for (let f = 0; f < 8; f++) {
          const file = self.orientation === 'w' ? f : 7 - f;
          const rank = self.orientation === 'w' ? 7 - r : r;
          const sq = FILES[file] + (rank + 1);
          const d = document.createElement('div');
          d.className = 'sq ' + ((file + rank) % 2 ? 'l' : 'd');
          d.dataset.sq = sq;
          if (f === 0) { const c = document.createElement('span'); c.className = 'coord r'; c.textContent = rank + 1; d.appendChild(c); }
          if (r === 7) { const c = document.createElement('span'); c.className = 'coord f'; c.textContent = FILES[file]; d.appendChild(c); }
          el.appendChild(d);
          sqEls[sq] = d;
        }
      }
      svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('class', 'arrows');
      svg.setAttribute('viewBox', '0 0 800 800');
      el.appendChild(svg);
    }

    function sqCenter(sq) {
      let f = FILES.indexOf(sq[0]), r = +sq[1] - 1;
      if (self.orientation === 'b') { f = 7 - f; r = 7 - r; }
      return [f * 100 + 50, (7 - r) * 100 + 50];
    }

    function drawArrows() {
      svg.innerHTML = '<defs><marker id="ah" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="rgba(255,170,0,.85)"/></marker>' +
        '<marker id="ahg" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="rgba(129,182,76,.9)"/></marker></defs>';
      for (const a of self.arrows) {
        const [x1, y1] = sqCenter(a.from), [x2, y2] = sqCenter(a.to);
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
        const ex = x2 - dx / len * 28, ey = y2 - dy / len * 28;
        const line = document.createElementNS(svgNS, 'line');
        line.setAttribute('x1', x1); line.setAttribute('y1', y1);
        line.setAttribute('x2', ex); line.setAttribute('y2', ey);
        line.setAttribute('stroke', a.color === 'green' ? 'rgba(129,182,76,.9)' : 'rgba(255,170,0,.85)');
        line.setAttribute('stroke-width', 18);
        line.setAttribute('stroke-linecap', 'round');
        line.setAttribute('marker-end', a.color === 'green' ? 'url(#ahg)' : 'url(#ah)');
        svg.appendChild(line);
      }
    }

    self.render = function (animate) {
      if (!self.chess) return;
      const board = self.chess.board();
      const turn = self.chess.turn();
      let checkSq = null;
      if (self.chess.inCheck()) {
        for (const row of board) for (const p of row) if (p && p.type === 'k' && p.color === turn) checkSq = p.square;
      }
      const targets = {};
      if (self.selected && self.showDots) {
        for (const m of self.chess.moves({ square: self.selected, verbose: true })) targets[m.to] = !!m.captured || m.flags.includes('e');
      }
      for (const row of board) for (const p of row) { /* noop: используем p.square ниже */ }
      for (const sq in sqEls) {
        const d = sqEls[sq];
        d.classList.toggle('hl', !!(self.last && (self.last[0] === sq || self.last[1] === sq)));
        d.classList.toggle('sel', self.selected === sq);
        d.classList.toggle('chk', checkSq === sq);
        for (const c of ['bad', 'good', 'hint']) d.classList.toggle(c, self.marks[sq] === c);
        const old = d.querySelector('.pc'); if (old) old.remove();
        const od = d.querySelector('.dot,.ring2'); if (od) od.remove();
        const p = self.chess.get(sq);
        if (p) {
          const pc = document.createElement('div');
          pc.className = 'pc ' + p.color + p.type;
          d.appendChild(pc);
        }
        if (sq in targets) {
          const t = document.createElement('div');
          t.className = targets[sq] ? 'ring2' : 'dot';
          d.appendChild(t);
        }
      }
      drawArrows();
      if (animate && self.last) {
        const [from, to] = self.last;
        const pc = sqEls[to] && sqEls[to].querySelector('.pc');
        if (pc) {
          const a = sqEls[from].getBoundingClientRect(), b = sqEls[to].getBoundingClientRect();
          pc.style.transform = `translate(${a.left - b.left}px,${a.top - b.top}px)`;
          pc.getBoundingClientRect();
          pc.style.transition = 'transform .18s ease-out';
          requestAnimationFrame(() => { pc.style.transform = ''; });
        }
      }
    };

    self.setPosition = function (chess, last, animate) {
      self.chess = chess;
      self.last = last || null;
      self.selected = null;
      self.marks = {};
      self.arrows = [];
      self.render(animate);
    };
    self.setOrientation = function (o) { self.orientation = o; build(); self.render(); };
    self.mark = function (sq, cls) { self.marks[sq] = cls; self.render(); };
    self.clearMarks = function () { self.marks = {}; self.arrows = []; self.render(); };
    self.arrow = function (from, to, color) { self.arrows.push({ from, to, color }); drawArrows(); };
    self.shake = function () { wrap.classList.remove('shake'); void wrap.offsetWidth; wrap.classList.add('shake'); };

    function canMovePiece(sq) {
      if (!self.interactive || !self.chess) return false;
      const p = self.chess.get(sq);
      if (!p) return false;
      if (p.color !== self.chess.turn()) return false;
      if (self.movableColor && p.color !== self.movableColor) return false;
      return true;
    }

    function sqFromPoint(x, y) {
      const r = el.getBoundingClientRect();
      if (x < r.left || y < r.top || x >= r.right || y >= r.bottom) return null;
      let f = Math.floor((x - r.left) / r.width * 8), rr = Math.floor((y - r.top) / r.height * 8);
      if (self.orientation === 'w') return FILES[f] + (8 - rr);
      return FILES[7 - f] + (rr + 1);
    }

    function isLegal(from, to) {
      return self.chess.moves({ square: from, verbose: true }).some(m => m.to === to);
    }

    function needsPromo(from, to) {
      const p = self.chess.get(from);
      return p && p.type === 'p' && (to[1] === '8' || to[1] === '1');
    }

    function askPromo(color) {
      return new Promise(res => {
        const o = document.createElement('div');
        o.className = 'promo';
        const inner = document.createElement('div');
        for (const t of ['q', 'r', 'b', 'n']) {
          const b = document.createElement('button');
          b.innerHTML = `<div class="pc ${color}${t}"></div>`;
          b.onclick = (e) => { e.stopPropagation(); o.remove(); res(t); };
          inner.appendChild(b);
        }
        o.appendChild(inner);
        o.onclick = () => { o.remove(); res(null); };
        el.appendChild(o);
      });
    }

    async function tryMove(from, to) {
      if (!isLegal(from, to)) return false;
      let promo;
      if (needsPromo(from, to)) {
        promo = await askPromo(self.chess.get(from).color);
        if (!promo) { self.selected = null; self.render(); return true; }
      }
      self.selected = null;
      if (self.onMove) self.onMove(from, to, promo);
      return true;
    }

    // Указатель: тап-тап и перетаскивание
    let drag = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.promo')) return;
      const sq = sqFromPoint(e.clientX, e.clientY);
      if (!sq) return;
      if (self.selected && self.selected !== sq && isLegal(self.selected, sq)) {
        tryMove(self.selected, sq);
        return;
      }
      if (canMovePiece(sq)) {
        const was = self.selected === sq;
        self.selected = sq;
        self.render();
        const pcEl = sqEls[sq].querySelector('.pc');
        const ghost = pcEl.cloneNode();
        ghost.classList.add('ghost');
        const size = el.getBoundingClientRect().width / 8;
        ghost.style.width = ghost.style.height = size + 'px';
        ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
        drag = { from: sq, ghost, pcEl, started: false, x: e.clientX, y: e.clientY, was };
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
      } else {
        if (self.selected) { self.selected = null; self.render(); }
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      if (!drag.started && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) {
        drag.started = true;
        document.body.appendChild(drag.ghost);
        drag.pcEl.classList.add('dragging');
      }
      if (drag.started) { drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px'; }
    });
    function endDrag(e) {
      if (!drag) return;
      const d = drag; drag = null;
      d.ghost.remove();
      d.pcEl.classList.remove('dragging');
      if (d.started) {
        const to = sqFromPoint(e.clientX, e.clientY);
        if (to && to !== d.from && isLegal(d.from, to)) { tryMove(d.from, to); return; }
        self.render();
      } else if (d.was) {
        self.selected = null; self.render();
      }
    }
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);

    build();
    return self;
  }

  window.Board = Board;
})();
