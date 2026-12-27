// 物产图鉴与四象配伍只读索引。配料与成品取自实际工单、灶位和农机。
import { ITEMS, CROPS, RECIPES, ARTISAN_MACHINE_RULES } from './config.js';
import { PASTORAL_ITEMS } from './pastoralCatalog.js';
import { KITCHEN_MENU } from './kitchenCatalog.js';
import { resolveArtisanRecipe } from './orchardWorks.js';
import { ALCHEMY_INGREDIENT_TAGS, evaluateAlchemyPot } from './sandboxFusion.js';
import { isPlayerNearStorage } from './coreOverhaul.js';

export function supplyGroups() {
  const groups = [
    ['pantry','农粮','山门灵种、粮草与行军膳食',['seed','crop','food']],
    ['remedy','药石','丹药与医护用品',['pill','med']],
    ['stock','物料','基础资源、矿料与兽材',['currency','mat','ore']],
    ['machine','机关','灵能元件、零件与义体',['part','tech','bionic']],
    ['arms','军需','军团制式物资与配件',['combat','mod','tool']],
    ['sailing','舟车','战车和航天工业部件',['vehicle','orbital']],
    ['mystic','秘藏','功法、符印与传世遗物',['boss','scroll','relic']],
  ].map(([id,label,title,categories])=>({ id, label, title, categories, ids: [] }));
  for (const [id,item] of Object.entries(ITEMS)) {
    if (Object.hasOwn(PASTORAL_ITEMS,id)) continue;
    const group = groups.find(gr=>gr.categories.includes(item.cat)) || groups[2];
    group.ids.push(id);
  }
  return groups;
}

let catalog;
function buildCatalog() {
  const index = new Map(Object.keys(ITEMS).map(id=>[id,{ makes:[], uses:[] }]));
  function record(name,inputs,outputs) {
    const cost=Object.entries(inputs), gains=Object.entries(outputs);
    for (const [target,count] of gains) {
      if (!index.has(target)) continue;
      const row = { name, cost, target, count };
      index.get(target).makes.push(row);
      for (const [id] of cost) index.get(id)?.uses.push(row);
    }
  }
  for(const [id,seed] of Object.entries(ITEMS)) {
    const crop = seed.crop && CROPS[seed.crop];
    if (crop) {
      const min = crop.yieldMin || 1, max = crop.yieldMax || min;
      record('播种',{[id]:1},{[crop.yieldItem]:min===max?min:min+'–'+max});
    }
  }
  for(const [id,dish] of Object.entries(KITCHEN_MENU)) record('伙房',dish.cost,{[id]:dish.portions});
  for(const [id,machine] of Object.entries(ARTISAN_MACHINE_RULES)) {
    if(machine.passive) continue;
    for(const item of index.keys()) {
      const r = resolveArtisanRecipe(id,item);
      if (r) record(machine.name,{[item]:1},{[r.outputId]:r.outputCount});
    }
  }
  for(const recipe of RECIPES) {
    if(!recipe.in || !recipe.out) continue;
    record(recipe.cat==='pill'?'炼丹':recipe.cat==='food'?'烹饪':'制作',recipe.in,recipe.out);
  }
  return index;
}

export function catalogRecipes(itemId) {
  catalog ??= buildCatalog();
  return catalog.get(itemId) || { makes:[], uses:[] };
}

// 在一轮渲染中只需查找一次仓库。材料数量为待托管前的可用实存。
export function cauldronStock(g) {
  const field = !!g.coreOverhaul && !isPlayerNearStorage(g).ok;
  const counts = {};
  for (const id of Object.keys(ALCHEMY_INGREDIENT_TAGS)) {
    const total = Math.max(0,Math.floor(Number(g.inv?.[id])||0));
    counts[id] = field ? Math.min(g.coreOverhaul.pocket?.[id]||0,total) : total;
  }
  return { field, counts };
}

// 逐种枚举四味组合，不关心摆放顺序。优先总估值较低的配伍，用现有判定排除被高阶丹方覆盖的组合。
export function suggestKnownFormula(game, formulaId) {
  if (!game?.sandboxFusion?.discoveredPotFormulas?.includes(formulaId)) return null;
  const { counts } = cauldronStock(game);
  const price = id=>Math.max(1,ITEMS[id]?.price || 1);
  const ids = Object.keys(counts).filter(k=>counts[k]>0).sort((a,b)=>price(a)-price(b));
  let best = null, min = Infinity;
  const slots = [];
  function search(start,cost) {
    if(slots.length===4) {
      if (evaluateAlchemyPot(slots).formula?.id === formulaId) {
        best = [...slots];
        min = cost;
      }
      return;
    }
    for(let i=start;i<ids.length;i++) {
      const id=ids[i];
      if (!counts[id]) continue;
      const p=price(id);
      if(cost+(4-slots.length)*p>=min) break;
      slots.push(id);
      counts[id]--;
      search(i,cost+p);
      counts[id]++;
      slots.pop();
    }
  }
  search(0,0);
  return best;
}
