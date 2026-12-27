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

export function drawFoundation(ctx,game,lm) {
  const works=game?.worlds?.surface?.wonderWorks?.[lm.id];
  blit(ctx,game?.sprites?.props,'apron_'+(works?.grade>0 ? 1 : 0),lm.x,lm.y+45);
}

export function operationLabel(game,lm) {
  if (!game || !WORKS[lm?.id]) return '';
  const site=WORKS[lm.id], task=INSTRUMENTS[lm.id], st=workAt(game,lm.id);
  if (!st.board) return st.grade ? site.name+' · 存'+st.stock+'/'+st.grade+'批' : '';
  const i=instrumentHere(lm,game.player);
  return i<0 ? task.title+' · 图样与复位' : task.tools[i]+' · '+readBoard(lm.id,st.board).line;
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
    lines.push(pips+'  '+st.line.name+'运转中，'+st.line.perk+'。每日蓄一批，存满即停蓄。');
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

// Draw only one readable instruction over the site. Other sites communicate via equipment and stock.
export function readout(ctx,game,lm,def,camera=null) {
  const id=lm.id, dist=Math.hypot(game.player?.x-lm.x,game.player?.y-lm.y);
  if (!(dist<140) || !WORKS[id]) return;
  const st=workAt(game,id), board=st.board;
  const cx=camera ? Math.round(camera.W/2+(lm.x-camera.cam.x)*camera.zoom) : Math.round(lm.x);
  const cy=camera ? Math.round(camera.H/2+(lm.y-camera.cam.y)*camera.zoom) : Math.round(lm.y);
  const task=INSTRUMENTS[id];
  if (board) {
    const selected=instrumentHere(lm,game.player);
    caption(ctx,cx,cy-68,readBoard(id,board).line,'#ffeab3',12);
    const clue=game._wonderClue;
    if (clue?.id===id && clue.seq===st.seq) caption(ctx,cx,cy-52,clue.label,'#c1fff1');
    for (let i=0;i<3;i++) {
      const hot=i===selected;
      caption(ctx,cx+PADS[i][0],cy+58+(i===1?12:0),task.tools[i],hot?'#fff28b':'#eff6ff',hot?11:9);
    }
  } else if (st.grade || st.tier) {
    const timers=game.worldDepth?.riteCooldowns;
    const status=st.tier>0 ? ((timers?.[id]||0)>0.05 ? '回充 '+Math.ceil(timers[id])+'s' : def.rite.name+'就绪') : '';
    const stock=st.grade ? st.line.name+'  '+'◆'.repeat(st.stock)+'◇'.repeat(st.grade-st.stock) : '';
    caption(ctx,cx,cy+56,[stock,status].filter(Boolean).join('   '),'#ffe6ab');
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
