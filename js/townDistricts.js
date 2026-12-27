// 五镇的老街按聚落表里的坐标落地。这里的廊柱、背墙属于市镇，绝不充当玩家建筑或仓储。
import { TILE_SIZE } from './config.js';
import { getTile, isTileSolid, hasReservedFootprint } from './world.js';

const streetPlan=Object.freeze({
  pastoral: {
    home:'farmstead', counter:'inn',
    halls:[['brewery',3,6,3],['kitchen',-1.5,6,4]],
    market:['grain','silk','fruit','tea'],
    details:[['frame',-8,1],['baskets',8,1],['coop',-5,5],['pots',6,5],['bench',-2,1],['bench',2,1],['racks',-10,-4],['books',-3,-4],['baskets',4,-4],['cart',9,-4],['loom',-9,5]],
  },
  industrial: {
    home:'brick', counter:'canteen',
    halls:[['kilns',-7,-7,7],['assembly',-7.5,-4,6],['warehouse',-9,-1,3]],
    market:['blades','parts'],
    details:[['cogs',-4,-4],['coal',-9,2],['barrels',-7,-1],['cart',9,2],['weapons',5,-4],['weapons',9,-4],['cogs',-5,2],['cart',-9,-2],['cargo',6,3],['cogs',9,4],['barrels',-5,4]],
  },
  spring: {
    home:'garden',counter:null,
    halls:[['dispensary',5,2,5],['apothecary',-6,-5,3],['drying',-3,-5,3]],
    market:['herbs'],
    details:[['herbs',-7,2],['kettle',-6,-1],['bench',-3,4],['frame',7,-2],['pots',3,5],['herbs',-7,-3],['herbs',-5,-3],['books',4,-3],['pots',-6,3],['bench',1,2]],
  },
  frost: {
    home:'cabin',counter:'lodge',
    halls:[],
    market:['furs','blades'],
    details:[['logs',-7,-3],['logs',7,-3],['weapons',-5,6],['weapons',5,6],['sled',-2,6],['coal',2,6],['loom',5,-4],['target',8,1],['target',-8,1],['sled',-4,-4],['logs',-8,7],['logs',8,7]],
  },
  harbor: {
    home:'wharf',counter:'taphouse',
    halls:[['dock',-7,-6,3],['netloft',-4,-6,3]],
    market:['catch','silk','fruit'],
    details:[['barrels',8,-2],['nets',-8,2],['cargo',7,2],['cart',-4,2],['baskets',5,2],['dryfish',9,-1],['dryfish',-9,-1],['nets',6,-4],['cargo',-6,-4]],
  },
});

// x/y 均在聚落面向玩家的一侧。两间相同民居有不同的侧间、晒架与居家物件。
export function streetRooms(town) {
  const plan=streetPlan[town.style];
  if (!plan) return null;
  const halls=[], stalls=[], yards=[], details=[];
  const hall=([kind,x,y,w],variant=0)=>halls.push({kind,x,y,w,variant});
  for (const q of plan.halls) hall(q);
  let home=0;
  for (const [x,y,id] of town.buildings) {
    if (id==='house') hall([plan.home,x,y,3],(home++)%4);
    if (id==='tavern_counter') hall([plan.counter,x+0.5,y,4]);
    if (id==='market_stall') stalls.push({x:x+0.5,y,goods:plan.market[stalls.length]});
    if (id==='armory') yards.push({x:x+0.5,y:y+1,kind:town.style==='frost'?'fort':'arsenal'});
    if (id==='town_gatehouse') yards.push({x:x+0.5,y,kind:town.style==='frost'?'snowgate':'ironbar'});
    if (id==='turret') details.push({kind:'sentry',x,y:x<0 && y<0?-9:y,solid:true});
  }
  for (const [kind,x,y] of plan.details) details.push({kind,x,y});
  const signs={
    pastoral:[['honey',5.5,6.25]],industrial:[],spring:[],
    frost:[['hunt',-7.9,-4.85],['weave',4.4,-4.85]],
    harbor:[['ship',-5.6,3.9],['ship',4.4,3.9]],
  };
  return {halls,stalls,yards,details,signs:signs[town.style]};
}

export function protectedTownTile(t) {
  return !t || t.landmark || t.tilled || t.crop || t.buildingPartOf || t.artificialRock || hasReservedFootprint(t) ||
    t.building && !t.building.townOwned;
}

// 只在首建与载入复原静态地形时执行。进场时已经存在的玩家产业和建筑副格优先。
export function stampTownDistrict(world,town) {
  const plan=streetRooms(town);
  if (!plan) return;
  const at=(x,y)=>getTile(world,town.cx+x,town.cy+y,false);
  const protect=t=>protectedTownTile(t) || t.ground==='water' || !!t.resource || !!t.ruin;
  plan.halls=plan.halls.filter(h=>{
    const left=h.x-(h.w-1)/2;
    const walls=[];
    for (let j=0;j<h.w;j++) {
      const t=at(left+j,h.y-1), front=at(left+j,h.y);
      // 某些荒野种子会在大作坊内部保留原生宝匣。仍可进门拾取，但绝不把它封进墙里。
      const chest=front?.building?.id==='tomb_chest' && !front.landmark && !front.crop && !front.buildingPartOf;
      if (protect(t) || protect(front) && !chest || t.building) return false;
      walls.push(t);
      if (j===0 || j===h.w-1) {
        if (front.building) return false;
        walls.push(front);
      }
    }
    for (const t of walls) t.cityHouse=true;
    return true;
  });
  plan.details=plan.details.filter(d=>{
    const t=at(d.x,d.y);
    if (protect(t) || t.building || t.cityHouse) return false;
    if (d.solid) t.cityHouse=true;
    return true;
  });
  plan.stalls=plan.stalls.filter(d=>at(d.x-0.5,d.y)?.building?.id==='market_stall');
  plan.yards=plan.yards.filter(d=>at(d.x-0.5,d.y-(d.kind==='arsenal'||d.kind==='fort'?1:0))?.building?.townOwned);
  // 摊顶、柜台后缘与花圃只限制巡游落点。门槛仍对来访玩家开放。
  const awning=(x,y)=>{
    const t=at(x,y);
    if(t && !protectedTownTile(t)) t.townAwning=true;
  };
  for (const h of plan.halls) {
    const left=h.x-(h.w-1)/2;
    for(let i=0;i<h.w;i++) {
      awning(left+i,h.y);
      awning(left+i,h.y-2);
    }
  }
  for (const stall of plan.stalls) {
    const right=at(stall.x+0.5,stall.y);
    if (!protect(right) && !right.building) right.cityHouse=true;
    for(const x of [stall.x-0.5,stall.x+0.5]) awning(x,stall.y-1);
  }
  for (const d of plan.details) awning(d.x,d.y);
  for (const [key,x,y] of gardens[town.style]) {
    const edge=key.startsWith('plot_')?1:0;
    for(let i=-edge;i<=edge;i++) awning(Math.round(x+i),Math.round(y));
  }
  for(const [,x,y] of plan.signs) awning(Math.round(x),Math.round(y));
  plan.paths=doorPaths(town,plan,at);
  if (town.harbor) {
    plan.ships=[-5,4].filter(x=>at(x,6)?.building?.townOwned && at(x,6).building.id==='harbor_boat');
    plan.crane=!!at(0,7)?.isBridge;
    plan.seawalls=[-1,1].filter(d=>[8,9,10].every(k=>at(k*d,9)?.ground==='water'));
    plan.buoys=[[-8,5.75],[-4.65,8.8],[4.5,8.8],[8.9,6.5]]
      .filter(([x,y])=>at(Math.round(x),Math.round(y))?.ground==='water');
  }
  if (town.style==='industrial') {
    const rails=plan.paths.filter(p=>p.kind==='raila' && p.y<=-4);
    plan.tram=rails.length===5;
  }
  town.district=plan;
}

// 旧存档中的人物有可能站在本次补上的后墙内，迁到最近一格步道，保留人物归属和工作指令。
export function clearTownWalls(game) {
  const world=game.worlds?.surface;
  const rescue=actor=>{
    if (!actor || !Number.isFinite(actor.x) || !Number.isFinite(actor.y) || actor.layer && actor.layer!=='surface') return;
    const x=Math.floor(actor.x/TILE_SIZE),y=Math.floor(actor.y/TILE_SIZE);
    const here=getTile(world,x,y,false);
    const lastPier=here?.townId==='ember_port' && here.ground==='water';
    if (!here?.cityHouse && !lastPier) return;
    for (let r=1;r<=6;r++) {
      for (let b=r;b>=-r;b--) for (let i=0;i<=2*r;i++) {
        const a=(i%2 ? 1:-1)*Math.ceil(i/2);
        if (Math.max(Math.abs(a),Math.abs(b))!==r || isTileSolid(world,x+a,y+b)) continue;
        actor.x=(x+a+0.5)*TILE_SIZE;
        actor.y=(y+b+0.5)*TILE_SIZE;
        return;
      }
    }
  };
  if (game.activeLayer==='surface') rescue(game.player);
  for (const actor of game.townNpcs || []) rescue(actor);
}

// 只揭开走近的那一间。门前两步内可见柜台，经过招牌时不会掀开隔壁街区。
export function roomOpening(player,x,y,span) {
  if (!player) return 0;
  const dx=Math.abs(player.x-x),dy=player.y-y;
  const free=Math.min(span*TILE_SIZE*0.5-10,96);
  return Math.max(0,Math.min(1,(free+17-dx)/17,(62-dy)/19,(dy+64)/22));
}

function picture(ctx,props,key,x,y,alpha=1) {
  const pic=props['street_'+key];
  if (!pic || alpha<0.01) return false;
  const old=ctx.globalAlpha;
  if (alpha!==1) ctx.globalAlpha=alpha;
  ctx.drawImage(pic,Math.round(x-pic.drawW/2),Math.round(y-pic.drawH),pic.drawW,pic.drawH);
  if (alpha!==1) ctx.globalAlpha=old;
  return true;
}

function lanternLight(renderer,lights,x,y,alpha=1,small=false) {
  if (!(renderer._frameDarkness>0.03) || alpha<0.1) return;
  const wick=renderer.sprites.props.siege_quarter_wick;
  if (wick?._emissiveCanvas) renderer._enqueueEmissive?.(wick,Math.round(x-8),Math.round(y-10.5),16,16,alpha);
  if (alpha>0.4) lights?.push({x,y,r:small?39:58,color:small?'rgba(246,171,87,0.20)':'rgba(255,169,76,0.27)'});
}

function shade(ctx,renderer,x,y,w) {
  if (renderer._gpuActiveThisFrame && renderer.gpu?.pushShadow) {
    renderer.gpu.pushShadow(x+7,y-5,w*0.54,15,0.27,{rotation:0.06});
  }
  const ao=renderer.sprites.ao?.building_48;
  if (ao) ctx.drawImage(ao,Math.round(x-w*0.55+4),y-20,Math.round(w*1.12),27);
}

const twoLamps=new Set(['inn','taphouse','lodge','canteen','dispensary','kilns','assembly']);

function drawHalls(renderer,ctx,game,town,plan,top,elapsed,lights) {
  const props=renderer.sprites.props;
  for (const h of plan.halls) {
    const x=town.worldX+h.x*TILE_SIZE,y=town.worldY+h.y*TILE_SIZE;
    const openness=roomOpening(game.player,x,y,h.w);
    const base=y+32;
    const key=h.kind;
    if (!top) {
      shade(ctx,renderer,x,base,h.w*TILE_SIZE);
      if (openness>0.001) picture(ctx,props,'room_'+key,x,base,openness);
      continue;
    }
    if (openness>0.5) {
      lanternLight(renderer,lights,x-h.w*16+14,base-74,openness,true);
    }
    if (!picture(ctx,props,'front_'+key,x,base,1-openness)) continue;
    roofLife(renderer,ctx,game,h,x,y,1-openness,elapsed,lights);
    const opacity=(1-openness)*(0.93+0.07*Math.sin(elapsed*3.2+h.x));
    lanternLight(renderer,lights,x-16,base-37,opacity);
    if (twoLamps.has(key)) lanternLight(renderer,lights,x+16,base-37,opacity,true);
  }
}

// 两条渲染路线共用设备与人物所在的前景。仅可见城镇参与绘制，绝不由绘制函数触发地图生成。
export function drawTownDistricts(renderer,ctx,game,world,minTx,maxTx,minTy,maxTy,elapsed,lights,top) {
  if (game.activeLayer!=='surface' || !world?.towns?.length || !renderer.sprites?.props) return;
  for (const town of world.towns) {
    const plan=town.district;
    if (!plan || town.cx+town.halfW+2<minTx || town.cx-town.halfW-2>maxTx ||
        town.cy+town.halfH+3<minTy || town.cy-town.halfH-4>maxTy) continue;
    if (!top) landscape(renderer,ctx,game,town,plan,elapsed,lights);
    drawHalls(renderer,ctx,game,town,plan,top,elapsed,lights);
    if (top) drawMarket(renderer,ctx,game,town,plan,elapsed,lights);
  }
}

function drawMarket(renderer,ctx,game,town,plan,elapsed,lights) {
  const props=renderer.sprites.props;
  const hour=game.timeOfDay??12,night=hour>=19.5 || hour<5.5;
  for (const stall of plan.stalls) {
    const x=town.worldX+stall.x*TILE_SIZE, y=town.worldY+stall.y*TILE_SIZE+18;
    picture(ctx,props,'stall_'+stall.goods,x,y);
    if (night && (stall.x<0 || stall===plan.stalls[0])) picture(ctx,props,'curtain',x-9,y-8);
    lanternLight(renderer,lights,x+30,y-31,0.9+0.09*Math.sin(elapsed*4+stall.y),true);
  }
  for (const d of plan.details) {
    const x=town.worldX+d.x*TILE_SIZE,y=town.worldY+d.y*TILE_SIZE+12;
    shade(ctx,renderer,x,y,34);
    picture(ctx,props,'prop_'+d.kind,x,y);
  }
  wharfAndWorks(renderer,ctx,game,town,plan,elapsed,lights);
  for (const [kind,dx,dy] of plan.signs) {
    picture(ctx,props,'post_'+kind,town.worldX+dx*TILE_SIZE,town.worldY+dy*TILE_SIZE+14);
  }
}

// 短径从现有主路向每个门槛扩散。只沿可走地面铺设，遇到泉水与实际家具就绕行。
function doorPaths(town,plan,at) {
  const lanes=new Map(), pending=[], chosen=new Set(), paths=[];
  const code=(x,y)=>(x+32)*64+(y+32);
  const free=(x,y)=>{
    const t=at(x,y);
    return !!t && !protectedTownTile(t) && !t.resource && !t.building && !t.isBridge && !isTileSolid(t);
  };
  const add=(x,y,prev)=>{
    if (Math.abs(x)>=town.halfW || Math.abs(y)>=town.halfH || lanes.has(code(x,y)) || !free(x,y)) return;
    const step={x,y,prev};
    lanes.set(code(x,y),step);
    pending.push(step);
  };
  for(let a=-town.halfW+1;a<town.halfW;a++) for (const b of [-1,0,1]) add(a,b,null);
  for(let b=-town.halfH+1;b<town.halfH;b++) for (const a of [-1,0,1]) add(a,b,null);
  for(let i=0;i<pending.length;i++) {
    const node=pending[i],{x,y}=node;
    add(x,y+1,node);add(x-1,y,node);add(x+1,y,node);add(x,y-1,node);
  }
  for(const room of [...plan.halls,...plan.stalls]) {
    let n=lanes.get(code(Math.floor(room.x),room.y+1));
    while (n?.prev && !chosen.has(n)) {
      const {x,y,prev}=n;
      const k=Math.abs(x*7+y*11)%3;
      const path={pastoral:'yard',spring:'leaf',frost:'snow',industrial:'iron',harbor:'board'}[town.style];
      const kind=path==='iron' || path==='board'?path+'a':path+['a','b','c'][k];
      const offset=path==='iron'||path==='board'?0:Math.round(Math.sin(x*0.7+y*1.13)*5);
      paths.push({x,y,kind,dx:prev.x===x?offset:0,dy:prev.y===y?offset:0});
      chosen.add(n);
      n=prev;
    }
  }
  if(town.style==='industrial') for(let y=-8;y<=3;y++) {
    if(free(-3,y)) paths.push({x:-3,y,kind:'raila',dx:0,dy:0});
  }
  return paths;
}

const gardens={
  pastoral:[
    ['plot_food',-7,-3.5],['plot_bee',6.5,-3.5],['plot_bee',6,4.25],['plot_food',-6.5,4.3],
    ['hedge',-10,-1],['hedge',9.5,-1],['hedge',-9.5,2],['hedge',9,2],
    ['lamp',-2.4,-3],['lamp',2.7,-3],['lamp',-3,3.2],['lamp',3,3.2],['lamp',-9.6,0.9],['lamp',9.5,0.9],
  ],
  industrial:[
    ['lamp',-2.25,-6],['lamp',2.2,-6],['lamp',-2.3,3.6],['lamp',2.25,3.6],
    ['lamp',10,1],['lamp',-10,1],['hedge',-6.1,7.8],['hedge',6.1,7.8],
  ],
  spring:[
    ['plot_herbs',-6.8,-2.2],['plot_herbs',-6.7,1],['plot_herbs',6,-2.7],
    ['plot_herbs',4.5,6.8],['plot_herbs',-6.2,6.8],['hedge',-8.6,3.5],['hedge',8.1,3.5],
    ['lamp',-1.1,-3],['lamp',-4.8,2.8],['lamp',3.5,3],['lamp',7.4,3.1],['lamp',-8.7,0],
  ],
  frost:[
    ['plot_snow',-5.5,-2.85],['plot_snow',5.4,-2.85],['plot_snow',6.3,7.3],['plot_snow',-6.3,7.3],
    ['lamp',-2.8,-4],['lamp',3,-4],['lamp',-2,3],['lamp',2,3],['lamp',9.6,0.8],['lamp',-9.6,0.8],
  ],
  harbor:[
    ['lamp',-2.5,-4],['lamp',3,-4],['lamp',-6,3],['lamp',6,3],['lamp',0.8,3.2],
    ['lamp',-9.5,2],['lamp',9.5,2],
  ],
};

function landscape(renderer,ctx,game,town,plan,elapsed,lights) {
  const props=renderer.sprites.props;
  const X=x=>town.worldX+x*TILE_SIZE,Y=y=>town.worldY+y*TILE_SIZE;
  for(const d of plan.paths) {
    picture(ctx,props,'path_'+d.kind,X(d.x)+d.dx,Y(d.y)+16+d.dy,0.81);
  }
  for(const obj of plan.yards) {
    const x=X(obj.x),y=Y(obj.y);
    if (obj.kind==='snowgate'||obj.kind==='ironbar') {
      shade(ctx,renderer,x,y+17,86);
      picture(ctx,props,'yard_'+obj.kind,x,y+18);
      for (const dx of [-37,34]) lanternLight(renderer,lights,x+dx,y-14);
    } else {
      picture(ctx,props,'yard_'+obj.kind,x,y+23);
    }
  }
  if (town.hotSpring) {
    for (let i=-4;i<=-1;i++) {
      picture(ctx,props,'pool_north',X(i),Y(-2.5)+10);
      picture(ctx,props,'pool_south',X(i),Y(2.5)+11);
    }
    for (let i=-2;i<=2;i++) {
      picture(ctx,props,'pool_west',X(-4.5),Y(i)+17);
      picture(ctx,props,'pool_east',X(-0.5),Y(i)+17);
    }
    for (const [x,y] of [[-3.8,-1.65],[-1.6,1.63],[-1.1,-0.35]]) {
      picture(ctx,props,'pool_lotus',X(x),Y(y)+12+Math.round(Math.sin(elapsed+x)*1.5));
    }
  }
  for (const [key,a,b] of gardens[town.style]) {
    const x=X(a),y=Y(b)+15;
    shade(ctx,renderer,x,y,key==='lamp'?21:key==='hedge'?55:85);
    picture(ctx,props,key,x,y);
    if(key==='lamp') lanternLight(renderer,lights,x,y-43,0.9+0.08*Math.sin(elapsed*3.1+b));
  }
}

// 同地段的住家沿屋顶作小型增建。烟仅在开灶、运炉时升起。
const dormers={
  farmstead:[null,['loft',0,-27],['stove',21,-33],['dormer',-4,-28]],
  brick:[['vent',-6,-26],null,['loft',-4,-26],['vent',-9,-28]],
  garden:[['dormer',0,-25],null,['stove',21,-33],['dormer',-4,-27]],
  cabin:[['horns',0,-29],null,['horns',0,-29],['loft',-2,-29]],
  wharf:[['watch',4,-33],null],
  netloft:[['watch',8,-32]],
  lodge:[['horns',0,-34]],
};
function plume(ctx,props,x,y,time,alpha,strength=1) {
  const cycle=time*0.52;
  for(let i=0;i<3;i++) {
    const a=(cycle+i/3)%1;
    const dx=(7*Math.sin(a*3.6+i*2)+12)*a;
    picture(ctx,props,'steam',x+dx,y+6-a*38,alpha*strength*0.55*(1-a));
  }
}

function roofLife(renderer,ctx,game,h,x,y,alpha,elapsed,lights) {
  const props=renderer.sprites.props;
  const cap=dormers[h.kind]?.[h.variant];
  const hour=game.timeOfDay??12;
  const dinner=hour>=5 && hour<9 || hour>=11 && hour<14 || hour>=17 && hour<20;
  const work=hour>=6 && hour<19.5;
  if (cap) {
    const [key,dx,dy]=cap;
    picture(ctx,props,'cap_'+key,x+dx,y+dy,alpha);
    if (key==='watch') lanternLight(renderer,lights,x+dx-1,y+dy-16,alpha,true);
    if (dinner && key==='stove') plume(ctx,props,x+dx,y+dy-42,elapsed+5,alpha);
    if (work && key==='vent') plume(ctx,props,x+dx-15,y+dy-43,elapsed+8,alpha);
  }
  if (h.kind==='kilns' && work) {
    for(let i=0;i<3;i++) plume(ctx,props,x-65+73*i,y-70+7*(i%2),elapsed+1.4*i,alpha);
  } else if (h.kind==='kitchen' && dinner || h.kind==='apothecary' && work) {
    plume(ctx,props,x+24,y-69,elapsed+3,alpha);
  } else if (h.kind==='cabin' && (h.variant%2 || !work)) {
    plume(ctx,props,x+29,y-64,elapsed+10+h.x,alpha,0.82);
  } else if (h.kind==='brick' && dinner && !cap) plume(ctx,props,x+18,y-70,elapsed,alpha,0.8);
}

function wharfAndWorks(renderer,ctx,game,town,plan,elapsed,lights) {
  const props=renderer.sprites.props;
  const hour=game.timeOfDay??12,working=hour>=6 && hour<19.5;
  if (plan.ships) {
    for (const d of plan.seawalls) {
      const x=town.worldX+9*d*TILE_SIZE,y=town.worldY+9*TILE_SIZE+17;
      picture(ctx,props,'seawall',x,y);
      if (d<0) {
        picture(ctx,props,'beacon',x+4,y-7);
        lanternLight(renderer,lights,x+4,y-70,0.95);
      } else {
        picture(ctx,props,'lamp',x-13,y-5);
        lanternLight(renderer,lights,x-13,y-48,0.86);
      }
    }
    for (const [dx,dy] of plan.buoys) {
      const x=town.worldX+dx*TILE_SIZE,y=town.worldY+dy*TILE_SIZE+Math.round(2*Math.sin(elapsed*1.8+dx));
      picture(ctx,props,'buoy',x,y);
    }
    for (const slot of plan.ships) {
      const merchant=slot<0;
      const x=town.worldX+(slot+0.5)*TILE_SIZE;
      const y=town.worldY+6*TILE_SIZE+20+Math.round(Math.sin(1.7*elapsed+slot)*1.5);
      picture(ctx,props,merchant?'merchant':'fishing',x,y);
      lanternLight(renderer,lights,x+(merchant?-45:46),y-38,0.96);
    }
    if (plan.crane) {
      const x=town.worldX+5,y=town.worldY+7*TILE_SIZE+6;
      shade(ctx,renderer,x,y,39);
      picture(ctx,props,'crane',x,y);
      lanternLight(renderer,lights,x-20,y-46);
    }
  } else if (plan.tram) {
    const x=town.worldX-3*TILE_SIZE;
    const y=town.worldY+(-6+(working?1.84*Math.sin(elapsed*0.43):1.8))*TILE_SIZE+14;
    shade(ctx,renderer,x,y,34);
    picture(ctx,props,'prop_cart',x,y);
  } else if (town.hotSpring) {
    for (const [x,y] of [[-3.2,-1.1],[-2.4,1.4],[-1.6,0.5]]) {
      plume(ctx,props,town.worldX+x*TILE_SIZE,town.worldY+y*TILE_SIZE,elapsed+x+5,1,0.5);
    }
  }
}
