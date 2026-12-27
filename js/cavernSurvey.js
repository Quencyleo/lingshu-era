// 古井测线只在随身图志上留记。矿脉储量仍以世界地块为准。
import { TILE_SIZE, ITEMS } from './config.js';
import { getTile, serializeWorld, hydrateWorld } from './world.js';
import { SEAM_VERSION } from './cavernGeology.js';
import { registerModuleState } from './saveMigrator.js';
import { registerNetCommand, dispatchNetCommand, registerSyncChannel, hasSimulationAuthority } from './coreRegistry.js';
import { spendPersonalGoods } from './coreOverhaul.js';

const types=['iron_ore','copper_ore','coal','spirit_ore'];
const valid=n=>Number.isInteger(n)&&Math.abs(n)<=2e6;
const range=36;
const notebooks=new WeakMap();
function notebook(w){
  if (!notebooks.has(w)) notebooks.set(w,{selected:'iron_ore',points:{},hidden:false});
  return notebooks.get(w);
}
function read(raw) {
  const book={selected:types.includes(raw?.selected)?raw.selected:types[0],points:{},hidden:raw?.hidden===true};
  for(const id of types){
    const p=raw?.points?.[id];
    if(p&&valid(p.tx)&&valid(p.ty))book.points[id]={tx:p.tx,ty:p.ty};
  }
  return book;
}
registerModuleState('cavern_survey',{
  version:1, defaultState:()=>read(),
  serialize(g){const w=g.worlds?.cavern;return read(w&&notebooks.get(w));},
  hydrate(g,raw){if(g.worlds?.cavern)notebooks.set(g.worlds.cavern,read(raw));},
},{source:'cavernSurvey'});

// 老宗门开房仍使用老矿区。只在换图版本不同时重建基岩，保留已由主机同步的改动。
registerSyncChannel('cavern_geology',{
  intervalSec:30, scope:'world',
  dirtySig:g=>String(g.worlds?.cavern?.seamVersion||0),
  serializeHost:g=>({version:g.worlds?.cavern?.seamVersion===SEAM_VERSION?SEAM_VERSION:0}),
  hydrateGuest(g,raw){
    const w=g.worlds?.cavern;
    if(!w?.isInfinite||w.layerType!=='cavern'||hasSimulationAuthority(g)||
      ![0,SEAM_VERSION].includes(raw?.version)||(w.seamVersion||0)===raw.version)return;
    const world=hydrateWorld({...serializeWorld(w),seamVersion:raw.version});
    if(w._trials)world._trials=w._trials;
    if(notebooks.has(w))notebooks.set(world,notebooks.get(w));
    g.worlds.cavern=world;
  },
},{source:'cavernSurvey'});

function reserve(w,tx,ty,id){
  const r=getTile(w,tx,ty,false)?.resource;
  return r?.vein && r.type===id && Number.isFinite(r.reserves) && r.reserves>0?Math.floor(r.reserves):0;
}
function known(w,id,book){
  const p=book.points[id];
  if(!p)return null;
  const amount=reserve(w,p.tx,p.ty,id);
  return amount?{...p,amount,name:ITEMS[id].name}:null;
}
export function surveyBearing(g) {
  const w=g.worlds?.cavern,book=w&&notebooks.get(w);
  if(!book||book.hidden||g.activeLayer!=='cavern')return null;
  return known(w,book.selected,book);
}
export function readGauge(g) {
  const w=g.worlds?.cavern;
  if(!w)return null;
  const book=notebook(w),id=book.selected;
  const point=known(w,id,book);
  return {id,point,hidden:book.hidden,range};
}
export function rotateGauge(g) {
  const book=notebook(g.worlds.cavern);
  book.selected=types[(types.indexOf(book.selected)+1)%types.length];
  book.hidden=false;
}

registerNetCommand('survey:locate',{
  actorLocal:true,allowWhilePaused:true,
  executeHost(g,args){
    const w=g.worlds?.cavern,player=g.player;
    if(!w || g.activeLayer!=='cavern' || !player || player.downed || player.hp<=0)return {ok:false,reason:'not_in_mine'};
    const book=notebook(w),id=args?.id;
    if(!types.includes(id)||id!==book.selected)return {ok:false,reason:'wrong_sample'};
    if(known(w,id,book))return {ok:false,reason:'recorded'};
    const x=Math.floor(player.x/TILE_SIZE),y=Math.floor(player.y/TILE_SIZE);
    if(!valid(x)||!valid(y))return {ok:false,reason:'invalid_position'};
    let nearest=null,dist=range*range+1;
    // 只查当前加载区，不通过测绘生成新区块。
    for(let j=-range;j<=range;j++)for(let i=-range;i<=range;i++){
      const d=i*i+j*j;
      if(d>=dist||!reserve(w,x+i,y+j,id))continue;
      nearest={tx:x+i,ty:y+j};dist=d;
    }
    if(!nearest)return {ok:false,reason:'empty'};
    if(!spendPersonalGoods(g,{copper:1}))return {ok:false,reason:'need_wire'};
    book.points[id]=nearest;book.hidden=false;
    return {ok:true,id,...nearest};
  },
},{source:'cavernSurvey'});
export function useGauge(g,id) {
  const gauge=readGauge(g);
  if(!gauge||gauge.id!==id)return;
  if(gauge.point){
    notebook(g.worlds.cavern).hidden=!gauge.hidden;
    return;
  }
  const out=dispatchNetCommand(g,'survey:locate',{id});
  if(out.ok)g.audio?.play?.('gong');
  else if(out.reason==='need_wire')g.toast?.('把赤铜线装进背包再下井。','warn');
  else if(out.reason==='empty')g.toast?.('附近未测到这种矿，赤铜线已留在包里。','info');
  return out;
}
