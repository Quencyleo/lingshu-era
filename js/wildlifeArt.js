// 山野群兽。身体、头颈、足与尾羽按姿势独立落笔。
import { MAT, ramp } from './pixelKernel.js';
import { art, face, stroke, gem, gold, jade, ice, crystal, ink, metal, organic } from './pixelCraft.js';

// 左右朝向用同一骨架的关节坐标。解剖点随朝向变化，明暗与高光始终从画面左上投射。
const pearl = ramp('#e8e4d4'), cream = ramp('#f5dab3'), leather = ramp('#905441');
const roe = ramp('#cc8444'), plum = ramp('#753f4c'), black = ramp('#384355'), charcoal = ramp('#57505a');
const copper = ramp('#c57243'), russet = ramp('#a45133'), rust = ramp('#a83e29'), saffron = ramp('#eda847');
const teal = ramp('#329a8a'), river = ramp('#437f9f'), rose = ramp('#ef8d81'), blue = ramp('#6295c7');
const shell = ramp('#477162'), garnet = ramp('#d44236'), moss = ramp('#8dbd78');
const table = {
  spirit_stag:    [roe, cream, 16, 10, 32, 18, 21],
  armored_ox:     [black, copper, 19, 13, 36, 20, 32],
  thunder_tiger:  [pearl, ice, 17, 10, 38, 19, 33],
  azure_phoenix:  [river, pearl, 14, 9, 35, 17, 17],
  xuanwu:         [shell, teal, 19, 14, 41, 20, 40],
  mecha_qilin:    [teal, gold, 16, 11, 34, 18, 24],
  spirit_chicken: [russet, saffron, 14, 13, 40, 12, 22],
  spirit_duck:    [leather, pearl, 16, 11, 41, 14, 23],
  wild_rabbit:    [cream, pearl, 14, 12, 43, 12, 32],
  wild_boar:      [charcoal, leather, 19, 13, 38, 18, 36],
  spirit_sheep:   [pearl, charcoal, 19, 13, 36, 19, 28],
  spirit_cow:     [pearl, black, 20, 13, 35, 19, 32],
  spirit_goat:    [cream, leather, 16, 11, 34, 18, 26],
};
const cache = new Map();

function render(s, id, dir, pose, sex) {
  const [coat, trim, rw, rh, base, fwd, high] = table[id];
  const left = dir < 0, stag = id === 'spirit_stag', bull = id === 'armored_ox';
  const tiger = id === 'thunder_tiger', rabbit = id === 'wild_rabbit', boar = id === 'wild_boar';
  const turtle = id === 'xuanwu', sheep = id === 'spirit_sheep', cow = id === 'spirit_cow';
  const goat = id === 'spirit_goat', qilin = id === 'mecha_qilin', crane = id === 'azure_phoenix';
  const hen = id === 'spirit_chicken', bird = hen || id === 'spirit_duck' || crane;
  const walking = Number.isInteger(pose), step = walking ? pose % 8 : 0;
  const sleep = pose==='sleep', blink = pose==='blink';
  const alert = pose === 'alert', dip = pose === 'feed' || pose === 'peck', down = pose === 'down' || sleep;
  const peck = pose === 'peck';
  const nod = walking ? [0,1,1,0,-1,0,1,0][step] : blink ? 1 : 0;
  const bob = walking ? rabbit ? [1,2,0,-3,-4,-2,1,2][step] :
    turtle ? [0,0,-1,0,0,0,-1,0][step] : [0,-1,-2,-1,0,-1,-2,-1][step] : 0;
  const by = down ? (goat || bull || cow || crane ? 53 : 55) - rh : base + bob;
  const cx = (left ? 31 : 32) - dir * (bird ? 1 : rabbit ? 2 : 3);
  const reach = (bird ? 5 : 3) - (peck ? 0 : 1);
  const lunge = walking ? bird ? [-1,1,2,0,-1,1,2,0][step] : rabbit ? [-1,-1,0,2,3,2,0,-1][step] : nod : 0;
  const margin = bull ? 17 : crane ? 16 : stag || qilin ? 15 : bird&&!hen ? 14 : 13;
  const hx = Math.max(margin,Math.min(63-margin,
    cx + dir * (fwd + lunge + (dip ? reach : 0) - (alert ? 2 : sleep ? bird ? 8 : 4 : 0))));
  const hy = down ? (hen || tiger || crane ? 42 : 47) : dip ? (peck ? hen ? 46 : bird ? 47 : 46 : 43) :
    Math.max(rabbit?28:hen?17:goat?24:0,high + bob - (alert ? (stag || crane ? 3 : 6) : 0) + nod);
  const x = n => cx + dir * n, head = n => hx + dir * n;
  function ball(x, y, a, b, p, k, material = organic) {
    s.disc(x, y, a, b, p.dk, k, material);
    s.disc(x, y - 1, a, b - 1, p.md, k, material);
    s.disc(x - 1, y - 2, Math.max(1, a - 1), Math.max(1, b - 2), p.b, k, material);
    if (a > 3 && b > 2) {
      s.disc(x - Math.ceil(a * .32), y - Math.ceil(b * .55), Math.max(1, a * .54 | 0), Math.max(1, b * .28 | 0), p.lt, k, material);
    }
  }
  function brush(pts, w, p, part, mat = organic) {
    stroke(s, pts, p.dk, w, part, mat);
    const shift = pts.map((n,i) => n - (i % 2 ? 1 : 0));
    stroke(s, shift, p.b, Math.max(1,w-2), part, mat);
    if (w >= 4) stroke(s, shift.map(n => n - 1), p.lt, Math.max(1,w-4), part, mat);
  }
  function eye(x, y, open = true) {
    if (!open) { stroke(s, [x-2,y-1,x,y,x+2,y-1], ink.dk, 1, 44); return; }
    s.disc(x, y, 2, 3, ink.dk, 44);
    s.rect(x-1, y-1, 2, 2, tiger || qilin || turtle ? jade.lt : leather.md, 44);
    s.rect(x-1, y-2, 2, 2, '#fff6d8', 44, MAT.SPARKLE);
    if (alert || tiger || bull) stroke(s,[x-3*dir,y-4,x+2*dir,y-2],ink.dk,2,44);
  }
  function leg(fore, near) {
    // 蹄兽每四分之一周期换一条承重腿，飞禽左右交替。末端逆向退步，由实际位移抵消。
    const phase = (step+(fore&&!bird ? 2 : 0)+(near?0:4))%8;
    let offset=0, lift=0, bend=0;
    if (walking) {
      if (rabbit) {
        // 兔以前肢接地，后足从腹下收拢再蹬伸，同侧与异侧落地点略错开。
        offset=(fore?[2,1,-1,-2,1,3,2,1] : [3,4,1,-5,-6,-2,3,5])[step]+(near?0:-1);
        lift=(fore?[0,0,2,3,2,0,0,1]:[0,0,0,1,2,3,1,0])[step];
        bend=fore?1:4;
      } else {
        const length=turtle ? .55 : bird ? .74 : bull ? .73 : tiger ? 1.04 : .9;
        offset=Math.round([6,3,0,-3,-6,-5,-1,4][phase]*length);
        lift=[0,0,0,0,0,2,3,2][phase];
        bend=lift*(turtle?.5:1);
      }
    }
    const hip=x(bird ? (near?2:-2) : (fore?10:-10)+(near?2:1));
    const ax = down ? hip+dir*(fore?-3:1) : hip+dir*offset;
    const ay = down ? 57 : (bull || turtle ? 58 : 59)-lift-(near?0:1);
    const knee = Math.round(hip+dir*(offset*.4+(fore&&!bird?-1:bird?1:2)+bend));
    const kneeY = Math.floor((by+ay)/2)-(lift?2:0);
    const hock = Math.round((ax+knee)/2+dir*(bird?-3:fore?-2:-3));
    const part = near ? 4 : 2;
    const p = !near ? charcoal : bird ? (crane ? copper : saffron) : turtle ? shell :
      (bull || cow || sheep ? black : tiger ? pearl : coat);
    const w = bird ? 4 : turtle || bull ? 8 : 6;
    brush([hip,by+2,knee,kneeY,hock,ay-6,ax,ay-2],w,p,part);
    if (!bird && !turtle && !stag && near) ball(hip,by+5,rabbit?7:5,7,p,5);
    const foot = bird ? p : rabbit || tiger ? (near ? pearl : charcoal) : qilin ? gold : black;
    s.disc(ax+dir,ay-1,bird || rabbit ? 4 : 3,2,foot.dk,part);
    s.rect(ax-(left?4:1),ay-2,5,2,foot.b,part);
    if (bird) s.line(ax,ay-1,ax+6*dir,ay,foot.md,part);
    if (stag || qilin) s.rect(ax-2,ay-2,5,4,black.b,part,organic);
    if (stag && near) {
      s.rect(ax-2,ay-6,5,3,cream.b,part,organic);
      s.rect(ax-2,ay-6,2,3,cream.lt,part,organic);
    }
    if (qilin || bull) s.rect(ax-3,ay-6,6,2,gold.b,part,metal);
  }
  // 尾根和尾尖错相。鸟类分层画出背翼和长尾。
  const wag = walking ? [-2,-1,1,2,3,2,0,-2][step] : (alert ? -4 : blink ? -2 : dip ? 2 : 0);
  if (tiger) {
    const tail = [x(-9),by-4,x(-18),by-6,x(-24),by-14,x(-24),by-22+wag,x(-19),by-25+wag];
    brush(tail,5,pearl,1);
    for (const k of [8,13,19]) s.line(x(-25),by-k+wag,x(-22),by-k+wag,black.dk,2,organic,2);
    ball(x(-19),by-25+wag,3,3,black,2);
  } else if (bird || qilin) {
    for (let i = 0; i < 4; i++) {
      const p = hen ? [teal, river, black, copper][i] : [ice, teal, river, pearl][i];
      const ty = by + wag + (hen ? (sleep?-9:-12) - 4*i : crane ? (down ? 1 : 7) - 4*i : -4 - 3*i);
      brush([x(-5),by,x(-16),by-7-i,x((qilin?-25:-26)+i),ty],5,p,2+i);
    }
  } else if (rabbit || stag || sheep) {
    ball(x(-rw),by-5+wag,rabbit || stag ? 5 : 4,5,pearl,2);
  } else if (boar) {
    stroke(s,[x(-16),by-3,x(-23),by-7,x(-25),by-13+wag,x(-20),by-13+wag,x(-20),by-10+wag],leather.md,2,2);
  } else if (!turtle) {
    brush([x(-13),by-6,x(-22),by-3,x(-23),by+(down ? 4 : 9)+wag],3,coat,2);
    ball(x(-23),by+(down ? 5 : 12)+wag,3,5,trim,3);
  }
  if (!bird) leg(false,false);
  leg(true,false);
  if (!bird) leg(false,true);
  leg(true,true);
  if (crane && !down) {
    const flap = walking ? [-17,-13,-8,0,2,-2,-9,-15][step] : -7;
    face(s,[x(-3),by,x(-23),by+flap-10,x(-11),by+flap-8,x(4),by-6],blue.md,6);
  }
  ball(cx,by,rw,rh,coat,7);
  if (tiger || stag || rabbit || goat || crane) s.disc(x(3),by+Math.floor(rh*.52),rw-5,4,tiger ? pearl.md : cream.b,7,organic);
  if (cow) {
    ball(x(-9),by-4,down?6:8,down?6:8,black,7);
    ball(x(-2),by-8,5,4,black,7);
    s.disc(cx-9,by-8,6,2,pearl.lt,7,organic);
    ball(x(6),by+4,5,6,black,7);
    if (sex === 'F' && !down) ball(x(-6),by+12,6,4,rose,8);
  }
  if (stag || tiger) s.disc(cx-6,by-7,8,2,coat.hi,7,organic);
  if (tiger || boar) {
    for (let i = 0; i < 5; i++) {
      const t = -12 + i*5;
      face(s,[x(t-2),by-rh+3,x(t+2),by-rh+2,x(t+1),by-(i%2 ? 7 : 4),x(t+3),by+(i%2 ? 1 : 4),x(t-2),by-2],tiger && i < 3 ? black.md : black.dk,8,organic);
    }
    if (boar) {
      for (let i = 0; i < 6; i++) {
        const v = i*4-9;
        face(s,[x(v-4),by-11,x(v-6),by-16+i%3,x(v+6),by-10],charcoal.md,8);
        s.line(x(v-6),by-16+i%3,x(v),by-12,charcoal.lt,8);
      }
    }
  }
  if (stag) {
    s.disc(cx-8,by-7,6,2,roe.lt,7,organic);
    for (const [u,v] of [[-10,-4],[-7,1],[-4,-6],[1,-2],[6,-6],[8,2]]) {
      s.disc(x(u),by+v,2,1,cream.hi,8);
    }
  }
  if (sheep) {
    for (const [u,v,r] of [[-13,5,7],[-4,6,7],[6,6,8],[11,-4,7],[-14,-4,7],[-6,-8,8],[3,-7,8],[-6,0,6]]) ball(x(u),by+v,r,r,pearl,8);
  }
  if (bull || qilin) {
    for (let i = 3; i >= 0; i--) {
      const u = -12+i*7;
      const p = bull ? blue : teal;
      face(s,[x(u-4),by-8,x(u+3),by-12,x(u+4),by+2,x(u-2),by+8,x(u-6),by+4],p.md,9+i,metal);
      face(s,[x(u-4),by-8,x(u+3),by-12,x(u+2),by,x(u-3),by+3],p.b,9+i,metal);
      s.line(x(u-4),by-8,x(u+3),by-12,p.lt,9+i,metal,2);
      gem(s,x(u-1),by-2,2,i%2 ? gold : jade,9+i,false);
    }
  }
  if (turtle) {
    ball(cx,by-3,19,15,shell,9);
    for (const [u,v] of [[-11,0],[0,0],[11,0],[-6,-9],[6,-9]]) {
      face(s,[x(u-5),by-6+v,x(u),by-8+v,x(u+5),by-6+v,x(u+5),by+v,x(u),by+3+v,x(u-5),by+v],jade.md,10,organic);
      stroke(s,[x(u-5),by-6+v,x(u),by-8+v,x(u+5),by-6+v],gold.b,1,10);
      gem(s,x(u),by-3+v,3,teal,10,false);
    }
    brush([x(-18),by+2,cx,by+7,x(17),by+3],5,gold,12);
    for (const i of [-8,1,8]) gem(s,x(i),by-18+Math.abs(i*.5|0),5,ice,14,false);
  }

  // 进食时颈部前伸，飞禽振翼与脚步错相。
  if (bird) {
    const neck = hen ? saffron : crane ? pearl : teal;
    brush([x(6),by-3,x(10),Math.round((hy+by)/2),hx,hy],crane ? 8 : 13,neck,16);
    if (!hen && !crane) {
      s.disc(x(11),by-4,6,3,pearl.b,16);
      s.disc(x(11),by-7,6,3,teal.b,16);
    }
    if (crane && !down) {
      const lift = walking ? [17,13,7,-4,-9,-3,4,13][step] : 9;
      const end = Math.min(by - lift, 37);
      for (let i = 0; i < 6; i++) {
        const p = [blue, river, river, ice, pearl, pearl][i];
        const tip = x(-26+2*i), ty = end + 11 - 5*i;
        face(s,[x(8),by-6,tip,ty,x(-19),ty+6,x(-1),by+6],p.md,18+i);
        stroke(s,[tip,ty,x(-8),ty+3,x(6),by-5],p.lt,2,18+i);
      }
    } else {
      ball(x(-5),by-1,10,7,hen ? copper : river,18);
      for (let i = 0; i < 3; i++) {
        const x1 = x(-14+i*4);
        stroke(s,[x1,by+2,x1+dir*3,by+3,x1+dir*6,by-1],hen ? cream.b : ice.b,2,18);
      }
    }
    if (hen) {
      for (let k = 0; k < 3; k++) ball(head(k * 4 - 5),hy-7-(k%2)*2,3,sex === 'M' ? 6 : 4,garnet,20);
      ball(head(3),hy+(peck?5:8),3,4,garnet,21);
    } else if (crane) {
      brush([head(-2),hy-4,head(-10),hy-8,head(-14),hy-6],4,teal,20);
      ball(head(0),hy-6,4,3,garnet,21);
    }
    ball(hx,hy,hen ? 8 : 7,8,neck,22);
    const tip = head(hen ? 12 : crane ? 13 : 11);
    face(s,[head(5),hy,tip,hy+3,head(6),hy+5],saffron.md,23);
    stroke(s,[head(5),hy,tip,hy+2],saffron.lt,2,23);
    if (crane) s.line(head(-6),hy,head(4),hy+2,ink.md,22,organic,2);
    eye(head(2),hy-1,!down&&!blink);
    return;
  }
  if (rabbit) {
    const lean = alert ? -1 : dip || sleep ? -11 : walking ? [-5,-4,-6,-10,-13,-10,-7,-5][step] : -6;
    for (let i = 0; i < 2; i++) {
      const u = -5+i*8;
      const base = [head(u),hy-4], mid = [head(u+lean),hy-16+i*2], top = [head(u+lean-2),hy-23+i*2];
      brush([...base,...mid,...top],7,cream,18+i);
      stroke(s,[...base,...mid,...top],rose.b,3,18+i);
    }
  } else if (!turtle) {
    const y1 = Math.round((hy + by) / 2);
    brush([x(8),by,x(12),y1,hx,hy],stag || goat ? 11 : 14,coat,16);
    if (stag || goat) stroke(s,[x(12),by+2,x(15),y1+2,hx,hy+4],cream.lt,3,17);
    if (tiger) {
      ball(head(5),hy-7,4,4,black,19);
      ball(head(-6),hy-7,5,5,black,19);
      s.disc(head(-6),hy-7,3,3,plum.b,19);
    } else {
      const earP = sheep ? black : coat;
      for (const side of [-1,1]) {
        const t = head(side*9 - 1), y = hy - (alert || boar ? 13 : 9);
        face(s,[head(-4),hy-1,t,y,head(side*5),hy-10,head(3),hy-2],earP.md,17);
        s.line(t,y,head(side*2),hy-5,rose.b,17,organic,2);
      }
    }
    if (stag || qilin) {
      for (let n = 0; n < 2; n++) {
        const base = n ? -2 : 4, sway = n ? -1 : 1;
        const z = Math.max(5,hy-(n ? 18 : 15));
        const antler = [head(base),hy-5,head(base+sway*4),hy-11,head(base+sway*6),z];
        brush(antler,4,n ? gold : copper,18);
        stroke(s,[head(base+sway*4),hy-11,head(base+sway*8),z+5,head(base+sway*8),z+2],gold.lt,2,18);
        if (qilin) gem(s,head(base+sway*6),z+1,2,jade,18,false);
      }
    }
    if (goat || bull || cow) {
      for (const i of [1,-1]) {
        const end = head(i*(bull ? 12 : 8) - (goat ? 5 : 0)), y = hy - (goat ? 20 : bull ? 17 : 13);
        brush([head(i*4),hy-5,head(i*9-2),hy-11,end,y], bull ? 6 : 4,bull ? gold : cream,20);
      }
    }
    if (goat && !down) face(s,[head(3),hy+3,head(6),Math.min(hy+19,55),hx,hy+6],cream.md,22);
    if (stag || qilin || cow) {
      stroke(s,[x(10),by-9,x(15),by-3,x(17),by],qilin ? gold.b : teal.b,3,20);
      if(stag) s.disc(x(17),by,4,5,teal.md,20,organic);
      gem(s,x(17),by,3,qilin ? jade : gold,20,false);
    }
  }
  if (tiger) {
    s.line(cx-12,by-7,cx-6,by-9,pearl.hi,8,organic,2);
    s.line(cx-6,by-9,cx+2,by-9,pearl.lt,8,organic,2);
  }
  const p = sheep ? black : tiger || rabbit ? pearl : coat;
  const size = tiger || bull || cow || boar || rabbit ? 9 : 7;
  ball(hx,hy,size,turtle ? 7 : size,p,24);
  if (cow) {
    ball(head(-4),hy-4,5,6,black,24);
    s.rect(head(0)-1,hy-6,3,10,cream.lt,24);
  }
  if (sheep) {
    ball(head(-4),hy-7,5,4,pearl,25);
    ball(head(1),hy-6,5,4,pearl,25);
  }
  if (tiger) {
    for (const n of [-6,-2,2]) {
      stroke(s,[head(n-1),hy-8,head(n),hy-(n===-2 ? 2 : 4)],black.dk,2,25);
    }
    stroke(s,[head(-8),hy-1,head(-3),hy+2,head(-9),hy+3],black.dk,2,25);
  }
  if (bull || qilin) {
    face(s,[head(-9),hy-8,head(3),hy-7,head(6),hy-4,head(-4),hy-1],gold.md,26,metal);
    gem(s,head(-3),hy-5,3,jade,27,false);
  }
  const nose = boar || cow ? rose : bull || sheep ? charcoal : tiger || rabbit ? cream : trim;
  const ny = hy + (rabbit || tiger ? 5 : 4);
  ball(head(5),ny,boar || cow ? 6 : 5,4,nose,29);
  if (boar || cow) {
    for (const d of [4,8]) s.rect(head(d)-1,ny-1,2,3,plum.dk,29);
  } else {
    ball(head(9),ny-1,2,2,rabbit ? rose : black,30);
  }
  if (boar) {
    face(s,[head(-3),hy+5,head(1),hy+9,head(5),hy+6,head(4),hy,head(1),hy+4],cream.hi,31);
    s.line(head(-3),hy+5,head(1),hy+8,cream.md,31);
  }
  if (tiger || rabbit) {
    for (let k = 0; k < 2; k++) s.line(head(-1),hy+4+k*2,head(-8),hy+5+k*4,cream.hi,31);
  }
  eye(head(tiger ? 3 : 1),hy-2,!down&&!blink);
}

export function animalFrame(id, dir = 1, pose = 'idle', sex = 'F') {
  if (!Object.hasOwn(table, id)) return null;
  const form = id === 'spirit_chicken' || id === 'spirit_cow' ? sex : '';
  const key = [id,dir,pose,form].join('/');
  let img = cache.get(key);
  if (!img) {
    img = art(64,64,s => render(s,id,dir,pose,form),'character');
    if (cache.size >= 396) cache.delete(cache.keys().next().value);
    cache.set(key,img);
  }
  return img;
}

// 以触地形状刻印：偶蹄、掌垫、双兔足、爪与蹼。只转动接触区，泥边受光始终朝左上。
const printForms = {
  spirit_stag:'hoof', armored_ox:'hoof', spirit_cow:'hoof', spirit_goat:'hoof', spirit_sheep:'hoof',
  wild_boar:'hoof', thunder_tiger:'pad', xuanwu:'pad', wild_rabbit:'hop', spirit_chicken:'claw', spirit_duck:'web',
};
const compass=['e','se','s','sw','w','nw','n','ne'];
const soil=ramp('#8b7055',{warm:'#f3dca1',cool:'#362531',contrast:1.5});
function carvePrint(s,kind,angle) {
  const cos=Math.cos(angle), sin=Math.sin(angle);
  const mark=new Uint8Array(32*32);
  function press(u,v,rx,ry,tilt=0) {
    const c=Math.cos(tilt), t=Math.sin(tilt);
    for(let y=2;y<30;y++) for(let x=2;x<30;x++) {
      const a=(x-15.5)*sin-(y-15.5)*cos-u;
      const b=-(x-15.5)*cos-(y-15.5)*sin-v;
      if (((a*c+b*t)/rx)**2+((b*c-a*t)/ry)**2<=1) mark[x+y*32]=1;
    }
  }
  if (kind==='hoof') {
    for (const side of [-1,1]) {
      press(side*5,-2,3.9,8.2,-side*.21);
      press(side*6,9,2.3,2.5);
    }
  } else if (kind==='pad') {
    for(const side of [-1,1]) {
      press(side*4,-8,3,4,-side*.3);
      press(side*10,-3,2.6,3.3,-side*.4);
      press(side*4,7,5,4,side*.3);
    }
    press(0,4,5,5);
  } else if (kind==='hop') {
    for (const side of [-1,1]) press(side*6,-4,3.5,7.6,side*.23);
    press(3,7,3,3);
    press(-3,10,3,3);
  } else {
    press(0,-4,1.9,9);
    press(0,6,1.8,5);
    for (const side of [-1,1]) {
      press(side*5,-2,1.9,7.9,side*.73);
      if(kind==='web') press(side*3,-2,4.2,7.5,side*.64);
    }
  }
  for(let i=0;i<mark.length;i++) if(mark[i]) {
    const c=!mark[i-1] || !mark[i-32] ? soil.lt : !mark[i+1] || !mark[i+32] ? soil.dk :
      !mark[i-2] || !mark[i-64] ? soil.b : soil.md;
    s.px(i%32,i>>5,c,1,organic);
  }
}

const spoor = new WeakMap();
const noPrints=Object.freeze([]);
// 掌印取自实走路程，与模拟、奖励及存档隔离。镜头外的小段脚印仍可供循迹。
export function recentPrints(game,time,lowFx=false) {
  const track=game.ui?._trackedSpecies;
  if (game.activeLayer!=='surface' || (lowFx && !track) || !Number.isFinite(time)) {
    spoor.delete(game);
    return noPrints;
  }
  let state=spoor.get(game);
  if (!state || state.world!==game.worlds?.surface || time<state.time) {
    state={world:game.worlds?.surface,time:-Infinity,targets:new WeakMap(),marks:[]};
    spoor.set(game,state);
  }
  if (time-state.time<.075) return state.marks;
  const marks=state.marks;
  state.time=time;
  let first=0;
  while(first<marks.length && time-marks[first].born>6) first++;
  if(first) marks.splice(0,first);
  for(const b of game.beasts || []) {
    if (!b || !Object.hasOwn(printForms,b.speciesId) || b.tamed || b.away || b.onExpedition ||
        b.dead || b.knockedOut || !(b.hp>0) || !Number.isFinite(b.x) || !Number.isFinite(b.y) ||
        (lowFx && b.speciesId!==track)) continue;
    const prev=state.targets.get(b);
    const dx=b.x-prev?.x,dy=b.y-prev?.y,len=Math.hypot(dx,dy);
    if (!prev || time-prev.time>.45 || len>44) {
      state.targets.set(b,{x:b.x,y:b.y,time,side:1,dist:0});
      continue;
    }
    prev.time=time;
    if (len<.05) continue;
    const span=track===b.speciesId?19:25;
    prev.dist+=len;
    if (prev.dist>=span) {
      const a=prev.dist-span;
      prev.dist=a%span;
      const turn=(8+Math.round(Math.atan2(dy,dx)*4/Math.PI))%8;
      const x=Math.round(b.x-(dx*a+dy*prev.side*3)/len);
      const y=Math.round(b.y+9-(dy*a-dx*prev.side*3)/len);
      marks.push({x,y,born:time,key:'trace_'+printForms[b.speciesId]+'_'+compass[turn],species:b.speciesId});
      prev.side*=-1;
    }
    prev.x=b.x; prev.y=b.y;
  }
  if (marks.length>72) marks.splice(0,marks.length-72);
  return marks;
}

export function registerWildlifeArt(bank) {
  if (!bank.units) return;
  bank.beasts ??= {};
  if (bank.items) {
    for(const kind of new Set(Object.values(printForms))) {
      compass.forEach((direction,i)=>{
        bank.items['trace_'+kind+'_'+direction]=art(32,32,s=>carvePrint(s,kind,i*Math.PI/4),'icon32');
      });
    }
  }
  if (bank.items) bank.items.trail_print = art(32,32,s => {
    for (const [x,y,r] of [[6,13,3],[12,7,4],[21,7,4],[26,14,3],[11,23,5],[20,23,5],[16,20,6]]) {
      s.disc(x,y,r,r+1,leather.dk,1,organic);
      s.disc(x,y-1,r-1,r,gold.b,1,organic);
      s.disc(x-1,y-2,r-2,r-2,cream.hi,1,organic);
    }
  }, 'icon32');
  for (const id of Object.keys(table)) {
    bank.units[id] = bank.beasts[id] = animalFrame(id);
    if (globalThis.__LINGSHU_PIXEL_INSPECT__) {
      for (const side of [-1,1]) for (const sex of id==='spirit_cow'||id==='spirit_chicken'?['F','M']:['F']) {
        const prefix='gait_'+id+'_'+(side<0?'w':'e')+sex+'_';
        for(const pose of [0,1,2,3,4,5,6,7,'blink','sleep','feed','peck','alert','down']) {
          bank.beasts[prefix+pose]=animalFrame(id,side,pose,sex);
        }
      }
    }
  }
}

// 步相取自画面上的实际路程，客机插值和坐骑同样适用。动作状态不改写存档。
const steps = new WeakMap();
export function animalLift(b) {
  return steps.get(b)?.lift || 0;
}
export function animalPose(b, time, position = b) {
  const { x, y } = position;
  let track = steps.get(b);
  if (!track || time < track.time) {
    track = { x, y, time, dist: 0, lastMove: -1, dir: b.vx < 0 ? -1 : 1, seed: ((x + y * .7) % 18) * .35 };
    steps.set(b,track);
  }
  const diff = x-track.x;
  const length = Math.hypot(diff,y-track.y);
  const rabbit=b.speciesId==='wild_rabbit', hen=b.speciesId==='spirit_chicken',
    duck=b.speciesId==='spirit_duck', crane=b.speciesId==='azure_phoenix', turtle=b.speciesId==='xuanwu';
  if (time-track.time > .5 || length>=64) {
    track.dist=0;
    track.lastMove=-Infinity;
  } else if (length>.01) {
    if (Math.abs(diff)>.03 && Math.abs(diff)>length*.12) track.dir=Math.sign(diff);
    track.lastMove=time;
    const pace=(rabbit?18:hen?10:duck?12:turtle?11:crane?27:16)*(b.ageStage==='juvenile' ? .72 : 1);
    const dash=b.fleeTimer>0 || b.panicked || b._ecoState==='charging' || position!==b;
    track.dist=(track.dist+length/(pace*(dash?1.55:1)))%1;
  }
  track.x=x; track.y=y; track.time=time; track.lift=0;
  const active=time-track.lastMove<.105;
  const t=time+track.seed;
  const state=b.tamed ? b._pastureAction : b.fleeTimer>0 || b.panicked ? 'flee' :
    b.eatTimer>0 ? 'feed' : b._ecoState||b._pastureAction;
  let pose='idle';
  if (b.knockedOut) pose='down';
  else if (!active && (state==='charge_windup' || state==='alert' || state==='watch')) {
    if (Number.isFinite(b.facing) && Math.abs(Math.cos(b.facing))>.15) track.dir=Math.sign(Math.cos(b.facing));
    pose=state==='charge_windup'?'feed':'alert';
  } else if (active && !(b.eatTimer>0)) {
    pose=Math.floor(track.dist*8);
    if (rabbit) track.lift=[0,0,-1,-4,-5,-3,-1,0][pose];
  } else if (state==='sleep') pose='sleep';
  else if (b.eatTimer>0 || state==='graze' || state==='feed' || state==='sniff') {
    pose=Math.sin(t*(hen || duck ? 9 : 5.4))>0?'feed':'peck';
  } else if (crane) pose=Math.floor(t*12)&7;
  else if (Math.sin(t*1.7)>.985) pose='blink';
  else if (Math.sin(t*1.24)>.87) pose='alert';
  return animalFrame(b.speciesId, track.dir, pose, b.sex);
}
