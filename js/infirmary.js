// 守宗急救。留一段抢救时间，过时才进入原有的阵亡、遗物与哀悼流程。
import { TILE_SIZE as T } from './config.js';
import { registerModuleState } from './saveMigrator.js';
import { registerNetCommand, dispatchNetCommand, registerSyncChannel, hasSimulationAuthority, matchesGuestEscrow } from './coreRegistry.js';
import { forEachBuildingTile, getTile, isTileSolid } from './world.js';
import { isPermanentDisciple, ensureDiscipleLifeId } from './kinship.js';
import { storedUnits, reconcilePocketAndStorage, accessibleUnits, spendPersonalGoods } from './coreOverhaul.js';
import { consumeLedgerStock } from './farmEconomy.js';

export const RESCUE_WINDOW=42;
const range=2.3*T;
const maxCases=120;
const fresh=()=>({next:1,rows:[],treated:0,lost:0});
const coord=n=>Number.isFinite(n)&&Math.abs(n)<=1e6;
const clip=(n,max)=>Math.min(max,Math.max(0,Number.isFinite(n)?n:0));
const source={source:'infirmary'};
function normalize(st) {
  const state=fresh();
  if(!st||typeof st!=='object')return state;
  state.next=Math.max(1,Math.floor(clip(st.next,1e12)));
  for(const k of ['treated','lost'])state[k]=Math.floor(clip(st[k],1e9));
  const seen=new Set();
  if(Array.isArray(st.rows))for(const r of st.rows.slice(0,maxCases)){
    if(!r||typeof r.key!=='string'||!r.key||r.key.length>128||!Number.isSafeInteger(r.seq)||r.seq<1||
      r.seq>=state.next||!coord(r.x)||!coord(r.y)||seen.has(r.seq)||seen.has(r.key)||
      !['field','carry','rest'].includes(r.mode)||!Number.isFinite(r.left)||r.left<0)continue;
    if(r.mode!=='field'&&(!coord(r.toX)||!coord(r.toY)))continue;
    seen.add(r.seq);
    seen.add(r.key);
    const row={key:r.key,seq:r.seq,name:String(r.name||'门人').slice(0,24),role:r.role==='soldier'?'soldier':'worker',x:r.x,y:r.y,mode:r.mode,left:clip(r.left,RESCUE_WINDOW)};
    if(row.mode!=='field')Object.assign(row,{toX:r.toX,toY:r.toY,bed:r.bed===true});
    state.rows.push(row);
  }
  return state;
}

const pack=g=>normalize(g.infirmary);
const adopt=(g,data)=>{g.infirmary=normalize(data);g._wardSweep=0;g._adoptWard=false;};
registerModuleState('infirmary',{version:1,defaultState:fresh,serialize:pack,hydrate:adopt},source);
registerSyncChannel('infirmary',{
  intervalSec:.4,serializeHost:pack,
  hydrateGuest(g,data){if(!hasSimulationAuthority(g)&&Array.isArray(data?.rows))adopt(g,data);},
  onHostMigrate(g,isNowHost){
    g._wardSweep=0;
    if(isNowHost)g._adoptWard=true;
  },
},source);
const mx=t=>t.x*T+T/2,my=t=>t.y*T+T/2;
const patient=(g,row)=>(g.disciples||[]).find(d=>d?.lifeId===row.key);
export const isWaiting=(g,d)=>Boolean(d?.lifeId&&g.infirmary?.rows?.some(r=>r.key===d.lifeId));

export function recordInjury(g,d){
  if(!hasSimulationAuthority(g)||g.activeLayer!=='surface'||!g.worlds?.surface||!d||
      !isPermanentDisciple(d)||d.isSiegeEngine||d.isAnimal||d.tamed||d.temporary||d.isTemporary||
      d.dead||d.away||d.onExpedition||d._mourned||d._keepsakeSettledLifeId||
      !(d.hp<=0)||!(d.maxHp>0)||!g.disciples?.includes(d)||!coord(d.x)||!coord(d.y))return false;
  const st=g.infirmary??=fresh();
  if(isWaiting(g,d))return true;
  if(st.rows.length>=maxCases)return false;
  const key=ensureDiscipleLifeId(d);
  if(!key||key.length>128)return false;
  st.rows.push({key,seq:st.next++,name:String(d.name||'门人').slice(0,24),role:d.role==='soldier'?'soldier':'worker',mode:'field',x:d.x,y:d.y,left:RESCUE_WINDOW});
  d.hp=0;
  d.state='重伤待救';
  d._aiTask=d.activeZoneTask=null;
  d.drafted=false;
  g._wardSweep=0;
  g.toast?.(d.name+' 身负重伤 · '+RESCUE_WINDOW+' 秒内带绷带靠近按 F','warn');
  g.addLog?.(d.name+' 倒下，灵疗玉床可用仓中绷带接诊。','warn');
  return true;
}

function medicalPlace(g,r,automatic){
  const w=g.worlds.surface;
  let best=null,score=Infinity;
  forEachBuildingTile(w,t=>{
    const b=t?.building;
    if(!b||b.isPart||b.blueprint||b.townOwned||b.hostile||b.dormant||b.hp<=0)return;
    const med=b.id==='med_bed';
    if(!med&&(automatic||!['bed_house','sect_palace','campfire'].includes(b.id)))return;
    const dist=Math.hypot(mx(t)-r.x,my(t)-r.y);
    if(dist>(med?24:16)*T)return;
    const cost=(med?0:1000)+dist;
    if(cost>=score)return;
    for(const [x,y] of [[0,0],[0,1],[1,0],[-1,0],[0,-1]]){
      if(med&&(x||y))break;
      const tx=t.x+x,ty=t.y+y;
      if(isTileSolid(w,tx,ty))continue;
      const toX=(tx+.5)*T,toY=(ty+.5)*T;
      if(g.infirmary.rows.some(q=>q!==r&&q.mode!=='field'&&q.toX===toX&&q.toY===toY))continue;
      best={toX,toY,bed:med};
      score=cost;
      break;
    }
  });
  return best;
}
function stabilize(g,r,place) {
  Object.assign(r,place||{toX:r.x,toY:r.y,bed:false},{mode:'carry',left:0});
  const d=patient(g,r);
  if(d)d.state='护送伤员';
  g.spawnParticles?.(r.x,r.y-4,'#83e6cf',6);
  g.spawnFloat?.(r.x,r.y-36,r.bed?'玉床接诊':'止血包扎','#abf9e6');
  g.addLog?.(r.name+' 伤势稳定，'+(r.bed?'送往灵疗玉床。':'包扎后静养。'),'note');
}

function autoAdmit(g,rows) {
  if(storedUnits(g,'bandage')<1)return;
  for(const r of rows) {
    if(r.mode!=='field'||r.left<=0)continue;
    const d=patient(g,r);
    if(!d||d.hp>0||d.dead||d._keepsakeSettledLifeId)continue;
    const where=medicalPlace(g,r,true);
    if(!where)continue;
    if(storedUnits(g,'bandage')<1||!consumeLedgerStock(g,'bandage',1).ok)break;
    reconcilePocketAndStorage(g);
    stabilize(g,r,where);
  }
}

function tickBed(g,r,d,dt) {
  if(r.bed) {
    const b=getTile(g.worlds.surface,Math.floor(r.toX/T),Math.floor(r.toY/T),false)?.building;
    if(b?.id!=='med_bed'||b.blueprint||b.dormant||b.hp<=0||b.hostile||b.townOwned){
      r.bed=false;
      if(r.mode==='rest')r.left+=9;
    }
  }
  if(r.mode==='carry'){
    const dx=r.toX-r.x,dy=r.toY-r.y;
    const k=Math.min(1,130*dt/(Math.hypot(dx,dy)||1));
    r.x+=dx*k;
    r.y+=dy*k;
    d.x=r.x;d.y=r.y;
    if(k>=1||Math.abs(dx)+Math.abs(dy)<.1){ r.mode='rest';r.left=r.bed?9:18;d.state='静养'; }
    return false;
  }
  r.left-=dt;
  if(r.left>0)return false;
  d.hp=Math.max(1,Math.ceil(d.maxHp*(r.bed ? .9 : .58)));
  d.state='伤愈归班';
  if(r.bed)d.infected=0;
  d.target=null;
  d._aiTask=null;
  d.hitFlash=0;
  g.infirmary.treated++;
  g.spawnParticles?.(r.x,r.y,'#89f3cb',9);
  g.spawnFloat?.(r.x,r.y-32,'伤愈归班','#b2ffc3');
  g.addLog?.(r.name+' 已能行动，返回岗位。','good');
  return true;
}

export function updateInfirmary(g,dt,fallen){
  const batch=g.infirmary?.rows;
  if(!batch?.length||!hasSimulationAuthority(g)||g.activeLayer!=='surface'||!g.worlds?.surface||
      !(dt>0)||!Number.isFinite(dt)||typeof fallen!=='function')return;
  // 合作房转交后只接管有本人身份且名字、职业相符的门人。决不按同名猜测或生成替身。
  if(g._adoptWard){
    g._adoptWard=false;
    for(let j=batch.length-1;j>=0;j--){
      const r=batch[j], d=patient(g,r);
      if(!d||d.name!==r.name||d.role!==r.role||d.dead||d.away||d.onExpedition||
          d._keepsakeSettledLifeId||d._mourned){batch.splice(j,1);continue;}
      d.hp=0;
      d.x=r.x;d.y=r.y;
      d._aiTask=d.activeZoneTask=null;
      d.drafted=false;
      d.state=r.mode==='rest'?'静养':r.mode==='carry'?'护送伤员':'重伤待救';
    }
  }
  if((g._wardSweep=(g._wardSweep||0)-dt)<=0){
    g._wardSweep=.5;
    autoAdmit(g,batch);
  }
  for(let i=batch.length-1;i>=0;i--){
    const r=batch[i],d=patient(g,r);
    if(!d||d.dead||d._keepsakeSettledLifeId||d.hp>0){batch.splice(i,1);continue;}
    if(r.mode!=='field'){
      if(tickBed(g,r,d,dt))batch.splice(i,1);
      continue;
    }
    r.left-=dt;
    if(r.left<=0){
      batch.splice(i,1);
      d.state='阵亡';
      g.infirmary.lost++;
      fallen(g,d);
    }
  }
}

const costs=Object.freeze({bandage:{bandage:1},lingzhi:{lingzhi:2}});
const costName=Object.freeze({bandage:'绷带 1',lingzhi:'灵芝 2'});
function fieldPatient(g,p,ctx) {
  if(!Number.isSafeInteger(p?.seq)||!Object.hasOwn(costs,p?.item))return null;
  const r=g.infirmary?.rows?.find(a=>a.seq===p.seq&&a.mode==='field'&&a.left>0);
  if(!r||g.activeLayer!=='surface')return null;
  const peer=ctx?.isRemoteGuest;
  const a=peer?g.multiplayer?.remotePlayers?.find(v=>v.playerId===ctx.actorId):g.player;
  const x=peer?a?.targetX??a?.x:a?.x,y=peer?a?.targetY??a?.y:a?.y;
  if(!a||a.downed||a.hp<=0||a.inVehicleId||(peer && a.layer!=='surface')||
      !(Math.hypot(x-r.x,y-r.y)<=range))return null;
  return r;
}
registerNetCommand('infirmary:aid',{
  domain:'defense',syncChannel:'infirmary',rateLimitMs:130,
  validate(_g,p){return Number.isSafeInteger(p?.seq)&&p.seq>0&&Object.hasOwn(costs,p?.item);},
  prepareGuestEscrow(g,p){
    return fieldPatient(g,p)?{items:costs[p.item],fieldCost:true}:{ok:false,reason:'changed'};
  },
  executeHost(g,p,ctx){
    if(!hasSimulationAuthority(g))return {ok:false,reason:'host_only'};
    const r=fieldPatient(g,p,ctx),d=r&&patient(g,r);
    if(!d||d.dead||d._keepsakeSettledLifeId||d.hp>0)return {ok:false,reason:'changed'};
    const cost=costs[p.item];
    if(ctx?.isRemoteGuest?!matchesGuestEscrow(p,cost):!spendPersonalGoods(g,cost)){
      return {ok:false,reason:'no_medicine'};
    }
    stabilize(g,r,medicalPlace(g,r,false));
    return {ok:true,name:r.name,seq:r.seq};
  },
},source);

export function nearestInjury(g){
  if(g.activeLayer!=='surface'||!g.infirmary?.rows?.length||g.player?.downed)return null;
  let best=null,dd=range;
  for(const r of g.infirmary.rows){
    if(r.mode!=='field'||r.left<=0)continue;
    const d=Math.hypot(g.player.x-r.x,g.player.y-r.y);
    if(d<=dd){best=r;dd=d;}
  }
  if(!best)return null;
  const item=accessibleUnits(g,'bandage')>0?'bandage':accessibleUnits(g,'lingzhi')>=2?'lingzhi':null;
  const need=item?costName[item]:'缺绷带或两份灵芝';
  return {kind:'infirmary',target:best,item,key:'F',label:'救治'+best.name+' · '+need+' · '+Math.ceil(best.left)+'秒',variant:'merchant'};
}
export function requestAid(g,a) {
  if(!a?.item){
    g.toast?.('带一卷绷带或两份九叶灵芝靠近伤员。','warn');
    return {ok:false,reason:'no_medicine'};
  }
  const note=res=>{
    if(res?.ok)g.audio?.play?.('revive_chime');
    else g.toast?.(res?.reason==='no_medicine'?'药材不足。':'伤员已由别人接手或不在身边。','warn');
  };
  const result=dispatchNetCommand(g,'infirmary:aid',{seq:a.target.seq,item:a.item},{onAck:note});
  if(!result?.pending&&!result?.ok)note(result);
  return result;
}
export function urgentBearing(g){
  if(g.activeLayer!=='surface')return;
  let first=null;
  for(const r of g.infirmary?.rows||[]){
    if(r.mode==='field'&&(!first||r.left<first.left))first=r;
  }
  if(!first)return;
  if(Math.hypot(g.player.x-first.x,g.player.y-first.y)<range)return {hidden:true};
  return {tx:Math.floor(first.x/T),ty:Math.floor(first.y/T),name:first.name+'待救 '+Math.ceil(first.left)+'秒',urgent:true};
}
