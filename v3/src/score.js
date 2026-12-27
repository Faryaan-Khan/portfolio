// The mix. Loops are always running; the scene decides how loud each one is.
const FILES=['rain','drone','pulse','hit','key','thunder'], c=(x)=>Math.min(1,Math.max(0,x)), ss=(a,b,x)=>{x=c((x-a)/(b-a));return x*x*(3-2*x)};
export class Score{
  constructor(base,on){ this.base=base; this.on=false; this.fired={}; this.s=0; if(on) this.toggle(); }
  async start(){ const x=this.x=new (window.AudioContext||window.webkitAudioContext)(); this.out=x.createGain(); this.out.gain.value=0; const l=x.createDynamicsCompressor(); this.out.connect(l).connect(x.destination); this.g={}; this.b={};
    document.addEventListener('visibilitychange',()=>{ if(document.hidden) x.suspend(); else if(this.on) x.resume(); });
    await Promise.all(FILES.map(async f=>{ this.b[f]=await x.decodeAudioData(await (await fetch(this.base+f+'.mp3')).arrayBuffer()); }));
    for(const f of['rain','drone','pulse']){ const n=x.createBufferSource(); n.buffer=this.b[f]; n.loop=true; n.loopStart=.06; n.loopEnd=n.buffer.duration-.06; const g=this.g[f]=x.createGain(); g.gain.value=0; if(f==='rain'){this.lp=x.createBiquadFilter(); this.lp.type='lowpass'; this.lp.frequency.value=5200; n.connect(this.lp).connect(g);} else n.connect(g); g.connect(this.out); n.start(); } this.ok=true; this.at(this.s); }
  toggle(){ this.on=!this.on; if(this.on&&!this.p) this.p=this.start().catch(()=>{this.on=false}); this.x?.resume(); this.p?.then(()=>this.out.gain.setTargetAtTime(this.on?.9:0,this.x.currentTime,this.on?1.2:.15)); }
  play(f,v,rate=1){ if(!this.ok||!this.on)return; const n=this.x.createBufferSource(),g=this.x.createGain(); n.buffer=this.b[f]; n.playbackRate.value=rate; g.gain.value=v; n.connect(g).connect(this.out); n.start(); }
  thunder(){ setTimeout(()=>this.play('thunder',.34),1400); }
  once(k,cond,back,fn){ if(cond&&!this.fired[k]){this.fired[k]=1;fn();} else if(back) this.fired[k]=0; }
  at(s){ this.s=s; if(!this.ok)return; const t=this.x.currentTime,set=(f,v)=>this.g[f].gain.setTargetAtTime(v,t,.35); const gap=ss(.395,.41,s)*(1-ss(.42,.435,s)); // the held breath before the name
    set('rain',(.50-.24*ss(.1,.45,s)-.08*ss(.7,.85,s))*(1-.85*gap)); this.lp.frequency.setTargetAtTime(5200-4100*ss(.08,.45,s),t,.4); set('drone',(.30+.34*ss(.05,.40,s)-.24*ss(.60,.80,s))*(1-.95*gap)); set('pulse',.60*ss(.22,.39,s)*(1-gap)*(1-ss(.56,.68,s)));
    this.once('hit',s>.43,s<.38,()=>this.play('hit',.85)); this.once('key',s>.80,s<.74,()=>this.play('key',.55)); }
}
