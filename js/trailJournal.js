import { chooseSigil, hillReading } from './hillSigils.js';
// 行囊里的札记只记录个人选中的方向。进度直接读取真实田地、仓库、营造和远航记录。
import { planTram, tramStatus, tramHint, layRail } from './mineTram.js';
import { readGauge, rotateGauge, useGauge } from './cavernSurvey.js';
import { registerModuleState } from './saveMigrator.js';
import { ITEMS, CROPS, SEASONS } from './config.js';
import { getTile } from './world.js';
import { frontierLocations } from './frontierSites.js';
import { trainingCycle } from './cultivationPath.js';
import { getUltimateQuestStatus } from './landmarks.js';

const routes = [
  ['main','大道','field_tech'],
  ['food','田园','rice'],
  ['works','百工','field_craft'],
  ['arms','问剑','flying_sword'],
  ['road','远游','field_worldmap'],
];
const pick = id => routes.some(r=>r[0]===id) ? id : 'main';
const state = raw => ({
  page:pick(raw?.page), site:['mill','ferry','beacon','canal'].includes(raw?.site)?raw.site:'',
});
registerModuleState('trail_journal',{
  version:1, defaultState:()=>state(), serialize:g=>state(g.trailJournal),
  hydrate(g,raw){ g.trailJournal=state(raw); g._trailBearing=null; },
},{source:'trailJournal'});

const nav=(label,menu,tab)=>({label,menu,tab});
const track=(label,target,item)=>({label,target,item});
const task=(title,hint,icon,now,goal,action,alt)=>({title,hint,icon,now,goal,action,alt});
const map=nav('舆图','worldmap');
const kitchen=nav('排灶','colony','kitchen');
const weapon=nav('武库','craft','weapons');
const bestiary=nav('万妖录','tech','bestiary');
const market=nav('市集','market');
const realm=nav('修行','tech','dao');
const tech=nav('研习','tech');
const build=nav('营造','build');
const warehouse=nav('仓库','inventory','warehouse');
const bag=nav('背包','inventory','grid');
const siteTips={ mill:'风车供电 28', ferry:'联网仓容 +340', beacon:'血月提前预警', canal:'偏干田自动补水' };

function plot(g) {
  const w=g.worlds?.surface;
  if(!w || !Number.isInteger(w.spawnX) || !Number.isInteger(w.spawnY))return null;
  let empty=null, dry=null, ready=null, crop=null;
  for(let y=2;y<4;y++)for(let x=2;x<4;x++){
    const t=getTile(w,w.spawnX+x,w.spawnY+y,false);
    if(!t?.tilled || t.building)continue;
    if(!t.crop)empty??=t;
    else if(t.crop.growth>=t.crop.maxGrowth)ready??=t;
    else if(!t.watered && !(t.moisture>.4))dry??=t;
    else if(!crop || t.crop.growth>crop.crop.growth)crop=t;
  }
  return {empty,dry,ready,crop};
}
function farm(g) {
  const p=plot(g), inv=g.inv||{}, stats=g.stats||{};
  if(!p)return task('开垦第一垄','持锄翻土，再播下种子。','seed_rice',0,1,track('持锄',null,'tool_hoe'),market);
  const point=(t,name='山门灵田')=>t?{name,tx:t.x,ty:t.y}:null;
  if(p.ready)return task('金穗压枝','靠近金色作物，按交互键收获。',p.ready.crop.id,1,1,track('指路',point(p.ready)),warehouse);
  if(p.dry)return task('晨露灌田','手持灵锄点刚播种的田块。','tool_hoe_t0',0,1,track('持锄',point(p.dry),'tool_hoe'),bag);
  if(p.crop && (stats.cropsPlanted || !p.empty)){
    const c=p.crop.crop;
    return task('等一茬收成','作物成熟后就近收割，可先去赶集。',c.id,Math.floor(100*c.growth/Math.max(1,c.maxGrowth)),100,track('看田',point(p.crop)),market);
  }
  const season=SEASONS[g.seasonIdx||0]?.id || 'spring';
  const seed=g.backpackSlots?.slice(0,10).find(s=>s?.type==='item' && s.id?.startsWith('seed_') && inv[s.id]>0 && CROPS[ITEMS[s.id]?.crop]?.seasons?.includes(season))?.id;
  if(!seed && (!inv.seed_rice || !CROPS.rice.seasons.includes(season)))return task('备下当季种子','从市集购入当季种子，拖到快捷栏。','seed_rice',0,1,market,bag);
  if(!p.empty)return task('复垦山田','持锄点空草地，翻土后播种。','tool_hoe_t0',0,1,track('持锄',null,'tool_hoe'),bag);
  const id=seed||'seed_rice';
  return task('播下第一粒种子','选种后点东南褐色田块，持锄浇水。',id,0,1,track('选种',point(p.empty),id),market);
}

function food(g) {
  if(!g.stats?.cropsHarvested)return farm(g);
  if(!g.stats.tamedCount)return task('寻一对种畜','用麻醉镖驯服野兽，围栏内留种。','tranq_dart',0,1,track('飞针',null,'tranq_dart'),build);
  const cooked=g.kitchen?.log?.some(r=>r.action==='cook'||r.action==='serve');
  if(!cooked)return task('给弟子熬粥','备好稻米和鸡蛋，在伙房下一锅。','mess_porridge',0,1,kitchen,warehouse);
  const n=Number(g.cultivationPath?.brews)||0;
  if(!n)return task('开炉养气','将有药性的收成制成灵饮。','lingzhi',0,1,realm,kitchen);
  return task('灶有余香','备下行军口粮，或为守夜安排药膳。','mess_porridge',1,1,kitchen,nav('门人','colony','disciples'));
}

function works(g) {
  const line=tramStatus(g);
  if(line && g.activeLayer==='surface' && (line.total>line.qty || !g.stats?.industrialDelivered))
    return task(line.title,line.hint,line.id,line.qty,Math.max(1,line.total),track('找井口',line.shaft),build);
  if(!g.stats?.buildingsPlaced)return task('给山门添一座工坊','从营造选址，留出通往仓库的路。','field_build',0,1,build,warehouse);
  if(!g.stats?.craftsDone)return task('第一件手作','工坊配方显示材料与产物。','steel_bearing',0,1,nav('制作','craft'),warehouse);
  const watts=Math.floor(g.power?.gen||0);
  if(watts<60)return task('点亮工坊','立风车或修北麓风庄，接通电网。','battery',watts,60,build,tech);
  const st=g.starportIndustry;
  if((g.era||0)<3)return task('进入电气纪','研习核心科技，搭建产业线。','chip',1+(g.era||0),4,tech,build);
  if(!st?.orbitalStarportLevel)return task('山门接星港','先备齐地表航天设施，再扩建星港。','mech_core',0,1,{...map,label:'星港',space:true},build);
  const n=(st.fleet||[]).length;
  return task(n?'舰队出航':'第一艘星舰',n?'查看航路，带回稀有资源。':'船坞组装或用灵币采购成舰。','mech_core',n,1,{...map,label:'星港',space:true},map);
}

function arms(g) {
  const n=Object.keys(g.weaponTempering||{}).filter(id=>g.weaponTempering[id]===true).length;
  if(n<1)return task('锻出独门招式','在武库选锻印，点寻材查妖物掉落。','forge_ward',0,1,{...weapon,temper:true},bestiary);
  const seen=Math.max(0,(g.stats?.kills||0)-(g.stats?.guardKills||0));
  if(!seen)return task('初试锋芒','查阅妖物起手前兆，练习闪身与反击。','flying_sword',0,1,bestiary,weapon);
  return task(n<7?'七式入门':'七印齐备','每种锻印都改变一种出招或收招。','forge_ward',n,7,{...weapon,temper:true},bestiary);
}

function road(g,pref) {
  const trial=hillReading(g);
  if(trial) {
    const row=task(trial.def.place+' · '+trial.def.name+'印',trial.hint,trial.def.icon,trial.step,trial.goal,
      {label:'收起寻印',cancelSigil:trial.i},realm);
    row.tip=trial.def.guide+' 离开石台六格可以重新起阵。';
    return row;
  }
  const w=g.worlds?.surface;
  const sites=w?frontierLocations(g,{tx:w.spawnX,ty:w.spawnY}):[];
  const list=sites.filter(s=>!s.done);
  const site=list.find(s=>s.id===pref.site)||list[0];
  if(!site){
    const n=g.stats?.landmarksDiscovered||0;
    return task('九州七处奇观','选一处奇观，定好方位再出发。','field_worldmap',n,7,map,warehouse);
  }
  const target={name:site.name,tx:site.tx,ty:site.ty,id:site.id};
  const alt=list.length>1?{label:'换一处',next:list[(list.indexOf(site)+1)%list.length].id}:map;
  const row=task(site.name+' · '+siteTips[site.id],site.price,'field_worldmap',sites.length-list.length,sites.length,track('指路',target),alt);
  row.tip=site.benefit;
  return row;
}
function main(g) {
  const ult=getUltimateQuestStatus(g,{brief:true});
  const cur=ult.current;
  if(!cur)return task('山河入卷','留在九州，访友或巡察封地。','field_worldmap',6,6,map,nav('门人','colony','disciples'));
  let row;
  switch(cur.id) {
    case 'ember': row=farm(g);break;
    case 'sect':{
      const earned=Math.floor(g.ultimateQuest?.earned||0);
      row=(g.disciples||[]).length?
        task('赚取二百灵币','卖出余粮或交付市集委托。','field_market',earned,200,market,warehouse):
        task('迎一位门人','探访城镇或在市集招募人手。','field_colony',0,1,market,map);
      break;
    }
    case 'foundation':{
      const c=trainingCycle(g.player);
      row=task('筑基真修 · '+cur.progressText.split(' · ')[0],'耕作、百工、远游和问剑都能养气。','vital_qi',Math.floor(g.player.cult||0),c.need||1,realm,kitchen);
      break;
    }
    case 'tiangong':{
      row=(g.era||0)<3 ? task('进入电气纪','研习科技，解锁下一纪元。','chip',1+(g.era||0),4,tech,build) :
        task('天工兴邦','接入风车与光伏，发电达到 60。','battery',Math.floor(g.power?.gen||0),60,build,tech);
      break;
    }
    case 'starsea':
      row=task('星海初航','开通第二重疆域，完成远航或占领。','mech_core',Math.floor(cur.pct*4),4,{...map,label:'星港',space:true},tech);break;
    default:row=task(cur.name,cur.progressText,'void_crystal',Math.floor(cur.pct*100),100,map,realm);
  }
  row.stage=cur.idx;
  row.tip=cur.desc;
  return row;
}

export function journeyTarget(g){
  const pref=state(g.trailJournal);
  if(g.activeLayer==='cavern' && (pref.page==='main'||pref.page==='works')){
    const sensor=readGauge(g);
    if(sensor){
      const {id,point,range,hidden}=sensor;
      if(pref.page==='works'){
        const status=tramStatus(g);
        const mining={label:'回到勘脉',page:'main'};
        const preview=planTram(g,point&&{...point,type:id});
        if(preview.ok){
          const {iron,wood,copper}=preview.cost;
          const plan=task('矿车 · '+preview.route.length+' 格','精铁 '+iron+'　木材 '+wood+'　铜线 '+copper,id,0,1,
            {label:status?'付料改线':'付料铺轨',lay:preview},mining);
          plan.tip='由井底铺至矿脉。地表井口接传送带、熔炉或仓库，需 8 灵能。';
          return plan;
        }
        if(status && (!point||preview.reason==='active'||preview.reason==='loaded'||!status.hint))
          return task(status.title,status.hint,status.id,status.qty,Math.max(1,status.total),mining,build);
        return task('架设矿车',tramHint(preview.reason),id,0,1,mining,preview.reason==='tech'?tech:null);
      }
      const title='井下勘脉 · '+ITEMS[id].name;
      const hint=point?'余矿 '+point.amount+' · 持镐开采或点百工铺轨。':'探测周围 '+range+' 格，探空不扣线。';
      const row=task(title,hint,id,point?1:0,1,
        {label:point?(hidden?'重显路标':'收起路标'):'测脉 · 赤铜线 1',sample:id}, {label:'换矿样',rotate:true});
      row.tip='离开仓库后需随身携带赤铜线。同一条矿脉的标记可反复查看。';
      return row;
    }
  }
  if(pref.page==='food')return food(g);
  if(pref.page==='works')return works(g);
  if(pref.page==='arms')return arms(g);
  if(pref.page==='road')return road(g,pref);
  return main(g);
}

function invoke(ui,a){
  if(!a)return;
  const g=ui.game;
  if(Number.isInteger(a.cancelSigil))chooseSigil(g,a.cancelSigil,'cancel');
  else if(a.lay)layRail(g,a.lay);
  else if(a.page)g.trailJournal={...state(g.trailJournal),page:a.page};
  else if(a.sample) useGauge(g,a.sample);
  else if(a.rotate) rotateGauge(g);
  else if(a.next) {
    g.trailJournal={page:'road',site:a.next};
    g._trailBearing=null;
  } else if(a.menu){
    if(a.temper){ ui._armoryView='temper'; ui._selectedWeaponId=g.player?.weapon; }
    if(a.space)ui._astrolabeSelection={kind:'space_zone',id:'asteroid_belt'};
    ui.openModal(a.menu,a.tab||null);
    return;
  } else {
    if(a.item){
      const ix=g.backpackSlots?.slice(0,10).findIndex(s=>s?.id===a.item)??-1;
      if(ix<0){ ui.openModal('inventory','grid');return; }
      g.selectHotbar(ix);
    }
    if(a.target) {
      if(g.activeLayer!=='surface')g.toast?.('回到地表后可循标记前往。','info');
      g._trailBearing=!a.item && g._trailBearing?.name===a.target.name ? null : a.target;
    }
  }
  ui._renderQuestBox();
}

export function renderTrail(ui,title,box) {
  const g=ui.game;
  const page=pick(g.trailJournal?.page);
  const row=journeyTarget(g);
  const dest=row.action?.target;
  if(g._trailBearing && (!dest || dest.name!==g._trailBearing.name || dest.tx!==g._trailBearing.tx || dest.ty!==g._trailBearing.ty))g._trailBearing=null;
  const heading=routes.find(r=>r[0]===page)[1] + (row.stage?' · '+row.stage+'/6':' · 随行札记');
  const value=Math.max(0,Math.min(row.now,row.goal));
  const actions=[row.action,row.alt];
  const pinned=!!g._trailBearing;
  const sig=[page,row.title,row.hint,row.icon,value,row.goal,pinned,row.tip,heading,...actions.map(a=>a?.label)].join('|');
  if(box._trailSig===sig && box.firstElementChild?.classList.contains('trail-paths'))return;
  box._trailSig=sig;
  if(title)title.textContent=heading;
  const esc=v=>ui._esc(v);
  const px=id=>ui._pxIconHtml(id,'','trail-icon');
  const html=routes.map(([id,name,icon])=>'<button type="button" data-route="'+id+'" aria-label="'+name+'" aria-pressed="'+(page===id)+'" title="'+name+'">'+px(icon)+'</button>').join('');
  const controls=actions.map((a,i)=>{
    if(!a)return '';
    const label=!i&&pinned&&!a.item?'收起路标':a.label;
    return '<button type="button" data-goal="'+i+'">'+esc(label)+'</button>';
  }).join('');
  const pct=Math.round(100*value/Math.max(1,row.goal));
  const progress=row.goal===100?value+'%':value+'/'+row.goal;
  const focus=box.contains(document.activeElement)?document.activeElement?.dataset:null;
  box.innerHTML='<nav class="trail-paths" aria-label="随行札记">'+html+'</nav>'+
    '<div class="trail-goal" title="'+esc(row.tip||row.hint)+'">'+px(row.icon)+
      '<div class="trail-line"><strong>'+esc(row.title)+'</strong><span>'+esc(progress)+'</span>'+
      '<div class="qr-track"><div class="qr-fill" style="width:'+pct+'%"></div></div></div></div>'+
    '<div class="qr-hint">'+esc(row.hint)+'</div><div class="trail-tools">'+controls+'</div>';
  box.onclick=e=>{
    const b=e.target.closest('button');
    if(!b || !box.contains(b))return;
    if(b.dataset.route){
      g._trailBearing=null;
      g.trailJournal={...state(g.trailJournal),page:pick(b.dataset.route)};
      ui._renderQuestBox();
    }else if(b.hasAttribute('data-goal')){
      const live=journeyTarget(g);
      invoke(ui,b.dataset.goal==='0'?live.action:live.alt);
    }
  };
  if(focus){
    const b=Array.from(box.querySelectorAll('button')).find(n=>focus.route?n.dataset.route===focus.route:n.dataset.goal===focus.goal);
    b?.focus({preventScroll:true});
  }
}
