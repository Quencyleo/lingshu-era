// 早期开荒、陷阵、反弹、折射与阵地兵器。战技只由 playerAttack 扣费后调用。
export const FIELD_ARMS = Object.freeze({
  river_sling: {
    id: 'river_sling', name: '河石回响索', icon: '索', eraTag: '古武冷兵',
    type: 'ranged', pattern: 'stone_skip', dmg: 16, cd: 0.52, range: 226, noise: 5,
    traits: [], cost: { wood: 6, stone: 6 },
    desc: '河石命中后再弹向附近两名敌人，每次减伤两成。无需弹药。',
  },
  crescent_ring: {
    id: 'crescent_ring', name: '归燕月轮', icon: '轮', eraTag: '古武冷兵',
    type: 'ranged', pattern: 'crescent_return', dmg: 27, cd: 0.56, range: 198, noise: 5,
    traits: [], cost: { wood: 6, copper: 5, iron: 4 },
    desc: '回旋刃穿过敌群，飞至准星后回到手中。移动改变回程，每一程每敌各中一次。',
  },
  silk_net: {
    id: 'silk_net', name: '青藤缚妖网', icon: '网', eraTag: '古武冷兵',
    type: 'ranged', pattern: 'snare_net', dmg: 22, cd: 1.55, range: 235, noise: 4,
    traits: [], cost: { wood: 10, green_bean: 4, iron: 2 },
    desc: '在准星处铺开藤网，入网者减速 55%。网持续 3 秒，落网时附带一次冲击。',
  },
  wind_plume: {
    id: 'wind_plume', name: '回风羽扇', icon: '扇', eraTag: '修仙奇兵',
    type: 'magic', pattern: 'wind_parry', dmg: 32, cd: 0.56, range: 144, qiCost: 4,
    traits: [], cost: { wood: 12, copper: 4, spirit_stone: 8 }, reqTech: 'alchemy_array',
    desc: '扇面推开近身敌人。瞄准来弹挥扇，将普通飞弹反击回去，无法反射爆弹与地面法术。',
  },
  caltrop: {
    id: 'caltrop', name: '伏火蒺藜', icon: '伏', eraTag: '历史火药',
    type: 'ranged', pattern: 'fire_trap', dmg: 102, cd: 0.8, range: 240, ammo: 1, splash: 84,
    traits: [], cost: { coal: 8, copper: 6, iron: 10 }, reqTech: 'steam_runes',
    desc: '向准星抛出火蒺藜。落地后伏藏 8 秒，敌人踏入即炸，过时自行熄灭。',
  },
  needle_thrower: {
    id: 'needle_thrower', name: '贯甲钉弩', icon: '钉', eraTag: '现代军火',
    type: 'ranged', pattern: 'pin_detonator', dmg: 24, cd: 0.19, range: 318, ammo: 1, noise: 16,
    traits: [], cost: { scrap: 8, iron: 12, copper: 8, battery: 1 }, reqTech: 'electric_qi',
    desc: '穿甲钉留在目标身上 3 秒。第三枚会引爆全部钉刺，造成范围伤害及 4 秒破甲。',
  },
  dragon_prism: {
    id: 'dragon_prism', name: '龙鳞折光镜', icon: '镜', eraTag: '科幻高维',
    type: 'magic', pattern: 'prism_split', dmg: 89, cd: 0.48, range: 385, qiCost: 6,
    traits: [], cost: { dragon_scale: 2, boss_core_dragon: 1, chip: 6, spirit_stone: 20 }, reqTech: 'cyber_xianxia',
    desc: '晶束命中第一名敌人即折射五道飞棱，扇形穿透后排并附带短暂迟缓。',
  },
  moon_guard: {
    id: 'moon_guard', name: '霜月护身印', icon: '月', eraTag: '修仙奇兵',
    type: 'magic', pattern: 'frost_orbit', dmg: 62, cd: 2.1, range: 82, qiCost: 11,
    traits: [], cost: { icelotus: 5, boss_core_frost: 1, iron: 12, spirit_stone: 16 }, reqTech: 'alchemy_array',
    desc: '三枚寒月随身旋绕 2 秒，每枚每轮扫击一次。命中后敌人减速 65%。',
  },
  thunder_standard: {
    id: 'thunder_standard', name: '青铜听雷幡', icon: '幡', eraTag: '修仙奇兵',
    type: 'magic', pattern: 'storm_seal', dmg: 92, cd: 1.42, range: 336, qiCost: 12, splash: 58,
    traits: [], cost: { copper: 14, boss_core_bronze: 1, spirit_stone: 14 }, reqTech: 'alchemy_array',
    desc: '向准星布下三道雷印，从近到远逐一引爆。预判突进路线，让追兵连吃雷击。',
  },
});

const tones = {
  stone_skip: '#f1cb83', crescent_return: '#f9d36b', snare_net: '#98e793',
  wind_parry: '#79e6cf', fire_trap: '#ff9561', pin_detonator: '#f6c36e',
  prism_split: '#8ef5eb', frost_orbit: '#a0d3fa', storm_seal: '#b8a4fa',
};
const valid = en => en && en.hp > 0 && !en._burrowed && !en.dead && !en._riftDespawnPending;

function outward(game, p, range, angle, targets, stats, damageEnemy) {
  const inside = obj => {
    const d = Math.hypot(obj.x - p.x, obj.y - p.y);
    return d <= range && (d < 18 || Math.cos(Math.atan2(obj.y - p.y, obj.x - p.x) - angle) > 0.38);
  };
  const color = tones.wind_parry;
  for (const en of targets) {
    if (!valid(en) || !inside(en)) continue;
    damageEnemy(game, en, stats.dmg, color, p.x, p.y, { fromPlayer: true });
    if (!en.isBoss && !en.speciesId) {
      const a = Math.atan2(en.y - p.y, en.x - p.x);
      en.kbVx = Math.cos(a) * 360;
      en.kbVy = Math.sin(a) * 360;
    }
  }
  for (const shot of game.projectiles) {
    if (shot.from !== 'enemy' || shot.splash || shot.reflected || !inside(shot)) continue;
    if ((shot.x - p.x) * shot.vx + (shot.y - p.y) * shot.vy >= 0) continue;
    shot.vx *= -1.25;
    shot.vy *= -1.25;
    Object.assign(shot, { from: 'player', fromPlayer: true, reflected: true,
      sourceEnemy: null, _attackCtx: null, dmg: Math.round(Math.max(stats.dmg, shot.dmg)),
      life: 1.1, ignoreShield: true, color });
    game.spawnParticles?.(shot.x, shot.y, color, 7);
  }
  game.effects.push({ type: 'combo_slash', x: p.x, y: p.y, angle, range, life: 0.3, maxLife: 0.3, color });
}

export function executeFieldAttack(game, w, stats, tx, ty, angle, helpers) {
  const p = game.player, key = w.pattern;
  const { affixSnap, rollCrit } = helpers;
  const color = tones[key];
  const { hitCrit, mult } = rollCrit();
  const base = {
    from: 'player', x: p.x, y: p.y, weaponId: w.id, kind: 'bullet',
    color, isCrit: hitCrit, dmg: Math.round(stats.dmg * mult), affixSnap, move: key,
  };
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const dist = Math.min(w.range, Math.max(24, Math.hypot(tx - p.x, ty - p.y)));
  const targetX = p.x + cos * dist, targetY = p.y + sin * dist;
  game.audio?.play?.(w.type === 'magic' ? 'magic' : w.ammo ? 'gun' : 'sword');
  if (key === 'wind_parry') {
    outward(game, p, w.range, angle, helpers.targets, stats, helpers.damageEnemy);
  } else if (key === 'frost_orbit') {
    for (let i = 0; i < 3; i++) {
      const theta = angle + (Math.PI * 2 / 3) * i;
      game.projectiles.push({ ...base,
        x: p.x + w.range * Math.cos(theta), y: p.y + w.range * Math.sin(theta),
        orbitAngle: theta, orbitRadius: w.range, vx: 0, vy: 0, life: 2, moonWard:helpers.seal||0,
        ignoreShield: true, ignoreTerrain: true, pierce: 96, kind: 'sword',
      });
    }
  } else if (key === 'snare_net' || key === 'fire_trap') {
    const fly = dist / 460;
    game.projectiles.push({
      ...base, vx: cos * 460, vy: sin * 460, life: fly + (key === 'fire_trap' ? 8 : 3),
      zone: key, landing: fly, travel: fly, targetX, targetY,
      splash: key === 'fire_trap' ? 84 : 72, burn: key === 'fire_trap' ? 3 : 0,
    });
  } else if (key === 'storm_seal') {
    for (let i = 0; i < 3; i++) {
      const gap = dist * (i + 1) / 3;
      game.projectiles.push({ ...base, x: p.x + cos * gap, y: p.y + sin * gap,
        zone: key, vx: 0, vy: 0, life: 0.28 + i * 0.25, splash: 58 });
    }
    if (helpers.seal) {
      for (const side of [-1,1]) game.projectiles.push({...base,
        x:targetX-sin*side*80, y:targetY+cos*side*80, zone:key, vx:0, vy:0,
        life:1.03, splash:54, sideBolt:true, dmg:Math.round(base.dmg*.88),
      });
      if (helpers.seal===2) game.projectiles.push({...base,x:targetX,y:targetY,
        zone:key, vx:0, vy:0, life:1.28, splash:56, sideBolt:true, shred:3,
      });
    }
  } else {
    const speed = (key === 'crescent_return' ? 465 : key === 'stone_skip' ? 370 : 650)
      * (helpers.wepMods?.projSpeedMult || 1);
    const pr = { ...base, vx: cos * speed, vy: sin * speed, life: w.range / speed };
    if (key === 'prism_split') pr.prismSeal=helpers.seal||0;
    if (key === 'stone_skip') pr.ricochets = 2;
    if (key === 'pin_detonator') pr.ignoreShield = true;
    if (key === 'crescent_return') {
      pr.turnIn = dist / speed;
      pr.life = pr.turnIn + 1.15;
      pr.pierce = 36;
      pr.returnSpeed = speed * 1.12;
    }
    game.projectiles.push(pr);
  }
  return true;
}

// 每枚寒月只拦一次。与沿途友军按线段交点比较，不能越过队友或墙体抢先挡弹。
export function blockWithMoon(game,moons,shot,toX,toY,limit,intersect) {
  let shield,point;
  for (const m of moons) {
    if (!m.moonWard || !(m.life>0)) continue;
    const hit=intersect(shot.x,shot.y,toX,toY,m.x,m.y,20);
    if (hit && hit.t<=limit && (!point || hit.t<point.t)) {
      shield=m;
      point=hit;
    }
  }
  if (!shield) return false;
  if (shield.moonWard===2) {
    Object.assign(shot,{
      from:'player', fromPlayer:true, x:point.x, y:point.y, vx:-shot.vx, vy:-shot.vy,
      weaponId:shield.weaponId, reflected:true, life:1.2, homingTurn:0,
      sourceEnemy:null, _attackCtx:null, color:shield.color, ignoreShield:true,
    });
  }
  shield.moonWard=0;
  game.spawnParticles?.(point.x,point.y,shield.color,7);
  game.audio?.play?.('shield_reflect');
  return true;
}

export function turnRing(pr) {
  pr.returning = true;
  pr.enemyHits?.clear();
  pr.hitBeasts?.clear();
}

export function guideFieldShot(game, pr, dt) {
  const p = game.player;
  if (pr.move === 'crescent_return') {
    if (!pr.returning && pr.turnIn <= 0) turnRing(pr);
    if (!pr.returning) {
      const step = Math.min(dt, pr.turnIn);
      pr.turnIn -= step;
      return step;
    }
    const d = Math.hypot(p.x - pr.x, p.y - pr.y);
    if (d <= 12) { pr.life = 0; return 0; }
    pr.vx = (p.x - pr.x) / d * pr.returnSpeed;
    pr.vy = (p.y - pr.y) / d * pr.returnSpeed;
    return Math.min(dt, d / pr.returnSpeed);
  }
  if (pr.move==='prism_shard' && pr.focus && !pr.returning) {
    if (pr.life>.25+1e-8) return Math.min(dt,pr.life-.25);
    const en=pr.focus;
    pr.focus=null;
    if (valid(en)) {
      const angle=Math.atan2(en.y-pr.y,en.x-pr.x);
      pr.vx=Math.cos(angle)*620;
      pr.vy=Math.sin(angle)*620;
      pr.enemyHits?.delete(en);
      pr.returning=true;
      pr.ignoreShield=pr.prismSeal===2;
      game.spawnParticles?.(pr.x,pr.y,pr.color,3);
    }
  }
  if (pr.move === 'frost_orbit') {
    // 同一回转内不重复命中，跨越远距的折跃不产生沿途扫击。
    const rev = Math.min(1, Math.floor((2 - pr.life) + 1e-6));
    if (rev !== pr.revolution) {
      pr.revolution = rev;
      pr.enemyHits?.clear();
      pr.hitBeasts?.clear();
    }
    pr.orbitAngle += dt * 2 * Math.PI;
    const dx = p.x + Math.cos(pr.orbitAngle) * pr.orbitRadius - pr.x;
    const dy = p.y + Math.sin(pr.orbitAngle) * pr.orbitRadius - pr.y;
    if (Math.hypot(dx, dy) > 96) {
      pr.x += dx;
      pr.y += dy;
      pr.vx = pr.vy = 0;
    } else {
      pr.vx = dx / dt;
      pr.vy = dy / dt;
    }
  }
  return dt;
}

export function advanceGroundShot(game, pr, enemies, dt, splash) {
  if (pr.landing > 0) {
    const step = Math.min(pr.landing, dt);
    pr.x += pr.vx * step;
    pr.y += pr.vy * step;
    pr.landing -= step;
    if (pr.landing <= 1e-8) {
      pr.x = pr.targetX;
      pr.y = pr.targetY;
      pr.vx = pr.vy = pr.landing = 0;
      if (pr.zone === 'snare_net') splash(game, pr);
    }
  }
  pr.life -= dt;
  if (pr.landing > 0) return false;
  if (pr.zone === 'fire_trap' || pr.zone === 'snare_net') {
    const trap = pr.zone === 'fire_trap';
    for (const en of enemies) {
      if (!valid(en) || Math.hypot(pr.x - en.x, pr.y - en.y) > (trap ? 44 : pr.splash)) continue;
      if (trap) { splash(game, pr); return true; }
      en.slowTimer = Math.max(en.slowTimer || 0, 0.36);
    }
    return pr.life <= 1e-8;
  }
  if (pr.life > 1e-8) return false;
  if (pr.zone === 'storm_seal') {
    game.effects.push({ type: 'lightning', x1: pr.x - 24, y1: pr.y - 190, x2: pr.x, y2: pr.y, life: 0.2, color: pr.color });
  }
  splash(game, pr);
  return true;
}

// 返回 true 时投射物在实际交点转向，本帧余下原射线不可继续结算。
export function onFieldHit(game, pr, en, enemies, splash) {
  if (pr.move === 'stone_skip' && pr.ricochets > 0) {
    let best = null, near = 158;
    (pr.enemyHits ??= new Set()).add(en);
    for (const other of enemies) {
      if (!valid(other) || pr.enemyHits.has(other)) continue;
      const d = Math.hypot(pr.x - other.x, pr.y - other.y);
      if (d < near) { best = other; near = d; }
    }
    if (best) {
      const aim = Math.atan2(best.y - pr.y, best.x - pr.x);
      pr.ricochets--;
      pr.vx = Math.cos(aim) * 390;
      pr.vy = Math.sin(aim) * 390;
      pr.dmg = Math.max(1, Math.round(pr.dmg * 0.8));
      pr.life = 0.43;
      game.spawnParticles?.(pr.x, pr.y, pr.color, 5);
      return true;
    }
  } else if (pr.move === 'pin_detonator') {
    en.embeddedPins = (en.embeddedPins || 0) + 1;
    en.pinTimer = 3;
    if (en.embeddedPins >= 3) {
      en.embeddedPins = 0;
      en.shredTimer = Math.max(en.shredTimer || 0, 4);
      splash(game, { ...pr, x: en.x, y: en.y, dmg: Math.round(pr.dmg * 1.65), splash: 66 });
    }
  } else if (pr.move === 'prism_split') {
    for (let i = -2; i <= 2; i++) {
      const angle = Math.atan2(pr.vy, pr.vx) + 0.22 * i;
      const turn=pr.prismSeal && (Math.abs(i)===2 || (pr.prismSeal===2 && i===0));
      game.projectiles.push({ ...pr,
        vx: Math.cos(angle) * 550, vy: Math.sin(angle) * 550,
        dmg: Math.round(pr.dmg * 0.42), move: 'prism_shard', life:turn?.42:.33,
        kind: 'sword', enemyHits: new Set([en]), pierce:turn?2:1, focus:turn?en:null });
    }
    game.spawnParticles?.(pr.x, pr.y, pr.color, 10);
  } else if (pr.move === 'prism_shard') {
    en.slowTimer = Math.max(en.slowTimer || 0, 1.1);
  } else if (pr.move === 'frost_orbit') {
    en.frostSlowTimer = Math.max(en.frostSlowTimer || 0, 1.3);
  }
  return false;
}
