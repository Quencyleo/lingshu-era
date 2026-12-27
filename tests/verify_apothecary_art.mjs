// 全表走实际图标库，检查注册顺序、同物异名、物产图鉴和实际产物。
import assert from 'node:assert/strict';
import { ITEMS, RECIPES } from '../js/config.js';
import { registerProduceArt } from '../js/produceArt.js';
import { PASTORAL_ITEMS } from '../js/pastoralCatalog.js';
import { catalogRecipes, supplyGroups } from '../js/recipeBook.js';
import { installHeadlessCanvasShim, lintRgbaAsset } from '../tools/pixel_workbench.mjs';

installHeadlessCanvasShim();
const { PixelSpriteBank }=await import('../js/sprites.js');
const { UIManager }=await import('../js/ui.js');
const bank = new PixelSpriteBank();
const ui = Object.assign(Object.create(UIManager.prototype),{game:{sprites:bank}});
const unique=new Map();
const all=Object.keys(ITEMS);
const catalog=[...Object.keys(PASTORAL_ITEMS),...supplyGroups().flatMap(g=>g.ids)];
assert.ok(all.length>=282);
assert.deepEqual(catalog.sort(),[...all].sort());
for(const id of all) {
  const icon=bank.getItemSprite(id);
  assert.equal(icon,bank.items[id],id);
  assert.deepEqual([icon.width,icon.height,icon.hdScale,icon.drawW,icon.drawH],[32,32,2,16,16],id);
  assert.ok(!icon._emissiveCanvas && !icon._emissiveRgba,id);
  const pixels=icon.getContext('2d').getImageData(0,0,32,32).data;
  const key=Buffer.from(pixels).toString('base64');
  assert.ok(!unique.has(key),id+' matches '+unique.get(key));
  unique.set(key,id);
  const lint=lintRgbaAsset(pixels,32,32,{id:'items:'+id,profile:'icon32',...icon._meta});
  assert.deepEqual(lint.issues,[],id);
  for(let i=0;i<1024;i++) if(pixels[i*4+3]) {
    const x=i%32,y=i>>5;
    assert.ok(x>0 && y>0 && x<31 && y<31,id);
  }
  assert.equal(bank.getItemDataUrl(id),icon.toDataURL('image/png'),id);
  assert.ok(ui._pxIconHtml(id,'','px-icon').includes('src="'+icon.toDataURL('image/png')+'"'),id);
  for(const row of catalogRecipes(id).uses) {
    assert.ok(row.cost.some(([k,n])=>k===id && n>0),id);
    assert.ok(catalogRecipes(row.target).makes.includes(row),row.target);
  }
}
const aliases={
  spirit_carp:'fish',seed_peach_fruit:'seed_peach',seed_star_flower:'seed_starflower',
  seed_quantum_shroom:'seed_quantumshroom',detox_elixir:'antiseptic_elixir',warming_salve:'meridian_salve',
  bearing:'steel_bearing',meridian_chip:'vein_microchip',bionic_night_vision:'bionic_night_eye',
  bionic_em_deflector:'bionic_em_shield',bionic_stealth_muffler:'bionic_stealth_dampener',
  mod_qi_barrel:'mod_accel_barrel',mod_rune_sight:'mod_rune_scope',mod_spirit_tassel:'mod_qi_tassel',
  rocket_stage:'rocket_module',ship_hull_core:'ship_hull',ship_warp_reactor:'warp_engine',
  ship_shield_lance:'orbital_lance',ship_habitat_pod:'bio_dome',
};
for(const [key,id] of Object.entries(aliases)) assert.equal(bank.getItemSprite(key),bank.getItemSprite(id),key);
const refs={...bank.items};
registerProduceArt(bank);
for(const [key,img] of Object.entries(refs)) assert.equal(bank.items[key],img,key);
const original=bank.items.antibiotic;
bank.items.antibiotic=bank.items.ammo;
registerProduceArt(bank);
assert.equal(bank.items.antibiotic,refs.ammo);
bank.items.antibiotic=original;
const stove=bank.buildings.alchemy_stove;
assert.deepEqual([stove.width,stove.height,stove.drawW,stove.drawH],[64,88,32,44]);
assert.ok(!stove._emissiveCanvas && !stove._emissiveRgba);
const pixels=stove.getContext('2d').getImageData(0,0,64,88).data;
assert.deepEqual(lintRgbaAsset(pixels,64,88,{id:'buildings:alchemy_stove',profile:'building',...stove._meta}).issues,[]);
for (const recipe of RECIPES) {
  for (const [id,count] of Object.entries(recipe.out || {})) {
    if(!ITEMS[id]||!recipe.in) continue;
    const listed=catalogRecipes(id).makes.find(r=>r.count===count && JSON.stringify(Object.fromEntries(r.cost))===JSON.stringify(recipe.in));
    assert.ok(listed,recipe.id);
  }
}
assert.ok(catalogRecipes('rice').uses.some(r=>r.target==='mess_porridge' && r.name==='伙房'));
assert.ok(catalogRecipes('turnip_jade').uses.some(r=>r.target==='seed_turnip_jade'));
assert.ok(catalogRecipes('turnip_jade').uses.some(r=>r.target==='dish_veggie_soup'));
console.log('[PASS] '+all.length+' unique sprites and catalog entries, '+Object.keys(aliases).length+' aliases, stove and '+RECIPES.length+' recipe records');
