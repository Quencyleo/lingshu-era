import assert from 'node:assert/strict';
import { installHeadlessCanvasShim, lintRgbaAsset } from '../tools/pixel_workbench.mjs';
import { treeSprite } from '../js/landscapeArt.js';
import { FELLABLE_TREE_TYPES } from '../js/config.js';
import { treeProduct } from '../js/forestry.js';

installHeadlessCanvasShim();
const { PixelSpriteBank }=await import('../js/sprites.js');
const { PixelRenderer }=await import('../js/renderer.js');
const { spawnLootBurst,showFallingTree }=await import('../js/entities.js');
const bank=new PixelSpriteBank(),art=bank.props;
const ids=Object.keys(art).filter(k=>k.startsWith('woodland_') || /^(pine|bamboo)_(east|west)$/.test(k) || FELLABLE_TREE_TYPES.has(k));
const unique=new Set();
assert.equal(ids.length,39);
for(const name of ids) {
  const s=art[name];
  assert.deepEqual([s.width,s.height,s.hdScale],[s.drawW*2,s.drawH*2,2],name);
  const pixels=s.getContext('2d').getImageData(0,0,s.width,s.height).data;
  const audit=lintRgbaAsset(pixels,s.width,s.height,{id:'props:'+name,...s._meta});
  assert.deepEqual(audit.issues,[],name);
  unique.add(Buffer.from(pixels).toString('base64'));
  assert.equal(!!s._emissiveCanvas,false,name);
}
assert.equal(ids.length,unique.size);
for(const kind of FELLABLE_TREE_TYPES) {
  const item=bank.getItemSprite(treeProduct(kind).id);
  assert.deepEqual([item.width,item.height,item.drawW,item.drawH],[32,32,16,16]);
  assert.ok(item.isHarvestIcon && !item._emissiveCanvas);
  assert.ok(treeSprite(art,kind,2,2));
}
assert.equal(treeSprite(art,'pine',1,1,3,true),art.woodland_ice);
assert.equal(treeSprite(art,'oak',1,1,2,true),art.woodland_grand_autumn);
assert.equal(treeSprite(art,'tree',1,1,2),art.woodland_maple);
assert.equal(treeSprite(art,'pine',1,1,3),art.frost_pine);
const renderer=Object.assign(Object.create(PixelRenderer.prototype),{sprites:bank,_a11y:{lowFx:true}});
const images=[],effects=[],turns=[];
const ctx={
 save(){},restore(){},fill(){},stroke(){},ellipse(){},beginPath(){},
 fillRect(){},fillText(){},strokeText(){},translate(){},rotate(a){turns.push(a);},
 drawImage(s){images.push(s);},
};
const g={activeLayer:'surface',day:2,timeOfDay:11,seasonIdx:3,forestry:{rows:{
 '2,5':{kind:'pine',phase:'cup',old:1,due:110},
}}};
const t={x:2,y:5,resource:{type:'pine',hp:30,maxHp:135}};
const paint=()=>{
 images.length=0;
 renderer._drawTallProp(ctx,g,{tile:t,res:t.resource,rType:'pine',rSpr:art.woodland_ice,tx:2,ty:5,px:64,py:160},1,true);
};
paint();
assert.deepEqual(images,[art.woodland_ice,art.woodland_cut_left_c,art.woodland_cup_full]);
g.day=1;t._cutFace=-1;
paint();
assert.deepEqual(images,[art.woodland_ice,art.woodland_cut_right_c,art.woodland_cup_empty]);
showFallingTree(g,t,-1);
g.fallingTrees[0].angle=-.5;
images.length=0;
renderer._renderFallingTrees(ctx,g,.15);
assert.equal(turns.at(-1),-.5);
assert.equal(images[0],art.woodland_ice);
const render=()=>{
 images.length=0;
 renderer._renderLootDrops(ctx,g,0,effects);
};
{
 const lights=[];
 renderer._enqueueEmissive=(...args)=>lights.push(args);
 const item={tile:t,res:{type:'spirit_tree',hp:110,maxHp:110},rType:'spirit_tree',rSpr:art.spirit_tree,tx:2,ty:5,px:64,py:160};
 assert(art.spirit_mote._emissiveCanvas);
 assert.equal(art.spirit_mote._emissiveCanvas.width,16);
 for (const [dark,low,n] of [[0,false,0],[.6,false,3],[.6,true,1]]) {
   lights.length=0;
   renderer._frameDarkness=dark;
   renderer._drawTallProp(ctx,g,item,1,low);
   assert.equal(lights.length,n);
   for (const [s,x,y,w,h,a] of lights) {
     assert.equal(s,art.spirit_mote);
     assert.equal(w,8);
     assert.equal(h,8);
     assert(x>38 && x<116 && y>105 && y<180 && a>0 && a<=1);
   }
 }
}
const [log]=spawnLootBurst(g,90,80,[['wood',1]],{fromHarvest:true,skipBlessingDouble:true});
Object.assign(log,{timber:1,z:0,age:.4});
render();
assert.equal(images.length,0);
for(let i=0;i<3;i++) {
 log.age=1;log.qty=i+1;
 render();
 assert.deepEqual(images,[art['woodland_log_'+'abc'[i]]]);
}
g.lootDrops=[];
const drop={itemId:'wood',layer:'surface',x:75,y:120,qty:6,ts:Date.now(),meta:{combat:true,delay:1800}};
g._netAuthority={activeDrops:new Map([['wood',drop]])};
render();
assert.equal(images.length,0);
drop.ts-=1300;
render();
assert.deepEqual(images,[art.woodland_log_c]);
console.log('[PASS] Seasonal trees, directional cuts, readable tap states and post-impact timber in local and shared rendering');
