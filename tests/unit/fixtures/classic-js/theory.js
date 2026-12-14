'use strict';

/* ============================================================
   1. MUSIC THEORY  (keys and scales)
   ============================================================ */
var KEYS=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
var SCALES={
  minor:{label:'Minor',steps:[0,2,3,5,7,8,10]},
  major:{label:'Major',steps:[0,2,4,5,7,9,11]},
  penta:{label:'Pentatonic',steps:[0,3,5,7,10]},
  dorian:{label:'Dorian',steps:[0,2,3,5,7,9,10]}
};
var STEPS=16, ROWS=8;

function rowNotes(base){
  var k=state.key>6?state.key-12:state.key, s=SCALES[state.scale].steps, out=[];
  for(var i=0;i<ROWS;i++) out.push(base+k+12*Math.floor(i/s.length)+s[i%s.length]);
  return out;
}
function mod12(m){return ((m%12)+12)%12;}
function noteName(m){return KEYS[mod12(m)];}
/* Chords are built by stacking every other note of the scale. Pentatonic borrows the full minor scale. */
function chordScale(){return state.scale==='penta'?SCALES.minor.steps:SCALES[state.scale].steps;}
function chordAt(d){
  var s=chordScale(),n=s.length,get=function(i){return s[i%n]+12*Math.floor(i/n);};
  var r=get(d),t=get(d+2),f=get(d+4),a=t-r,b=f-t;
  var q=(a===4&&b===3)?'major':(a===3&&b===4)?'minor':(a===3&&b===3)?'dim':'aug';
  var rom=['I','II','III','IV','V','VI','VII'][d];
  if(q==='minor'||q==='dim')rom=rom.toLowerCase();
  if(q==='dim')rom+='\u00b0';
  var root=mod12(state.key+r);
  return {deg:d,quality:q,roman:rom,name:KEYS[root]+(q==='minor'?'m':q==='dim'?'dim':q==='aug'?'aug':''),
    semis:[r,t,f],third:a,fifth:f-r,pcs:[root,mod12(state.key+t),mod12(state.key+f)]};
}
function chordForStep(s){return chordAt(state.prog[Math.floor(s/4)]);}
var PROG_IDEAS={
  minor:[[0,0,5,6],[0,5,2,6],[0,3,5,4],[0,6,5,6],[0,2,3,5]],
  major:[[0,4,5,3],[0,3,4,3],[5,3,0,4],[0,5,3,4],[0,0,3,4]]
};
var GROOVES={
  'Four-floor':{kick:[0,4,8,12],clap:[4,12],hat:[2,6,10,14]},
  'Boom bap':{kick:[0,7,10],snare:[4,12],hat:[0,2,4,6,8,10,12,14]},
  'Breakbeat':{kick:[0,2,10,11],snare:[4,7,9,12,15],hat:[0,2,4,6,8,10,12,14]},
  'Half time':{kick:[0,3,10],snare:[8],hat:[0,2,4,6,8,10,12],ohat:[14]},
  'Two-step':{kick:[0,10],snare:[4,12],hat:[2,6,8,14],ohat:[11]}
};
function hz(m){return 440*Math.pow(2,(m-69)/12);}
