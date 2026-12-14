'use strict';

/* ============================================================
   5. PATTERN HELPERS  (ideas, variations)
   ============================================================ */
function rnd(p){return Math.random()<p;}
function pick(a){return a[Math.floor(Math.random()*a.length)];}
function chordPattern(type){
  var def=INSTRUMENTS[type],p=emptyPattern(type),notes=rowNotes(def.base);
  for(var i=0;i<4;i++){
    var pcs=chordAt(state.prog[i]).pcs;
    for(var d=0;d<ROWS-1;d++)if(pcs.indexOf(mod12(notes[d]))>=0)p[d][i*4]=1;
  }
  return p;
}
function genPattern(type){
  var def=INSTRUMENTS[type],p=emptyPattern(type),s;
  if(def.kind==='drum'){
    for(s=0;s<STEPS;s++){
      if(s%4===0?rnd(0.88):rnd(0.1))p.kick[s]=1;
      if(s%2===0?rnd(0.8):rnd(0.25))p.hat[s]=1;
    }
    var back=pick(['snare','clap']);p[back][4]=1;p[back][12]=1;
    if(rnd(0.4))p.snare[pick([7,10,15])]=1;
    if(rnd(0.6)){var o=pick([2,6,10,14]);p.ohat[o]=1;p.hat[o]=0;}
    return p;
  }
  if(type==='pad')return chordPattern(type);
  /* melodies lean on the notes of the chord playing at that beat */
  var deg=def.mono?0:4,dens=def.mono?0.4:0.34,notes=rowNotes(def.base);
  for(s=0;s<STEPS;s++){
    var strong=s%4===0;
    if(!(strong?rnd(def.mono?0.95:0.75):rnd(dens)))continue;
    var pcs=chordForStep(s).pcs,tones=[],rootRow=-1;
    for(var d=0;d<ROWS;d++){var pc=mod12(notes[d]);if(pcs.indexOf(pc)>=0)tones.push(d);if(pc===pcs[0]&&rootRow<0)rootRow=d;}
    if(def.mono&&strong&&rootRow>=0)deg=rootRow;
    else if(tones.length&&rnd(strong?0.9:0.55)){
      tones.sort(function(a,b){return Math.abs(a-deg)-Math.abs(b-deg);});
      deg=tones[rnd(0.65)?0:Math.min(1,tones.length-1)];
    }else deg=Math.max(0,Math.min(ROWS-1,deg+pick([-1,1])));
    p[deg][s]=1;
  }
  return p;
}
function shiftSteps(p,dir){
  var f=function(a){var o=[];for(var s=0;s<STEPS;s++)o.push(a[(s-dir+STEPS)%STEPS]);return o;};
  if(Array.isArray(p))return p.map(f);
  var out={};Object.keys(p).forEach(function(k){out[k]=f(p[k]);});return out;
}
function shiftRows(type,p,dir){
  var edge=dir>0?ROWS-1:0;
  if(p[edge].some(function(v){return v;}))return p;
  var o=emptyPattern(type);
  for(var d=0;d<ROWS;d++){var nd=d+dir;if(nd>=0&&nd<ROWS)o[nd]=p[d].slice();}
  return o;
}
function mutate(type,p){
  var def=INSTRUMENTS[type],s,d;
  if(def.kind==='drum'){
    s=Math.floor(Math.random()*STEPS);p.hat[s]=p.hat[s]?0:1;
    s=pick([3,6,7,10,11,14,15]);var lane=pick(['kick','snare']);p[lane][s]=p[lane][s]?0:1;
    return;
  }
  var on=[];
  for(d=0;d<ROWS;d++)for(s=0;s<STEPS;s++)if(p[d][s])on.push([d,s]);
  for(var n=0;n<2&&on.length;n++){
    var c=on.splice(Math.floor(Math.random()*on.length),1)[0],nd=c[0]+pick([-2,-1,1,2]);
    if(nd<0||nd>=ROWS||p[nd][c[1]])continue;
    p[c[0]][c[1]]=0;p[nd][c[1]]=1;
  }
}
