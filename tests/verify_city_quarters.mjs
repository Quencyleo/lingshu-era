import assert from 'node:assert/strict';
import { installHeadlessCanvasShim } from '../tools/pixel_workbench.mjs';
import { INITIAL_SETTLEMENTS, TILE_SIZE } from '../js/config.js';
import { createSiegeWorld, isTileBlocked, isTileSolid } from '../js/world.js';
import { moveEntity } from '../js/entities.js';
import * as Campaign from '../js/siegeCampaign.js';
import * as Town from '../js/cityStewardship.js';
import { households } from '../js/cityScene.js';
import { drawQuarter } from '../js/cityQuarter.js';
import { registerSiegeArt } from '../js/siegeArt.js';
import { drawSiegeLandmarks, siegeDefenseSprite } from '../js/siegeView.js';
import { FRONT, tick as tickThreat } from '../js/siegeTactics.js';

const {SoftCanvas} = installHeadlessCanvasShim();
const bank = {props:{},items:{}};
registerSiegeArt(bank);
const dir = [[0,1],[0,-1],[1,0],[-1,0]];
function passable(world,x,y) {
  const found = new Set([y*world.width+x]);
  for (const n of found) {
    const a=n%world.width,b=Math.floor(n/world.width);
    for (const [dx,dy] of dir) {
      const u=a+dx,v=b+dy;
      if (!isTileBlocked(world,u,v)) found.add(v*world.width+u);
    }
  }
  return found;
}

// 分别从敌我两侧求战时连通区域。原本可达的地块，除了房屋本身，不能被新布置封死。
function intact(w,houses,x,y) {
  assert(!isTileBlocked(w,x,y));
  const open = passable(w,x,y);
  for (const tile of houses) delete tile.cityHouse;
  const original = passable(w,x,y);
  for (const tile of houses) {
    original.delete(tile.y*w.width+tile.x);
    tile.cityHouse=true;
  }
  const lost = [...original].filter(n=>!open.has(n)).map(n=>[n%w.width,Math.floor(n/w.width)]);
  assert(!lost.length,w.settlement.id+' 不可达格 '+JSON.stringify(lost));
}

// 实体移动走实际碰撞实现，检查房主、守兵、弟子、助战房客与御剑。
function collision(w,tiles) {
  let tested=0;
  for (const tile of tiles) {
    const {x,y}=tile;
    assert.equal(tile.building,null);
    assert(isTileSolid(tile) && isTileBlocked(w,x,y) && isTileBlocked(w,x,y,false,true));
    const approach=dir.find(([dx,dy])=>!isTileBlocked(w,x+dx,y+dy));
    if (!approach) continue;
    const [dx,dy]=approach;
    for (const [role,flying] of [['玩家',false],['守兵',false],['弟子',false],['房客',false],['御剑',true]]) {
      const mover={x:(x+dx+0.5)*TILE_SIZE,y:(y+dy+0.5)*TILE_SIZE,role,layer:'siege'};
      moveEntity(w,mover,-dx*TILE_SIZE,-dy*TILE_SIZE,false,role==='守兵',false,flying);
      const tx=Math.floor(mover.x/TILE_SIZE),ty=Math.floor(mover.y/TILE_SIZE);
      assert.deepEqual([tx,ty],flying?[x,y]:[x+dx,y+dy],w.settlement.id+' '+role);
    }
    tested++;
  }
  assert(tested > 24,w.settlement.id+' '+tested);
}

function street(g,row) {
  const w=g.worlds.siege, keys=[];
  drawQuarter(g,w,row,1.25,(key,x,y,a=1)=>{
    assert(bank.props['siege_'+key],key);
    assert(Number.isFinite(x+y+a));
    assert(a>0 && a<=1);
    keys.push(key);
  });
  return keys;
}

function locations(w,x,y,n,dy=0) {
  for(let k=0;k<=n;k++) {
    const u=x+k*(1-dy),v=y+k*dy;
    assert(!isTileBlocked(w,u,v),w.settlement.id+' 住户路线上有障碍 '+u+','+v);
  }
}

const lit = Object.keys(bank.props).filter(key=>bank.props[key]._emissiveCanvas);
assert.deepEqual(lit,['siege_quarter_wick']);
const visualSet = new Set();
for (const [id,city] of Object.entries(Town.CITIES)) {
  const st=structuredClone(INITIAL_SETTLEMENTS.find(s=>s.id===id));
  const w=createSiegeWorld(st);
  const g={settlements:[st],day:24,worlds:{siege:w},activeLayer:'siege',
    player:{x:30.5*TILE_SIZE,y:13.5*TILE_SIZE,hp:100},enemies:{siege:[]}};
  Campaign.openCampaign(g,w);
  const gates=w.operation.gates;
  const forts=new Set();
  let hubs=0;
  for(const tile of w.tiles.flat()) {
    const sprite=siegeDefenseSprite(w,tile,bank);
    if(!tile.building?.id.endsWith('_wall') && tile.building?.id!=='fortress_gate') {
      assert.equal(sprite,null);
      continue;
    }
    assert(sprite && !sprite._emissiveCanvas,id);
    assert.equal(sprite.width,2*sprite.drawW);
    assert.equal(sprite.height,2*sprite.drawH);
    if(sprite===bank.props['siege_fort_'+id+'_seal']) hubs++;
    forts.add(sprite);
  }
  const groups=gates.filter(([x,y])=>w.tiles[y-1][x].building?.id!=='fortress_gate');
  assert.equal(groups.length,hubs);
  assert(hubs>=1 && forts.size>=3);
  const preview=new SoftCanvas(w.width*TILE_SIZE,w.height*TILE_SIZE).getContext('2d');
  for(const name of ['beginPath','moveTo','lineTo','closePath','stroke','fill','arc','rotate']) preview[name] ??= ()=>{};
  const draw=preview.drawImage.bind(preview);
  let floors=0;
  preview.drawImage=(img,...args)=>{
    if(img===bank.props['siege_field_'+FRONT[id].art+'_ground']) {
      assert(args.every(Number.isFinite));
      assert.equal(args.length,8);
      floors++;
    }
    return draw(img,...args);
  };
  tickThreat(g,w,1.3);
  drawSiegeLandmarks(preview,g,w,bank,1.3);
  assert(floors>0);
  const houses=w.tiles.flat().filter(t=>t.cityHouse);
  intact(w,houses,w.spawnX,w.spawnY);
  intact(w,houses,30,13);
  collision(w,houses);
  for(const [x,y,key] of w.quarter.blocks) {
    if (key!=='gate'&&key!=='orbitGate') continue;
    assert(isTileBlocked(w,x-1,y));
    assert(isTileBlocked(w,x+1,y));
    for(const v of [y-1,y,y+1]) assert(!isTileBlocked(w,x,v),id+' 门洞 '+x+','+v);
  }
  const battle=street(g,null);
  assert(!battle.includes('quarter_wick'));
  assert(!battle.includes('quarter_cart'));
  const key = {qingyun:'barge',xuantian:'hall',mojia:'mill',chiyan:'tent',baigu:'shrine',cybertianting:'cutter'}[id];
  assert(battle.includes('quarter_'+key));
  visualSet.add([...new Set(battle)].sort().join(','));
  st.faction='player';
  st.outpostMode='tribute_branch';
  const row=Campaign.province(g,id);
  row.route=15;
  Campaign.restoreCity(g,w);
  for(const [x,y] of gates) {
    assert.equal(siegeDefenseSprite(w,w.tiles[y][x],bank),null);
    assert(!isTileBlocked(w,x,y));
  }
  intact(w,houses,30,13);
  for(const [,,,u,v,n] of households[id]) locations(w,u,v,n);
  const open=street(g,row);
  assert(open.length > battle.length,id);
  assert(!open.includes('quarter_broken'));
  if(id==='qingyun') {
    for(const tag of ['sign','pots','fishLine','airing','wick']) assert(open.includes('quarter_'+tag));
  }
  row.mode='raze';
  const razed=street(g,row);
  assert(razed.includes('quarter_broken'));
  assert(!razed.includes('quarter_wick'));
  row.mode='annex';
  row.level=2;
  Object.assign(row.office,{active:2,built:3,helped:3,cleared:true});
  Campaign.restoreCity(g,w);
  intact(w,houses,30,13);
  const bustling=street(g,row);
  assert(!bustling.includes('quarter_broken'));
  if (id==='baigu') assert(bustling.includes('quarter_garden'));
  if (id==='qingyun') assert(bustling.includes('quarter_cart'));
  for(const [x,y,n,dy] of [[32,13,5,0],[37,16,4,1],[33,16,3,0],[35,12,2,0]]) locations(w,x,y,n,dy);
  for(const {x,y} of city.districts) locations(w,x-1,y+1,2);
  const canvas=new SoftCanvas(w.width*TILE_SIZE,w.height*TILE_SIZE);
  const ctx=canvas.getContext('2d');
  // 软画布只实现像素绘制，路标描边在这里留空。
  for(const name of ['beginPath','moveTo','lineTo','closePath','stroke','fill','arc','rotate']) ctx[name] ??= ()=>{};
  let lamps=0;
  drawSiegeLandmarks(ctx,g,w,bank,0.9,{_enqueueEmissive(img,x,y,a,b,alpha) {
    assert.equal(img,bank.props.siege_quarter_wick);
    assert(Number.isFinite(x+y+alpha) && alpha>0 && alpha<=1);
    assert.equal(a,16);assert.equal(b,16);
    lamps++;
  }});
  assert(lamps>=2 && lamps<60,id+' 灯光 '+lamps);
  console.log('[PASS] '+id+' · '+houses.length+' 格屋基 · '+lamps+' 盏灯 · 战前战后通路、四种行人、居民、御剑与实景绘制');
}
assert.equal(visualSet.size,6);
