'use strict';
// Evaluated in an isolated copy of the actual game. Do not replace player,
// inventory, room detection, bill settlement, time stepping or save migration.
module.exports=async function install(options){
 const proof=options===true||!!options?.proof;
 const native=!!options?.field;
 const g=window.game;
 const [W,C,R,S]=await Promise.all(['world','config','realm','spacebattle'].map(s=>import('/js/'+s+'.js')));
 const originHero=g.player,originWorld=g.worlds.surface;
 let lastTerrain='',checkAt=0,serial=0,attack=0,oldCd=0,restore=0,lastView='';
 const text=v=>String(v||'').replace(/[|;\n\r]/g,'').slice(0,66);
 const n=v=>Number.isFinite(+v)?Math.round(+v*1000)/1000:0;
 let events=[],center=null;
 // Start the inspection camera on an existing stove, not a generated model.
 const base={x:originWorld.spawnX,y:originWorld.spawnY};
 let best=Infinity;
 for(const key of originWorld._buildingCoords||[]){
   const [x,y]=key.split(',').map(Number), b=W.getTile(originWorld,x,y,false)?.building;
   const dist=(x-originWorld.spawnX)**2+(y-originWorld.spawnY)**2;
   if(b?.id==='alchemy_stove'&&!b.blueprint&&dist<best){best=dist;base.x=x;base.y=y}
 }
 // The simulation and DOM stay live. Do not draw the hidden second world.
 // Leaving the surface, a special scene or F7 uses the untouched full renderer.
 const renderer=g.renderer;
 const draw=renderer.render;
 let miniAt=0;
 renderer.render=function(subject,dt){
   if(subject!==g||lastView==='canvas'||!lastView||!g.running||g.activeLayer!=='surface')
     return draw.call(this,subject,dt);
   const now=performance.now();
   if(lastView!=='field'&&now>=miniAt&&this.minimap&&this.mctx&&g.player&&this._renderMinimap){
     miniAt=now+250;
     this._renderMinimap(g,g.worlds.surface,g.getCurrentEnemies());
   }
 };
 const note=t=>events.push(t);
 function worldPointer(c){
  const x=(c.wx-g.camera.x)*g.camera.zoom+(g.renderer?._viewW||innerWidth)/2;
  const y=(c.wy-g.camera.y)*g.camera.zoom+(g.renderer?._viewH||innerHeight)/2;
  const input={bubbles:true,cancelable:true,clientX:x,clientY:y,button:c.button||0,buttons:c.buttons||0,view:window,shiftKey:!!c.shift,ctrlKey:!!c.ctrl,altKey:!!c.alt};
  if(c.what!=='move')g.canvas.dispatchEvent(new MouseEvent('mousemove',input));
  if(c.what==='wheel')g.canvas.dispatchEvent(new WheelEvent('wheel',{...input,deltaY:c.delta}));
  else g.canvas.dispatchEvent(new MouseEvent('mouse'+c.what,input));
  if(proof&&c.what==='down')note('click '+[g.hoverTile?.tx,g.hoverTile?.ty,g.buildSelection,g.player?.atkCd].join('/'));
 }
 function terrain(w,mx,my){
  const cols=52,rows=44,ox=Math.floor(mx/128)*4-24,oy=Math.floor(my/128)*4-20;
  const cells=[];
  const roomAt=(x,y)=>W.getRoomAtTile(w,x,y);
  for(let y=oy;y<oy+rows;y++)for(let x=ox;x<ox+cols;x++){
   const a=W.getTile(w,x,y,false);
   if(!a){cells.push('');continue}
   const b=a.building,d=C.BUILDINGS[b?.id],r=a.resource;
   const id=b?.id||'',crop=a.crop;
   const room=roomAt(x,y);
   const wall=d?.isWall||d?.isDoor;
   const trim=wall&&(roomAt(x-1,y)||roomAt(x+1,y)||roomAt(x,y-1)||roomAt(x,y+1)
     ||roomAt(x-1,y-1)||roomAt(x+1,y-1)||roomAt(x-1,y+1)||roomAt(x+1,y+1));
   const cover=room||trim;
   const steel=cover?.specialty==='industry';
   const floor=id==='stone_floor'?(steel?'plate':'stone'):'';
   const lid=cover?.sheltered?(steel?'metal':'tile'):'';
   const ridge=lid?Math.max(0,Math.min(3,y-cover.minY+1,cover.maxY-y+1)):0;
   const flags=(b?.blueprint?1:0)|(a.tilled?2:0)|(a.isBridge?4:0)|(room?8:0)|(d?.isWall?16:0)|(d?.isDoor?32:0)|(b?.opStatus==='running'?64:0)|(a.isCourtyard?128:0);
   const rock=a.rock||r?.isMountainRock;
   const part=[text(a.ground),text(a.biome),text(rock?'mountain_rock':r?.type),text(id),flags,text(crop?.id||crop?.type||(crop?'crop':'')),text(d?.name||r?.name),b?.bWidth||d?.sizeW||1,b?.bHeight||d?.sizeH||1,text(room?.name),text(a.ruin?.id||a.landmark?.id),floor,lid,text(room?.bonusLabel),ridge,text(cover?.specialty)];
   cells.push(part.join('|'));
  }
  let signature=ox+';'+oy+';'+cells.join(';');
  if(signature===lastTerrain)return null;
  lastTerrain=signature;
  return {ox,oy,cols,rows,cells};
 }
 function actor(p,id,kind){
   return {id,kind,name:text(p.name||p.type||p.kind),x:n(p.x),y:n(p.y),dir:n(p.facing),hp:n(p.hp),max:n(p.maxHp),busy:!!(p.atkCd>0||p.actionAnim?.timer>0||p.workProgress>0),selected:!!p.selected,fly:!!p.swordFlight,
     state:text(p.state||p.role),look:Math.abs((p.appearanceSeed||p.appearance?.seed||id.length)|0)%4,dead:!!p.downed};
 }
 // Keep one source of truth. Read the same slot descriptor and sprites as the
 // original hotbar. Send small images once on their own reliable channel.
 const icons=new Map();
 let strip=null,stripAt=0,stripSlot=-1;
 const get=id=>document.getElementById(id);
 const shown=id=>{const el=get(id);return !!el&&!el.hidden&&!el.classList.contains('hidden')};
 const caption=id=>text(get(id)?.textContent?.trim());
 function fieldStrip(now,p,newIcons) {
   if(strip&&now<stripAt&&stripSlot===g.activeHotbar)return strip;
   const art=(key,data)=>{
     if(!key||!data||icons.get(key)===data||!data.startsWith('data:image/png;base64,')||data.length>131072)return;
     newIcons.push({key,data:data.substring(22)});icons.set(key,data);
   };
   const hot=Array.from({length:10},(_,i)=>{
     const slot=g.backpackSlots?.[i];
     if(!slot)return {key:'',label:'',count:''};
     const info=g.getSlotDisplayInfo(slot);
     const key=text(info?.iconKey||slot.id);
     if(!icons.has(key))art(key,g.sprites?.getItemDataUrl?.(key));
     return {key,label:text(info?.name||slot.id),count:info?.count==null?'':String(info.count)};
   });
   art('@hero',g.ui?.fieldPortrait?.src||g.ui?._getPortraitUrlForDir?.(p,'south'));
   const prompt=shown('interactionPrompt')?Array.from(get('interactionPrompt').querySelectorAll('.prompt-pill'),el=>{
     const key=el.querySelector('kbd')?.textContent||'';
     return text((key?key+'  ':'')+(el.querySelector('span:last-child')?.textContent||''));
   }).slice(0,2).join('   /   '):'';
   const letter=get('pendingLetterStack')?.firstElementChild;
   strip={hot,calendar:(C.SEASONS[g.seasonIdx]?.name||'')+'  第'+g.day+'日',weather:caption('hudWeatherText'),zone:caption('hudZoneBadge'),
     realm:(C.REALMS[p.realm]?.name||'')+(p.daoPoints?' · '+p.daoPoints+'道':''),hunger:n(p.hunger),sanity:n(p.sanity),qi:n(p.qi),limit:n(p.maxQi),
     prompt,notice:caption('toastContainer'),letter:text(letter?.querySelector('.pending-letter-title')?.textContent?.trim()),
     openLetters:get('pendingLetterStack')?.childElementCount||0};
   stripAt=now+125;stripSlot=g.activeHotbar;
   return strip;
 }
 function needsOriginal(){
   const a=g.colonyHud?.state;
   return g.controlMode!=='rpg'||a?.architectOpen||a?.selectedEntity||a?.resourceTreeExpanded||
     !!(g.ui?.logOpen||g.ui?.minimapOpen||g.ui?.radialWheelOpen||g.fishing?.active||g.fishingMini?.active||g.activeZoneTool||
       g.activeBlueprint||g._workshopHand?.id||g._workshopHand?.itemId||g.tacticalBar?.pendingTargetKind)||
     ['fishingWidget','fishingMiniWidget','hotkeyOverlay','coopChatBar'].some(shown);
 }
 window.wanxiang=({pack,forced})=>{
  const p=g.player,w=g.worlds?.surface;
  const active=!!(g.running&&p&&w);
  const classic=forced||!active||g.activeLayer!=='surface'||R.isSecretRealmActive(g)||S.isSpaceBattleActive(g)||!!g.logisticsOverlay;
  const blessing=!!g.ui?.isRiftBlessingPickerOpen?.();
  const blocked=!!(blessing||g.hasBlockingModal||g.ui?.currentModal||g.activeEvent||g.npcDialogueOpen);
  const view=classic?'canvas':(native&&!blocked&&!needsOriginal()?'field':'overlay');
  const root=document.documentElement;
  if(view!==lastView){root.classList.toggle('wanxiang',!classic);lastView=view}
  root.classList.toggle('wanxiang-sheet',!!(native&&!classic&&g.ui?.currentModal&&shown('modalBackdrop')));
  for(const c of pack){
   if(c.op==='focus'){
    if(!c.on){if(g.speed>0)restore=g.speed;g.setSpeed(0);window.dispatchEvent(new Event('blur'))}
    else if(restore>0){g.setSpeed(restore);restore=0}
   }
   if(!active)continue;
   if(c.op==='letter'&&!blocked&&view==='field')get('pendingLetterStack')?.querySelector('.pending-letter-open')?.click();
   if(c.op==='pointer'&&(!blocked||c.what==='up'))worldPointer(c);
   if(c.op==='speed'&&[0,1,2,4].includes(c.speed))g.setSpeed(c.speed);
   if(c.op==='tool'&&['brick_wall','auto_door','alchemy_stove','assembler','stone_floor','furnace','spirit_lamp','med_bed','dining_table','artisan_keg','storage_chest','drying_rack','__demolish__',''].includes(c.key)){
     g.clearBuildSelection();if(c.key)g.buildSelection=c.key;checkAt=0;
   }
   if(c.op==='tool'&&(c.key==='harvest'||c.key==='chop')&&g.activeLayer==='surface'){
     g.clearBuildSelection();g.activeOrderTool=c.key;
   }
   if(c.op==='view'){
     center=c.on&&Number.isFinite(c.wx)&&Number.isFinite(c.wy)?[c.wx,c.wy]:null;
     checkAt=0;
   }
   if(proof&&c.op==='inspect'){
    const arr=[];
    for(let y=35;y<45;y++){
     const row=[];
     for(let x=34;x<50;x++){
      const a=W.getTile(w,x,y,false);
      row.push(a?[a.building?.id||a.resource?.type||a.crop?.id||(a.rock?'rock':a.ground)]:['?']);
     }arr.push(y+' '+row.join(','));
    }
    const sites=[[38,40],[40,40],[42,40],[42,37],[46,37],[50,42]].map(([x,y])=>W.getTile(w,x,y,false)?.building?.id);
    note(JSON.stringify({sites,rows:arr,identity:p===originHero&&w===originWorld,materials:[g.inv.stone,g.inv.iron,g.inv.lingzhi],slots:g.backpackSlots.slice(0,10).map(t=>t?.id),hero:p.name,sect:g.sectName,day:g.day,mode:g.controlMode,ammo:g.inv.ammo,featureCount:Object.keys(g.buildSavePayload().ext||{}).length}));
   }
  }
  if(!active)return {view,day:0,seq:++serial};
  const a=[actor(p,'hero',0)];
  const cx=g.controlMode==='colony'?g.camera.x:p.x,cy=g.controlMode==='colony'?g.camera.y:p.y;
  const [vx,vy]=center||[cx,cy];
  const close=e=>Math.abs(e.x-vx)<950&&Math.abs(e.y-vy)<810;
  function group(list,k,kind,all=false){
    if(!Array.isArray(list))return;
    list.forEach((e,i)=>{if(e&&Number.isFinite(e.x)&&Number.isFinite(e.y)&&(all||close(e)))a.push(actor(e,k+i,typeof kind==='function'?kind(e):kind))});
  }
  group(g.disciples,'d',e=>e.isSiegeEngine?4:1,true);
  group(g.beasts,'b',2);group(g.enemies?.surface,'e',3);group(g.merchants,'m',5);group(g.projectiles,'s',6);
  if(p.atkCd>oldCd+.001)attack++;oldCd=p.atkCd||0;
  const now=performance.now(),t=now>checkAt?terrain(w,vx,vy):null;
  if(now>checkAt)checkAt=now+390;
  if(t&&proof){
    const types={};for(const c of t.cells){const k=c.split('|');const name=k[3]||k[2]||k[0];types[name]=(types[name]||0)+1}
    if(serial<6)note(JSON.stringify(types));
  }
  const report=events.join(' ; ');events=[];
  const newIcons=[];
  const bar=view==='field'?fieldStrip(now,p,newIcons):null;
  const b=g.buildSelection||g.activeOrderTool;
  return {view,bar,newIcons,seq:++serial,modal:blocked,menu:text(g.ui?.currentModal||g.activeEvent?.title||(blessing?'blessing':'')),speed:n(g.speed),time:n(g.timeOfDay),
    sect:text(g.sectName),mode:g.controlMode,layer:g.activeLayer,day:g.day,realm:text(C.REALMS[p.realm]?.name),weapon:text(p.weapon),tool:text(b),toolName:text(C.BUILDINGS[b]?.name||(b==='__demolish__'?'拆除':b==='chop'?'砍伐':b==='harvest'?'收获':'')),ammo:g.inv.ammo||0,
    credits:n(g.inv.credits),stone:g.inv.stone,wood:g.inv.wood,iron:g.inv.iron,
    roster:g.disciples.length,hero:p.name,shots:attack,aimX:n(g.mouse.worldX),aimY:n(g.mouse.worldY),
    sx:base.x,sy:base.y,cx:n(cx),cy:n(cy),a,terrain:t,report,ok:p===originHero&&w===originWorld,slot:g.activeHotbar,held:text(g._workshopHand?.id||g._workshopHand?.itemId),selected:text(g.selection?.ref?.id),paused:!!g.paused};
 };
};
