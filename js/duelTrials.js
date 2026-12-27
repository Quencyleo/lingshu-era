// 三场本尊邀战。常规祭器照旧复召，只有在万妖录中明选的邀战才改变招式、数值和掉落。
import { BOSS_SUMMON_SPECS, ENEMY_TYPES, REALMS, TILE_SIZE } from './config.js';
import { hasSimulationAuthority, registerNetCommand, dispatchNetCommand, registerSyncChannel } from './coreRegistry.js';
import { registerModuleState } from './saveMigrator.js';
import { accessibleUnits } from './coreOverhaul.js';
import { getSafeZoneCenter, isInSafeZone } from './world.js';
import { overlapsTown } from './townBounds.js';

// 场地半径取最大召唤距离，与城镇门廊和水桥均留出安全间距。
export function nearTown(world,point,radius=11) {
  if (!world?.towns?.length || world.isCavern) return false;
  const home=getSafeZoneCenter(world);
  const x=Math.floor(point.x/TILE_SIZE)-home.tx,y=Math.floor(point.y/TILE_SIZE)-home.ty;
  return overlapsTown(x-radius,y-radius,x+radius,y+radius);
}

export const INVITATIONS=Object.freeze({
  boss_bronze: {
    item:'boss_summon_bronze', weapon:'thunder_standard', location:'荒野或矿洞',
    origin:'荒野或矿洞使用青铜煞铃或血煞召魔符，先胜常规古煞王。',
    move:'连环叩山', hint:'三锤逐次锁定脚下。边走边打，最后一锤可抢断。', master:'末锤后沿原路回震。',
  },
  boss_deerclops: {
    item:'boss_summon_frost', weapon:'moon_guard', location:'荒野或矿洞',
    origin:'入冬后在宗门西北雪原寻找野生妖王。祭角投影不计。',
    move:'寒月对开', hint:'先扫正面，再扫背面。穿到第一击的落点避开回扫。', master:'回扫后再冻住身边两格。',
  },
  boss_crystal_dragon: {
    item:'boss_summon_dragon', weapon:'dragon_prism', location:'荒野或矿洞',
    origin:'前往矿洞龙坛斩杀守殿古龙。引香投影不计。',
    move:'裂镜三光', hint:'光束依次扫过中线和两侧。侧移后回到中线。', master:'末束重新瞄准，切勿站桩。',
  },
});
const IDS=Object.keys(INVITATIONS);
export const DUEL_GRADES=Object.freeze({
  1:{title:'真身',realm:4,hp:6,dmg:1.7,extra:1},
  2:{title:'极诣',realm:6,hp:12,dmg:2.8,extra:2},
});

const bounded=v=>Number.isInteger(v) && v>=0 && v<=3 ? v : 0;
function clean(values) {
  return Object.fromEntries(IDS.map(id=>[id,bounded(values?.[id])]));
}

// 0 未斩，1 本尊，2 真身，3 极诣。只迁移老档中已有的世界首胜，不从总击杀数推断。
registerModuleState('duel_trials',{
  version:1,defaultState:()=>null,serialize:g=>clean(g.duelTrials),
  hydrate(g,data) {
    g.duelTrials=clean(data);
    if (data==null) for (const id of IDS) {
      if (g.bossesDefeated?.[id]===true || id==='boss_crystal_dragon' && g.bossesDefeated?.crystal_dragon===true) g.duelTrials[id]=1;
    }
  },
},{source:'duelTrials'});

registerSyncChannel('duel_trials',{
  intervalSec:0.7,
  serializeHost(g) {
    return g.worlds?.surface ? {seed:g.worlds.surface.seed,grades:IDS.map(id=>invitationProgress(g,id))} : null;
  },
  hydrateGuest(g,msg) {
    if (hasSimulationAuthority(g) || !g.worlds?.surface || msg?.seed!==g.worlds.surface.seed
      || !Array.isArray(msg?.grades) || msg.grades.length!==IDS.length) return;
    g.duelTrials=Object.fromEntries(IDS.map((id,i)=>[id,bounded(msg.grades[i])]));
  },
  onHostMigrate(g,isNowHost) {
    if (!isNowHost) return;
    for (const layer of ['surface','cavern']) for (const en of g.enemies?.[layer] || []) {
      if (!en?.summonedByItem || !en._netSynced) continue;
      // 接手时从这一阶段重新起手，客机看到的旧红圈不能做第二次判伤。
      delete en._netHints;
      delete en.bossPattern;
      delete en.bossPhase;
      en.enraged=en.phase===2;
      en._bossPatternP2Scaled=en.enraged;
      en.aggro=true;
    }
  },
},{source:'duelTrials'});

export const invitationProgress=(g,id)=>bounded(g?.duelTrials?.[id]);

// 读档和结算均核对实际召唤物，副本、围城和投影只计普通图鉴战绩。
function eligible(en) {
  return !!(en?.isBoss && Object.hasOwn(INVITATIONS,en.typeId)
    && !en.skipWorldBossFlags && !en.isRiftEnemy && !en.isRiftBoss && !en._isWonderTrialGuardian
    && !en.passSiegeId && !en._passSiegeTag && !en.siegeTheme && !en._bloodWaveTag && !en._bloodMoonWaveTag
    && !en.raidId && !en.isRaid);
}

export function invitationRank(en,rank=en?.duelRank) {
  return (rank===1||rank===2) && eligible(en) && en.summonedByItem===INVITATIONS[en.typeId].item ? rank : 0;
}

// 传输序号固定。旧协议仍能读取前 11 个字段及第 12 位预警。
const ALTARS=['boss_summon_bronze','boss_summon_frost','boss_summon_dragon','boss_talisman'];
function altarSpec(i) {
  return BOSS_SUMMON_SPECS[i===3?ALTARS[0]:ALTARS[i]];
}
export function packSummon(en) {
  const i=ALTARS.indexOf(en.summonedByItem);
  if (i<0 || !eligible(en) || altarSpec(i).bossId!==en.typeId) return null;
  return [i,invitationRank(en),Math.max(1,Math.min(8192,Math.round(en.dmg)||1))];
}
export function restoreSummon(en,fields) {
  if (!Array.isArray(fields) || fields.length!==3 || !fields.every(Number.isSafeInteger)) return false;
  const [i,rank,dmg]=fields;
  if (i<0 || i>=ALTARS.length || rank<0 || rank>2 || (rank && i===3)
    || dmg<1 || dmg>8192 || !eligible(en) || altarSpec(i).bossId!==en.typeId) return false;
  en.summonedByItem=ALTARS[i];
  en.guaranteedCoreDrop=altarSpec(i).coreItemId;
  en.fromEvent=true;
  en.dmg=dmg;
  if (rank) en.duelRank=rank;
  else delete en.duelRank;
  return true;
}

export function invitationLoot(en) {
  const rank=invitationRank(en);
  if (!rank) return null;
  return {core:BOSS_SUMMON_SPECS[en.summonedByItem].coreItemId,qty:DUEL_GRADES[rank].extra};
}

export function recordInvitationWin(g,en,layer) {
  if (!hasSimulationAuthority(g) || !eligible(en) || layer!=='surface' && layer!=='cavern') return false;
  const id=en.typeId, prev=invitationProgress(g,id), spec=INVITATIONS[id], rank=invitationRank(en);
  if (rank) {
    if (prev!==rank) return false;
  } else {
    if (prev || en.duelRank) return false;
    if (id==='boss_bronze') {
      if (en.summonedByItem!==spec.item && en.summonedByItem!=='boss_talisman') return false;
    } else if (en.summonedByItem || layer!==(id==='boss_deerclops'?'surface':'cavern')) return false;
  }
  (g.duelTrials??={})[id]=rank+1;
  const msg=rank===2 ? '极诣已成，锻印获得第二重招式' : rank===1 ? '真身已破，可在武库锻印' : '首斩已录，可在万妖录邀战真身';
  const note=BOSS_SUMMON_SPECS[spec.item].bossName+' · '+msg;
  g.addLog?.(note,'good');
  g.toast?.(note,'good');
  return true;
}

export function invitationQuote(g,id,rank=1) {
  if (!Object.hasOwn(INVITATIONS,id) || (rank!==1 && rank!==2)) return null;
  const spec=INVITATIONS[id], grade=DUEL_GRADES[rank], progress=invitationProgress(g,id), def=ENEMY_TYPES[id];
  const layer=g.activeLayer || 'surface';
  const stock=accessibleUnits(g,spec.item);
  const reason=!hasSimulationAuthority(g)?'联机由房主邀战'
    : !progress?'需完成首斩'
    : progress<rank?'先胜真身'
    : !(g.player?.realm>=grade.realm)?'需'+REALMS[grade.realm].name
    : g.player.downed || g.player.hp<=0?'先恢复气血'
    : layer!=='surface' && layer!=='cavern'?'请返回荒野或矿洞'
    : g.enemies?.[layer]?.some(e=>e?.hp>0 && e.typeId===id)?'本层已有同名首领'
    : stock<1?'缺少随身祭器'
    : layer==='surface' && isInSafeZone(g.worlds?.surface,g.player.x,g.player.y,false)?'先走出山门安全区'
    : layer==='surface' && nearTown(g.worlds?.surface,g.player)?'距城镇 12 格再邀战':null;
  return {...spec,rank,grade,stock,progress,reason,hp:Math.round(def.hp*grade.hp),dmg:Math.round(def.dmg*grade.dmg)};
}

registerNetCommand('duel:invite',{
  allowGuest:false,allowWhilePaused:true,
  executeHost(g,p,ctx) {
    if (ctx?.isRemoteGuest || !hasSimulationAuthority(g)) return {ok:false,reason:'host_only'};
    if (typeof p?.id!=='string' || !Number.isInteger(p.rank)) return {ok:false,reason:'invalid_trial'};
    const q=invitationQuote(g,p.id,p.rank);
    if (!q || q.reason) return {ok:false,reason:q?.reason||'invalid_trial'};
    // 与背包共用随身账册、选址、查重及退款，成功才把本次生成的实体升级。
    const layer=g.activeLayer || 'surface';
    if (!g.useConsumable?.(q.item)) return {ok:false,reason:'summon_failed'};
    const boss=g.enemies?.[layer]?.find(en=>en?.hp>0 && en.typeId===p.id && en.summonedByItem===q.item);
    if (!boss) return {ok:false,reason:'summon_failed'};
    boss.duelRank=q.rank;
    boss.name='【'+q.grade.title+'】'+BOSS_SUMMON_SPECS[q.item].bossName;
    boss.hp=boss.maxHp=q.hp;
    boss.dmg=q.dmg;
    g.toast?.(q.move+' · '+q.hint,'warn');
    g.addLog?.(boss.name+'应战 · '+q.move+(q.rank===2?' · '+q.master:''),'warn');
    return {ok:true,id:p.id,rank:p.rank};
  },
},{source:'duelTrials'});

export function inviteBoss(g,id,rank) {
  return dispatchNetCommand(g,'duel:invite',{id,rank});
}
