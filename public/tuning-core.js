'use strict';
const profiles={
 msix:{name:'HELIX M SIX DSP',rate:48000,count:10},
 dsp3s:{name:'HELIX DSP.3S',rate:96000,count:8},
 mini:{name:'HELIX DSP MINI MK2',rate:96000,count:6},
 'zapco-hb-46-ii-4a':{name:'Zapco HB 46 II 4A',rate:48000,count:6,bands:31,otg:true},
 'zapco-hb-48-adsp':{name:'Zapco HB 48 ADSP · Duke',rate:48000,count:8,bands:31,estimated:true},
 'zapco-hb-48-ii-4a':{name:'Zapco HB 48 II 4A',rate:48000,count:8,bands:31,otg:true},
 generic:{name:'Generic 8 out',rate:48000,count:8}
};
function chooseZapco(outputs,otg){
 check(Number.isInteger(outputs)&&outputs>=1&&outputs<=8,'Choose 1–8 outputs');
 return otg?(outputs<=6?'zapco-hb-46-ii-4a':'zapco-hb-48-ii-4a'):'zapco-hb-48-adsp';
}
const limits={gain:[-60,6,.1],delay:[0,30,.01],hz:[20,20000,.1],db:[-15,6,.1],q:[.1,20,.01]};
function preset(device='mini'){
 return {format:'NCSW/1',device,name:'Untitled session',channels:Array.from({length:profiles[device].count},(_,i)=>({
 name:'Output '+String.fromCharCode(65+i),gain:0,delay:0,invert:false,hp:0,lp:0,bands:[]}))};
}
function check(ok,msg){if(!ok)throw Error(msg)}
function range(value,key){
 const [min,max]=limits[key];
 check(Number.isFinite(value)&&value>=min&&value<=max,key+' must be between '+min+' and '+max);
}
function labelOK(v){return typeof v==='string'&&v.trim()&&v.length<=60&&!/[\x00-\x1f]/.test(v)}
function validate(p){
 check(p?.format==='NCSW/1'&&Object.hasOwn(profiles,p.device)&&typeof p.device==='string'&&labelOK(p.name)&&Array.isArray(p.channels)&&p.channels.length===profiles[p.device].count,'Invalid NCSW project or channel count');
 const maxBands=profiles[p.device].bands||30;
 check(p.otg===undefined||p.otg===false||(p.otg===true&&profiles[p.device].otg),'USB OTG is unconfirmed on this profile');
 for(const c of p.channels){
  check(labelOK(c.name)&&typeof c.invert==='boolean'&&Array.isArray(c.bands)&&c.bands.length<=maxBands,'Check output names, polarity and band count');
  range(c.gain,'gain');range(c.delay,'delay');
  for(const k of ['hp','lp']){
   if(c[k]!==0)range(c[k],'hz');
   const {family,slope,q}=shape(c,k);
   check(typeof family==='string'&&Object.hasOwn(crossoverSlopes,family)&&crossoverSlopes[family].includes(slope),'Invalid crossover type or slope');
   check(family==='Self-define'?Number.isFinite(q)&&q>=.5&&q<=2&&Number.isInteger(q*10):q==null,'Invalid crossover Q');
  }
  check(!c.hp||!c.lp||c.hp<c.lp,'High-pass frequency must be below low-pass');
  for(const b of c.bands)for(const k of ['hz','db','q'])range(b[k],k);
 }
 return p;
}
function readEQ(s){
 const bands=[];
 check(/^Equaliser:\s*Generic\s*$/im.test(s),'Choose a REW Generic filter settings text file');
 for(const line of s.split(/\r?\n/)){
  if(!/^\s*Filter\b/i.test(line)||/^\s*Filter Settings file\s*$/i.test(line))continue;
  if(/^\s*Filter\s*\d+:\s*(OFF\b|ON\s+None\s*$)/i.test(line))continue;
  const m=line.match(/^\s*Filter\s*\d+:\s*ON\s+PK\s+Fc\s+([\d.]+)\s+Hz\s+Gain\s+([-+\d.]+)\s+dB\s+Q\s+([\d.]+)\s*$/i);
  check(m,'Unsupported filter. Only active PK bands can be imported.');
  bands.push({hz:+m[1],db:+m[2],q:+m[3]});
 }
 check(bands.length,'No active peak filters found');
 return bands;
}
function writeEQ(c){
 check(c.bands.length,'Add an EQ band before exporting');
 return ['Filter Settings file','','Room EQ V5.20 compatible (NCSW)','Dated: '+new Date().toUTCString(),'','Equaliser: Generic',c.name,'Notes: Peak filters only','',...c.bands.map((b,i)=>'Filter '+String(i+1).padStart(2)+': ON  PK       Fc '+b.hz+' Hz  Gain '+b.db+' dB  Q '+b.q),''].join('\r\n');
}
// Cutoffs stay numeric (zero means off) for compatibility with NCSW/1 files.
const crossoverSlopes={
 Butterworth:[6,12,18,24,30,36,42],Bessel:[6,12,18,24,30,36,42],
 'Tschebyc.':[6,12,18,24,30,36,42],Linkwitz:[12,24,36],'Self-define':[12]
};
function shape(c,k){return c[k+'Filter']??{family:'Linkwitz',slope:24,q:null}}
function familyName(name){return ({'Tschebyc.':'Chebyshev',Linkwitz:'Linkwitz-Riley','Self-define':'Custom Q'})[name]||name}
function filterText(c,k){
 if(!c[k])return 'Off';
 const {family,slope,q}=shape(c,k);
 return c[k]+' Hz '+familyName(family)+' '+slope+' dB/oct'+(q?' · Q '+q:'');
}
function setCrossover(c,k,v){
 c[k]=v.slope?v.hz:0;
 c[k+'Filter']={family:v.family,slope:v.slope||24,q:v.q};
}
// Phase-normalized reverse Bessel polynomial, evaluated at j*x via Horner's method.
function besselMagnitude(n){
 let a=[1],b=[1,1];
 for(let i=2;i<=n;i++){
  const next=Array.from({length:i+1},(_,k)=>(2*i-1)*(b[k]||0)+(a[k-2]||0));
  a=b;b=next;
 }
 const scale=b[0]**(1/n);
 return x=>{
  const z=x*scale;
  let re=0,im=0;
  for(let i=n;i>=0;i--)[re,im]=[b[i]-im*z,re*z];
  return 20*Math.log10(b[0]/Math.hypot(re,im));
 };
}
function crossoverDb({family,slope,q}){
 const n=slope/6;
 switch(family){
  case 'Butterworth':return x=>-10*Math.log10(1+x**(2*n));
  case 'Linkwitz':return x=>-20*Math.log10(1+x**n);
  case 'Self-define':return x=>-20*Math.log10(Math.hypot(1-x*x,x/q));
  case 'Bessel':return besselMagnitude(n);
  case 'Tschebyc.':{
   // Type I with 1 dB passband ripple, unity at the passband peaks.
   const epsilon2=10**.1-1;
   return x=>{
    let a=1,b=x;
    for(let k=2;k<=n;k++)[a,b]=[b,2*x*b-a];
    return -10*Math.log10(1+epsilon2*b*b);
   };
  }
  default:throw Error('Unknown filter family');
 }
}

function response(c,rate){
 const warp=f=>Math.tan(Math.PI*f/rate);
 const filters=['hp','lp'].filter(k=>c[k]).map(k=>{
  const fc=warp(c[k]),db=crossoverDb(shape(c,k));
  return x=>db(k==='hp'?fc/x:x/fc);
 });
 const peaks=c.bands.map(b=>({...b,a:10**(b.db/40),w:warp(b.hz)}));
 return f=>{
  const x=warp(f);
  let db=c.gain;
  for(const filter of filters)db+=filter(x);
  for(const {w,q,a} of peaks){
   const t=((w/x-x/w)*q)**2;
   db+=10*Math.log10((t+a*a)/(t+1/(a*a)));
  }
  return db;
 };
}
if(typeof module!=='undefined')module.exports={profiles,limits,chooseZapco,preset,validate,readEQ,writeEQ,response,shape,setCrossover,crossoverSlopes,filterText};
