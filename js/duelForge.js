// 每件兵器各有固定锻法。战场投射、短暂印记和读秒不进入存档。
import { EQUIPMENT, ENEMY_TYPES, ITEMS, REALMS } from './config.js';
import { invitationProgress } from './duelTrials.js';
import { registerNetCommand, dispatchNetCommand } from './coreRegistry.js';
import { registerModuleState } from './saveMigrator.js';
import { accessibleUnits, spendPersonalGoods } from './coreOverhaul.js';

export const TEMPERINGS = Object.freeze({
  wood_sword: {
    title:'回枝', icon:'forge_ward', source:'runner_zombie', cost:{spirit_ore:2,scrap:4,wood:4},
    result:'护弧延长至 0.65 秒，可连续挡三发。',
  },
  steel_sword: {
    title:'开山', icon:'forge_edge', source:'shield_sentinel', cost:{iron:9,spirit_stone:4,leather:2},
    result:'剑气无视盾卫弹反，切开护甲 3 秒。',
  },
  flame_blade: {
    title:'重燃', icon:'forge_ember', source:'magma_crab', cost:{adamantine_ore:1,coal:6,iron:6},
    result:'余火再烧一次，第二圈可波及更远的敌人。',
  },
  rune_pistol: {
    title:'惊蛰', icon:'forge_brand', source:'qi_leech_priest', cost:{lingzhi:2,spirit_stone:6,copper:4},
    result:'破印震波再扫过周围两格的敌人。',
  },
  spirit_rifle: {
    title:'缚雷', icon:'forge_arc', source:'void_stalker', cost:{chip:3,spirit_stone:10,vein_microchip:1},
    result:'电索穿过的敌人减速，电流可跨九格。',
  },
  flying_sword: {
    title:'寒星', icon:'forge_triad', source:'frost_wraith', cost:{icelotus:3,spirit_stone:9,copper:10},
    result:'两翼飞剑在交点附近留下寒霜，减速穿阵之敌。',
  },
  quantum_saber: {
    title:'星陨', icon:'forge_fault', source:'forgotten_beast', cost:{artifact_shard:1,adamantine_bar:1,void_crystal:1},
    result:'横斩后再补纵斩，封住十字交叉口。',
  },
});

export const ALL_TEMPERINGS=Object.freeze({
  ...TEMPERINGS,
  thunder_standard: {
    title:'横雷', icon:'forge_thunder', source:'boss_bronze', cost:{boss_core_bronze:2,chip:4,copper:8},
    result:'末雷左右再落双雷，封住横向退路。', mastery:'中线再轰一次，破甲 3 秒。',
  },
  moon_guard: {
    title:'照雪', icon:'forge_lunar', source:'boss_deerclops', cost:{boss_core_frost:2,icelotus:6,mech_core:1},
    result:'每枚寒月能拦一发非爆炸弹。', mastery:'寒月将拦下的弹丸原路反射。',
  },
  dragon_prism: {
    title:'回棱', icon:'forge_prism', source:'boss_crystal_dragon', cost:{boss_core_dragon:2,dragon_scale:3,void_crystal:1},
    result:'两翼飞棱折返，再击首个目标。', mastery:'中棱也回头，折返均穿盾。',
  },
});

export const isTempered=(game,id)=>game?.weaponTempering?.[id]===true && Object.hasOwn(ALL_TEMPERINGS,id);
export const temperingSource=enemyId=>Object.keys(ALL_TEMPERINGS).find(k=>ALL_TEMPERINGS[k].source===enemyId);

export function weaponSeal(g,id) {
  if (!isTempered(g,id)) return 0;
  const spec=ALL_TEMPERINGS[id];
  return spec.mastery && invitationProgress(g,spec.source)===3 ? 2 : 1;
}

function pack(record) {
  const clean={};
  for (const id of Object.keys(ALL_TEMPERINGS)) if (record?.[id]===true) clean[id]=true;
  return clean;
}

registerModuleState('weapon_tempering',{
  version:1,
  defaultState:()=>({}),
  serialize:game=>pack(game.weaponTempering),
  hydrate(game,data) { game.weaponTempering=pack(data); },
},{source:'duelForge'});

export function temperQuote(game,id) {
  if (!Object.hasOwn(ALL_TEMPERINGS,id)) return null;
  const spec=ALL_TEMPERINGS[id], weapon=EQUIPMENT.weapons[id];
  const stock=Object.fromEntries(Object.keys(spec.cost).map(k=>[k,accessibleUnits(game,k)]));
  const reason=!game.ownedEquip?.includes(id)?'weapon_required'
    : isTempered(game,id)?'already_tempered'
    : weapon.reqTech && !game.hasTech?.(weapon.reqTech) && !game._devGodMode?'tech_locked'
    : spec.mastery && invitationProgress(game,spec.source)<2?'trial_required'
    : Object.entries(spec.cost).some(([k,n])=>stock[k]<n)?'materials':null;
  return {...spec,stock,reason,mastered:!!spec.mastery && invitationProgress(game,spec.source)===3};
}

registerNetCommand('armory:temper',{
  actorLocal:true, allowWhilePaused:true,
  executeHost(game,payload) {
    const id=payload?.id;
    if (typeof id!=='string' || !game.player || game.player.downed) return {ok:false,reason:'unavailable'};
    const q=temperQuote(game,id);
    if (!q || q.reason) return {ok:false,reason:q?.reason || 'invalid_weapon'};
    if (!spendPersonalGoods(game,q.cost)) return {ok:false,reason:'materials'};
    (game.weaponTempering??={})[id]=true;
    return {ok:true,id};
  },
},{source:'duelForge'});

export function temperWeapon(game,id) {
  return dispatchNetCommand(game,'armory:temper',{id});
}

// 只在悬停时读配方。旧存档与共享落物可缺少来源，不能凭材料名猜击杀者。
export function trophyHint(game,drop) {
  const id=drop?.itemId, item=ITEMS[id];
  if (!item?.name) return null;
  const origin=ENEMY_TYPES[drop.trophySource]?.name?.replace(/^【[^】]+】/,'');
  const title=item.name+' ×'+drop.qty+(origin?'  ·  '+origin:'');
  let line='';
  if (item.isBossCore) {
    const weapon=temperingSource(item.bossId), eq=EQUIPMENT.weapons[weapon], temper=ALL_TEMPERINGS[weapon];
    if (eq?.cost?.[id] && temper?.cost?.[id]) {
      if (!game.ownedEquip?.includes(weapon)) line='武库铸造 '+eq.name+'  ·  需 '+eq.cost[id]+' 核';
      else if (!isTempered(game,weapon)) line=eq.name+'  ·  锻印「'+temper.title+'」需 '+temper.cost[id]+' 核';
      else line=eq.name+'  ·  已锻印，可留作突破';
    }
  } else if (item.cat==='scroll') {
    line=(REALMS[item.reqRealm]?.name || '功法')+'  ·  灵气 '+item.qiCost+'  ·  冷却 '+item.cd+' 秒';
  } else if (id==='void_pearl') line='法宝淬炼  ·  灵珠祈运';
  else if (drop.meta?.combat) line='战利品  ·  队伍共享，先拾先得';
  return {title,line};
}
