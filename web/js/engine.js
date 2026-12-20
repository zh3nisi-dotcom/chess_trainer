/* Обёртка над Stockfish (WebAssembly в Web Worker). */
(function () {
  'use strict';
  const PATH = 'lib/engine/stockfish-19-lite-single.js';

  function Engine() {
    const self = { ready: false, failed: false, busy: false };
    let worker = null, listeners = [], readyCbs = [], queue = Promise.resolve();

    function onLine(line) { listeners.slice().forEach(f => f(line)); }
    function send(cmd) { if (worker) worker.postMessage(cmd); }

    function start() {
      try {
        const wasmUrl = new URL(PATH.replace('.js', '.wasm'), location.href).href;
        worker = new Worker(PATH + '#' + encodeURIComponent(wasmUrl));
        worker.onmessage = e => onLine(String(e.data));
        worker.onerror = () => fail();
      } catch (e) { fail(); return; }
      const t = setTimeout(fail, 15000);
      const f = l => {
        if (l === 'uciok') { send('setoption name Hash value 16'); send('isready'); }
        if (l === 'readyok') { clearTimeout(t); off(f); self.ready = true; readyCbs.splice(0).forEach(c => c(true)); }
      };
      on(f);
      send('uci');
    }
    function fail() { if (self.ready || self.failed) return; self.failed = true; readyCbs.splice(0).forEach(c => c(false)); }
    function on(f) { listeners.push(f); }
    function off(f) { const i = listeners.indexOf(f); if (i >= 0) listeners.splice(i, 1); }

    self.whenReady = () => new Promise(res => { if (self.ready) res(true); else if (self.failed) res(false); else readyCbs.push(res); });

    /* Настройка силы: elo (1320..3190) или null — полная сила; skill 0..20 для слабой игры */
    self.setStrength = function (elo) {
      if (!elo) { send('setoption name UCI_LimitStrength value false'); send('setoption name Skill Level value 20'); return; }
      if (elo < 1320) { send('setoption name UCI_LimitStrength value false'); send('setoption name Skill Level value ' + Math.max(0, Math.round((elo - 700) / 90))); return; }
      send('setoption name Skill Level value 20');
      send('setoption name UCI_LimitStrength value true');
      send('setoption name UCI_Elo value ' + Math.round(elo));
    };

    /* Анализ позиции: {fen, moves[], depth|movetime} -> {best, score(cp с точки зрения ходящего), mate} */
    self.go = function (opts) {
      const job = () => new Promise(res => {
        let score = null, mate = null, pv = null;
        const f = l => {
          if (l.startsWith('info') && l.includes(' score ')) {
            const m = l.match(/score (cp|mate) (-?\d+)/);
            if (m) { if (m[1] === 'cp') { score = +m[2]; mate = null; } else { mate = +m[2]; score = mate > 0 ? 10000 - mate : -10000 - mate; } }
            const p = l.match(/ pv (.+)$/); if (p) pv = p[1].split(' ');
          }
          if (l.startsWith('bestmove')) { off(f); res({ best: l.split(' ')[1], score, mate, pv }); }
        };
        on(f);
        if ('elo' in opts) self.setStrength(opts.elo);
        send('position fen ' + opts.fen + (opts.moves && opts.moves.length ? ' moves ' + opts.moves.join(' ') : ''));
        send(opts.movetime ? 'go movetime ' + opts.movetime : 'go depth ' + (opts.depth || 12));
      });
      queue = queue.then(job, job);
      return queue;
    };
    self.stop = () => send('stop');
    self.newGame = () => { send('ucinewgame'); send('isready'); };
    self.destroy = () => { if (worker) worker.terminate(); worker = null; };
    start();
    return self;
  }

  let shared = null;
  window.getEngine = function () { if (!shared || shared.failed) shared = Engine(); return shared; };
})();
