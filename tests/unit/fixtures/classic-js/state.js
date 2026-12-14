'use strict';

/* ============================================================
   3. STATE  (plain JSON, saved in the browser)
   A track holds up to four loops ("clips"), one per song section A-D.
   track.active is the section whose loop is playing, or -1 for silent.
   ============================================================ */
var STORE='loopbox.v1', MAX_TRACKS=6, SCENES=4, SCENE_NAMES=['A','B','C','D'];
var state, page=0;

function copy(o){return JSON.parse(JSON.stringify(o));}
function findSound(type,name){
  var def=INSTRUMENTS[type],mine=(state&&state.mySounds&&state.mySounds[type])||[];
  if(def.presets[name])return def.presets[name];
  for(var i=0;i<mine.length;i++)if(mine[i].name===name)return mine[i].params;
  return null;
}
function emptyPattern(type){
  var def=INSTRUMENTS[type], zeros=function(){var a=[];for(var i=0;i<STEPS;i++)a.push(0);return a;};
  if(def.kind==='drum'){var o={};def.rows.forEach(function(r){o[r.id]=zeros();});return o;}
  var g=[];for(var i=0;i<ROWS;i++)g.push(zeros());return g;
}
function setSteps(arr,list){list.forEach(function(s){arr[s]=1;});}
function newTrack(type){
  var def=INSTRUMENTS[type],first=Object.keys(def.presets)[0],clips=[];
  for(var i=0;i<SCENES;i++)clips.push(null);
  return {id:'t'+Date.now().toString(36)+Math.floor(Math.random()*1e4).toString(36),type:type,
    soundName:first,sound:copy(def.presets[first]),vol:0,clips:clips,active:-1};
}
/* a new player starts with one drum loop and nothing else */
function defaultState(){
  var d=newTrack('drums'),p=emptyPattern('drums');
  setSteps(p.kick,[0,4,8,12]);setSteps(p.clap,[4,12]);setSteps(p.hat,[2,6,10,14]);
  d.clips[0]=p;d.active=0;
  return {bpm:120,swing:0,key:9,scale:'minor',prog:[0,0,5,6],guide:true,mySounds:{},more:{},tracks:[d]};
}
function valid(s){
  return s&&Array.isArray(s.tracks)&&s.tracks.length>0&&SCALES[s.scale]&&
    s.tracks.every(function(t){return t&&INSTRUMENTS[t.type]&&(t.pattern||Array.isArray(t.clips));});
}
function normalize(s){
  var ok=Array.isArray(s.prog)&&s.prog.length===4&&s.prog.every(function(d){return d>=0&&d<7&&d===Math.floor(d);});
  if(!ok)s.prog=s.scale==='major'?[0,4,5,3]:[0,0,5,6];
  if(typeof s.guide!=='boolean')s.guide=true;
  if(!s.mySounds||typeof s.mySounds!=='object')s.mySounds={};
  if(!s.more||typeof s.more!=='object')s.more={};
  s.tracks.forEach(function(t){
    var def=INSTRUMENTS[t.type],first=Object.keys(def.presets)[0];
    if(!t.sound||typeof t.sound!=='object'){
      /* loops saved by early versions stored a preset name and an XY pad position */
      var n=def.presets[t.preset]?t.preset:first;
      t.sound=copy(def.presets[n]);t.soundName=n;
      if(typeof t.x==='number'&&typeof t.y==='number'){t.sound.bright=t.x;t.sound.echo=t.y;}
    }
    Object.keys(def.presets[first]).forEach(function(k){if(t.sound[k]===undefined)t.sound[k]=def.presets[first][k];});
    if(def.waves&&def.waves.indexOf(t.sound.wave)<0)t.sound.wave=def.presets[first].wave;
    if(!Array.isArray(t.clips)){
      /* versions before the loop board had one pattern per track */
      t.clips=[t.pattern||null];t.active=(t.pattern&&!t.mute)?0:-1;
    }
    while(t.clips.length<SCENES)t.clips.push(null);
    if(typeof t.active!=='number'||t.active<0||!t.clips[t.active])t.active=-1;
    if(typeof t.vol!=='number')t.vol=0;
    delete t.pattern;delete t.preset;delete t.x;delete t.y;delete t.mute;
  });
  return s;
}
function load(){try{var s=JSON.parse(localStorage.getItem(STORE));return valid(s)?s:null;}catch(e){return null;}}
var saveTimer;
function flush(){clearTimeout(saveTimer);try{localStorage.setItem(STORE,JSON.stringify(state));}catch(e){}}
function save(){clearTimeout(saveTimer);saveTimer=setTimeout(flush,200);}
function track(id){for(var i=0;i<state.tracks.length;i++)if(state.tracks[i].id===id)return state.tracks[i];return null;}
function trackName(t){
  var same=state.tracks.filter(function(o){return o.type===t.type;}), n=same.indexOf(t)+1;
  return INSTRUMENTS[t.type].label+(n>1?' '+n:'');
}
