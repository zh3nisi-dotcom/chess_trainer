/* Шахматный тренер — логика приложения */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const view = $('#view');

  // ---------- Хранилище ----------
  const KEY = 'chess_trainer_v1';
  const DEF = {
    level: 3, rating: 1300, games: 0, hist: [], solved: {}, days: {},
    goal: { p: 10, o: 2 }, lines: {}, themes: {}, lessons: {}, rushBest: 0,
    theme: 'green', sound: true, onboarded: false, bestStreak: 0, daily: {}
  };
  let S;
  try { S = Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { S = Object.assign({}, DEF); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

  const pad = n => String(n).padStart(2, '0');
  const dkey = (d) => { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const addDays = (k, n) => { const [y, m, d] = k.split('-').map(Number); const dt = new Date(y, m - 1, d); dt.setDate(dt.getDate() + n); return dkey(dt); };
  const today = () => dkey();
  function day(k) { k = k || today(); if (!S.days[k]) S.days[k] = { p: 0, pf: 0, o: 0, l: 0, xp: 0 }; return S.days[k]; }
  function goalPct(d) { if (!d) return 0; return (Math.min(d.p / S.goal.p, 1) + Math.min(d.o / S.goal.o, 1)) / 2; }
  function checkGoal() {
    const d = day();
    if (!d.done && d.p >= S.goal.p && d.o >= S.goal.o) {
      d.done = true; save();
      S.bestStreak = Math.max(S.bestStreak, streak()); save();
      setTimeout(() => celebrate('🔥', 'Цель дня выполнена!', `Серия: ${streak()} ${plural(streak(), 'день', 'дня', 'дней')}. Так держать!`), 700);
    }
  }
  function streak() {
    let k = today(), n = 0;
    if (!(S.days[k] && S.days[k].done)) k = addDays(k, -1);
    while (S.days[k] && S.days[k].done) { n++; k = addDays(k, -1); }
    return n;
  }
  function addXP(n) { day().xp += n; save(); }
  function plural(n, a, b, c) { n = Math.abs(n) % 100; const n1 = n % 10; if (n > 10 && n < 20) return c; if (n1 > 1 && n1 < 5) return b; if (n1 === 1) return a; return c; }

  // ---------- Звук ----------
  let actx;
  function beep(type) {
    if (!S.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const t = actx.currentTime;
      const tone = (f, d, v, when, wave) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = wave || 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(v, t + when); g.gain.exponentialRampToValueAtTime(0.0001, t + when + d);
        o.connect(g); g.connect(actx.destination); o.start(t + when); o.stop(t + when + d + 0.02);
      };
      if (type === 'move') tone(520, 0.06, 0.25, 0, 'triangle');
      else if (type === 'capture') { tone(300, 0.08, 0.3, 0, 'square'); tone(200, 0.06, 0.15, 0.03, 'triangle'); }
      else if (type === 'ok') { tone(660, 0.12, 0.2, 0); tone(880, 0.18, 0.2, 0.1); }
      else if (type === 'bad') { tone(220, 0.2, 0.25, 0, 'sawtooth'); }
      else if (type === 'win') { tone(523, 0.12, 0.2, 0); tone(659, 0.12, 0.2, 0.1); tone(784, 0.25, 0.2, 0.2); }
    } catch (e) {}
  }
  const moveSound = (m) => beep(m && (m.captured || m.flags && m.flags.includes('e')) ? 'capture' : 'move');

  // ---------- UI helpers ----------
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 1800); }
  function h(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; }
  let modalEl = null;
  function modal(html, center, sticky) {
    closeModal();
    modalEl = h(`<div class="modal-bg"><div class="modal ${center ? 'center' : ''}">${html}</div></div>`);
    if (!sticky) modalEl.addEventListener('click', e => { if (e.target === modalEl) closeModal(); });
    document.body.appendChild(modalEl);
    return modalEl.firstElementChild;
  }
  function closeModal() { if (modalEl) { modalEl.remove(); modalEl = null; } }
  function celebrate(emoji, title, text, btns) {
    const m = modal(`<div class="big-emoji">${emoji}</div><h2>${title}</h2><p class="muted">${text}</p><div class="mbtns"></div>`, true);
    const box = m.querySelector('.mbtns');
    (btns || [{ t: 'Отлично', f: closeModal }]).forEach((b, i) => {
      const e = h(`<button class="btn ${i ? 'gray' : ''}">${b.t}</button>`); e.onclick = () => { closeModal(); b.f && b.f(); }; box.appendChild(e);
    });
  }
  function ringSVG(pct, size, stroke, color) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r;
    return `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#2b2926" stroke-width="${stroke}"/>` +
      `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color || '#81b64c'}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.min(1, pct))}"/></svg>`;
  }
  function updateTop() { $('#topRating span').textContent = Math.round(S.rating); }
  function applyTheme() { document.body.className = S.theme === 'green' ? '' : 'theme-' + S.theme; }

  // ---------- Навигация ----------
  let stack = [{ v: 'home' }];
  let cleanup = null;
  const VIEWS = {};
  function go(v, args) { stack.push({ v, args }); render(); }
  function replace(v, args) { stack[stack.length - 1] = { v, args }; render(); }
  function back() { if (stack.length > 1) { stack.pop(); render(); return true; } return false; }
  function tab(v) { stack = [{ v }]; render(); }
  function render() {
    if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; }
    closeModal();
    const cur = stack[stack.length - 1];
    view.innerHTML = ''; view.className = ''; view.scrollTop = 0;
    $('#backBtn').classList.toggle('hidden', stack.length < 2);
    const root = stack[0].v;
    document.querySelectorAll('#tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === root));
    VIEWS[cur.v](cur.args || {});
    updateTop();
  }
  const setTitle = t => { $('#title').textContent = t; };
  window.appBack = function () {
    if (modalEl) { closeModal(); return true; }
    if (back()) return true;
    if (stack[0].v !== 'home') { tab('home'); return true; }
    return false;
  };
  $('#backBtn').onclick = back;
  $('#settingsBtn').onclick = openSettings;
  document.querySelectorAll('#tabbar button').forEach(b => b.onclick = () => tab(b.dataset.tab));

  // ---------- Задачи: данные ----------
  const P = window.PUZZLES.map(a => ({ id: a[0], fen: a[1], moves: a[2].split(' '), rating: a[3], themes: a[4] ? a[4].split(' ') : [] }));
  const PBYID = {}; P.forEach(p => PBYID[p.id] = p);
  const RANGES = [
    { id: 'r1', name: 'Новичок', min: 0, max: 800, icon: '🌱' },
    { id: 'r2', name: 'Любитель', min: 800, max: 1200, icon: '♙' },
    { id: 'r3', name: '3 разряд', min: 1200, max: 1400, icon: '🥉' },
    { id: 'r4', name: '2 разряд', min: 1400, max: 1600, icon: '🥈' },
    { id: 'r5', name: '1 разряд', min: 1600, max: 1800, icon: '🥇' },
    { id: 'r6', name: 'КМС и выше', min: 1800, max: 9999, icon: '🏆' },
  ];
  const THEME_RU = {
    fork: 'Вилка', pin: 'Связка', skewer: 'Сквозной удар', discoveredAttack: 'Вскрытое нападение', doubleCheck: 'Двойной шах',
    deflection: 'Отвлечение', attraction: 'Завлечение', backRankMate: 'Мат по последней', hangingPiece: 'Незащищённая фигура',
    sacrifice: 'Жертва', capturingDefender: 'Уничтожение защиты', trappedPiece: 'Ловля фигуры', promotion: 'Превращение',
    advancedPawn: 'Проходная пешка', mateIn1: 'Мат в 1', mateIn2: 'Мат в 2', mateIn3: 'Мат в 3', mateIn4: 'Мат в 4', mate: 'Мат',
    clearance: 'Освобождение', interference: 'Перекрытие', intermezzo: 'Промежуточный ход', exposedKing: 'Раскрытый король',
    kingsideAttack: 'Атака на короля', attackingF2F7: 'Атака f2/f7', quietMove: 'Тихий ход', defensiveMove: 'Защита',
    endgame: 'Эндшпиль', middlegame: 'Миттельшпиль', opening: 'Дебют', xRayAttack: 'Рентген', smotheredMate: 'Спёртый мат'
  };
  const ico = i => i && i.startsWith('pc:') ? `<div style="background:var(--light);border-radius:10px;width:44px;height:44px;display:flex;align-items:center;justify-content:center"><div class="pc ${i.slice(3)}" style="position:relative;width:36px;height:36px"></div></div>` : i;
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  function pickNear(pool, target, exclude) {
    exclude = exclude || {};
    let cand = pool.filter(p => !S.solved[p.id] && !exclude[p.id]);
    if (!cand.length) cand = pool.filter(p => !exclude[p.id]);
    if (!cand.length) cand = pool;
    cand = cand.slice().sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target));
    return rnd(cand.slice(0, Math.min(12, cand.length)));
  }
  function dailyPuzzle() {
    const k = today();
    if (S.daily.date !== k || !PBYID[S.daily.id]) {
      let seed = 0; for (const c of k) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
      const base = S.level === 2 ? 1500 : 1300;
      const pool = P.filter(p => Math.abs(p.rating - base) < 150);
      S.daily = { date: k, id: pool[seed % pool.length].id, done: false }; save();
    }
    return PBYID[S.daily.id];
  }

  function recordPuzzle(p, ok, rated) {
    const firstTime = !(p.id in S.solved);
    S.solved[p.id] = ok ? 1 : 0;
    for (const t of p.themes) { const a = S.themes[t] || [0, 0]; a[1]++; if (ok) a[0]++; S.themes[t] = a; }
    const d = day(); d.p++; if (!ok) d.pf++;
    d.xp += ok ? 10 : 3;
    let delta = 0;
    if (rated) {
      const K = S.games < 20 ? 40 : S.games < 60 ? 24 : 16;
      const exp = 1 / (1 + Math.pow(10, (p.rating - S.rating) / 400));
      delta = Math.round(K * ((ok ? 1 : 0) - exp));
      if (!firstTime) delta = Math.round(delta / 2);
      S.rating = Math.max(100, S.rating + delta);
      S.games++;
      S.hist.push([today(), Math.round(S.rating)]);
      if (S.hist.length > 400) S.hist.shift();
    }
    save(); updateTop();
    return delta;
  }

  // ---------- Экран решения задач ----------
  /* opts: {title, next():puzzle, rated, rush, onResult(p, ok), onExit, single, header(el)} */
  function puzzleScreen(opts) {
    view.className = 'flush';
    setTitle(opts.title);
    const root = h(`<div class="trainer"></div>`);
    view.appendChild(root);
    let rushBar = null;
    if (opts.rush) { rushBar = h(`<div class="rush-top"><span class="sc">🧩 0</span><span class="tm">3:00</span><span class="x"></span></div>`); root.appendChild(rushBar); }
    const status = h(`<div class="status"><div class="who"></div><div class="grow"><div class="msg"></div><div class="sub"></div></div></div>`);
    root.appendChild(status);
    const boardHost = h('<div></div>'); root.appendChild(boardHost);
    const panel = h(`<div class="panel"></div>`); root.appendChild(panel);
    const board = Board(boardHost, { onMove });

    let p, chess, idx, mistakes, hinted, resolved, done, busy, solving;
    let rush = opts.rush ? { score: 0, strikes: 0, end: Date.now() + 180000, used: {}, n: 0 } : null;
    let timer = null;

    function setStatus(kind, msg, sub) {
      status.className = 'status ' + (kind || '');
      status.querySelector('.msg').innerHTML = msg;
      status.querySelector('.sub').innerHTML = sub || '';
    }
    function buttons(list) {
      panel.innerHTML = '';
      const row = h('<div class="btns"></div>');
      list.forEach(b => { const e = h(`<button class="btn ${b.gray ? 'gray' : ''}">${b.t}</button>`); e.onclick = b.f; row.appendChild(e); });
      panel.appendChild(row);
      if (!opts.rush && p) {
        panel.appendChild(h(`<div class="small dim" style="text-align:center;margin-top:4px">Задача #${p.id} · рейтинг ${p.rating}${p.themes.length ? ' · ' + p.themes.filter(t => THEME_RU[t] && !['middlegame', 'endgame', 'opening', 'mate'].includes(t)).slice(0, 3).map(t => THEME_RU[t]).join(', ') : ''}</div>`));
      }
    }
    function solvingButtons() {
      if (opts.rush) { panel.innerHTML = '<p class="muted small" style="text-align:center">Решайте как можно больше задач. Три ошибки — конец.</p>'; return; }
      buttons([{ t: '💡 Подсказка', gray: true, f: hint }, { t: '👁 Решение', gray: true, f: showSolution }]);
    }
    function load() {
      p = opts.next();
      if (!p) { setStatus('', 'Задачи закончились', ''); panel.innerHTML = ''; return; }
      chess = new Chess(p.fen);
      idx = 0; mistakes = 0; hinted = false; resolved = false; done = false; busy = true; solving = false;
      const userColor = chess.turn() === 'w' ? 'b' : 'w';
      board.setOrientation(userColor);
      board.setPosition(chess, null);
      board.interactive = false;
      board.movableColor = userColor;
      status.querySelector('.who').className = 'who ' + userColor;
      setStatus('', 'Соперник ходит…', opts.rush ? '' : 'Рейтинг задачи: ' + p.rating);
      solvingButtons();
      setTimeout(() => { if (p) opponentMove(); }, opts.rush ? 350 : 650);
    }
    function uciMove(u) { return chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); }
    function opponentMove() {
      const m = uciMove(p.moves[idx]); idx++;
      board.setPosition(chess, [m.from, m.to], true); moveSound(m);
      busy = false; board.interactive = true;
      const side = chess.turn() === 'w' ? 'белых' : 'чёрных';
      if (!mistakes || opts.rush) setStatus('', 'Ваш ход', `Найдите лучший ход за ${side}`);
    }
    function resolve(ok) {
      if (resolved) return 0;
      resolved = true;
      const delta = recordPuzzle(p, ok, !!opts.rated);
      if (opts.onResult) opts.onResult(p, ok);
      return delta;
    }
    function deltaHtml(d) { return opts.rated ? `<span class="delta ${d >= 0 ? 'p' : 'm'}">${d >= 0 ? '+' : ''}${d}</span>` : ''; }
    function onMove(from, to, promo) {
      if (busy || done) return;
      const expected = p.moves[idx];
      const test = new Chess(chess.fen());
      let mv;
      try { mv = test.move({ from, to, promotion: promo || 'q' }); } catch (e) { return; }
      const uci = from + to + (mv.promotion || '');
      const isLast = idx === p.moves.length - 1;
      const correct = uci === expected || (expected.length === 4 && uci.slice(0, 4) === expected && !mv.promotion) || (isLast && test.isCheckmate());
      if (correct) {
        const m = chess.move({ from, to, promotion: mv.promotion });
        idx++;
        board.setPosition(chess, [m.from, m.to]); moveSound(m);
        board.mark(m.to, 'good');
        if (idx >= p.moves.length) { finish(true); return; }
        busy = true; board.interactive = false;
        setStatus('ok', '✓ Верно!', 'Продолжайте…');
        setTimeout(() => { board.clearMarks(); opponentMove(); if (!opts.rush) setStatus('ok', '✓ Верно! Ваш ход', 'Найдите продолжение'); }, 450);
      } else {
        mistakes++;
        beep('bad');
        board.shake();
        const tmp = new Chess(chess.fen()); tmp.move({ from, to, promotion: mv.promotion });
        board.setPosition(tmp, [from, to]); board.mark(to, 'bad');
        busy = true; board.interactive = false;
        if (opts.rush) {
          rush.strikes++; resolve(false); updateRush();
          setStatus('err', '✗ Ошибка', `Ошибок: ${rush.strikes} из 3`);
          setTimeout(() => { if (rush.strikes >= 3) endRush(); else nextRush(); }, 700);
          return;
        }
        const d = resolve(false);
        setStatus('err', '✗ Неверно ' + deltaHtml(d), 'Попробуйте ещё раз');
        const cur = p;
        setTimeout(() => { if (solving || done || p !== cur) return; board.setPosition(chess, chess.history({ verbose: true }).slice(-1).map(m => [m.from, m.to])[0]); busy = false; board.interactive = true; }, 700);
      }
    }
    function finish(byUser) {
      done = true; board.interactive = false;
      if (opts.rush) { rush.score++; resolve(true); beep('ok'); updateRush(); setTimeout(nextRush, 350); return; }
      const clean = byUser && !mistakes && !hinted;
      const d = resolve(clean);
      if (byUser) beep(clean ? 'win' : 'ok');
      if (clean) setStatus('ok', '🎉 Решено! ' + deltaHtml(d), mistakes ? '' : 'Отличная работа');
      else if (byUser) setStatus('ok', 'Решено', 'С ошибкой — задача попадёт в статистику как нерешённая');
      else setStatus('err', 'Решение показано', 'Разберите идею и двигайтесь дальше');
      checkGoal();
      if (opts.single) buttons([{ t: 'Готово', f: () => back() }, { t: '↺ Ещё раз', gray: true, f: retry }]);
      else buttons([{ t: '↺ Заново', gray: true, f: retry }, { t: 'Далее →', f: load }]);
    }
    function retry() {
      const keep = p; const n = opts.next; opts.next = () => { opts.next = n; return keep; }; load();
    }
    function hint() {
      if (done || busy) return;
      hinted = true;
      const u = p.moves[idx];
      if (!resolved) { const d = resolve(false); setStatus('', 'Подсказка ' + deltaHtml(d), 'Ходит отмеченная фигура'); }
      board.clearMarks(); board.mark(u.slice(0, 2), 'hint');
    }
    function showSolution() {
      if (done || solving) return;
      solving = true;
      resolve(false);
      busy = true; board.interactive = false;
      const stepFn = () => {
        if (idx >= p.moves.length) { finish(false); return; }
        const u = p.moves[idx];
        board.clearMarks();
        board.setPosition(chess, null);
        const m = uciMove(u); idx++;
        board.setPosition(chess, [m.from, m.to], true); moveSound(m);
        board.arrow(m.from, m.to, 'green');
        timer = setTimeout(stepFn, 900);
      };
      stepFn();
    }
    // Штурм
    function updateRush() {
      if (!rushBar) return;
      rushBar.querySelector('.sc').textContent = '🧩 ' + rush.score;
      rushBar.querySelector('.x').textContent = '✗'.repeat(rush.strikes) + '·'.repeat(3 - rush.strikes);
    }
    function nextRush() { if (rush.over) return; load(); }
    function endRush() {
      if (rush.over) return;
      rush.over = true; clearInterval(timer); board.interactive = false;
      const best = rush.score > S.rushBest;
      if (best) { S.rushBest = rush.score; save(); }
      checkGoal();
      celebrate(best ? '🏆' : '⏱', `Результат: ${rush.score}`, best ? 'Новый рекорд!' : `Рекорд: ${S.rushBest}`,
        [{ t: 'Ещё раз', f: () => replace('rush') }, { t: 'Выйти', f: () => back() }]);
    }
    if (opts.rush) {
      const base = opts.rushStart || 500;
      opts.next = () => { const t = base + rush.n * 55; rush.n++; const q = pickNear(P, t, rush.used); rush.used[q.id] = 1; return q; };
      updateRush();
      timer = setInterval(() => {
        const left = Math.max(0, rush.end - Date.now());
        rushBar.querySelector('.tm').textContent = Math.floor(left / 60000) + ':' + pad(Math.floor(left / 1000) % 60);
        if (!left) endRush();
      }, 250);
    }
    cleanup = () => { clearTimeout(timer); clearInterval(timer); p = null; };
    load();
  }

  // ---------- Главная ----------
  VIEWS.home = function () {
    setTitle('Шахматный тренер');
    const d = day(), pct = goalPct(d), st = streak();
    const due = dueLines();
    const dp = dailyPuzzle();
    const dl = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
    let week = '';
    const now = new Date(); const dow = (now.getDay() + 6) % 7;
    for (let i = 0; i < 7; i++) {
      const k = addDays(today(), i - dow), dd = S.days[k];
      const cls = dd && dd.done ? 'on' : dd && (dd.p || dd.o) ? 'part' : '';
      week += `<div><b class="${cls} ${i === dow ? 'today' : ''}">${dd && dd.done ? '✓' : ''}</b>${dl[i]}</div>`;
    }
    const nextLesson = window.TACTICS.find(t => !(S.lessons[t.id] && S.lessons[t.id].done) && t.level >= S.level) || window.TACTICS[0];
    const newLine = suggestNewLine();
    view.appendChild(h(`<div>
      <div class="card">
        <div class="hero">
          <div class="ring">${ringSVG(pct, 96, 10)}<div class="val">${Math.round(pct * 100)}%<small>цель дня</small></div></div>
          <div class="grow">
            <div class="goal-line ${d.p >= S.goal.p ? 'done' : ''}"><span class="ck">${d.p >= S.goal.p ? '✓' : ''}</span>Задачи: <b>${Math.min(d.p, 999)}/${S.goal.p}</b></div>
            <div class="goal-line ${d.o >= S.goal.o ? 'done' : ''}"><span class="ck">${d.o >= S.goal.o ? '✓' : ''}</span>Дебюты: <b>${d.o}/${S.goal.o}</b> вариант${S.goal.o > 1 ? 'а' : ''}</div>
            <div class="row" style="margin-top:6px"><span class="streak">🔥 ${st}</span><span class="muted small">${plural(st, 'день', 'дня', 'дней')} подряд</span></div>
          </div>
        </div>
        <div class="week">${week}</div>
      </div>
      <div class="card tap" id="hDaily">
        <div class="row"><div class="list-icon">📅</div><div class="grow"><div class="card-title">Задача дня ${S.daily.done ? '<span class="badge g">решена</span>' : ''}</div>
        <div class="card-sub">Рейтинг ${dp.rating} · новая задача каждый день</div></div><span class="chev">›</span></div>
      </div>
      <div class="grid2">
        <div class="stat tap" id="hRated"><b>🧩 ${Math.round(S.rating)}</b><span>Рейтинговые задачи</span></div>
        <div class="stat tap" id="hRush"><b>⚡ ${S.rushBest}</b><span>Штурм · 3 минуты</span></div>
      </div>
      <h3>Дебюты</h3>
      <div class="list-item" id="hDue"><div class="list-icon">🔁</div><div class="grow"><div class="card-title">Повторение${due.length ? `<span class="badge y">${due.length}</span>` : ''}</div>
        <div class="card-sub">${due.length ? 'Вариантов к повторению: ' + due.length : 'Нет вариантов к повторению'}</div></div><span class="chev">›</span></div>
      ${newLine ? `<div class="list-item" id="hNew"><div class="list-icon">${ico(newLine.o.icon)}</div><div class="grow"><div class="card-title">Новый вариант</div>
        <div class="card-sub">${newLine.o.name}: ${newLine.l.name}</div></div><span class="chev">›</span></div>` : ''}
      <h3>Тактика</h3>
      <div class="list-item" id="hLesson"><div class="list-icon">${nextLesson.icon}</div><div class="grow"><div class="card-title">${nextLesson.name}</div>
        <div class="card-sub">Следующий урок · теория и 10 задач</div></div><span class="chev">›</span></div>
    </div>`));
    $('#hDaily').onclick = () => go('daily');
    $('#hRated').onclick = () => go('rated');
    $('#hRush').onclick = () => go('rush');
    $('#hDue').onclick = () => { if (due.length) go('train', { queue: due }); else tab('openings'); };
    if (newLine) $('#hNew').onclick = () => go('study', { key: newLine.key });
    $('#hLesson').onclick = () => go('lesson', { id: nextLesson.id });
  };

  VIEWS.daily = function () {
    const p = dailyPuzzle(); let given = false;
    puzzleScreen({ title: 'Задача дня', single: true, next: () => given ? p : (given = true, p), onResult: (q, ok) => { if (ok) { S.daily.done = true; save(); } } });
  };
  VIEWS.rated = function () {
    puzzleScreen({ title: 'Рейтинговые задачи', rated: true, next: () => pickNear(P, S.rating + 30) });
  };
  VIEWS.rush = function () {
    const m = modal(`<h2>⚡ Штурм</h2><p class="muted">3 минуты, задачи усложняются. Три ошибки — конец. Рекорд: <b>${S.rushBest}</b></p>
      <div class="opt-label">Начальная сложность</div>
      <div class="seg" id="rs"><button data-v="400">Лёгкий</button><button data-v="700" class="on">Средний</button><button data-v="1000">Сложный</button></div>
      <button class="btn" id="rgo">Начать</button>`);
    let start = 700;
    m.querySelectorAll('#rs button').forEach(b => b.onclick = () => { m.querySelectorAll('#rs button').forEach(x => x.classList.remove('on')); b.classList.add('on'); start = +b.dataset.v; });
    setTitle('Штурм');
    view.appendChild(h(`<div style="text-align:center;padding-top:40px"><div class="big-emoji">⚡</div><p class="muted">Готовы?</p></div>`));
    m.querySelector('#rgo').onclick = () => { closeModal(); view.innerHTML = ''; puzzleScreen({ title: 'Штурм', rush: true, rushStart: start }); };
    modalEl.onclick = (e) => { if (e.target === modalEl) { closeModal(); back(); } };
  };

  // ---------- Раздел «Задачи» ----------
  VIEWS.puzzles = function () {
    setTitle('Задачи');
    const counts = RANGES.map(r => { const pool = P.filter(p => p.rating >= r.min && p.rating < r.max); return { r, total: pool.length, solved: pool.filter(p => S.solved[p.id] === 1).length }; });
    const el = h(`<div>
      <div class="card tap" id="pRated"><div class="row"><div class="list-icon">🧩</div><div class="grow"><div class="card-title">Рейтинговые задачи</div>
        <div class="card-sub">Подбираются под ваш рейтинг: <b>${Math.round(S.rating)}</b></div></div><span class="chev">›</span></div></div>
      <div class="grid2">
        <div class="card tap" id="pRush"><div class="card-title">⚡ Штурм</div><div class="card-sub">3 минуты · рекорд ${S.rushBest}</div></div>
        <div class="card tap" id="pDaily"><div class="card-title">📅 Задача дня</div><div class="card-sub">${S.daily.done ? 'Решена ✓' : 'Не решена'}</div></div>
      </div>
      <h3>По уровню (Эло)</h3>
      <div id="ranges"></div>
      <h3>По темам</h3>
      <div id="themes"></div>
    </div>`);
    view.appendChild(el);
    const rb = $('#ranges', el);
    counts.forEach(c => {
      const pct = c.total ? c.solved / c.total : 0;
      const it = h(`<div class="list-item"><div class="list-icon">${c.r.icon}</div><div class="grow">
        <div class="card-title">${c.r.name} <span class="badge">${c.r.min}${c.r.max > 5000 ? '+' : '–' + c.r.max}</span></div>
        <div class="row" style="margin-top:6px"><div class="bar grow"><i style="width:${pct * 100}%"></i></div><span class="small muted">${c.solved}/${c.total}</span></div></div><span class="chev">›</span></div>`);
      it.onclick = () => go('range', { id: c.r.id });
      rb.appendChild(it);
    });
    const tb = $('#themes', el);
    const themeList = ['fork', 'pin', 'skewer', 'discoveredAttack', 'hangingPiece', 'backRankMate', 'mateIn1', 'mateIn2', 'mateIn3', 'deflection', 'attraction', 'sacrifice', 'capturingDefender', 'promotion', 'trappedPiece', 'intermezzo', 'endgame', 'opening'];
    const grid = h('<div class="grid2"></div>');
    themeList.forEach(t => {
      const n = P.filter(p => p.themes.includes(t)).length; if (!n) return;
      const st = S.themes[t];
      const it = h(`<div class="card tap" style="margin:0"><div class="card-title" style="font-size:15px">${THEME_RU[t]}</div><div class="card-sub">${n} задач${st ? ` · ${Math.round(st[0] / st[1] * 100)}% верно` : ''}</div></div>`);
      it.onclick = () => go('themeRun', { theme: t });
      grid.appendChild(it);
    });
    tb.appendChild(grid);
    $('#pRated', el).onclick = () => go('rated');
    $('#pRush', el).onclick = () => go('rush');
    $('#pDaily', el).onclick = () => go('daily');
  };
  VIEWS.range = function (a) {
    const r = RANGES.find(x => x.id === a.id);
    const pool = P.filter(p => p.rating >= r.min && p.rating < r.max);
    const seen = {};
    puzzleScreen({ title: `${r.name} · ${r.min}${r.max > 5000 ? '+' : '–' + r.max}`, next: () => {
      let c = pool.filter(p => !S.solved[p.id] && !seen[p.id]); if (!c.length) c = pool.filter(p => !seen[p.id]); if (!c.length) c = pool;
      const q = rnd(c); seen[q.id] = 1; return q;
    } });
  };
  VIEWS.themeRun = function (a) {
    const pool = P.filter(p => p.themes.includes(a.theme)); const seen = {};
    puzzleScreen({ title: THEME_RU[a.theme], next: () => { const q = pickNear(pool, S.rating, seen); seen[q.id] = 1; return q; } });
  };

  // ---------- Дебюты ----------
  const OP = window.OPENINGS;
  const parsed = {};
  function parseLine(o, i) {
    const key = o.id + ':' + i;
    if (parsed[key]) return parsed[key];
    const l = o.lines[i];
    const toks = l.pgn.match(/\{[^}]*\}|[^\s{}]+/g);
    const c = new Chess(); const moves = [];
    for (const t of toks) {
      if (t[0] === '{') { if (moves.length) moves[moves.length - 1].comment = t.slice(1, -1).trim(); continue; }
      const m = c.move(t); moves.push({ san: m.san, from: m.from, to: m.to, promotion: m.promotion, comment: '' });
    }
    return (parsed[key] = { key, o, l, i, side: l.side || o.side, moves });
  }
  function lineState(key) { return S.lines[key] || { box: 0, reps: 0, due: null, seen: false }; }
  function dueLines() {
    const t = today(), out = [];
    OP.forEach(o => o.lines.forEach((l, i) => { const st = S.lines[o.id + ':' + i]; if (st && st.reps > 0 && st.due && st.due <= t) out.push(o.id + ':' + i); }));
    return out;
  }
  function suggestNewLine() {
    const ordered = OP.filter(o => o.level === S.level).concat(OP.filter(o => o.level !== S.level));
    for (const o of ordered) for (let i = 0; i < o.lines.length; i++) { const k = o.id + ':' + i; if (!S.lines[k] || !S.lines[k].reps) return { o, l: o.lines[i], key: k }; }
    return null;
  }
  const lineFromKey = k => { const [id, i] = k.split(':'); return parseLine(OP.find(o => o.id === id), +i); };
  function lineBadge(st) {
    if (!st.reps) return st.seen ? '<span class="badge">изучен</span>' : '<span class="badge">новый</span>';
    if (st.due && st.due <= today()) return '<span class="badge y">повторить</span>';
    if (st.box >= 3) return '<span class="badge g">выучен ✓</span>';
    return '<span class="badge g">в процессе</span>';
  }
  let opFilter = 0;
  VIEWS.openings = function () {
    setTitle('Дебюты');
    const el = h(`<div>
      <div class="seg" id="of"><button data-v="0">Все</button><button data-v="3">3 разряд</button><button data-v="2">2 разряд</button></div>
      <div id="olist"></div></div>`);
    view.appendChild(el);
    el.querySelectorAll('#of button').forEach(b => { b.classList.toggle('on', +b.dataset.v === opFilter); b.onclick = () => { opFilter = +b.dataset.v; replace('openings'); }; });
    const list = $('#olist', el);
    const groups = [['w', 'За белых'], ['b', 'За чёрных']];
    const due = dueLines();
    for (const [side, name] of groups) {
      const items = OP.filter(o => o.side === side && o.id !== 'traps' && (!opFilter || o.level === opFilter));
      if (!items.length) continue;
      list.appendChild(h(`<h3>${name}</h3>`));
      items.forEach(o => list.appendChild(openingItem(o, due)));
    }
    const tr = OP.find(o => o.id === 'traps');
    if (!opFilter || opFilter === tr.level) { list.appendChild(h('<h3>Ловушки</h3>')); list.appendChild(openingItem(tr, due)); }
  };
  function openingItem(o, due) {
    const n = o.lines.length;
    const learned = o.lines.filter((l, i) => lineState(o.id + ':' + i).box >= 3).length;
    const started = o.lines.filter((l, i) => lineState(o.id + ':' + i).reps > 0).length;
    const d = due.filter(k => k.startsWith(o.id + ':')).length;
    const it = h(`<div class="list-item"><div class="list-icon">${ico(o.icon)}</div><div class="grow">
      <div class="card-title">${o.name}<span class="lvl-pill ${o.level === 2 ? 'l2' : ''}">${o.level} р.</span>${d ? `<span class="badge y">${d}</span>` : ''}</div>
      <div class="card-sub">${o.eco} · ${n} вариант${n > 4 ? 'ов' : 'а'} · начато ${started}</div>
      <div class="bar" style="margin-top:7px"><i style="width:${learned / n * 100}%"></i></div></div><span class="chev">›</span></div>`);
    it.onclick = () => go('opening', { id: o.id });
    return it;
  }
  VIEWS.opening = function (a) {
    const o = OP.find(x => x.id === a.id);
    setTitle(o.name);
    const el = h(`<div><div class="card"><div class="card-title">${o.name}<span class="lvl-pill ${o.level === 2 ? 'l2' : ''}">${o.level} разряд</span></div>
      <p class="muted" style="margin:8px 0 0">${o.desc}</p></div>
      <button class="btn" id="trAll">▶ Тренировать все варианты</button>
      <h3>Варианты</h3><div id="ll"></div></div>`);
    view.appendChild(el);
    const ll = $('#ll', el);
    o.lines.forEach((l, i) => {
      const pl = parseLine(o, i), st = lineState(pl.key);
      const it = h(`<div class="card"><div class="row"><div class="grow"><div class="card-title" style="font-size:15px">${l.name} ${lineBadge(st)}</div>
        <div class="card-sub">За ${pl.side === 'w' ? 'белых' : 'чёрных'} · ${Math.ceil(pl.moves.length / 2)} ходов${st.reps ? ' · повторений: ' + st.reps : ''}</div></div></div>
        <div class="btns" style="margin-top:10px"><button class="btn gray sm" data-a="s">📖 Изучить</button><button class="btn sm" data-a="t">🎯 Тренировать</button></div></div>`);
      it.querySelector('[data-a=s]').onclick = () => go('study', { key: pl.key });
      it.querySelector('[data-a=t]').onclick = () => go('train', { queue: [pl.key] });
      ll.appendChild(it);
    });
    $('#trAll', el).onclick = () => go('train', { queue: o.lines.map((l, i) => o.id + ':' + i) });
  };

  VIEWS.study = function (a) {
    const L = lineFromKey(a.key);
    view.className = 'flush';
    setTitle(L.o.name);
    const root = h(`<div class="trainer"><div class="status"><div class="who ${L.side}"></div><div class="grow"><div class="msg">${L.l.name}</div><div class="sub">Изучение · за ${L.side === 'w' ? 'белых' : 'чёрных'}</div></div></div></div>`);
    view.appendChild(root);
    const bh = h('<div></div>'); root.appendChild(bh);
    const board = Board(bh, { orientation: L.side });
    const panel = h(`<div class="panel"><div class="moves"></div><div class="comment"></div>
      <div class="navbtns"><button data-n="first">⏮</button><button data-n="prev">◀</button><button data-n="next">▶</button><button data-n="last">⏭</button></div>
      <button class="btn" id="goTrain">🎯 Тренировать вариант</button></div>`);
    root.appendChild(panel);
    let ply = 0;
    function show(anim) {
      const c = new Chess();
      for (let i = 0; i < ply; i++) c.move(L.moves[i].san);
      const lm = ply ? [L.moves[ply - 1].from, L.moves[ply - 1].to] : null;
      board.setPosition(c, lm, anim);
      if (ply && anim) moveSound(c.history({ verbose: true }).slice(-1)[0]);
      const mv = panel.querySelector('.moves'); mv.innerHTML = '';
      L.moves.forEach((m, i) => {
        if (i % 2 === 0) mv.appendChild(h(`<span class="n">${i / 2 + 1}.</span>`));
        const s = h(`<span class="${i === ply - 1 ? 'cur' : ''}">${m.san}</span>`); s.onclick = () => { ply = i + 1; show(); }; mv.appendChild(s);
      });
      const cur = mv.querySelector('.cur'); if (cur) cur.scrollIntoView({ block: 'nearest' });
      const cm = ply ? L.moves[ply - 1].comment : '';
      panel.querySelector('.comment').innerHTML = ply === 0 ? `<span class="muted">Нажимайте ▶, чтобы пройти вариант ход за ходом. Комментарии объясняют идеи.</span>` :
        `<b>${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'} ${L.moves[ply - 1].san}</b> ${cm || '<span class="dim">—</span>'}`;
      if (ply === L.moves.length) { const st = Object.assign(lineState(L.key)); if (!st.seen) { st.seen = true; S.lines[L.key] = st; save(); } }
    }
    panel.querySelectorAll('.navbtns button').forEach(b => b.onclick = () => {
      const n = b.dataset.n;
      if (n === 'first') ply = 0; else if (n === 'last') ply = L.moves.length;
      else if (n === 'prev') ply = Math.max(0, ply - 1); else ply = Math.min(L.moves.length, ply + 1);
      show(n === 'next');
    });
    $('#goTrain', panel).onclick = () => replace('train', { queue: [L.key] });
    show();
  };

  const BOX_DAYS = [0, 1, 3, 7, 14, 30, 60];
  VIEWS.train = function (a) {
    const queue = a.queue.slice();
    let qi = 0;
    view.className = 'flush';
    const root = h(`<div class="trainer"><div class="status"><div class="who"></div><div class="grow"><div class="msg"></div><div class="sub"></div></div><div class="chip qn"></div></div></div>`);
    view.appendChild(root);
    const status = root.querySelector('.status');
    const bh = h('<div></div>'); root.appendChild(bh);
    const board = Board(bh, { onMove });
    const panel = h(`<div class="panel"><div class="comment"></div><div class="btns"><button class="btn gray" id="tHint">💡 Подсказка</button><button class="btn gray" id="tStudy">📖 Изучить</button></div></div>`);
    root.appendChild(panel);
    let L, chess, ply, errs, errsHere, busy, timer;
    const setS = (k, m, s) => { status.className = 'status ' + (k || ''); status.querySelector('.msg').innerHTML = m; status.querySelector('.sub').innerHTML = s || ''; };
    function start() {
      L = lineFromKey(queue[qi]);
      setTitle(L.o.name);
      chess = new Chess(); ply = 0; errs = 0; errsHere = 0; busy = false;
      board.setOrientation(L.side); board.movableColor = L.side;
      board.setPosition(chess, null);
      status.querySelector('.who').className = 'who ' + L.side;
      status.querySelector('.qn').textContent = (qi + 1) + '/' + queue.length;
      panel.querySelector('.comment').innerHTML = `<b>${L.l.name}</b><br><span class="muted">Сыграйте вариант по памяти за ${L.side === 'w' ? 'белых' : 'чёрных'}.</span>`;
      setS('', 'Ваш ход', L.l.name);
      step();
    }
    function step() {
      if (ply >= L.moves.length) { complete(); return; }
      const sideToMove = ply % 2 === 0 ? 'w' : 'b';
      if (sideToMove !== L.side) {
        busy = true; board.interactive = false;
        timer = setTimeout(() => {
          const m = L.moves[ply]; const mv = chess.move(m.san); ply++;
          board.setPosition(chess, [mv.from, mv.to], true); moveSound(mv);
          if (m.comment) panel.querySelector('.comment').innerHTML = `<b>${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'} ${m.san}</b> ${m.comment}`;
          step();
        }, ply === 0 ? 400 : 550);
      } else {
        busy = false; board.interactive = true; errsHere = 0;
        if (!status.classList.contains('ok')) setS('', 'Ваш ход', 'Какой ход по теории?');
      }
    }
    function onMove(from, to, promo) {
      if (busy) return;
      const m = L.moves[ply];
      if (m.from === from && m.to === to) {
        const mv = chess.move({ from, to, promotion: m.promotion }); ply++;
        board.setPosition(chess, [mv.from, mv.to]); moveSound(mv);
        panel.querySelector('.comment').innerHTML = `<b>${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'} ${m.san}</b> ${m.comment || '<span class="dim">Верно.</span>'}`;
        setS('ok', '✓ ' + m.san, 'Правильно!');
        setTimeout(() => { if (ply < L.moves.length && status.classList.contains('ok')) setS('', 'Ваш ход', L.l.name); }, 700);
        step();
      } else {
        errs++; errsHere++;
        beep('bad'); board.shake();
        setS('err', '✗ Не по теории', errsHere >= 2 ? 'Смотрите стрелку' : 'Попробуйте другой ход');
        board.clearMarks(); board.mark(to, 'bad');
        if (errsHere >= 2) board.arrow(m.from, m.to);
        setTimeout(() => { board.marks = {}; board.render(); }, 600);
      }
    }
    function hintFn() { if (busy || ply >= L.moves.length) return; errs++; const m = L.moves[ply]; board.clearMarks(); board.mark(m.from, 'hint'); }
    function complete() {
      board.interactive = false;
      const st = Object.assign({}, lineState(L.key));
      st.reps++; st.seen = true;
      st.box = errs === 0 ? Math.min(st.box + 1, BOX_DAYS.length - 1) : Math.max(1, st.box - 1);
      st.due = addDays(today(), BOX_DAYS[st.box]);
      S.lines[L.key] = st;
      const d = day(); d.o++; d.xp += errs ? 8 : 15; save();
      beep(errs ? 'ok' : 'win');
      const last = qi >= queue.length - 1;
      const msg = errs === 0 ? 'Без ошибок! Следующее повторение через ' + BOX_DAYS[st.box] + ' ' + plural(BOX_DAYS[st.box], 'день', 'дня', 'дней') + '.' : `Ошибок: ${errs}. Повторим через ${BOX_DAYS[st.box]} ${plural(BOX_DAYS[st.box], 'день', 'дня', 'дней')}.`;
      setS('ok', errs ? 'Вариант пройден' : '🎉 Идеально!', msg);
      panel.innerHTML = `<div class="comment">${msg}</div>`;
      const row = h('<div class="btns"></div>');
      const again = h('<button class="btn gray">↺ Ещё раз</button>'); again.onclick = () => start();
      const next = h(`<button class="btn">${last ? 'Готово' : 'Следующий →'}</button>`);
      next.onclick = () => { if (last) back(); else { qi++; rebuildPanel(); start(); } };
      row.appendChild(again); row.appendChild(next); panel.appendChild(row);
      checkGoal();
    }
    function rebuildPanel() {
      panel.innerHTML = `<div class="comment"></div><div class="btns"><button class="btn gray" id="tHint">💡 Подсказка</button><button class="btn gray" id="tStudy">📖 Изучить</button></div>`;
      $('#tHint', panel).onclick = hintFn;
      $('#tStudy', panel).onclick = () => go('study', { key: L.key });
    }
    rebuildPanel();
    cleanup = () => clearTimeout(timer);
    start();
  };

  // ---------- Тактика ----------
  VIEWS.tactics = function () {
    setTitle('Тактика');
    const el = h(`<div><p class="muted" style="margin-top:0">Уроки по тактическим приёмам: короткая теория и практика на реальных задачах вашего уровня.</p><div id="tl"></div></div>`);
    view.appendChild(el);
    const tl = $('#tl', el);
    for (const lvl of [3, 2]) {
      tl.appendChild(h(`<h3>${lvl} разряд</h3>`));
      window.TACTICS.filter(t => t.level === lvl).forEach(t => {
        const st = S.lessons[t.id] || { solved: 0 };
        const n = P.filter(p => p.themes.some(x => t.themes.includes(x))).length;
        const it = h(`<div class="list-item"><div class="list-icon">${t.icon}</div><div class="grow">
          <div class="card-title">${t.name} ${st.done ? '<span class="badge g">пройден ✓</span>' : ''}</div>
          <div class="row" style="margin-top:6px"><div class="bar grow"><i style="width:${Math.min(st.solved, 10) * 10}%"></i></div><span class="small muted">${Math.min(st.solved, 10)}/10 · ${n} задач</span></div></div><span class="chev">›</span></div>`);
        it.onclick = () => go('lesson', { id: t.id });
        tl.appendChild(it);
      });
    }
  };
  VIEWS.lesson = function (a) {
    const t = window.TACTICS.find(x => x.id === a.id);
    setTitle(t.name);
    const st = S.lessons[t.id] || { solved: 0 };
    const el = h(`<div><div class="card theory"><div class="card-title" style="margin-bottom:10px">${t.icon} ${t.name}<span class="lvl-pill ${t.level === 2 ? 'l2' : ''}">${t.level} разряд</span></div>
      ${t.text.map(p => `<p>${p}</p>`).join('')}</div>
      <div class="card"><div class="row"><div class="grow"><div class="card-title">Практика</div><div class="card-sub">Решите 10 задач по теме, чтобы пройти урок</div></div>
      <div class="ring" style="width:56px;height:56px">${ringSVG(Math.min(st.solved, 10) / 10, 56, 6)}<div class="val" style="font-size:14px">${Math.min(st.solved, 10)}/10</div></div></div></div>
      <button class="btn" id="lgo">▶ ${st.solved ? 'Продолжить практику' : 'Начать практику'}</button></div>`);
    view.appendChild(el);
    $('#lgo', el).onclick = () => go('lessonRun', { id: t.id });
  };
  VIEWS.lessonRun = function (a) {
    const t = window.TACTICS.find(x => x.id === a.id);
    const pool = P.filter(p => p.themes.some(x => t.themes.includes(x)));
    const seen = {};
    const target = S.level === 2 ? Math.max(S.rating, 1350) : Math.min(Math.max(S.rating - 100, 900), 1400);
    puzzleScreen({
      title: t.name,
      next: () => { const q = pickNear(pool, target, seen); seen[q.id] = 1; return q; },
      onResult: (p, ok) => {
        const st = S.lessons[t.id] || { solved: 0 };
        if (ok) st.solved++;
        if (st.solved >= 10 && !st.done) { st.done = true; day().l++; addXP(30); setTimeout(() => celebrate('🎓', 'Урок пройден!', `«${t.name}» — 10 задач решено.`, [{ t: 'Продолжить решать' }, { t: 'К урокам', f: () => tab('tactics') }]), 900); }
        S.lessons[t.id] = st; save();
      }
    });
  };

  // ---------- Прогресс ----------
  VIEWS.progress = function () {
    setTitle('Прогресс');
    const ids = Object.keys(S.solved), ok = ids.filter(i => S.solved[i] === 1).length;
    const acc = ids.length ? Math.round(ok / ids.length * 100) : 0;
    const learned = Object.values(S.lines).filter(l => l.box >= 3).length;
    const totalLines = OP.reduce((s, o) => s + o.lines.length, 0);
    const el = h(`<div>
      <div class="grid2" style="margin-bottom:10px">
        <div class="stat"><b>🧩 ${Math.round(S.rating)}</b><span>Рейтинг задач</span></div>
        <div class="stat"><b>🔥 ${streak()}</b><span>Серия · рекорд ${Math.max(S.bestStreak, streak())}</span></div>
        <div class="stat"><b>${ok}</b><span>Решено задач · ${acc}% точность</span></div>
        <div class="stat"><b>${learned}/${totalLines}</b><span>Дебютных вариантов выучено</span></div>
      </div>
      <h3>Сегодня</h3>
      <div class="card"><div class="grid2" style="gap:6px">
        <div>Задач решено: <b>${day().p}</b></div><div>Ошибок: <b>${day().pf}</b></div>
        <div>Дебютов: <b>${day().o}</b></div><div>Опыт: <b>${day().xp} XP</b></div></div></div>
      <h3>Рейтинг задач</h3><div class="card" id="chart"></div>
      <h3>Активность · 12 недель</h3><div class="card"><div class="heat" id="heat"></div>
        <div class="row small dim" style="margin-top:8px;justify-content:flex-end;gap:4px">меньше <i style="width:10px;height:10px;border-radius:2px;background:#2b2926;display:inline-block"></i><i style="width:10px;height:10px;border-radius:2px;background:#3e5a2a;display:inline-block"></i><i style="width:10px;height:10px;border-radius:2px;background:#81b64c;display:inline-block"></i><i style="width:10px;height:10px;border-radius:2px;background:#a8e06c;display:inline-block"></i> больше</div></div>
      <h3>Темы: точность</h3><div class="card" id="th"></div>
      <h3>Дебюты</h3><div class="card" id="opp"></div>
    </div>`);
    view.appendChild(el);
    // график
    const hist = S.hist.slice(-80);
    const ch = $('#chart', el);
    if (hist.length < 2) ch.innerHTML = '<p class="muted small" style="margin:0">Решите несколько рейтинговых задач, чтобы увидеть график.</p>';
    else {
      const vals = hist.map(x => x[1]); const mn = Math.min(...vals) - 20, mx = Math.max(...vals) + 20;
      const W = 320, H = 140, pts = vals.map((v, i) => [i / (vals.length - 1) * W, H - (v - mn) / (mx - mn) * H]);
      const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
      ch.innerHTML = `<svg class="chart" viewBox="-30 -10 360 165" preserveAspectRatio="none">
        <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#81b64c" stop-opacity=".35"/><stop offset="1" stop-color="#81b64c" stop-opacity="0"/></linearGradient></defs>
        <text x="-28" y="4" fill="#8b8987" font-size="11">${Math.round(mx)}</text><text x="-28" y="${H}" fill="#8b8987" font-size="11">${Math.round(mn)}</text>
        <path d="${path} L${W},${H} L0,${H} Z" fill="url(#g)"/><path d="${path}" fill="none" stroke="#81b64c" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>`;
    }
    // тепловая карта
    const heat = $('#heat', el);
    const dow = (new Date().getDay() + 6) % 7;
    const start = addDays(today(), -(7 * 11 + dow));
    for (let i = 0; i < 84; i++) {
      const k = addDays(start, i); const d = S.days[k];
      const xp = d ? d.xp : 0;
      const lv = !xp ? '' : xp < 30 ? 'l1' : xp < 80 ? 'l2' : xp < 150 ? 'l3' : 'l4';
      const c = h(`<i class="${lv}" title="${k}: ${xp} XP"></i>`);
      if (k > today()) c.style.opacity = '.25';
      heat.appendChild(c);
    }
    // темы
    const th = $('#th', el);
    const rows = Object.entries(S.themes).filter(([t]) => THEME_RU[t] && !['middlegame', 'endgame', 'opening', 'mate'].includes(t)).sort((a, b) => b[1][1] - a[1][1]).slice(0, 10);
    if (!rows.length) th.innerHTML = '<p class="muted small" style="margin:0">Пока нет данных.</p>';
    rows.forEach(([t, [o, n]]) => {
      const pc = Math.round(o / n * 100);
      th.appendChild(h(`<div class="theme-row"><span class="name">${THEME_RU[t]}</span><div class="bar grow"><i style="width:${pc}%;background:${pc >= 70 ? '#81b64c' : pc >= 45 ? '#f7c631' : '#e05a4f'}"></i></div><span class="small muted" style="width:62px;text-align:right">${pc}% · ${n}</span></div>`));
    });
    if (rows.length) {
      const weak = rows.filter(r => r[1][1] >= 3).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])[0];
      if (weak) { const b = h(`<button class="btn gray sm" style="margin-top:10px">Тренировать слабую тему: ${THEME_RU[weak[0]]}</button>`); b.onclick = () => go('themeRun', { theme: weak[0] }); th.appendChild(b); }
    }
    const opp = $('#opp', el);
    OP.forEach(o => {
      const n = o.lines.length, l = o.lines.filter((x, i) => lineState(o.id + ':' + i).box >= 3).length, s = o.lines.filter((x, i) => lineState(o.id + ':' + i).reps > 0).length;
      opp.appendChild(h(`<div class="theme-row"><span class="name">${o.name}</span><div class="bar grow"><i style="width:${(l / n) * 100}%"></i></div><span class="small muted" style="width:62px;text-align:right">${l}/${n}${s > l ? ' (' + s + ')' : ''}</span></div>`));
    });
  };

  // ---------- Настройки ----------
  function openSettings() {
    const seg = (id, opts, cur) => `<div class="seg" id="${id}">${opts.map(([v, t]) => `<button data-v="${v}" class="${String(v) === String(cur) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    const m = modal(`<h2>Настройки</h2>
      <div class="opt-label">Мой уровень</div>${seg('sLvl', [[3, '3 разряд'], [2, '2 разряд']], S.level)}
      <div class="opt-label">Цель дня: задачи</div>${seg('sGp', [[5, '5'], [10, '10'], [15, '15'], [25, '25']], S.goal.p)}
      <div class="opt-label">Цель дня: дебютные варианты</div>${seg('sGo', [[1, '1'], [2, '2'], [3, '3'], [5, '5']], S.goal.o)}
      <div class="opt-label">Доска</div>${seg('sTh', [['green', 'Зелёная'], ['brown', 'Коричневая'], ['blue', 'Синяя']], S.theme)}
      <div class="opt-label">Звук</div>${seg('sSnd', [[1, 'Вкл'], [0, 'Выкл']], S.sound ? 1 : 0)}
      <button class="btn" id="sOk" style="margin-top:16px">Готово</button>
      <button class="btn gray sm" id="sReset">Сбросить прогресс</button>
      <p class="small dim" style="text-align:center">Задачи: база Lichess (CC0). Фигуры: cburnett (CC BY-SA 3.0). Правила: chess.js (BSD-2).</p>`);
    const bind = (id, fn) => m.querySelectorAll('#' + id + ' button').forEach(b => b.onclick = () => { m.querySelectorAll('#' + id + ' button').forEach(x => x.classList.remove('on')); b.classList.add('on'); fn(b.dataset.v); save(); });
    bind('sLvl', v => { S.level = +v; S.daily = {}; });
    bind('sGp', v => { S.goal.p = +v; });
    bind('sGo', v => { S.goal.o = +v; });
    bind('sTh', v => { S.theme = v; applyTheme(); });
    bind('sSnd', v => { S.sound = v === '1'; });
    m.querySelector('#sOk').onclick = () => { closeModal(); render(); };
    m.querySelector('#sReset').onclick = () => {
      if (confirm('Удалить весь прогресс? Это нельзя отменить.')) { localStorage.removeItem(KEY); S = JSON.parse(JSON.stringify(DEF)); save(); closeModal(); tab('home'); onboard(); }
    };
  }
  function onboard() {
    if (S.onboarded) return;
    const m = modal(`<div class="big-emoji">♟️</div><h2>Добро пожаловать!</h2><p class="muted">Выберите ваш уровень — от него зависят задачи, дебюты и уроки.</p>
      <button class="btn" data-l="3" data-r="1300">3 разряд (≈1200–1400)</button>
      <button class="btn" data-l="2" data-r="1500">2 разряд (≈1400–1600)</button>
      <button class="btn gray" data-l="3" data-r="1000">Только начинаю</button>`, true, true);
    m.querySelectorAll('button').forEach(b => b.onclick = () => { S.level = +b.dataset.l; S.rating = +b.dataset.r; S.onboarded = true; S.daily = {}; save(); closeModal(); render(); });
  }

  applyTheme();
  render();
  onboard();
})();
