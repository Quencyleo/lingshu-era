// 结绳布担、纸鹤与领药印。人物使用门人原来的正面头部。
import { ramp } from './pixelKernel.js';
import { art,face,stroke,box,gem,rivet,timber,ink,jade,metal,bronze,gold } from './pixelCraft.js';
const canvas=ramp('#d7c396',{warm:'#fff4d4',cool:'#443044'});
const red=ramp('#be4c36',{warm:'#ffb685',cool:'#471a35'});
const green=ramp('#418781',{warm:'#ddf9b2',cool:'#103443'});

function support(s) {
  for(const y of [10,30]){
    box(s,4,y,80,5,timber,1,metal);
    for(const x of [10,68])box(s,x,y-1,9,6,bronze,2,metal);
  }
  box(s,14,5,60,29,canvas,3);
  box(s,17,7,55,23,green,4);
  box(s,18,9,21,18,canvas,5);
  for(const x of [16,71])rivet(s,x,32,gold,6);
}
function blanket(s,p) {
  // 枕下同色包边沿担架一直缠到足端。
  box(s,16,28,57,5,timber,1);
  box(s,19,29,11,4,bronze,1,metal);
  face(s,[34,10,43,6,64,8,73,13,73,26,68,32,43,32,34,26],ink.b,1);
  face(s,[34,9,43,5,64,7,72,12,72,25,68,31,43,31,34,25],p.md,2);
  face(s,[34,9,43,5,64,7,72,12,72,20,65,25,43,24,34,21],p.b,2);
  face(s,[34,9,43,5,64,7,68,9,49,13,35,16],p.lt,2);
  for(const x of [45,55,65]){
    stroke(s,[x,9,x-6,22,x-4,28],p.md,2,3);
    stroke(s,[x+1,9,x-4,22],p.lt,1,3);
  }
  box(s,33,9,7,19,canvas,5);
  s.rect(35,11,2,14,canvas.lt,5);
  box(s,56,6,6,25,bronze,6);
  gem(s,59,18,5,jade,7,false);
}
function wing(s,f) {
  const h=[7,10,16,22,24,22,16,10][f];
  for(const dir of [-1,1]){
    const x=60+dir*32;
    stroke(s,[x,32,60+dir*21,46],bronze.b,6,1,metal);
    stroke(s,[x,32,60+dir*21,46],gold.lt,2,1,metal);
    stroke(s,[x,34,60,9],bronze.md,3,1,metal);
    stroke(s,[x,32,60,7],gold.lt,1,1,metal);
  }
  gem(s,60,10,6,jade,2,false);
  for(const dir of [1,-1]){
    const at=pts=>pts.flatMap(([x,y])=>[60+dir*x,y]);
    face(s,at([[17,34],[43,h+7],[55,h],[50,h+18],[43,h+16],[41,32],[30,37]]),bronze.md,1);
    face(s,at([[17,32],[40,h+6],[54,h],[48,h+16],[43,h+14],[39,30],[30,34]]),canvas.lt,1);
    face(s,at([[25,30],[36,h+11],[53,h+3],[40,h+16]]),canvas.b,1);
    stroke(s,at([[22,31],[42,h+8],[51,h+4]]),gold.lt,2,2);
    box(s,60+dir*32-3,30,8,12,bronze,4,metal);
    gem(s,60+dir*32,32,5,jade,5,false);
  }
  box(s,37,46,46,9,ink,6,metal);
  box(s,42,48,36,9,bronze,7,metal);
  gem(s,60,52,6,jade,8,false);
}
function marker(s) {
  box(s,8,6,16,20,red,1);
  box(s,9,7,14,16,canvas,2);
  s.rect(10,9,12,12,red.b,3);
  s.rect(14,10,4,10,canvas.hi,4);
  s.rect(11,13,10,4,canvas.hi,4);
  box(s,5,5,22,4,gold,5,metal);
  box(s,6,22,20,3,bronze,6,metal);
  stroke(s,[13,26,16,29,19,26],red.lt,2,6);
}
export function registerRescueArt(bank) {
  if(!bank?.props||!bank?.items||typeof document==='undefined')return;
  bank.props.aid_litter=art(88,40,support);
  bank.props.aid_quilt=art(88,36,s=>blanket(s,red));
  bank.props.aid_silk=art(88,36,s=>blanket(s,green));
  bank.items.aid_call=art(32,32,marker,'icon32');
  for(let i=0;i<8;i++)bank.props['aid_crane_'+i]=art(120,64,s=>wing(s,i));
}

export function drawPatient(ctx,g,bank,r,d,elapsed,head) {
  const carrying=r.mode==='carry',urgent=r.mode==='field';
  const lift=carrying?17+Math.round(2*Math.sin(elapsed*4)):0;
  const x=Math.round(r.x),y=Math.round(r.y)-lift;
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  const props=bank.props;
  const stamp=(img,dx,dy)=>{if(img)ctx.drawImage(img,x+dx,y+dy,img.width/2,img.height/2);};
  if(carrying)stamp(props['aid_crane_'+(Math.floor(elapsed*12)%8)],-30,-20);
  stamp(props.aid_litter,-22,-11);
  const spr=d&&head(d);
  if(spr)ctx.drawImage(spr,0,0,64,42,x-22,y-17,24,16);
  stamp(urgent?props.aid_quilt:props.aid_silk,-22,-10);
  const color=urgent?'#ffb59c':'#a5ffe1';
  ctx.lineWidth=3;ctx.lineJoin='round';ctx.strokeStyle='#20151b';
  ctx.font='bold 10px sans-serif';ctx.textAlign='center';ctx.fillStyle=color;
  const line=r.name+' · '+(urgent?'救':carrying?'护送':'静养')+(carrying?'':' '+Math.max(1,Math.ceil(r.left))+'秒');
  const edge=carrying?-22:-20;
  ctx.strokeText(line,x,edge+y);ctx.fillText(line,x,edge+y);
  if(urgent)stamp(bank.items.aid_call,-8,edge-25+Math.round(Math.sin(elapsed*5)*2));
  ctx.restore();
}
