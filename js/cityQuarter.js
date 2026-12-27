// 六城街巷沿地形铺设。居舍只在临时战区占地，街面布置不会进入宗门建筑与材料账。
import { TILE_SIZE } from './config.js';

// 坐标为地脚左下格。二间屋占一排两格，牌坊只挡两侧柱脚，正中的门洞可以自由穿行。
// 先落居舍，再布守军。作战、接管、拆城、复兴共用地脚，战中换景不会把脚下的路封死。
const single = new Set(['willow','pine','beacon','furnace','stoneLantern','spire']);
const trees = new Set(['willow','pine']);
const yards = {
  // 青云的民居沿内河和栈桥排列，西滩留出进出渡口的缺口。
  qingyun: {
    blocks:[
      [5,7,'home'],[8,8,'willow'],[3,10,'beacon'],[6,22,'wharf'],[11,21,'willow'],
      [21,7,'home'],[26,8,'willow'],[21,12,'willow'],[24,12,'wharf'],
      [26,16,'home'],[21,17,'beacon'],[22,23,'wharf'],[27,24,'home'],
      [29,9,'home'],[32,8,'willow'],[35,11,'inn'],[38,10,'willow'],
      [33,18,'wharf'],[38,19,'beacon'],[30,20,'inn'],[33,23,'home'],[37,23,'willow'],
    ],
    lanes:[['board',21,11,6,0,1],['board',28,11,6,0,1],['board',30,15,7],['board',19,17,9],
      ['board',8,11,5],['board',8,18,5],['curb',32,19,5],['curb',31,10,4]],
    props:[
      [15,7,'barge'],[11,14,'barge'],[14,22,'barge'],[6,4,'barge'],[25,4,'barge'],
      [10,11,'creel'],[7,17,'creel'],[24,17,'creel'],[32,15,'creel'],[25,23,'creel'],
      [31,9,'jars'],[33,11,'pots'],[38,12,'creel'],[27,12,'pots'],[25,16,'jars'],
      [29,20,'jars'],[35,18,'creel'],[30,22,'pots'],[37,8,'pots'],[3,21,'jars'],
      [36,15,'crate',1,'pots'],[25,19,'crate',2,'jars'],[36,19,'crate',3,'cart'],
      [34,11,'sign'],[32,20,'sign'],[29,24,'airing'],[27.5,9,'airing'],[37,11,'jars'],
      [26,12,'fishLine'],[32,18,'fishLine'],[24,23,'fishLine'],[32,23,'airing'],
    ],
  },
  // 玄天两翼剑台首尾以松林相接，沿山势开两道门。
  xuantian: {
    blocks:[
      [3,8,'pine'],[5,7,'pine'],[7,6,'pine'],[8,10,'hall'],[1,18,'pine'],[4,21,'pine'],
      [6,22,'pine'],[8,23,'pine'],[10,24,'pine'],[8,18,'gate'],
      [21,10,'pine'],[23,6,'hall'],[26,9,'pine'],[23,13,'gate'],[24,17,'pine'],
      [21,18,'pine'],[25,23,'hall'],[22,24,'pine'],[31,8,'hall'],[34,7,'pine'],
      [33,11,'gate'],[37,11,'pine'],[38,9,'pine'],[31,19,'gate'],[35,19,'pine'],
      [36,22,'hall'],[38,23,'pine'],[33,23,'pine'],
    ],
    lanes:[['curb',11,6,8],['curb',11,10,8],['curb',11,19,8],['curb',11,23,8],
      ['curb',26,14,11],['curb',26,17,11],['curb',34,5,7,0,1],['curb',34,18,6,0,1]],
    props:[
      [13,11,'stoneLantern'],[13,23,'stoneLantern'],[6,13,'pots'],[20,16,'pots'],[23,23,'swords'],[30,8,'airing'],
      [25,6,'swords'],[26,11,'pots'],[32,11,'swords'],[36,10,'pots'],[37,7,'swords'],
      [25,19,'swords'],[33.5,19,'swords'],[29,19,'pots'],[31,23,'pots'],[38,17,'stoneLantern'],
      [33,15,'crate',1,'pots'],[35,15,'crate',2,'swords'],[29,16,'crate',3,'cart'],
    ],
  },
  // 墨家工巷让出三条逆接主路，行架与吊臂落在轨道外侧。
  mojia: {
    blocks:[
      [4,9,'mill'],[7,10,'gantry'],[3,19,'mill'],[7,21,'gantry'],[14,4,'mill'],
      [16,10,'gantry'],[15,19,'mill'],[17,23,'gantry'],[21,6,'mill'],[25,12,'gantry'],
      [22,17,'gantry'],[24,24,'mill'],[27,18,'mill'],[30,7,'mill'],[32,10,'gantry'],
      [36,11,'mill'],[38,7,'furnace'],[32,18,'mill'],[35,18,'gantry'],[32,22,'furnace'],
      [37,23,'mill'],
    ],
    lanes:[['rail',4,11,5],['rail',4,18,5],['rail',10,6,17,0,1],['rail',16,6,17,0,1],
      ['rail',23,12,14],['rail',23,17,14],['rail',28,5,20,0,1],['rail',34,7,15,0,1]],
    props:[
      [6,12,'crate'],[8,18,'crate'],[15,12,'winch'],[17,17,'crate'],[15,24,'winch'],
      [23,10,'winch'],[24,17,'crate'],[26,6,'crate'],[26,15,'winch'],[24,22,'winch'],
      [31,10,'crate'],[35,10,'winch'],[37,6,'crate'],[34.5,24,'airing'],[36,15,'crate'],[30,21,'winch'],
      [34,23,'crate'],[29,16,'crate',1,'winch'],[34,18,'crate',2,'winch'],[29,8,'crate',3,'cart'],
    ],
  },
  // 赤炎在冷却沟两侧扎营，红帐疏密错开，南北阀和守炉圈内留白。
  chiyan: {
    blocks:[
      [2,7,'tent'],[8,7,'tent'],[5,10,'furnace'],[9,11,'tent'],[2,19,'tent'],[7,19,'tent'],
      [10,22,'furnace'],[12,17,'furnace'],[16,11,'furnace'],[15,21,'tent'],[22,20,'furnace'],
      [24,7,'furnace'],[25,11,'tent'],[26,18,'tent'],[24,23,'furnace'],[29,7,'tent'],
      [31,10,'furnace'],[34,11,'tent'],[37,10,'tent'],[37,6,'furnace'],[33,19,'tent'],
      [36,18,'furnace'],[31,23,'tent'],[36,23,'tent'],
    ],
    lanes:[['mat',4,12,9],['mat',4,17,9],['mat',24,14,5],['curb',26,6,5,0,1],
      ['curb',28,18,7,0,1],['mat',31,11,7],['mat',31,19,7],['mat',34,10,12,0,1]],
    props:[
      [4,9,'swords'],[9,8,'pots'],[35,6,'airing'],[7,16,'jars'],[5,20,'crate'],[12,22,'swords'],
      [17,17,'crate'],[21,10,'pots'],[22,9,'crate'],[27,11,'jars'],[31,6,'crate'],
      [33,11,'swords'],[36,11,'pots'],[36,16,'jars'],[33,17,'swords'],[38,18,'crate'],
      [35,23,'swords'],[29,22,'crate'],[26,15,'crate',1,'pots'],[32,20,'crate',2,'cart'],
    ],
  },
  // 白骨墓室的残碑、龛灯和药圃随安葬进度恢复。
  baigu: {
    blocks:[
      [3,7,'stoneLantern'],[7,8,'shrine'],[5,10,'pine'],[4,19,'stoneLantern'],[7,22,'shrine'],
      [9,23,'stoneLantern'],[13,7,'stoneLantern'],[22,10,'stoneLantern'],[23,12,'shrine'],
      [22,19,'pine'],[24,17,'stoneLantern'],[27,11,'stoneLantern'],[28,19,'shrine'],
      [30,8,'shrine'],[33,8,'pine'],[33,11,'shrine'],[37,11,'stoneLantern'],
      [36,7,'stoneLantern'],[34,18,'shrine'],[38,18,'pine'],[31,22,'shrine'],[36,23,'pine'],
    ],
    lanes:[['curb',9,7,8],['curb',9,22,8],['curb',21,13,11],['curb',21,16,11],
      ['curb',27,8,11],['curb',28,21,8],['curb',33,10,11,0,1]],
    props:[
      [16,7,'mound',1,'garden'],[12,22,'mound',1,'garden'],[6,12,'mound'],[7,17,'mound'],
      [25,7,'mound',2,'garden'],[25,22,'mound',2,'garden'],[24,15,'mound',1,'garden'],
      [29,11,'mound',2,'garden'],[31,10,'pots'],[36,10,'mound',2,'garden'],
      [38,8,'pots'],[36,15,'mound',3,'garden'],[33,18,'pots'],[36,18,'mound',2,'garden'],
      [30,18,'mound',1,'garden'],[30,23,'pots'],[33,23,'mound',3,'garden'],[28,9,'pots'],
    ],
  },
  // 天庭天桥跨越虚空泊位，浮舟停在船坞外侧，舰桥下穿行。
  cybertianting: {
    blocks:[
      [2,12,'spire'],[2,17,'spire'],[4,12,'orbital'],[7,18,'spire'],[10,9,'orbital'],
      [14,7,'spire'],[10,21,'spire'],[14,22,'orbital'],[21,6,'spire'],[22,11,'orbital'],
      [24,16,'spire'],[27,13,'orbitGate'],[21,21,'orbital'],[27,23,'spire'],
      [32,8,'orbital'],[37,10,'spire'],[36,6,'orbital'],[33,12,'spire'],
      [29,18,'orbitGate'],[36,19,'spire'],[31,23,'orbital'],[37,22,'orbital'],
    ],
    lanes:[['stars',6,13,14],['stars',6,15,14],['stars',8,6,18,0,1],['stars',22,8,15,0,1],
      ['stars',27,12,10],['stars',27,17,10],['stars',36,5,19,0,1],['stars',24,9,14],['stars',24,20,14]],
    props:[
      [4,7,'cutter'],[11,12,'cutter'],[16,18,'cutter'],[4,23,'cutter'],[42,20,'cutter'],
      [32.5,10,'cutter'],[32.5,19,'cutter'],[15,9,'crate'],[8,22,'crate'],[22,17,'capacitor'],
      [26,11,'capacitor'],[28,18,'crate'],[26,6,'crate'],[25,18,'capacitor'],[38,12,'crate'],
      [31,9,'capacitor'],[35,16,'crate',1,'capacitor'],[38,18,'crate'],[34,23,'capacitor'],
      [30,20,'crate',2,'capacitor'],[29,11,'crate',3,'cart'],
    ],
  },
};

const gate = key => key === 'gate' || key === 'orbitGate';
export function layQuarter(world, isBlocked) {
  if (world.quarter) return;
  const plan = yards[world.operation.id];
  const scene = { blocks:[], props:[], lanes:[] };
  for (const [x,y,key] of plan.blocks) {
    const dx = gate(key) ? [0,2] : single.has(key) ? [0] : [0,1];
    const footprint = dx.map(i => world.tiles[y][x+i]);
    if (footprint.some(t=>!t || t.building || t.resource || isBlocked(world,t.x,t.y))) continue;
    for (const tile of footprint) tile.cityHouse = true;
    scene.blocks.push([x+dx.at(-1)*0.5,y,key]);
  }
  for (const prop of plan.props) {
    const [x,y,key] = prop;
    if (!world.tiles[y][Math.floor(x)]?.building || key === 'cutter') scene.props.push(prop);
  }
  for (const [key,x,y,n,dx=1,dy=0] of plan.lanes) {
    for (let i=0;i<n;i++) {
      const a=x+i*dx,b=y+i*dy,t=world.tiles[b]?.[a];
      if (!t || t.building || t.resource || t.isBridge || isBlocked(world,a,b)) continue;
      scene.lanes.push([a,b,key+(dy?'V':'H')]);
    }
  }
  // 预排地脚顺序。前排屋檐遮住后排小物；托付和指引在这层之后绘制。
  scene.pieces = [...scene.blocks.map(art=>({art,house:true})), ...scene.props.map(art=>({art,house:false}))];
  scene.pieces.sort((a,b)=>a.art[1]-b.art[1]);
  world.quarter = scene;
}

// 灯芯坐标相对于画面的底部中央，单位为原画像素。仅增加一个小发光遮罩。
const sockets = {
  home:[[-55,50]], inn:[[-55,47],[55,47]], wharf:[[-57,60],[56,60]],
  hall:[[-62,45],[62,45]], gate:[[-41,80],[41,80]], beacon:[[0,132]],
  shrine:[[-47,48],[47,48]], tent:[[32,52]], furnace:[[0,35]],
  mill:[[-52,51]], stoneLantern:[[0,73]], cart:[[28,43]], barge:[[-45,53],[41,53]],
};
export function lightWick(stamp,x,y,offset,height,alpha=1) {
  stamp('quarter_wick',x+offset/64,y-(height-11)/64,alpha);
}
function ruined(row, x, y, key) {
  if (!row || trees.has(key)) return false;
  if (row.mode === 'raze') return true;
  if (!row.scar.length || row.office.cleared) return false;
  return row.scar.some(n => Math.abs(n % 44 - x) + Math.abs(Math.floor(n / 44) - y) <= 6);
}

export function drawQuarter(game,world,row,elapsed,stamp) {
  const scene = world.quarter;
  if (!scene) return;
  const occupied = row?.mode === 'annex';
  const level = occupied ? row.office.helped : 0;
  const fighting = !world.victoryClaimed;
  const time = game.a11y?.lowFx ? 0 : elapsed || 0;
  const px = game.player.x / TILE_SIZE - 0.5, py = game.player.y / TILE_SIZE - 0.5;
  const lights = occupied && (row.office.cleared || !row.scar.length);
  // 不在桥面、工事或修路上重复铺装。
  for (const [x,y,key] of scene.lanes) {
    if (!world.tiles[y][x].isBridge) stamp('quarter_'+key,x,y,fighting?0.68:0.91);
  }
  for (const {art,house} of scene.pieces) {
    if (house) {
      drawHouse(row,art,px,py,time,lights,stamp);
      continue;
    }
    const [x,y,old,need,next] = art;
    const key = level >= need ? next : old;
    const afloat = key === 'cutter' || key === 'barge';
    if (row?.mode === 'raze' && key !== 'mound') continue;
    if (key === 'barge' && y===14 && level) continue;
    if (!afloat && (fighting || row?.mode === 'pending') && key !== 'mound') continue;
    const dy = afloat ? (time ? Math.round(Math.sin(time*1.7+x)*2)/TILE_SIZE : 0) : 0;
    const close = !afloat && Math.abs(px-x)<0.9 && Math.abs(py-y)<0.9;
    if (!afloat) stamp('quarter_smallShade',x+0.08,y+0.11,close?0.36:0.62);
    stamp('quarter_'+key,x,y+dy,close?0.5:1);
    if (lights && sockets[key]) {
      for (const [dx,height] of sockets[key]) lightWick(stamp,x,y+dy,dx,height,close?0.5:1);
    }
  }
}

function drawHouse(row,[x,y,key],px,py,time,lights,stamp) {
  const rubble = ruined(row,x,y,key);
  const behind = Math.abs(px-x) <= 1.2 && py < y && y-py < 2.4;
  const opacity = behind ? 0.48 : 1;
  // 保持牌坊中央的通路可读，废墟也只占两根柱脚。
  if (gate(key)) {
    for (const u of [x-1,x+1]) stamp('quarter_smallShade',u+0.11,y+0.18);
  } else stamp(single.has(key)?'quarter_smallShade':'quarter_shade',x+0.15,y+0.18,rubble?0.72:1);
  if (rubble) {
    if (gate(key)) {
      for (const u of [x-1,x+1]) stamp('town_ruin',u,y,opacity);
    } else stamp(single.has(key)?'town_ruin':'quarter_broken',x,y,opacity);
    return;
  }
  stamp('quarter_'+key,x,y,opacity);
  if (lights && sockets[key]) {
    for (const [dx,height] of sockets[key]) {
      lightWick(stamp,x,y,dx,height,opacity*(0.9 + 0.09*Math.sin(4*time+x)));
    }
  }
}
