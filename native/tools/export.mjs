// Offline art import from the owner's local game checkout. The shipped game never invokes JS.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL,fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const base=path.resolve(process.argv[2]||path.join(root,(fs.existsSync(path.join(root,'../js/sprites.js'))?'..':'../lingshu-era')));
const load=rel=>import(pathToFileURL(path.join(base,rel)).href);
const {installHeadlessCanvasShim,renderContactSheetPng}=await load('tools/pixel_workbench.mjs');
installHeadlessCanvasShim();
const {PixelSpriteBank}=await load('js/sprites.js');
const {getCharacterMapSprite,getCharacterPortraitCanvas,founderPerson}=await load('js/characterAppearance.js');
const bank=new PixelSpriteBank(), assets=[], sheet=[];
const dir=path.join(root,'assets');
fs.mkdirSync(dir,{recursive:true});
fs.mkdirSync(path.join(root,'qa'),{recursive:true});
function save(key,c,show=false) {
 if(!c?.width)throw new Error('Missing '+key);
 const data=Buffer.from(c.toDataURL().split(',')[1],'base64');
 fs.writeFileSync(path.join(dir,key+'.png'),data);
 assets.push(key+' '+c.width+'x'+c.height);
 if(show)sheet.push({id:key,width:c.width,height:c.height,rgba:c.rgba||c.getContext('2d').getImageData(0,0,c.width,c.height).data});
}
const pick={
 tiles:'grass_0 grass_1 grass_2 grass_5 grass_6 grass_11 grass_12 grass_18 grass_21 grass_22 grass_26 grass_30 path stone_path water_0 water_1 water_2 water_3 bridge tilled_wet stone_floor mountain_0 mountain_1 mountain_2 mountain_3 mountain_4 mountain_5',
 props:'bamboo oak pine blossom_tree frost_pine berry_bush herb spirit_ore stone dao_lotus court_sword_tomb_ruin court_jade_pavilion_ruin court_frost_monolith_ruin hill_seal_flame street_prop_baskets',
 buildings:'palace sect_palace bed_house med_bed arrow_turret spirit_pillar training_dummy town_well campfire_0 campfire_1 campfire_2 campfire_3 spirit_lamp spike_trap warning_bell dining_table wood_fence storage_chest market_stall memorial_stele alchemy_stove town_banner ferment_barrel_0 ferment_barrel_1',
 crops:'rice_1 rice_2 rice_3 rice_4',
 enemies:'shadow_fiend frost_wraith runner_zombie guardian_frost_stag boss_crystal_dragon raider flame_gunner',
 beasts:'spirit_stag wild_rabbit spirit_chicken',
 items:'wood rice spirit_stone bloodginseng bandage flying_sword steel_sword tool_axe tool_pick tool_hoe jade_incense dragon_pill lingzhi seed_rice horn_longbow jade_pendant spirit_wine relic_dynasty_coin'
};
for(const [group,keys] of Object.entries(pick)){
 for(const key of keys.split(' ')){
   const c=bank[group][key];save((group==='items'?'i_':'')+key,c);
   if(c._emissiveCanvas)save(key+'_lit',c._emissiveCanvas);
 }
}
const cast=[founderPerson('gu_changfeng'),founderPerson('su_qingqiu'),founderPerson('chen_mobai'),
 {id:'lf4',name:'阿禾',role:'farmer',gender:'F',age:22,appearanceSeed:'bright77',appearance:{gender:'F',lineage:'human',outfitIdx:4}},
 {id:'lf5',name:'谢无咎',role:'soldier',gender:'M',age:29,appearanceSeed:'brr',appearance:{lineage:'dragon_born',gender:'M',outfitIdx:3}}];
for(const [i,a] of cast.entries()){
 save('face'+i,getCharacterPortraitCanvas(a),true);
 for(const [di,d] of ['south','east','north','west'].entries()){
  for(let f=0;f<4;f++)save('p'+i+'_'+di+'_'+f,getCharacterMapSprite(a,f,{dir:d}));
 }
}
fs.writeFileSync(path.join(root,'qa/art-index.txt'),assets.join('\n'));
fs.writeFileSync(path.join(root,'qa/faces.png'),renderContactSheetPng(sheet,{scale:2,bg:['day']}));
console.log(assets.length,'assets');
