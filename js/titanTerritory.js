// 地表巨兽只在领地内接战。地形招式和常规招式互斥，共用脚下的预警判定。
const CHASE = 480;
const LEASH = 640;

export function titanIsFighting(en, target) {
  if (!target || !en?.isColossalTitan || en.hp <= 0 || en.withdrawn) return false;
  const d = Math.hypot(target.x - en.x, target.y - en.y);
  return d <= LEASH && (d <= CHASE || en.territoryAlert || en._netHints?.parts?.length > 0);
}

export function terrainMoveActive(en) {
  return en.chargeState === 'windup' || en.chargeState === 'charging'
    || en.terrainStrike?.timer > 0 || en.pendingImpacts?.length > 0 || en.terrainRecover > 0;
}

export function patternActive(en) {
  const st = en.bossPattern;
  return !!(st?.activeMove || st?.telegraph || st?.echoSlam || st?.barrageWavesLeft > 0
    || st?.staggerTimer > 0 || st?.invulnTimer > 0 || en.stunTimer > 0);
}

export function restTitan(en, seconds) {
  en.chargeState = 'idle';
  en.chargeTimer = 0;
  en.terrainStrike = null;
  en.terrainRecover = seconds;
  en.chargeCd = Math.max(en.chargeCd || 0, 3.8);
  en.atkCd = Math.max(en.atkCd || 0, 0.45);
  if (en.bossPattern) en.bossPattern.cooldown = Math.max(en.bossPattern.cooldown || 0, 0.65);
}

// 目标退出交战区或回到城镇时，巨兽沿来路回巢，不会一路追着路人打进街市。
export function defendTerritory(en, player, dt, sheltered) {
  const dx = (en.homeX ?? en.x) - en.x, dy = (en.homeY ?? en.y) - en.y;
  const home = Math.hypot(dx,dy);
  const gap = Math.hypot(en.x - player.x, en.y - player.y);
  const returning = en.withdrawn && home > 16;
  const active = !sheltered && !returning && home < LEASH
    && gap <= (en.territoryAlert || terrainMoveActive(en) ? LEASH : CHASE);
  en.territoryAlert = active;
  en.withdrawn = !active && (sheltered || home > 16);
  if (active) return true;
  if (en.aggro || terrainMoveActive(en) || patternActive(en)) {
    restTitan(en,0);
    if (en.pendingImpacts) en.pendingImpacts.length = 0;
    const st = en.bossPattern;
    if (st) Object.assign(st,{activeMove:null,telegraph:null,echoSlam:null,barrageWavesLeft:0,state:'idle'});
  }
  en.aggro = false;
  en.vx = en.vy = en.kbVx = en.kbVy = 0;
  if (home > 1) {
    const r = Math.min(home, 130*dt) / home;
    en.x += dx*r;
    en.y += dy*r;
    en.facing = Math.atan2(dy,dx);
  }
  return false;
}

export function chargeSpeed(en) {
  return (en.canCrossWater ? 350 : 380) * (en.phase >= 2 ? 1.15 : 1);
}

export function chargeDuration(en) { return en.phase >= 2 ? 1.3 : 1.15; }

// 第三式因地而异。巨猿砸前扇，玄鲸掀空心潮，熔像封住两条交叉的路。
export function armTerrainStrike(en, player, def) {
  const base = {x:en.x,y:en.y,angle:Math.atan2(player.y-en.y,player.x-en.x)};
  const duration = en.phase >= 2 ? 0.92 : 1.18;
  let label, parts;
  if (def.leavesLava) {
    label = '地核十字';
    parts = [base.angle,base.angle+Math.PI/2].map(angle=>({
      shape:'rail',angle,length:552,width:78,x:base.x-276*Math.cos(angle),y:base.y-276*Math.sin(angle),
    }));
  } else if (def.canCrossWater) {
    label = '回身入潮眼';
    parts = [{...base,shape:'ring',radius:265,innerRadius:96}];
  } else {
    label = '裂地重捶';
    parts = [{...base,shape:'cone',range:250,halfAngle:1.08}];
  }
  en.facing = base.angle;
  en.terrainStrike = {parts,label,timer:duration,maxTimer:duration};
  return label;
}

// 预警从同一计时器生成，避免停帧、切层、打断后仍显示或二次结算。
export function titanWarnings(en) {
  if (!en.isColossalTitan || en.hp <= 0) return [];
  const out = [];
  function add(part,timer,maxTimer,label) {
    if (!(timer > 0)) return;
    const hint = {...part,id:'titan_'+en.id+'_'+out.length,bossId:en.id,layer:'surface',
      timer,maxTimer,label,progress:Math.max(0,1-timer/maxTimer),visualOnly:true,isWarningOnly:true,
      element:en.typeId==='titan_sea_leviathan'?'ice':'fire',color:en.titanDef?.accent};
    if (part.shape==='rail') Object.assign(hint,{x1:part.x,y1:part.y,
      x2:part.x+part.length*Math.cos(part.angle), y2:part.y+part.length*Math.sin(part.angle)});
    out.push(hint);
  }
  if (en.chargeState==='windup') {
    add({x:en.x,y:en.y,shape:'rail',angle:en.chargeAngle,length:chargeSpeed(en)*chargeDuration(en),width:132},
      en.chargeTimer,en.chargeMax || 1.25,'避开冲锋');
  }
  const strike = en.terrainStrike;
  if (strike) for (const part of strike.parts) add(part,strike.timer,strike.maxTimer,strike.label);
  for (const imp of en.pendingImpacts || []) {
    add({shape:'circle',x:imp.x,y:imp.y,radius:imp.radius},imp.timer,imp.maxTimer || 2,imp.label);
  }
  return out;
}
