// Pen stock, seasonal traits and inherited coats. All timers use simulation seconds.
import { BEAST_SPECIES, ITEMS } from './config.js';
export const DAY_SECONDS = 96;
export const BREED_FOOD = 55;
export const PEN_CAP = 18;
export const STRAINS = Object.freeze({
  spirit_chicken: { name:'金簪', effect:'两轮出一枚金壳鸡蛋' },
  spirit_duck: { name:'霞翎', effect:'雌雄均可采羽' },
  wild_rabbit: { name:'望月', effect:'每胎可生双兔' },
  wild_boar: { name:'霜牙', effect:'三轮拱出地脉晶簇' },
  spirit_sheep: { name:'云卷', effect:'剪毛快四成' },
  spirit_cow: { name:'赤花', effect:'两轮出一瓶浓牛奶' },
  spirit_goat: { name:'青角', effect:'冬季耗料减半' },
});

const cleanId=v=>typeof v==='string' && v.length<=80 && /^[\w:.-]+$/.test(v) ? v :
  Number.isSafeInteger(v) && v>0 ? v : null;
const count=n=>Number.isSafeInteger(n) && n>=0 && n<1e8 ? n : 0;
export function normalizeStock(b,opts={}) {
  if (!Object.hasOwn(STRAINS,b.speciesId)) return;
  const get=k=>opts[k] ?? b[k];
  const female=b.ageStage==='adult' && b.sex==='F';
  b.rareCoat=get('rareCoat')===true;
  b.damId=cleanId(get('damId'));
  b.sireId=cleanId(get('sireId'));
  b.coverId=female && b.pregnantProgress>0 ? cleanId(get('coverId')) : null;
  b.coverRare=!!b.coverId && get('coverRare')===true;
  b.nestFed=female && b.tamed && get('nestFed')===true;
  b.broods=female ? count(get('broods')) : 0;
  b.harvests=count(get('harvests'));
  b.breedRest=female && !b.pregnantProgress && Number.isFinite(get('breedRest'))
    ? Math.max(0,Math.min(5*DAY_SECONDS,get('breedRest'))) : 0;
  b.herderId=cleanId(get('herderId'));
  b.returningStock=b.tamed && get('returningStock')===true;
  b.driveBlocked=false;
}

export function nutrition(b,season) {
  const base=BEAST_SPECIES[b.speciesId]?.nutritionNeed ?? 0;
  return b.rareCoat && b.speciesId==='spirit_goat' && season==='winter' ? base*.5 : base;
}
export function penCapacity(pen) {
  return Math.min(PEN_CAP,Math.floor((pen?.area || 0)/2));
}

export const kin=(a,b)=>!!(
  (a.damId && (a.damId===b.id || a.damId===b.damId)) ||
  (a.sireId && (a.sireId===b.id || a.sireId===b.sireId)) ||
  (b.damId && b.damId===a.id) || (b.sireId && b.sireId===a.id)
);

export function mateIn(b,herd) {
  if (!b || b.ageStage!=='adult' || b.hunger<BREED_FOOD) return null;
  let chosen=null;
  for (const a of herd || []) {
    if (!a?.tamed || a.hp<=0 || a.dead || a._siegeDeployed || a.away || a.onExpedition ||
        a.speciesId!==b.speciesId || a.sex===b.sex || a.ageStage!=='adult' ||
        a.hunger<BREED_FOOD || a.penMarkerKey!==b.penMarkerKey || kin(a,b)) continue;
    if (a.rareCoat) return a;
    chosen ??= a;
  }
  return chosen;
}

export function gestation(sp) {
  return Math.round((sp.breedCycleDays || 4)*37.5);
}
export function rearing(sp) {
  return (sp.breedCycleDays || 4)*30;
}
export function broodSize(b,sp) {
  return sp.offspringMax>1 && (b.nestFed || (b.rareCoat && b.speciesId==='wild_rabbit')) ? 2 : 1;
}
export function childCoat(b,index) {
  if (b.rareCoat && b.coverRare) return true;
  return !!(b.rareCoat || b.coverRare) && (b.nestFed || (b.broods+index)%2===0);
}

// A paired, well-fed flock produces faster. Milk and eggs come from adult females.
// Only successful collections advance the specialty product schedule.
export function harvestPlan(b,sp,paired=false) {
  if (!sp?.productId || b.ageStage!=='adult') return null;
  if (!sp.penAnimal) return { itemId:sp.productId, seconds:95 };
  const duck=b.speciesId==='spirit_duck';
  const layer=duck || b.speciesId==='spirit_chicken';
  const male=b.sex==='M';
  if (male && (layer || sp.milkable) && !(duck && b.rareCoat)) return null;
  const n=(b.harvests || 0)+1;
  let itemId=sp.productId;
  if (duck && male) itemId='duck_feather';
  else if (b.rareCoat && b.speciesId==='wild_boar' && n%3===0) itemId='geode_earth';
  else if ((b.rareCoat || paired) && sp.rareProductId && n%(b.rareCoat ? 2 : 4)===0) itemId=sp.rareProductId;
  const rate=(paired ? 1.25 : 1)*(b.rareCoat && sp.shearable ? 1.4 : 1);
  return {itemId,seconds:(sp.productCycleSec || 95)/rate};
}

export function stockStatus(b,herd,pen) {
  const sp=BEAST_SPECIES[b.speciesId];
  const juvenile=b.ageStage==='juvenile', male=b.sex==='M';
  const mate=b.penMarkerKey && mateIn(b,herd);
  const harvest=harvestPlan(b,sp,!!mate);
  const strain=b.rareCoat && STRAINS[b.speciesId];
  const progress=juvenile ? b.growthProgress : b.pregnantProgress>0 ? b.pregnantProgress :
    b.breedRest>0 ? 1-b.breedRest/(sp.breedCycleDays*DAY_SECONDS-gestation(sp)) : null;
  const goods=harvest ? ITEMS[harvest.itemId]?.name : '';
  const status=b.driveBlocked ? '归路受阻' : b.aiMode==='follow' ? '跟随' :
    !b.penMarkerKey ? (b.returningStock ? '归途中' : '待归栏') :
    pen && !pen.allowedSpecies.includes(b.speciesId) ? '栏内禁养' :
    b.hunger<BREED_FOOD ? '需补草料' : juvenile ? '幼崽成长' :
    b.breedRest>0 ? '产后休养' :
    pen && pen.occupants.length>=penCapacity(pen) ? '扩栏后繁育' :
    b.pregnantProgress>0 ? (sp.id==='spirit_chicken'||sp.id==='spirit_duck' ? '孵化中' : '孕育中') :
    mate ? (male ? '种公' : '已配对') : (male ? '缺异系雌兽' : '缺异系雄兽');
  return {status,progress,goods,harvest,strain,mate};
}

// Compact extension of the ranch projection. No waypoints or mutable objects travel
// across the wire. Old hosts omit this tuple and keep the previous rendering behavior.
export function packStock(b) {
  if (!Object.hasOwn(STRAINS,b.speciesId)) return undefined;
  if (!b.tamed) return b.rareCoat ? [1] : [];
  return [b.rareCoat ? 1 : 0,b.damId,b.sireId,b.coverId,b.coverRare ? 1 : 0,
    b.nestFed ? 1 : 0,b.broods,b.harvests,b.breedRest,b.growthProgress,b.productProgress,
    b.aiMode,b.herderId,b.returningStock ? 1 : 0,b.driveBlocked ? 1 : 0];
}

export function readStock(b,arr) {
  if (!Array.isArray(arr) || !Object.hasOwn(STRAINS,b.speciesId)) return;
  const progress=v=>Number.isFinite(v) ? Math.min(1,Math.max(0,v)) : 0;
  b.rareCoat=arr[0]===1;
  if (!b.tamed) return;
  b.damId=arr[1]; b.sireId=arr[2]; b.coverId=arr[3]; b.coverRare=arr[4]===1;
  b.nestFed=arr[5]===1;
  b.broods=arr[6]; b.harvests=arr[7]; b.breedRest=arr[8];
  b.growthProgress=b.ageStage==='adult' ? 1 : progress(arr[9]);
  b.productProgress=b.ageStage==='adult' ? progress(arr[10]) : 0;
  b.pregnantProgress=b.ageStage==='adult' && b.sex==='F' ? progress(b.pregnantProgress) : 0;
  b.aiMode=['guard','follow','pasture'].includes(arr[11]) ? arr[11] : null;
  b.herderId=arr[12]; b.returningStock=arr[13]===1;
  normalizeStock(b);
  b.driveBlocked=arr[14]===1;
}
