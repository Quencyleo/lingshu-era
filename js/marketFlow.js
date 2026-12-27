// 按节气开市。行商收料按个人实售累计，不能靠拆单、买回或读档重复取得头价。
import { ITEMS } from './config.js';
import { registerModuleState } from './saveMigrator.js';

const materials=Object.freeze({
  scrap:48, spirit_ore:24, spirit_stone:18, wood:72, stone:72, coal:36,
  iron:32, copper:32, copper_ore:40, iron_ore:40, ammo:64, antibiotic:12,
  leather:24, beast_leather:24, beast_bone:24, tree_sap:24, fertilizer:24,
});
const crops=[
  ['rice','turnip_jade','green_bean','spring_berry','cauliflower_jade','spring_potato','jade_garlic'],
  ['golden_corn','sun_melon','flame_pepper','star_blueberry','crimson_tomato','sun_flower'],
  ['jade_pumpkin','honey_yam','purple_eggplant','violet_grape','autumn_bokchoy','frost_cranberry'],
  ['cyberwheat','winter_root','frost_plum','icelotus'],
];
const kitchens=[
  'spirit_jerky','dish_veggie_soup','dish_steamed_fish','dish_glazed_yam',
  'dish_cheese_potato','dish_pumpkin_stew','dish_fried_egg','dish_fruit_pie',
];
const workshops=[
  'artisan_jam','artisan_cheese','artisan_pickles','artisan_mayo','artisan_green_tea',
  'artisan_flower_honey','artisan_fruit_wine','artisan_dried_fruit','artisan_juice',
];
const towns=['qingyun','xuantian','mojia','chiyan','baigu','cybertianting'];
const list=new Set([...Object.keys(materials),...crops.flat(),...kitchens,...workshops]);
const season=g=>Math.max(0,Math.floor(((Number.isSafeInteger(g?.day)?g.day:1)-1)/3));
const units=n=>Number.isSafeInteger(n)&&n>0?Math.min(n,1000000):0;
function clean(data){
  const sold=Object.create(null);
  for(const key of list)if(units(data?.sold?.[key]))sold[key]=units(data.sold[key]);
  return {period:units(data?.period),sold};
}
registerModuleState('market_flow',{
  version:1,defaultState:()=>({period:0,sold:{}}),
  serialize:g=>clean(g.marketFlow),
  hydrate(g,d){g.marketFlow=clean(d);},
},{source:'marketFlow'});

export function tradePartners(g){
  // 友好城邦开放常设摊位，归附城邦要先把商路建成。
  let n=0;
  for(const st of g?.settlements||[]){
    if(!st||!towns.includes(st.id))continue;
    const branch=g.siegeCampaign?.[st.id];
    if(st.faction==='player'?branch?.level===2&&branch.mode!=='raze':st.relation>=70)n++;
  }
  return Math.min(6,n);
}
export function seasonOrders(g){
  const p=season(g), year=Math.floor(p/4);
  const region=Number.isInteger(g?.seasonIdx)&&g.seasonIdx>=0&&g.seasonIdx<4?g.seasonIdx:p%4;
  const entries=crops[region];
  return [entries[year%entries.length],kitchens[p%kitchens.length],workshops[p%workshops.length]];
}
export function saleQuote(g,id,n,base){
  if(!Number.isSafeInteger(n)||n<1||!Number.isSafeInteger(base)||base<1)return null;
  const period=season(g);
  const sold=g.marketFlow?.period===period?units(g.marketFlow.sold?.[id]):0;
  const routes=tradePartners(g);
  const rank=seasonOrders(g).indexOf(id);
  const raw=Object.hasOwn(materials,id);
  const premium=rank>=0;
  const cap=raw?Math.floor(materials[id]*(1+routes*.25)):premium?[20,8,8][rank]+2*routes:0;
  // 只对常见原料采用分档收购。粮食和成品在本季急单结清后恢复原价。
  const bands=raw?[[cap,base],[cap*3,Math.max(1,Math.floor(base*.64))],
    [cap*6,Math.max(1,Math.floor(base*.32))],[Infinity,Math.max(1,Math.floor(base*.14))]]:
    premium?[[cap,Math.round(base*1.4)],[Infinity,base]]:[[Infinity,base]];
  let earned=0,unitPrice=0,left=n,qtyAtPrice=0,volume=sold;
  for(const [limit,price] of bands){
    if(!left||volume>=limit)continue;
    if(!unitPrice)unitPrice=price;
    const q=Math.min(left,limit-volume);
    if(unitPrice===price)qtyAtPrice+=q;
    earned+=q*price;
    left-=q;
    volume+=q;
  }
  if(!Number.isSafeInteger(earned)||left)return null;
  return {id,n,period,sold,earned,unitPrice,qtyAtPrice,routes,cap,raw,premium,
    left:Math.max(0,cap-sold),nextDay:period*3+4,base};
}
export function recordSale(g,q){
  if(!q.cap)return;
  if(g.marketFlow?.period!==q.period)g.marketFlow={period:q.period,sold:Object.create(null)};
  g.marketFlow.sold[q.id]=Math.min(1000000,q.sold+q.n);
}
