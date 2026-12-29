import { urgentBearing } from './infirmary.js';
import { hillBearing } from './hillSigils.js';
import { surveyBearing } from './cavernSurvey.js';
import { indexProjects, stamp, projectSprite, supportReadout } from './orbitAtlas.js';
// The atlas samples only loaded terrain. Opening it must never generate chunks, reveal
// a remote map, advance the simulation or grant a building on the strength of its plan.
import { getTile } from './world.js';
import { createSurface, blitSurfaceToCanvas } from './pixelKernel.js';
import { TILE_SIZE } from './config.js';

const films = new WeakMap();
const townArt = ['market_stall', 'magma_forge', 'alchemy_hall', 'town_gatehouse', 'town_banner'];
const terrain = {
  water: ['#124266','#1d5470'], mountain:['#435469','#344455'], grass:['#214f46','#255449'],
  tundra:['#6d8891','#60818d'], cursed:['#4d4053','#433650'], ruins:['#655849','#695f50'],
  ruins_plain:['#514c40','#595342'], ruin_floor:['#867863','#837462'], ruin_wall:['#43372f','#302e31'],
  glassed_crater:['#664137','#4c3531'], stone_floor:['#917d5e','#786c5e'], siege_stone:['#6b655c','#726b65'],
  lava_moat:['#ad472c','#dd833d'], courtyard:['#947350','#b2905d'], path:['#8b7b55','#9b8158'],
};
// 建造预览只对经营界面开启；统计现役设施的原有调用仍仅含竣工项目。
export function placeFacilities(g,templates,facilities,ctr,includePlans=false) {
  return indexProjects(g,templates,facilities,ctr,includePlans);
}

export function survey(world, ctr) {
  const s = createSurface(320,280);
  for (let col = 0; col < 160; col++) {
    let above = null;
    for (let row = 0; row < 140; row++) {
      const tx=ctr.tx+col-80, ty=ctr.ty+row-70;
      const t=getTile(world,tx,ty,false);
      if (!t) { above=null; continue; }
      const x=col*2, y=row*2;
      const rock = t.ground === 'mountain' || !!t.rock?.hp;
      const k=rock?'mountain':t.ground;
      const p=terrain[k] || terrain.grass;
      const b=Math.imul(Math.imul(tx,0x15adc9) ^ Math.imul(ty,0x457725),0x47d671e3);
      s.rect(x,y,2,2,p[(b>>>28)&1]);
      if (above && above !== k && (rock || k==='water')) s.rect(x,y,2,1,rock?'#89959b':'#338798');
      if (above==='mountain' && !rock) s.rect(x,y,2,1,'#192e31');
      if (t.resource && !rock && k!=='water') {
        s.px(x,y,'#4e8964'); s.px(x+1,y+1,'#0e392e');
      }
      if (t.tilled) s.rect(x,y,2,1,'#a77648');
      if (t.building && !t.building.blueprint) {
        s.rect(x,y,2,2,t.building.hostile?'#bc5d40':'#dfba78');
        s.px(x+1,y+1,'#60493a');
      }
      above=k;
    }
  }
  return s;
}

function texture(g,ctr) {
  const w=g.worlds?.surface;
  if (!w || (w.isInfinite ? !(w.chunks instanceof Map) : !Array.isArray(w.tiles))) return '';
  const sig=[ctr.tx,ctr.ty,w._buildingVersion,w.chunks?.size,g.day,Math.floor((g.simElapsed||0)/15)].join('/');
  let v=films.get(w);
  if (v?.sig!==sig) {
    const c=blitSurfaceToCanvas(survey(w,ctr),160,140);
    v={sig,src:c.toDataURL?.('image/png')||''};
    films.set(w,v);
  }
  return v.src;
}
const esc = s=>String(s??'').replace(/[<>&"']/g,k=>'&#'+k.charCodeAt(0)+';');
const pos=(dx,dy)=>({x:Math.round(310+3.875*dx),y:Math.round(210+3*dy)});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

// Keep a pin on the exact surveyed tile. Nearby facilities share a leader line
// instead of stamping multiple buttons on the same spot.
export function layoutAtlas(rows) {
  const occupied=[];
  for (const item of rows) {
    const anchor=pos(item.dx,item.dy);
    const ax=clamp(anchor.x,8,612), ay=clamp(anchor.y,8,411);
    let best=Infinity, x,y;
    for (let r=0;r<=315;r+=9) {
      const n = r ? 24 : 1;
      for (let i=0;i<n;i++) {
        const a = i * Math.PI*2/n;
        const u=clamp(Math.round(ax+r*Math.cos(a)),35,585);
        const v=clamp(Math.round(ay+r*Math.sin(a)),20,388);
        let score=(u-ax)**2+(v-ay)**2;
        for (const q of occupied) {
          if (Math.abs(u-q.x)<66 && Math.abs(v-q.y)<52) score+=100000;
        }
        if (score<best) { best=score; x=u; y=v; }
      }
      if (best<100000) break;
    }
    occupied.push({...item,ax,ay,x,y});
  }
  return occupied;
}

export function renderAtlas(g, planet, sel, getWonderArt, getEmblem) {
  const {ctr}=planet;
  const b=g.sprites?.buildings || {};
  const terrainSrc=texture(g,ctr);
  const rows=[
    {kind:'sect_base',id:'sect_home',label:g.sectName||'本宗',dx:0,dy:0,src:stamp(b.sect_palace),tint:'#86fbd5'},
    ...planet.megas.map(m=>({kind:'megastructure',id:m.id,dx:m.dx,dy:m.dy,
      label:m.label,src:stamp(projectSprite(g,m)),tint:m.building?'#ffd67c':m.powered?m.color:'#ff947f',
      progress:m.building?m.progress:null,active:m.powered})),
    ...(planet.frontier||[]).map(f=>({kind:'frontier',id:f.id,dx:f.dx,dy:f.dy,label:f.name,
      src:stamp(b[f.art]||b[f.art+'_0']||b.tomb_chest),tint:f.done?'#a8edbf':'#ffbd81',faded:!f.done,linked:f.done})),
    ...planet.towns.map((t,i)=>({kind:'town',id:t.id,label:t.name,dx:t.dx,dy:t.dy,src:stamp(b[townArt[i]]),tint:'#ffdd95'})),
    ...planet.wonders.map(w=>({kind:'wonder',id:w.id,dx:w.dx,dy:w.dy,label:w.name.slice(0,4)+(w.tier?w.tierRoman:''),
      src:stamp(getWonderArt(w.id)?.canvas),tint:w.tier?w.color:'#ccd5cf',faded:!w.discovered,linked:w.tier>0})),
    ...planet.strongholds.map(c=>({kind:'stronghold',id:c.id,dx:c.dx,dy:c.dy,
      label:(c.conquered?(c.rawSettlement.outpostMode==='razed_ruin'?'墟·':'驻·'):'')+c.name,
      src:getEmblem(g,c.id),tint:c.conquered?'#89ebbe':'#ffac92'})),
  ];
  const points=layoutAtlas(rows);
  const links=[],pins=[];
  for (const d of points) {
    const selected=sel.kind===d.kind && sel.id===d.id;
    const {x,y,ax,ay}=d;
    const label=esc(d.label.slice(0,6));
    if (d.linked || d.kind==='megastructure') {
      links.push(`<path d="M310 210L${ax} ${ay}" stroke="${d.tint}" opacity=".8" stroke-width="1.8" stroke-dasharray="5 3"/>`);
    }
    if (x!==ax || y!==ay) {
      links.push(`<path d="M${ax} ${ay}L${x} ${y}" stroke="${d.tint}" stroke-opacity=".7"/><circle cx="${ax}" cy="${ay}" r="2.5" fill="${d.tint}"/>`);
    }
    const size=d.kind==='stronghold'?32:d.kind==='megastructure'?47:40;
    pins.push(`<g class="ls-astro-node" data-kind="${d.kind}" data-id="${esc(d.id)}" tabindex="0" role="button" aria-label="${esc(d.label)}" transform="translate(${x},${y})">
      <title>${esc(d.label)}</title>
      <ellipse cy="12" rx="19" ry="6" fill="#06171e" opacity=".68"/>
      <circle r="22" fill="${selected?'#fff19925':'transparent'}" stroke="${selected?'#ffe08b':'none'}" stroke-width="2.5"/>
      ${d.src?`<image href="${d.src}" x="${-size/2}" y="${-size/2}" width="${size}" height="${size}" style="image-rendering:pixelated" opacity="${d.faded ? .78 : 1}"/>`:`<circle r="7" fill="${d.tint}"/>`}
      ${d.kind==='megastructure'?`<path d="M-20 17h40" stroke="#0b171f" stroke-width="5"/><path d="M-20 17h${Math.round((d.progress??(d.active?100:0))*.4)}" stroke="${d.tint}" stroke-width="3"/>`:''}
      <text y="29" fill="${selected?'#fff7b9':d.tint}" text-anchor="middle" font-weight="700" font-size="${label.length>5?11:12.5}" stroke="#071620" paint-order="stroke" stroke-linejoin="round" stroke-width="4">${label}</text>
    </g>`);
  }
  const player=pos(Math.floor((g.player?.x||0)/TILE_SIZE)-ctr.tx,Math.floor((g.player?.y||0)/TILE_SIZE)-ctr.ty);
  return `<svg class="ls-astro-radar-svg" viewBox="0 0 620 420" aria-label="九州地表舆图">
    ${terrainSrc?`<image href="${terrainSrc}" width="620" height="420" x="-2" y="-1.5" opacity=".86" preserveAspectRatio="none" style="image-rendering:pixelated"/>`:''}
    <g fill="none" stroke="#e2bd76" opacity=".25"><circle cx="310" cy="210" r="190"/><circle cx="310" cy="210" r="115" stroke-dasharray="3 5"/><path d="M0 210H620 M310 0V420" stroke-dasharray="2 7"/></g>
    ${links.join('')}${pins.join('')}
    ${g.activeLayer==='surface'?`<g transform="translate(${clamp(player.x,8,612)} ${clamp(player.y,8,411)})" pointer-events="none"><circle r="6" stroke-width="2" fill="#fff2a7" stroke="#13302b"/><circle r="9" fill="none" stroke="#fff5b9"/></g>`:''}
  </svg>`;
}

export function drawBearing(ctx,g,avoid=[],view=null) {
  const dest=g.activeLayer==='cavern'?surveyBearing(g):
    g.activeLayer==='surface'?(urgentBearing(g) || hillBearing(g) || g._trailBearing || g.worldDepth?.compassTarget):null;
  const p=g.player;
  if (!dest || dest.hidden || !p) return;
  const dx=(dest.tx+.5)*TILE_SIZE-p.x, dy=(dest.ty+.5)*TILE_SIZE-p.y;
  const dist=Math.hypot(dx,dy);
  if (!Number.isFinite(dist)) return;
  const close=dist<3*TILE_SIZE;
  const title=String(dest.name||'目标')+(close?' · 抵达':' · '+Math.round(dist/TILE_SIZE)+'格');
  const scale=view?.scale || 1;
  const symbol=view ? Math.max(.6,Math.min(1.2,1.4*scale)) : 1;
  ctx.save();
  ctx.font='bold '+(view?13:10)+'px sans-serif';
  const half=(ctx.measureText?.(title)?.width || title.length*12)*scale*.5+4*scale;
  const clear=(x,y,rx,ry)=>!(view && (x-rx<view.left || x+rx>view.right ||
      y-ry<view.top || y+ry>view.bottom)) &&
    !avoid.some(r=>x+rx>r.left && x-rx<r.right && y+ry>r.top && y-ry<r.bottom);
  // 远途只沿原方向内收，不让文字压住货物、应急口粮与门人名册。
  // 抵达后以实址为准。字放不下时保留指向，不在画面里另造一个目的地。
  const gap=12*symbol+12*scale;
  const start=Math.min(128,dist), stop=close?start:Math.min(46,start);
  let mark=null;
  for (let d=start;d>=stop;d-=12) {
    const x=Math.round(p.x+d*dx/(dist||1)),y=Math.round(p.y+d*dy/(dist||1));
    if (!clear(x,y,12*symbol,12*symbol)) continue;
    mark??={x,y};
    const offset=clear(x,y-gap,half,10*scale)?-gap:clear(x,y+gap,half,10*scale)?gap:null;
    if (offset!=null) { mark={x,y,offset}; break; }
  }
  if (!mark) { ctx.restore(); return; }
  ctx.translate(mark.x,mark.y);
  const a=Math.atan2(dy,dx);
  ctx.lineWidth=2;
  ctx.lineJoin='round';
  ctx.strokeStyle='#183638';
  ctx.fillStyle=dest.urgent?'#ffb097':'#ffe8a1';
  ctx.save();
  if (symbol!==1) ctx.scale(symbol,symbol);
  ctx.rotate(a);
  ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(-6,-6);ctx.lineTo(-3,0);ctx.lineTo(-6,6);ctx.closePath();
  ctx.stroke();ctx.fill();ctx.restore();
  if (mark.offset!=null) {
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=3;
    if (scale!==1) ctx.scale(scale,scale);
    ctx.strokeText(title,0,mark.offset/scale);ctx.fillText(title,0,mark.offset/scale);
  }
  ctx.restore();

}

// A route shares its silhouettes with the field scene and the commissioned fleet.
export function orbitRoutes(g, zones, selection, sites=[]) {
  const bank=g.sprites?.shipModules || {};
  const hull=(id,x,y,size,angle=0)=> {
    const src=stamp(bank[id]);
    if (!src) return '';
    return `<image x="${x-size/2}" y="${y-size/2}" width="${size}" height="${size}" href="${src}" transform="rotate(${angle} ${x} ${y})"/>`;
  };
  const marks=[
    ['trade_starport','贸易星港',69,58,hull('orbit_harbor',0,0,57)],
    ['asteroid_belt','碎星矿带',194,34,hull('orbit_iron',-19,5,21)+hull('orbit_spirit',0,0,37)+hull('orbit_copper',18,-9,18)],
    ['derelict_graveyard','古舰残骸',319,59,hull('hull_aegis_carrier',0,1,53,22)+hull('orbit_void',22,-10,17)],
    ['blockade_fleet','封锁舰队',445,38,hull('hull_swift_corvette',16,14,34,165)+hull('hull_dreadnought_titan',-3,-1,71,165)+hull('hull_swift_corvette',1,-17,32,165)],
  ];
  const stars=Array.from({length:76},(_,i)=>`<circle cx="${i*77%515}" cy="${i*i*37%109}" r="${i%7 ? .6 : 1.1}" opacity="${.21+.13*(i%4)}"/>`).join('');
  return `<svg class="ls-astro-orbit-svg" viewBox="0 0 516 108" aria-label="近轨航线">
    <g fill="#b4deff">${stars}</g>
    <path d="M-24 6Q32 31 16 87L-24 106" fill="#195051" stroke="#69c7b7" stroke-width="2"/>
    <path d="M20 57C137 78 137 4 251 39S360 68 447 39" fill="none" stroke="#9dd4df" stroke-width="1.5" opacity=".65" stroke-dasharray="3 5"/>
    ${marks.map(([id,name,x,y,art])=>{
      const zone=zones[id] || Object.values(zones).find(z=>z.id===id);
      if (!zone) return '';
      const active=selection.kind==='space_zone' && selection.id===id;
      const support=supportReadout(sites,id);
      const status=support?'<text y="'+(y>48?-39:58)+'" fill="#97f5d5" font-size="13.5" text-anchor="middle" paint-order="stroke" stroke="#081520" stroke-width="3">'+esc(support)+'</text>':'';
      return `<g class="ls-astro-node" data-kind="space_zone" data-id="${id}" tabindex="0" role="button" aria-label="${esc(zone.name)}" transform="translate(${x} ${y})">
        <title>${esc(zone.name+' '+support)}</title>
        ${status}
        <circle r="31" fill="${active?'#fff7b526':'#0a1722bf'}" stroke="${active?'#ffdf99':'#274051'}" stroke-width="1.3"/>
        ${art}
        <text y="40" text-anchor="middle" fill="${zone.color}" font-weight="700" font-size="13">${name}</text>
      </g>`;
    }).join('')}
  </svg>`;
}
