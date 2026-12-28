// 母星轨道图由实际地表工程投影。只读取已载入的地图、施工与在途货物，不产生战力或发放奖励。
import { BUILDINGS, ITEMS, TECHS, TILE_SIZE } from './config.js';
import { hasSimulationAuthority } from './coreRegistry.js';
import { shieldReadout, MEGASTRUCTURE_DEFS, megastructurePowerRatio, visibleMegastructures } from './megastructures.js';
import { getTile } from './world.js';
import { createSurface, blitSurfaceToCanvas } from './pixelKernel.js';

const SITES=Object.freeze({
  planetary_dyson_relay:{label:'受能巨阵',x:76,y:172,color:'#ffdb79',lane:'trade_starport'},
  orbital_elevator_base:{label:'天梯基座',x:231,y:163,color:'#8ad8fa',lane:'asteroid_belt'},
  surface_shipyard:{label:'总装船坞',x:389,y:163,color:'#69efd2',lane:'derelict_graveyard'},
  rocket_starport:{label:'运载发射井',x:544,y:172,color:'#f9a57a'},
  planetary_dome:{label:'护界星穹塔',x:117,y:319,color:'#94d7ff'},
  terraforming_nexus:{label:'地脉天枢',x:310,y:312,color:'#8dedb7'},
  orbital_railcannon:{label:'拒止巨炮',x:502,y:319,color:'#ffbc79'},
});

const gallery=new WeakMap();
const worlds=new WeakMap();
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const esc=s=>String(s??'').replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';');
const pct=v=>clamp(Math.round((Number(v)||0)*100),0,100);
const count=m=>Object.values(m||{}).reduce((n,v)=>n+Math.max(0,Math.floor(Number(v)||0)),0);
export function stamp(canvas) {
  if (typeof canvas?.toDataURL!=='function') return '';
  let uri=gallery.get(canvas);
  if (!uri) { uri=canvas.toDataURL('image/png'); gallery.set(canvas,uri); }
  return uri;
}

function towerPlans(g) {
  const w=g.worlds?.surface, plans=[];
  if (!w) return plans;
  const add=t=>{
    const b=t?.building;
    if (!b?.blueprint || b.hostile || b.townOwned || !Object.hasOwn(SITES,b.id) ||
      !Object.hasOwn(BUILDINGS,b.id) || !Number.isInteger(t.x) || !Number.isInteger(t.y)) return;
    const def=BUILDINGS[b.id];
    const width=def.sizeW||3,height=def.sizeH||3;
    plans.push({kind:b.id,width,height,tx:t.x+Math.floor(width/2),ty:t.y+Math.floor(height/2),
      progress:clamp(Math.floor(Number(b.buildProgress)||0),0,99),powered:false,building:true});
  };
  if (w._buildingCoords instanceof Set && w._buildingCoords.size) {
    for(const key of w._buildingCoords) {
      const [x,y]=String(key).split(',').map(Number);
      if (Number.isInteger(x) && Number.isInteger(y)) add(getTile(w,x,y,false));
    }
  } else if (Array.isArray(w.tiles)) {
    for (const row of w.tiles) for(const t of row||[]) add(t);
  }
  return plans;
}

// 施工三阶段并非等长，用完成的总工时换算进度。竣工事件之前永远不报 100%。
function workDone(m,def) {
  const stage=clamp(Math.floor(Number(m.stage)||1),1,3);
  const time=def.stageWork;
  const current=Number.isFinite(m.stageWorkDone)?m.stageWorkDone:(Number(m.stageProgress)||0)*time[stage-1];
  const spent=time.slice(0,stage-1).reduce((n,v)=>n+v,0)+clamp(current,0,time[stage-1]);
  return {stage,progress:Math.min(99,pct(spent/time.reduce((n,v)=>n+v,0)))};
}

export function indexProjects(g,templates,facilities,ctr,includePlans=false) {
  const sites=[...(facilities?.sites||[])];
  if (includePlans) sites.push(...towerPlans(g));
  const works=visibleMegastructures(g);
  const live=(works?.powerRatio ?? megastructurePowerRatio(g))>0;
  for (const m of works?.structures || []) {
    if (!m || m.destroyed || m.hp<=0 || !Object.hasOwn(MEGASTRUCTURE_DEFS,m.kind) ||
        !Number.isInteger(m.anchorTx) || !Number.isInteger(m.anchorTy)) continue;
    const building=m.commissioned!==true;
    if (building && !includePlans) continue;
    const def=MEGASTRUCTURE_DEFS[m.kind];
    const width=m.width||def.width,height=m.height||def.height;
    const launch=m.kind==='rocket_starport' && works.pendingLaunches?.find(p=>p && !p.delivered && p.starportId===m.id);
    const site={
      kind:m.kind,ref:m.id,width,height,building,
      tx:m.anchorTx+Math.floor(width/2),ty:m.anchorTy+Math.floor(height/2),
      powered:!building && m.powered!==false && live,
      charge:Number(m.charge)||0,maxCharge:m.maxCharge||def.maxCharge,
      shield:Number(m.shieldCharge)||0,maxShield:m.maxShieldCharge||def.maxShieldCharge,
      hp:m.hp,maxHp:m.maxHp||def.maxHp,
      loaded:m.loaded??count(m.rocketPayload),launches:m.launchesCount||0,
      flight:m.flight||null,
      ...(building?workDone(m,def):{stage:3,progress:100}),
    };
    if(launch) site.flight={
      remaining:Math.max(0,Number(launch.remainingTime)||0),quantity:count(launch.payload),
      progress:pct(1-launch.remainingTime/Math.max(0.01,Number(launch.duration)||1)),
    };
    sites.push(site);
  }
  const out=[],seen=new Set();
  for (const site of sites) {
    const {tx,ty,kind}=site;
    if (!Object.hasOwn(SITES,kind) || !Number.isInteger(tx) || !Number.isInteger(ty)) continue;
    const def=MEGASTRUCTURE_DEFS[kind] || BUILDINGS[kind];
    const meta=templates?.find(m=>m.id===kind);
    const id=kind+'_'+tx+'_'+ty;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({name:def.name,desc:def.desc, ...SITES[kind],...meta,...site,id,
      dx:tx-ctr.tx,dy:ty-ctr.ty,x:(tx+.5)*TILE_SIZE,y:(ty+.5)*TILE_SIZE});
  }
  return out;
}

export function projectSprite(g,m) {
  const {kind}=m,b=g.sprites?.buildings||{},art=g.sprites?.megastructures||{};
  if (m.stage) {
    if (m.building && m.stage<3) return art[kind+'_s'+m.stage]||art[kind];
    return !m.powered && art[kind+'_idle'] || art[kind];
  }
  return b[kind] || b[kind+'_0'] || art[kind];
}

export function groupedProjects(sites,selection={}) {
  return Object.keys(SITES).map(kind=>{
    const meta=SITES[kind],def=MEGASTRUCTURE_DEFS[kind]||BUILDINGS[kind];
    const list=sites.filter(s=>s.kind===kind);
    const site=list.find(s=>s.id===selection.id)||list.find(s=>s.flight)||list.find(s=>s.powered)||
      list.find(s=>!s.building)||list[0]||null;
    return {...meta,kind,list,site,def,name:def.name};
  });
}

const portNames=['未建星港','近地锚站','零重力船港','武装母港'];
const stageNames=['铺设蓝图','浇筑基座','搭设龙骨','联调试车'];
export function projectStatus(site) {
  if (!site) return '查看图纸';
  if (site.building) return stageNames[site.stage||0]+' '+site.progress+'%';
  if (site.flight) return '升空 '+site.flight.progress+'%';
  if (!site.powered) return '待供电';
  switch (site.kind) {
    case 'surface_shipyard': return '牵引余量 +18';
    case 'orbital_elevator_base': return '采钻 +14%';
    case 'planetary_dyson_relay': return '+'+BUILDINGS[site.kind].powerGen+' kW';
    case 'rocket_starport': return site.loaded ? '已装 '+site.loaded+' 件':'已发射 '+site.launches+' 次';
    case 'terraforming_nexus': return '移山敕令';
    case 'planetary_dome': return '储盾 '+pct(site.shield/site.maxShield)+'%';
    case 'orbital_railcannon': return '蓄能 '+pct(site.charge/site.maxCharge)+'%';
    default: return '已就绪';
  }
}

const heights={
  water:['#071c38','#0a2b48','#0b415e','#125577','#1a728c'],
  plain:['#0c2935','#11394a','#174e55','#286061','#34735f'],
  fields:['#122e35','#163d42','#23554d','#396c54','#51825c'],
  rock:['#11263a','#1c364d','#314f67','#46617f','#698395'],
  town:['#17313b','#25404e','#3c555c','#636d64','#8c8a77'],
  sands:['#242c36','#393d48','#544c4a','#766557','#917d66'],
  snow:['#1a3147','#29445d','#436382','#63819b','#91acbe'],
  magma:['#322234','#5f3030','#834436','#a95131','#ba643b'],
  unsurveyed:['#07182c','#0c2339','#102f49','#153a55','#1c4861'],
};
const air=['#153651','#1e4866','#2a5777','#386887','#4b7895','#6995aa'];
const fleck=(u,v)=>Math.imul(Math.imul(u,0x15adc9)^Math.imul(v,0x457725),0x47d671e3)>>>0;
function biome(t) {
  if (t.ground==='water') return 'water';
  if (t.rock?.hp || t.ground==='mountain') return 'rock';
  if (t.building || t.isCourtyard || t.isBridge || t.cityHouse) return 'town';
  if (t.ground==='tundra') return 'snow';
  if (t.ground==='lava_moat' || t.ground==='lava') return 'magma';
  if (t.ground==='ruins_plain' || t.ground==='ruin_floor') return 'sands';
  return t.resource || t.crop || t.tilled ? 'fields':'plain';
}

// 近轨视角以宗门为经线，把真实的 160×140 地表压到母星弧面，未加载区域保留星雾。
export function surveyOrbit(world,ctr) {
  const out=createSurface(620,420);
  const sky=['#071326','#08192e','#0b2038','#102a45','#133652','#13506a','#26738b','#428ea2','#96d7d5'];
  const grid=new Map();
  for(let x=0;x<620;x++) {
    const k=x-310;
    const depth=Math.sqrt(498*498-k*k);
    const top=627-Math.round(depth);
    out.rect(x,0,1,top,sky[0]);
    for(let j=1;j<sky.length;j++) {
      const y=top-[0,116,69,41,26,16,8,4,2][j];
      out.rect(x,Math.max(0,y),1,top-Math.max(y,0),sky[j]);
    }
    for(let y=top;y<420;y++) {
      const dy=y-top;
      // Foreshortening compresses the far side. A little sub-tile jitter
      // breaks up perfectly straight boundaries without moving a landmark pin.
      const grain=fleck(x,y);
      const u=Math.round(k/(4.02+dy/192)+((grain>>>28)-8)*.026);
      const v=Math.round(140*Math.sqrt(dy/(420-top))-70+((grain&15)-8)*.035);
      const key=(v+72)*256+u;
      let tile=grid.get(key);
      if (!tile) {
        const t=getTile(world,ctr.tx+u,ctr.ty+v,false);
        const kind=t?biome(t):'unsurveyed';
        const north=t && (kind==='rock' || kind==='water') ? getTile(world,ctr.tx+u,ctr.ty+v-1,false) : null;
        const rim=!!north && biome(north)!==kind;
        const lamp=t && (t.cityHouse||t.megaFootprint||t.building&&!t.building.blueprint);
        tile={kind,rim,lamp};
        grid.set(key,tile);
      }
      const h=fleck(u,v);
      const sweep=4.62-x*.0048-dy*.0067;
      const light=clamp(Math.floor(sweep+((h>>>27)-16)*.025+((grain>>>24)&7)*.026),0,4);
      const palette=heights[tile.kind];
      let c=palette[light];
      if (tile.rim && (h&3)!==0) c=tile.kind==='water'?'#438b92':palette[Math.min(light+1,4)];
      if (tile.lamp && (grain>>>29)>4) c=(h&4)?'#d59e68':'#f0c777';
      if (dy<3 || (dy<10 && (h&3)===0)) c=dy<3?sky[7]:sky[5];
      else if (dy<23 && (grain&31)>dy) c=air[3];
      out.px(x,y,c);
    }
  }
  let seed=(world.seed||2026)>>>0;
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  // Broad filaments follow the curvature of the horizon and hide the edge of
  // the surveyed patch. They never sample unexplored chunks.
  for(let i=0;i<24;i++) {
    let x=Math.floor(random()*700)-85;
    const y=Math.floor(i<9?228+random()*70:random()*203);
    const speed=(random()-.54)*.29;
    const size=4+Math.floor(random()*7);
    for(let j=0;j<7;j++) {
      const width=9+Math.floor(random()*43);
      const h=1+Math.floor(random()*size);
      const start=Math.floor(y+speed*j*size+random()*h);
      for(let dx=0;dx<width;dx++) {
        const u=x+dx;
        if(u<0||u>=620) continue;
        const top=627-Math.round(Math.sqrt(498*498-(u-310)**2));
        const depth=clamp(Math.floor(5-u*.005-start*.0054),1,4);
        const height=Math.round(h*4*dx*(width-dx)/(width*width));
        const bandY=top+start-Math.floor(height/2);
        for(let k=0;k<height;k++) {
          if(bandY+k>=420 || (fleck(u,bandY+k)&31)<(k+1)*2) continue;
          out.px(u,bandY+k,air[depth+(k===0?1:0)]);
        }
      }
      x+=Math.floor(width*.55);
    }
  }
  for(let j=0;j<185;j++) {
    const x=Math.floor(random()*620), y=Math.floor(random()*194);
    if(y>116+(x-310)**2*0.001) continue;
    const c=j%4===0?'#afcddc':'#45647b';
    out.px(x,y,c);
    if (j%13===0) {
      out.rect(x-2,y,5,1,c); out.rect(x,y-2,1,5,c); out.px(x,y,'#efffef');
    }
  }
  return out;
}

function worldInk(g,ctr) {
  const world=g.worlds?.surface;
  if (!world || typeof document==='undefined') return '';
  const sig=[ctr.tx,ctr.ty,world._buildingVersion,world.chunks?.size,g.day,Math.floor((g.simElapsed||0)/20)].join(',');
  let cached=worlds.get(world);
  if (!cached || cached.sig!==sig) {
    const c=blitSurfaceToCanvas(surveyOrbit(world,ctr),310,210);
    worlds.set(world,cached={sig,src:stamp(c)});
  }
  return cached.src;
}

function picture(sprite,x,y,w,h,attrs='') {
  const src=stamp(sprite);
  return src?'<image x="'+(x-w/2)+'" y="'+(y-h/2)+'" width="'+w+'" height="'+h+'" href="'+esc(src)+'" '+attrs+'/>':'';
}

function button(kind,id,x,y,name,selected,content) {
  return '<g class="ls-astro-node ls-orbit-pin" tabindex="0" role="button" data-kind="'+kind+'" data-id="'+esc(id)+
    '" aria-label="'+esc(name)+'" aria-pressed="'+!!selected+'" transform="translate('+x+' '+y+')"><title>'+
    esc(name)+'</title>'+content+'</g>';
}

function badge(x,y,name,fill,size=17) {
  return '<text x="'+x+'" y="'+y+'" text-anchor="middle" font-size="'+size+
    '" font-weight="700" fill="'+fill+'" stroke="#071622" stroke-linejoin="round" stroke-width="4" paint-order="stroke">'+esc(name)+'</text>';
}

const plans={
  planetary_dyson_relay:'旗舰增盾',orbital_elevator_base:'星港减费',surface_shipyard:'地表造舰',rocket_starport:'组件升空',
  planetary_dome:'拦截光矛',terraforming_nexus:'移山造陆',orbital_railcannon:'击落敌舰',
};
const pierArt=['orbitalPier_anchor','orbitalPier_anchor','orbitalPier_ring','orbitalPier_fort'];

// 与母星地平线同心。每塔点亮一段，三塔有电才闭合；投影不参与命中计算。
function shieldSky(grid) {
  if(!grid?.[0]) return '';
  const [count,charge,cap,global]=grid;
  const color=global?'#69f6ee':charge?'#86cfff':'#df9a71';
  const arc=(x,r)=>627-Math.sqrt(r*r-(x-310)**2);
  const zones=global?[[0,620]]:count===1?[[14,205]]:count===2?[[14,205],[415,606]]:[[14,184],[217,403],[436,606]];
  let ink='';
  for(const [a,b] of zones) {
    const line=r=>'M'+a+' '+arc(a,r)+'A'+r+' '+r+' 0 0 1 '+b+' '+arc(b,r);
    const shape=line(554)+'L'+b+' '+arc(b,500)+'A500 500 0 0 0 '+a+' '+arc(a,500)+'Z';
    ink+='<path d="'+shape+'" fill="url(#ls-sky-hex)" opacity=".6"/>'+
      '<path d="'+line(554)+'" stroke="'+color+'" stroke-width="12" opacity=".14"/>'+
      '<path d="'+line(554)+'" stroke="'+color+'" stroke-width="4" opacity=".54"/>'+
      '<path d="'+line(554)+'" stroke="white" stroke-width="1.4"/>'+
      '<path d="'+line(546)+'" stroke="'+color+'" stroke-dasharray="20 8" class="ls-orbit-flow" opacity=".87"/>';
  }
  const title=global?'行星护盾 · 全球':!charge?'盾能耗尽':count<3?'局部护盾 · '+count+'/3 塔':'局部护盾 · 防御缺电';
  return '<g pointer-events="none" fill="none" data-shield="'+(global?'global':'local')+'">'+
    '<defs><pattern id="ls-sky-hex" width="36" height="20.8" patternUnits="userSpaceOnUse">'+
    '<path d="M0 0h6l6 10.4-6 10.4H0M12 10.4h12L30 0h6M24 10.4l6 10.4h6" fill="'+color+'" fill-opacity=".16" stroke="'+color+'" stroke-width="1"/>'+
    '</pattern></defs>'+ink+badge(490,75,title,color,16)+badge(130,75,'盾能 '+charge+' / '+cap,color,16)+'</g>';
}

export function renderOrbit(g,planet,selection,summary) {
  const groups=groupedProjects(planet.megas,selection);
  const bg=worldInk(g,planet.ctr);
  const port=clamp(Math.floor(Number(summary.orbitalStarportLevel)||0),0,3);
  const ship=g.sprites?.shipModules||{}, sky=ship['hull_'+(g.starportIndustry?.fleet?.[0]?.blueprintId||'swift_corvette')];
  const links=[],images=[];
  for(const group of groups) {
    const {site,x,y,kind,label,color:nameColor}=group;
    const color=site?.building?'#ffcd76':site&&!site.powered?'#ff9275':nameColor;
    const id=site?.id||kind;
    const selected=selection?.id===id;
    const related=selection?.kind==='space_zone' && group.lane===selection.id;
    const caption=site?projectStatus(site):plans[kind];
    const portArea=kind==='rocket_starport',w=portArea?126:86,h=portArea?76:86;
    const sort=site?'megastructure':'works_plan';
    const connection=site?.powered || site?.flight;
    if (group.lane || portArea) {
      const path='M'+x+' '+(y-24)+' Q'+x+' 53 310 54';
      links.push('<path class="'+(connection?'ls-orbit-flow':'')+'" d="'+path+'" stroke="'+(connection?color:'#748997')+
        '" fill="none" opacity="'+(connection?'.86':'.47')+'" stroke-width="'+(selected||related?4:2)+'" stroke-dasharray="'+(connection?'8 5':'3 7')+'"/>');
    } else if (site) {
      links.push('<path d="M'+x+' '+(y-30)+'L310 262" stroke="'+color+'" fill="none" stroke-width="2" stroke-dasharray="5 7" opacity=".52"/>');
    }
    const hit='<rect x="-69" y="-45" width="138" height="123" fill="transparent"/>';
    const ring='<ellipse cy="24" rx="60" ry="16" fill="#061522" fill-opacity=".78" stroke="'+(selected?'#fff5b9':related?'#91fbd9':color)+
      '" stroke-width="'+(selected||related?4:1.5)+'" stroke-dasharray="'+(site?'none':'5 4')+'"/>';
    const title=label+(group.list.length>1?' ×'+group.list.length:'');
    const opacity=site?site.powered?'1':'.96':selected?'.88':'.65';
    const sprite=projectSprite(g,site||{kind});
    let art=picture(sprite,0,-7,w,h,'opacity="'+opacity+'"');
    if (portArea && site?.loaded>0) art+=picture(g.sprites?.megastructures?.orbital_rocket,0,-16,24,48);
    if (site?.flight) {
      const p=site.flight.progress/100;
      const u=Math.round(x-(x-310)*p*p),v=Math.round(54+(y-78)*(1-p)**2);
      links.push(picture(g.sprites?.megastructures?.orbital_rocket,u,v,26,52));
    }
    let bar='';
    if (site) {
      const frac=site.building?site.progress:site.flight?site.flight.progress:site.maxCharge?pct(site.charge/site.maxCharge):
        site.maxShield?pct(site.shield/site.maxShield):site.powered?100:0;
      bar='<rect x="-41" y="31" width="82" height="6" rx="2" fill="#071720"/>'+
        '<rect x="-40" y="32" width="'+Math.round(frac*.8)+'" height="4" fill="'+color+'"/>';
    }
    images.push(button(sort,id,x,y,title+' · '+caption,selected,hit+ring+art+bar+
      badge(0,54,title,selected?'#fff6ac':'#ecf3ef',19)+badge(0,75,caption,site?color:'#c6d2db',17)));
  }
  const pier=picture(g.sprites?.props?.[pierArt[port]],0,-4,120,86,'opacity="'+(port?1:.52)+'"');
  const selected=selection?.kind==='orbital_port';
  const header=button('orbital_port','orbital_port',310,50,portNames[port],selected,
    '<rect x="-78" y="-48" width="156" height="114" fill="transparent"/>'+
    '<ellipse rx="78" ry="28" fill="#07172c" fill-opacity=".85" stroke="'+(selected?'#fff099':'#97c6db')+'" stroke-width="'+(selected?3:1.4)+'"/>'+
    pier+badge(0,62,portNames[port]+(port?' '+port+'级':''),'#ffe696',18));
  const shipArt=summary.totalShips?picture(sky,49,45,69,49):'';
  return '<svg class="ls-astro-radar-svg ls-orbit-world" viewBox="0 0 620 420" aria-label="母星轨道与地表工程">'+
    (bg?'<image href="'+esc(bg)+'" width="620" height="420"/>':'')+
    '<path d="M-5 111Q320 -28 625 111" fill="none" stroke="#7ba2c3" opacity=".44" stroke-width="1.7"/>'+
    shieldSky(shieldReadout(g))+links.join('')+images.join('')+header+shipArt+
    badge(summary.totalShips?149:100,45,summary.totalShips?'护航 '+summary.totalShips+' 艘':'可搭乘接驳船','#bbe8ef',18)+
    badge(517,45,'货舱 '+summary.cargoCapacity+' 件','#d6ebf0',18)+
    '</svg>';
}

const business={
  planetary_dyson_relay:'每座供电 165 kW、旗舰护盾 +350。至少一座在线时，贸易护航的驳船耐久 +60。',
  surface_shipyard:'通电后可造六型星舰，古舰拖带上限 +18，回收舱多装 2 片合金板。',
  orbital_elevator_base:'天梯在线时建港及扩建费用减约 25%，矿带深钻提速 14%。',
  rocket_starport:'把母舰组件装入发射井，点火后送进近轨船坞。',
  planetary_dome:'每塔80kW，保护42格。三塔竣工、防御满供时护盾覆盖全球；能量耗尽或断供会失去全球保护。',
  terraforming_nexus:'竣工解锁移山敕令，可改造山体、填海造陆或引水开河。',
  orbital_railcannon:'蓄满后可反击高轨来舰。击落后到地表拆取坠骸。',
};
const shortcuts={
  planetary_dyson_relay:'前往商港',surface_shipyard:'古舰回收',orbital_elevator_base:'前往矿带',
};
export function supportReadout(sites,zone) {
  const any=k=>sites.some(m=>m.kind===k&&!m.building&&m.powered);
  if(zone==='trade_starport' && any('planetary_dyson_relay')) return '驳船 +60';
  if(zone==='asteroid_belt' && any('orbital_elevator_base')) return '深钻 +14%';
  if(zone==='derelict_graveyard' && any('surface_shipyard')) return '拖索 +18';
  if(zone==='blockade_fleet') {
    const count=sites.filter(m=>m.kind==='planetary_dyson_relay'&&!m.building).length;
    if(count) return '护盾 +'+350*count;
  }
  return '';
}

function inspect(g,site) {
  if (!site) return '';
  const span=(text,cls='')=>'<span class="ls-astro-pill '+cls+'">'+esc(text)+'</span>';
  const bits=[span(site.width+'×'+site.height+' · '+site.tx+', '+site.ty)];
  if (site.building) bits.push(span(projectStatus(site),'gold'));
  else {
    const def=MEGASTRUCTURE_DEFS[site.kind]||BUILDINGS[site.kind];
    const load=def.powerUse ? '需 '+def.powerUse+' kW':'供 '+def.powerGen+' kW';
    bits.push(span(site.powered?load:'缺电 · '+load,site.powered?'ok':'warn'));
    if (site.maxCharge) bits.push(span('蓄能 '+Math.floor(site.charge)+'/'+site.maxCharge));
    if (site.maxShield) bits.push(span('储盾 '+Math.floor(site.shield)+'/'+site.maxShield));
    if(site.kind==='rocket_starport') {
      const flight=site.flight;
      bits.push(span(flight?'运送 '+flight.quantity+' 件 · 还需 '+Math.ceil(flight.remaining)+' 秒':'待发 '+site.loaded+' 件 · 累计 '+site.launches+' 次','gold'));
    }
    if(site.hp<site.maxHp) bits.push(span('耐久 '+Math.ceil(site.hp)+'/'+site.maxHp,'warn'));
  }
  return bits.join('');
}

function materialLine(g,cost,compact=false) {
  return Object.entries(cost||{}).map(([id,n])=>{
    const have=Math.floor(Number(g.inv?.[id])||0),name=ITEMS[id]?.name||id;
    const src=stamp(g.sprites?.items?.[id]);
    return '<span class="ow-material'+(have<n?' ow-short':'')+'" title="'+esc(name+' '+have+'/'+n)+'">'+
      (src?'<img src="'+esc(src)+'" width="19" height="19" alt="'+esc(name)+'">':esc(name))+
      (compact && have>=n?n:Math.min(have,n)+'/'+n)+'</span>';
  }).join('');
}

export function inspectProject(ui,planet,selection,details) {
  const g=ui.game;
  const {info,act,btn,track,pick,upCost,upgrade}=details;
  const action=(text,fn,primary=false,options)=>act.appendChild(btn(text,primary?'btn-primary':'btn-secondary',fn,options));
  const head=(name,color,meta)=>'<div class="ow-readout"><b style="color:'+color+'">'+esc(name)+'</b>'+meta+'</div>';
  const status=text=>'<div class="ow-purpose">'+esc(text)+'</div>';
  if(selection.kind==='orbital_port') {
    const level=clamp(g.starportIndustry?.orbitalStarportLevel||0,0,3);
    const hint=level?'现役星港为旗舰增加 '+level*180+' 舰体、'+level*160+' 护盾。':'在轨组装使用独立配方，首级锚站解锁基础船台。';
    const discount=upCost && planet.fac.elevators>0 ?
      (planet.fac.poweredElevators ?? planet.fac.elevators)>0 ? '天梯减免已计入。' : '天梯停电，按原价施工。' : '';
    info.innerHTML=head(portNames[level],'#f6da8a',materialLine(g,upCost))+status(hint+discount);
    if(upCost) action(level?'扩建到 '+(level+1)+' 级':'建设近地锚站',upgrade,true);
    action('查看天梯',()=>pick('works_plan','orbital_elevator_base'));
    return;
  }
  const groups=groupedProjects(planet.megas,selection);
  const row=groups.find(p=>p.kind===selection.id || p.site?.id===selection.id);
  if (!row) return;
  const {site,list,kind,name,def,lane,color}=row;
  const host=hasSimulationAuthority(g);
  const ground=g.activeLayer==='surface';
  const text=business[kind];
  const mega=Object.hasOwn(MEGASTRUCTURE_DEFS,kind);
  if(site) {
    info.innerHTML=head(name,color,inspect(g,site))+status(text);
    action('实景定位',()=>{
      if(!ground) return;
      ui.closeModal?.();
      g.panCameraToTile?.(site.tx,site.ty,name);
    },true,{disabled:!ground,title:ground?'切到宗门视角查看工程':'返回地表后可用'});
    if(details.switchMap) action(ui._astrolabeOrbit?'转到地表舆图':'查看母星轨道',details.switchMap);
    action('罗盘追踪',()=>track({kind:'megastructure',id:site.id,name,tx:site.tx,ty:site.ty}));
    if(list.length>1) {
      const i=list.indexOf(site);
      action('下一座 '+(i+1)+'/'+list.length,()=>pick('megastructure',list[(i+1)%list.length].id));
    }
    if (lane) action(shortcuts[kind],()=>pick('space_zone',lane));
    if (mega && host) action(kind==='rocket_starport'?'装载与点火':'工程管理',()=>ui.openModal?.('build','mega'));
    return;
  }
  const available=g.colonyHud?.categoryAllowed?.(def.cat==='wonder'?'basic':def.cat)!==false;
  const allowed=!!(g._devGodMode||g._devFreeBuild||(g.isUnlocked?.('build') &&
    (mega?g.isUnlocked?.('megastructures'):available&&(!def.reqTech||g.hasTech?.(def.reqTech)))));
  const missing=mega?'先解锁巨构工程':!available?'先解锁自动化建造':'前置科技 · '+(TECHS.find(t=>t.id===def.reqTech)?.name||'天工');
  info.innerHTML=head(name,color,materialLine(g,def.cost))+status((allowed?'':missing+'。')+text);
  if (host && allowed) {
    action('选址营造',()=>{
      if(!ground) return;
      if(mega) g.selectMegastructureBuild?.(kind);
      else {
        ui.openModal?.('build',def.cat);
        g.colonyHud?.chooseBuild?.(kind);
      }
    },true,{disabled:!ground});
  } else if (!host) {
    action('由房主营造',()=>{},false,{disabled:true});
  } else action('查看科技',()=>ui.openModal?.('tech'),true);
  if(lane) action(shortcuts[kind],()=>pick('space_zone',lane));
}

// The same quote powers the compact card, the detailed comparison and the order
// buttons. Previewing either route must not start production or debit the player.
export function inspectHull(ui, planet, blueprint, quote, details) {
  const {info,act,pick,btn}=details;
  const game=ui.game;
  const {name,surfaceCost,orbitalCost,dps,cargoBonus}=blueprint;
  const metric=(label,value,color)=>'<span class="ow-stat">'+label+' <b style="color:'+color+'">'+value+'</b></span>';
  const line=(label,cost,value)=>'<div class="ow-formula"><span>'+label+'</span>'+materialLine(game,cost,true)+
    '<span class="ow-saving">省 '+Math.max(0,quote.price-value)+' 币</span></div>';
  info.innerHTML='<div class="ow-readout"><b style="color:#ffe18d">'+esc(name)+'</b>'+
    metric('火力',dps,'#ffb994')+metric('货舱','+'+cargoBonus,'#8bdded')+
    metric('直购',quote.price+' 币','#f4d68b')+'</div>'+
    line('船坞',surfaceCost,quote.surfaceValue)+line('轨道',orbitalCost,quote.orbitalValue);
  const route=(text,fn,hint)=>act.appendChild(btn(text,'btn-secondary',fn,{title:hint}));
  route(planet.fac.shipyards ? planet.fac.poweredShipyards===0 ? '船坞停电' : '定位船坞' : '船坞图纸',()=>pick('works_plan','surface_shipyard'),quote.surfaceHint);
  route(game.starportIndustry?.orbitalStarportLevel?'查看星港':'建设星港',()=>pick('orbital_port','orbital_port'),quote.orbitalHint);
  route(quote.shortfall?'商港换币':'商港航线',()=>pick('space_zone','trade_starport'),quote.buyHint);
  info.title='按材料基价与直购比较，不含设施。\n'+quote.buyHint;
}
