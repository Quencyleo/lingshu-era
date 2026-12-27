// 封锁战线。战略层只保存返航结算，不写入战场临时状态或远端快照。
export const FRONTS = Object.freeze({
  mirror:{name:'曜镜台',icon:'mirror',color:'#f8d57b',garrison:140,offset:[398,-161],
    hazard:'外环震荡 · 贴近内圈避开',aid:'定期回盾',area:'asteroid_belt',mode:'drill',
    project:'聚光井',supply:'深层采矿',cost:{void_crystal:1,spirit_stone:4,battery:2},
    effect:'第五层多采 1 虚空晶 · 过载清弹半径 +245'},
  forge:{name:'铸星坞',icon:'forge',color:'#6adbbe',garrison:340,offset:[442,195],
    hazard:'放出补给蜂 · 拦下红色蜂艇',aid:'派出维修蜂',area:'derelict_graveyard',mode:'tow',
    project:'修造线',supply:'重舱打捞',cost:{servo_motor:2,alloy_plate:3,mech_core:1},
    effect:'拖舱耐撞 +1、多收 1 高容蓄电池 · 接管更快'},
  lance:{name:'折跃枪阵',icon:'lance',color:'#b9b3ff',garrison:590,offset:[490,-80],
    hazard:'锁定后侧闪红线',aid:'反击母舰',area:'trade_starport',mode:'escort',
    project:'标定塔',supply:'驳船护航',cost:{chip:2,battery:2,copper:6},
    effect:'护航酬金 +120 · 主武每六击追加贯星弹'},
  watch:{name:'三关会战',icon:'siege',color:'#ff9f94',garrison:1240,
    hazard:'击落红色攻城梭 · 守住至少一站',aid:'三站联防'},
});
export const GATES = ['mirror','forge','lance'];
const courses = [...GATES,'watch'];
const safeCount = n => Number.isSafeInteger(n) && n > 0 ? Math.min(n,99999) : 0;
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const guest = sb => sb.coop && !sb.coop.isRunHost;
const eligible = (record,id) => GATES.includes(id) || (id==='watch' && GATES.every(k=>record[k]?.online));
export function packPosts(source) {
  const posts={};
  for (const id of courses) {
    const rec=source?.[id];
    const wins=eligible(posts,id)?safeCount(rec?.wins):0;
    const owned=id!=='watch' && wins>0 && rec?.owned===true;
    posts[id]={wins,owned,online:owned && rec?.online===true};
  }
  posts.route=eligible(posts,source?.route)?source.route:GATES[0];
  return posts;
}

export function selectPost(st,id) {
  if (!eligible(st.posts,id)) return {ok:false,reason:'locked'};
  st.posts.route=id;
  return {ok:true,route:id};
}

export function postQuote(st,id,fac) {
  const post=st.posts[id], def=FRONTS[id];
  if (!GATES.includes(id)) return {reason:'not_a_station'};
  const cost={...def.cost};
  // 远射摧毁不用等下一轮刷新，可以在母港补造外壳，也可以复战尝试接管。
  if (!post.owned) {
    cost.alloy_plate=(cost.alloy_plate||0)+5;
    cost.iron=8;
  }
  const yard=st.orbitalStarportLevel>=1 || fac?.sites?.some(t=>t.kind==='surface_shipyard' && t.powered);
  const reason=post.online?'online':!post.wins?'hostile':!yard?'no_yard':
    !st.fieldOps?.[def.mode]?.cleared?'no_supply':null;
  return {cost,reason,rebuild:!post.owned};
}

export function frontPlan(st) {
  const id=st.posts.route, def=FRONTS[id];
  const level=Math.min(3,st.posts[id].wins);
  return {id,name:'封锁线 · '+def.name,garrison:def.garrison+level*120,level};
}

export function onlineSupport(st) {
  return Object.fromEntries(GATES.map(k=>[k,!!st.posts?.[k]?.online]));
}

// 最早交点。销毁、受击反馈只在选定目标后执行，快弹不因掉帧越过小目标。
export function impactTime(p,target,radius) {
  const x=p.prevX??p.x,y=p.prevY??p.y,dx=p.x-x,dy=p.y-y;
  const ox=target.x-x,oy=target.y-y, r=radius+(p.r||0);
  if (Math.abs(ox)>r+Math.abs(dx) || Math.abs(oy)>r+Math.abs(dy)) return Infinity;
  const a=dx*dx+dy*dy,c=ox*ox+oy*oy-r*r;
  if (c<=0) return 0;
  const dot=dx*ox+dy*oy;
  if (a<=0 || dot<=0) return Infinity;
  const det=dot*dot-a*c;
  if (det<0) return Infinity;
  const t=c/(dot+Math.sqrt(det));
  return t<=1?t:Infinity;
}
export function firstCollision(p,targets,radius) {
  let best=Infinity, hit=null;
  for (const t of targets) {
    if (t.hp<=0 || p.pierced?.has(t)) continue;
    const time=impactTime(p,t,radius??t.radius??t.r);
    if (time<best) { hit=t; best=time; }
  }
  return hit;
}

const foothold = (id,x,y,owned) => {
  const hp=id==='mirror'?1540:id==='forge'?1810:2200;
  return {id,x,y,hp,maxHp:hp,status:owned?'friendly':'hostile',cooldown:id==='forge'?0.95:2.4,
    angle:0,flash:0,ray:0,wave:0,hit:false};
};
export function enterFront(sb,st) {
  const plan=frontPlan(st), f=sb.flagship, boss=sb.boss;
  const front=sb.front={id:plan.id,level:plan.level,stations:[],pods:[],time:0,
    siegeCd:2.2,wave:0,approach:false,capturing:false,progress:0,settled:false};
  if (front.id==='watch') {
    for (const [i,id] of GATES.entries()) {
      const post=foothold(id,f.x+[120,375,117][i],f.y+[-247,0,247][i],true);
      post.hp=post.maxHp=3;
      front.stations.push(post);
    }
    boss.wormholeCd=6;
  } else {
    const [dx,dy]=FRONTS[front.id].offset;
    front.stations.push(foothold(front.id,f.x+dx,f.y+dy,st.posts[front.id].owned));
  }
  const factor=front.id==='watch'?2.65+front.level*0.15:1+front.level*0.13;
  boss.maxHp=boss.hp=Math.round(boss.maxHp*factor);
  boss.maxShield=boss.shield=Math.round(boss.maxShield*factor);
  for (const sp of boss.spires) sp.maxHp=sp.hp=Math.round(sp.maxHp*Math.sqrt(factor));
  boss.name=FRONTS[front.id].name+' · '+(front.id==='watch'?'破关舰':'封锁泰坦');
}

export function hostilePost(sb) {
  const post=sb.front?.stations[0];
  return post?.status==='hostile'?post:null;
}
const captureRange = 110;
function notice(sb,post,text,col='#8df8e5') {
  sb.floats?.push({x:post.x,y:post.y-73,text,col,life:1.2,maxLife:1.2});
}
function canPilot(sb) {
  return sb?.active && !sb.victorySeq && !sb.defeatSeq && !guest(sb) && sb.flagship.hp>0;
}
export function controlPost(game) {
  const sb=game?.spaceBattle;
  if (!canPilot(sb) || (game.isHost===false && !game.multiplayer?.connected)) return false;
  const post=hostilePost(sb), front=sb.front;
  if (!post) return false;
  if (distance(post,sb.flagship)>captureRange) {
    front.approach=!front.approach;
    return true;
  }
  front.approach=false;
  if (front.capturing) return false;
  front.capturing=true;
  front.progress=0;
  notice(sb,post,'圈内留守 · 移出中止');
  return true;
}

export function guideToPost(sb,manual) {
  const front=sb.front;
  if (!front?.approach) return null;
  const post=hostilePost(sb),f=sb.flagship;
  if (manual || !post || !canPilot(sb)) { front.approach=false; return null; }
  const d=distance(post,f);
  if (d<=captureRange-33) {
    front.approach=false;
    f.vx=f.vy=0;
    notice(sb,post,'按 C 接管');
    return null;
  }
  return {x:(post.x-f.x)/d,y:(post.y-f.y)/d};
}

function resolvePost(sb,post,captured) {
  const front=sb.front, boss=sb.boss;
  front.approach=front.capturing=false;
  front.progress=0;
  post.status=captured?'friendly':'ruin';
  post.hp=captured?post.maxHp:0;
  post.cooldown=0.3;
  post.ray=post.wave=0;
  front.pods=[];
  boss.shield=0;
  boss.shieldBrokenTimer=12;
  notice(sb,post,captured?'接管 · '+FRONTS[post.id].aid:'摧毁 · 已破盾',captured?'#8df8e5':'#f8cd82');
}
export function lockCore(sb,damage) {
  const post=hostilePost(sb);
  if (!post) return damage;
  // 不锁死盾，允许提前拆炮台、压低舰体。敌站仍在时必须断开供能。
  const floor=Math.ceil(sb.boss.maxHp*0.28);
  return Math.min(damage,Math.max(0,sb.boss.hp-floor));
}

// 只有主动瞄准的旗舰、僚舰炮手可以拆站，自动武器和追踪弹不会误毁接管目标。
export function aimsAtPost(sb,tx,ty) {
  const post=hostilePost(sb);
  return !!post && !sb.front.capturing && Math.hypot(tx-post.x,ty-post.y)<=83;
}
export function aimedPod(sb,tx=sb.mouseWorldX,ty=sb.mouseWorldY) {
  let best=null, range=54;
  for (const p of sb.front?.pods || []) {
    if (p.kind==='medic' || !(p.hp>0)) continue;
    const d=Math.hypot(tx-p.x,ty-p.y);
    if (d<range) { best=p; range=d; }
  }
  return best;
}
export function frontTarget(sb,tx,ty) {
  if (!sb.front) return 'boss';
  if (aimedPod(sb,tx,ty)) return 'intercept';
  return aimsAtPost(sb,tx,ty)?'post':'boss';
}
function strikePod(sb,p,damage) {
  p.hp=Math.max(0,p.hp-damage);
  if (!p.hp && p.kind!=='snare') notice(sb,p,'截获','#f9dc91');
}
export function strikePost(sb,shot) {
  if (!sb.front || guest(sb) || shot.fromRemoteCoop || !(shot.dmg>0)) return false;
  const post=hostilePost(sb);
  let victim=post && shot.postAim && !sb.front.capturing && impactTime(shot,post,46)<Infinity?post:null;
  let best=victim?impactTime(shot,post,46):Infinity;
  for (const p of sb.front.pods) {
    if (p.kind==='medic' || p.hp<=0) continue;
    const t=impactTime(shot,p,p.kind==='siege'?26:p.kind==='snare'?23:19);
    if (t<best) { victim=p; best=t; }
  }
  if (!victim) return false;
  if (victim!==post) strikePod(sb,victim,shot.dmg);
  else {
    post.hp=Math.max(0,post.hp-shot.dmg);
    post.flash=0.12;
    if (post.hp===0) resolvePost(sb,post,false);
  }
  return true;
}

export function remotePostFire(sb,kind,x,y,tx,ty,dmg) {
  if (!sb.coop?.isRunHost || !sb.front || !['post','intercept'].includes(kind)) return false;
  if (Math.hypot(x-tx,y-ty)>1460) return true;
  // 客机只上报瞄准点。房主用自己的站点、攻城梭和接管状态复核。
  strikePost(sb,{prevX:x,prevY:y,x:tx,y:ty,r:8,postAim:kind==='post' && aimsAtPost(sb,tx,ty),dmg});
  return true;
}
const pulse = (sb,p,col,radius) => {
  sb.shockwaves?.push({x:p.x,y:p.y,r:10,r0:10,r1:radius,col,life:0.35,maxLife:0.35,width:3});
};

function stationAction(sb,post,dt,hurt,fire) {
  const f=sb.flagship,boss=sb.boss, front=sb.front;
  const friendly=post.status==='friendly';
  post.flash=Math.max(0,post.flash-dt);
  post.ray=Math.max(0,post.ray-dt);
  if (!friendly && post.id==='mirror' && post.wave>0) {
    const d=distance(post,f);
    post.wave+=dt*312;
    if (!post.hit && Math.abs(d-post.wave)<36) {
      post.hit=true;
      hurt(205);
    }
    if (post.wave>825) post.wave=0;
  }
  post.cooldown-=dt;
  if (post.cooldown>0) return;
  if (post.id==='mirror') {
    if (friendly) {
      f.shield=Math.min(f.maxShield,f.shield+Math.ceil(f.maxShield*0.12));
      pulse(sb,f,'#64f0cd',128);
    } else {
      boss.shield=Math.min(boss.maxShield,boss.shield+Math.ceil(boss.maxShield*0.22));
      post.wave=152;
      post.hit=false;
    }
    post.cooldown=5;
  } else if (post.id==='forge') {
    if (front.pods.length<12) {
      front.pods.push({kind:friendly?'medic':'drone',x:post.x,y:post.y,hp:140,angle:0});
    }
    post.cooldown=friendly?5.8:2.55;
  } else if (friendly) {
    post.angle=Math.atan2(boss.y-post.y,boss.x-post.x);
    post.ray=0.34;
    post.cooldown=4.8;
    fire(560);
  } else {
    post.ray=0.26;
    post.cooldown=4.1;
    const dx=f.x-post.x, dy=f.y-post.y;
    const c=Math.cos(post.angle),s=Math.sin(post.angle);
    if (dx*c+dy*s>0 && Math.abs(dx*s-dy*c)<=28+f.radius) hurt(315);
  }
}

// 复战时敌舰在旗舰侧翼投下锁舰雷。躲开能避险，转火拆雷会反击母舰。
export const snareRadius=232;
export const snareDuration=3.2;
export const snareHull=level=>240+level*48;
function deploySnare(sb,index) {
  const f=sb.flagship, angle=(index%2?-1:1)*(1.06+(index%3)*.54);
  const width=sb.viewportW || 1280, height=sb.viewportH || 720;
  let pick, best=Infinity;
  for (let i=0;i<10;i++) {
    const a=angle+(i%2?-1:1)*Math.ceil(i/2)*Math.PI*.2;
    const x=Math.max(58,Math.min(3342,f.x+160*Math.cos(a)));
    const y=Math.max(58,Math.min(2142,f.y+160*Math.sin(a)));
    const sx=x-(sb.camera?.x??f.x)+width/2, sy=y-(sb.camera?.y??f.y)+height/2;
    let score=i;
    if (sx<50 || sx>width-50 || sy<52 || sy>height-74) score+=100;
    if (sy<190 && Math.abs(sx-width/2)<340 || sx<320 && sy<240 ||
      sy>height-175 && (Math.abs(sx-width/2)<310 || sx>width-192)) score+=50;
    if (sb.front.stations.some(p=>p.hp>0 && Math.hypot(p.x-x,p.y-y)<136) ||
      Math.hypot(sb.boss.x-x,sb.boss.y-y)<160) score+=30;
    if (Math.hypot(f.x-x,f.y-y)<120) score+=25;
    if (score<best) { pick={x,y}; best=score; }
    if (best===i) break;
  }
  return pick;
}
function updateSnares(sb,dt,hurt,fire) {
  const front=sb.front, f=sb.flagship;
  if (!front.level || hostilePost(sb)) return;
  const i=front.pods.findIndex(p=>p.kind==='snare');
  if (i<0) {
    front.snareCd=(front.snareCd??4)-dt;
    if (front.snareCd>0 || front.pods.length>=11 || !(sb.boss.hp>0)) return;
    const seq=front.snareCount||0;
    const {x,y}=deploySnare(sb,seq);
    front.pods.push({kind:'snare',x,y,angle:0,hp:snareHull(front.level),eta:snareDuration});
    front.snareCount=seq+1;
    front.snareCd=5.7-front.level*.65;
    return;
  }
  const p=front.pods[i];
  p.eta-=dt;
  if (p.hp>0 && p.eta>1e-7) return;
  front.pods.splice(i,1);
  if (p.hp<=0) {
    pulse(sb,p,'#74efd5',snareRadius);
    notice(sb,p,'拆雷 · 反击回盾');
    f.shield=Math.min(f.maxShield,f.shield+Math.ceil(f.maxShield*.16));
    f.shieldFlash=.55;
    fire(620+front.level*165);
    return;
  }
  p.hp=0;
  p.eta=0;
  pulse(sb,p,'#fb755f',snareRadius);
  if (distance(p,f)>snareRadius || f.invuln>0) {
    notice(sb,p,'避开锁舰雷','#8ae8fc');
    return;
  }
  const boss=sb.boss;
  boss.shield=Math.min(boss.maxShield,boss.shield+Math.ceil(boss.maxShield*.14));
  notice(sb,p,'锁舰雷爆发 · 敌舰回盾','#ff9071');
  hurt(220+Math.ceil(f.maxShield*.45));
}

function updatePods(sb,dt) {
  const front=sb.front,boss=sb.boss;
  if (front.id==='watch') {
    front.siegeCd-=dt;
    if (front.siegeCd<=0 && front.pods.length<9) {
      const live=front.stations.filter(p=>p.hp>0);
      if (!live.length) return;
      const dest=live[(front.wave*2)%live.length];
      const n=boss.phase>=2 && live.length>1?2:1;
      for (let i=0;i<n;i++) {
        const target=i?live[(front.wave*2+1)%live.length]:dest;
        front.pods.push({kind:'siege',x:boss.x-105,y:boss.y+(i?104:-104),hp:260+front.level*24,
          target:front.stations.indexOf(target),angle:Math.PI});
      }
      front.wave++;
      front.siegeCd=boss.phase===3?3.7:4.95;
    }
  }
  for (let i=front.pods.length-1;i>=0;i--) {
    const p=front.pods[i],siege=p.kind==='siege',heal=p.kind==='medic';
    if (p.kind==='snare') continue;
    const target=siege?front.stations[p.target]:heal?sb.flagship:boss;
    if (p.hp<=0 || target.hp<=0) {front.pods.splice(i,1);continue;}
    p.angle=Math.atan2(target.y-p.y,target.x-p.x);
    const step=dt*(siege?126:heal?310:178);
    if (distance(p,target)>step+(siege?43:heal?23:61)) {
      p.x+=Math.cos(p.angle)*step;
      p.y+=Math.sin(p.angle)*step;
      continue;
    }
    front.pods.splice(i,1);
    if (siege) {
      target.hp--;
      target.flash=0.24;
      if (!target.hp) {
        target.status='ruin';
        notice(sb,target,'离线 · 返航修复','#fe967e');
      }
      pulse(sb,target,'#f97e81',102);
    } else {
      target.hp=Math.min(target.maxHp,target.hp+Math.round(target.maxHp*(heal?0.07:0.045)));
      if (!heal) target.shield=Math.min(target.maxShield,target.shield+255);
      pulse(sb,target,heal?'#77ffd8':'#ff7d88',110);
    }
  }
}

export function tickFront(sb,dt,hurt,fire) {
  const front=sb.front;
  if (!front || !canPilot(sb) || !(dt>0)) return;
  front.time+=dt;
  const post=hostilePost(sb);
  if (post && front.capturing) {
    if (distance(post,sb.flagship)>captureRange) {
      front.capturing=false;
      front.progress=0;
      notice(sb,post,'离开内圈 · 接管中止','#f8d691');
    } else {
      front.progress+=dt/(sb.postSupport?.forge?1.6:2.5);
      if (front.progress>=1) resolvePost(sb,post,true);
    }
  }
  for (const p of front.stations) {
    if (p.status==='ruin') continue;
    if (p.id==='lance' && p.status==='hostile' && p.cooldown>1.1) {
      p.angle=Math.atan2(sb.flagship.y-p.y,sb.flagship.x-p.x);
    }
    stationAction(sb,p,dt,hurt,fire);
    if (!canPilot(sb)) return;
  }
  updatePods(sb,dt);
  updateSnares(sb,dt,hurt,fire);
  return front.id==='watch' && front.stations.every(p=>!p.hp)?'overrun':null;
}

export function statusLine(sb) {
  const front=sb.front;
  if (!front) return '';
  const snare=front.pods.find(p=>p.kind==='snare' && p.hp>0);
  if (snare) return '锁舰雷 · 离开红圈或击破反攻回盾';
  if (front.id==='watch') {
    const active=front.stations.filter(p=>p.hp>0).length;
    const approaching=front.pods.filter(p=>p.kind==='siege').length;
    return '守住至少一站 · 在线 '+active+'/3 · '+(approaching?'拦截攻城梭 ×'+approaching:
      '来袭 '+Math.ceil(Math.max(0,front.siegeCd))+' 秒');
  }
  const p=front.stations[0], def=FRONTS[p.id];
  if (p.status==='friendly') return '友站'+def.aid+' · 集火泰坦';
  if (p.status==='ruin') return '敌站摧毁 · 胜后可重建或复战接管';
  if (front.capturing) return '接管 '+Math.floor(front.progress*100)+'% · 守住内圈';
  if (guest(sb)) return '瞄准敌站可拆除 · 统帅可近身接管';
  if (front.approach) return '驶向'+def.name+' · '+def.hazard;
  if (distance(sb.flagship,p)<=captureRange) return '按 C 接管 · 留在圈内'+(sb.postSupport?.forge?' 1.6':' 2.5')+' 秒';
  if (sb.boss.hp<=sb.boss.maxHp*0.29) return '核心锁定 · 先拆站或按 C 前往接管';
  return '瞄准拆站 · C 驶近接管 · '+def.hazard;
}

export function frontVictory(sb,remote) {
  const f=sb.front;
  if (!f) return true;
  if (f.settled || !f.stations.length || hostilePost(sb)) return false;
  if (f.id==='watch' && !f.stations.some(p=>p.hp>0)) return false;
  if (guest(sb)) return !!remote?.battleId && remote.battleId===sb.coop.battleId && f.synced && sb.boss.hp<=0;
  return !!sb.victorySeq && sb.boss.hp<=0;
}

export function bookVictory(st,sb) {
  const front=sb.front;
  if (!front || front.settled) return null;
  front.settled=true;
  const id=front.id, r=st.posts[id], owned=front.stations.filter(p=>p.status==='friendly').length;
  const authorized=eligible(st.posts,id);
  const first=authorized && r.wins===0;
  const secured=r.owned;
  if (authorized) r.wins++;
  if (id!=='watch' && owned) r.owned=true;
  const summary=id==='watch'?'守住 '+owned+'/3 站':
    secured?'据点稳固':owned?'据点已接管 · 可投产':'已夺回航道 · 可复战接管或重建';
  return {first,owned,summary,
    multiplier:id==='watch'?(first?1.2+0.4*owned:0.35+0.13*owned):first?1:0.26};
}

// 沿用既有 5Hz 舰队快照，数据有边界。被动端不推进敌站节拍，不直接改本地星港记录。
const states=['hostile','friendly','ruin'];
const podKinds=['medic','drone','siege','snare'];
const round=n=>Math.round(100*n)/100;
export function packFront(front) {
  if (!front) return undefined;
  return [courses.indexOf(front.id),front.level,round(front.time),round(front.siegeCd),front.wave,front.capturing?1:0,round(front.progress),
    front.stations.map(p=>[Math.round(p.x),Math.round(p.y),p.hp,states.indexOf(p.status),round(p.cooldown),
      round(p.angle),round(p.ray),Math.round(p.wave),p.hit?1:0]),
    front.pods.slice(0,12).map(p=>[podKinds.indexOf(p.kind),Math.round(p.x),Math.round(p.y),p.hp,p.target??0,round(p.angle),
      ...(p.kind==='snare'?[round(p.eta)]:[])])];
}
export function frontRoute(name) {
  return courses.find(k=>name==='封锁线 · '+FRONTS[k].name);
}
export function syncFront(sb,row) {
  if (!guest(sb) || !Array.isArray(row)) return false;
  const [idx,level,time,siegeCd,wave,capturing,progress,stations,pods]=row;
  const id=courses[idx];
  if (!Number.isInteger(idx) || !id || !Number.isInteger(level) || level<0 || level>3 ||
      frontRoute(sb.coop.targetName)!==id ||
      !Array.isArray(stations) || stations.length!==(id==='watch'?3:1) || !Array.isArray(pods) || pods.length>12 ||
      !row.slice(0,7).every(Number.isFinite)) return false;
  const f={id,level,time,siegeCd,wave,capturing:!!capturing,progress,approach:false,stations:[],pods:[],settled:false,synced:true};
  for (const [i,data] of stations.entries()) {
    if (!Array.isArray(data) || data.length!==9 || !data.every(Number.isFinite)) return false;
    const [x,y,hp,state,cooldown,angle,ray,r,hit]=data;
    const p=foothold(id==='watch'?GATES[i]:id,x,y,false);
    if (id==='watch') p.maxHp=3;
    if (!states[state] || x<0 || x>3400 || y<0 || y>2200 || hp<0 || hp>p.maxHp) return false;
    f.stations.push({...p,hp,status:states[state],cooldown,angle,ray,wave:r,hit:!!hit});
  }
  for (const data of pods) {
    if (!Array.isArray(data) || !data.every(Number.isFinite)) return false;
    const [kind,x,y,hp,target,angle,eta]=data;
    const name=podKinds[kind], snare=name==='snare';
    if (!name || data.length!==(snare?7:6) || !Number.isInteger(target) || !f.stations[target] ||
      x<0 || x>3400 || y<0 || y>2200 || hp<0) return false;
    if (snare && (!level || eta<0 || eta>snareDuration || hp>snareHull(level) ||
      f.pods.some(p=>p.kind==='snare'))) return false;
    f.pods.push({kind:name,x,y,hp,target,angle,...(snare?{eta}:{})});
  }
  sb.front=f;
  sb.boss.name=FRONTS[id].name+' · '+(id==='watch'?'破关舰':'封锁泰坦');
  return true;
}

// 肉身阵法只依靠掌门自身。法剑可截弹，右键穿敌把剩余剑全部引向目标。
export function cutThrough(sb,x0,y0,damageEnemy,damageCore) {
  const f=sb.flagship;
  const chord={prevX:x0,prevY:y0,x:f.x,y:f.y,r:28};
  let hits=0;
  for (let i=sb.enemies.length-1;i>=0;i--) {
    const en=sb.enemies[i];
    if (impactTime(chord,en,en.radius)===Infinity) continue;
    damageEnemy(en,Math.round(sb.dmgScale*185));
    hits++;
  }
  if (sb.boss.hp>0 && !sb.boss.hiddenByZone && impactTime(chord,sb.boss,sb.boss.radius)<Infinity) {
    damageCore(Math.round(sb.dmgScale*230));
    hits++;
  }
  if (strikePost(sb,{...chord,dmg:360})) hits++;
  if (hits) {
    f.dashCd*=0.54;
    notice(sb,f,'穿击 · 回气','#93fff5');
    if (f.swordGuard) discharge(sb,true);
  }
  return hits;
}

function sendShard(sb,x,y,angle,damage,homing,postAim=false,mark=null) {
  const speed=homing?780:1120;
  sb.projectiles.push({team:'ally',kind:'sky_shard',fromFlagship:true,postAim,mark,
    x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,angle,homing,spd:speed,
    dmg:Math.round(damage),life:homing?2.9:1.32,col:'#8df6db',r:7});
}
export function fireBlades(sb,damage,postAim) {
  const f=sb.flagship,a=f.angle,cos=Math.cos(a),sin=Math.sin(a);
  const cursor={x:sb.mouseWorldX,y:sb.mouseWorldY};
  const range=Math.max(80,distance(f,cursor));
  // 只追踪准星点中的舰体。失锁后直行，不转向无关目标，更不会误拆前哨。
  const mark=postAim?null:aimedPod(sb) || sb.enemies.find(en=>en.hp>0 && distance(en,cursor)<en.radius+22);
  const combo=f.shotCounter%3===0;
  // 交替从两侧出剑，第三拍将双剑收束至准星。
  const sides=combo?[-1,1]:[f.shotCounter%2?1:-1];
  for(const side of sides) {
    const shift=side*(combo?32:13);
    sendShard(sb,f.x-sin*shift,f.y+cos*shift,a-Math.atan2(shift,range),damage*2.02,false,postAim,mark);
  }
  f.fireCd*=combo?1.28:1;
}

export function beginGuard(sb) {
  const f=sb.flagship;
  const duration=sb.doctrine==='carrier_swarm'?9:6.5;
  f.swordGuard={time:duration,duration,count:6,angle:0};
  notice(sb,f,'六剑护体 · 穿敌齐发');
}
function discharge(sb,full) {
  const f=sb.flagship,g=f.swordGuard;
  for(let i=0;i<g.count;i++) {
    const a=g.angle+Math.PI*2*i/g.count;
    sendShard(sb,f.x+Math.cos(a)*63,f.y+Math.sin(a)*63,a, sb.dmgScale*(full?179:102),true);
  }
  f.swordGuard=null;
}

export function tickGuard(sb,dt) {
  const f=sb.flagship,g=f.swordGuard;
  if (!g) return;
  g.time-=dt;
  g.angle+=dt*3;
  if (g.time<=0) return discharge(sb,false);
  for(let i=sb.projectiles.length-1;i>=0;i--) {
    const p=sb.projectiles[i];
    if (p.team!=='enemy' || distance(p,f)>80) continue;
    sb.projectiles.splice(i,1);
    pulse(sb,p,'#a2fff6',36);
    sendShard(sb,p.x,p.y,Math.atan2(-p.vy,-p.vx),(g.duration>7?168:119)*sb.dmgScale,true);
    if (--g.count<=0) { f.swordGuard=null; break; }
  }
}
