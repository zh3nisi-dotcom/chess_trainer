const fs=require('fs');global.window={};
eval(fs.readFileSync(__dirname+'/../web/lib/chess.min.js','utf8'));
const Chess=window.Chess;const raw=JSON.parse(fs.readFileSync(__dirname+'/puzzles_raw.json'));
const keep=new Set('fork pin skewer discoveredAttack doubleCheck deflection attraction backRankMate hangingPiece sacrifice capturingDefender trappedPiece promotion advancedPawn mateIn1 mateIn2 mateIn3 mateIn4 mate clearance interference intermezzo exposedKing kingsideAttack attackingF2F7 quietMove defensiveMove endgame middlegame opening xRayAttack smotheredMate'.split(' '));
const out=[];let bad=0;
for(const [id,fen,mv,r,th] of raw){
  const c=new Chess(fen);let ok=true;
  for(const u of mv.split(' ')){try{c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]})}catch(e){ok=false;break}}
  if(!ok){bad++;continue}
  out.push([id,fen,mv,r,th.split(' ').filter(t=>keep.has(t)).join(' ')]);
}
fs.writeFileSync(__dirname+'/../web/data/puzzles.js','/* Задачи из открытой базы Lichess (CC0). [id, FEN, ходы UCI, рейтинг, темы] */\nwindow.PUZZLES='+JSON.stringify(out)+';\n');
console.log(out.length,'bad',bad);
