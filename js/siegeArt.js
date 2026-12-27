// 六城战场装置与归属旗。以相同地脚定位，机关状态由战局覆写。
import { art, face, box, stroke, gem, rivet, bronze, jade, gold, stone, timber, ink, ice, ember, crystal, metal } from './pixelCraft.js';
import { MAT, ramp } from './pixelKernel.js';
import { registerWatchArt } from './cityWatchArt.js';

const plum = ramp('#944dbc'), red = ramp('#b53430');
const spoke = (x,y,r,i) => [Math.round(x + r * Math.cos(i * Math.PI / 4)), Math.round(y + r * Math.sin(i * Math.PI / 4))];
function octagon(s, x, y, r, p, part, thick) {
  const pts = [];
  for (let n = 0; n < 9; n++) pts.push(...spoke(x, y, r, n + 0.5));
  stroke(s, pts, p.dk, thick + 2, part, metal);
  stroke(s, pts, p.b, thick, part, metal);
  stroke(s, pts.slice(8, 16), p.lt, 2, part, metal);
  stroke(s, pts.slice(10, 14), p.hi, 1, part, metal);
}

// 上窄下宽的榫座，上表面占三像素。所有器械落在同一地脚，避免高低跳动。
function plinth(s, trim = jade) {
  face(s, [6,69,14,60,48,60,58,68,58,73,8,73], stone.dk, 1);
  box(s, 9,65,46,7, stone, 1);
  box(s, 12,60,40,7, bronze, 2, metal);
  box(s, 16,55,32,7, stone, 3);
  for (const x of [14,44]) {
    box(s, x,58,6,10, trim, 4, metal);
    rivet(s, x + 2,63,gold,4);
  }
  stroke(s, [21,64,31,64,34,66,42,66], bronze.dk, 1, 2);
}
function wheel(s) {
  plinth(s, jade);
  for (const x of [17,42]) box(s, x,36,6,23,timber,5);
  for (let i = 0; i < 8; i++) {
    const [x,y] = spoke(32,33,23,i);
    stroke(s,[32,33,x,y],timber.md,5,6);
    stroke(s,[31,32,x-1,y-1],bronze.lt,2,6,metal);
    box(s,x-4,y-4,9,9,jade,7,metal);
    rivet(s,x,y,gold,7);
  }
  octagon(s,32,33,20,bronze,8,4);
  octagon(s,32,33,11,timber,9,3);
  gem(s,32,33,9,gold,10,false);
  gem(s,32,33,6,jade,11,false);
  for (const x of [5,9,48,53]) {
    const y = 63 - (x % 5);
    stroke(s,[x,y-5,x+2,y-3,x+3,y],ice.b,2,12);
    s.rect(x,y-5,2,2,ice.hi,12);
  }
}
function sword(s) {
  plinth(s,ice);
  face(s,[14,59,19,48,39,45,51,52,51,60],stone.md,5);
  face(s,[14,58,19,48,39,45,32,53],stone.lt,5);
  stroke(s,[17,55,30,49,34,53,40,52],stone.dk,1,5);
  face(s,[25,23,39,23,36,45,32,52,28,45],ice.md,6,metal);
  face(s,[25,23,32,23,32,51,28,44],ice.hi,6,metal);
  stroke(s,[31,25,31,45],jade.b,2,6,metal);
  box(s,29,5,6,17,jade,7);
  for (let y = 9; y < 20; y += 4) stroke(s,[29,y,33,y-2],gold.lt,1,7,metal);
  gem(s,32,7,5,gold,8,false);
  face(s,[11,16,21,19,31,17,45,20,54,16,49,24,41,25,32,28,19,24],bronze.md,9,metal);
  stroke(s,[12,17,19,20,31,18,45,21,53,17],gold.lt,3,9,metal);
  gem(s,32,22,6,gold,10,false);
  gem(s,32,22,4,jade,11,false);
  stroke(s,[45,23,46,29,51,33,49,43],red.b,3,12);
  stroke(s,[45,23,46,29,51,33],ember.lt,1,12);
  box(s,47,34,6,4,gold,13,metal);
}
function coil(s) {
  plinth(s,crystal);
  box(s,24,33,16,24,ink,5);
  for (const x of [10,46]) {
    box(s,x,25,8,33,bronze,6,metal);
    for (const y of [31,37,43]) box(s,x-2,y,12,5,crystal,7,metal);
    gem(s,x+4,21,6,gold,8,false);
    gem(s,x+4,21,4,ice,8,false);
  }
  for (let y=35;y<55;y+=7) box(s,19,y,26,5,bronze,9,metal);
  gem(s,32,21,15,crystal,10,false);
  gem(s,32,20,9,ice,11,false);
  gem(s,32,19,5,plum,12,false);
  stroke(s,[8,17,15,13,17,16,25,12],ice.lt,2,13,MAT.CRYSTAL);
  stroke(s,[41,13,44,17,51,11,52,15,57,16],ice.hi,2,13,MAT.CRYSTAL);
}
function valve(s) {
  plinth(s,ember);
  for (const x of [9,45]) {
    box(s,x,24,10,35,ink,5,metal);
    box(s,x-2,20,14,7,bronze,6,metal);
    box(s,x-2,53,14,7,bronze,6,metal);
    for (let i = 0; i < 3; i++) box(s,x+2+i,14-i*5,5-i,5,stone,7);
  }
  box(s,18,12,28,45,bronze,8,metal);
  box(s,21,16,22,16,ink,9,metal);
  for (let n = 0; n < 5; n++) {
    s.rect(23+n*4,20,2,6,n<3?jade.lt:ember.lt,9);
  }
  stroke(s,[32,29,36,23],gold.hi,2,9);
  box(s,20,30,24,26,ink,9);
  for (let i = 0; i < 4; i++) stroke(s,[32,43,...spoke(32,43,14,i*2+1)], red.lt,4,10,metal);
  octagon(s,32,43,15,red,11,5);
  gem(s,32,43,6,gold,12,false);
  rivet(s,32,43,bronze,13);
}
function censer(s) {
  plinth(s,plum);
  for (const x of [18,40]) box(s,x,44,6,14,gold,5,metal);
  stroke(s,[20,38,6,33,8,24,14,28,12,31],bronze.b,4,6,metal);
  stroke(s,[44,38,58,33,56,24,50,28,52,31],bronze.b,4,6,metal);
  face(s,[11,31,53,31,49,46,42,52,22,52,15,46],plum.md,7,metal);
  face(s,[11,31,32,31,28,49,19,46],plum.b,7,metal);
  box(s,12,30,40,6,gold,8,metal);
  box(s,21,49,22,5,bronze,8,metal);
  gem(s,32,42,7,gold,9,false);
  gem(s,32,42,4,plum,10,false);
  for (const x of [21,43]) rivet(s,x,40,gold,9);
  face(s,[22,30,16,19,24,22,23,9,30,14,37,4,36,17,45,12,42,24,48,21,43,30],plum.lt,11,MAT.CRYSTAL);
  face(s,[26,30,22,23,30,26,31,17,35,23,40,19,37,30],ice.hi,12,MAT.CRYSTAL);
}
function star(s) {
  plinth(s,ice);
  octagon(s,32,32,23,jade,5,3);
  stroke(s,[8,23,25,29,50,46,55,46,52,39],gold.b,3,6,metal);
  for (let i=0;i<4;i++) {
    const [x,y] = spoke(32,32,23,i*2+1);
    gem(s,x,y,4,gold,7,false);
  }
  for (let i = 0; i < 4; i++) {
    const point = n => spoke(32,32,10,i*2+n);
    const tip = spoke(32,32,26,i*2);
    face(s,[32,32,...point(-1),...tip],ice.hi,8,MAT.CRYSTAL);
    face(s,[32,32,...point(1),...tip],ice.b,8,MAT.CRYSTAL);
  }
  gem(s,32,32,10,gold,9,false);
  gem(s,32,32,7,jade,10,false);
  gem(s,32,31,3,ice,11,false);
}
function pennant(s) {
  box(s,9,65,46,8,stone,1);
  box(s,13,61,38,6,bronze,2,metal);
  gem(s,42,62,7,jade,3,false);
  box(s,19,9,7,56,timber,3);
  for (const y of [13,39,49,56]) box(s,18,y,9,5,bronze,4,metal);
  gem(s,22,9,6,gold,5,false);
  face(s,[23,15,36,11,49,14,57,11,53,24,58,35,46,38,36,35,23,40],jade.md,6);
  face(s,[23,15,36,11,40,34,23,40],jade.b,6);
  face(s,[49,14,57,11,53,24,58,35,48,37],jade.b,6);
  stroke(s,[23,15,36,11,49,14,56,12],gold.lt,2,6);
  stroke(s,[24,39,37,34,48,37,57,35],gold.b,2,6);
  gem(s,38,24,8,gold,7,false);
  gem(s,38,23,4,ice,8,false);
  stroke(s,[18,16,12,22,14,36,7,41],red.b,4,9);
  stroke(s,[17,16,11,22,13,36,7,41],gold.lt,1,9);
}
function coffer(s) {
  box(s,7,62,50,9,timber,1);
  box(s,10,37,45,29,timber,2);
  for (let y=44; y<66; y+=6) stroke(s,[11,y,53,y],timber.md,1,2);
  for (const x of [14,45]) box(s,x,38,6,30,bronze,3,metal);
  box(s,7,31,50,12,jade,4,metal);
  for (const x of [10,49]) for (const y of [34,39,65]) rivet(s,x,y,gold,5);
  box(s,23,36,18,16,gold,6,metal);
  gem(s,32,44,6,jade,7,false);
  box(s,18,17,29,14,timber,8);
  box(s,23,12,18,6,bronze,9,metal);
  for (let i = 0; i < 4; i++) box(s,20+i*6,18,5,12,i<2?ice:gold,10);
}
export function registerSiegeArt(bank) {
  if (!bank.props) return;
  for (const [key, paint] of Object.entries({wheel, sword, coil, valve, censer, star, pennant, coffer})) {
    bank.props['siege_' + key] = art(64,80,paint);
  }
  const scene = bank.props;
  registerWatchArt(scene,{eaves,post,lattice,lantern,jar,smoke,cog});
  for (const key of ['water','blade','volt','fire','soul','orbit']) {
    scene['siege_field_'+key]=art(64,64,s=>fieldTile(s,key,false));
    scene['siege_field_'+key+'_ground']=art(64,64,s=>dangerGround(s,key));
    scene['siege_field_'+key+'_impact']=art(64,64,s=>fieldTile(s,key,true));
  }
  for (const id of ['qingyun','xuantian','mojia','chiyan','baigu','cybertianting']) {
    scene['siege_company_'+id]=art(112,88,s=>supplyVehicle(s,id));
    for(const i of [0,1]) for(let frame=0;frame<4;frame++) {
      scene['siege_coop_'+id+(i?'_south_':'_north_')+frame]=art(112,112,s=>reliefBench(s,id,i,frame));
    }
    for (const key of ['run','flank','post','grille','seal']) {
      const tile=art(72,80,s=>rampart(s,id,key));
      if (key==='post' && (id==='qingyun'||id==='xuantian')) tile.lamplights=[[22,45],[49,45]];
      scene['siege_fort_'+id+'_'+key]=tile;
    }
  }
  for (const kind of ['curb','rail','board','mat','stars']) {
    for (const dir of ['H','V']) scene['siege_quarter_'+kind+dir] = art(72,72,s=>paving(s,kind,dir==='V'));
  }
  for (const [key,paint] of Object.entries({rice,tea,tools,grill,herb,sails,wine,armory,motor,mortar,salve,etch})) {
    for (let f=0;f<4;f++) scene['siege_town_'+key+'_'+f] = art(96,112,s => paint(s,f));
  }
  scene.siege_town_lamp = art(64,80,s => gateLamp(s,true));
  scene.siege_town_dark = art(64,80,s => gateLamp(s,false));
  scene.siege_town_bridge = art(64,64,s => crossing(s,false));
  scene.siege_town_track = art(64,64,s => crossing(s,true));
  scene.siege_town_frame = art(96,112,workFrame);
  scene.siege_town_ruin = art(64,80,ruin);
  for(const [key,[w,h,paint]] of Object.entries(quarterProps)) scene['siege_quarter_'+key] = art(w,h,paint);
}

// 驻城街景。六处街市用摊檐、货架和桅帆区分；六处作坊以各自的机器为轮廓。
const canvas = ramp('#d6c693',{ warm:'#fffbdc',cool:'#503336' });
const slate = ramp('#465f76',{ warm:'#c9dbee',cool:'#10142d' });
const glaze = ramp('#257984',{ warm:'#c2efdd',cool:'#11233f' });
const leafy = ramp('#5c9948',{ warm:'#d8f588',cool:'#112c39' });
const brick = ramp('#ac4d2c',{warm:'#ffe799',cool:'#39182c'});
const sine = [0,1,0,-1];

function base(s, p = stone) {
  s.box25D(10,85,76,10,10,p,1,metal);
  s.box25D(7,84,82,6,5,slate,2,metal,{rivets:true});
  s.box25D(31,97,34,7,3,p,3,metal);
  for (const x of [12,22,66,76]) box(s,x,94,7,10,bronze,3,metal);
  for (const x of [15,25,69,79]) rivet(s,x,98,gold,4);
}
function post(s,x,y,h,p=timber) {
  s.box25D(x,y,8,h-3,3,p,4);
  for (const a of [y+2,y+h-9]) {
    box(s,x-1,a,10,7,bronze,5,metal);
    rivet(s,x+3,a+3,gold,6);
  }
}
function smoke(s,x,y,f,part=13) {
  for(let i=0;i<3;i++) {
    const phase=(i+f)&3;
    const py=y-5*i-f;
    stroke(s,[x+sine[phase]*2,py,x+2*sine[(phase+1)&3],py-4],i===0?canvas.lt:ice.b,2,part,MAT.SPARKLE);
  }
}
function lantern(s,x,y,f,part=8,lit=true) {
  const a=sine[f];
  const p=lit?ember:slate;
  stroke(s,[x,y-14,x+a,y-6],bronze.b,2,part);
  x+=a;
  stroke(s,[x,y+6,x-a,y+14],lit?gold.b:slate.md,2,part);
  box(s,x-5,y-8,11,16,bronze,part,metal);
  box(s,x-7,y-5,15,11,p,part+1);
  for(const k of [-3,0,3]) s.rect(x+k,y-4,2,8,lit?gold.lt:slate.b,part+2);
  if(lit) s.rect(x-3,y-3,2,5,canvas.hi,part+2);
}
function gateLamp(s,lit) {
  s.box25D(16,63,32,8,3,stone,1);
  post(s,28,30,36,slate);
  s.box25D(19,46,26,5,4,bronze,6,metal);
  s.box25D(21,23,22,19,4,lit?gold:slate,7);
  for(const x of [20,27,35,42]) box(s,x,24,3,21,timber,8);
  if(lit) {
    gem(s,32,35,9,ember,9,false);
    gem(s,32,34,5,canvas,10,false);
  } else {
    gem(s,32,35,9,ink,9,false);
    gem(s,32,34,5,slate,10,false);
  }
  s.roof25D(12,13,40,14,glaze,11);
  box(s,19,11,26,5,bronze,12,metal);
  gem(s,32,9,5,lit?gold:slate,13,false);
}
function crossing(s,track) {
  s.box25D(3,6,58,45,6,track?slate:timber,1);
  for (let x=4;x<59;x+=8) {
    const p=track?slate:x%3?timber:bronze;
    box(s,x,9,7,45,p,2,metal,1);
    if (!track) stroke(s,[x+2,21,x+3,29,x+2,36],timber.md,1,3);
  }
  for(const y of [11,46]) {
    box(s,3,y,58,6,track?ice:bronze,4,metal);
    if(track) s.line(6,y+2,55,y+2,jade.b,4,metal);
    for(const x of [8,55]) rivet(s,x,y+2,gold,5);
  }
  for (let x=10;x<55;x+=13) s.rect(x,54,7,3,ink.md,5);
}
function ruin(s) {
  stroke(s,[11,66,23,32,30,29],timber.md,7,1);
  stroke(s,[9,64,21,32],timber.lt,2,2);
  stroke(s,[8,45,46,67],timber.b,7,2);
  for(const [i,[x,y,r]] of [[42,52,14],[29,48,9],[18,58,12],[32,61,13],[48,65,8]].entries()) {
    const p=i%2?slate:stone;
    face(s,[x-r,y,x-4,y-r,x+r-2,y-4,x+r,y+6,x+4,y+9,x-r,y+7],p.md,3+i);
    face(s,[x-r,y,x-4,y-r,x+r-2,y-4,x-3,y+1],p.lt,3+i);
    face(s,[x-r,y,x-3,y+1,x+4,y+9,x-r,y+7],p.b,3+i);
  }
  stroke(s,[22,55,32,59,31,65,36,68],ink.md,2,9);
  box(s,10,68,44,6,stone,10);
}
function workFrame(s) {
  base(s);
  for(const x of [17,70]) post(s,x,31,57);
  for(const p of [[18,82,77,43],[19,43,77,82]]) {
    stroke(s,p,timber.dk,7,6);
    stroke(s,[p[0],p[1]-1,p[2],p[3]-1],timber.lt,3,6);
  }
  box(s,9,34,78,8,timber,7);
  for(const x of [20,74]) rivet(s,x,37,bronze,8);
  box(s,32,38,31,34,canvas,9);
  stroke(s,[38,57,47,47,57,57,57,65,39,65,39,57],glaze.b,3,10);
  box(s,45,58,6,8,timber,11);
  for(const y of [82,90]) box(s,12,y,44,7,timber,11);
  box(s,60,76,20,19,stone,12);
  rivet(s,71,84,bronze,13);
}

// 商贩半敞式挑棚，檐口随风微动。填货时留出冷色背墙与投影。
function canopy(s,p,f,high=0) {
  const y=39-high;
  for (const x of [15,73]) post(s,x,y-14,104-y);
  box(s,17,y+4,63,47,ink,7);
  for(const x of [21,34,48,62,74]) box(s,x,y+10,4,26,timber,8);
  for(let i=0;i<8;i++) {
    const x=5+i*11, c=i%2?p:canvas;
    const offset=sine[(f+i)&3];
    const fold=y+13+offset;
    face(s,[x,y+2,x+10,y+2,x+10,fold-4,x+5,fold,x,fold-4],c.md,10);
    face(s,[x,y+2,x+8,y+2,x+8,fold-5,x+4,fold-2,x,fold-5],c.b,10);
    const top=15+i*8;
    face(s,[top,y-19,top+8,y-19,x+11,y+2,x,y+2],c.b,11);
    face(s,[top,y-19,top+5,y-19,x+6,y-2,x,y+1],c.lt,11);
    stroke(s,[top,y-19,x+1,y+1],c.hi,1,12);
  }
  box(s,12,y-22,71,5,bronze,13,metal);
  box(s,12,76,73,12,timber,14);
  box(s,8,72,80,8,bronze,15);
}
function jar(s,x,y,r,p,j) {
  s.disc(x,y,r,r,p.md,j);
  s.disc(x-1,y-2,r-1,r-2,p.b,j);
  s.disc(x-3,y-3,r-4,r-4,p.lt,j);
  s.rect(x-5,y-5,3,4,p.hi,j);
  box(s,x-5,y-r-3,11,6,p,j+1);
  s.line(x-3,y-r-1,x+3,y-r-1,p.dk,j+1);
}
function rice(s,f) {
  base(s);
  canopy(s,brick,f);
  for(const [i,x] of [25,48,69].entries()) {
    const y=i===1?59:64;
    jar(s,x,y,11,canvas,16+i*3);
    box(s,x-10,y-2,21,5,timber,18+i*3);
    gem(s,x,y,5,gold,19+i*3,false);
  }
  s.box25D(14,78,60,11,5,timber,25);
  for(let x=19;x<71;x+=6) {
    s.rect(x,79,5,3,gold.lt,26);
    s.rect(x+2,78,3,2,canvas.hi,26);
  }
  lantern(s,80,56,f,27);
}
function tea(s,f) {
  base(s);
  canopy(s,leafy,f,8);
  const c=glaze;
  stroke(s,[37,63,22,55,23,48,29,50],c.lt,4,16);
  stroke(s,[54,54,68,49,74,56,69,64,55,63],bronze.b,5,16);
  jar(s,47,58,15,c,17);
  box(s,36,41,23,5,bronze,20);
  gem(s,47,39,5,gold,21,false);
  smoke(s,22,46,f,22);
  for(const x of [23,65]) {
    box(s,x-7,67,15,10,canvas,23);
    box(s,x-8,65,17,5,glaze,24);
    s.rect(x-5,66,10,2,leafy.b,25);
  }
}
function cog(s,x,y,r,f,p,j) {
  const step=f/4;
  for(let i=0;i<8;i++) {
    const [a,b] = spoke(x,y,r+1,i+step);
    box(s,a-3,b-3,7,7,p,j,metal);
    stroke(s,[x,y,a,b],p.b,4,j,metal);
  }
  s.disc(x,y,r,r,p.md,j+1,metal);
  s.disc(x-1,y-1,r-2,r-2,p.lt,j+1,metal);
  s.disc(x,y,r-5,r-5,ink.md,j+1,metal);
  for(let i=0;i<4;i++) stroke(s,[x,y,...spoke(x,y,r-3,2*i+step)],p.b,4,j+2,metal);
  gem(s,x,y,6,p,j+3,false);
}
function tools(s,f) {
  base(s);
  for(const x of [16,72]) post(s,x,19,65);
  box(s,12,23,72,9,bronze,7,metal);
  stroke(s,[22,30,22,53,49,53,49,28],bronze.b,3,8);
  for(const [x,y] of [[33,44],[17,57],[54,47]]) {
    stroke(s,[x,y,x+11,y+32],timber.lt,5,9);
    s.box25D(x-7,y-6,21,9,3,ice,10,metal);
  }
  s.box25D(13,73,69,13,4,timber,11);
  cog(s,67,62,19,f,bronze,12);
  cog(s,34,73,12,0,slate,17);
  lantern(s,80,40,f,21);
}
function grill(s,f) {
  base(s,brick);
  canopy(s,red,f,8);
  box(s,13,57,70,25,brick,16);
  box(s,18,58,60,25,ink,17);
  for(let i=0;i<7;i++) {
    const x=22+i*8,y=68+3*sine[(i+f)&3];
    face(s,[x-4,77,x,y-7,x+4,70,x+4,78],ember.b,18);
    face(s,[x-3,78,x,y,x+3,78],gold.lt,19);
  }
  for(const y of [51,59]) {
    box(s,8,y,80,4,bronze,20,metal);
    for(const x of [25,37,49,61]) box(s,x,y-2,10,8,brick,21);
  }
  smoke(s,39,48,f,24);
  lantern(s,17,48,f,25);
  lantern(s,78,48,(f+2)&3,25);
}
function herb(s,f) {
  base(s);
  for(const x of [14,74]) post(s,x,26,58);
  for(const y of [28,53,78]) s.box25D(9,y,78,6,3,timber,7);
  for(let i=0;i<4;i++) {
    const x=25+i*16,y=45+sine[(f+i)&3];
    stroke(s,[x,29,x+2,y],gold.b,3,8);
    for(const d of [-1,1]) face(s,[x,y-7,x+7*d,y-10,x+4*d,y,x,y+5],i%2?leafy.lt:jade.b,9,MAT.ORGANIC);
  }
  for(const x of [23,48,72]) {
    jar(s,x,69,10,canvas,12);
    gem(s,x,69,5,x===48?red:leafy,14,false);
  }
  s.roof25D(4,14,88,20,leafy,17);
  box(s,16,11,64,5,timber,18);
  lantern(s,84,48,f,19);
}
function sails(s,f) {
  base(s,slate);
  post(s,45,10,74,slate);
  const billow=sine[f]*2;
  face(s,[42,12,42,62,6,62,20+billow,32],canvas.b,8);
  face(s,[42,12,35,56,9,56,20+billow,32],canvas.lt,8);
  face(s,[54,19,76+billow,36,88,56,54,56],glaze.b,8);
  for(const y of [36,45,54]) {
    stroke(s,[42,y-3,30,y,25+billow-(y-36)*0.5,y-1],timber.md,2,9);
    stroke(s,[54,y-4,64,y,77+billow+(y-36)*0.5,y-1],gold.b,2,9);
  }
  face(s,[49,10,73,9+billow,69,11,76,16,50,17],red.b,10);
  gem(s,49,8,5,gold,10,false);
  face(s,[5,61,20,65,77,65,91,58,81,81,66,88,22,88,12,79],glaze.md,11,metal);
  stroke(s,[6,61,21,68,76,68,90,59],gold.lt,4,12);
  for(const x of [24,35,62,73]) gem(s,x,76,5,ice,13,false);
  gem(s,48,75,11,gold,14,false);
  gem(s,48,75,7,jade,15,false);
}

function pipe(s,path,p,j) {
  stroke(s,path,p.dk,9,j,metal);
  stroke(s,path.map(v=>v-1),p.b,6,j,metal);
  stroke(s,path.map(v=>v-2),p.lt,2,j,metal);
}
function wine(s,f) {
  base(s);
  post(s,19,26,64);
  pipe(s,[22,60,22,19,62,19,62,45],bronze,6);
  s.box25D(11,16,25,8,3,brick,7,metal,{rivets:true});
  s.roof25D(42,16,40,19,glaze,8);
  jar(s,54,63,25,brick,10);
  box(s,38,35,32,11,red,12);
  stroke(s,[35,53,54,64,73,53],gold.b,4,13);
  gem(s,54,66,10,red,14,false);
  s.stamp(['..g..','ggggg','..g..','.ggg.','g.g.g','..g..'],{g:canvas.hi},52,63,15,metal);
  jar(s,22,75,13,glaze,16);
  box(s,16,57,14,7,red,18);
  for (let i=0;i<2;i++) {
    const y=32+((f+2*i)%4)*6;
    s.disc(17,y,2,3,ice.lt,19,MAT.SPARKLE);
  }
  smoke(s,38,34,f,20);
}
function armory(s,f) {
  base(s,slate);
  for (const [x,d] of [[19,1],[76,-1]]) {
    stroke(s,[x+16*d,85,x,29],timber.lt,5,5);
    face(s,[x-7,32,x-d*4,6,x+7,32,x,37],ice.md,6,metal);
    face(s,[x-7,32,x-d*4,6,x,34],ice.hi,6,metal);
    stroke(s,[x,34,x+12*d,31+sine[f],x+17*d,37],red.b,5,7);
  }
  box(s,15,55,66,27,timber,8);
  box(s,9,53,78,8,bronze,9);
  box(s,8,77,80,8,bronze,9);
  for(const x of [21,74]) {
    s.box25D(x-8,50,17,16,4,slate,10,metal);
    box(s,x-5,61,13,7,ink,11);
    box(s,x-1,54,4,15,gold,12,metal);
  }
  face(s,[27,34,47,24,69,34,69,63,61,79,47,92,34,79,27,63],bronze.md,13,metal);
  face(s,[30,37,47,28,66,37,66,62,58,76,47,87,37,76,30,62],glaze.b,14,metal);
  face(s,[30,37,47,28,47,83,37,76,30,62],glaze.lt,14,metal);
  for(const x of [32,64]) for (const y of [41,56]) rivet(s,x,y,gold,15);
  gem(s,48,57,14,gold,16,false);
  gem(s,48,56,9,ice,17,false);
  const x=40+4*f;
  stroke(s,[x-4,57,x,52,x+4,57],canvas.hi,2,18,MAT.SPARKLE);
}
function motor(s,f) {
  base(s,slate);
  for(const x of [12,77]) post(s,x,29,60,slate);
  box(s,10,53,76,25,glaze,7,metal);
  s.box25D(8,22,80,10,6,slate,8,metal,{rivets:true});
  for(const x of [16,32,48,64]) box(s,x,20,9,10,bronze,9,metal);
  const crank=60+sine[f]*8;
  box(s,63,37,10,crank-31,ice,10,metal);
  s.box25D(52,crank-4,30,10,5,bronze,11,metal);
  box(s,53,79,29,9,slate,12,metal);
  cog(s,33,61,22,f,bronze,13);
  const [x,y] = spoke(33,61,13,f*2);
  stroke(s,[x,y,67,crank],ink.dk,9,18,metal);
  stroke(s,[x,y-1,67,crank-1],ice.b,5,19,metal);
  for(const [a,b] of [[x,y],[67,crank]]) gem(s,a,b,5,bronze,20,false);
}
function mortar(s,f) {
  base(s,brick);
  box(s,19,42,55,42,brick,5);
  for(const x of [15,67]) post(s,x,37,47,slate);
  box(s,12,47,72,10,bronze,6,metal);
  for(const n of [-16,16]) {
    const x=48+n;
    const dy=n<0?0:7;
    stroke(s,[x-6,67,x+1,22+dy],ink.dk,24,7,metal);
    stroke(s,[x-7,66,x,22+dy],slate.b,20,8,metal);
    stroke(s,[x-12,65,x-6,22+dy],ice.b,4,8,metal);
    s.disc(x+1,22+dy,13,10,bronze.md,9,metal);
    s.disc(x,21+dy,13,9,gold.lt,10,metal);
    s.disc(x+1,22+dy,9,6,ink.dk,11,metal);
    s.rect(x-3,23+dy,9,2,ember.md,12);
    box(s,x-14,38+dy,24,7,bronze,13,metal);
  }
  for(const x of [21,75]) cog(s,x,77,12,0,slate,14);
  box(s,28,67,40,19,brick,18);
  box(s,32,71,33,11,ink,19);
  for(let n=0;n<5;n++) box(s,35+n*6,73,4,7,n<=f?ember:bronze,20);
  smoke(s,66,27,f,22);
}
function salve(s,f) {
  base(s);
  stroke(s,[17,35,17,11,28,11],bronze.b,4,3,metal);
  gem(s,28,11,5,leafy,4,false);
  for(const [i,x] of [15,73].entries()) {
    const p=i?plum:leafy;
    post(s,x,26,57);
    s.box25D(x-6,32,20,22,5,p,6,metal);
    box(s,x-1,28,10,8,canvas,7);
    box(s,x-6,55,20,9,bronze,8);
    gem(s,x+4,45,6,canvas,9,false);
  }
  box(s,26,77,46,12,stone,10);
  jar(s,48,63,23,glaze,11);
  box(s,25,53,46,7,bronze,13,metal);
  s.disc(48,50,24,9,bronze.lt,14,metal);
  s.disc(48,51,22,6,ink.md,15);
  s.disc(48,53,20,4,leafy.lt,16);
  const rod=35+sine[f]*6, y=24+sine[(f+1)&3]*6;
  stroke(s,[46,52,rod,y],ink.md,12,17);
  stroke(s,[45,51,rod-1,y],canvas.b,9,18);
  stroke(s,[43,48,rod-4,y-1],canvas.hi,2,19);
  gem(s,48,71,10,gold,20,false);
  gem(s,48,70,6,leafy,21,false);
  smoke(s,59,47,f,23);
}
function etch(s,f) {
  base(s,slate);
  const t=f*2+0.5;
  octagon(s,48,44,33,glaze,5,8);
  octagon(s,48,44,23,bronze,6,4);
  for (let i=0;i<4;i++) {
    const [x,y]=spoke(48,44,32,i*2+0.5);
    gem(s,x,y,8,bronze,7,false);
    gem(s,x,y,4,i===f?gold:ice,8,false);
  }
  s.box25D(11,64,74,17,7,slate,9,metal,{rivets:true});
  box(s,19,61,58,8,glaze,10);
  for(const x of [24,31,38,55,62,69]) box(s,x,74,4,10,jade,11);
  face(s,[34,43,47,16,62,43,48,64],plum.md,12,MAT.CRYSTAL);
  face(s,[34,43,47,16,48,64],plum.lt,12,MAT.CRYSTAL);
  face(s,[38,42,47,21,54,40,48,54],ice.b,13,MAT.CRYSTAL);
  const [x,y]=spoke(48,44,32,t);
  stroke(s,[x,y,48,43],ice.hi,2,14,MAT.SPARKLE);
  gem(s,x,y,6,jade,15,false);
  gem(s,48,44,6,gold,16,false);
}

// 城居。瓦垄顺屋面下落，檐脊在飞角处抬起；同一盏小灯芯挂在檐下、门楣和塔台。
const plaster = ramp('#cfcfc1',{warm:'#fffdda',cool:'#25283a'});
const pineLeaf = ramp('#3c815f',{warm:'#d7ee96',cool:'#11233c'});
const creek = ramp('#2d5365',{warm:'#a4ccce',cool:'#132034'});
const oxblood = ramp('#903f34',{warm:'#ffcd86',cool:'#2d192d'});
const ash = ramp('#655563',{warm:'#cfc0b1',cool:'#150f29'});
const rust = ramp('#c66634',{warm:'#fff0a7',cool:'#501c28'});
const sand = ramp('#bd955a',{warm:'#ffebae',cool:'#421c31'});
const saffron = ramp('#eda740',{warm:'#fffcdb',cool:'#762330'});
const haze = ramp('#5d698b',{warm:'#d2eadf',cool:'#18122f'});

const quarterProps = {
  home:[144,128,s=>tiledHouse(s,false)], inn:[152,168,s=>tiledHouse(s,true)], wharf:[144,128,wharfHouse],
  beacon:[96,176,fireBeacon], hall:[160,160,temple], gate:[192,136,s=>mountainGate(s,false)],
  orbitGate:[192,136,s=>mountainGate(s,true)], wick:[32,32,streetWick],
  sign:[56,96,tavernSign], shade:[144,42,contactShade], smallShade:[76,42,contactShade],
  broken:[128,104,weatheredWalls], pots:[72,64,flowerPot], jars:[80,72,jars], creel:[72,72,fisherBasket],
  airing:[112,84,airing], fishLine:[112,80,fishLine], crate:[72,72,cargoCrate], cart:[104,86,handcart],
  garden:[88,72,herbBed], mound:[88,72,oldTomb], winch:[80,72,workWinch],
  swords:[80,80,spareSwords], capacitor:[80,80,powerCarton],
  barge:[152,112,canalBarge], cutter:[168,112,starRunner],
  shrine:[144,132,hillsideShrine], stoneLantern:[72,132,vigilLamp],
  orbital:[160,148,orbitalHome], spire:[96,160,starSpire],
  willow:[128,152,riverWillow], pine:[112,160,cliffPine],
  furnace:[96,144,furnaceTower], tent:[144,128,redTent], mill:[144,152,waterMill], gantry:[144,144,crane],
};

function eaves(s,x,y,w,h,p,j,trim=bronze) {
  const a = Math.round(w*0.14);
  const r=x+w, b=y+h;
  const ridge=[x+a-5,y-4,x+a+5,y,r-a-6,y,r-a+5,y-4];
  // 披水瓦面与檐口下的深色椽木。
  face(s,[x+a,y,r-a,y,r-2,b-4,r-6,b+5,r-15,b+8,x+15,b+8,x+5,b+4,x+2,b-5],timber.dk,j);
  s.roof25D(x+3,y+2,w-6,h-2,p,j+1,0,{eaveFlare:a-3,tileStep:6,noRidge:true});
  for(let i=x+13;i<r-10;i+=8) {
    s.rect(i,b,6,6,timber.md,j+2);
    s.rect(i,b+2,3,3,bronze.b,j+2);
  }
  for(const [u,d] of [[x,1],[r,-1]]) {
    face(s,[u,b-11,u+8*d,b-6,u+23*d,b-3,u+20*d,b+1,u+7*d,b-2],p.lt,j+3);
    stroke(s,[u,b-12,u+8*d,b-7,u+24*d,b-4],p.hi,2,j+3);
    box(s,u+d*2-3,b-14,6,8,trim,j+4,metal);
  }
  const lip=[x+1,b-7,x+9,b-2,x+22,b+1,r-22,b+1,r-9,b-2,r-1,b-7];
  stroke(s,lip,p.dk,6,j+4);
  stroke(s,lip,p.lt,2,j+4);
  stroke(s,ridge,p.dk,7,j+5);
  stroke(s,ridge,p.b,4,j+5);
  stroke(s,ridge.map((v,i)=>i%2?v-2:v),p.lt,2,j+5);
  for(const u of [x+a-5,r-a+5]) gem(s,u,y-5,4,trim,j+6,false);
}
function lattice(s,x,y,w,h,j,shade=saffron) {
  box(s,x-2,y-3,w+4,h+6,timber,j);
  box(s,x,y,w,h,ink,j+1);
  s.rect(x+2,y+2,w-4,h-4,shade.b,j+2);
  s.rect(x+2,y+3,Math.floor(w*0.55),h-7,shade.lt,j+2);
  for(let a=x+5;a<x+w-3;a+=6) s.rect(a,y+1,2,h-1,timber.md,j+3);
  for(const v of [y+6,y+h-7]) s.rect(x,v,w,2,timber.md,j+3);
  box(s,x-4,y+h+1,w+8,4,bronze,j+4);
}
function porch(s,x,y,j,p=oxblood) {
  s.box25D(x-20,y-41,40,37,4,timber,j);
  for(const u of [x-16,x+1]) {
    box(s,u,y-36,15,36,p,j+1);
    box(s,u+3,y-33,9,16,p,j+2);
    for(const v of [y-31,y-19,y-5]) rivet(s,u+5,v,bronze,j+3);
  }
  for(const u of [x-5,x+4]) gem(s,u,y-13,3,gold,j+4,false);
  for(let i=0;i<3;i++) s.box25D(x-20-i*3,y+i*4,40+6*i,4,3,stone,j+5+i);
}
function tiledHouse(s,loft=false) {
  const b=s.h-8, mid=s.w/2, j=16;
  for(const x of [mid-53,mid-26,mid+19,mid+46]) s.box25D(x,b-36,8,32,4,timber,1);
  s.box25D(mid-60,b-23,120,10,9,creek,2);
  s.box25D(mid-52,b-77,104,53,6,loft?oxblood:plaster,3);
  box(s,mid-57,b-22,114,9,timber,4);
  for(const x of [mid-54,mid-22,mid+14,mid+46]) post(s,x,b-72,57,loft?oxblood:timber);
  for(const x of [mid-43,mid+25]) lattice(s,x,b-48,18,21,6,loft?saffron:creek);
  porch(s,mid,b-15,8,loft?timber:oxblood);
  if (loft) {
    s.box25D(mid-42,b-131,84,62,5,plaster,j);
    for(const x of [mid-44,mid+36]) post(s,x,b-125,60,oxblood);
    for(const x of [mid-30,mid-8,mid+14]) lattice(s,x,b-106,16,22,18);
    for(let x=mid-40;x<=mid+40;x+=10) box(s,x-2,b-88,5,21,oxblood,23);
    box(s,mid-47,b-90,94,5,bronze,24);
    eaves(s,mid-60,b-144,120,28,creek,25);
    eaves(s,mid-69,b-73,138,18,glaze,32);
    for(const x of [mid-55,mid+55]) lantern(s,x,b-39,0,39);
    box(s,mid-21,b-57,42,15,ink,42);
    for(const x of [mid-12,mid,mid+12]) gem(s,x,b-50,4,gold,43,false);
  } else {
    box(s,mid+27,b-105,15,30,plaster,17);
    box(s,mid+24,b-108,21,6,creek,18);
    eaves(s,mid-66,b-94,132,36,creek,20);
    box(s,mid-20,b-58,40,12,creek,28);
    gem(s,mid,b-52,6,glaze,29,false);
    lantern(s,mid-55,b-42,0,30);
    jar(s,mid+50,b-17,9,brick,35);
  }
}
function wharfHouse(s) {
  for(const x of [18,51,87,120]) post(s,x,66,54);
  box(s,11,70,122,36,timber,7);
  box(s,18,34,108,57,ink,8);
  for(const x of [24,50,78,107]) {
    box(s,x,33,9,55,timber,9);
    s.box25D(x-10,64,26,22,5,bronze,10);
    stroke(s,[x-7,71,x+10,86],timber.md,3,11);
    stroke(s,[x-7,86,x+10,71],timber.lt,3,11);
  }
  box(s,5,92,134,8,timber,12);
  for(let i=0;i<4;i++) box(s,14+i*37,80,6,25,timber,13);
  box(s,9,81,126,4,bronze,14);
  eaves(s,6,24,132,27,glaze,15);
  for(const x of [15,128]) lantern(s,x,68,0,22);
  for(const y of [104,110,116]) box(s,51,y,42,5,timber,26);
}
function fireBeacon(s) {
  s.box25D(8,150,80,10,9,stone,1);
  face(s,[14,157,31,51,65,51,81,157],plaster.md,2);
  face(s,[14,156,31,51,56,52,57,156],plaster.b,2);
  face(s,[14,155,31,51,43,51,31,155],plaster.lt,2);
  for(const [x,y] of [[21,112],[27,73]]) {
    face(s,[x,y,96-x,y,99-x,y+15,x-3,y+15],oxblood.md,3);
    face(s,[x,y,55,y,56,y+14,x-2,y+14],brick.b,3);
    stroke(s,[x,y,51,y],brick.lt,2,3);
  }
  for(const y of [86,134]) lattice(s,39,y,16,16,4,creek);
  box(s,16,58,64,7,oxblood,8);
  box(s,22,22,52,37,bronze,9);
  box(s,26,26,44,30,saffron,10);
  for(const x of [29,38,54,64]) box(s,x,26,4,32,oxblood,11);
  s.disc(48,43,6,10,canvas.hi,12,MAT.SPARKLE);
  eaves(s,8,14,80,17,creek,13);
  for(let x=13;x<=83;x+=14) box(s,x-2,52,5,19,oxblood,20);
  for(const y of [51,66]) box(s,9,y,78,5,bronze,21);
}
function mountainGate(s,sky=false) {
  const p=sky?haze:oxblood,trim=sky?ice:gold;
  for(const x of [32,160]) {
    s.box25D(x-21,111,42,10,8,stone,1,metal);
    s.box25D(x-17,104,34,9,6,sky?creek:bronze,2,metal);
    box(s,x-11,33,22,76,p,3);
    for (const y of [41,88,100]) box(s,x-14,y,28,8,sky?glaze:bronze,4,metal);
    if(sky) {
      face(s,[x-26,97,x-22,39,x-5,13,x+7,22,x-15,58,x-14,92],haze.b,5,metal);
      stroke(s,[x-24,93,x-19,48,x-8,32],ice.lt,3,6,metal);
      gem(s,x,66,9,jade,7,false);
      gem(s,x,65,5,ice,8,false);
    } else {
      box(s,x-7,43,14,40,ink,6);
      for(const y of [52,63,74]) gem(s,x,y,4,gold,7,false);
    }
  }
  for(const [x,d] of [[32,1],[160,-1]]) {
    stroke(s,[x,61,x+25*d,35],p.md,10,7);
    stroke(s,[x,58,x+25*d,33],trim.b,3,8);
  }
  s.box25D(13,29,166,11,7,p,9,metal);
  if(sky) {
    face(s,[10,41,23,16,63,10,67,16,125,16,129,10,169,16,182,41,128,34,64,34],haze.b,10,metal);
    stroke(s,[14,39,26,19,62,14,70,19,122,19,128,14,168,19,178,39],ice.lt,3,11,metal);
    for(const x of [24,137]) s.box25D(x,24,31,8,3,glaze,12,metal,{rivets:true});
    gem(s,96,27,21,glaze,13,false);
    gem(s,96,26,14,ice,14,false);
    gem(s,96,26,8,crystal,15,false);
  } else {
    eaves(s,7,14,178,22,creek,10);
    box(s,70,33,52,25,bronze,18);
    box(s,74,36,44,18,glaze,19);
    for(const x of [83,96,109]) gem(s,x,45,5,gold,20,false);
    for(const x of [55,137]) lantern(s,x,56,0,21);
  }
}
function temple(s) {
  s.box25D(8,126,144,16,7,stone,1);
  for(const x of [20,48,104,132]) post(s,x,43,87,oxblood);
  box(s,23,43,114,85,oxblood,7);
  for(const x of [31,100]) lattice(s,x,79,28,32,8);
  porch(s,80,126,13,ink);
  eaves(s,19,15,122,27,glaze,21);
  eaves(s,6,44,148,22,creek,28);
  box(s,62,66,36,16,bronze,35,metal);
  box(s,64,68,32,12,oxblood,36);
  gem(s,80,74,5,gold,37,false);
  for(const [x,d] of [[18,1],[142,-1]]) {
    stroke(s,[x,107,x+2*d,67],timber.b,4,38);
    face(s,[x-7,69,x+7,69,x+7,102,x,95,x-7,102],oxblood.b,39);
    stroke(s,[x,73,x,91],gold.b,2,40);
    lantern(s,x,115,0,41);
  }
  for(let i=0;i<3;i++) s.box25D(51-i*6,132+6*i,58+i*12,4,5,stone,44+i);
}

function streetWick(s) {
  s.disc(16,21,5,4,saffron.b,1,MAT.NO_OUTLINE|MAT.EMISSIVE);
  s.disc(15,20,3,3,saffron.lt,1,MAT.NO_OUTLINE|MAT.EMISSIVE);
  s.rect(14,18,2,5,canvas.hi,1,MAT.NO_OUTLINE|MAT.EMISSIVE);
}

// 每格在原画上恰好延续 64 像素。换向后重新落光，不把上沿亮边翻到底部。
function paving(s,kind,vertical) {
  const rect=(a,b,w,h,p,j)=>vertical ? box(s,b,a,h,w,p,j,0,1) : box(s,a,b,w,h,p,j,0,1);
  const dot=(a,b,p,j)=>vertical ? rivet(s,b,a,p,j) : rivet(s,a,b,p,j);
  if (kind==='board') {
    for (let i=0;i<5;i++) {
      const a=2+i*13, off=i===4?12:13;
      rect(a,4,off,61,i%2?timber:bronze,1);
      rect(a+3,13+i*3,2,20+i*3,timber,1);
      rect(a+8,27-i*2,2,17,bronze,1);
      for(const b of [9,59]) dot(a+6,b,bronze,2);
    }
  } else if (kind==='rail') {
    for(const a of [9,30,51]) {
      rect(a,6,9,57,timber,1);
      rect(a+3,13,2,38,bronze,1);
    }
    for(const b of [13,48]) {
      rect(2,b,64,8,slate,2);
      rect(2,b+1,64,3,stone,3);
      for(const a of [13,34,55]) dot(a,b+5,bronze,4);
    }
  } else if (kind==='stars') {
    for(const b of [7,55]) {
      rect(2,b,64,8,haze,1);
      rect(5,b+2,52,3,ice,2);
      rect(57,b+1,5,5,jade,3);
    }
    for(const a of [15,30]) {
      if(vertical) stroke(s,[25,a,35,a+8,45,a],ice.lt,3,3);
      else stroke(s,[a,25,a+8,35,a,45],ice.lt,3,3);
    }
  } else if (kind==='mat') {
    rect(2,7,64,56,oxblood,1);
    for(const b of [11,53]) {
      rect(2,b,64,5,sand,2);
      for(let a=4;a<65;a+=8) rect(a,b,4,4,brick,3);
    }
    for(const r of [14,9,4]) gem(s,34,35,r,r===9?oxblood:bronze,4,false);
  } else {
    for(let i=0;i<2;i++) {
      const a=2+i*32;
      const edge=vertical?28:50;
      rect(a,edge,32,14,creek,1);
      rect(a+1,edge+1,29,6,stone,2);
      dot(a+15,edge+4,bronze,3);
    }
  }
}

function riverWillow(s) {
  const m=MAT.ORGANIC;
  for(const [x,y] of [[29,141],[60,144],[94,141]]) {
    stroke(s,[61,119,x,y],timber.md,8,1,m);
    stroke(s,[59,118,x-2,y-2],timber.lt,2,1,m);
  }
  face(s,[44,140,58,119,53,83,33,51,56,66,70,50,65,89,72,120,84,141],timber.md,2,m);
  face(s,[46,140,59,112,53,81,49,65,59,74,64,111,53,137],timber.b,2,m);
  stroke(s,[58,86,74,65,92,60,104,41],timber.md,8,3,m);
  stroke(s,[56,77,73,62,90,58],timber.lt,3,3,m);
  s.canopy([[32,47,24,20],[46,30,25,17],[69,27,25,19],[95,43,24,24],
    [68,54,28,21],[36,60,23,17],[87,63,24,18]],pineLeaf,4);
  for(let i=0;i<17;i++) {
    const x=10+i*6, y=37+Math.round(16*Math.sin(i*0.6));
    const h=(x<45||x>79?66:40)+Math.round(Math.sin(i*2.41)*14);
    const p=i%3?leafy:pineLeaf;
    stroke(s,[x,y,x-3,y+h*0.4,x,y+h*0.7,x-4,y+h],p.md,4,5,m);
    stroke(s,[x-1,y-1,x-4,y+h*0.4,x-1,y+h*0.7,x-5,y+h-5],p.b,2,5,m);
    for(let k=0;k<h-5;k+=11) {
      const dx=x-3+Math.round(2*Math.sin(i+k));
      stroke(s,[dx,y+k,dx-3,y+k+5],p.lt,3,6,m);
      stroke(s,[dx+2,y+k+3,dx+4,y+k+7],p.b,2,6,m);
    }
  }
  s.canopy([[26,37,15,12],[41,30,17,12],[60,23,18,12],[78,32,22,14],[98,41,17,12]],leafy,7);
  s.canopy([[38,135,8,5],[45,131,6,7],[79,135,10,6]],pineLeaf,8);
}
function cliffPine(s) {
  const m=MAT.ORGANIC;
  s.box25D(49,51,14,95,3,timber,1,m);
  for(const [x,d] of [[32,-1],[80,1]]) {
    stroke(s,[56,129,x,148],timber.md,7,2,m);
    stroke(s,[53,128,x+d,147],timber.b,3,2,m);
  }
  for(let j=0;j<4;j++) {
    const y=74-j*22, r=48-j*8, stem=53+3*sine[j];
    const k=4+4*j,p=j===2?pineLeaf:glaze;
    const tips=[];
    for(let n=-5;n<=5;n++) {
      const x=stem+Math.round(r*n/5);
      const v=y+34+Math.round(4*Math.sin(2*n+j)-Math.abs(n)*1.3);
      tips.push(x,v);
    }
    const shape=[stem-2,y-2,stem-r*0.53,y+19,...tips,stem+r*0.52,y+15];
    face(s,shape,p.dk,k,m);
    face(s,shape.map((v,i)=>i%2?v-4:v),p.md,k+1,m);
    for(let n=0;n<=8;n+=2) {
      const a=n*2, x=tips[a], v=tips[a+1], x2=tips[a+4], v2=tips[a+5];
      const center=tips[a+2];
      const top=stem+Math.round((center-stem)*0.27);
      face(s,[top,y+4,x,v-3,center,tips[a+3],x2,v2-7],n<6?pineLeaf.b:p.b,k+2,m);
      face(s,[top,y+5,x,v-6,center-3,tips[a+3]-8],n<4?pineLeaf.lt:p.lt,k+2,m);
      stroke(s,[center,tips[a+3]-9,x+1,v-8],pineLeaf.md,2,k+3,m);
    }
  }
  s.canopy([[36,139,10,6],[44,135,7,8],[74,139,9,6]],pineLeaf,21);
}
function furnaceTower(s) {
  pipe(s,[22,108,10,83,10,44,50,44],bronze,1);
  pipe(s,[74,112,86,86,86,68,67,68],slate,1);
  for(const [i,x] of [27,50].entries()) {
    const top=9+17*i;
    box(s,x,top,19,68,brick,2);
    for(let y=top+7;y<71;y+=11) {
      s.rect(x,y,18,1,oxblood.md,3);
      s.rect(x+(y%2?4:10),y-6,1,6,oxblood.md,3);
    }
    for (const y of [top,top+19,top+38]) s.box25D(x-3,y,25,6,3,slate,4,metal,{rivets:true});
  }
  face(s,[12,106,23,57,72,57,84,106,84,132,12,132],oxblood.md,5);
  face(s,[12,106,24,57,45,57,53,132,12,132],rust.b,5);
  for(const [x,y] of [[18,56],[13,74],[7,122]]) s.box25D(x,y,96-x*2,9,6,slate,6,metal,{rivets:true});
  box(s,24,90,48,35,bronze,7);
  box(s,28,94,40,25,ink,8);
  for(let i=0;i<6;i++) {
    const x=31+i*6;
    face(s,[x,117,x+1,102+3*sine[i&3],x+6,98+3*sine[(i+1)&3],x+6,117],ember.b,9);
    face(s,[x,117,x+2,107+2*sine[(i+1)&3],x+5,117],saffron.lt,10);
  }
  for(let x=30;x<66;x+=9) box(s,x,98,4,21,slate,11,metal);
}
function redTent(s) {
  const m=MAT.ORGANIC;
  stroke(s,[71,9,71,76],timber.b,6,1);
  face(s,[73,9,96,6,110,10,119,7,113,16,120,21,103,24,77,20],brick.b,2);
  stroke(s,[75,11,95,8,110,12],gold.b,2,3);
  s.disc(71,111,60,9,sand.dk,3);
  for(const [x,d] of [[28,-1],[116,1]]) {
    stroke(s,[x,54,x+22*d,109],canvas.b,3,4);
    box(s,x+22*d-3,104,7,15,timber,5);
  }
  face(s,[24,59,119,59,128,109,107,118,34,118,16,109],oxblood.md,5,m);
  face(s,[24,59,65,57,51,115,31,113,17,109],rust.b,6,m);
  face(s,[49,112,72,54,94,112],ink.md,7);
  face(s,[23,64,69,62,58,84,34,106,29,112],sand.b,8);
  face(s,[74,62,119,63,122,111,97,104],sand.md,8);
  for(const [x,d] of [[71,-1],[73,1]]) {
    stroke(s,[x,61,x+d*8,86,x+d*23,113],canvas.lt,4,9);
    stroke(s,[x+d*15,66,x+d*29,85,x+d*43,103],brick.b,4,9);
    box(s,x+d*42-6,92,11,6,bronze,10);
  }
  for(let i=0;i<6;i++) {
    const x=12+i*20,p=i%2?oxblood:rust;
    const a=60+i*4;
    face(s,[a,26,a+4,26,x+20,62,x+17,70,x+10,74,x+2,70,x,62],p.b,11);
    face(s,[a,26,a+2,26,x+11,59,x,63],p.lt,11);
    stroke(s,[x,62,x+10,67,x+19,62],saffron.b,3,12);
  }
  box(s,60,22,24,8,bronze,13);
  gem(s,71,63,10,gold,14,false);
  gem(s,71,62,6,oxblood,15,false);
  lantern(s,104,76,0,16);
  box(s,47,112,50,9,sand,19);
}
function waterMill(s) {
  s.box25D(14,124,116,10,10,slate,1,metal,{rivets:true});
  s.box25D(19,52,102,73,7,timber,2);
  pipe(s,[117,78,131,72,131,42,98,42],slate,3);
  box(s,15,8,18,65,slate,3,metal);
  for(const y of [7,22,38]) box(s,12,y,24,6,bronze,4,metal);
  for(let i=0;i<3;i++) {
    const x=17+34*i;
    face(s,[x,58,x+4,30,x+39,59,x+37,66,x,66],creek.b,5,metal);
    stroke(s,[x,55,x+2,27,x+41,57],bronze.b,6,6,metal);
    stroke(s,[x+4,26,x+39,54],gold.lt,2,6,metal);
    face(s,[x+5,54,x+6,38,x+27,54],ice.b,7);
  }
  box(s,13,59,117,7,bronze,8,metal);
  for(const x of [24,57,104]) box(s,x,65,9,62,slate,9,metal);
  lattice(s,31,74,24,24,10);
  box(s,31,103,25,22,oxblood,15);
  cog(s,94,95,31,0,bronze,16);
  cog(s,61,117,15,0,slate,20);
  lantern(s,20,101,0,25);
}
function crane(s) {
  s.box25D(12,118,120,10,9,slate,1,metal,{rivets:true});
  for(const [x,d] of [[17,1],[63,-1]]) {
    stroke(s,[x,116,41,17],timber.dk,13,2);
    stroke(s,[x-1,115,40,17],timber.b,10,2);
    stroke(s,[x-3,113,38,17],timber.lt,3,2);
    stroke(s,[x,102,x+d*28,75],bronze.b,5,3);
  }
  stroke(s,[16,54,118,14,120,24,24,64],bronze.b,10,4);
  stroke(s,[13,50,119,10],gold.b,4,5,metal);
  stroke(s,[37,30,123,10,123,85],ink.md,4,6);
  stroke(s,[37,30,122,10,122,82],plaster.b,2,6);
  for(const [x,y,r] of [[24,55,11],[119,16,11],[43,24,8]]) gem(s,x,y,r,slate,7,false);
  for(let i=0;i<3;i++) box(s,12,58+i*9,22,10,slate,8,metal);
  stroke(s,[122,72,128,79,122,85,116,83,114,78],bronze.lt,5,9,metal);
  stroke(s,[90,99,121,85,134,99],timber.b,3,10);
  box(s,88,96,47,23,bronze,11,metal);
  for (const x of [95,120]) box(s,x,96,8,23,slate,12,metal);
  box(s,17,106,50,18,slate,13);
  cog(s,43,100,22,0,bronze,14);
}

function canalBarge(s) {
  for(const [x,y,n] of [[11,95,66],[42,105,67],[105,96,33]]) {
    stroke(s,[x,y,x+n,y],ice.b,3,1,MAT.SPARKLE);
    stroke(s,[x+5,y-3,x+n-17,y-3],ice.lt,2,1,MAT.SPARKLE);
  }
  stroke(s,[14,82,34,27],timber.b,4,2);
  stroke(s,[33,29,41,13],bronze.b,8,3);
  stroke(s,[33,29,41,13],canvas.b,2,3);
  box(s,35,46,77,24,timber,4);
  for(const x of [49,71,93]) lattice(s,x,44,15,18,5);
  eaves(s,32,24,90,17,creek,10);
  for(const x of [31,117]) lantern(s,x,59,0,18);
  face(s,[5,55,29,68,96,70,129,61,147,47,142,74,119,94,99,98,37,98,17,88],timber.md,21);
  face(s,[6,56,30,69,100,70,144,52,130,77,107,84,36,85],glaze.b,21);
  for(const o of [1,8,18]) stroke(s,[6+o,54+o*1.65,29+o,66+o,101,68+o,135-o,60+o*1.5,145-o,49+o*1.7],
    o===1?gold.lt:bronze.b,o===1?4:2,22);
  for(const x of [30,59,88,117]) rivet(s,x,80,bronze,23);
  for(const [x,d] of [[55,1],[86,1]]) {
    stroke(s,[x,62,x-17*d,91],canvas.b,3,24);
    stroke(s,[x-14*d,86,x-22*d,98],timber.b,7,25);
    stroke(s,[x-14*d,86,x-22*d,98],bronze.lt,3,25);
  }
}
function starRunner(s) {
  const m=MAT.METAL;
  face(s,[59,49,25,11,40,5,113,38,106,58],haze.md,1,m);
  stroke(s,[30,12,43,10,102,39],ice.lt,4,2,m);
  for(const y of [23,66]) {
    box(s,26,y,51,23,haze,3,m);
    box(s,16,y+3,22,18,slate,4,m);
    for(const n of [0,7,14]) box(s,17+n,y,6,24,glaze,5,m);
    face(s,[17,y+4,5,y+10,16,y+18],ice.b,6,MAT.SPARKLE);
    stroke(s,[8,y+10,16,y+10],ice.hi,3,6,MAT.SPARKLE);
  }
  face(s,[37,54,49,36,106,28,157,51,113,76,64,77,43,69],haze.md,7,m);
  face(s,[37,54,49,36,106,28,157,51,102,56],plaster.b,7,m);
  face(s,[38,54,102,55,150,53,106,66,46,64],glaze.b,8,m);
  stroke(s,[52,36,105,28,154,51],ice.lt,3,9,m);
  face(s,[88,42,103,31,125,42,119,50,84,50],creek.md,10,m);
  face(s,[89,42,102,32,116,40,112,44],ice.b,11,m);
  stroke(s,[92,39,102,33,106,35],ice.hi,2,11,m);
  for(const x of [56,65,74]) box(s,x,40,6,9,glaze,12,m);
  face(s,[59,61,115,66,49,103,24,104],haze.b,13,m);
  face(s,[61,63,82,66,47,98,30,101],plaster.lt,13,m);
  stroke(s,[70,68,45,100],brick.b,4,14,m);
  stroke(s,[51,100,111,67],ice.b,3,15,m);
  face(s,[94,69,108,71,120,89,132,93,132,99,108,98],haze.md,16,m);
  face(s,[98,70,106,70,121,93,115,92],ice.b,16,m);
  s.box25D(99,90,45,8,6,slate,17,m,{rivets:true});
  box(s,109,91,25,5,ice,18,m);
  s.box25D(69,62,38,9,6,slate,16,m,{rivets:true});
  gem(s,83,67,7,ice,17,false);
}
function hillsideShrine(s) {
  for(let i=0;i<3;i++) s.box25D(8+i*8,110-i*9,128-i*16,8,7,ash,1+i);
  for(const x of [30,106]) post(s,x,32,70,ash);
  face(s,[38,94,37,46,72,17,107,48,106,94],ash.md,7);
  face(s,[38,93,39,49,71,18,73,91],stone.b,7);
  face(s,[48,94,49,51,71,32,95,50,96,94],ink.b,8);
  lattice(s,62,48,20,31,9,haze);
  for(const x of [60,72,84]) {
    stroke(s,[x,91,x-2,75],saffron.b,2,14);
    s.rect(x-3,73,3,4,ember.lt,15,MAT.SPARKLE);
  }
  box(s,52,86,40,11,bronze,16);
  eaves(s,14,17,116,21,ash,17);
  gem(s,72,28,15,bronze,24,false);
  gem(s,72,27,10,plum,25,false);
  for (const x of [25,119]) {
    box(s,x-3,82,6,21,stone,26);
    lantern(s,x,84,0,27);
  }
  for(const x of [14,130]) s.canopy([[x,111,9,6],[x+1,105,6,7]],pineLeaf,30);
  s.box25D(41,115,62,6,5,stone,31);
}
function vigilLamp(s) {
  for(const [x,y,w] of [[9,113,54],[14,104,44],[22,95,28],[15,71,42]]) s.box25D(x,y,w,7,5,ash,1);
  box(s,26,68,20,34,stone,2);
  gem(s,36,92,7,ash,3,false);
  box(s,10,71,52,7,stone,4);
  box(s,18,39,36,33,ash,5);
  box(s,23,42,26,25,ink,6);
  face(s,[30,65,26,57,32,59,32,46,36,51,43,42,46,58,40,65],plum.lt,7,MAT.SPARKLE);
  s.disc(36,59,3,5,canvas.lt,8,MAT.SPARKLE);
  eaves(s,6,24,60,17,ash,9);
  box(s,27,17,18,8,bronze,16);
  gem(s,36,12,9,ash,17,false);
}
function orbitalHome(s) {
  const m=MAT.METAL;
  pipe(s,[29,126,14,119,14,75,35,61],haze,1);
  pipe(s,[127,126,146,113,146,74,123,58],slate,1);
  for (const x of [20,110]) s.box25D(x,114,30,14,9,glaze,2,m,{rivets:true});
  stroke(s,[41,65,41,11],haze.b,4,3,m);
  gem(s,41,11,6,ice,4,false);
  face(s,[22,67,36,35,66,21,103,27,130,48,139,78,132,109,113,131,47,131,24,110],haze.md,5,m);
  face(s,[23,66,36,35,66,21,103,27,128,47,130,65,76,72],ice.md,5,m);
  face(s,[37,36,64,24,96,27,123,48,49,51],ice.b,6,m);
  stroke(s,[34,38,65,22,99,27],ice.hi,3,7,m);
  for(const x of [55,79,103]) stroke(s,[77,23,x,50],glaze.b,4,8,m);
  for(const y of [48,80]) s.box25D(15,y,130,11,5,haze,9,m,{rivets:true});
  box(s,17,63,126,18,creek,10,m);
  for(let i=0;i<10;i++) box(s,23+12*i,66,9,12,i%3?ice:glaze,11,m);
  for(const x of [33,106]) {
    box(s,x,95,19,31,glaze,12,m);
    for(const y of [97,104,111,118]) box(s,x+1,y,17,4,haze,13,m);
  }
  s.box25D(55,88,49,39,5,slate,14,m);
  box(s,61,96,37,34,creek,15,m);
  for(const x of [65,80]) box(s,x,98,13,30,haze,16,m);
  gem(s,79,103,11,ice,17,false);
  gem(s,79,103,5,jade,18,false);
  for(let i=0;i<3;i++) s.box25D(54-i*4,124+4*i,52+8*i,4,4,haze,19+i,m);
}
function starSpire(s) {
  s.box25D(8,132,80,14,6,haze,1,metal,{rivets:true});
  face(s,[15,134,27,79,48,54,70,82,81,134],haze.md,2,metal);
  face(s,[15,134,32,70,47,60,48,134],haze.b,2,metal);
  for(const [x,d] of [[17,1],[79,-1]]) {
    stroke(s,[x,126,x+10*d,84,x-4*d,64,x-4*d,33],glaze.md,11,3,metal);
    stroke(s,[x-2,125,x+8*d,84,x-6*d,64,x-6*d,33],ice.b,3,4,metal);
    gem(s,x-4*d,31,7,ice,5,false);
    box(s,x-6,115,12,19,slate,6,metal);
  }
  octagon(s,48,56,30,glaze,7,5);
  octagon(s,48,56,23,haze,8,4);
  face(s,[48,6,60,54,48,109,36,54],ice.md,9,MAT.CRYSTAL);
  face(s,[48,6,48,109,36,54],ice.lt,9,MAT.CRYSTAL);
  gem(s,48,54,19,ice,10,false);
  gem(s,48,54,10,jade,11,false);
  gem(s,48,54,5,ice,12,false);
  s.box25D(26,116,44,9,5,slate,13,metal);
  for(const x of [33,41,49,57]) box(s,x,119,5,9,ice,14);
}

function weatheredWalls(s) {
  s.box25D(8,78,112,8,10,ash,1);
  face(s,[13,80,13,30,29,27,36,41,49,35,50,59,65,62,72,40,94,54,111,42,116,80],ash.md,2);
  for(let y=0;y<3;y++) {
    for(let x=0;x<5;x++) {
      if(y===0 && (x===2 || x===3)) continue;
      box(s,16+x*19,48+y*13,18,12,(x+y)%2?stone:ash,3);
    }
  }
  stroke(s,[15,81,38,14],timber.md,11,4);
  stroke(s,[13,79,34,15],timber.b,4,4);
  stroke(s,[109,82,19,35],timber.md,12,5);
  stroke(s,[107,80,21,33],timber.b,4,5);
  for (const [x,y] of [[27,62],[51,76],[98,74],[77,62]]) {
    face(s,[x-13,y+7,x-12,y-6,x,y-12,x+14,y-5,x+12,y+10],ash.b,6);
    face(s,[x-13,y,x-12,y-6,x,y-12,x+14,y-5,x,y+2],stone.b,7);
  }
  stroke(s,[42,85,89,30,117,39],creek.b,9,8);
  stroke(s,[40,83,89,28,116,36],creek.lt,3,8);
  s.canopy([[14,86,8,5],[23,83,7,6],[107,88,10,5]],pineLeaf,9);
}
function flowerPot(s) {
  for(const [x,y,p] of [[46,43,creek],[25,48,brick]]) {
    face(s,[x-14,y-11,x+14,y-11,x+9,y+9,x-10,y+9],p.md,1);
    face(s,[x-14,y-10,x+7,y-10,x+4,y+8,x-10,y+8],p.b,2);
    box(s,x-15,y-14,30,6,p,3);
    s.canopy([[x,y-21,12,8],[x+8,y-16,8,6],[x-10,y-16,8,6]],leafy,4);
    for (const [a,b] of [[-8,-20],[8,-23],[0,-17]]) {
      s.disc(x+a,y+b,4,4,x>30?gold.lt:plum.lt,5);
      s.rect(x+a-2,y+b-1,3,3,canvas.hi,5);
    }
  }
  box(s,16,54,41,4,timber,7);
}
function jars(s) {
  s.box25D(7,48,66,7,10,timber,1);
  for(const [x,y,r,p] of [[47,31,18,brick],[22,42,12,creek],[60,45,11,glaze]]) {
    jar(s,x,y,r,p,8);
    box(s,x-6,y-r-3,13,6,red,10);
    gem(s,x,y,6,sand,11,false);
    gem(s,x,y,3,oxblood,12,false);
  }
}
function fisherBasket(s) {
  stroke(s,[18,62,32,16,37,10],timber.b,6,1);
  stroke(s,[17,62,28,24],bronze.lt,3,1);
  for (const [x,y] of [[46,39],[27,51]]) {
    s.disc(x,y,19,16,timber.b,3);
    s.disc(x,y-4,18,13,sand.b,3);
    for(const b of [1,7,13]) stroke(s,[x-16,y-6+b,x,y-2+b,x+16,y-6+b],bronze.md,2,4);
    for(const a of [-10,-4,2,8]) stroke(s,[x+a,y-9,x+a+1,y+11],sand.lt,2,4);
    s.disc(x,y-14,14,6,bronze.lt,5);
    s.disc(x,y-13,11,4,ink.md,6);
  }
  face(s,[41,47,40,38,55,45,68,39,65,56,53,49],ice.md,7);
  face(s,[41,46,41,40,55,45,63,42,53,48],ice.b,8);
  rivet(s,45,44,ice,9);
  box(s,13,62,46,4,timber,10);
}
function fishLine(s) {
  for(const x of [8,96]) post(s,x,13,60);
  stroke(s,[12,14,56,20,100,14],sand.b,3,7);
  for(let i=0;i<4;i++) {
    const x=27+i*18,y=42+4*sine[i];
    stroke(s,[x,16,x,y-8],bronze.lt,2,8);
    face(s,[x,y+12,x-6,y+7,x-4,y-6,x,y-10,x-6,y-17,x+8,y-16,x+2,y-9,x+6,y-3,x+6,y+6],
      i%2?ice.md:slate.b,9);
    face(s,[x-5,y+5,x-4,y-6,x,y-9,x+1,y+4,x-1,y+10],i%2?ice.hi:plaster.lt,10);
    s.rect(x-3,y+5,3,2,ink.md,10);
  }
  for (const x of [11,99]) box(s,x-7,65,15,8,timber,11);
}
function airing(s) {
  for(const x of [8,96]) {
    post(s,x,8,69);
    box(s,x-3,68,14,9,stone,12);
  }
  stroke(s,[11,11,54,20,100,10],canvas.b,2,7);
  for(const [x,y,p] of [[31,17,creek],[71,16,plaster]]) {
    face(s,[x-16,y,x+18,y,x+20,y+20,x+10,y+18,x+13,y+40,x-10,y+37,x-9,y+17,x-16,y+18],p.md,8);
    face(s,[x-15,y,x+7,y,x+6,y+37,x-9,y+35,x-8,y+16,x-15,y+17],p.b,9);
    stroke(s,[x-6,y,x+2,y+13,x+8,y],p.lt,3,10);
    stroke(s,[x-9,y+24,x+11,y+25],p===creek?bronze.b:glaze.b,4,11);
    for(const u of [x-12,x+14]) box(s,u,y-5,4,8,bronze,12);
  }
}
function cargoCrate(s) {
  s.box25D(8,31,56,22,12,timber,1);
  for(let x=11;x<55;x+=10) box(s,x,42,9,20,bronze,2);
  for(const x of [10,54]) box(s,x,31,6,34,slate,3,metal);
  stroke(s,[18,59,51,44],timber.md,6,4);
  stroke(s,[18,57,51,42],sand.b,3,4);
  box(s,21,11,28,21,slate,5);
  box(s,33,12,6,19,bronze,6);
}
function herbBed(s) {
  s.box25D(4,31,80,22,12,timber,1);
  box(s,8,31,72,23,oxblood,2);
  for(let i=0;i<5;i++) {
    const x=16+14*i,y=41+5*sine[(i+1)&3];
    const p=i%2?pineLeaf:leafy;
    for(const d of [-1,1]) {
      face(s,[x,y,x+d*10,y-3,x+d*13,y-13,x+d*5,y-11],p.b,4,MAT.ORGANIC);
      stroke(s,[x,y,x+d*11,y-12],p.lt,2,5,MAT.ORGANIC);
    }
    stroke(s,[x,y,x-1,y-18],p.lt,3,6,MAT.ORGANIC);
    s.disc(x-1,y-21,5,7,i%2?plum.b:gold.b,7);
    s.rect(x-4,y-26,4,6,i%2?plum.lt:gold.hi,8);
  }
  for(const x of [6,30,54,76]) box(s,x,49,6,16,bronze,9);
}
function oldTomb(s) {
  s.disc(43,52,37,11,ash.md,1);
  s.disc(41,50,34,11,ash.b,1);
  face(s,[31,56,22,20,29,10,44,6,55,11,61,48],ash.md,2);
  face(s,[31,55,23,21,30,11,43,7,49,11,57,50],stone.b,3);
  stroke(s,[30,13,43,10,47,13],stone.lt,2,3);
  stroke(s,[42,20,38,24,43,28,41,37,45,42],ash.dk,2,4);
  s.canopy([[20,52,10,7],[28,48,7,8],[66,51,10,6]],pineLeaf,5);
  s.box25D(23,55,42,6,4,ash,6);
}
function spareSwords(s) {
  for (const x of [14,57]) box(s,x,28,8,45,timber,1);
  for (const y of [30,60]) box(s,8,y,64,9,bronze,2);
  for(const [i,x] of [24,39,54].entries()) {
    box(s,x-3,11-i*3,6,22,oxblood,3);
    box(s,x-7,23-i*3,14,6,gold,4,metal);
    face(s,[x-5,28-i*3,x+4,28-i*3,x+3,56,x,64,x-4,56],ice.b,5,metal);
    stroke(s,[x-3,30-i*3,x-2,55],ice.hi,2,6,metal);
  }
}
function workWinch(s) {
  s.box25D(6,50,68,9,6,slate,1,metal,{rivets:true});
  for(const x of [13,57]) box(s,x,25,9,29,bronze,2);
  box(s,20,21,38,26,timber,3);
  for(let x=24;x<=54;x+=5) box(s,x,21,4,25,sand,4);
  cog(s,23,34,18,0,bronze,5);
  stroke(s,[48,26,65,19,70,8],haze.b,5,8);
  gem(s,70,9,6,bronze,9,false);
}
function powerCarton(s) {
  s.box25D(8,52,64,13,7,haze,1,metal,{rivets:true});
  for (const x of [21,40,59]) {
    box(s,x-8,17,16,42,glaze,2,metal);
    box(s,x-4,21,7,31,ice,3,metal);
    for(const y of [16,45]) box(s,x-9,y,18,9,slate,4,metal);
    gem(s,x,13,6,ice,5,false);
  }
}
function handcart(s) {
  for (const x of [21,83]) post(s,x,20,46);
  box(s,13,35,79,21,glaze,6);
  for(let i=0;i<3;i++) jar(s,33+19*i,37,10,i%2?brick:oxblood,7);
  for(const y of [38,51]) box(s,12,y,80,8,timber,10);
  for(const x of [26,78]) cog(s,x,61,13,0,bronze,11);
  eaves(s,10,13,84,11,creek,16);
  lantern(s,80,43,0,23);
}

function tavernSign(s) {
  post(s,8,11,77);
  box(s,6,12,44,6,timber,7);
  for(const x of [25,41]) stroke(s,[x,16,x,29],bronze.b,3,8);
  face(s,[19,24,48,24,48,63,34,57,19,65],oxblood.b,9);
  stroke(s,[22,26,22,58,34,54,45,58,45,27],sand.b,2,10);
  for(const y of [27,50]) box(s,19,y,30,3,bronze,11);
  // 酒幡。三点水、酉字以实像素落笔，幡在屋檐下可辨。
  s.stamp([
    'g..ggggggggg','.g....g.g...','....ggggggg.','g...g.g.g.g.','.g..g.g.g.g.',
    '....gg..ggg.','..g.g.....g.','.g..ggggggg.','g...g.....g.','....ggggggg.',
  ],{g:canvas.hi},28,35,12,MAT.STAMP_LOCK);
  box(s,5,81,46,8,stone,13);
  jar(s,33,72,12,brick,14);
  box(s,26,57,14,7,red,16);
}
function contactShade(s) {
  // 地脚遮光最重，斜向右下的屋檐投影最弱，保留底下的砖纹。
  const w=s.w;
  const m=MAT.NO_OUTLINE;
  face(s,[5,7,w-20,9,w-5,30,w-11,35,12,35], 'rgba(14,18,34,0.23)',1,m);
  face(s,[8,11,w-17,12,w-11,24,w-18,29,10,28], 'rgba(15,14,32,0.30)',1,m);
  s.disc(w/2-3,22,w/2-13,12,'rgba(16,11,30,0.46)',1,m);
}

// Light, hollow warnings leave terrain and feet visible. The second tile is
// stamped only at impact. No additive layer or per-tile light source.
function fieldTile(s,key,fired) {
  const p={water:ice,blade:gold,volt:plum,fire:ember,soul:jade,orbit:ice}[key];
  const accent=key==='soul'?jade:key==='water'?ice:key==='volt'?crystal:key==='orbit'?red:ember;
  const base=MAT.NO_OUTLINE;
  for(const u of [-1,1]) for(const v of [-1,1]) {
    const x=32+u*27,y=32+v*27;
    const path=[x-u*13,y,x-u*4,y,x,y-v*4,x,y-v*13];
    stroke(s,path,p.dk,5,1,base);
    stroke(s,path,fired?p.hi:p.lt,3,1,base);
    s.rect(x-u*8-1,y-v*8-1,3,3,p.b,1,base);
  }
  if(fired) {
    s.disc(32,33,19,17,p.md,2,base);
    s.disc(31,31,19,17,p.b,2,base);
    s.disc(31,31,14,13,accent.md,2,base);
    for(let j=0;j<8;j++) {
      const [x,y]=spoke(32,32,j%2?22:24,j);
      stroke(s,[...spoke(32,32,16,j),x,y],j%2?p.hi:accent.lt,3,3,base);
    }
  }
  const col=fired?'#fff4c1':p.lt;
  if(key==='water') {
    for(const x of [16,28,40]) {
      stroke(s,[x+10,22,x,34,x+10,46],glaze.md,7,4);
      stroke(s,[x+8,19,x-2,31,x+8,42],fired?ice.lt:col,4,5);
      stroke(s,[x+8,18,x-2,30],ice.hi,3,5);
    }
  } else if(key==='blade') {
    face(s,[22,39,39,18,50,14,47,25,25,42],p.b,4,metal);
    face(s,[22,39,39,18,50,14,32,33],col,4,metal);
    stroke(s,[16,48,24,40],gold.b,5,5,metal);
    stroke(s,[17,32,32,47],ember.lt,4,6,metal);
    rivet(s,24,39,gold,7);
  } else if(key==='volt') {
    face(s,[34,14,44,14,34,27,47,27,22,51,30,35,17,35],p.b,4);
    face(s,[34,13,41,13,29,30,43,30,25,47,33,33,20,33],col,5);
    stroke(s,[30,28,36,20],p.hi,2,5);
  } else if(key==='fire') {
    face(s,[18,28,26,34,26,18,32,23,33,11,43,24,43,31,48,28,45,41,38,49,24,48,17,40],red.b,4);
    face(s,[21,33,28,38,34,18,42,31,42,41,38,46,25,46],ember.lt,5);
    face(s,[23,38,30,30,32,34,36,30,33,42,27,44],gold.lt,6);
    stroke(s,[27,37,31,30,33,24],gold.hi,3,7);
  } else if(key==='soul') {
    octagon(s,32,32,14,glaze,4,4);
    for(const x of [18,32,46]) gem(s,x,32,x===32?9:4,jade,6,false);
    for(const y of [14,50]) box(s,29,y-3,7,6,ice,7);
  } else {
    s.disc(32,32,12,12,red.b,4);
    s.disc(31,31,8,8,red.dk,5);
    gem(s,32,32,5,ember,6,false);
    for(let j=0;j<8;j+=2) {
      stroke(s,[...spoke(32,32,9,j),...spoke(32,32,21,j)],red.b,6,7);
      stroke(s,[...spoke(32,32,11,j),...spoke(32,32,21,j)],col,3,8);
    }
  }
}

function supplyVehicle(s,id) {
  const p={qingyun:glaze,xuantian:ice,mojia:bronze,chiyan:red,baigu:jade,cybertianting:crystal}[id];
  const hover=id==='cybertianting';
  const frame=id==='mojia'||id==='chiyan'||hover?slate:timber;
  if(!hover) {
    stroke(s,[31,58,7,63],timber.md,6,1);
    stroke(s,[31,56,7,61],timber.lt,2,1);
    box(s,22,49,73,14,frame,2);
  }
  if(id==='qingyun') {
    // Low cargo punt on a wheeled slipway, folded junk sail and sealed jars.
    box(s,43,8,5,47,timber,3);
    face(s,[41,10,41,40,18,40,23,27,32,17],canvas.b,4);
    face(s,[41,10,30,30,18,40,23,27,32,17],canvas.lt,4);
    for(let j=0;j<3;j++) stroke(s,[37-j*6,18+j*8,42,18+j*8],timber.md,2,4);
    for(const x of [60,79]) {
      jar(s,x,40,11,brick,5);
      box(s,x-7,26,15,6,red,6);
      gem(s,x,40,5,gold,7,false);
    }
    face(s,[8,39,27,47,83,47,105,35,97,54,83,64,29,64,18,55],glaze.b,8);
    stroke(s,[9,40,27,48,84,48,104,36],gold.lt,4,9);
    for(const x of [40,56,72]) gem(s,x,55,5,ice,10,false);
  } else if(id==='xuantian') {
    // A strapped rack with six staggered blades.
    for(const x of [27,84]) box(s,x,24,8,35,timber,3);
    for(let j=0;j<6;j++) {
      const x=26+j*11,top=8+(j%2)*8;
      face(s,[x-4,44,x,top+7,x+5,top,x+7,top+7,x+4,44],ice.b,4,metal);
      stroke(s,[x-3,43,x,top+9,x+5,top],ice.hi,2,4,metal);
      stroke(s,[x,44,x-2,56],red.b,5,5);
      box(s,x-6,41,13,4,gold,6);
    }
    for(const y of [31,53]) box(s,20,y,75,6,bronze,7);
    face(s,[41,34,68,34,67,54,55,64,41,54],glaze.b,8);
    gem(s,55,47,9,gold,9,false);
  } else if(id==='mojia') {
    pipe(s,[36,55,36,16,75,16,75,54],bronze,3);
    box(s,34,22,43,30,slate,4,metal);
    for(const x of [18,87]) {
      box(s,x,25,10,36,bronze,6,metal);
      for(const y of [23,29,35]) box(s,x-2,y,14,5,ice,7);
      gem(s,x+5,17,6,crystal,8,false);
    }
    cog(s,54,36,17,0,bronze,8);
    cog(s,73,48,9,1,glaze,12);
    gem(s,54,36,7,jade,18,false);
  } else if(id==='chiyan') {
    pipe(s,[39,54,64,54,86,30],bronze,3);
    face(s,[17,15,90,39,85,57,12,32],slate.b,4,metal);
    face(s,[17,15,90,39,89,44,15,21],stone.lt,5,metal);
    for(const x of [19,29,77]) {
      const y=10+Math.floor(x*.33);
      stroke(s,[x,y-4,x-7,y+18],bronze.md,8,6);
      stroke(s,[x-1,y-4,x-8,y+18],gold.b,4,7);
    }
    s.disc(12,22,8,12,bronze.b,8,metal);
    s.disc(12,22,5,9,ink.md,9);
    s.disc(14,23,2,5,ember.b,9);
    face(s,[35,62,39,36,55,34,72,45,81,62],red.b,10);
    gem(s,55,48,9,gold,11,false);
  } else if(id==='baigu') {
    for(const x of [27,84]) box(s,x,18,6,42,timber,3);
    face(s,[14,25,30,9,81,9,100,26,100,32,14,32],glaze.b,4);
    face(s,[14,25,30,9,81,9,68,25],jade.lt,4);
    box(s,13,25,88,7,bronze,5);
    for(const x of [32,71]) {
      jar(s,x+5,47,10,canvas,6);
      box(s,x,34,13,5,glaze,7);
    }
    box(s,45,13,24,36,canvas,8);
    stroke(s,[56,20,56,42],glaze.b,4,9);
    stroke(s,[49,32,56,23,63,32],jade.md,3,9);
    stroke(s,[49,41,56,32,63,41],jade.md,3,9);
    for(const x of [19,87]) lantern(s,x,33,0,10);
  } else {
    face(s,[7,47,16,13,40,32,72,32,95,13,105,47,76,67,37,67],slate.b,2,metal);
    for(const dir of [-1,1]) {
      const side=x=>56+dir*x;
      face(s,[side(17),43,side(39),13,side(48),46,side(28),54],ice.b,3,metal);
      stroke(s,[side(17),43,side(39),13,side(43),31],ice.hi,3,4);
      gem(s,side(32),40,9,crystal,5,false);
      box(s,side(31)-10,52,21,12,bronze,6,metal);
      box(s,side(31)-7,64,15,5,ice,7);
      face(s,[side(31)-5,69,side(31)+5,69,side(31),80],jade.lt,8);
    }
    octagon(s,56,43,22,gold,9,5);
    s.disc(56,42,17,17,glaze.md,10);
    gem(s,56,42,15,crystal,11,false);
    return;
  }
  box(s,22,57,73,8,frame,19);
  for(const x of [29,85]) {
    s.disc(x,65,15,15,ink.dk,20);
    octagon(s,x,65,12,bronze,21,4);
    for(let i=0;i<8;i+=2) stroke(s,[x,65,...spoke(x,65,10,i)],frame.lt,3,22);
    gem(s,x,65,5,p,23,false);
  }
  box(s,44,59,25,8,p,24,metal);
  for(const x of [48,64]) rivet(s,x,62,gold,25);
}

// A ground swatch keeps a connected danger area readable. The four narrow
// strips are drawn on exterior edges only, without a seam across the middle.
function dangerGround(s,key) {
  const p={water:glaze,blade:gold,volt:plum,fire:red,soul:jade,orbit:brick}[key];
  const q={water:ice,blade:ember,volt:crystal,fire:ember,soul:ice,orbit:red}[key];
  const mat=MAT.NO_OUTLINE;
  s.rect(2,2,60,60,p.dk,1,mat);
  s.rect(3,3,58,58,p.b,1,mat);
  for(const [x,y,w,h] of [[3,3,58,2],[3,3,2,58],[59,4,2,56],[3,59,57,2]]) {
    s.rect(x,y,w,h,x+y<10?p.hi:q.lt,1,mat);
  }
  for(let k=10;k<58;k+=17) {
    s.rect(k,2,8,3,q.lt,1,mat);
    s.rect(2,k,3,8,q.lt,1,mat);
    s.rect(k,59,9,3,p.lt,1,mat);
    s.rect(59,k,3,9,p.lt,1,mat);
  }
  if(key==='water') {
    for(const y of [11,24,37,50]) {
      const n=y%3;
      stroke(s,[10,y+1,25,y+1,29,y-2,43,y-2,47,y,53,y],p.lt,4,2,mat);
      stroke(s,[17+n*4,y+1,25,y+1,29,y-2,35,y-2],ice.lt,2,2,mat);
    }
  } else if(key==='blade' || key==='fire') {
    for(let i=-32;i<=32;i+=16) {
      const x=10+Math.max(0,i), y=10+Math.max(0,-i), u=54-Math.max(0,-i), v=54-Math.max(0,i);
      stroke(s,[x,y,u,v],p.md,7,2,mat);
      stroke(s,[x,y-1,u,v-1],q.b,3,2,mat);
      stroke(s,[x,y-2,x+5,y+3],p.lt,2,2,mat);
    }
  } else if(key==='volt') {
    for(const x of [15,29,43]) {
      stroke(s,[x,10,x,19,x+6,25,x+6,36,x,42,x,54],p.md,7,2,mat);
      stroke(s,[x,10,x,19,x+6,25,x+6,36,x,42,x,54],q.lt,2,3,mat);
      s.rect(x+4,28,5,6,p.lt,3,mat);
    }
  } else {
    for(const y of [13,28,43]) for(const x of [14,29,44]) {
      const j=(x+y)%7;
      s.rect(x,y+j,6,2,q.lt,2,mat);
      s.rect(x+2,y+j-2,2,6,p.lt,2,mat);
    }
  }
}

// Each fort is assembled on the same 64-texel pitch. The four-texel edge
// laps conceal the seam without covering the next walkable tile or its actors.
const bulwarks={
  qingyun:[slate,glaze,timber,gold],
  xuantian:[stone,jade,haze,ice],
  mojia:[slate,bronze,ink,plum],
  chiyan:[ash,brick,oxblood,ember],
  baigu:[ash,haze,timber,canvas],
  cybertianting:[haze,ice,slate,jade],
};
function wallCourse(s,x,y,len,depth,p,part) {
  for(let row=0;row<depth;row+=9) {
    let offset=row%2?-10:0;
    while(offset<len) {
      const a=Math.max(0,offset),b=Math.min(len,offset+22);
      const h=Math.min(9,depth-row);
      if(b-a>2 && h>2) {
        box(s,x+a,y+row,b-a,h,p,part);
        if((a+row)%3<1 && b-a>10) {
          s.rect(x+a+6,y+row+3,4,1,p.lt,part);
          s.rect(x+a+4,y+row+4,2,1,p.md,part);
        }
      }
      offset+=22;
    }
  }
}
function gunmetal(s,x,y,w,h,p,part) {
  box(s,x,y,w,h,p,part,metal,3);
  stroke(s,[x+2,y+3,x+w-5,y+3],p.lt,1,part,metal);
  for(const a of [4,w-6]) for(const b of [5,h-6]) rivet(s,x+a,y+b,gold,part);
}
function sluiceWall(s,across) {
  if(across) {
    wallCourse(s,3,39,66,36,slate,2);
    box(s,3,50,66,7,timber,3);
    for(const x of [8,51]) {
      box(s,x,43,10,33,timber,4);
      box(s,x-2,54,14,6,bronze,5,metal);
      rivet(s,x+5,57,gold,5);
      stroke(s,[x+2,64,x+3,67,x+3,72],saffron.lt,1,4);
    }
    for(const x of [2,18,34,50]) {
      box(s,x,23,18,20,glaze,6);
      stroke(s,[x+3,25,x+3,37,x+5,40],glaze.lt,2,6);
    }
    box(s,2,17,67,9,glaze,7);
    box(s,2,40,67,5,bronze,7);
    stroke(s,[13,57,21,63,36,67,48,63,56,57],timber.dk,4,8);
    stroke(s,[13,56,21,62,36,66,48,62,56,56],sand.lt,2,8);
    return;
  }
  for(const x of [9,51]) {
    box(s,x,9,12,68,timber,2);
    for(const y of [14,45]) {
      box(s,x-1,y,14,8,bronze,3,metal);
      rivet(s,x+4,y+3,gold,3);
    }
    stroke(s,[x+5,13,x+4,26,x+6,47,x+5,72],timber.lt,1,4);
  }
  box(s,20,8,34,69,slate,5);
  for(let y=10;y<74;y+=16) {
    box(s,21,y,28,15,glaze,6);
    s.rect(25,y+3,19,2,glaze.lt,6);
    s.rect(26,y+9,21,3,glaze.md,6);
  }
  box(s,32,10,8,67,glaze,7);
  stroke(s,[12,19,22,32,21,42,12,49],sand.lt,2,8);
}
function swordWall(s,across) {
  const x=across?3:13,y=across?34:9;
  wallCourse(s,x,y,across?66:46,across?42:68,stone,2);
  if(across) {
    box(s,2,38,67,7,haze,3);
    for(const a of [4,26,48]) {
      box(s,a,18,19,20,jade,4);
      face(s,[a,18,a+10,10,a+18,18],ice.lt,5,metal);
      s.rect(a+5,21,8,13,haze.dk,4);
      s.rect(a+8,21,2,13,ice.b,4);
      gem(s,a+10,54,5,jade,6,false);
    }
    return;
  }
  box(s,11,9,8,68,jade,3,metal);
  box(s,52,9,8,68,haze,3,metal);
  for(const a of [13,46]) {
    face(s,[18,a+12,31,a,31,a+11,51,a+11,51,a+21,31,a+21,31,a+28],jade.md,4,metal);
    face(s,[18,a+12,31,a,31,a+11,51,a+11,51,a+15,25,a+15],ice.lt,4,metal);
    stroke(s,[20,a+13,47,a+13],ice.hi,1,4,metal);
    box(s,34,a+7,6,18,haze,5,metal);
    gem(s,36,a+14,4,gold,6,false);
  }
}
function engineWall(s,across) {
  const x=across?3:10,y=across?27:10,w=across?66:52,h=across?48:67;
  gunmetal(s,x,y,w,h,slate,2);
  if(across) {
    for(const a of [4,24,44]) gunmetal(s,a,37,23,32,bronze,3);
    for(const a of [23,29,57]) {
      box(s,2,a,67,6,bronze,4,metal);
      box(s,11,a,6,7,slate,5,metal);
      box(s,50,a,6,7,slate,5,metal);
    }
    s.rect(9,49,52,3,ink.dk,5);
    for(let i=0;i<7;i++) s.rect(10+i*7,49,4,2,crystal.lt,6,metal);
    return;
  }
  for(const a of [13,23,43,52]) {
    box(s,a,9,7,68,a===23||a===43?bronze:slate,3,metal);
    for(const yy of [15,56]) box(s,a-1,yy,9,7,bronze,4,metal);
  }
  s.rect(32,9,8,68,ink.dk,5);
  for(let i=0;i<9;i++) s.rect(34,8+i*8,4,5,i%3?plum.b:crystal.hi,6,metal);
  gunmetal(s,9,26,53,21,bronze,7);
  box(s,24,30,24,14,ink,8,metal);
  for(const a of [27,34,41]) box(s,a,32,4,9,crystal,9,metal);
}
function foundryWall(s,across) {
  const x=across?3:9,y=across?26:9,w=across?66:54,h=across?50:68;
  wallCourse(s,x,y,w,h,ash,2);
  if(across) {
    gunmetal(s,3,24,66,15,brick,3);
    for(const a of [6,27,48]) {
      gunmetal(s,a,14,17,18,slate,4);
      box(s,a,43,17,27,ink,4,metal);
      for(const n of [48,54,60]) {
        s.rect(a+3,n,10,4,red.b,5,metal);
        s.rect(a+3,n,7,2,ember.lt,5,metal);
      }
    }
    return;
  }
  for(const a of [10,46]) gunmetal(s,a,8,15,68,brick,4);
  for(const yy of [15,45]) {
    box(s,23,yy,26,31,ink,5,metal);
    face(s,[28,yy+22,29,yy+13,33,yy+16,37,yy+4,42,yy+15,43,yy+23],red.b,6);
    face(s,[30,yy+22,36,yy+12,40,yy+22],ember.lt,6);
    for(const a of [27,35,43]) box(s,a,yy+2,4,27,ash,7,metal);
    gunmetal(s,8,yy+21,54,10,slate,8);
  }
}

function spiritWall(s,across) {
  if(across) wallCourse(s,3,42,66,34,ash,2);
  for(let i=0;i<5;i++) {
    const x=across?5+i*13:15+i*8, y=(across?22:12)+(i%2)*6;
    const w=across?11:9;
    face(s,[x,y+6,x+4,y-6,x+w,y+5,x+w,76,x,76],timber.md,3);
    face(s,[x,y+6,x+4,y-6,x+5,74,x,74],timber.b,3);
    face(s,[x,y+6,x+4,y-6,x+7,y+1,x+2,y+7],canvas.lt,4);
    stroke(s,[x+2,y+15,x+3,y+18,x+2,69],timber.lt,1,4);
  }
  for(const y of [31,59]) {
    box(s,across?2:11,y,across?67:49,8,haze,5,metal);
    for(const x of [16,28,42,54]) rivet(s,x,y+4,bronze,6);
  }
  for(const x of [20,39]) {
    face(s,[x,28,x+10,29,x+8,53,x+4,49,x,53],canvas.b,7);
    stroke(s,[x+5,31,x+4,37,x+8,37,x+4,45],oxblood.md,2,7);
    stroke(s,[x+1,33,x+8,33],oxblood.b,1,7);
  }
  stroke(s,[14,35,23,42,36,46,48,42,56,35],ash.dk,4,8,metal);
  stroke(s,[14,34,23,41,36,45,48,41,56,34],haze.lt,1,8,metal);
}
function prismWall(s,across) {
  if(across) {
    gunmetal(s,3,31,66,43,haze,2);
    for(const x of [4,36]) {
      face(s,[x+6,17,x+22,17,x+30,32,x+26,58,x+15,68,x+3,59,x,34],slate.md,3,metal);
      face(s,[x+6,17,x+22,17,x+27,32,x+16,44,x,34],ice.lt,4,metal);
      stroke(s,[x,37,x+16,45,x+27,34],ice.b,3,4,metal);
      gem(s,x+15,34,6,jade,5,false);
    }
    return;
  }
  box(s,14,10,43,67,ink,2,metal);
  for(const x of [21,45]) {
    box(s,x,8,6,69,jade,3,metal);
    s.rect(x+2,11,2,64,ice.hi,3,metal);
  }
  for(const y of [12,44]) {
    face(s,[10,y+8,23,y,52,y,62,y+8,62,y+18,49,y+30,21,y+30,10,y+22],haze.md,4,metal);
    face(s,[10,y+8,23,y,52,y,62,y+8,47,y+17,20,y+17],ice.b,5,metal);
    stroke(s,[12,y+8,24,y+2,50,y+2],ice.hi,2,5,metal);
    stroke(s,[8,y+12,17,y+19,49,y+19,59,y+12],jade.b,3,5,metal);
    stroke(s,[12,y+12,20,y+18,42,y+18],ice.hi,1,5,metal);
    gem(s,35,y+14,8,slate,6,false);
    gem(s,35,y+14,5,jade,7,false);
  }
}
function entranceSeal(s,id,y,part) {
  const [,band,,light]=bulwarks[id];
  const x=36;
  if(id==='qingyun'||id==='mojia') {
    for(let i=0;i<8;i++) {
      const [a,b]=spoke(x,y,20,i);
      if(id==='mojia') box(s,a-4,b-4,9,9,bronze,part,metal);
      else stroke(s,[x,y,a,b],gold.b,3,part,metal);
    }
    octagon(s,x,y,17,id==='mojia'?bronze:gold,part,4);
    gem(s,x,y,10,band,part+1,false);
    gem(s,x,y,6,id==='mojia'?plum:ice,part+2,false);
  } else if(id==='xuantian') {
    face(s,[30,y-8,42,y-8,40,y+13,36,y+20,31,y+13],ice.b,part,metal);
    face(s,[31,y-8,36,y-8,36,y+20,31,y+13],ice.hi,part,metal);
    box(s,32,y-22,8,15,jade,part+1,metal);
    stroke(s,[18,y-11,22,y-6,36,y-4,51,y-6,54,y-11],gold.b,6,part+2,metal);
    gem(s,36,y-6,5,jade,part+3,false);
  } else if(id==='chiyan') {
    octagon(s,x,y,19,slate,part,5);
    face(s,[22,y+9,23,y-6,29,y+1,35,y-19,40,y-5,46,y-10,49,y+8,41,y+14,28,y+14],red.b,part+1);
    face(s,[27,y+7,32,y+2,35,y-9,39,y+2,44,y,44,y+9,37,y+14,31,y+12],ember.b,part+2);
    face(s,[32,y+10,36,y+1,38,y+9,36,y+14],gold.hi,part+3);
  } else if(id==='baigu') {
    for(const a of [-1,1]) {
      face(s,[36+a*7,y-8,36+a*21,y-16,36+a*24,y-23,36+a*23,y-6,36+a*12,y],canvas.md,part);
      stroke(s,[36+a*9,y-8,36+a*21,y-15,36+a*23,y-19],canvas.lt,3,part);
    }
    face(s,[24,y-9,31,y-14,43,y-14,49,y-8,48,y+5,42,y+8,42,y+15,30,y+15,30,y+9,23,y+6],canvas.b,part+1);
    stroke(s,[25,y-8,31,y-13,42,y-13],canvas.hi,2,part+1);
    for(const a of [30,42]) {
      box(s,a-4,y-4,8,8,ink,part+2);
      s.rect(a-2,y-2,4,3,jade.lt,part+3);
      s.rect(a,y+11,1,5,ash.md,part+3);
    }
    stroke(s,[34,y+7,36,y+4,38,y+7],ash.md,2,part+2);
  } else {
    for(const a of [-1,1]) {
      stroke(s,[36+a*8,y-16,36+a*19,y-8,36+a*19,y+8,36+a*8,y+16],ice.lt,5,part,metal);
      stroke(s,[36+a*7,y-14,36+a*15,y-7,36+a*15,y+7,36+a*7,y+14],jade.b,2,part,metal);
    }
    gem(s,x,y,14,band,part+1,false);
    gem(s,x,y,9,light,part+2,false);
  }
}
function portcullis(s,id,seal) {
  const [body,band,core,rim]=bulwarks[id];
  const sky=id==='cybertianting',forge=id==='chiyan',bone=id==='baigu';
  const iron=bone || id==='qingyun'?0:metal;
  box(s,12,10,48,67,ink,1);
  if(bone) spiritWall(s,false);
  else if(sky) {
    for(const a of [16,27,38,49]) {
      box(s,a,10,6,67,ice,3,metal);
      s.rect(a+1,13,2,60,ice.hi,3,metal);
    }
    for(const y of [15,31,47,63]) s.rect(20,y,31,2,jade.b,4,metal);
  } else if(forge) {
    s.rect(17,10,38,67,red.b,2);
    for(const a of [17,27,37,47]) {
      s.rect(a,11,5,64,ember.b,3);
      box(s,a+3,10,7,67,ash,4,metal);
    }
  } else {
    for(let yy=9;yy<74;yy+=13) {
      box(s,12,yy,47,14,core,3,iron);
      if(id==='qingyun') stroke(s,[21,yy+6,27,yy+6,31,yy+8,42,yy+8],sand.md,1,3);
    }
    for(const a of [16,48]) {
      box(s,a,9,8,68,band,5,metal);
      for(const y of [17,33,49,65]) rivet(s,a+4,y,rim,6);
    }
    stroke(s,[20,18,51,68],band.b,5,7,metal);
    stroke(s,[19,17,50,67],band.lt,2,7,metal);
    if(id==='xuantian') stroke(s,[19,67,51,17],ice.lt,5,7,metal);
  }
  for(const x of [7,56]) {
    box(s,x,9,9,68,body,8,metal);
    s.rect(x+1,11,2,62,band.lt,8,metal);
    for(const y of [17,56]) box(s,x-2,y,13,9,band,9,metal);
  }
  if(seal) {
    gunmetal(s,5,34,62,18,band,10);
    octagon(s,36,43,24,body,11,5);
    face(s,[15,34,26,21,45,21,57,34,57,53,45,65,26,65,15,53],ink.md,12,metal);
    entranceSeal(s,id,43,13);
  }
}

function rampart(s,id,key) {
  if(key==='seal' || key==='grille') {
    portcullis(s,id,key==='seal');
    return;
  }
  const across=key==='run';
  box(s,across?3:12,across?37:13,across?66:49,across?39:63,ink,1);
  const paint={qingyun:sluiceWall,xuantian:swordWall,mojia:engineWall,
    chiyan:foundryWall,baigu:spiritWall,cybertianting:prismWall};
  paint[id](s,across);
  if(key!=='post') return;
  const [body,band,core,rim]=bulwarks[id];
  box(s,6,7,60,66,body,10);
  box(s,4,58,64,14,core,11);
  for(const x of [7,54]) {
    box(s,x,15,11,54,band,12,metal);
    rivet(s,x+5,62,rim,13);
  }
  if(id==='qingyun'||id==='xuantian') {
    wallCourse(s,18,28,36,33,id==='qingyun'?timber:stone,13);
    for(const x of [21,31,41]) box(s,x,35,7,19,ink,14);
    for(const x of [20,47]) {
      box(s,x,29,6,22,bronze,15,metal);
      box(s,x,40,5,11,id==='qingyun'?ember:ice,16);
    }
    face(s,[4,25,20,21,29,9,42,9,53,21,68,25,56,32,15,32],band.md,17);
    for(let i=0;i<6;i++) {
      const x=25+i*4,a=8+i*11;
      stroke(s,[x,13,a,25],band.lt,3,17);
    }
    stroke(s,[4,23,12,28,58,28,67,23],band.b,5,18);
    stroke(s,[4,21,12,26,58,26,67,21],gold.lt,2,18);
    box(s,21,7,31,6,band,19);
    gem(s,36,12,6,rim,20,false);
  } else if(id==='mojia') {
    gunmetal(s,4,14,64,13,bronze,13);
    box(s,19,19,34,44,ink,14,metal);
    box(s,28,9,17,49,crystal,15,metal);
    stroke(s,[33,10,33,54],ice.hi,3,15,metal);
    for(const y of [13,25,37,49]) {
      box(s,21,y,30,7,bronze,16,metal);
      s.rect(29,y+1,11,1,gold.hi,16,metal);
    }
    gunmetal(s,10,58,51,10,bronze,17);
    for(const x of [27,34,41]) box(s,x,60,5,6,slate,18,metal);
  } else if(id==='chiyan') {
    gunmetal(s,6,9,60,17,slate,13);
    box(s,19,24,34,34,ink,14,metal);
    for(const y of [29,38,47]) {
      box(s,22,y,28,7,red,15,metal);
      s.rect(23,y+1,20,4,ember.b,16,metal);
      s.rect(24,y+1,8,3,ember.hi,16,metal);
    }
    for(const x of [8,30,52]) {
      box(s,x,5,12,16,slate,17,metal);
      rivet(s,x+5,11,gold,18);
    }
    gunmetal(s,5,56,62,13,slate,19);
    for(const x of [19,31,43]) stroke(s,[x,66,x+7,58],saffron.b,4,20);
  } else if(id==='baigu') {
    box(s,16,13,40,47,ash,13);
    box(s,22,26,28,29,ink,14);
    for(const x of [12,50]) {
      face(s,[x-5,12,x+6,26,x+10,55,x,50],canvas.b,16);
      stroke(s,[x-4,15,x+2,25,x+5,44],canvas.hi,2,17);
    }
    face(s,[25,46,25,34,30,39,34,26,42,37,42,32,47,45,37,51],plum.b,18);
    face(s,[31,46,36,33,42,46],crystal.hi,19);
    box(s,17,52,38,7,haze,20);
    stroke(s,[16,22,36,9,55,22],slate.dk,9,21);
    stroke(s,[16,19,36,6,55,19],haze.b,6,22);
    stroke(s,[15,17,36,4,55,17],canvas.b,2,22);
    gem(s,36,19,5,plum,23,false);
  } else {
    gunmetal(s,5,11,62,13,ice,13);
    face(s,[17,22,55,22,52,54,37,64,19,54],ink.b,14,metal);
    for(const y of [27,38,49]) {
      stroke(s,[20,y,36,y+8,51,y],jade.b,4,15,metal);
      stroke(s,[20,y-2,36,y+6,51,y-2],ice.hi,2,15,metal);
    }
    for(const x of [6,54]) {
      box(s,x,20,12,40,haze,16,metal);
      box(s,x+3,29,6,21,ice,17,metal);
    }
  }
}

// 两岸互助社的十二个柜台。亮色来自布面与釉边，夜间只点街巷里已有的灯芯。
function reliefBench(s,id,side,f) {
  const machine=['mojia','chiyan','cybertianting'].includes(id);
  const p=machine?slate:timber, band=machine?bronze:stone;
  s.box25D(14,85,84,12,6,band,1);
  for (const x of [14,84]) box(s,x,95,15,9,p,2);
  for (let x=9;x<99;x+=16) s.box25D(x,80,15,13,7,p,3);
  box(s,8,90,96,8,p,4);
  for(const x of [15,35,68,93]) rivet(s,x,93,gold,5);
  if(id==='qingyun') grainWharf(s,side,f);
  else if(id==='xuantian') quarryRacks(s,side,f);
  else if(id==='mojia') foundryHoist(s,side,f);
  else if(id==='chiyan') fireRollers(s,side,f);
  else if(id==='baigu') medicineYard(s,side,f);
  else radioStation(s,side,f);
}

function grainWharf(s,bin,f) {
  if(bin) {
    for(const x of [23,75]) post(s,x,46,54);
    s.disc(55,74,34,14,timber.md,7);
    for(let i=0;i<9;i++) {
      const x=21+i*8,y=42+Math.round(Math.cos((i-4)*.33)*6);
      box(s,x,y,8,33,i<4?sand:timber,8);
      for(let k=0;k<6;k++) s.line(x+1,y+k*5,x+5,y+k*5+2,sand.md,8);
    }
    for(const y of [50,68]) {
      stroke(s,[20,y,36,y+5,65,y+8,90,y+3],bronze.dk,6,9,metal);
      stroke(s,[20,y-1,36,y+4,65,y+7,90,y+2],bronze.lt,2,9,metal);
    }
    for(const x of [20,87]) box(s,x,45,6,32,glaze,10);
    for(let i=0;i<12;i++) {
      const a=7+i*8,h=44+Math.round(Math.sin((i+.5)*Math.PI/12)*7);
      face(s,[55,13,a+10,h,a+3,h+3,a,h],i<3?sand.lt:i<7?saffron.b:sand.md,11);
      stroke(s,[55,17,a+4,h-2],i<6?canvas.lt:sand.b,1,11);
    }
    box(s,46,11,18,8,glaze,12);
    gem(s,55,11,6,jade,13,false);
    box(s,29,66,16,22,oxblood,14);
    for(const y of [68,74,80]) s.rect(33,y,8,3,gold.b,15);
    jar(s,76,88,12,canvas,16); jar(s,58,91,10,sand,18);
    for(const u of [51,60,69,78]) {
      const x=u+sine[f]*2,y=57+Math.round(Math.abs(u-66)/2);
      stroke(s,[64,89,x,y],gold.b,2,20);
      stroke(s,[x-3,y-3,x+1,y+1,x+4,y-3],gold.lt,3,21);
      stroke(s,[x-3,y+2,x+1,y+6,x+4,y+2],saffron.lt,3,22);
      stroke(s,[x,y-7,x,y-3],canvas.lt,2,22);
    }
    for (const y of [80,87]) stroke(s,[51,y,62,y+2,83,y],bronze.b,2,23);
    rivet(s,65,81,gold,24);
    return;
  }
  post(s,42,9,74);
  stroke(s,[10,65,45,14,96,68],timber.lt,2,7);
  for(let j=0;j<5;j++){
    const x=28+j*11, u=x-8+2*j;
    face(s,[x,19,x+11,17,u+14,53,u,57],j%2?glaze.b:canvas.b,8);
    stroke(s,[x,19,u-1,38,u,56],j%2?glaze.hi:canvas.hi,2,9);
    face(s,[u,57,u+14,53,u+5,46],j%2?glaze.md:canvas.md,9);
  }
  for(const y of [17,53]) stroke(s,[19,y+4,86,y-3],bronze.b,4,10);
  face(s,[49,8,62,8-sine[f],79,10+sine[f]*2,70,15+sine[f]*2,49,14],red.b,11);
  stroke(s,[49,8,62,8-sine[f],77,10+sine[f]*2],ember.lt,1,11);
  for(const x of [28,55,76]) jar(s,x,x===55?58:64,11,canvas,12);
  face(s,[4,53,27,65,84,66,107,56,93,83,76,91,28,90,15,80],timber.md,15);
  for(const y of [63,70,77]) stroke(s,[13,y-2,29,y+6,82,y+7,99,y-2],timber.b,4,16);
  stroke(s,[5,52,24,62,80,64,105,54],bronze.b,5,17,metal);
  stroke(s,[5,51,24,61,80,63,105,53],gold.lt,2,17,metal);
  for(const x of [24,73]) box(s,x,62,9,23,glaze,18);
  stroke(s,[9,38,51,84,70,97],timber.lt,5,19);
  face(s,[52,81,58,81,80,97,79,104,68,103],glaze.b,20);
  stroke(s,[55,83,76,98],jade.lt,2,21);
  lantern(s,87,30,f,22);
  for(const x of [27,76]) rivet(s,x,68,gold,23);
  stroke(s,[9,37,51,83,69,96],canvas.b,1,23);
}

function groupAwning(s,p) {
  for(const x of [14,86]) post(s,x,28,65);
  face(s,[12,27,54,9,94,26,104,43,59,37,5,43],p.md,7);
  face(s,[12,27,54,9,70,26,42,41,5,43],p.b,8);
  for(let i=0;i<=6;i++) {
    const x=7+16*i, y=39+Math.abs(3-i);
    stroke(s,[55,11,x,y],i<4?p.lt:p.b,2,9);
    if(i<6) face(s,[x,y,x+16,y-1,x+13,y+5,x+5,y+7],i%2?p.lt:canvas.b,10);
  }
  box(s,49,8,12,8,bronze,11);
  stroke(s,[22,38,89,38],gold.b,2,12);
}

function quarryRacks(s,hunt,f) {
  if(!hunt) {
    for(const x of [23,79]) post(s,x,12,78,glaze);
    for(const y of [18,65]) s.box25D(17,y,78,7,4,timber,7);
    for(const [x,dir] of [[14,-1],[96,1]]) {
      box(s,x-3,27,7,24,red,8);
      box(s,x-2,31,5,4,gold,9);
      box(s,x-8,48,16,5,bronze,10,metal);
      face(s,[x-4,53,x+4,53,x+3,76,x+2*dir,86,x-4,77],slate.b,11,metal);
      face(s,[x-4,53,x,53,x+dir,82,x-4,77],ice.lt,11,metal);
      stroke(s,[x-3,56+5*f,x,55+5*f],canvas.hi,2,12,metal);
    }
    for(const [x,d] of [[55,-1],[56,1]]){
      face(s,[x,38,x+23*d,27,x+29*d,40,x+21*d,51,x+16*d,72,x+25*d,84,x,87],
        d<0?glaze.lt:glaze.md,12,metal);
      for(let n=0;n<3;n++) {
        const y=32+n*6;
        box(s,d<0?21:67,y,20,7,d<0?ice:slate,13+n,metal);
        rivet(s,d<0?27:81,y+3,gold,16);
      }
      for (let n=0;n<4;n++) {
        const y=52+n*8;
        stroke(s,[x,y,x+(n<2?14:19)*d,y-5],d<0?ice.b:bronze.b,4,17,metal);
      }
    }
    gem(s,55,53,11,gold,18,false); gem(s,55,53,7,jade,19,false);
    s.disc(55,23,16,13,slate.b,20,metal);
    s.disc(51,20,11,8,ice.b,21,metal);
    box(s,36,23,39,7,bronze,22,metal);
    box(s,45,29,20,7,ink,22);
    face(s,[52,26,47,15,57,7,64,8,58,17,58,27],red.b,23);
    stroke(s,[51,18,56,11,62,10],ember.lt,2,24);
    stroke(s,[46,41,51,46,62,42],gold.lt,2,25,metal);
    for (const x of [47,54,61]) rivet(s,x,79,bronze,26);
    return;
  }
  groupAwning(s,pineLeaf);
  s.box25D(12,81,78,15,6,timber,14);
  for(const x of [24,61]){
    stroke(s,[x+5,47,x+12,52,x+16,63,x+13,74,x+5,86],gold.b,4,15);
    stroke(s,[x+5,47,x+sine[f]*3,60,x+5,86],canvas.lt,1,16);
  }
  for(const x of [37,46,55]) {
    stroke(s,[x,78,x+8,43],canvas.b,3,17);
    face(s,[x+5,43,x+6,35,x+13,32,x+10,43,x+6,47],oxblood.b,18);
    s.rect(x+8,37,2,5,ember.lt,18);
  }
  box(s,31,64,29,26,bronze,19);
  for(const y of [65,81]) box(s,30,y,31,6,glaze,20);
  jar(s,78,86,13,jade,21);
  for(const u of [69,77,86]) stroke(s,[77,70,u+sine[f],57],leafy.lt,3,23);
  gem(s,45,76,5,red,23,false);
  for(const x of [23,55]) rivet(s,x,87,gold,24);
  s.disc(73,76-f,2,2,ice.hi,25);
}

function foundryHoist(s,engine,f) {
  if (!engine) {
    for(const x of [25,77]) post(s,x,33,59,slate);
    box(s,19,58,74,18,glaze,10,metal);
    stroke(s,[11,59,54,11,93,56],bronze.dk,9,11,metal);
    stroke(s,[11,57,54,9,93,54],bronze.lt,3,11,metal);
    cog(s,37,50,25,f,bronze,12);
    cog(s,76,52,14,4-f,glaze,16);
    cog(s,69,26,11,f,ice,20);
    for (let k=0;k<4;k++) {
      const [u,v]=spoke(37,50,20,2*k+f/4);
      rivet(s,u,v,canvas,23);
    }
    for(const [x,y] of [[37,50],[75,52]]) {
      stroke(s,[x,y,x+8,82],slate.dk,8,24,metal);
      stroke(s,[x-1,y,x+7,82],ice.lt,3,24,metal);
      gem(s,x,y,5,gold,25,false);
    }
    box(s,22,75,74,13,bronze,26,metal);
    for(let x=28;x<90;x+=8) box(s,x,73,6,8,slate,27,metal);
    return;
  }
  stroke(s,[12,82,26,32,44,84],slate.md,11,6,metal);
  stroke(s,[11,82,25,32,43,84],bronze.b,5,7,metal);
  post(s,24,11,86,slate);
  stroke(s,[29,30,54,53,77,25],bronze.b,6,8,metal);
  box(s,11,15,86,11,bronze,9,metal);
  for(let x=18;x<92;x+=11) stroke(s,[x,23,x+6,17],slate.md,4,10,metal);
  s.box25D(46,7,45,6,2,slate,11,metal);
  for(const x of [56,81]) {
    box(s,x-3,8,7,10,bronze,11,metal);
    stroke(s,[x,25,x,62],ink.b,4,11,metal);
    for(let y=26;y<58;y+=5) s.rect(x-2,y,4,3,bronze.lt,12,metal);
    cog(s,x,21,8,f,slate,13);
  }
  const up=sine[f]*2;
  for(const x of [48,68,83]) {
    box(s,x,46+up,12,28,slate,17,metal);
    for(const y of [47,54,61]) box(s,x-2,y+up,16,5,ice,18,metal);
  }
  s.box25D(45,65,51,21,5,glaze,19,metal);
  for(const x of [55,83]) cog(s,x,69,10,f,bronze,20);
  box(s,13,67,24,28,slate,24,metal);
  for(let y=70;y<90;y+=6) box(s,16,y,18,4,y===70+6*(f%3)?jade:bronze,25);
  s.rect(18+f*4,76,4,2,canvas.hi,26);
}

function fireRollers(s,armor,f) {
  if (armor) {
    for(const x of [14,82]) {
      s.box25D(x,20,16,70,5,slate,7,metal);
      for(const y of [24,32,40]) box(s,x-3,y,22,6,bronze,8,metal);
      s.rect(x+4,52,8,20,red.lt,9,metal);
    }
    s.box25D(12,11,84,11,4,brick,10,metal);
    for(let x=19;x<93;x+=12) stroke(s,[x,21,x+7,13],gold.lt,4,11,metal);
    for(const y of [42,68]) {
      box(s,14,y,80,18,slate,12,metal);
      s.rect(17,y+2,64,4,ice.b,13,metal);
      s.rect(19,y+9,67,3,ash.b,13,metal);
      for(const x of [22,91]) cog(s,x,y+7,9,y===42 ? f : 4-f,bronze,14);
    }
    face(s,[36,60,72,60,87,83,62,99,28,85],ember.md,19,metal);
    face(s,[36,60,70,60,81,77,62,88,32,78],ember.lt,20,metal);
    face(s,[32,78,54,72,81,77,83,83,61,92,31,83],slate.b,21,metal);
    stroke(s,[32,78,54,72,81,77],ice.b,2,22,metal);
    for(const x of [43,54,64]) rivet(s,x,80,ice,23);
    stroke(s,[37,63+f*2,55,65+f*2,71,63+f*2],gold.hi,2,24,metal);
    return;
  }
  for(const [x,y] of [[69,9],[84,22]]){
    box(s,x,y,15,84-y,slate,7,metal);
    for(const v of [y,y+12,y+24]) box(s,x-2,v,19,7,brick,8);
    s.rect(x+1,y+2,13,3,ember.lt,9);
  }
  s.box25D(24,33,45,44,7,brick,10);
  for(let y=36;y<72;y+=8) for(let x=26;x<60;x+=13) box(s,x+(y%16?2:0),y,12,7,rust,11);
  for(const y of [30,54]) box(s,16,y,62,7,slate,12,metal);
  s.disc(47,58,16,19,bronze.b,13,metal);
  s.disc(47,58,12,15,ink.b,14);
  for(const [x,y] of [[37,51+2*sine[f]],[43,45+sine[(f+1)%4]*4],[49,52-sine[f]*4],[54,56+sine[f]*3]]) {
    face(s,[x,y,x+6,y+12,x+4,71,x-4,71],ember.b,15);
    stroke(s,[x,y+7,x,67],gold.lt,3,16);
  }
  stroke(s,[45,65,40,75,77,82],gold.lt,7,17,metal);
  s.box25D(24,77,64,12,5,bronze,18);
  s.rect(28,79,56,6,ice.b,19);
  for(const x of [36,55,74]) s.box25D(x-7,82,14,6,4,ice,20,metal);
  cog(s,17,70,9,f,glaze,21);
}

function medicineYard(s,brew,f) {
  if (brew) {
    for(const x of [13,82]) post(s,x,26,68,ash);
    box(s,13,23,81,7,oxblood,8);
    for(const x of [19,43,74]) stroke(s,[x,26,x+5,34,x+6,46],gold.b,2,9);
    stroke(s,[24,63,21,41,41,36,43,16,61,16,67,52,92,61],bronze.dk,8,10,metal);
    stroke(s,[23,62,20,40,40,35,42,15,60,15,66,51,91,60],gold.b,4,11,metal);
    stroke(s,[23,60,20,38,39,34,41,13,60,13,65,49,90,58],canvas.lt,1,11,metal);
    for(const x of [34,52,79]) box(s,x,20,6,14,bronze,11,metal);
    jar(s,31,67,21,plum,12);
    box(s,10,69,42,8,bronze,14,metal);
    for(const x of [19,36]) box(s,x,79,7,13,ash,15);
    gem(s,29,65,8,jade,16,false);
    box(s,56,78,46,13,timber,17);
    for(const [x,y,p] of [[62,71,ice],[76,59,jade],[91,66,crystal]]) {
      box(s,x-5,y,12,81-y,p,18);
      box(s,x-3,y-5,8,6,bronze,19);
      s.rect(x-3,y+1,3,76-y,canvas.lt,20);
      s.rect(x+1,76-(f*2+x)%7,2,2,ice.hi,21);
    }
    return;
  }
  groupAwning(s,plum);
  for (let x=23;x<82;x+=19) {
    box(s,x,43,15,33,canvas,14);
    for (const y of [48,52,67,71]) s.rect(x+1,y,12,1,canvas.md,14);
    s.rect(x+3,46,6,28,canvas.hi,15);
    box(s,x,56,15,7,oxblood,16);
  }
  s.box25D(14,77,81,14,6,ash,17);
  for (const x of [15,38,61]) {
    box(s,x,81,21,14,plum,18);
    box(s,x+6,84,10,5,gold,19);
  }
  jar(s,84,81,16,glaze,20);
  for (const [x,y] of [[68,53],[80,46],[96,48],[96,63]]) {
    stroke(s,[83,68,x+sine[f],y],leafy.b,3,22);
    s.disc(x+sine[f],y,6,4,jade.b,23);
    s.rect(x-4,y-2,4,2,leafy.hi,23);
  }
}

function radioStation(s,board,f) {
  for(const x of [11,88]) post(s,x,44,48,glaze);
  if (board) {
    for(const [x,y] of [[10,27],[80,13]]) {
      box(s,x+8,y,5,70-y,ice,7,metal);
      face(s,[x,y+7,x+12,y+13,x+25,y-1,x+18,y+15,x+6,y+20],slate.b,8,metal);
      stroke(s,[x,y+6,x+10,y+12,x+24,y],ice.lt,3,9,metal);
      gem(s,x+8,y,4,crystal,10,false);
    }
    octagon(s,53,39,27,glaze,12,6);
    s.disc(53,39,22,22,ink.b,13);
    for(const path of [[34,31,41,31,47,37,54,29,65,29],[37,49,49,49,57,41,72,41],[43,56,51,56,63,45]]) {
      stroke(s,path,jade.b,2,14);
      for(let i=0;i<path.length;i+=2) rivet(s,path[i],path[i+1],ice,15);
    }
    const sweep=spoke(53,39,18,f*2-2);
    stroke(s,[53,39,...sweep],ice.b,2,15);
    s.disc(...sweep,2,2,canvas.hi,15);
    gem(s,53,34,6,ice,16,false);
    face(s,[22,63,86,63,102,87,9,87],slate.b,17,metal);
    for(let i=0;i<5;i++) {
      const x=28+i*12;
      box(s,x,67,10,16,i%2?bronze:glaze,18,metal);
      s.rect(x+2,70,6,8,jade.lt,19,metal);
    }
    box(s,9,86,91,6,ice,20,metal);
    return;
  }
  for(const [x,y] of [[19,31],[44,11],[69,29]]) {
    box(s,x,y,22,83-y,slate,7,metal);
    box(s,x+3,y+4,16,78-y,glaze,8,metal);
    for(let k=y+8;k<75;k+=9) {
      box(s,x+5,k,12,6,k<y+12+6*f?slate:jade,9,metal);
      s.rect(x+5,k,4,2,ice.hi,10);
    }
    for(const py of [y,74]) box(s,x-2,py,26,7,ice,11,metal);
  }
  stroke(s,[10,60,10,37,28,18,47,18],bronze.b,6,12,metal);
  stroke(s,[65,18,79,18,99,34,99,63],bronze.b,6,12,metal);
  stroke(s,[8,60,8,36,27,16,47,16],gold.lt,2,12,metal);
  stroke(s,[65,16,79,16,98,33,98,63],bronze.lt,2,12,metal);
  for (const x of [10,99]) {
    box(s,x-4,52,9,12,glaze,13,metal);
    rivet(s,x,58,gold,13);
  }
  s.box25D(17,81,78,11,6,ice,13);
  for(let x=23;x<89;x+=12) box(s,x,82,9,6,slate,14);
  gem(s,55,81,12,glaze,15,false);
  gem(s,55,81,7,crystal,16,false);
  for (const x of [19,44,69]) {
    const y=x===44?26:46;
    s.rect(x+3,y+(3-f)*5,13,2,ice.hi,17,metal);
  }
}
