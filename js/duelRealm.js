// 境界借兵器发招。蓄势、走位、连击按人物计算，换装不能刷新出招间隔。
import { EQUIPMENT, TILE_SIZE } from './config.js';
import { getTile } from './world.js';
import { hasLineOfSight } from './enemyAI.js';
import { hasSimulationAuthority } from './coreRegistry.js';

const schools = new Map();
function form(realm, id, name, cue, desc, cooldown, weapons) {
  const entry = Object.freeze({realm, id, name, cue, desc, cooldown});
  for (const weapon of weapons.split(' ')) schools.set(weapon, entry);
  return entry;
}
export const REALM_LEFT_CLICK_EVOLUTIONS = Object.freeze([
  Object.freeze({realm:0, name:'凡器挥击', desc:'基础兵器挥斩或射击'}),
  form(1, 'qi_wave', '炼气初期 · 弯月青锋波', '连中三式 · 月刃',
    '同一近兵连续三次命中，每击相隔不超过 1.2 秒。末击放出贯穿月刃。', 0.8,
    'wood_sword steel_sword flame_blade bamboo_spear iron_halberd twin_daggers meteor_whip riot_shield_baton'),
  form(2, 'twin_blades', '炼气圆满 · 双翼旋灵刃', '换位两格 · 侧刃',
    '首发定步，离开定步点两格再开火，放出两道侧刃。发动后重新定步。', 1.2,
    'spirit_rifle crescent_ring needle_thrower chukonu_crossbow fire_lance flintlock_duals hand_crank_gatling tactical_smg pump_shotgun assault_carbine combat_flamethrower rotary_minigun'),
  form(3, 'jindan_lightning', '筑基 · 九霄落雷阵', '停火蓄势 · 中敌落雷',
    '停火 0.7 秒后首次射击引雷。只有击中敌人才落雷，每轮只在首个命中处落一次。', 1.4,
    'river_sling rune_pistol railgun horn_longbow matchlock_musket anti_materiel_sniper'),
  form(4, 'yuanying_shatter', '金丹 · 裂地碎岩罡', '近处震敌 · 指岩开矿',
    '震退前方敌群。房主或单人瞄准四格内野外山岩，可震裂一块并留下真实矿物。', 1.6,
    'heavy_cannon caltrop mountain_hammer hand_mortar fire_dragon_nest grenade_launcher rpg_launcher'),
  form(5, 'huashen_swords', '元婴 · 归宗索敌飞剑', '瞄准敌身 · 双剑追袭',
    '对准视野内的敌人施术，双剑从身侧弯弧追杀同一目标。', 1.5,
    'flying_sword quantum_saber wind_plume dragon_prism moon_guard sword_box_nine swarm_missile_pod'),
  form(6, 'dujie_chain', '化神 · 紫霄连锁劫雷', '瞄准成群敌人 · 引雷',
    '瞄准敌群中的一员，雷链在相邻五格内接力，最多连击四名敌人，不能穿墙。', 1.8,
    'silk_net thunder_standard plasma_carbine cryo_emitter tesla_arc_cannon'),
  form(7, 'quantum_singularity', '飞升 · 量子奇点星爆', '瞄准聚怪 · 闪避反击',
    '瞄准敌人展开引力场，牵引普通敌人。任意武器精准闪避后反击也可引发星爆，波及周围敌人。', 2.4,
    'orbital_beacon singularity_cannon void_dimension_blade'),
]);
export function getRealmForm(id) { return schools.get(id) || null; }

// 与人物及当前地图绑定，存档不保留半途招式。间隔按游戏模拟时间推进。
const rhythms = new WeakMap();
const charged = new WeakMap();
function rhythm(game) {
  const p = game.player;
  let s = rhythms.get(p);
  if (!s) {
    s = {idle: 10, cd: 0, combo: 0};
    rhythms.set(p, s);
  }
  if (s.layer !== game.activeLayer || s.weapon !== p.weapon) {
    s.layer = game.activeLayer;
    s.weapon = p.weapon;
    s.combo = 0;
    s.x = s.y = null;
  }
  return s;
}
export function tickRealm(game, dt) {
  const s = rhythms.get(game.player);
  if (!s || !(dt > 0)) return;
  s.idle = Math.min(10, s.idle + dt);
  s.cd = Math.max(0, s.cd - dt);
  if (s.idle > 1.2 + 1e-7 || game.player.downed) s.combo = 0;
  if (s.weapon !== game.player.weapon || s.layer !== game.activeLayer) rhythm(game);
}

// 准星仅在交锋中显示，读取模拟状态，不能由绘制帧推动蓄势或命中计数。
export function formReadout(game) {
  const p = game.player, s = rhythms.get(p);
  if (!s || s.idle > 3.5 || p.downed || s.weapon !== p.weapon || s.layer !== game.activeLayer) return null;
  const school = getRealmForm(p.weapon);
  if (!school || p.realm < school.realm || s.lastAttack !== p.weapon) return null;
  const amount = school.realm === 1 ? 3 : 4;
  const refill = Math.max(0, 1 - s.cd/school.cooldown);
  const recent = s.cast === school.realm && s.cd > school.cooldown - 0.18;
  if (recent) return {amount, filled:amount, ready:true};
  if (school.realm === 1) {
    const filled = Math.min(2,s.combo);
    return {amount, filled, ready:filled===2 && s.cd <= 1e-7};
  }
  let progress = refill;
  if (school.realm === 2) progress = Math.min(progress,s.x==null ? 0 : distance(s,p)/(2*TILE_SIZE));
  if (school.realm === 3) progress = Math.min(progress,s.idle/0.7);
  return {amount,filled:Math.floor(amount*progress+1e-7),ready:progress>=1-1e-7};
}

function visible(world, a, b) { return hasLineOfSight(world, a.x, a.y, b.x, b.y); }
function distance(a,b) { return Math.hypot(b.x-a.x, b.y-a.y); }
function live(en) { return en?.hp > 0 && !en._burrowed && !en.speciesId; }
function aimEnemy(world, p, enemies, aim, range) {
  let best = null, radius = 54;
  for (const en of enemies) {
    if (!live(en)) continue;
    const d = distance(en, aim);
    if (d > radius || distance(en, p) > range || !visible(world, p, en)) continue;
    best = en;
    radius = d;
  }
  return best;
}
function hit(game, damageEnemy, en, dmg, color, from, weaponId) {
  damageEnemy(game, en, Math.max(1, Math.round(dmg)), color, from.x, from.y,
    { fromPlayer:true, isChain:true, holdPosition:true, weaponId });
}
function bolt(game, center, dmg, weaponId, damageEnemy) {
  const {x,y} = center;
  game.effects?.push({type:'realm_sky_bolt', x,y, life:0.34, maxLife:0.34, color:'#fde047'},
    {type:'shockwave', x,y, radius:78, life:0.28, maxLife:0.28, color:'#fde047'});
  const world = game.getCurrentWorld?.();
  for (const en of game.getCurrentEnemies?.() || []) {
    if (live(en) && distance(center,en) <= 78 && visible(world,center,en))
      hit(game, damageEnemy, en, dmg*0.68, '#fde047', center, weaponId);
  }
}
export function onRealmImpact(game, pr, en, damageEnemy) {
  const shot = charged.get(pr);
  if (!shot || shot.used || shot.owner !== game.player || shot.layer !== game.activeLayer || game.player.downed) return;
  shot.used = true;
  bolt(game,en,shot.dmg,shot.weaponId,damageEnemy);
}

function collapse(game, at, baseDmg, damageEnemy, skip = null) {
  const {x,y} = at;
  game.effects?.push({type:'realm_singularity', x,y, radius:130, life:0.5, maxLife:0.5, color:'#22d3ee'});
  game.spawnParticles?.(x,y,'#22d3ee',20,{gravity:0,size:3});
  const world = game.getCurrentWorld?.(), host = hasSimulationAuthority(game);
  for (const en of game.getCurrentEnemies?.() || []) {
    if (en === skip || !live(en)) continue;
    const d = distance(en,at);
    if (d > 130 || !visible(world,at,en)) continue;
    hit(game, damageEnemy, en, baseDmg*0.9, '#22d3ee', at, game.player.weapon);
    if (host && !en.isBoss && !en.isColossalTitan && d > 12) {
      const pull = Math.min(380/d, 5);
      en.kbVx = (x-en.x)*pull;
      en.kbVy = (y-en.y)*pull;
    }
  }
}
export function onRealmCounter(game, target, dmg, damageEnemy) {
  const p = game.player;
  if (!(p?.realm >= 7) || p.downed || target.speciesId) return;
  const s = rhythm(game);
  if (s.cd > 1e-7) return;
  s.cd = REALM_LEFT_CLICK_EVOLUTIONS[7].cooldown;
  s.cast = 7;
  collapse(game, target, dmg, damageEnemy, target);
}

function conduct(game, start, enemies, dmg, damageEnemy, bare) {
  const world = game.getCurrentWorld?.(), p = game.player;
  const path = [];
  let prev = start;
  while (prev && path.length < 4) {
    path.push(prev);
    let best = null, radius = 5*TILE_SIZE;
    for (const en of enemies) {
      if (!live(en) || path.includes(en)) continue;
      const d = distance(prev,en);
      if (d <= radius && visible(world,prev,en)) { best = en; radius = d; }
    }
    prev = best;
  }
  if (!bare && path.length < 2) return false;
  const points = [p, ...path].map(({x,y}) => ({x,y}));
  game.effects?.push({type:'realm_chain_arc', points, life:0.3, maxLife:0.3, color:'#a855f7'});
  for (let i = 0; i < path.length; i++)
    hit(game,damageEnemy,path[i],dmg*0.62,'#c084fc',points[i],p.weapon);
  return true;
}

function shatter(game, aim, angle, enemies, dmg, ctx, bare) {
  const p = game.player, world = game.getCurrentWorld?.();
  const victims = enemies.filter(en => live(en) && distance(p,en) <= 150 &&
    Math.cos(Math.atan2(en.y-p.y,en.x-p.x)-angle) >= Math.cos(0.58) && visible(world,p,en));
  const tx = Math.floor(aim.x/TILE_SIZE), ty = Math.floor(aim.y/TILE_SIZE);
  let rock = null;
  if (world && game.activeLayer === 'surface' && hasSimulationAuthority(game) &&
      Math.hypot(tx-Math.floor(p.x/TILE_SIZE), ty-Math.floor(p.y/TILE_SIZE)) <= 4 &&
      !ctx.protectedTile(world,tx,ty) && visible(world,p,aim)) {
    const tile = getTile(world,tx,ty,false);
    if (tile?.rock && !tile.building) rock = tile;
  }
  if (!bare && !victims.length && !rock) return false;
  game.effects?.push({type:'realm_earth_shatter', x:p.x,y:p.y, angle,range:150,life:0.42,maxLife:0.42,color:'#fb923c'});
  game.addScreenShake?.(4.5);
  for (const en of victims) {
    hit(game,ctx.damageEnemy,en,dmg*0.54,'#fb923c',p,p.weapon);
    if (hasSimulationAuthority(game) && !en.isBoss && !en.isColossalTitan) {
      en.kbVx = Math.cos(angle)*190;
      en.kbVy = Math.sin(angle)*190;
    }
  }
  if (rock) ctx.mineMountainRock(game,rock,Math.max(54, Math.round(dmg*1.3)),true);
  return true;
}

export function triggerForms(game, worldX, worldY, angle, baseDmg, ctx) {
  const p = game?.player, triggered = [];
  const result = {triggered};
  if (!p || !(p.realm >= 1) || p.downed) return result;
  const w = ctx.weapon || (Object.hasOwn(EQUIPMENT.weapons,p.weapon) ? EQUIPMENT.weapons[p.weapon] : null);
  const school = getRealmForm(w?.id);
  // 无兵器的旧式徒手连招沿用六拍。常规出手总会传入结算时的实际兵器。
  const bare = !w && !p.weapon;
  const s = rhythm(game), pause = s.idle;
  s.idle = 0;
  if (!bare && (!school || p.realm < school.realm)) return result;
  s.lastAttack = p.weapon;
  const key = school?.realm;
  if (key === 1) s.combo = ctx.firstHit && pause <= 1.2 + 1e-7 ? s.combo + 1 : ctx.firstHit ? 1 : 0;
  if (key === 2 && s.x == null) { s.x=p.x; s.y=p.y; }
  if (!bare && s.cd > 1e-7) return result;
  if (key === 1 && s.combo < 3) return result;
  if (key === 2 && distance(s,p) < TILE_SIZE*2) return result;
  if (key === 3 && pause < 0.7 - 1e-7) return result;

  const layer = game.activeLayer || 'surface';
  const world = game.getCurrentWorld?.(), enemies = game.getCurrentEnemies?.() || [];
  const projs = game.projectiles ||= [];
  const aim = {x:worldX,y:worldY};
  const target = key >= 5 || bare ? aimEnemy(world,p,enemies,aim,Math.min(480,w?.range || 320)) : null;
  if (key >= 5 && !target) return result;
  const seq = bare ? (p._realmAtkSeq = (p._realmAtkSeq || 0) + 1) : 0;
  const cast = (rank, every = 1) => bare ? p.realm >= rank && seq % every === 0 : key === rank;
  const record = rank => {
    const form = REALM_LEFT_CLICK_EVOLUTIONS[rank];
    triggered.push(form.id);
    if (!bare) {
      s.cd = form.cooldown;
      s.cast = rank;
    }
  };
  const blade = (a, speed, scale, color, extra) => {
    projs.push({from:'player',kind:'sword',fromPlayer:true,weaponId:w?.id,realmBlade:true,
      x:p.x + Math.cos(a)*18, y:p.y + Math.sin(a)*18, angle:a,
      vx:Math.cos(a)*speed, vy:Math.sin(a)*speed,
      dmg:Math.max(1,Math.round(baseDmg*scale)), color, layer, ...extra});
  };
  if (cast(1)) {
    blade(angle,460,0.58,'#38f9d7',{pierce:2,life:0.56,radius:13,isRealmCrescent:true});
    game.effects?.push({type:'realm_crescent',x:p.x+Math.cos(angle)*26,y:p.y+Math.sin(angle)*26,
      angle,radius:34,life:0.24,maxLife:0.24,color:'#38f9d7'});
    s.combo=0;
    record(1);
  }
  if (cast(2)) {
    for (const spread of [-0.31,0.31])
      blade(angle+spread,425,0.44,'#fde047',{life:0.5,radius:8,isRealmTwinBlade:true});
    s.x=p.x;
    s.y=p.y;
    record(2);
  }
  if (cast(3,2)) {
    if (bare || ctx.firstHit) {
      bolt(game,ctx.firstHit || aim,baseDmg,w?.id,ctx.damageEnemy);
      record(3);
    } else if (Number.isInteger(ctx.volleyStart)) {
      const shot = {owner:p, layer:game.activeLayer, dmg:baseDmg, weaponId:w.id};
      let ready = false;
      for (let i=ctx.volleyStart; i<projs.length; i++) {
        const pr = projs[i];
        if (pr?.from !== 'player' || pr.isBlessingSplit || pr.realmBlade) continue;
        charged.set(pr,shot);
        ready = true;
      }
      if (ready) {
        s.cd = school.cooldown;
        s.cast = null;
      }
    }
  }
  if (cast(4,3) && shatter(game,aim,angle,enemies,baseDmg,ctx,bare)) record(4);
  if (cast(5)) {
    const a = target ? Math.atan2(target.y-p.y,target.x-p.x) : angle;
    for (const side of [-1,1]) blade(a+side*0.62,440,0.48,'#c084fc',{
      homingTurn:10,homingSpeed:440,lockTarget:target,life:1.14,radius:9,isRealmHomingSword:true});
    record(5);
  }
  if (cast(6,2) && conduct(game,target,enemies,baseDmg,ctx.damageEnemy,bare)) record(6);
  if (cast(7,3)) {
    collapse(game,target || aim,baseDmg,ctx.damageEnemy);
    record(7);
  }
  return result;
}
