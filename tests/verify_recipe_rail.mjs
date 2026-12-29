import assert from 'node:assert/strict';
import {RECIPES} from '../js/config.js';
import {renderGraphicalCraftForge} from '../js/visualUiOverhaul.js';
import {initNetAuthority} from '../js/netAuthority.js';
import {ensureSandboxFusionState,recipePreview} from '../js/sandboxFusion.js';
import {ensureCoreOverhaulState,reconcilePocketAndStorage} from '../js/coreOverhaul.js';
import {ensureEconomyState} from '../js/farmEconomy.js';

const focus={};
function element(tag) {
  const classes = new Set(), events={}, control=new Map();
  const node = {
    tag, dataset:{}, children:[], clientHeight:175, offsetHeight:80, scrollTop:0,
    classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)},
    setAttribute(k,v){this[k]=v;},
    append(...children){for(const n of children)this.appendChild(n);},
    appendChild(n){this.children.push(n);n.parent=this;},
    focus(){focus.node=this;},
    get offsetTop(){return !this.parent?0:Math.floor(this.parent.children.filter(n=>!n.hidden).indexOf(this)/5)*80;},
    set innerHTML(v){this.html=v;control.clear();},
    querySelector(key){
      if (control.has(key)) return control.get(key);
      const n=element('button');
      if (key.startsWith('#')) {
        const match=this.html.match(new RegExp('id="'+key.slice(1)+'"([^>]*)>'));
        if (!match) return null;
        n.disabled=match[1].includes('disabled');
      }
      control.set(key,n);
      return n;
    },
    addEventListener(k,fn){events[k]=fn;},
    fire(k,opts={}){if(!this.disabled) events[k]?.({target:this,preventDefault(){},stopPropagation(){},...opts});},
  };
  return node;
}
const g={
  running:true, day:1, elapsed:4, stats:{}, favoriteRecipes:[], activeLayer:'surface',
  worlds:{surface:{spawnX:4,spawnY:4}},player:{x:64*32,y:4*32,sanity:60},power:{},
  inv:{rice:6,wood:20,iron:120}, tutorialDone:true, hasTech(){return false;}, isUnlocked(){return true;},
  toggleFavoriteRecipe(id){this.favoriteRecipes=this.favoriteRecipes.includes(id)?[]:[id];},
  syncBackpack(){reconcilePocketAndStorage(this);},toast(){},addItem(k,n){this.inv[k]=(this.inv[k]||0)+n;},
};
ensureCoreOverhaulState(g);
Object.assign(g.coreOverhaul.pocket,{rice:6,wood:6});
reconcilePocketAndStorage(g);
ensureEconomyState(g);
ensureSandboxFusionState(g);
initNetAuthority(g);
const original=globalThis.document;
let shell, filters, search, stage, dock;
const ui={
  game:g,_esc:String,
  renderModal(){
    if(shell)shell.isConnected=false;
    const body=element('div');
    renderGraphicalCraftForge(this,body,'recipes');
    shell=body.children[0];
    const [head,items,inspector]=shell.children;
    [filters,search]=head.children;
    stage=items;
    dock=inspector;
  },
};
const recipe=id=>RECIPES.find(r=>r.id===id);
const visible=()=>stage.children.filter(n=>!n.hidden);
const byId=id=>stage.children.find(n=>n.dataset.recipe===id);
const filter=key=>filters.children.find(n=>n.dataset.filter===key).fire('click');
const query=q=>{search.value=q;search.fire('input');};
const wallet=()=>[g.inv.rice,g.inv.wood,g.inv.hay_bundle||0,g.coreOverhaul.stored.wood,g.coreOverhaul.pocket.hay_bundle||0];
try {
  globalThis.document={createElement:element};
  ui.renderModal();
  const first=visible()[0];
  assert.equal(first.tag,'button');
  assert.equal(first['aria-pressed'],'true');
  assert.equal(first.tabIndex,0);
  assert(!recipe(ui._selectedRecipeId).reqTech && recipePreview(g).maxBatch(recipe(ui._selectedRecipeId))>0);
  const name='craft_hay_bundle', hay=byId(name);
  hay.fire('click');
  const dockBefore=dock.html;
  for(const n of visible()) n.fire('mouseenter');
  assert.equal(dock.html,dockBefore);
  assert.equal(hay['aria-pressed'],'true');
  hay.fire('click');
  assert.deepEqual(wallet(),[6,20,0,14,0]);
  assert.equal(visible().filter(n=>n.tabIndex===0).length,1);
  filter('ready');
  assert(visible().length);
  for(const n of visible()){
    const r=recipe(n.dataset.recipe);
    assert(!r.reqTech && recipePreview(g).maxBatch(r)>0);
  }
  filter('all');
  query('稻米 木');
  assert(visible().includes(hay));
  search.fire('keydown',{key:'Enter'});
  assert.equal(focus.node,hay);
  query('无匹配词');
  assert.equal(visible().length,0);
  assert.equal(dock.querySelector('#v6Craft1'),null);
  dock.querySelector('button').fire('click');
  assert.equal(visible().length,RECIPES.length);
  stage.fire('keydown',{key:'ArrowDown',target:first});
  assert.equal(focus.node,visible()[5]);
  stage.fire('keydown',{key:'End',target:focus.node});
  assert.equal(focus.node,visible().at(-1));
  assert(stage.scrollTop>0);
  const locked=visible().find(n=>recipe(n.dataset.recipe).reqTech);
  locked.fire('click');
  assert(dock.querySelector('#v6Craft1').disabled);
  assert(dock.querySelector('#v6CraftAll').disabled);
  console.log('[PASS] Explicit selection only, availability, live ingredient filtering, keyboard focus and empty results');
  hay.fire('click');
  dock.querySelector('#v6RecFavBtn').fire('click');
  filter('favorites');
  assert.deepEqual(visible().map(n=>n.dataset.recipe),[name]);
  query('稻米');
  dock.querySelector('#v6Craft1').fire('click');
  assert.deepEqual(wallet(),[5,19,2,14,2]);
  assert.equal(search.value,'稻米');
  assert.equal(ui._selectedRecipeId,name);
  dock.querySelector('#v6Craft5').fire('click');
  assert.deepEqual(wallet(),[0,14,12,14,12]);
  assert(dock.querySelector('#v6CraftAll').disabled);
  assert.equal(g.stats.craftsDone,6);
  filter('all');
  const last = visible().at(-1).dataset.recipe;
  ui._selectedRecipeId=last;
  ui.renderModal();
  assert.equal(byId(last)['aria-pressed'],'true');
  assert(stage.scrollTop>0);
  assert.equal(search.value,'');
  console.log('[PASS] Favorites, explicit batch orders use the remote field pouch, direct recipe links reveal their target');
} finally {
  if (original===undefined) delete globalThis.document;
  else globalThis.document=original;
}
