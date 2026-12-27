// 三位驻地人物以既有十二项衣容生成，钥匙仅来自人物身份，姓名相同的门人不会自动换脸。
import { MAT, ramp } from './pixelKernel.js';
import { box, face, stroke, gem, metal, organic, gold, bronze, jade, ember, ink, ice, timber } from './pixelCraft.js';

const figures={
  taixu_fairy:{ name:'太虚仙子·云渺',age:28,gender:'F',seed:310061,
    bodyIdx:9,faceIdx:6,skinIdx:0,hairIdx:29,hairColIdx:6,browIdx:1,eyeIdx:12,eyeColIdx:5,featIdx:1,outfitIdx:10 },
  lin_shuang:{ name:'林霜',age:24,gender:'F',seed:310073,
    bodyIdx:1,faceIdx:9,skinIdx:2,hairIdx:27,hairColIdx:1,browIdx:2,eyeIdx:15,eyeColIdx:1,featIdx:16,outfitIdx:12 },
  shen_wanshan:{ name:'青云游商·沈万山',age:54,gender:'M',seed:310087,
    bodyIdx:8,faceIdx:5,skinIdx:3,hairIdx:6,hairColIdx:4,browIdx:12,eyeIdx:10,eyeColIdx:4,featIdx:18,outfitIdx:5 },
};

export function companionId(actor) {
  if (Object.hasOwn(figures,actor?.uniqueNpc)) return actor.uniqueNpc;
  if (actor?.role==='merchant' && !actor.townId && (actor.name==='沈万山'||actor.name==='青云游商·沈万山')) return 'shen_wanshan';
  return '';
}
export function companionPerson(id) {
  if (!Object.hasOwn(figures,id)) return null;
  const {name,age,...ap}=figures[id];
  return {uniqueNpc:id,name,age,gender:ap.gender,appearance:{...ap,lineage:'human',lineageIdx:0}};
}

const poses={
  taixu_fairy:[0,0,1,2,3,3,3,2,1,0],
  lin_shuang:[0,0,1,2,3,1,2,3,0,0,0,0],
  shen_wanshan:[0,0,1,2,2,3,3,2,1],
};
export function companionPose(id,elapsed,visiting,lowFx) {
  if (lowFx || !Object.hasOwn(poses,id)) return 0;
  const seq=poses[id];
  return seq[Math.floor(Math.max(0,elapsed||0)*(visiting?4:2))%seq.length];
}

const petals=ramp('#f06f96',{cool:'#793873'});
const orchid=ramp('#9277d1',{cool:'#221739'});
const lilac=ramp('#dddaff',{warm:'#fff5e4',cool:'#6d58ac'});
const velvet=ramp('#ab3237',{cool:'#421328'});
const bronzeSkin=ramp('#dd9d75');
const steel=ramp('#8299ac',{cool:'#131e40'});
const varnish=ramp('#973f2c',{cool:'#390f20'});
const apron=ramp('#985834',{cool:'#241c2d'});
const silks=ramp('#834543',{cool:'#250f21'});
const bright=MAT.STAMP_LOCK|MAT.SPARKLE;

function petal(s,x,y,r,p,part) {
  for(let i=0;i<5;i++) {
    const a=i*2*Math.PI/5;
    const cx=x+Math.sin(a)*r, cy=y-Math.cos(a)*r;
    s.disc(cx,cy+.7,r*.82,r*.94,p.dk,part,organic);
    s.disc(cx,cy,r*.78,r*.82,cx+cy<x+y?p.lt:p.b,part,organic);
  }
  s.disc(x,y,r*.65,r*.65,gold.lt,part,metal);
  s.px(x,y,gold.hi,part,bright);
}
function pearl(s,x,y,r,p,part) {
  s.disc(x,y,r,r,p.dk,part,metal);
  s.disc(x-.4,y-.7,r*.88,r*.80,p.b,part,metal);
  s.disc(x-r*.32,y-r*.42,r*.56,r*.48,p.lt,part,metal);
  s.px(x-r*.38,y-r*.45,p.hi,part,bright);
}

// 折扇展开时木骨围绕手中的铰钉转动，绢面按每一褶分别受光。
function fan(s,x,y,a,r,f,spread) {
  const at=(t,d)=>[Math.round(x+Math.sin(a+t*spread)*r*d),Math.round(y-Math.cos(a+t*spread)*r*d)];
  const n=f>1?9:4;
  for(let i=0;i<n;i++) {
    const th=i*2/n-1, th2=(i+1)*2/n-1;
    const rib=at(th,1),next=at(th2,1);
    stroke(s,[x,y,...rib],f>1?gold.dk:lilac.lt,f>1?f+1:1,67,organic);
    face(s,[...at(th,.31),...rib,...next,...at(th2,.31)],i%2?lilac.b:lilac.hi,68,organic);
    stroke(s,[...rib,...next],orchid.md,f,69,organic);
    stroke(s,[...at(th,.31),...at(th2,.31)],orchid.b,f,69,organic);
    if(f>1)stroke(s,[...at(th,.38),...at(th,.93)],lilac.lt,1,69,organic);
  }
  stroke(s,[x,y,...at(1,1)],gold.b,f+1,70,metal);
  stroke(s,[x,y,...at(-1,1)],gold.lt,f,70,metal);
  if(spread>.35) {
    stroke(s,[...at(-.82,.56),...at(-.44,.67),...at(-.22,.57),...at(.37,.72)],orchid.md,1,71,organic);
    for(const [t,d] of (f>1?[[-.44,.68],[.08,.65],[.43,.72]]:[[-.39,.65],[.34,.72]])) {
      const [u,v]=at(t,d);
      petal(s,u,v,f>1?f*.85:.63,petals,72);
    }
  }
  pearl(s,x,y,1.6*f,gold,73);
}

function cloud(s,dir,phase,m) {
  const side=dir==='east'?1:dir==='west'?-1:0, back=dir==='north';
  const f=m?1:2, x=m?32:64,y=m?Math.round(m.headY):48;
  const drift=[0,1,2,1][phase];
  const sign=side || (back?-1:1);
  const px=x-sign*f*(side?7:13), py=y-9*f;
  const tassel=m?9:17;
  const ribbons=side?[-side]:[-1,1];
  for(const d of ribbons) {
    const u=x+d*(m?(side?15:14):(side?34:28));
    const v=y+f*7;
    const wave=[0,4,7,8,7,4,3,4,7], path=[];
    for (let i=0;i<wave.length;i++) {
      const flutter=drift*Math.sin(i*.76);
      path.push(Math.round(u+d*(wave[i]+flutter)*f),v+Math.round((i*3.58-(i===8?drift:0))*f));
    }
    const gleam=path.map((n,i)=>i%2?n:n-f);
    stroke(s,path,orchid.md,f*6,60,organic);
    stroke(s,path,orchid.b,f*5,60,organic);
    stroke(s,gleam,lilac.b,f*3,60,organic);
    stroke(s,gleam.slice(0,8),lilac.hi,f,60,organic);
    const tip=path.at(-2),ty=path.at(-1);
    face(s,[tip-2*f,ty-f,tip+2*f,ty-2*f,tip+d*6*f,ty,tip+d*f,ty+f,tip+d*2*f,ty+3*f],lilac.b,60,organic);
  }
  // 斜簪、桃花和一串佩珠都在同一侧，侧身时发髻的遮挡量随可见面变化。
  const tx=px-sign*4*f;
  stroke(s,[px+sign*7*f,py+2*f,tx-sign*3*f,py-5*f],gold.md,3*f,61,metal);
  stroke(s,[px+sign*7*f,py+f,tx-sign*3*f,py-6*f],gold.lt,f,61,metal);
  for(let i=0;i<3;i++){
    const a=px-sign*(i+1)*f,b=py+tassel+f*3*i;
    stroke(s,[a,py+2*f,a-sign*2*f,b],gold.md,1,62,metal);
    pearl(s,a-sign*2*f,b,1.3*f,i===2?jade:lilac,63);
  }
  petal(s,px,py,3.2*f,petals,64);
  petal(s,px+sign*4*f,py-4*f,1.8*f,lilac,65);
  if(!m && !side && !back) {
    for(let i=0;i<2;i++){
      const d=i?-1:1;
      for(let n=0;n<6;n++) pearl(s,x+d*(4+n*4),104-n*.9,1.8,lilac,66);
    }
  }
  if (m) {
    const hand=side?x+side*7:back?x+14:x-10;
    const grip=55+m.bob-drift+(back?2:0);
    fan(s,hand,grip,side?side*.72:back?.86:-.34,back?12:side?17:16,1,[.65,.77,.9,1.02][phase]);
    pearl(s,hand,grip+2,1.8,lilac,74);
  } else {
    fan(s,x+(side?side*22:back?40:-28),136,side?side*.56:back?.55:-.19,back?32:42,2,.77);
  }
}

// 套口扳手绕手腕来回调转，边缘留出钳口和钢制双斜面。
function keySpanner(s,x,y,a,r,f) {
  const S=Math.sin(a),C=Math.cos(a);
  const pt=(u,v)=>[x+(u*C+v*S)*f,y+(u*S-v*C)*f];
  const base=pt(0,-4), end=pt(0,r);
  stroke(s,[...base,...end],steel.dk,f*5,67,metal);
  stroke(s,[...base,...end],steel.b,f*3,67,metal);
  stroke(s,[...pt(-1,-3),...pt(-1,r)],ice.lt,f,67,metal);
  stroke(s,[...pt(0,-3),...pt(0,3)],bronze.md,f*4,68,organic);
  const jaw=(u,v)=>pt(u,v+r);
  face(s,[...jaw(-4,4),...jaw(-2,6),...jaw(-2,1),...jaw(1,-1),...jaw(3,1),...jaw(3,5),...jaw(5,3),
    ...jaw(5,-1),...jaw(2,-4),...jaw(-2,-4),...jaw(-5,-1)],steel.dk,69,metal);
  face(s,[...jaw(-4,4),...jaw(-2,5),...jaw(-2,1),...jaw(0,-1),...jaw(3,1),...jaw(3,5),...jaw(4,3),
    ...jaw(4,0),...jaw(2,-3),...jaw(-1,-3),...jaw(-4,0)],steel.b,69,metal);
  stroke(s,[...jaw(-3,5),...jaw(-4,0),...jaw(-2,-2)],ice.lt,f,69,metal);
  stroke(s,[...jaw(3,4),...jaw(3,2)],ice.hi,f,69,metal);
  pearl(s,...jaw(0,-2),1.6*f,gold,70);
  pearl(s,...pt(0,-4),2*f,bronze,70);
}

function bridge(s,dir,phase,m,armed) {
  const side=dir==='east'?1:dir==='west'?-1:0,back=dir==='north';
  const f=m?1:2,x=m?32+side*(m.lean||0):64,y=m?Math.round(m.headY):49;
  const d=side|| (back?-1:1);
  const px=x-d*(side?11:14)*f,py=y-7*f;
  const drift=[0,1,2,0][phase];
  // 扎住短辫的朱砂布条和绑在镜带上的螺钉。
  const end=px-d*7*f;
  face(s,[px,py,px-d*5*f,py+2*f,end-d*drift,py+14*f,end+d*4*f,py+11*f,end+d*6*f,py+16*f,px,py+5*f],velvet.md,60,organic);
  stroke(s,[px,py+f,px-d*4*f,py+3*f,end-d*drift,py+12*f],ember.b,2*f,61,organic);
  pearl(s,px,py,3*f,bronze,62);
  pearl(s,px,py,1.5*f,jade,62);
  if(!m){
    // 铜边护镜的铆钉，肩带与胸口的检修铭牌。
    const sx=x-d*9,sy=98;
    stroke(s,[sx+20*d,94,sx+7*d,108,sx-4*d,132],apron.dk,11,63,organic);
    stroke(s,[sx+20*d,94,sx+7*d,108,sx-4*d,132],apron.b,8,63,organic);
    stroke(s,[sx+17*d,94,sx+4*d,108,sx-7*d,132],apron.lt,2,63,organic);
    box(s,sx-4,sy+14,13,9,bronze,64,metal);
    s.rect(sx-1,sy+16,7,3,jade.b,65,metal);
    pearl(s,sx+8*d,106,2,gold,66);
  } else {
    const dy=m.bob;
    const sidebag=x-d*9;
    box(s,sidebag-4,54+dy,9,8,apron,63,organic,1);
    s.rect(sidebag-4,55+dy,8,2,bronze.lt,64,metal);
    pearl(s,sidebag,57+dy,1.5,gold,64);
    const sx=side?x+2*d:x+9*d;
    const strap=[sx,(side?46:42)+dy,sx-(side?6:9)*d,51+dy,sidebag,56+dy];
    stroke(s,strap,apron.dk,5,65,organic);
    stroke(s,strap,apron.lt,2,65,organic);
    pearl(s,sx-(side?4:7)*d,49+dy,2,gold,66);
  }
  if (m) {
    if (armed) return;
    const cx=x+(side?side*7:back?-13:12),cy=56+m.bob-drift;
    const a=side?[.5,.67,.88,1.12][phase]:[.24,.34,.56,.78][phase];
    keySpanner(s,cx,cy,d*a,13,1);
    pearl(s,cx,cy,2.7,steel,71);
  } else {
    keySpanner(s,x+d*(side?24:36),134,d*.22,16,2.4);
  }
}

function abacus(s,x,y,w,h,n,phase) {
  box(s,x,y,w,h,varnish,65,organic,2);
  const rim=w>35?4:2;
  s.rect(x+rim,y+rim,w-rim*2,h-rim*2,ink.md,66,organic);
  s.rect(x+rim,y+rim,w-rim*2,1,timber.dk,66,organic);
  const stride=(w-rim*2)/n;
  const ry=y+Math.round(h*.42);
  for(let i=0;i<n;i++) {
    const cx=x+rim+Math.floor(stride*(i+.5));
    const dy=(i+phase)%3;
    s.line(cx,y+rim,cx,y+h-rim-1,bronze.b,67,metal);
    const b=(cy,p)=>{
      s.disc(cx,cy,stride*.43,rim*.53,p.md,68,metal);
      s.line(cx-Math.floor(stride*.27),cy-1,cx+Math.floor(stride*.15),cy-1,p.lt,68,metal);
    };
    b(ry-(dy===0?1.5:2)*rim,gold);
    b(ry+rim*(dy===1?1.6:1),i%2?gold:bronze);
    if(h>22) b(ry+rim*(dy===1?2.9:2.2),bronze);
    else b(y+h-rim-1,bronze);
  }
  stroke(s,[x+1,ry,x+w-2,ry],varnish.lt,1,69,organic);
  for(const sx of [x+1,x+w-2]) for(const sy of [y+1,y+h-2])
    pearl(s,sx,sy,rim*.75,gold,70);
}

function market(s,dir,phase,m) {
  const side=dir==='east'?1:dir==='west'?-1:0,back=dir==='north';
  const f=m?1:2,x=m?32:64,y=m?Math.round(m.headY)-16:20;
  // 乌纱帽后的短翅、鎏金云边和青玉别子。侧面两侧短翅有前后高低之差。
  const u=x-side*2*f;
  const band=y+3*f;
  for(const d of [-1,1]) {
    if(side && d===side) continue;
    const offset=side?-1:0;
    const tip=u+d*20*f;
    face(s,[u+d*8*f,band,tip,band-f+offset,tip-d*f,band+2*f,u+d*8*f,band+3*f],ink.dk,60,organic);
    stroke(s,[u+d*11*f,band,tip-d*f,band-f+offset],silks.lt,f,60,organic);
    pearl(s,tip-d*f,band,1.4*f,gold,61);
  }
  const hat=y-4*f;
  const w=10*f;
  face(s,[u-w,hat+f,u-w+3*f,hat,u+w-3*f,hat,u+w,hat+f,u+w,band,u-w,band],velvet.dk,61,organic);
  s.rect(u-w+1,hat+f,w*2-2,5*f,velvet.md,61,organic);
  s.rect(u-w+1,hat+f,w+f,5*f,velvet.b,61,organic);
  s.rect(u-w+2,hat+f,w*2-4,f,gold.b,61,metal);
  stroke(s,[u-w,band+f,u+w,band+f],gold.md,3*f,62,metal);
  stroke(s,[u-w,band,u+w,band],gold.lt,f,62,metal);
  const jewel=u+side*(w-f);
  if (back) {
    // 算盘在身前，背面露出双肩缚住的账本和铜钱结。
    const b=m?48+m.bob:103, w=m?11:28, h=m?14:34;
    const shoulder=b-(m?6:4);
    for (const d of [-1,1]) {
      stroke(s,[x+d*w,shoulder,x+d*(w-2*f),b+7*f],apron.dk,5*f,63,organic);
      stroke(s,[x+d*w-f,shoulder,x+d*(w-2*f)-f,b+7*f],apron.lt,2*f,63,organic);
    }
    box(s,x-w,b,w*2,h,apron,64,organic,f);
    box(s,x-w+f,b+f,w*2-2*f,5*f,velvet,65,organic,f);
    stroke(s,[x-w,b+2*f,x,b+7*f,x+w,b+2*f],gold.md,f,66,metal);
    const tx=x+[-2,-1,2,1][phase]*f;
    stroke(s,[x,b+7*f,tx,b+14*f],velvet.b,f*2,67,organic);
    pearl(s,tx,b+13*f,2*f,bronze,68);
    pearl(s,x,b+7*f,3*f,gold,69);
    s.rect(x-f,b+6*f,2*f,2*f,apron.dk,69,metal);
    return;
  }
  pearl(s,jewel,band+2*f,3.6*f,gold,63);
  pearl(s,jewel,band+2*f,2.6*f,jade,64);
  if(!m) {
    if(!side&&!back) {
      // 领口金节和织锦衣缘。
      for(const d of [-1,1]){
        stroke(s,[64+16*d,96,64+11*d,103,64,111],gold.md,4,65,metal);
        stroke(s,[64+16*d,95,64+11*d,102,64,110],gold.lt,2,65,metal);
        for(let k=0;k<3;k++) pearl(s,64+d*(33+k*4),105+k*3,1.6,gold,65);
      }
      gem(s,64,116,5,jade,65,false);
    }
    const left=side===1?84:side===-1?-11:5;
    abacus(s,left,106,55,32,8,phase);
  } else {
    const top=54+m.bob-(phase===2?1:0);
    const left=side===1?31:side===-1?8:17;
    const cols=side?25:30;
    abacus(s,left,top,cols,13,side?5:6,phase);
    const hand=side===1?35:side===-1?27:20;
    pearl(s,hand+phase,top+7,2.9,bronzeSkin,71);
    if (!side&&!back) pearl(s,44,top+10,2.5,bronzeSkin,71);
  }
}

export function paintCompanion(s,id,dir,phase,metrics=null,armed=false) {
  if (id==='taixu_fairy') cloud(s,dir,phase,metrics);
  else if (id==='lin_shuang') bridge(s,dir,phase,metrics,armed);
  else if (id==='shen_wanshan') market(s,dir,phase,metrics);
}
