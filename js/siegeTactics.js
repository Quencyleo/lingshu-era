// The operation clock belongs to this particular battle. Nothing here runs in
// a reclaimed town, on another layer, or in the out-of-world assault mode.
import { TILE_SIZE } from './config.js';
import { isTileBlocked } from './world.js';
import { hasSimulationAuthority } from './coreRegistry.js';

export const FRONT = Object.freeze({
  qingyun: {
    cue:'潮头推向西岸，沿桥边避浪', impact:'退潮', art:'water', damage:0, pause:2.2, wind:1.7,
    merit:'放总管一条生路', prize:['artisan_aged_wine',1],
    guards:[[30,8],[22,9],[26,18],[20,19],[32,18],[25,8],[33,14]], lord:[33,9],
  },
  xuantian: {
    cue:'剑痕交错，离开剑路', impact:'飞剑穿阵', art:'blade', damage:19, pause:2.6, wind:1.6,
    merit:'避过全部剑痕', prize:['scroll_sword_rain',1],
    guards:[[21,8],[22,21],[26,14],[23,9],[24,20],[31,14],[33,17]], lord:[30,14],
  },
  mojia: {
    cue:'绕开雷链，逆接可反震守卫', impact:'雷链', art:'volt', damage:17, pause:2, wind:1.55,
    merit:'保留并逆接三塔', prize:['servo_motor',3],
    guards:[[20,12],[21,17],[25,15],[31,14],[32,16],[29,14],[27,18]], lord:[33,15],
  },
  chiyan: {
    cue:'喷口交替，守炉时换边', impact:'铁水迸溅', art:'fire', damage:21, pause:1.9, wind:1.75,
    merit:'进炉后不离圈', prize:['siege_kit',3],
    guards:[[25,10],[25,19],[28,15],[29,14],[31,16],[26,15],[33,15]], lord:[32,15],
  },
  baigu: {
    cue:'踩亮外灯破木栅，内灯截断血祭', impact:'魂火回流', art:'soul', damage:0, pause:2.9, wind:2.5,
    merit:'先燃双灯再斩尸皇', prize:['pill_foundation',1],
    guards:[[21,6],[22,23],[25,6],[25,23],[31,14],[28,14],[33,16]], lord:[35,15],
  },
  cybertianting: {
    cue:'引星矛打中岸锚，或诱击守军', impact:'星矛坠击', art:'orbit', damage:24, pause:2.25, wind:1.8,
    merit:'星路不失步', prize:['rocket_module',1],
    guards:[[22,7],[24,22],[31,14],[34,16],[27,12],[27,17],[32,14]], lord:[34,15],
  },
});
const whole=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const upright=a=>a&&a.hp>0&&!a.dead&&!a.downed;
const cell=(n)=>Math.floor(n/TILE_SIZE);
const key=(x,y)=>44*y+x;
const strike=.65;
const site=(p,x,y)=>cell(p.x)===x && cell(p.y)===y;
const isTower=building=>building?.hostile && building.hp>0 &&
  ['arrow_turret','tesla_turret','spirit_pillar'].includes(building.id);

export function prepare(s) {
  s.bypass=0;
  s.battle={turn:0, phase:'rest', time:1.2, pattern:0, x:0, y:0, missed:false,
    rewired:0, ward:0, support:'', silence:0, interrupted:false, seen:false, lastHit:-1};
}

export function guardPosition(s,unit,i) {
  const def=FRONT[s.id];
  return unit.isBoss ? def.lord : def.guards[i%def.guards.length];
}

// The catacomb flank opens by standing inside a chant. At the star fort
// the opposite applies: draw the next beam onto the dock and get clear.
const posts={
  baigu:[[16,6,0],[16,23,1]],
  cybertianting:[[15,8,0],[15,21,1]],
};
export function sidePosts(world) {
  const s=world?.operation;
  if(!s || !posts[s.id] || world.victoryClaimed) return [];
  return posts[s.id].filter(([,y,i])=> {
    if((s.bits|s.bypass)&(1<<i)) return false;
    return s.id==='baigu' ? !!world.tiles[y][18].building?.hostile : !world.tiles[y][16].isEnergyBridge;
  });
}
export function underBeam(b,x,y) {
  return Math.hypot(b.x-x,b.y-y)<=1.45;
}
const inHalf=(b,x,y)=>b.pattern===0?x<30:b.pattern===1?x>=30:b.pattern===2?y<15:y>=15;

// Draw and hit-test the very same cells, including stepped diagonals and shelter
// behind solid objects. Odd and even volleys use distinct approach lanes.
export function strikeCells(world) {
  const s=world?.operation,b=s?.battle;
  if (!b || b.phase==='rest' || world.victoryClaimed) return [];
  if (b.cells) return b.cells;
  const cells=[],seen=new Set();
  const add=(x,y)=>{
    if (x<1 || x>42 || y<1 || y>28 || seen.has(key(x,y)) || isTileBlocked(world,x,y)) return;
    cells.push([x,y]);seen.add(key(x,y));
  };
  const line=(x,y,u,v)=>{
    const n=Math.max(Math.abs(u-x),Math.abs(v-y));
    for(let i=0;i<=n;i++) add(Math.round(x+(u-x)*i/n),Math.round(y+(v-y)*i/n));
  };
  const disk=(cx,cy,r)=>{
    for(let y=-3;y<=3;y++) for(let x=-3;x<=3;x++) if(x*x+y*y<=r*r) add(cx+x,cy+y);
  };
  switch (s.id) {
    case 'qingyun': {
      const y=b.pattern===0?10:19;
      line(12,y,21,y);
      line(14,y+(b.turn%2?1:-1),20,y+(b.turn%2?1:-1));
      if (b.pattern===1) line(24,14,32,14);
      break;
    }
    case 'xuantian': {
      const y=b.pattern===0?8:21;
      line(12,y,25,y);
      // Leaving the arrow towers standing exposes an additional crossing cut.
      if (!(s.bits&2)) line(21,y,32,29-y);
      line(22,29-y,33,y);
      break;
    }
    case 'mojia': {
      const y=[6,14,22][b.pattern];
      line(11,y,19,y<15?12:17);
      if(b.pattern!==1) line(12,y,11,14);
      else line(8,14,14,14);
      break;
    }
    case 'chiyan':
      if (b.pattern===4 || b.pattern===5) {
        const y=b.pattern===4?9:20;
        line(11,y,22,y);line(15,y===9?10:19,21,y===9?10:19);
      } else {
        for(let x=28;x<=32;x++) for(let y=13;y<=17;y++) {
          if(inHalf(b,x,y)) add(x,y);
        }
      }
      break;
    case 'baigu':
      disk(23,b.pattern?23:6,2);
      for(const [x,y,side] of sidePosts(world)) if(side===b.pattern) disk(x,y,1.45);
      break;
    case 'cybertianting': disk(b.x,b.y,2.4);break;
  }
  b.mask=null;
  b.cells=cells;
  return cells;
}

function contains(cells,actor) {
  return upright(actor) && cells.some(([x,y])=>site(actor,x,y));
}
function friends(game) {
  const actors=game.multiplayer?.connected ? Object.values(game.multiplayer.remotePlayersById||{}).filter(p=>p?.layer==='siege') : [];
  return [game.player,...actors].filter(upright);
}
const units=game=>(game.enemies?.siege||[]).filter(upright);
function stagger(en,secs) {
  en.stunTimer=Math.max(en.stunTimer||0,en.isBoss?secs*.45:secs);
  en.vulnerableTimer=Math.max(en.vulnerableTimer||0,secs*1.45);
}
function nudge(world,p) {
  const y=cell(p.y);
  for(let i=0;i<2;i++) {
    const x=cell(p.x)-1;
    if(x<1 || isTileBlocked(world,x,y)) break;
    p.x=(x+.5)*TILE_SIZE;
  }
}
const flash=(game,p,text,color)=>game.spawnFloat?.(p.x,p.y-34,text,color);
function localImpact(game,world,cells) {
  const s=world.operation,b=s.battle,d=FRONT[s.id],p=game.player;
  if (s.id==='baigu' || !contains(cells,p) || p.invuln>0) return;
  if (b.interrupted) {flash(game,p,'舟盾','#94ffe5');return;}
  if (s.id==='qingyun') {
    nudge(world,p);
    flash(game,p,d.impact,'#80dbf7');
  } else game.damagePlayer?.(d.damage,{source:{name:d.impact,typeId:'siege_hazard'}});
}

function fire(game,world) {
  const s=world.operation,b=s.battle,d=FRONT[s.id];
  const cells=strikeCells(world);
  const actors=friends(game);
  const exposed=actors.some(a=>contains(cells,a) && (s.id==='baigu' || !(a.invuln>0)));
  for(const [x,y,i] of sidePosts(world)) {
    const succeeds=s.id==='baigu' ? b.pattern===i && actors.some(a=>Math.hypot(cell(a.x)-x,cell(a.y)-y)<=1.45)
      : underBeam(b,x,y);
    if(succeeds) s.bypass|=1<<i;
  }
  if(s.id==='baigu') {
    const guards=units(game);
    if(exposed) {
      for(const en of guards) stagger(en,1.25);
      game.spawnFloat?.(23.5*TILE_SIZE,(b.pattern?23:6)*TILE_SIZE,'截魂 · 守军失神','#87e9d2');
    } else {
      let healed=0;
      for(const en of guards) {
        const n=Math.min(en.maxHp-en.hp,Math.ceil(en.maxHp*(en.isBoss ? .035 : .1)));
        if(n>0) {en.hp+=n; healed+=n;}
      }
      if(healed) game.spawnFloat?.(23.5*TILE_SIZE,(b.pattern?23:6)*TILE_SIZE,'血祭回元 +'+healed,'#e7a4f2');
    }
  } else {
    if (exposed && b.ward>0) {b.interrupted=true;b.ward--;}
    if (s.id==='xuantian' && exposed && !b.interrupted) b.missed=true;
    if (s.id==='cybertianting' || s.id==='qingyun') {
      for(const en of units(game)) if(contains(cells,en)) {
        if(s.id==='qingyun') nudge(world,en);
        else {stagger(en,2.4);flash(game,en,'破阵','#ffe8ac');}
      }
    }
    localImpact(game,world,cells);
  }
  for(let i=0;i<cells.length;i+=4) {
    const [x,y]=cells[i];
    game.spawnParticles?.((x+.5)*TILE_SIZE,(y+.5)*TILE_SIZE,'#ffc697',3);
  }
  if(exposed) game.audio?.play?.(d.damage?'hit':'gong');
}

const done=(s,b)=>{
  switch(s.id) {
    case 'qingyun': return s.bits===7;
    case 'xuantian': return !!s.bits && s.lordDown;
    case 'mojia': return (s.bits&7)===7 || !!(s.bits&(1<<b.pattern));
    case 'chiyan': return s.hold>=6 || b.pattern>=4 && !!(s.bits&(1<<(b.pattern-4)));
    case 'baigu': return s.bits===3 || !!(s.bits&(1<<b.pattern));
    case 'cybertianting': return s.bits===7 && s.lordDown;
    default:return true;
  }
};
function arm(game,world) {
  const s=world.operation,b=s.battle;
  b.turn=(b.turn%999999)+1;
  b.interrupted=false;
  b.cells=null;
  const side=(b.turn-1)&1;
  const open=n=>(s.bits&(1<<n))===0;
  switch(s.id) {
    case 'qingyun': b.pattern=s.bits===3?1:0;break;
    case 'xuantian': b.pattern=s.bits===1?side:s.bits===2?1-side:side;break;
    case 'mojia': b.pattern=[0,1,2].map(i=>(i+b.turn-1)%3).find(open)??0;break;
    case 'chiyan': b.pattern=s.bits===3?b.turn%4:4+(open(side)?side:1-side);break;
    case 'baigu': b.pattern=open(side)?side:1-side;break;
    case 'cybertianting': {
      const team=friends(game);
      const target=team[(b.turn-1)%team.length];
      if(!target) {b.time=.6;return;}
      b.x=cell(target.x); b.y=cell(target.y);
      break;
    }
  }
  if(done(s,b)) {b.time=1.4;return;}
  b.phase='warning';
  b.time=FRONT[s.id].wind;
}
function rest(b,time) {
  b.time=time;
  b.phase='rest';
  b.cells=null;
}
export function tick(game,world,dt) {
  const s=world?.operation,b=s?.battle;
  if (!b || world.victoryClaimed || !hasSimulationAuthority(game) || !(dt>0) || !Number.isFinite(dt)) return;
  const def=FRONT[s.id];
  if(b.silence>0) b.silence=Math.max(0,b.silence-dt);
  if (s.id==='qingyun' && s.lordDown || s.id==='baigu' && s.lordDown && s.bits!==3) b.missed=true;
  if (b.phase==='warning' && done(s,b)) {rest(b,.72);return;}
  b.time-=dt;
  if(b.time>0) return;
  // At most one phase per update. Never skip the telegraph after a pause.
  if(b.phase==='rest') arm(game,world);
  else if(b.phase==='warning') {
    b.phase='impact';b.time=strike;
    fire(game,world);
  } else rest(b,def.pause);
}

export function reverseTower(game,world,index) {
  const b=world.operation?.battle;
  if(!b || !hasSimulationAuthority(game) || world.victoryClaimed || world.operation.id!=='mojia' || !whole(index,0,2)) return;
  const [x,y]=[[12,6],[11,14],[12,22]][index];
  const tower=world.tiles[y][x].building;
  if(!tower?.hostile || tower.hp<=0 || b.rewired&(1<<index)) return;
  b.rewired|=1<<index;
  if(b.phase==='warning' && b.pattern===index) rest(b,1.3);
  for(const en of units(game)) {
    if(Math.hypot(cell(en.x)-x,cell(en.y)-y)>12) continue;
    stagger(en,2.6);
    flash(game,en,'反震','#a5edf0');
  }
}
export function merit(s) {
  if(!s.battle || s.battle.missed) return false;
  return s.id!=='mojia' || s.battle.rewired===7;
}
export function snapshot(s) {
  const b=s.battle;
  if(!b) return null;
  return [b.turn,['rest','warning','impact'].indexOf(b.phase),Math.max(0,Math.round(b.time*100)),b.pattern,b.x,b.y,
    b.missed?1:0,b.rewired,b.ward,b.support,b.interrupted?1:0,Math.ceil(b.silence*100)];
}
export function mirror(game,world,data) {
  const s=world.operation,b=s?.battle;
  if(!b || hasSimulationAuthority(game) || world.victoryClaimed || game.activeLayer!=='siege' ||
      game.worlds?.siege!==world || !Array.isArray(data) || (data.length!==11 && data.length!==12)) return;
  const [turn,phase,ticks,pattern,x,y,lost,rewired,ward,support,interrupted,mute=0]=data;
  const limit=s.id==='chiyan'?5:s.id==='mojia'?2:s.id==='cybertianting'?0:1;
  if (!whole(turn,0,999999) || !whole(phase,0,2) || !whole(ticks,0,400) || !whole(pattern,0,limit) ||
      !whole(x,0,43) || !whole(y,0,29) || !whole(rewired,0,7) || !whole(ward,0,2) ||
      !whole(lost,0,1) || !whole(interrupted,0,1) || !whole(mute,0,support==='mojia'?1800:0) ||
      typeof support!=='string' || support && !Object.hasOwn(FRONT,support)) return;
  const same=b.seen && turn===b.turn && pattern===b.pattern && x===b.x && y===b.y;
  const hit=same && b.phase==='warning' && phase===2 && b.lastHit!==turn;
  Object.assign(b,{turn,phase:['rest','warning','impact'][phase],time:ticks*.01,pattern,x,y,missed:lost===1,rewired,
    ward,support,silence:mute*.01,interrupted:interrupted===1,seen:true,cells:null});
  // Towers fire locally, so mid-battle joins must observe the remaining outage.
  if(b.silence>0) for(const slot of s.defenses) {
    const tower=world.tiles[Math.floor(slot/44)]?.[slot%44]?.building;
    if(isTower(tower)) tower.cd=Math.max(b.silence,tower.cd||0);
  }
  // A peer resolves one ordinary local hit only for a telegraph they saw.
  if(hit) {
    b.lastHit=turn;
    localImpact(game,world,strikeCells(world));
  }
}

// A single reserve deployment per assault, paid for by a finished levy in
// another city. An absent target leaves the reserve untouched.
export function support(game,world,id,markDirty) {
  const b=world?.operation?.battle;
  if(!b || b.support || !hasSimulationAuthority(game) || world.victoryClaimed || !upright(game.player)) return false;
  const defenses=[];
  for(const row of world.tiles) for(const t of row) if(t.building?.hostile && t.building.hp>0) defenses.push(t);
  const en=units(game);
  switch(id) {
    case 'qingyun': b.ward=2;break;
    case 'xuantian': {
      const chief=en.find(p=>p.isBoss);
      if(!chief) return false;
      chief.hp=Math.max(1,Math.ceil(chief.hp*.85));
      stagger(chief,4);
      flash(game,chief,'剑卫破甲','#b8ebff');
      break;
    }
    case 'mojia': {
      const towers=defenses.filter(t=>isTower(t.building));
      if(!towers.length) return false;
      b.silence=18;
      for(const t of towers) t.building.cd=Math.max(b.silence,t.building.cd || 0);
      break;
    }
    case 'chiyan': {
      const gates=defenses.filter(t=>t.building.id==='fortress_gate');
      if(!gates.length) return false;
      const dist=t=>Math.hypot(cell(game.player.x)-t.x,cell(game.player.y)-t.y);
      const focus=gates.sort((a,b)=>dist(a)-dist(b))[0];
      for(const t of gates) if(t.x===focus.x && Math.abs(focus.y-t.y)<=2) {
        t.building.hp=Math.max(1,Math.ceil(t.building.hp*.2));
        markDirty(world,t);
        game.spawnParticles?.((t.x+.5)*TILE_SIZE,(t.y+.5)*TILE_SIZE,'#ff9e59',18);
      }
      break;
    }
    case 'baigu': {
      const troops=[game.player,...(game.disciples||[]).filter(d=>d?._siegeDeployed && d.layer==='siege')];
      const hurt=troops.filter(p=>upright(p)&&p.hp<p.maxHp);
      if(!hurt.length) return false;
      for(const p of hurt) {
        const amount=Math.min(p.maxHp-p.hp,Math.ceil(.3*p.maxHp));
        p.hp+=amount;
        flash(game,p,'回春 +'+amount,'#9bebb2');
      }
      break;
    }
    case 'cybertianting':
      if(!en.length) return false;
      for (const e of en) stagger(e,3);
      break;
    default:return false;
  }
  b.support=id;
  return true;
}
