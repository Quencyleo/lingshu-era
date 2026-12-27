import { LingShuGame } from '../js/game.js';
import { ITEMS, TECHS } from '../js/config.js';
import * as Entities from '../js/entities.js';

export const X=48*32+16, Y=24*32+16;
export function field() {
  const height=46,width=70;
  const world={width,height,seed:12761,spawnX:12,spawnY:24,w:width,h:height,layer:'surface',
    tiles:Array.from({length:height},(_,y)=>Array.from({length:width},(_,x)=>({x,y,terrain:'grass',ground:'grass'}))),
    _buildingCoords:new Set()};
  const g={
    running:true, elapsed:12, simElapsed:12, day:14, era:4, activeLayer:'surface',_cavernBossChecked:true,
    worlds:{surface:world,cavern:{...world,layer:'cavern',isCavern:true,dragonSpawn:{x:X+200,y:Y}}},
    enemies:{surface:[],cavern:[]}, projectiles:[], effects:[], telegraphs:[], lootDrops:[],
    disciples:[], beasts:[], activePolicies:[], starterCrates:[], stats:{kills:0}, bossesDefeated:{},
    ownedEquip:['wood_sword','thunder_standard','moon_guard','dragon_prism'], unlockedTechs:TECHS.map(t=>t.id),
    inv:Object.fromEntries(Object.keys(ITEMS).map(k=>[k,24])), ITEMS,
    player:{x:X,y:Y,realm:4,cult:0,qi:800,maxQi:800,hp:1000,maxHp:1000,hunger:100,sanity:100,
      weapon:'wood_sword',armor:'cloth_robe',facing:0,atkCd:0},
    getCurrentWorld(){return this.worlds[this.activeLayer];},
    getCurrentEnemies(){return this.enemies[this.activeLayer];},
    hasTech(id){return this.unlockedTechs.includes(id);}, hasPolicy(){return false;},
    addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},isUnlocked(){return true;},
    audio:{play(){}},ui:{updateHud(){}},toast(){},spawnFloat(){},spawnParticles(){},
    addLog(){},addScreenShake(){},syncBackpack(){},triggerPlayerAction(){},
  };
  for (const k of ['useConsumable','_useAvailableConsumable','_compactEnemies','_hydrateEnemies']) g[k]=LingShuGame.prototype[k];
  return g;
}
export function tick(g,seconds,fps=60) {
  for(let i=0;i<Math.round(seconds*fps);i++) {
    g.simElapsed+=1/fps;
    g.elapsed+=1/fps;
    Entities.updateCombatAndEnemies(g,1/fps);
  }
}
