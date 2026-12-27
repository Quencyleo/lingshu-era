// 在原有奇观底座铺设设备。三处脚踏机关位置和房主的距离判定共用 PADS。
import { WORKS, PADS, instrumentHere, materialNames, workAt, nextInstrument, padBlocked } from './wonderWorkshop.js';
import { accessibleUnits } from './coreOverhaul.js';
import { INSTRUMENTS, readBoard } from './wonderPuzzles.js';

function blit(ctx,props,key,x,y) {
  const sprite=props?.['wonder_'+key];
  if (!sprite) return;
  const w=sprite.drawW || sprite.width/2, h=sprite.drawH || sprite.height/2;
  ctx.drawImage(sprite,Math.round(x-w/2),Math.round(y-h+3),w,h);
}

const tracks=new Set(['ruins','stone_path','stone_floor','path']);
const rollingStock=['ore','grain','herb','riders'];

// 桥墩落在路肩，桥下保留步道。绘制时沿既有道路取样，避开新建房屋、遗迹和田地。
export function trackRun(world,lm,dir) {
  const tiles=world?.tiles;
  if (!tiles) return 0;
  let count=0;
  for (let n=3;n<=8;n++) {
    const x=lm.tx+dir*n;
    const t=tiles[lm.ty]?.[x], road=tiles[lm.ty+1]?.[x], behind=tiles[lm.ty-1]?.[x];
    if (!t || !behind || !road || !tracks.has(road.ground) && !tracks.has(t.ground)) break;
    if ([t,road,behind].some(a=>a.building || a.ruin || a.ruinBuilding || a.tilled || a.crop || a.resource || a.rock ||
          a.ground==='ruin_wall' || a.landmark && a.landmark!==lm.id)) break;
    count++;
  }
  return count;
}

export function drawRailway(ctx,game,lm,elapsed) {
  const props=game?.sprites?.props;
  if (!props) return;
  const world=game.worlds?.surface;
  const row=world?.wonderWorks?.[lm.id];
  const west=trackRun(world,lm,-1),east=trackRun(world,lm,1);
  for (const dir of [-1,1]) {
    const count=dir<0 ? west:east;
    const visible=row?.grade ? count : Math.min(1,count);
    for (let i=0;i<visible;i++) {
      blit(ctx,props,i%2 || i+1===visible ? 'rail_pier':'rail_buffer',lm.x+dir*(95+i*32),lm.y+11);
    }
  }
  // 编组时列车停在断口以西，通车后加速、滑行、制动，抵达两端各停两秒。
  const board=row?.board;
  const list=board?.values || (row?.mode===1 ? [2,3,1,0] : [0,1,2,3]);
  let x=lm.x-67;
  if (row?.grade && !board) {
    const travel=west+east;
    const duration=3+travel*0.75;
    const cycle=elapsed%(2*duration+4);
    const t=Math.max(0,Math.min(1,(cycle-2)/duration,(2*duration+4-cycle)/duration));
    x+=Math.round(-west*32+(38+travel*32)*t*t*(3-2*t));
  }
  for (let i=0;i<4;i++) blit(ctx,props,'car_'+rollingStock[list[i]],x+i*20,lm.y-41);
  blit(ctx,props,'car_head',x+86,lm.y-41);
}

export function drawFoundation(ctx,game,lm) {
  const works=game?.worlds?.surface?.wonderWorks?.[lm.id];
  blit(ctx,game?.sprites?.props,'apron_'+(works?.grade>0 ? 1 : 0),lm.x,lm.y+45);
}

export function operationLabel(game,lm) {
  if (!game || !WORKS[lm?.id]) return '';
  const site=WORKS[lm.id], task=INSTRUMENTS[lm.id], st=workAt(game,lm.id);
  if (!st.board) return st.grade ? site.name+' · 存'+st.stock+'/'+st.grade+'批' : '';
  const i=instrumentHere(lm,game.player);
  return i<0 ? task.title+' · 图样与复位' : task.tools[i];
}

function describeBenefit(b,grade) {
  if (b.temper) return '主武器重铸至至少'+['','灵品','仙品','洪荒'][grade]+'，更换词条';
  if (b.insight) return '修为 +30，三次悟一枚道果';
  if (b.hp) return '气血 +60，道心 +40';
  if (b.qi) return '回满灵气与道心，门人心情 +15';
  if (b.rain) return '引灵雨，浇遍灵田';
  if (b.irrigate) return '浇遍灵田';
  if (b.cult) return '修为 +'+b.cult+(b.sanity ? '，道心 −12' : '');
  return '';
}

function payLabel(game,cost) {
  return Object.entries(cost).map(([id,n]) => {
    const v=accessibleUnits(game,id);
    return materialNames({[id]:n})+(v<n ? '（有'+v+'）' : '');
  }).join('、');
}

export function workPanel(game,lm,act) {
  const id=lm.id, task=INSTRUMENTS[id], site=WORKS[id], st=workAt(game,id);
  const choices=[], lines=[];
  const choice=(label,style,cmd,index=0,hint='',disabled=false)=>{
    choices.push({label,style,hint,disabled,onClick:()=>act(cmd,index,st.seq)});
  };
  if (st.board) {
    lines.push(task.help,readBoard(id,st.board).line+'。'+nextInstrument(id,st.board)+'。');
    lines.push('站到台前按 F。三台从左到右为'+task.tools.join('、')+'。复位不另收费。');
    choice('继续操作','gold','resume');
    choice('复位机关','secondary','reset');
    for (let i=0;i<3;i++) if (padBlocked(game,lm,i)) choice('备用绞盘 · '+task.tools[i],'primary','touch',i);
  } else if (!st.grade) {
    lines.push(site.cause,task.help);
    lines.push('走到台前按 F，左中右为'+task.tools.join('、')+'。修好后每日蓄一批，可选'+site.lines.map(l=>l.name).join('或')+'。');
    choice('动手修复 · '+task.title,'gold','build');
  } else {
    const pips='◆'.repeat(st.stock)+'◇'.repeat(st.grade-st.stock);
    lines.push(pips+'  '+st.line.name+'运转中。每日蓄一批，存满即停蓄。');
    site.lines.forEach((line,i)=>{
      const benefit=describeBenefit(line.benefit,st.grade);
      const product=[materialNames(line.items),benefit].filter(Boolean).join('，');
      const cost=payLabel(game,line.cost);
      lines.push(line.name+'    '+product+'。'+line.perk+'。');
      choice(line.name+' · '+(cost||'免料')+(i===st.mode?'':'并转产'),i===st.mode?'gold':'primary',
        'use',i,'消耗一批产能，'+product+'。'+line.perk,!st.stock);
    });
    if (st.canBuild) {
      choice('扩至'+(st.grade+1)+'批 · '+payLabel(game,st.buildCost),'secondary','build');
    } else if (st.canBoost) {
      choice('加开一班 · 今日一次','secondary','boost');
    } else if (st.grade<3) {
      lines.push('阵枢达到'+st.grade+'阶后，可扩至'+(st.grade+1)+'批。');
    }
  }
  return { text:lines.join('\n'), choices };
}

function caption(ctx,x,y,label,tint,size=10) {
  ctx.font='bold '+size+'px "Microsoft YaHei",sans-serif';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.lineWidth=3;
  ctx.lineJoin='round';
  ctx.strokeStyle='rgba(15,25,39,.95)';
  ctx.strokeText?.(label,x,y);
  ctx.fillStyle=tint;
  ctx.fillText(label,x,y);
}

// 工位上只出现一个读数。目标、对照、转动方向与提示移到屏幕右侧，免受相机缩放和前景树冠影响。
export function layoutBoard(id,q) {
  const a=q.values,t=INSTRUMENTS[id].target(q.rank,q.key);
  let now=a, goal=t, marks=a, hint='', correct=a.map((n,i)=>n===t[i]);
  switch (id) {
    case 'peach_tree':
      hint='选枝长两节，下一枝短一节';
      break;
    case 'sword_tomb': {
      const notes=['沉','平','清'];
      now=marks=a.map(n=>notes[n]); goal=t.map(n=>notes[n]);
      hint='敲响一磬，邻磬同升一调';
      break;
    }
    case 'jade_pavilion':
      hint='左注五斗，中引流，右排空';
      now=[a[0]+' / 5',a[1]+' / 3']; goal=[t[0]+'斗','任意'];
      marks=[a[0]+'/5','引流',a[1]+'/3'];
      correct=[a[0]===t[0],false,false];
      break;
    case 'rail_overpass': {
      const cars=['矿','粮','药','客'];
      now=a.map(n=>cars[n]); goal=t.map(n=>cars[n]);
      marks=['换前','转尾','换后'];correct=[false,false,false];
      hint='左右换邻厢，中间移首节至末';
      break;
    }
    case 'frost_monolith':
      hint='减两层霜，下一面镜添一层';
      goal=['≤1','≤1','≤1'];correct=a.map(n=>n<=1);
      break;
    case 'volcano_forge':
      now=['火 '+a[0],'锻 '+a[1],a[0]<=1?'已冷':'未冷'];
      goal=['5~8',t[1]+'次','≤1'];
      marks=['+4','−3','折半']; correct=[a[0]>=5&&a[0]<=8,a[1]>=t[1],a[0]<=1];
      hint='火候五至八落锤，锻足收火';
      break;
    case 'abyss_stele': {
      const signs=['山','川','月'];
      goal=t.slice().reverse().map(n=>signs[n]);
      now=t.map((_,i)=>signs[a[i]]||'·');
      marks=signs;correct=signs.map((_,i)=>a.at(-1)===i);
      hint='原碑从右向左读，依次拓印';
    }
  }
  let matches=correct;
  if (id==='rail_overpass') matches=now.map((n,i)=>n===goal[i]);
  else if (id==='abyss_stele') matches=now.map((_,i)=>i<q.values.length);
  return {now,goal,marks,correct,hint,matches};
}

function boardSidebar(ctx,props,id,q,layout,clue,view) {
  if (!view) return;
  const x=view.W-225, y=Math.max(105,Math.min(view.H-224,Math.round(view.H*0.22)));
  const isStone=id==='abyss_stele';
  blit(ctx,props,'ledger',x+106,y+129);
  caption(ctx,x+69,y+19,INSTRUMENTS[id].title,'#ffdb92',14);
  caption(ctx,x+165,y+19,q.moves+'步','#c8dadb',12);
  for (const [r,list] of [layout.goal,layout.now].entries()) {
    const cy=y+46+r*24;
    caption(ctx,x+27,cy,r ? isStone?'逆拓':'当前' : isStone?'原碑':'目标',r?'#bbdfdf':'#ffdc8c',12);
    for (let n=0;n<list.length;n++) {
      const active=r && layout.matches[n];
      const tint=r ? active?'#8bfac8':'#f2f2e5' : '#ffdc8c';
      caption(ctx,x+46+Math.round(146*(n+0.5)/list.length),cy,String(list[n]),tint,list.length===2?12:14);
    }
  }
  caption(ctx,x+106,y+96,layout.hint,'#dbebe9',12);
  caption(ctx,x+106,y+113,clue||'走至工位，按 F 操作','#91eacf',12);
}

export function readout(ctx,game,lm,def,camera=null) {
  const id=lm.id, dist=Math.hypot(game.player?.x-lm.x,game.player?.y-lm.y);
  if (!(dist<140) || !Object.hasOwn(WORKS,id)) return;
  const st=workAt(game,id), board=st.board;
  const zoom=camera?.zoom||1, props=game.sprites?.props;
  const cx=camera ? Math.round(camera.W/2+(lm.x-camera.cam.x)*zoom+(camera.shakeX||0)) : Math.round(lm.x);
  const cy=camera ? Math.round(camera.H/2+(lm.y-camera.cam.y)*zoom+(camera.shakeY||0)) : Math.round(lm.y);
  if (board) {
    const selected=instrumentHere(lm,game.player);
    const layout=layoutBoard(id,board), clue=game._wonderClue;
    boardSidebar(ctx,props,id,board,layout,clue?.id===id && clue.seq===st.seq ? clue.label:'',camera);
    for (let i=0;i<3;i++) {
      const hot=i===selected, ready=layout.correct[i];
      const x=Math.round(cx+(i-1)*Math.max(39,40*zoom));
      const y=Math.min((camera?.H||Infinity)-100,Math.round(cy+PADS[i][1]*zoom+13));
      blit(ctx,props,'dial_'+(hot?'focus':ready?'ready':'idle'),x,y+7);
      caption(ctx,x,y,String(layout.marks[i]),hot?'#ffe687':ready?'#96ffbd':'#eff6ff',12);
    }
  } else if (st.grade || st.tier) {
    const timers=game.worldDepth?.riteCooldowns;
    const status=st.tier>0 ? ((timers?.[id]||0)>0.05 ? '回充 '+Math.ceil(timers[id])+'s' : def.rite.name+'就绪') : '';
    const y=Math.min((camera?.H||Infinity)-100,Math.round(cy+46*zoom+12));
    const label=[st.grade ? st.line.name : '',status].filter(Boolean).join('   ');
    const right=Math.round(cx+st.grade*5);
    caption(ctx,right,y,label,'#ffe6ab',12);
    const w=ctx.measureText?.(label)?.width || label.length*12;
    for (let i=0;i<st.grade;i++) {
      const state=i>=st.stock ? 'idle':st.stock===st.grade?'focus':'ready';
      blit(ctx,props,'pip_'+state,Math.round(right-w/2-10*(st.grade-i)),y+1);
    }
  }
}

export function drawStations(ctx,game,lm,elapsed) {
  const props=game?.sprites?.props;
  if (!props || !WORKS[lm.id]) return;
  const st=workAt(game,lm.id);
  const gauges=st.board ? readBoard(lm.id,st.board).gauges : null;
  const focus=gauges ? instrumentHere(lm,game.player) : -1;
  for (const i of [0,2,1]) {
    const [dx,dy]=PADS[i];
    const x=lm.x+dx,y=lm.y+dy;
    const running=st.grade && st.stock<st.grade;
    const frame=gauges ? 1+Math.round(gauges[i]*2)
      : !st.grade ? 0 : running ? 1+[0,1,2,1][Math.floor(elapsed*2+i)%4] : 3;
    blit(ctx,props,lm.id+'_'+i+'_'+frame,x,y);
    if (i===focus) blit(ctx,props,'pointer',x,y-34+Math.round(Math.sin(elapsed*4)*1.5));
  }
}
