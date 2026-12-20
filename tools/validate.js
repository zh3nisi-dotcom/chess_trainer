const fs=require('fs');global.window={};
eval(fs.readFileSync(__dirname+'/../web/lib/chess.min.js','utf8'));
eval(fs.readFileSync(__dirname+'/../web/data/openings.js','utf8'));
const Chess=window.Chess;let bad=0;
for(const o of window.OPENINGS)for(const l of o.lines){
  const toks=l.pgn.replace(/\{[^}]*\}/g,' ').trim().split(/\s+/);const c=new Chess();
  for(const t of toks){try{c.move(t)}catch(e){console.log('BAD',o.id,l.name,t);bad++;break}}
  if(l.name.includes('Легаля')||l.name.includes('Блэкберна'))console.log(l.name,'mate?',c.isCheckmate());
}
console.log('openings bad',bad);
