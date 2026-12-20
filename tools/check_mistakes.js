// Проверка позиций «типичная ошибка» движком Stockfish: node tools/check_mistakes.js
const fs=require('fs');global.window={};
eval(fs.readFileSync(__dirname+'/../web/lib/chess.min.js','utf8'));const Chess=window.Chess;
const src=require('./mistakes_src.js');
const sf=require('stockfish');
const DEPTH=+process.env.DEPTH||16;
function engine(){return new Promise(res=>{const q=[];let w;const e=sf('lite-single',l=>{q.forEach(f=>f(l))});
  const api={send:c=>e.postMessage?e.postMessage(c):e.processCommand?e.processCommand(c):e.sendCommand(c),on:f=>q.push(f),off:f=>q.splice(q.indexOf(f),1),e};
  const f=l=>{if(l==='uciok'){api.off(f);res(api)}};api.on(f);setTimeout(()=>api.send('uci'),50);});}
function evalPos(E,fen,moves){return new Promise(res=>{let sc=null;const f=l=>{const m=l.match(/score (cp|mate) (-?\d+)/);if(m&&/ depth \d+/.test(l))sc=m[1]==='cp'?+m[2]:(+m[2]>0?100000-+m[2]:-100000-+m[2]);
  if(l.startsWith('bestmove')){E.off(f);res({sc,best:l.split(' ')[1]})}};E.on(f);E.send('position fen '+fen+(moves?' moves '+moves:''));E.send('go depth '+DEPTH);});}
(async()=>{const E=await engine();E.send('setoption name Hash value 64');const out={};let fail=0;
 for(const [k,list] of Object.entries(src)){out[k]=[];for(const it of list){ if(it.skip)continue;
  const c=new Chess();it.pgn.split(' ').forEach(s=>c.move(s));const fen=c.fen();
  const uci=s=>{const t=new Chess(fen);const m=t.move(s);return m.from+m.to+(m.promotion||'')};
  const base=await evalPos(E,fen);
  const g=await evalPos(E,fen,uci(it.good)); const gs=-g.sc;
  let bs=null; if(it.bad){const b=await evalPos(E,fen,uci(it.bad)); bs=-b.sc;}
  const best=new Chess(fen).move({from:base.best.slice(0,2),to:base.best.slice(2,4),promotion:base.best[4]}).san;
  let ok = gs>=base.sc-(it.soft?40:60);
  if(it.type==='avoid') ok = ok && bs!==null && gs-bs>=(it.soft?25:80);
  if(it.type==='punish') ok = ok && gs>=70;
  if(!ok)fail++;
  console.log((ok?'OK  ':'FAIL'),k,'|',it.title,'| best',best,base.sc,'| good',it.good,gs,'| bad',it.bad||'-',bs);
  if(ok)out[k].push(Object.assign({fen},it));
 }}
 fs.writeFileSync(__dirname+'/../web/data/mistakes.js','/* Типичные ошибки в дебютах (проверено Stockfish). Генерируется tools/check_mistakes.js */\nwindow.MISTAKES='+JSON.stringify(out,null,0)+';\n');
 console.log('fail',fail);process.exit(0);})();
