import assert from 'node:assert/strict';
import { getTile, createSurfaceWorld, createSiegeWorld } from '../js/world.js';
import { evaluateUltimateQuest, ULTIMATE_STAGES } from '../js/landmarks.js';
import { districtPaving } from '../js/districtArt.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { journeyTarget } from '../js/trailJournal.js';

const surface=createSurfaceWorld(12761);
const g={
  activeLayer:'surface', timeOfDay:8, elapsed:1, day:1, year:1, seasonIdx:0,
  tutorialDone:true, worlds:{ surface }, player:{x:1408,y:1408,realm:0,cult:0},
  stats:{cropsPlanted:0,cropsHarvested:0}, disciples:[{}],
  inv:{seed_rice:12,credits:180}, backpackSlots:[{type:'item',id:'seed_rice'}],
  ui:{showMilestone(){}}, toast(){}, addLog(){}, addItem(k,n){this.inv[k]=(this.inv[k]||0)+n;},
};
const tick=()=>evaluateUltimateQuest(g,{force:true}).newlyCompleted;
const row=()=>journeyTarget(g);
const check=(id)=>ULTIMATE_STAGES.find(s=>s.id===id).check(g,g.ultimateQuest,false);
assert.equal(row().action.item,'seed_rice');
g.inv.credits=260;
assert.deepEqual(tick(),[]);
assert.equal(g.ultimateQuest.earned,0);
assert.equal(check('ember').done,false);
assert.equal(row().action.target.tx,surface.spawnX+2);
g.seasonIdx=3;
assert.equal(row().action.menu,'market','winter cannot select a spring seed');
g.seasonIdx=0;
const cell=getTile(surface,surface.spawnX+2,surface.spawnY+2);
cell.crop={id:'rice',growth:2,maxGrowth:30};
cell.watered=false;cell.moisture=.1;
assert.equal(row().action.item,'tool_hoe');
assert.deepEqual(tick(),[],'world tiles are not personal planting history');
g.stats.cropsPlanted++;
assert.deepEqual(tick(),['ember']);
assert.equal(g.ultimateQuest.earned,0);
assert.equal(row().action.menu,'market');
const balance=g.inv.credits;
g.inv.credits+=195;
assert.deepEqual(tick(),[]);
assert.equal(row().now,195);
g.inv.credits-=120;tick();g.inv.credits+=5;
assert.deepEqual(tick(),['sect']);
assert.equal(g.ultimateQuest.earned,200);
assert.equal(g.inv.credits,balance+80+150);
g.player.daoSkills=['a','b','c'];
assert.equal(check('foundation').done,false);
g.player.realm=3;
assert.deepEqual(tick(),['foundation']);
g.era=3;g.power={gen:60};
assert.deepEqual(tick(),['tiangong']);
g.cosmos={maxScale:6,layers:{2:[{faction:'player',isHome:true}]}};
assert.deepEqual(tick(),[],'viewing a scale does not prove a voyage');
g.starportIndustry={fieldOps:{escort:{cleared:1}}};
assert.deepEqual(tick(),['starsea']);
assert.deepEqual(tick(),[]);
g.trailJournal={page:'food'};
cell.crop.growth=30;
assert.equal(row().icon,'rice');
g.trailJournal={page:'road',site:'ferry'};
const spot=row().action.target;
assert.equal(spot.id,'ferry');
assert.equal(spot.tx,surface.spawnX-23);
g._trailBearing=spot;
const ext=serializeExtensions(g);
assert.deepEqual(ext.trail_journal.data,{page:'road',site:'ferry'});
hydrateExtensions(g,ext);
assert.equal(g._trailBearing,null);
assert.equal(row().action.target.id,'ferry');
hydrateExtensions(g,{trail_journal:{_v:1,data:{page:'constructor',site:'unknown'}}});
assert.deepEqual(g.trailJournal,{page:'main',site:''});
const themes=new Set();
for(const id of ['qingyun','xuantian','mojia','chiyan','baigu','cybertianting']){
  const w=createSiegeWorld({id});
  let count=0;
  for(let y=0;y<w.height;y++)for(let x=0;x<w.width;x++){
    const tile=w.tiles[y][x];
    const name=districtPaving(w.siegeTheme,x,y,tile.ground,12345);
    if(!name.startsWith('street_'))continue;
    const [,kind,i]=name.split('_');
    assert.ok(+i>=0 && +i<(kind==='timber'?4:14));
    if(kind!=='timber')themes.add(kind);
    count++;
  }
  assert(count>80,id);
}
assert.equal(themes.size,6);
console.log('[PASS] 新档作物、当季种子、收支、境界、远航、指路、六城地面');
