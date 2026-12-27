// 八象山印。地表投影与掌门私有履历分开，不改地形，不生成可交易的奖品。
import { TILE_SIZE as T } from './config.js';
import { getTile, isTileSolid } from './world.js';
import { registerModuleState } from './saveMigrator.js';
import { dispatchNetCommand, registerNetCommand } from './coreRegistry.js';

const N=0, E=1, S=2, W=3, O=4;
const directions=['北','东','南','西','中'];
const axes=[[0,-1],[1,0],[0,1],[-1,0],[0,0]];
const forge=(name,place,verse,effect,color,icon,path,rule,guide)=>Object.freeze({
  name,place,verse,effect,color,icon,path:Object.freeze(path),rule,guide,
});

export const SIGILS=Object.freeze([
  forge('嘉禾','禾灯原','那年大旱，有人把最后一穗种在了风口。',
    '野外饱食消耗降低四分之一','#fbd780','seal_grain',[W,N,E],'trace','依次踏入三盏禾灯，站稳片刻。'),
  forge('听泉','镜泉','山泉不识方向，只记得来时路。',
    '步行时每秒多回 3 点灵气','#7fdfec','seal_spring',[E,N,W,S],'mirror','站在亮灯对面。泉在东，便去西。'),
  forge('离火','废炉','铸剑师留下三炉冷铁，须在炉口变金时锻打。',
    '灵气不足三成时，近战伤害增加三成','#ff9369','seal_flame',[N,W,E],'tide','焰圈合拢后驻足，熄火时只等候。'),
  forge('拂云','回风台','四壁回风，唯有步罡者能穿过。',
    '闪身冷却缩短四分之一','#c3e68b','seal_wind',[S,W,N,E],'chase','追上逐位移动的风眼，停身聚风。'),
  forge('归雁','归雁岭','门人御剑寻师千里，归来时只带了一根雁翎。',
    '御剑飞行耗气减半','#95cafa','seal_geese',[N,O,E,O,S,O,W],'home','每过一门都要回台。两次回台间限时六秒。'),
  forge('并蒂','并蒂泽','一朵花睡去，另一朵才会醒。',
    '气血低于一半时，地面法诀调息加快一半','#ffadc0','seal_bloom',[W,E,N,S,E,W],'pairs','先碰明花，再碰它对面的暗花。每对限时三秒。'),
  forge('七曜','望斗坪','星灯灭后，凭记忆踏出北斗。',
    '冲刺后两秒内，远程兵器与法器伤害增加两成','#c4b8ff','seal_dipper',[S,E,N,O,W,S,O],'memory','记住七次闪光的次序。踏错会重放，已亮的星保留。'),
  forge('天阙','无相门','四海归一，镜与火是守门的两柄钥匙。',
    '灵气全满时武器伤害提高四成','#ffdea2','seal_gate',[N,E,W,S,O,N,S,O],'gate','轮流走向明门、对面暗门。中门须待金圈合拢。'),
]);

const valid=i=>Number.isInteger(i) && i>=0 && i<SIGILS.length;
const fresh=()=>({wins:0,worn:-1,target:null});
const clean=raw=>{
  const state=fresh();
  if(!raw||typeof raw!=='object')return state;
  if(Number.isInteger(raw.wins)&&raw.wins>=0&&raw.wins<=255) state.wins=raw.wins;
  if(valid(raw.worn)&&(state.wins&(1<<raw.worn)))state.worn=raw.worn;
  const t=raw.target;
  if(valid(t?.i)&&!(state.wins&(1<<t.i))&&Number.isSafeInteger(t.tx)&&Number.isSafeInteger(t.ty)&&
      Math.max(Math.abs(t.tx),Math.abs(t.ty))<=1e6&&[2,3].includes(t.gap)) {
    state.target={i:t.i,tx:t.tx,ty:t.ty,gap:t.gap};
  }
  return state;
};
export function resetSigils(g,state) {
  g.hillSigils=clean(state);
  g._dipperEcho=0;
  g._hillTrial=null;
}
registerModuleState('hill_sigils',{
  version:1,defaultState:fresh,serialize:g=>clean(g.hillSigils),
  hydrate:(g,state)=>resetSigils(g,state),
},{source:'hillSigils'});

export const carries=(g,i)=>g.hillSigils?.worn===i && i<=(g.player?.realm||0) && !!(g.hillSigils.wins&(1<<i));
const won=(g,i)=>!!(g.hillSigils?.wins&(1<<i));
export function pendingSigil(g){
  for(let i=Math.min(7,g.player?.realm|0);i>=0;i--) if(!won(g,i))return i;
  return -1;
}

function openTile(w,x,y) {
  const t=getTile(w,x,y,false);
  return t && !t.ruin && !t.building && !t.megaFootprint && !t.buildingPartOf &&
    !t.tilled && !t.crop && !t.resource && !isTileSolid(w,x,y);
}
const cross=(w,x,y,gap)=>{
  if(!openTile(w,x,y))return false;
  for(let d=1;d<=gap;d++)for(let a=0;a<4;a++){
    const [u,v]=axes[a];
    if(!openTile(w,x+u*d,y+v*d))return false;
  }
  return true;
};

// 只在人物已经加载的区域寻址。四向洪泛保证徒步路线与至少两格的四个阵臂都可走。
export function findHill(g,i) {
  const w=g.worlds?.surface,p=g.player;
  if(!w||!p||g.activeLayer!=='surface'||!valid(i)||!Number.isFinite(p.x)||!Number.isFinite(p.y))return null;
  const x0=Math.floor(p.x/T),y0=Math.floor(p.y/T);
  const radius=52, span=2*radius+1, n=span*span;
  const ids=new Int32Array(n), seen=new Uint8Array(n);
  const index=(x,y)=>x-x0+radius+(y-y0+radius)*span;
  ids[0]=index(x0,y0);seen[ids[0]]=1;
  // 奇观祭坛、城镇院落与原住民不得与印台叠占。
  const occupied=[];
  for(const a of [w.landmarks,w.towns,g.settlements,g.merchants,[g.riftPortalPos,g.expeditions?.portalPos]])for(const o of (Array.isArray(a)?a:[])) {
    if(!o)continue;
    const tx=o?.tx??o?.cx??Math.floor(o?.x/T),ty=o?.ty??o?.cy??Math.floor(o?.y/T);
    if(Number.isFinite(tx)&&Number.isFinite(ty))occupied.push([tx,ty]);
  }
  let choice=null,low=Infinity,tail=1;
  const phase=(i*2.4+((Number(w.seed)||0)%314)*0.02);
  const dist=15+i*3,x1=x0+dist*Math.cos(phase),y1=y0+dist*Math.sin(phase);
  for(let j=0;j<tail;j++){
    const id=ids[j], x=x0+id%span-radius,y=y0+Math.floor(id/span)-radius;
    const away=Math.hypot(x-x0,y-y0),home=Math.hypot(x-w.spawnX,y-w.spawnY);
    if(away>=8 && home>=12){
      const score=Math.hypot(x-x1,y-y1);
      if(score<low && cross(w,x,y,2) && !occupied.some(([u,v])=>(x-u)**2+(y-v)**2<49)){
        const gap=cross(w,x,y,3)?3:2;
        let cost=score+(3-gap)*5;
        for(let v=-gap;v<=gap;v++)for(let u=-gap;u<=gap;u++){
          const t=getTile(w,x+u,y+v,false);
          if(!t||t.building||t.buildingPartOf||t.megaFootprint||t.townId)cost+=2;
          else if(isTileSolid(t)||t.resource)cost+=.6;
        }
        if(cost<low){choice={i,tx:x,ty:y,gap};low=cost;}
      }
    }
    if(away>dist+low+1 || low<.55)continue;
    for(let a=0;a<4;a++){
      const xx=x+axes[a][0],yy=y+axes[a][1],k=index(xx,yy);
      if(Math.abs(xx-x0)>radius||Math.abs(yy-y0)>radius||seen[k])continue;
      seen[k]=1;
      if(!isTileSolid(w,xx,yy))ids[tail++]=k;
    }
  }
  return choice;
}

function choose(g,{op,i}={}) {
  if(!valid(i)||!g.player||g.player.downed||g.player.hp<=0||i>(g.player.realm||0))return {ok:false,reason:'locked'};
  const st=g.hillSigils??=fresh();
  if(op==='wear' && won(g,i)) {
    st.worn=i;
    g._dipperEcho=0;
    return {ok:true,worn:i};
  }
  if(op==='cancel' && st.target?.i===i) {
    st.target=g._hillTrial=null;
    return {ok:true,cancelled:true};
  }
  if(op!=='seek'||won(g,i))return {ok:false,reason:'stale'};
  if(g.activeLayer!=='surface'||g.spaceBattle?.active)return {ok:false,reason:'surface'};
  const t=findHill(g,i);
  if(!t)return {ok:false,reason:'no_site'};
  st.target=t;
  g._hillTrial=null;
  g.trailJournal={...g.trailJournal,page:'road'};
  g._trailBearing=null;
  return {ok:true,...t};
}
registerNetCommand('sigils:choose',{actorLocal:true,executeHost:choose});
export function chooseSigil(g,i,op){
  const r=dispatchNetCommand(g,'sigils:choose',{i,op});
  if(!r?.ok){
    g.toast?.(r?.reason==='no_site'?'附近缺少空地，走到开阔处再寻。':r?.reason==='surface'?'回到九州地表再循迹。':'这枚山印尚未应召。','warn');
  } else if(op==='seek') {
    g.toast?.('循金针前往'+SIGILS[i].place+'，踏上石台起阵。','info');
  } else if(op==='wear')g.toast?.('佩上'+SIGILS[i].name+'印','good');
  g.ui?._renderQuestBox?.();
  return r;
}
export function hillPoint(t,dir) {
  return {x:(t.tx+.5+axes[dir][0]*t.gap)*T,y:(t.ty+.5+axes[dir][1]*t.gap)*T};
}
export function hillBearing(g){
  const t=g.hillSigils?.target;
  if(!t||g.activeLayer!=='surface')return;
  if(g._hillTrial)return {hidden:true};
  return {...t,name:SIGILS[t.i].place};
}

function start(t) {
  return {i:t.i,step:0,age:0,hold:0,watch:0,timer:0,mistake:0,needExit:false,charged:null};
}
const opposite=d=>d===O?O:(d+2)%4;
const orbit=1.65,flash=.82;
export function hillReading(g) {
  const t=g.hillSigils?.target;
  if(!t||g.activeLayer!=='surface')return null;
  const d=SIGILS[t.i],c=g._hillTrial;
  const v={...t,def:d,running:!!c,step:c?.step||0,goal:d.path.length,age:c?.age||0};
  if(!c)return {...v,hint:'跟随金针，踏上石台。',lit:O,goalDir:O};
  const {rule,path}=d;
  const base=path[c.step];
  const pulse=rule==='tide'||(rule==='gate'&&base===O);
  const mirror=rule==='mirror'||((rule==='pairs'||rule==='gate')&&c.step%2===1&&base!==O);
  const preview=rule==='memory'&&c.watch>0;
  const cycling=rule==='chase';
  // 每次聚风后让下一眼从上一个终点继续，切换时避免原地连续判定。
  const target=cycling?(path[c.step]+Math.floor(c.age/orbit))%4:base;
  let lit=mirror?opposite(target):target;
  if(rule==='memory'){
    const frame=path.length-Math.ceil(c.watch/flash);
    lit=preview && c.watch%flash>.16 ? path[frame] : -1;
  }
  const phase=(c.age%2.6)/2.6;
  const ready=!pulse || phase>.52;
  const duration=pulse? .38 : cycling? .32 : rule==='trace'? .55 : .24;
  const hint=c.mistake>0?'踏错了，重听星序。':
    preview?'看闪光，等最后一盏熄灭再走。':
    rule==='memory'?'按刚才的星序踏阵，经过中台时莫久留。':
    pulse?(ready?'金圈已合，站稳。':'守在'+directions[target]+'门，等焰圈合拢。'):
    rule==='pairs'&&mirror?'踏对面暗花，余 '+Math.ceil(c.timer)+' 秒':
    mirror?'看明灯，踏对面暗门。':
    rule==='home'&&c.timer>0?'回中台，余 '+Math.ceil(c.timer)+' 秒':
    cycling?'停在移动的风眼中。':
    '前往'+directions[target]+(target===O?'台':'门')+'，站稳片刻。';
  return {...v,hint,lit,goalDir:target,pulse,mirror,preview,cycling,ready,duration,phase,hold:c.hold/duration,alarm:c.mistake>0};
}

function finish(g,t,d) {
  const st=g.hillSigils;
  st.wins |= 1<<t.i;
  st.worn=t.i;
  st.target=g._hillTrial=null;
  g.audio?.play?.('gong');
  g.spawnParticles?.(g.player.x,g.player.y,d.color,24);
  g.toast?.('结下'+d.name+'印 · '+d.effect,'good');
  g.addLog?.(d.place+' · '+d.verse+' 获得并佩戴'+d.name+'印。','gold');
  g.ui?._renderQuestBox?.();
}

// 只改变掌门自己的印鉴。投影因退场、存读、倒下而散，重返原台可以无损重试。
export function tickSigils(g,dt) {
  const t=g.hillSigils?.target;
  if(!t||!Number.isFinite(dt)||dt<=0)return;
  const p=g.player;
  if(!p||g.activeLayer!=='surface'||g.spaceBattle?.active||p.downed||p.hp<=0||
      p.inVehicleId||p.seatedAtPalace||p.realm<t.i||won(g,t.i)) {g._hillTrial=null;return;}
  const gap=k=>{const {x,y}=hillPoint(t,k);return Math.hypot(p.x-x,p.y-y)};
  let c=g._hillTrial;
  if(!c) {
    if(gap(O)>24)return;
    if(!cross(g.worlds.surface,t.tx,t.ty,t.gap)){
      g.hillSigils.target=null;
      g.toast?.('此地已被占用，可在修为页重新寻印。','warn');
      return;
    }
    c=g._hillTrial=start(t);
    const d=SIGILS[t.i];
    if(d.rule==='memory')c.watch=d.path.length*flash;
    g.toast?.(d.place+' · '+d.guide,'info');
    g.audio?.play?.('harvest');
    return;
  }
  if(gap(O)>(t.gap+3.5)*T) {g._hillTrial=null;return;}
  const step=Math.min(dt,.25);
  c.age+=step;
  c.mistake=Math.max(0,c.mistake-step);
  if(c.watch>0){c.watch=Math.max(0,c.watch-step);return;}
  if(c.timer>0){
    c.timer=Math.max(0,c.timer-step);
    if(!c.timer){
      c.step=Math.max(0,c.step-1);
      c.hold=0;
      g.toast?.('两端未接续，重试此段即可。','info');
      return;
    }
  }
  const r=hillReading(g);
  let at=-1;
  for(let i=0;i<5;i++) if(gap(i)<=22){at=i;break;}
  if(c.charged!==at||!r.ready||c.focus!==r.goalDir){
    c.focus=r.goalDir;
    c.hold=0;
    c.charged=at;
  }
  if(at<0) c.needExit=false;
  if(at<0||!r.ready)return;
  c.hold+=step;
  if(at!==r.goalDir){
    if(r.def.rule==='memory'&&at!==O&&c.hold>.45&&!c.needExit){
      c.mistake=.95;
      c.watch=r.goal*flash;
      c.hold=0;
    } else if(at!==r.def.path[c.step-1])c.needExit=false;
    return;
  }
  c.needExit=false;
  if(c.hold+1e-8<r.duration)return;
  c.hold=0;
  c.step++;
  c.charged=null;
  c.needExit=true;
  if(c.step>=r.goal){finish(g,t,r.def);return;}
  c.timer=c.step%2===1 ? (r.def.rule==='pairs'?3:r.def.rule==='home'?6:0) : 0;
  g.audio?.play?.('harvest');
  g.spawnParticles?.(p.x,p.y,r.def.color,8);
}
