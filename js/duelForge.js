// 每件兵器各有固定锻法。战场投射、短暂印记和读秒不进入存档。
import { EQUIPMENT } from './config.js';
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

export const isTempered=(game,id)=>game?.weaponTempering?.[id]===true && Object.hasOwn(TEMPERINGS,id);
export const temperingSource=enemyId=>Object.keys(TEMPERINGS).find(k=>TEMPERINGS[k].source===enemyId);

function pack(record) {
  const clean={};
  for (const id of Object.keys(TEMPERINGS)) if (record?.[id]===true) clean[id]=true;
  return clean;
}

registerModuleState('weapon_tempering',{
  version:1,
  defaultState:()=>({}),
  serialize:game=>pack(game.weaponTempering),
  hydrate(game,data) { game.weaponTempering=pack(data); },
},{source:'duelForge'});

export function temperQuote(game,id) {
  if (!Object.hasOwn(TEMPERINGS,id)) return null;
  const spec=TEMPERINGS[id], weapon=EQUIPMENT.weapons[id];
  const stock=Object.fromEntries(Object.keys(spec.cost).map(k=>[k,accessibleUnits(game,k)]));
  const reason=!game.ownedEquip?.includes(id)?'weapon_required'
    : isTempered(game,id)?'already_tempered'
    : weapon.reqTech && !game.hasTech?.(weapon.reqTech) && !game._devGodMode?'tech_locked'
    : Object.entries(spec.cost).some(([k,n])=>stock[k]<n)?'materials':null;
  return {...spec,stock,reason};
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
