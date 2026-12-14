'use strict';

/* ============================================================
   2. INSTRUMENT MODULES
   A sound is a plain object of settings, each from 0 to 1 (plus a wave name).
   PARAMS says what every setting means in plain words; the editor and the
   help mode are generated from it, so nothing about a sound is hidden.
   Add an instrument with defineInstrument():
     kind 'drum'  : rows are named voices, play(rowId, time)
     kind 'notes' : rows are scale notes,  play(midiList, time, gate)
     params       : which PARAMS this instrument uses (max 6 fit the editor)
     presets      : built-in sounds, as settings objects
     build(p,out) : turns settings into Tone.js nodes wired to `out`,
                    returns { play, dispose }
   ============================================================ */
function lerp(a,b,v){return a+(b-a)*v;}
function expo(a,b,v){return a*Math.pow(b/a,v);}

var PARAMS={
  attack:{label:'Fade in',lo:'instant',hi:'slow swell',
    help:'How quickly each note reaches full volume. Low gives a sharp hit, high makes it swell in. Synth players call this attack.'},
  hold:{label:'Hold',lo:'pluck',hi:'held',
    help:'How loud the note stays while it is held. Low gives a pluck that dies away, high keeps it going. Called sustain.'},
  release:{label:'Ring out',lo:'short',hi:'long tail',
    help:'How long the sound lingers after the note ends. Called release.'},
  width:{label:'Width',lo:'thin',hi:'wide',
    help:'Layers slightly out-of-tune copies of the wave. More spread sounds thicker and wider. Called unison or detune.'},
  wah:{label:'Wah',lo:'flat',hi:'squelchy',
    help:'How far the filter sweeps open at the start of each note. High gives the squelchy acid bass sound. Called filter envelope.'},
  edge:{label:'Edge',lo:'round',hi:'sharp',
    help:'Boosts the frequencies right where the filter cuts off, which sounds nasal and whistly. Called resonance.'},
  kickPitch:{label:'Kick pitch',lo:'deep',hi:'high',voice:'kick',
    help:'How low the kick drum is tuned. Deep kicks suit slow, heavy music; higher kicks cut through fast music.'},
  kickLen:{label:'Kick length',lo:'tight',hi:'boomy',voice:'kick',
    help:'How long the kick rings. Tight kicks leave room for a bassline; boomy kicks can be the bassline.'},
  snareLen:{label:'Snare length',lo:'snappy',hi:'long',voice:'snare',
    help:'How long the snare and clap noise lasts.'},
  hatLen:{label:'Hat length',lo:'tick',hi:'sizzle',voice:'hat',
    help:'How long the hi-hats last. Short ticks sound tight and fast; longer hats sound loose and washy.'},
  bright:{label:'Brightness',lo:'dark',hi:'bright',
    help:'A filter that removes the high, sharp part of the sound. Turn it down for a darker, muffled tone. Called a low-pass filter.'},
  echo:{label:'Echo',lo:'dry',hi:'spacious',
    help:'Sends the sound into a delay and a reverb, as if it were played in a big room.'}
};
var WAVES={
  sine:{label:'Smooth',help:'Sine wave: a pure tone with no edge, like a flute or a deep sub bass.'},
  triangle:{label:'Soft',help:'Triangle wave: gentle, with a little more colour than a sine.'},
  square:{label:'Hollow',help:'Square wave: woody and hollow, like old video game music.'},
  sawtooth:{label:'Buzzy',help:'Sawtooth wave: bright and buzzy, the classic synth sound.'},
  bell:{label:'Bell',help:'FM synthesis: one wave shakes another very fast, which makes metallic, bell-like tones.'}
};

var INSTRUMENTS={};
function defineInstrument(def){INSTRUMENTS[def.id]=def;}

defineInstrument({
  id:'drums', label:'Drums', kind:'drum', color:'var(--t-drums)',
  rows:[
    {id:'ohat',label:'Open',help:'Open hi-hat: a longer, washier hat. It works well just before a main beat.'},
    {id:'hat',label:'Hat',help:'Hi-hat: a short tick that keeps time between the main beats.'},
    {id:'clap',label:'Clap',help:'Clap: does the same job as a snare, with a looser sound.'},
    {id:'snare',label:'Snare',help:'Snare: the sharp crack. It usually lands on beats 2 and 4.'},
    {id:'kick',label:'Kick',help:'Kick: the low thump. It usually marks the main beats.'}],
  params:['kickPitch','kickLen','snareLen','hatLen','bright','echo'],
  presets:{
    'Boom': {kickPitch:0.1, kickLen:0.7, snareLen:0.5, hatLen:0.4,bright:1,  echo:0.1},
    'Tight':{kickPitch:0.5, kickLen:0.2, snareLen:0.2, hatLen:0.2,bright:1,  echo:0.05},
    'Dusty':{kickPitch:0.3, kickLen:0.45,snareLen:0.75,hatLen:0.6,bright:0.7,echo:0.2}
  },
  build:function(p,out){
    var env=function(d){return {attack:0.001,decay:d,sustain:0,release:0.02};};
    var kickHz=expo(32,65,p.kickPitch);
    var kick=new Tone.MembraneSynth({pitchDecay:0.05,octaves:6,oscillator:{type:'sine'},envelope:{attack:0.001,decay:expo(0.15,0.9,p.kickLen),sustain:0,release:0.05}}).connect(out);
    var snF=new Tone.Filter(1200,'highpass').connect(out);
    var snare=new Tone.NoiseSynth({noise:{type:'white'},envelope:env(expo(0.08,0.4,p.snareLen)),volume:-6}).connect(snF);
    var body=new Tone.MembraneSynth({pitchDecay:0.02,octaves:2,envelope:{attack:0.001,decay:0.12,sustain:0,release:0.02},volume:-10}).connect(out);
    var hatF=new Tone.Filter(7500,'highpass').connect(out);
    var hat=new Tone.NoiseSynth({noise:{type:'white'},envelope:env(expo(0.02,0.14,p.hatLen)),volume:-12}).connect(hatF);
    var ohat=new Tone.NoiseSynth({noise:{type:'white'},envelope:env(expo(0.12,0.6,p.hatLen)),volume:-14}).connect(hatF);
    var clF=new Tone.Filter({frequency:1400,type:'bandpass',Q:1.2}).connect(out);
    var clap=new Tone.NoiseSynth({noise:{type:'pink'},envelope:{attack:0.004,decay:expo(0.1,0.35,p.snareLen),sustain:0,release:0.02},volume:-2}).connect(clF);
    var all=[kick,snF,snare,body,hatF,hat,ohat,clF,clap];
    return {
      play:function(id,t){
        if(id==='kick') kick.triggerAttackRelease(kickHz,'8n',t);
        else if(id==='snare'){snare.triggerAttackRelease('16n',t);body.triggerAttackRelease('G2','16n',t);}
        else if(id==='hat') hat.triggerAttackRelease('32n',t);
        else if(id==='ohat') ohat.triggerAttackRelease('8n',t);
        else if(id==='clap') clap.triggerAttackRelease('16n',t);
      },
      dispose:function(){all.forEach(function(n){n.dispose();});}
    };
  }
});

defineInstrument({
  id:'bass', label:'Bass', kind:'notes', mono:true, base:36, gate:'16n', color:'var(--t-bass)',
  waves:['sine','triangle','square','sawtooth'],
  params:['wah','edge','hold','release','bright','echo'],
  presets:{
    'Sub':   {wave:'sine',    wah:0.2, edge:0.1, hold:0.85,release:0.3, bright:0.6, echo:0},
    'Acid':  {wave:'sawtooth',wah:0.85,edge:0.8, hold:0.5, release:0.2, bright:0.8, echo:0.1},
    'Rubber':{wave:'square',  wah:0.55,edge:0.25,hold:0.1, release:0.15,bright:0.7, echo:0}
  },
  build:function(p,out){
    var s=new Tone.MonoSynth({
      oscillator:{type:p.wave},
      envelope:{attack:0.004,decay:0.2,sustain:lerp(0.05,0.9,p.hold),release:expo(0.04,0.8,p.release)},
      filter:{Q:lerp(0.5,9,p.edge),type:'lowpass',rolloff:-24},
      filterEnvelope:{attack:0.004,decay:0.16,sustain:lerp(0.6,0.1,p.wah),release:0.2,baseFrequency:lerp(260,80,p.wah),octaves:lerp(0.5,5,p.wah)}
    }).connect(out);
    s.volume.value=p.wave==='sine'?-2:(p.wave==='triangle'?-4:-9);
    return {
      play:function(midis,t,gate){s.triggerAttackRelease(hz(midis[0]),gate,t);},
      dispose:function(){s.dispose();}
    };
  }
});

function synthBuilder(p,out,trim){
  var env={attack:expo(0.003,1.2,p.attack),decay:0.25,sustain:lerp(0,0.9,p.hold),release:expo(0.05,2.5,p.release)},s;
  if(p.wave==='bell'){
    s=new Tone.PolySynth(Tone.FMSynth,{harmonicity:3.01,modulationIndex:9,
      envelope:{attack:env.attack,decay:0.7,sustain:env.sustain*0.5,release:env.release},
      modulationEnvelope:{attack:0.001,decay:0.3,sustain:0,release:0.3}});
    s.volume.value=-12+trim;
  }else{
    var fat=p.width>0.05;
    s=new Tone.PolySynth(Tone.Synth,{oscillator:fat?{type:'fat'+p.wave,count:3,spread:p.width*50}:{type:p.wave},envelope:env});
    s.volume.value=((p.wave==='sine'||p.wave==='triangle')?-11:-16)+trim;
  }
  s.connect(out);
  return {
    play:function(midis,t,gate){s.triggerAttackRelease(midis.map(hz),gate,t);},
    dispose:function(){s.releaseAll();s.dispose();}
  };
}
var SYNTH_WAVES=['sine','triangle','square','sawtooth','bell'];
var SYNTH_PARAMS=['attack','hold','release','width','bright','echo'];

defineInstrument({
  id:'lead', label:'Lead', kind:'notes', base:60, gate:'8n', color:'var(--t-lead)',
  waves:SYNTH_WAVES, params:SYNTH_PARAMS,
  presets:{
    'Saw':   {wave:'sawtooth',attack:0.05,hold:0.45,release:0.35,width:0.45,bright:0.8, echo:0.35},
    'Square':{wave:'square',  attack:0.03,hold:0.35,release:0.25,width:0,   bright:0.75,echo:0.3},
    'Bell':  {wave:'bell',    attack:0,   hold:0,   release:0.55,width:0,   bright:0.9, echo:0.45},
    'Glass': {wave:'triangle',attack:0.15,hold:0.25,release:0.6, width:0.2, bright:0.85,echo:0.5}
  },
  build:function(p,out){return synthBuilder(p,out,0);}
});

defineInstrument({
  id:'pad', label:'Chords', kind:'notes', base:48, gate:'4n', color:'var(--t-pad)',
  waves:SYNTH_WAVES, params:SYNTH_PARAMS,
  presets:{
    'Warm': {wave:'sawtooth',attack:0.6, hold:0.8, release:0.7,width:0.6,bright:0.55,echo:0.4},
    'Organ':{wave:'sine',    attack:0.25,hold:1,   release:0.4,width:0.3,bright:0.7, echo:0.3},
    'Stab': {wave:'square',  attack:0,   hold:0.05,release:0.3,width:0.4,bright:0.7, echo:0.45}
  },
  build:function(p,out){return synthBuilder(p,out,-3);}
});
