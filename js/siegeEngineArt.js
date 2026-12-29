// 天工营。光从左上来，东西两面按各自的结构排布，不翻转明暗或军旗。
import { art, box, face, stroke, gem, rivet, metal, organic, bronze, gold, ink, jade, lacquer, timber } from './pixelCraft.js';
import { MAT } from './pixelKernel.js';

const blue={dk:'#101932',md:'#193452',b:'#255477',lt:'#4295aa',hi:'#96e1de'};
const steel={dk:'#141e30',md:'#30415a',b:'#536b84',lt:'#8ea6ba',hi:'#d6e5dc'};
const silk={dk:'#4b1e30',md:'#892e37',b:'#c44936',lt:'#f38450',hi:'#ffc376'};
const dirs=['south','east','west','north'];
const phase=[0,1,0,-1];

function coin(s,x,y,r,p,part,depth=1) {
  for(const [a,c] of [[r,p.dk],[r-1,p.md],[r-2,p.b],[r-4,p.dk]]) {
    if(a>0)s.disc(x,y,a,Math.max(1,Math.round(a*depth)),c,part,metal);
  }
  stroke(s,[x-r+2,y-1,x-r+4,y-Math.floor((r-2)*depth)+1,x+1,y-Math.floor((r-2)*depth)],p.lt,2,part,metal);
}
function shield(s,x,y,w,h,p,l) {
  face(s,[x-w,y+3,x,y-1,x+w,y+3,x+w-2,y+h-4,x,y+h+2,x-w+2,y+h-4],p.dk,l,metal);
  face(s,[x-w+1,y+3,x,y,x+w-2,y+3,x+w-4,y+h-5,x,y+h,x-w+2,y+h-5],p.md,l,metal);
  face(s,[x-w+1,y+3,x,y,x+2,y+1,x-1,y+h-1,x-w+2,y+h-5],p.b,l,metal);
  stroke(s,[x-w+2,y+3,x,y,x+w-3,y+3],p.lt,2,l,metal);
  stroke(s,[x-w+3,y+4,x-w+4,y+h-6,x-1,y+h-2],p.lt,1,l,metal);
  s.rect(x-w+4,y+2,5,1,p.hi,l,metal);
}
function horn(s,x,y,f,l) {
  face(s,[x-f*4,y,x+f*5,y-7,x+f*10,y-19,x+f*11,y-7,x+f*6,y+3,x-f*3,y+5],bronze.md,l,metal);
  stroke(s,[x-f*3,y,x+f*5,y-7,x+f*10,y-18],gold.lt,3,l,metal);
  stroke(s,[x-f*4,y-1,x+f*4,y-8,x+f*9,y-17],gold.hi,1,l,metal);
  rivet(s,x,y+1,bronze,l);
}
function arm(s,x,y,q,part,impact) {
  box(s,x-5,y+3,11,24,ink,part,metal);
  coin(s,x,y+13,6,steel,part);
  shield(s,x,y+16,7,12,steel,part+1);
  box(s,x-6,y+16,13,4,bronze,part+2,metal,1);
  box(s,x-5,y+27,10,7,ink,part+2,metal);
  for(let i=-3;i<=3;i+=3)s.rect(x+i,y+28,2,4,steel.b,part+3,metal);
  shield(s,x,y-6,10,13,blue,part+3);
  stroke(s,[x-8,y-2,x,y-6,x+8,y-2],bronze.lt,2,part+3,metal);
  stroke(s,[x-5,y+3,x,y+5,x+5,y+3],impact?jade.hi:jade.lt,2,part+4,metal);
  rivet(s,x+q*5,y,bronze,part+4);
}
function guard(dir,frame) {
  const f=dir==='west'?-1:dir==='east'?1:0,back=dir==='north';
  const hit=frame===4, stride=phase[frame]||0, up=hit?2:-Math.abs(stride);
  return art(80,96,s=>{
    const x=39,y=37+up;
    // 排气翅片和背旗在盔甲之后。
    const flag=x+(f?-f*13:back?-12:10);
    const drift=(f||-1)*(hit?3:stride);
    stroke(s,[flag,y+9,flag,y-23],bronze.b,3,1,metal);
    const tip=flag+(f?-f:back?-1:1)*16;
    face(s,[flag,y-23,tip,y-20+drift,tip-2,y-14+drift,tip,y-9+drift,flag,y-12],silk.b,1,organic);
    stroke(s,[flag,y-22,tip,y-19+drift],silk.lt,2,1,organic);
    rivet(s,flag,y-24,gold,2);
    for(const q of [-1,1]) {
      const side=f && q===f?1:0;
      const cx=x+q*(f?6:10)+q*stride*(f?4:2);
      const cy=65+side-Math.max(0,-stride*q)*2;
      box(s,cx-5,53,11,cy-50,ink,4,metal);
      shield(s,cx,cy-3,8,12,blue,5);
      box(s,cx-6,cy+7,13,9,steel,6,metal,2);
      box(s,cx-5,cy+9,11,3,bronze,7,metal,1);
      box(s,cx-7+f*2,cy+14,16,9,ink,7,metal);
      box(s,cx-6+f*3,cy+13,14,6,blue,8,metal);
      s.rect(cx-5,cy+19,11,2,jade.lt,8,MAT.SPARKLE);
    }
    if(f)arm(s,x+f*13,y-5,-f,9,hit);
    for(const q of [-1,1])shield(s,x+q*9,52+up,10,13,lacquer,14);
    box(s,x-13,y+13,27,6,bronze,15,metal,1);
    gem(s,x+f*8,y+16,4,jade,16,false);
    shield(s,x,y-4,17,20,steel,16);
    shield(s,x+f*4,y-5,14,18,blue,17);
    if(!back){
      coin(s,x+f*9,y+4,8,bronze,18);
      gem(s,x+f*9,y+4,5,jade,19,false);
    } else {
      for(const q of [-1,1]){
        box(s,x+q*6-4,y-8,9,22,ink,18,metal);
        for(let j=0;j<4;j++)s.rect(x+q*6-3,y-5+j*4,6,2,jade.lt,19,metal);
      }
    }
    const neck=x+f*4;
    box(s,neck-10,y-16,20,12,ink,20,metal);
    s.disc(neck,y-13,14,11,blue.md,21,metal);
    s.disc(neck-2,y-15,12,10,blue.b,21,metal);
    stroke(s,[neck-12,y-15,neck-7,y-22,neck,y-24,neck+6,y-23],blue.hi,2,21,metal);
    const left=neck+(f>0?2:-12), w=f?12:24;
    if (!back) {
      box(s,left,y-16,w,8,ink,22,metal,1);
      for (const q of f?[f]:[-1,1]) {
        const u=neck+q*(f?8:6);
        stroke(s,[u-q*3,y-11,u+q*3,y-13],jade.hi,3,23,metal);
        s.px(u,y-12,'#f7ffe1',23,MAT.SPARKLE);
      }
      shield(s,neck+f*10,y-10,6,7,bronze,24);
      for(let i=-2;i<=2;i+=2)s.rect(neck+f*10+i,y-8,1,4,ink.md,25,metal);
    } else for(let k=0;k<3;k++)box(s,neck-11+k,y-14+k*4,22-2*k,4,blue,24,metal,1);
    for(const q of f?[-f]:[-1,1])horn(s,neck+q*9,y-17,q,26);
    gem(s,neck+f*7,y-20,4,gold,27,false);
    if(f) {
      arm(s,x-f*7+f*(hit?8:-stride*3),y+1,-f,28,hit);
      const a=x+f*(hit?14:6);
      // 曲刃刃口面向实际出击方向。
      const t=hit?15:25;
      stroke(s,[a,y+30,a+f*17,y+30-t,a+f*21,y+19-t],steel.md,7,34,metal);
      stroke(s,[a,y+29,a+f*16,y+28-t,a+f*21,y+19-t],jade.lt,4,35,metal);
      stroke(s,[a-1,y+27,a+f*15-1,y+27-t,a+f*21,y+19-t],jade.hi,1,35,metal);
      stroke(s,[a-4*f,y+25,a+5*f,y+33],gold.lt,3,36,metal);
    } else {
      for(const q of [-1,1]) arm(s,x+q*20,y-2+stride*q*3+(hit?-5:0),q,28,hit);
      const a=x+(back?22:-22);
      stroke(s,[a,y+23,a+(back?12:-12),y-1],jade.lt,5,34,metal);
      stroke(s,[a-2,y+22,a+(back?11:-13),y-3],jade.hi,2,35,metal);
      box(s,a-5,y+22,11,4,bronze,36,metal,1);
    }
  },'character');
}

function wheel(s,x,y,frame,side=true) {
  if(!side) {
    box(s,x-5,y-11,11,23,ink,5,metal,3);
    for(let i=0;i<4;i++)box(s,x-4,y-10+i*5+frame%4,9,3,steel,6,metal,1);
    return;
  }
  coin(s,x,y,12,steel,10);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3+(frame%4)*Math.PI/12;
    stroke(s,[x,y,x+Math.round(8*Math.cos(a)),y+Math.round(8*Math.sin(a))],timber.lt,2,11,organic);
  }
  coin(s,x,y,5,bronze,12);
  rivet(s,x,y,gold,13);
}
function gun(s,x,y,f,front,kick) {
  if (f) {
    const end=x+f*(39-kick);
    stroke(s,[x-f*13,y+5,end,y-12],ink.dk,19,14,metal);
    stroke(s,[x-f*13,y+3,end,y-14],steel.b,15,14,metal);
    stroke(s,[x-f*13,y,end,y-18],steel.lt,4,14,metal);
    for(const c of [-10,3,23,37-kick]){
      const bx=x+c*f,by=y-Math.round(c*.34);
      stroke(s,[bx-3*f,by-9,bx+3*f,by+7],bronze.md,6,15,metal);
      stroke(s,[bx-3*f,by-10,bx+2*f,by+4],bronze.lt,3,15,metal);
    }
    box(s,end-4,y-21,9,16,bronze,16,metal,2);
    s.disc(end+f*3,y-13,3,7,ink.dk,17,metal);
    s.rect(end+f*3-1,y-16,2,5,kick?gold.hi:jade.lt,17,MAT.SPARKLE);
    coin(s,x-6*f,y+5,11,bronze,18);
    gem(s,x-6*f,y+5,5,blue,19,false);
  } else {
    const end=front?y+15-kick:y-20+kick;
    const base=Math.min(y,end);
    box(s,x-11,base-5,23,Math.abs(y-end)+12,steel,14,metal);
    for(let j=base;j<=Math.max(y,end);j+=8)box(s,x-12,j,25,4,bronze,15,metal,1);
    coin(s,x,end,15,bronze,16,.83);
    s.disc(x,end,10,8,ink.dk,17,metal);
    s.disc(x-1,end-1,7,6,kick?gold.lt:blue.md,18,metal);
    if(!front) shield(s,x,y-4,17,17,steel,19);
  }
}
function ox(s,x,y,f) {
  for (const q of [-1,1]) {
    const u=x+q*6;
    stroke(s,[u,y-3,u+q*4,y-8,u+q*4,y-14],bronze.b,4,17,metal);
    stroke(s,[u-1,y-6,u+q*3,y-9,u+q*4,y-15],gold.hi,1,18,metal);
  }
  shield(s,x,y-9,12,19,bronze,19);
  for(const q of f?[f]:[-1,1]) {
    const u=x+q*5;
    stroke(s,[u-3*q,y-2,u+3*q,y-4],ink.dk,4,20,metal);
    stroke(s,[u-2*q,y-2,u+2*q,y-3],jade.hi,2,21,metal);
  }
  box(s,x-6+f*4,y+3,14,7,steel,22,metal,2);
  for(const q of [-1,1]) s.rect(x+f*4+q*3,y+5,2,2,ink.dk,23);
}
function carriage(dir,frame,cannon) {
  const f=dir==='west'?-1:dir==='east'?1:0,front=dir==='south';
  const hit=frame===4;
  return art(104,84,s=>{
    const x=52, y=46;
    for (const q of [-1,1]) wheel(s,x+q*(f?20:24),55,frame,!!f);
    box(s,x-31,y-5,62,21,timber,3,organic,3);
    for(let i=-27;i<=25;i+=13) box(s,x+i,y-4,5,19,steel,4,metal,1);
    if(cannon) {
      for(const q of [-1,1]) {
        const tx=x+q*19;
        box(s,tx-7,28,15,29,lacquer,5,organic);
        box(s,tx-8,25,16,6,bronze,6,metal);
        for(let j=0;j<3;j++) rivet(s,tx,34+j*7,bronze,7);
      }
      gun(s,x,37,f,front,hit?6:0);
      if(!f&&!front)gem(s,x,40,7,jade,20,false);
    } else {
      const mid=x-f*5;
      for(const q of [-1,1]) {
        box(s,mid+q*22-3,29,7,29,lacquer,6,organic);
        box(s,mid+q*22-4,36,9,5,bronze,7,metal);
        box(s,mid+q*22-4,48,9,5,bronze,7,metal);
      }
      box(s,mid-23,40,47,11,timber,8,organic);
      if (f) box(s,Math.min(mid,x+f*35),41,39,12,steel,9,metal);
      if (!f&&!front)ox(s,x,26,0);
      // 木骨覆甲斜顶，檐下挂两束辟火朱穗。
      face(s,[mid-34,34,mid-19,14,mid+18,14,mid+34,34],ink.dk,10,metal);
      for(let j=0;j<4;j++) {
        const a=21+j*3;
        box(s,mid-a,15+j*5,a*2,6,j%2?steel:blue,11,metal,1);
        for(let i=-16;i<=16;i+=8) s.rect(mid+i,16+j*5,2,4,steel.lt,12,metal);
      }
      box(s,mid-34,33,69,5,bronze,13,metal,1);
      box(s,mid-22,11,45,5,bronze,13,metal,1);
      for(const q of [-1,1]) {
        const u=mid+q*27;
        stroke(s,[u,36,u+phase[frame%4],45],silk.b,4,14,organic);
        rivet(s,u,35,gold,15);
      }
      if (f||front)ox(s,x+f*(32+(hit?4:0)),front?53+(hit?4:0):47,f);
      else gem(s,x,43,6,bronze,22,false);
    }
    for(const q of [-1,1])wheel(s,x+q*(f?20:25),64,frame,!!f);
    if(!f)for(const q of [-1,1])rivet(s,x+q*17,59,bronze,26);
  });
}

export function registerEngineArt(bank) {
  const units=bank.units;
  for (const dir of dirs) for(let i=0;i<5;i++) {
    const suffix='_'+dir+'_'+(i===4?'strike':i);
    units['mecha_guard'+suffix]=guard(dir,i);
    units['siege_ram'+suffix]=carriage(dir,i,false);
    units['siege_cannon'+suffix]=carriage(dir,i,true);
  }
  for (const id of ['mecha_guard','siege_ram','siege_cannon']) units[id]=units[id+'_south_0'];
}

// 车轮滚动和步幅来自实际位移，停下或暂停时只保留原地姿态。
const history=new WeakMap();
export function engineFrame(bank,d,kind,dir,rig,lowFx) {
  let state=history.get(d);
  if (!state) {
    state={x:d.x,y:d.y,dir,travel:0};
    history.set(d,state);
  }
  const dx=d.x-state.x,dy=d.y-state.y,step=Math.hypot(dx,dy);
  state.x=d.x;state.y=d.y;
  if (step>=.025 && step<48) {
    state.travel=(state.travel+step)%32;
    state.dir=Math.abs(dx)>Math.abs(dy) ? (dx<0?'west':'east') : (dy<0?'north':'south');
  }
  if(rig.active || step>=48)state.dir=dir;
  const frame=lowFx?0:rig.active?'strike':Math.floor(state.travel/8);
  return bank?.[kind+'_'+state.dir+'_'+frame]||bank?.[kind];
}
