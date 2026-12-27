// 出招几何由战斗、图鉴、读档共用。存档只保留方向和目标距离，不接受存入的判定框或伤害。
export const FIELD_TECHNIQUES = Object.freeze({
  runner_zombie: { label:'扑食', shape:'rail', length:144, width:32, min:54, cast:0.55, cd:3.6, dash:112, dmg:1.12, hint:'向侧面让开突进的血线，趁它落地转身前出手。' },
  shadow_fiend: { label:'蚀灵印', shape:'circle', radius:42, reach:175, cast:0.88, cd:4.8, dmg:0.75, drain:9, hint:'脚下结印会抽走灵力。离开印记后再施法。' },
  cave_golem: { label:'岩晶崩裂', shape:'circle', radius:78, reach:70, cast:0.94, cd:4.2, dmg:1.38, self:true, hint:'双臂举起时撤出震圈，落拳后有近一秒的破绽。' },
  cavern_spider: { label:'缠丝猎网', shape:'circle', radius:56, reach:190, cast:0.78, cd:4.6, dmg:0.72, bind:1.6, hint:'向任意一侧甩开蛛网，命中会短暂减速。' },
  magma_crab: { label:'焰钳夹击', shape:'circle', radius:40, flank:56, reach:150, cast:0.75, cd:3.9, dmg:1.35, hint:'沿双钳中间的空隙前进。横移反而会踏进火圈。' },
  burrow_scorpion: { label:'破沙突袭', shape:'circle', radius:56, reach:260, min:95, cast:0.58, cd:5.5, dmg:1.24, self:true, burrow:true, hint:'避开砂痕尽头，破土后有近一秒的反击时间。' },
  flame_gunner: { label:'散火齐射', shape:'cone', range:216, halfAngle:0.38, cast:0.72, cd:4, dmg:0.58, pellets:5, hint:'贴近后绕到铳口侧面，或用回风羽扇反弹散射。' },
  frost_wraith: { label:'霜雾退潮', shape:'cone', range:164, halfAngle:0.64, cast:0.76, cd:4.2, dmg:0.92, bind:1.9, retreat:74, hint:'穿过扇面侧缘避开寒霜，再追击倒退的妖魅。' },
  void_stalker: { label:'噬影折跃', shape:'circle', radius:58, min:84, reach:250, cast:0.8, cd:5.2, dmg:1.22, leap:true, hint:'裂隙会锁定原地。离开紫色印记，在落点布置蒺藜。' },
  iron_halberdier: { label:'开盾突刺', shape:'rail', length:124, width:36, cast:0.69, cd:3.9, dmg:1.16, lowerShield:true, hint:'正面铁盾减伤七成。待它出戟卸盾，横移后还击。' },
});

const DRILLS = {
  zombie: {
    label:'撕咬', shape:'cone', range:37, halfAngle:0.96, reach:31, cast:0.44, cd:0.42,
    ready:0, recovery:0.20, dmg:1, replacesMelee:true, single:true,
    hint:'低头张口后不再转身。退开一步或绕到侧面，趁它扑空时回砍。',
  },
  raider: {
    label:'定弦破风', shape:'rail', length:268, width:24, min:80, reach:258, cast:0.58, cd:0.92,
    ready:0.22, recovery:0.2, dmg:1, bolt:true, replacesShot:true,
    hint:'停步瞄准后只射直线。横移让箭，或趁收弦近身逼它后退。',
  },
  shield_sentinel: {
    label:'撤盾横扫', shape:'cone', range:68, halfAngle:1.22, reach:58, cast:0.72, cd:2.6,
    ready:0.32, recovery:0.82, dmg:1.1, lowerShield:true,
    hint:'举盾会弹回正面轻弹。撤盾横扫时绕背，收招后仍有 0.8 秒空档。',
  },
  qi_leech_priest: {
    label:'引灵结契', shape:'rail', length:268, width:38, reach:264, cast:0.96, cd:3.15,
    ready:1.22, recovery:0.46, dmg:0, siphon:14,
    hint:'离开直线或躲到墙后。仅吸到你的灵力才会为至多两名同伙加盾，并医治其中一名。',
  },
  volatile_golem: {
    label:'焚芯自爆', shape:'circle', radius:96, reach:68, cast:1.1, cd:2.4,
    ready:0, recovery:0, self:true, detonate:true,
    hint:'近身或残血会停步自爆。退出三格，隔墙避火，或在最后一刻截招。爆风也伤同伙。',
  },
  shadow_splitter: {
    label:'交剪裂影', shape:'rail', length:164, width:24, reach:142, min:48, cast:0.76, cd:3.32,
    ready:0.45, recovery:0.56, dmg:1, fork:34,
    hint:'双刃在你脚下交会。前冲到两刃之间，或趁收束时截招封影，让本体阵亡不再分裂。',
  },
};

export const FIELD_ACTS = Object.freeze({ ...FIELD_TECHNIQUES,...DRILLS });

export function fieldMove(en) {
  if (!en || en.isBoss || en.isGuardian || en.isRiftBoss || en.isSplitChild || en.isArtillery || en.isSapper ||
      en.aiRole === 'artillery' || en.aiRole === 'sapper') return null;
  return Object.hasOwn(FIELD_ACTS,en.typeId) ? FIELD_ACTS[en.typeId] : null;
}

export function cancelField(en,delay=1.6) {
  en._tell=null;
  en._burrowed=false;
  en._techCooldown=Math.max(delay,en._techCooldown || 0);
  if (en.typeId==='volatile_golem') {
    en.primed=false;
    en.detonateTimer=en.explodeTimer=en.fuseTimer=0;
  }
}

export function holdFuse(en,timer) {
  en.primed=true;
  en.detonateTimer=en.explodeTimer=en.fuseTimer=timer;
}

export function makeFieldTell(en,move,angle,distance,layer,timer=move.cast) {
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const offset=move.flank || move.fork || 0;
  const aim=move.shape==='circle' && !move.self ? distance : 0;
  const parts=(offset ? [-offset,offset] : [0]).map(side=>({
    x:en.x+cos*aim-sin*side,y:en.y+sin*aim+cos*side,
    angle:move.fork ? angle-Math.atan2(side,distance) : angle,
    shape:move.shape, label:move.label, radius:move.radius, width:move.width, length:move.length,
    range:move.range, halfAngle:move.halfAngle, layer, maxTimer:move.cast,
    element:move.bind?'ice':'fire', visualOnly:true, dmg:0,
  }));
  if (move.detonate) holdFuse(en,timer);
  en.facing=angle;
  en.vx=en.vy=0;
  if (move.lowerShield) en.shieldUp=false;
  en._tell={ parts,angle,distance,timer };
}

const layers=new Set(['surface','cavern','cavern_z2','cavern_z3','siege']);
const time=n=>Math.round(n*10000)/10000;
const read=(n,limit)=>Number.isFinite(n) && n>0 ? Math.min(limit,n) : 0;

export function saveField(en) {
  const move=fieldMove(en);
  if (!move) return null;
  const data={};
  if (en._recovery>0) data.rest=time(en._recovery);
  if (Number.isFinite(en._techCooldown)) data.wait=time(en._techCooldown);
  if (en._burrowed && !en._tell && en._burrowTimer>0) data.dig=time(en._burrowTimer);
  if (en.splitSealed) data.sealed=true;
  if (en.typeId==='shield_sentinel') {
    data.shield=en.shieldUp===true;
    data.cycle=time(en.shieldCycle||0);
  }
  const tell=en._tell,layer=tell?.parts?.[0]?.layer;
  if (tell?.timer>0 && layers.has(layer)) {
    data.cast=[time(tell.timer),tell.angle,tell.distance,layer];
  }
  return Object.keys(data).length ? data : null;
}

export function restoreField(en,data) {
  const move=fieldMove(en);
  if (!move) return;
  // 兼容早期完整对象与精简档。禁止把过期施法、被打断的引线带入实战。
  en._tell=null;
  en._burrowed=false;
  if (move.detonate) cancelField(en,0);
  delete en._techCooldown;
  en._recovery=0;
  if (move.fork) en.splitSealed=false;
  if (!data || typeof data!=='object' || Array.isArray(data)) return;
  if (Number.isFinite(data.wait)) en._techCooldown=read(data.wait,6);
  en._recovery=read(data.rest,1.2);
  if (move.fork) en.splitSealed=data.sealed===true;
  if (en.typeId==='shield_sentinel') {
    en.shieldUp=data.shield===true && !en._recovery;
    en.shieldCycle=read(data.cycle,3.5);
  }
  if (!en.aggro || en.stunTimer>0 || en._recovery || en._techCooldown || en.feared) return;
  if (move.burrow && read(data.dig,1.05)>0) {
    en._burrowed=true;
    en._burrowTimer=read(data.dig,1.05);
    return;
  }
  if (!Array.isArray(data.cast) || data.cast.length!==4) return;
  const [timer,angle,distance,layer]=data.cast;
  if (!(read(timer,move.cast)>0) || !Number.isFinite(angle) || Math.abs(angle)>Math.PI ||
      !Number.isFinite(distance) || distance<0 || !layers.has(layer)) return;
  if (!move.self && distance>(move.reach || move.length || move.range)+0.01) return;
  if (move.burrow) en._burrowed=true;
  makeFieldTell(en,move,angle,distance,layer,read(timer,move.cast));
}

// 跨端只传房主生成的短编号。预警本身绝不扣血，确实出手才在下一次快照尾部确认。
// 尾行只有两列，旧端按不足八列的规则忽略。已死亡的爆傀也能确认，不必复活占位。
const rooms=new WeakMap(), serials=new WeakMap(), held=new WeakMap();
function roomFor(mp) {
  let state=rooms.get(mp);
  if (!state || state.host!==mp.hostId || state.room!==mp.roomId || state.leader!==mp.isHost) {
    state={host:mp.hostId,room:mp.roomId,leader:mp.isHost,serial:0,rev:0,
      out:[],casts:new Map(),spent:new Set(),clock:0};
    rooms.set(mp,state);
  }
  return state;
}
function drill(en) {
  return Object.hasOwn(DRILLS,en.typeId) && fieldMove(en);
}
export function fieldSerial(game,en) {
  const mp=game.multiplayer;
  if (!mp?.connected || !mp.isHost || !en._tell || !drill(en)) return 0;
  const state=roomFor(mp);
  let sign=serials.get(en._tell);
  if (sign?.state!==state) {
    sign={state,number:++state.serial};
    serials.set(en._tell,sign);
  }
  return sign.number;
}
export function releaseField(game,tell) {
  const mp=game.multiplayer;
  if (!mp?.connected || !mp.isHost) return;
  const sign=serials.get(tell);
  if (sign?.state!==roomFor(mp)) return;
  serials.delete(tell);
  const out=sign.state.out;
  if (out.length>=64) out.shift();
  out.push({number:sign.number,layer:game.activeLayer,at:Date.now()});
}
export function appendReleases(game,layer,rows) {
  const mp=game.multiplayer;
  if (!mp?.connected || !mp.isHost) return;
  const out=roomFor(mp).out;
  if (!out.length) return;
  const end=[],now=Date.now();
  for (let i=out.length-1;i>=0;i--) {
    const event=out[i];
    if (now-event.at>440) out.splice(i,1);
    else if (event.layer===layer) {
      end.push(event.number);
      out.splice(i,1);
    }
  }
  if (end.length) rows.push(['release',end]);
}

export function beginFieldSync(game,rev) {
  const mp=game.multiplayer;
  if (!mp?.connected || mp.isHost || !Number.isSafeInteger(rev) || rev<1) return null;
  const state=roomFor(mp);
  if (rev<=state.rev) return null;
  state.rev=rev;
  return state;
}

export function witnessField(state,en,serial,layer) {
  if (!state || !Number.isSafeInteger(serial) || serial<=0 || state.spent.has(serial)) return;
  const move=drill(en),parts=en._netHints?.parts;
  if (!move || parts?.length!==(move.fork ? 2 : 1)) return;
  const x=en._netTargetX,y=en._netTargetY;
  for (const p of parts) {
    if (p.shape!==move.shape || p.layer!==layer || Math.abs(p.maxTimer-move.cast)>0.011 ||
        p.radius!==(move.radius || move.range || move.length) || p.width!==(move.width || 0) ||
        Math.abs(p.halfAngle-(move.halfAngle || 0))>0.001 ||
        Math.abs(Math.hypot(x-p.x,y-p.y)-(move.fork || 0))>2) return;
  }
  const current=state.casts.get(serial);
  if (current) {
    if (current.en===en && current.layer===layer && !current.confirmed) current.rev=state.rev;
    return;
  }
  const remaining=parts[0].timer;
  if (remaining<0.09 || state.casts.size>=64) return;
  const entry={state,rev:state.rev,en,move,layer,parts,x,y,at:Date.now(),
    due:state.clock+remaining,confirmed:false};
  state.casts.set(serial,entry);
  held.set(en,entry);
}

export function confirmField(state,tuples,layer) {
  if (!state) return;
  const tail=tuples[tuples.length-1];
  if (tail?.length===2 && tail[0]==='release' && Array.isArray(tail[1]) && tail[1].length<=64) {
    for (const serial of tail[1]) {
      const entry=state.casts.get(serial);
      if (!entry || entry.layer!==layer || entry.confirmed || entry.rev!==state.rev-1) continue;
      entry.confirmed=true;
      state.spent.add(serial);
      if (state.spent.size>128) state.spent.delete(state.spent.values().next().value);
    }
  }
  for (const [serial,entry] of state.casts) {
    if (entry.layer===layer && !entry.confirmed && entry.rev<state.rev) {
      entry.cancelled=true;
      state.casts.delete(serial);
    }
  }
}
export function heldByHost(game,en) {
  const entry=held.get(en),mp=game.multiplayer;
  if (!entry || !mp?.connected || mp.isHost || roomFor(mp)!==entry.state ||
      game.activeLayer!==entry.layer) return false;
  if (entry.move.replacesShot || entry.move.replacesMelee) return entry.state.clock<entry.due+5;
  return !entry.cancelled && entry.state.clock<=entry.due+(entry.move.recovery ?? 0.2);
}

// 在本机读条结束时保存站位。迟来的确认不能把后来走入旧预警位置的玩家判为命中。
export function tickFieldWitnesses(game,dt,apply) {
  const mp=game.multiplayer;
  if (!mp?.connected || mp.isHost || !(dt>0)) return;
  const state=roomFor(mp);
  state.clock+=dt;
  if (!state.casts.size) return;
  const p=game.player,now=Date.now();
  for (const [serial,entry] of state.casts) {
    const late=state.clock-entry.due;
    if (entry.layer!==game.activeLayer || late>0.36 || now-entry.at>(entry.move.cast+0.44)*1000 ||
        game.paused || p.downed || !(p.hp>0)) {
      entry.cancelled=true;
      state.casts.delete(serial);
      continue;
    }
    if (late<-1e-7) continue;
    entry.atImpact??={x:p.x,y:p.y,invuln:p.invuln>0};
    if (!entry.confirmed) continue;
    state.casts.delete(serial);
    apply(entry);
  }
}
