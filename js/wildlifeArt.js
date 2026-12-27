// 山野群兽。身体、头颈、足与尾羽按姿势独立落笔。
import { MAT, ramp } from './pixelKernel.js';
import { art, face, stroke, gem, gold, jade, ice, crystal, ink, metal, organic, noiseSource, box, timber, stone } from './pixelCraft.js';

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
const lilac=ramp('#9882c0'), cobalt=ramp('#45619c'), glacier=ramp('#8abac9');
const coatVariants={
  spirit_chicken:[black,gold], spirit_duck:[plum,cream],
  wild_rabbit:[cobalt,pearl], wild_boar:[river,ice],
  spirit_sheep:[glacier,ice], spirit_cow:[cream,russet], spirit_goat:[teal,black],
};

function render(s, id, dir, pose, sex, rare) {
  const [,,rw,rh,base,fwd,high]=table[id];
  const [coat,trim]=rare ? coatVariants[id] : table[id];
  const spot=rare ? russet : black;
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
      (bull || cow || sheep ? cow ? spot : black : tiger ? pearl : coat);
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
      const p = hen ? (rare ? [saffron,black,jade,gold] : [teal,river,black,copper])[i] :
        (rare ? [plum,lilac,copper,cream] : [ice,teal,river,pearl])[i];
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
    ball(x(-9),by-4,down?6:8,down?6:8,spot,7);
    ball(x(-2),by-8,5,4,spot,7);
    s.disc(cx-9,by-8,6,2,pearl.lt,7,organic);
    ball(x(6),by+4,5,6,spot,7);
    if (rare) {
      for (const [u,v] of [[-3,-1],[-1,-4],[3,-2],[3,2],[-1,3]]) {
        s.disc(x(u-9),by+v-3,2,2,cream.hi,7,organic);
      }
      ball(x(-9),by-3,2,2,gold,7);
      s.disc(x(13),by+4,3,3,spot.md,7,organic);
    }
    if (sex === 'F' && !down) ball(x(-6),by+12,6,4,rose,8);
  }
  if (rare && rabbit) {
    ball(x(-6),by-3,6,6,gold,7);
    s.disc(x(-4),by-5,5,5,coat.b,7,organic);
    for (const n of [-12,0,3]) s.rect(x(n),by+2+n%4,2,2,ice.hi,7,organic);
  }
  if (rare && goat) {
    for (let u=-13;u<=(down ? -6 : 5);u+=5) {
      face(s,[x(u),by-8,x(u+5),by-6,x(u+3),by+2,x(u+2),by],ice.b,7,organic);
      stroke(s,[x(u),by-9,x(u+3),by-8,x(u+2),by-2],pearl.hi,1,7,organic);
    }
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
        if (rare) {
          face(s,[x(v+4),by-6,x(v-7),by-20+i%3,x(v+1),by-16,x(v+5),by-11],glacier.b,9,organic);
          stroke(s,[x(v-7),by-20+i%3,x(v+1),by-16,x(v+3),by-12],ice.hi,2,9,organic);
        }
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
    for (const [u,v,r] of [[-13,5,7],[-4,6,7],[6,6,8],[11,-4,7],[-14,-4,7],[-6,-8,8],[3,-7,8],[-6,0,6]]) {
      ball(x(u),by+v,r,r,coat,8);
      if (rare) {
        stroke(s,[x(u+3),by+v+1,x(u),by+v-3,x(u-4),by+v-1,x(u-1),by+v+2],ice.hi,2,8,organic);
      }
    }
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
    const neck = hen ? rare ? gold : saffron : crane ? pearl : rare ? russet : teal;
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
      ball(x(-5),by-1,10,7,rare ? hen ? teal : lilac : hen ? copper : river,18);
      if (rare) {
        for (let k=0;k<3;k++) {
          const u=-15+4*k;
          const tip=by-(hen ? 7 : 15)-k*2;
          face(s,[x(u+5),by+3,x(u-3),tip,x(u+1),tip-1,x(u+9),by-1],hen ? teal.md : copper.b,18,organic);
          stroke(s,[x(u-2),tip,x(u+2),tip,x(u+8),by-1],gold.lt,2,18,organic);
          if (!hen) stroke(s,[x(u),tip+3,x(u+5),by-4],rust.md,1,18,organic);
        }
      }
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
    if (rare) {
      for (let i=0;i<3;i++) {
        const v=Math.max(3,hy-(hen ? 14 : 9)+i*3);
        brush([head(-3),hy-4,head(-9),v+2,head(i-16),v],4,
          (hen ? [gold,saffron,cream] : [teal,plum,cream])[i],21);
      }
    }
    ball(hx,hy,hen ? 8 : 7,8,neck,22);
    if (rare) {
      stroke(s,[head(-9),hy-3,head(-4),hy-5,head(4),hy-3],cream.hi,3,22,organic);
      stroke(s,[head(-6),hy,head(-3),hy+5,head(1),hy+6],hen ? rust.md : gold.lt,2,22,organic);
    }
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
      brush([...base,...mid,...top],7,rare ? lilac : cream,18+i);
      if (rare) brush([top[0],top[1],top[0]+dir*2,top[1]+4],6,gold,18+i);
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
        if (rare && goat) {
        brush([head(i*4),hy-5,head(i*7-4),hy-13,head(i*7-11),hy-19,head(i*7-17),hy-18],6,jade,20);
        stroke(s,[head(i*7-16),hy-19,head(i*7-11),hy-20,head(i*7-5),hy-14],ice.hi,2,20);
      } else brush([head(i*4),hy-5,head(i*9-2),hy-11,end,y], bull ? 6 : 4,bull || rare ? gold : cream,20);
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
  const p = sheep ? black : tiger || rabbit && !rare ? pearl : coat;
  const size = tiger || bull || cow || boar || rabbit ? 9 : 7;
  ball(hx,hy,size,turtle ? 7 : size,p,24);
  if (cow) {
    ball(head(-4),hy-4,5,6,spot,24);
    s.rect(head(0)-1,hy-6,3,10,cream.lt,24);
  }
  if (sheep) {
    ball(head(-4),hy-7,5,4,pearl,25);
    ball(head(1),hy-6,5,4,pearl,25);
    if (rare) {
      brush([head(-3),hy-6,head(-6),hy-12,head(-13),hy-12,head(-16),hy-6,
        head(-12),hy+1,head(-6),hy,head(-7),hy-5],5,gold,25);
      stroke(s,[head(-15),hy-8,head(-13),hy-12,head(-7),hy-12],cream.hi,2,25,organic);
    }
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
    if (rare) {
      brush([head(-2),hy+6,head(-6),hy+8,head(-12),hy+4,head(-13),hy-4],5,ice,31);
      stroke(s,[head(-14),hy-4,head(-13),hy+3,head(-8),hy+6],cream.hi,2,31,organic);
    }
  }
  if (tiger || rabbit) {
    for (let k = 0; k < 2; k++) s.line(head(-1),hy+4+k*2,head(-8),hy+5+k*4,cream.hi,31);
  }
  eye(head(tiger ? 3 : 1),hy-2,!down&&!blink);
}

export function animalFrame(id, dir = 1, pose = 'idle', sex = 'F', rareCoat = false) {
  if (!Object.hasOwn(table, id)) return null;
  const form = id === 'spirit_chicken' || id === 'spirit_cow' ? sex : '';
  const rare=rareCoat===true && Object.hasOwn(coatVariants,id);
  const key = [id,dir,pose,form,rare].join('/');
  let img = cache.get(key);
  if (!img) {
    img = art(64,64,s => render(s,id,dir,pose,form,rare),'character');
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
  if (bank.props) {
    bank.props.herd_meadow=pastureBackdrop(false);
    bank.props.herd_frost=pastureBackdrop(true);
    bank.props.herd_fence=pastureFence();
    bank.props.herd_barn=pastureBarn();
    bank.props.herd_trough=pastureTrough(false);
    bank.props.herd_hay=pastureTrough(true);
  }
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
    if (coatVariants[id]) bank.beasts['strain_'+id] = animalFrame(id,1,'idle','F',true);
    if (globalThis.__LINGSHU_PIXEL_INSPECT__) {
      for (const side of [-1,1]) for (const sex of id==='spirit_cow'||id==='spirit_chicken'?['F','M']:['F']) {
        const prefix='gait_'+id+'_'+(side<0?'w':'e')+sex+'_';
        for(const pose of [0,1,2,3,4,5,6,7,'blink','sleep','feed','peck','alert','down']) {
          bank.beasts[prefix+pose]=animalFrame(id,side,pose,sex);
          if (coatVariants[id]) bank.beasts['line_'+prefix+pose]=animalFrame(id,side,pose,sex,true);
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
  return animalFrame(b.speciesId, track.dir, pose, b.sex, b.rareCoat);
}

// A small pasture panorama for the herd register. The fence, shelter and trough
// are separate so the illustration can represent the selected animal's real pen.
function pastureBackdrop(snow) {
  return art(320,148,s=>{
    const random=noiseSource(1332);
    const n=k=>Math.floor(random()*k);
    const sky=snow?['#7399b9','#9eb7ce','#b4c9d6','#dae2de']:['#78b6c4','#a4cfc7','#d1e1c6','#f5e7c2'];
    const hills=snow?['#9ebbc9','#7999b4','#587793','#3c5b71']:['#8db5b3','#62979b','#477d80','#355d66'];
    const pine=snow?['#29455b','#426379','#87a6b5','#d8e8eb']:['#294e50','#376959','#658957','#9db95f'];
    const grass=snow?['#7c9cad','#aac2cd','#c1d3d8','#e0e8e5','#f3ede3']:['#56784e','#789452','#99ae5d','#bbbd68','#e5d287'];
    const mat=MAT.NO_OUTLINE | MAT.ORGANIC;
    const fill=(x,y,w,h,c)=>s.rect(x,y,w,h,c,1,mat);
    const ellipse=(x,y,a,b,c)=>s.disc(x,y,a,b,c,1,mat);
    for (let i=0;i<4;i++) fill(0,2+9*i,320,10,sky[i]);
    ellipse(239,24,12,12,'#fff2ca');
    for (let i=0;i<14;i++) {
      const x=n(320),y=n(21)+9;
      for (let k=0;k<3;k++) fill(x+n(15),y+k*2,6+n(21),2,i%3?sky[3]:sky[2]);
    }
    fill(0,37,320,38,hills[0]);
    for (let i=0;i<3;i++) {
      let drift=0;
      for (let x=0;x<320;x++) {
        drift=Math.max(-3,Math.min(3,drift+n(3)-1));
        const wave=Math.sin(x*.055+i*2.3)*8+Math.sin(x*.121-i*2.8)*4;
        const y=Math.round(24+10*i+wave+drift+Math.sin(x*.011)*6);
        fill(x,y,1,70-y,hills[i]);
        const cap=Math.round((27+7*i-y)*.6);
        if (cap>0) fill(x,y,1,cap,snow?sky[3]:sky[1]);
      }
    }
    for (const [x,y,z] of [[122,20,3],[133,17,2],[144,22,2]]) {
      stroke(s,[x-z,y,x,y+2,x+z,y-1],hills[2],1,1,mat);
    }
    for (let x=0;x<320;x++) {
      const y=53+Math.floor(Math.sin(x*.036)*6);
      fill(x,y-n(8),1,24,pine[1]);
      fill(x,y+n(6),1,15,pine[2]);
    }
    for (const [x,y,floors] of [[205,47,3],[222,54,1],[191,57,1]]) {
      for (let i=0;i<floors;i++) {
        const k=y+i*5,r=6+i*2;
        fill(x-r+3,k-2,r*2-6,6,snow?stone.lt:cream.b);
        fill(x-1,k,2,4,hills[3]);
        face(s,[x-r-1,k-4,x-r+2,k-3,x,k-7,x+r-2,k-3,x+r+1,k-4,x+r-1,k,x-r+1,k],hills[3],1,mat);
        fill(x-r+1,k-1,r-1,1,sky[0]);
      }
      fill(x,y-10,1,5,hills[3]);
    }
    fill(0,61,320,20,snow?glacier.b:'#66a8a3');
    for (let i=0;i<115;i++) fill(n(320),61+n(15),2+n(14),1,i%3?sky[1]:sky[3]);
    fill(0,74,320,70,grass[2]);
    for (let x=0;x<320;x++) {
      const y=71+Math.floor(5*Math.sin(x*.03)+1.5*Math.cos(x*.1));
      fill(x,y,1,79-y,grass[0]);
      fill(x,y+2,1,85-y,grass[1]);
      fill(x,y+4+n(3),1,89-y,grass[3]);
      const v=Math.floor(132+4*Math.sin(.04*x)+7*Math.cos(.11*x));
      fill(x,v,1,144-v,grass[1]);
    }
    for (let i=0;i<540;i++) {
      const x=n(320),y=81+n(61);
      const c=grass[(y>132 && i%2) ? 0 : 1+n(3)];
      fill(x,y,2+n(9),1+n(2),c);
      if (i%5===0) fill(x+3,y+1,2,2,c);
    }
    // Pine boughs framing both banks leave the center clear for the animals.
    function tree(x,y,r) {
      fill(x-1,y-r*2,3,r*2,timber.dk);
      for (let i=0;i<4;i++) {
        const v=y-r*3+Math.floor(i*r*.58), w=Math.floor(r*(.55+.18*i));
        face(s,[x,v,x-w,v+r+3,x-1,v+r,x+w,v+r+2],pine[0],1,mat);
        face(s,[x,v,x-w,v+r,x+2,v+r-3,x+w-4,v+r-1],pine[1],1,mat);
        face(s,[x,v,x-w+2,v+r-2,x-2,v+r-5,x+2,v+r-3],pine[2],1,mat);
        stroke(s,[x-w+4,v+r-4,x-2,v+2,x+2,v+6],pine[3],2,1,mat);
      }
      ellipse(x+5,y,Math.floor(r*1.2),2,grass[0]);
    }
    for (const coords of [[260,75,9],[278,76,16],[291,78,12],[307,85,20],[319,87,15],
      [62,73,10],[51,77,14],[34,77,17],[13,84,24],[0,87,21]]) tree(...coords);
    for (let i=0;i<108;i++) {
      const x=n(320),y=i<64?132+n(10):84+n(46);
      if (y<132 && x>54 && x<266) continue;
      stroke(s,[x-3,y-3,x,y,x+3,y-5],grass[0],2,1,mat);
      stroke(s,[x-2,y-5,x,y-1,x+4,y-3],grass[4],1,1,mat);
      if (i%3===0) ellipse(x-2,y-5,2,1,i%2?pearl.hi:gold.lt);
    }
  });
}
function pastureFence() {
  return art(320,26,s=>{
    for (const y of [7,14]) {
      box(s,3,y,314,4,timber,1);
      for (let x=5;x<307;x+=19) s.rect(x,y+1,9,1,timber.lt,1);
    }
    for (let x=7;x<320;x+=19) {
      box(s,x,3,5,19,timber,2);
      s.rect(x-1,3,6,3,cream.b,3);
      s.rect(x+1,9,2,2,ink.md,3);
      s.rect(x,20,7,2,timber.dk,2);
    }
  });
}
function pastureBarn() {
  return art(90,66,s=>{
    s.disc(47,58,37,4,timber.dk,1);
    box(s,13,28,62,31,timber,2);
    for(let x=14;x<72;x+=5) s.rect(x,36,2,20,timber.md,2);
    box(s,36,31,23,26,ink,3);
    s.rect(37,33,20,23,ink.dk,3);
    for (let x of [12,30,58,72]) box(s,x,33,5,27,leather,4);
    box(s,14,37,18,11,roe,5);
    for (let x=17;x<30;x+=4) s.rect(x,39,2,7,cream.b,5);
    for (let i=0;i<3;i++) {
      const x=62-i*4,y=55-i*6;
      box(s,x,y,16,7,saffron,5+i);
      for(const u of [4,11]) s.rect(x+u,y,2,7,leather.md,5+i);
    }
    face(s,[2,29,22,11,70,11,86,29,84,35,6,35],rust.dk,9);
    for (let j=0;j<5;j++) {
      const q=19-j*4,y=10+j*4;
      box(s,q,y,90-2*q,6,rust,10+j);
      for (let x=q+4;x<87-q;x+=7) s.rect(x,y,2,4,copper.lt,10+j);
    }
    for (let k=0;k<2;k++) stroke(s,[3,24+k*5,7,29+k*5,40,31+k*5,82,29+k*5,87,24+k*5],k?timber.dk:saffron.b,3,17);
    box(s,17,7,56,5,timber,18);
    for (const x of [18,72]) gem(s,x,8,4,gold,19,false);
    box(s,40,32,13,8,teal,20);
    s.rect(44,34,5,3,cream.b,20);
    box(s,26,55,15,5,timber,22);
    s.rect(28,53,10,2,cream.md,22);
  });
}
function pastureTrough(full) {
  return art(54,30,s=>{
    for (const x of [8,41]) box(s,x,18,6,8,timber,1);
    box(s,4,9,46,13,timber,2);
    s.rect(6,10,42,6,timber.dk,2);
    if (full) for (let i=0;i<12;i++) {
      const x=10+i*3;
      stroke(s,[x-5,7+i%4,x,13,x+3,4+i%4],i%2?gold.b:moss.b,3,3);
      s.rect(x,11,4,2,cream.b,3);
    }
    for (const x of [7,42]) box(s,x,13,4,10,stone,4);
  });
}
