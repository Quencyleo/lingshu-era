// 守城弩只在命中射程内出现敌人时上弦。普通木矢保底，实物弹药可由带口逐发供给。
import { TILE_SIZE as T } from './config.js';
import { getTile, forEachBuildingTile, markTileDirty } from './world.js';
import { accessibleUnits, spendPersonalGoods } from './coreOverhaul.js';
import { registerBuildingBehavior, registerNetCommand, registerSyncChannel, dispatchNetCommand,
  matchesGuestEscrow, hasSimulationAuthority } from './coreRegistry.js';

export const BOLT_LIMIT=12;
const src={source:'sentries'};
const isRack=b=>b?.id==='arrow_turret'&&!b.hostile&&!b.townOwned&&!b.blueprint&&!b.isBlueprint&&!b.isPart&&!(b.hp<=0);
export const boltCount=b=>Number.isSafeInteger(b?.boltStock)?Math.max(0,Math.min(BOLT_LIMIT,b.boltStock)):0;
export const canFeedRack=(b,id)=>id==='ammo'&&isRack(b)&&!b.dormant&&boltCount(b)<BOLT_LIMIT;
const clampDir=d=>Number.isSafeInteger(d)&&d>=0&&d<8?d:2;

export function setBolts(g,tile,n) {
  if(!hasSimulationAuthority(g)||!isRack(tile?.building))return;
  const b=tile.building;
  b.boltStock=Math.min(BOLT_LIMIT,Math.max(0,n|0));
  if(g.worlds?.surface)markTileDirty(g.worlds.surface,tile);
}

function rack(g,p,ctx) {
  if(!Number.isSafeInteger(p?.tx)||!Number.isSafeInteger(p?.ty)||!Number.isSafeInteger(p.n)||p.n<1||p.n>BOLT_LIMIT)return null;
  const remote=ctx?.isRemoteGuest;
  const actor=remote?g.multiplayer?.remotePlayers?.find(a=>a.playerId===ctx.actorId):g.player;
  if(!actor||actor.downed||actor.hp<=0||actor.inVehicleId||(remote?actor.layer:g.activeLayer)!=='surface')return null;
  const x=remote?actor.targetX??actor.x:actor.x,y=remote?actor.targetY??actor.y:actor.y;
  if(!(Math.hypot(x-(p.tx+.5)*T,y-(p.ty+.5)*T)<=128)||!g.worlds?.surface)return null;
  const tile=getTile(g.worlds.surface,p.tx,p.ty,false),b=tile?.building;
  return canFeedRack(b,'ammo')&&p.before===boltCount(b)&&p.n+p.before<=BOLT_LIMIT?tile:null;
}

registerNetCommand('sentry:load',{
  domain:'defense',rateLimitMs:130,syncChannel:'sentries',allowWhilePaused:true,
  validate(_g,p){return Number.isSafeInteger(p?.tx)&&Number.isSafeInteger(p.ty)&&
    Number.isSafeInteger(p.n)&&p.n>=1&&Number.isSafeInteger(p.before)&&p.before>=0&&p.before+p.n<=BOLT_LIMIT;},
  prepareGuestEscrow(g,p){
    return rack(g,p)?{items:{ammo:p.n},fieldCost:true}:{ok:false,reason:'changed'};
  },
  executeHost(g,p,ctx){
    if(!hasSimulationAuthority(g))return {ok:false,reason:'host_only'};
    const tile=rack(g,p,ctx);
    if(!tile)return {ok:false,reason:'changed'};
    const cost={ammo:p.n};
    if(ctx?.isRemoteGuest?!matchesGuestEscrow(p,cost):!spendPersonalGoods(g,cost)){
      return {ok:false,reason:'missing'};
    }
    setBolts(g,tile,p.before+p.n);
    return {ok:true,total:tile.building.boltStock};
  },
},src);

export function loadRack(g,tile) {
  if(!isRack(tile?.building)||tile.building.dormant||g.activeLayer!=='surface')return false;
  const before=boltCount(tile.building),n=Math.min(BOLT_LIMIT-before,accessibleUnits(g,'ammo'));
  if(!n){
    g.toast?.(before===BOLT_LIMIT?'弩匣已满。每发贯穿两敌，点燃后可引雷。':'普通木矢不限。可手工压制弹药，或接装配机的符带。','info');
    return true;
  }
  const note=r=>{
    g.toast?.(r?.ok?'灼矢入匣 '+r.total+' / '+BOLT_LIMIT+' · 贯穿两敌，可引雷':'匣中余量或随身弹药已变，请靠近再试。',r?.ok?'good':'warn');
    if(r?.ok)g.audio?.play?.('click');
  };
  const result=dispatchNetCommand(g,'sentry:load',{tx:tile.x,ty:tile.y,before,n},{onAck:note});
  if(!result.pending&&!result.queued)note(result);
  return true;
}
registerBuildingBehavior('arrow_turret',{
  interactPriority:2.6,
  getInteractPrompt(g,{building:b}){
    if(!isRack(b)||b.dormant||g.activeLayer!=='surface')return false;
    const a=boltCount(b);
    const n=Math.min(BOLT_LIMIT-a,accessibleUnits(g,'ammo'));
    return n?'装入弹药 ×'+n+' · 灼矢 '+a+'/'+BOLT_LIMIT:
      a?'灼矢 '+a+'/'+BOLT_LIMIT+' · 查看弩匣':'木矢 · 查看灼矢供弹';
  },
  onInteract(g,{tile}){return loadRack(g,tile);},
  renderOverlay(ctx,g,{building:b,centerX,footBottomY}){
    if(!isRack(b)||g.activeLayer!=='surface')return;
    const n=boltCount(b);
    if(!n&&b.boltStock==null)return;
    const img=g.sprites?.props?.['bolt_case_n'+n];
    if(img)ctx.drawImage(img,centerX-13,footBottomY-11,26,10);
  },
},src);

// 方向按东起顺时针八分。弹道和实体判定仍在原来的世界坐标上，出膛偏移仅用于绘制。
export function fireBolt(g,tile,target,dmg) {
  if(!tile.building?.hostile&&!hasSimulationAuthority(g))return null;
  const b=tile.building,x=(tile.x+.5)*T,y=(tile.y+.5)*T;
  const ang=Math.atan2(target.y-y,target.x-x);
  b.boltFacing=(Math.round(ang*4/Math.PI)+8)%8;
  const hostile=!!b.hostile;
  const hot=!hostile&&isRack(b)&&g.activeLayer==='surface'&&boltCount(b)>0;
  if(hot)setBolts(g,tile,boltCount(b)-1);
  const speed=hostile?330:hot?490:440;
  const shot={
    from:hostile?'enemy':'ally',x,y,vx:Math.cos(ang)*speed,vy:Math.sin(ang)*speed,
    dmg:hot?Math.round(dmg*1.3):dmg,life:hostile?.95:.7,kind:'bullet',
    color:hostile?'#ef4444':hot?'#ff9233':'#e9c46a',turretBolt:hot?2:1,
    townGuard:!!b.townOwned,
  };
  if(hot){shot.pierce=1;shot.burn=2.5;}
  g.projectiles.push(shot);
  return shot;
}

// 余弹属于已放置建筑，随原地块存档。联机只发送短行，避免每发弹药都覆写整张地块。
registerSyncChannel('sentries',{
  intervalSec:.32,
  serializeHost(g){
    const rows=[];
    if(g.worlds?.surface)forEachBuildingTile(g.worlds.surface,t=>{
      const b=t.building;
      if(isRack(b)&&rows.length<512)rows.push([t.x,t.y,boltCount(b),clampDir(b.boltFacing),Math.ceil((b.cd||0)*20)]);
    });
    return rows;
  },
  hydrateGuest(g,rows){
    if(hasSimulationAuthority(g)||!Array.isArray(rows)||!g.worlds?.surface)return;
    for(const row of rows.slice(0,512)){
      if(!Array.isArray(row)||row.length!==5||!row.every(Number.isSafeInteger))continue;
      const [x,y,n,d,cd]=row;
      const b=getTile(g.worlds.surface,x,y,false)?.building;
      if(isRack(b)){
        b.boltStock=Math.min(BOLT_LIMIT,Math.max(0,n));
        b.boltFacing=clampDir(d);
        b.cd=Math.max(0,Math.min(1.25,cd/20));
      }
    }
  },
},src);

// 战利品和图鉴归全宗，连斩和修为只给亲自参战的掌门。保留补刀、灼烧和队友接力的窗口。
export function markParticipation(enemy,opts){
  if(opts?.fromPlayer||opts?.directStrike||opts?.fromCoop||opts?.fromRemote)enemy._aidSeconds=10;
  if(opts?.fromDefender||opts?.townGuard)enemy._defended=true;
}
export function guardVictory(enemy,personal,layer){
  return !!(layer==='surface'&&!personal&&!enemy.isBoss&&!enemy.isColossalTitan&&!enemy.isGuardian&&
    !enemy._isWonderTrialGuardian&&!enemy.isRiftEnemy&&!enemy.isRiftBoss&&enemy._defended&&!(enemy._aidSeconds>0));
}
