// 留灯人。来信、选择和敲碗的节奏属于读信人，世界、生产和背包仍由各自玩法结算。
import { CROPS, ITEMS, SEASONS, TILE_SIZE } from './config.js';
import { registerModuleState } from './saveMigrator.js';
import { registerNetCommand, dispatchNetCommand } from './coreRegistry.js';
import { STANDARD_GAME_EVENTS } from './eventBus.js';
import { getTile } from './world.js';
import { canTill, canPlant, needsIrrigation } from './farming.js';
import { frontierBearing, frontierLocations } from './frontierSites.js';
import { brewCost, cultivationUse, INFUSIONS } from './cultivationPath.js';
import { accessibleUnits, isPlayerNearStorage } from './coreOverhaul.js';
import { startGateStory, listenForGateStory, gateVolume, LAST_LEAF } from './gateStory.js';
import { gateGoal, renderGateBook, turnGatePage } from './gateStoryBook.js';

const crops = Object.values(INFUSIONS).flatMap(d => d.inputs);
const seedIds = Object.keys(ITEMS).filter(id => ITEMS[id].cat === 'seed' && CROPS[ITEMS[id].crop]);
const routes = ['hearth', 'road'];
const phaseNames = ['残音', '来客', '赴约', '应门', '落款', '后记'];
const location = (name, tx, ty) => ({ name, tx, ty });
const validCoord = n => Number.isSafeInteger(n) && Math.abs(n) < 2000000;
const camp = g => location('山门营地', g.worlds.surface.spawnX, g.worlds.surface.spawnY);
const closeTo = (g, point) => g.activeLayer === 'surface' && !g.player?.downed && g.player?.hp > 0 && point &&
  Math.hypot(g.player.x / TILE_SIZE - point.tx - .5, g.player.y / TILE_SIZE - point.ty - .5) <= 3;
const hasCrop = g => g.stats?.cropsHarvested > 0 || g.kitchen?.harvest?.plots > 0;
const hasClue = g => g.stats?.cropsPlanted > 0 || hasCrop(g) || g.starterCrates?.some(c => c.opened);
const unpack = raw => {
  const route = routes.includes(raw?.route) ? raw.route : '';
  const dish = crops.includes(raw?.dish) ? raw.dish : '';
  const ready = (route === 'road' || (route === 'hearth' && !!dish)) && raw?.ready === true;
  const sent = ready && raw.sent === true;
  return {
    route, ready, sent, tracking: raw?.tracking === true, first:sent && raw.first===true,
    rhythm: ready && !sent && [1, 2].includes(raw.rhythm) ? raw.rhythm : 0,
    plot: validCoord(raw?.plot?.tx) && validCoord(raw?.plot?.ty) ? { tx:raw.plot.tx, ty:raw.plot.ty } : null,
    dish,
  };
};

export function startLanternStory(g) {
  g.lanternStory = unpack({ tracking:g.tutorialDone && !g.ngPlus?.cycle });
  startGateStory(g);
}

registerModuleState('lantern_story', {
  version:1, defaultState:()=>unpack(),
  serialize:g=>unpack(g.lanternStory),
  hydrate(g,raw) { g.lanternStory = unpack(raw); },
}, { source:'lanternStory' });

// 事件总线跨新局复用。房主代为执行的队友操作不能成为自己的经历。
export function listenForLanternStory(g) {
  const stopGate=listenForGateStory(g);
  const stopField=g.events.on(STANDARD_GAME_EVENTS.AUTHORITY_COMMAND, e => {
    const st = g.lanternStory;
    if (!st || st.sent || !e.ok || !['solo','host','actor','guest_ack'].includes(e.mode)) return;
    const p = e.payload;
    if ((e.commandId === 'farming:sow' || e.commandId === 'farming:harvest') && validCoord(p?.tx) && validCoord(p?.ty)) {
      g.lanternStory = { ...st, plot:{ tx:p.tx, ty:p.ty } };
    }
    if (e.commandId === 'cultivation:brew' && crops.includes(p?.crop) && hasCrop(g) && !st.ready) {
      g.lanternStory = { ...st, dish:p.crop, ready:st.route === 'hearth' };
    }
  });
  return ()=>{stopGate();stopField();};
}

export function lanternPhase(g) {
  const s = g.lanternStory;
  // 回信是个人经历，后记还要等这座世界的驿站确实修好。
  if (s.sent) return g.frontierSites?.includes('ferry') ? 5 : 4;
  if (s.ready) return 3;
  if (s.route) return 2;
  const findable = g.starterCrates?.some(c => !c.opened && validCoord(c.tx) && validCoord(c.ty));
  return hasClue(g) || !findable ? 1 : 0;
}

registerNetCommand('lantern:respond', {
  domain:'story', actorLocal:true, allowWhilePaused:true,
  executeHost(g, p) {
    const s = g.lanternStory;
    if (!s || !g.running || !p || g.activeLayer !== 'surface' || g.player?.downed || !(g.player?.hp > 0))
      return { ok:false, reason:'unavailable' };
    const phase = lanternPhase(g);
    const set = (changes, result = {}) => {
      g.lanternStory = { ...s, ...changes };
      return { ok:true, ...result };
    };
    if (p.action === 'track' && typeof p.enabled === 'boolean') {
      if (p.enabled) g.trailJournal = { ...g.trailJournal, page:'main' };
      g._trailBearing = null;
      return set({ tracking:p.enabled, first:s.sent && p.enabled && p.first===true });
    }
    if (p.phase !== phase) return { ok:false, reason:'stale_page' };
    if (routes.includes(p.action) && (phase === 1 || phase === 2)) {
      g.trailJournal = { ...g.trailJournal, page:'main' };
      return set({ route:p.action, tracking:true, ready:p.action === 'hearth' && !!s.dish });
    }
    if (phase === 2 && s.route === 'road' && p.action === 'read') {
      if (!closeTo(g, frontierBearing(g,'ferry'))) return { ok:false, reason:'too_far' };
      return set({ ready:true });
    }
    if (phase === 3 && (p.action === 'short' || p.action === 'long')) {
      if (!closeTo(g,camp(g))) return { ok:false, reason:'too_far' };
      if (p.beat !== s.rhythm) return { ok:false, reason:'stale_page' };
      if (p.action !== (s.rhythm === 2 ? 'long' : 'short')) return set({ rhythm:0 }, { missed:true });
      if (s.rhythm < 2) return set({ rhythm:s.rhythm + 1 });
      const result = set({ rhythm:0, sent:true, tracking:false });
      g._trailBearing = null;
      g.addLog?.('留灯人 · ' + (s.route === 'road' ? '在青石驿读懂了应门的暗号。' : '为赶夜路的人备下了'+cultivationUse(s.dish).name+'。') + '渡云关回了三声。','gold');
      return result;
    }
    return { ok:false, reason:'wrong_action' };
  },
}, { source:'lanternStory' });

const action = (label, type, data = {}) => ({ label, type, ...data });
const menu = (label, name, tab) => action(label,'menu',{name,tab});
const book = action('读来信','book');
const target = (name,t) => location(name,t.x,t.y);
const goal = (title,hint,button,point=null,progress=0) => ({title,hint,button,point,progress});
const key = (g,id) => g.getHotbarKeyLabelFor?.(slot => slot?.id === id) || '';
const interact = g => '['+(g.getKeyLabelForAction?.('interact') || 'F')+']';
const ready = t => !!t?.crop && t.crop.growth >= t.crop.maxGrowth;

// 只看最近操作的田和营地小片地块，不为提示生成新区块。
export function fieldLesson(g, sowMore = false) {
  const w = g.worlds.surface;
  const last = g.lanternStory?.plot;
  const plot = last && getTile(w,last.tx,last.ty,false);
  let empty, ground, growing;
  if (plot?.crop) growing = plot;
  for (let dy=1; dy<=4; dy++) for (let dx=1; dx<=4; dx++) {
    const t = getTile(w, w.spawnX+dx, w.spawnY+dy, false);
    if (!t || t.building || t.buildingPartOf || t.resource || t.rock || t.ruin) continue;
    if (t.crop && (!growing || ready(t))) growing = t;
    else if (!t.crop && t.tilled) empty ??= t;
    else if (canTill(t)) ground ??= t;
  }
  const hoe = action('持锄','equip',{id:'tool_hoe'});
  if (growing && (!sowMore || ready(growing) || needsIrrigation(growing))) {
    const p = target('山门灵田',growing);
    const crop = growing.crop;
    if (ready(growing)) {
      const slot = g.backpackSlots?.slice(0,10).find(t => t?.type === 'item' && ITEMS[t.id]?.cat === 'seed');
      return slot
        ? goal('收下第一茬','选 '+key(g,slot.id)+' 种子，左键点熟穗。也可靠近按 '+interact(g)+'。',action('选种收获','equip',{id:slot.id}),p,100)
        : goal('收下第一茬','靠近成熟的作物，按 '+interact(g)+' 收获。',action('找熟田','point'),p,100);
    }
    if (needsIrrigation(growing)) return goal('给新苗浇水','选 '+key(g,'tool_hoe')+' 灵锄，左键点幼苗浇水。',hoe,p);
    const pct = Math.floor(100 * crop.growth / Math.max(1,crop.maxGrowth));
    return goal('等一茬收成 · '+pct+'%','土还是湿的。等穗子熟了再来，可以先整理行囊。',menu('看行囊','inventory','grid'),p,pct);
  }
  const season = SEASONS[g.seasonIdx || 0]?.id;
  const seed = seedIds.find(id => g.inv?.[id] > 0 && (empty
    ? canPlant(empty,id,{season,world:w}) : CROPS[ITEMS[id].crop].seasons.includes(season)));
  if (!seed) {
    const market = g.isUnlocked?.('market') !== false;
    return goal('先备当季种子', market ? '灵市买当季种子，拖到快捷栏。冬日可种灵麦。' : '没有当季种子。可在来信里改走驿路，或开启自由模式。',
      market ? menu('去灵市','market') : book);
  }
  if (!empty) return goal('开第一垄田','选 '+key(g,'tool_hoe')+' 灵锄，靠近空地，左键翻土。',hoe,ground ? target('可垦空地',ground) : camp(g));
  const slot = g.backpackSlots?.slice(0,10).some(s => s?.id === seed);
  const pack = g.coreOverhaul?.pocket;
  if (pack && !(pack[seed] > 0) && (g.multiplayer?.connected && !g.multiplayer.isHost || !isPlayerNearStorage(g).ok)) {
    return goal('种子还在仓里','回营后，从总仓把'+ITEMS[seed].name+'取到行囊。',menu('总仓','inventory','warehouse'),camp(g));
  }
  return goal('播下种子',slot ? '选 '+key(g,seed)+' '+ITEMS[seed].name+'，左键点翻过的田。' : '把'+ITEMS[seed].name+'拖入快捷栏，再点田地。',
    slot ? action('选种','equip',{id:seed}) : menu('看行囊','inventory','grid'),target('待播灵田',empty));
}

// 与修为快捷键的启蒙条件一致。
const canOpenDao = g => g.isUnlocked?.('tech') !== false || g.tutorialStep >= 1 || g.player.cult >= 25 || g.player.realm >= 1;

function cookLesson(g) {
  const plot = g.lanternStory.plot;
  const drop = plot && !g.multiplayer?.connected && g.lootDrops?.find(d => d.layer === 'surface' &&
    !d.visualOnly && !d.settled && !d.collected && d.qty > 0 && d.harvest && cultivationUse(d.itemId) &&
    Math.hypot(d.x/TILE_SIZE-plot.tx-.5,d.y/TILE_SIZE-plot.ty-.5) <= 2);
  if (drop) {
    const point = location('地上的收成',Math.floor(drop.x/TILE_SIZE),Math.floor(drop.y/TILE_SIZE));
    return goal('把收成带回来','走近地上的收成拾取。行囊满了可先归仓，也可让门人来搬。',
      menu('整理行囊','inventory','warehouse'),point);
  }
  if (!canOpenDao(g)) {
    const next=fieldLesson(g,true);
    return { ...next, title:'启蒙 · 先播种三格', hint:next.hint+' 完成第一章就能调制。' };
  }
  const supply = [g.kitchen?.harvest?.last?.item,...crops].filter(id => id && g.inv?.[id] > 0);
  const crop = supply.find(id => {
    const cost = brewCost(g,id);
    return cost && Object.entries(cost).every(([item,n]) => g.inv[item] >= n);
  });
  if (!crop && !g.player.realm) {
    const next = fieldLesson(g);
    const id = supply[0] || 'rice';
    const need = brewCost(g,id)?.[id];
    const amount = need ? ' · '+ITEMS[id].name+' '+(g.inv[id]||0)+'/'+need : '';
    return { ...next, title:'再备些食材'+amount, hint:next.hint+' 也可换用其他灵植。' };
  }
  if (!crop) return goal('再备些食材','修为页的随身调制会列出用量。缺料可去灵市，或改走驿路。',menu('看配方','tech','dao'));
  if (!closeTo(g,camp(g)) && Object.entries(brewCost(g,crop)).some(([id,n]) => accessibleUnits(g,id)<n)) {
    return goal('回营取料','远处只能用随身物资。沿路标回营，仓里的收成也能入锅。',action('找营地','point'),camp(g));
  }
  return goal('调一份'+cultivationUse(crop).name,'打开修为页，在「随身调制」选'+ITEMS[crop].name+'，点「制一份」。',
    action('去调制','menu',{name:'tech',tab:'dao',crop}));
}

export function lanternGoal(g) {
  const st = g.lanternStory;
  const phase = lanternPhase(g);
  if (phase === 0) {
    const c = g.starterCrates.find(c => !c.opened && validCoord(c.tx) && validCoord(c.ty));
    return goal('循声找旧箱','用 '+(g.getMoveKeysSummary?.() || 'WASD')+' 沿金标走，靠近按 '+interact(g)+' 拆箱。也可以先播种。',action('指路','point'),
      location('旧箱',c.tx,c.ty));
  }
  if (phase === 1) return goal('谁在敲碗？','有个孩子在问路。打开来信，决定怎么回话。',action('回话','book'));
  if (phase === 2 && st.route === 'hearth') return hasCrop(g) ? cookLesson(g) : fieldLesson(g);
  if (phase === 2) {
    const ferry = frontierBearing(g,'ferry');
    return closeTo(g,ferry)
      ? goal('桥下有字','只读桥下的字，不用交材料复建。',action('读刻字','book'),ferry)
      : goal('去青石驿接人','沿金标往西南，从桥上过河。靠近驿站后读桥下的字。',action('找驿站','point'),ferry);
  }
  if (phase === 3) return closeTo(g,camp(g))
    ? goal('给渡云关回信','回到山门了。照着旧约，敲碗三声。',action('敲碗','book'),camp(g))
    : goal('把消息带回山门','沿金标回到最初的落脚处，再给渡云关回信。',action('找营地','point'),camp(g));
  if (phase === 5) return goal('后记 · 桥头的两盏灯','青石驿接入了总仓。阿满又托人捎来一张纸。',action('读后记','book'));
  const ferry = frontierLocations(g,camp(g)).find(p => p.id === 'ferry');
  if (ferry && !ferry.done)
    return goal('可选 · 重开青石驿','行囊带上'+ferry.price+'，在驿站按 '+interact(g)+' 复建，解锁后记。',action('找驿站','point'),frontierBearing(g,'ferry'));
  return goal('留灯人 · 卷终','回信已收进札记。还可以翻阅这一路的旧信。',action('看落款','book'));
}

function chapters(g) {
  const s = g.lanternStory;
  const farmer = s.route === 'hearth';
  const who = g.kitchen?.harvest?.last?.name;
  const home = g.sectName || '山门';
  const start = {
    crashlanded:'坠舱的铜皮还烫着。风一吹，碎瓷片在舱壁上敲了两短一长。',
    lost_tribe:'翻过最后一道山梁，旧宗带出来的那摞碗又响了。明明裹了三层布。',
    naked_brutality:'行囊里只剩几粒米。你把米倒进手心，却听见瓷碗轻轻响了三声。',
    rich_explorer:'你按住了剑。那三声脆响是从地下传来的。',
  }[g.openingConfig?.scenario] || '草根底下埋着半只青瓷碗。指尖一碰，碗沿的铜线就暖了起来。';
  const served = s.dish ? cultivationUse(s.dish).name : '热汤';
  return [
    { title:'碗底的留音', speaker:'云渺', seal:'旧世留音', face:'taixu_fairy',
      scene:start,
      line:'“旧世已灭，替后来的人，留一盏灯。”',
      tail:'留音到这里本该停了。静了片刻，另一个声音小声地问，“还有人听着吗？”' },
    { title:'山下有人', speaker:'秦镇山', seal:'渡云关来讯', face:'pass_veteran',
      scene:'半只青瓷碗响了两短一长。你试着回敲一下，那头顿时乱了套。“阿满，把碗还给我。”',
      line:'“掌门？我是渡云关的老秦。山雾一起，路牌就看不清了。孩子们正跟着我往你那儿走。”',
      tail:'阿满又凑了上来。“那边有饭吃吗？我们走错了两回，爷爷说，这回得等人应门。”' },
    { title:farmer?'多煮一碗':'桥下的刻字', speaker:'秦镇山', seal:farmer?'灶边的约定':'驿路上的约定', face:'pass_veteran',
      scene:farmer ? '你告诉阿满，过了河就有热的。那边响起一阵掰着指头数人的声音。' :
        '你让孩子们待在原地。老秦隔着风，一段一段地报着路。',
      line:farmer ? '“阿满说算上我一共七个。又数了一遍，说是八个。她叫你给掌勺的也盛一碗。”' :
        '“往西南走，过桥找青石驿。旧时渡口怕人走散，在桥下刻了个应门的法子。”',
      tail:farmer && who ? who+'把新收的庄稼送进了仓。你把碗上的灰一点点擦干净。' :
        farmer?'碗沿背面刻着几个小字。“有人在家，两短一长。”':'桥上的灯坏了许多年。好在，桥还在。' },
    { title:'两短一长', speaker:'云渺', seal:'补全的留音', face:'taixu_fairy',
      scene:farmer?'一份'+served+'备好了。热气漫过碗沿，铜线里又传来了云渺的声音。':
        '桥下的字还在。“两短一长，家中有人。”字底下有一排歪歪扭扭的名字，最后一个是阿满。',
      line:'“当年，山里的人拿碗当铃。短短两声问路，最后一声敲得长些，让摸黑的人听清方向。”',
      tail:'山门是这条线的另一头。回到营地，替他们应一声。' },
    { title:'灯下的落款', speaker:'秦镇山', seal:'回信', face:'pass_veteran',
      scene:'山下应了三声。然后是第四声、第五声。阿满把碗传给了身后的每一个人。',
      line:farmer?'“阿满说，从没见过谁家的'+served+'，隔着一座山就能闻见。她还叫我问，掌勺的吃了没？”':
        '“我听见了。小的那个连夜学会写自己的名字，偏要在桥下也给你留个位置。”',
      tail:'老秦翻开驿簿，在「今日可宿」底下添了一行。'+home+'，有人应门。' },
    { title:'桥头的两盏灯', speaker:'秦镇山', seal:'青石驿捎来的信', face:'pass_veteran',
      scene:'修好驿站后，第一件从青石驿送回山门的东西，是张叠了四折的纸。上面画着一座桥，桥两头各有一盏灯。',
      line:'“阿满问，既然一盏灯就照得见桥，干吗还要第二盏？我叫她站到河对岸去看看。”',
      tail:'纸背上有两行小字。一行写着「去'+home+'」，另一行朝着相反的方向。把纸倒过来，才读得出那三个字。回家去。' },
  ];
}

function respond(ui, action, extra={}) {
  const g = ui.game;
  const result = dispatchNetCommand(g,'lantern:respond',{ action, phase:lanternPhase(g), ...extra });
  if (!result.ok) g.toast?.(result.reason === 'too_far' ? '走近路标，再试一次。' : '请回到地表后再读信。','warn');
  return result;
}
const hasSequel=g=>g.lanternStory?.sent && g.gateStory?.step>0;
function takeStep(ui,first=false) {
  const g = ui.game;
  const { button,point } = !first && hasSequel(g)?gateGoal(g):lanternGoal(g);
  if (button.type === 'book') {
    ui.openModal('lantern',first?'first':null);
    return;
  }
  if (!g.lanternStory.tracking || g.trailJournal?.page !== 'main' || g.lanternStory.first!==first) {
    if (!respond(ui,'track',{enabled:true,first}).ok) return;
  }
  if (ui.currentModal === 'lantern') ui.closeModal();
  if (point) g._trailBearing=point;
  if (button.type === 'equip') {
    const i=g.backpackSlots?.slice(0,10).findIndex(s=>s?.id===button.id) ?? -1;
    if (i<0) ui.openModal('inventory','grid');
    else g.selectHotbar(i);
  }
  if (button.type === 'menu') {
    if (button.crop) ui._infusionCrop=button.crop;
    ui.openModal(button.name,button.tab,{bypassLock:button.tab === 'dao' && canOpenDao(g)});
  }
  if (button.type === 'point') g.toast?.('沿金色路标前往'+point.name+'。用 '+(g.getMoveKeysSummary?.() || 'WASD')+' 移动。','info');
  ui._renderQuestBox();
}

// 故事与启蒙、随行札记共用一处。收起故事时把原来的目标交还给任务栏。
export function renderLanternRibbon(ui,title,box,skip) {
  const g=ui.game;
  const st=g.lanternStory;
  const actions=skip?.parentElement;
  if (!st || !actions || !title || !g.worlds?.surface) return false;
  let link=actions.querySelector('.lantern-link');
  if (!link) {
    link=document.createElement('button');
    link.type='button';
    link.className='lantern-link';
    link.onclick=()=>{
      if (!box._lanternSig) { ui.openModal('lantern');return; }
      respond(ui,'track',{enabled:false});
      ui._renderQuestBox();
    };
    actions.prepend(link);
  }
  const visible=g.activeLayer==='surface';
  const phase=lanternPhase(g);
  const sequel=hasSequel(g);
  const first=sequel && st.first && phase===4;
  const bookName=sequel?(g.gateStory.step===LAST_LEAF?'旧信':gateVolume(g.gateStory.step).name):
    phase===5?'驿站后记':phase===4?'山门之外':'留灯人';
  const tracking=visible && st.tracking && (!g.trailJournal?.page || g.trailJournal.page==='main');
  const name=tracking?(g.tutorialDone?'随行札记':'看启蒙'):bookName;
  if (link.textContent!==name) link.textContent=name;
  link.classList.toggle('hidden',!visible);
  link.title=tracking?'暂时收起故事，查看原有目标':'翻开渡云关来信';
  if (!tracking) {
    if (box._lanternSig) {
      box._lanternSig='';
      box._tutorialSig='';
      box._trailSig='';
      g._trailBearing=null;
    }
    return false;
  }
  skip.classList.add('hidden');
  const row=sequel && !first?gateGoal(g):lanternGoal(g);
  const quote=row.quote||['“替后来的人，留一盏灯。”','“我们走错了两回。”',
    st.route==='road'?'“桥下还留着字。”':'“给掌勺的也盛一碗。”',
    '“两短一长，家中有人。”','“山下也听得见。”','“干吗还要第二盏？”'][phase];
  g._trailBearing=row.point;
  const signature=[phase,first,row.heading,row.title,row.hint,row.button.label,quote].join('|');
  if (box._lanternSig===signature) return true;
  box._lanternSig=signature;
  title.textContent=row.heading||'留灯人 · '+phaseNames[phase]+(phase<5?' '+(phase+1)+'/5':'');
  const esc=x=>ui._esc(x);
  const reading=row.button.type==='book';
  box.innerHTML='<div class="lantern-ribbon"><div class="lantern-quote">'+quote+'</div>'+
    '<strong>'+esc(row.title)+'</strong><div class="qr-hint">'+esc(row.hint)+'</div>'+
    '<div class="trail-tools"><button type="button" data-current>'+esc(row.button.label)+'</button>'+
    (reading?'':'<button type="button" data-letter>'+(phase===0?'听留音':'看信')+'</button>')+'</div></div>';
  box.onclick=e=>{
    const b=e.target.closest('button');
    if (!b || !box.contains(b)) return;
    if (b.hasAttribute('data-current')) takeStep(ui,first);
    else ui.openModal('lantern',first?'first':null);
  };
  return true;
}

export function renderLanternBook(ui,root,portrait,title) {
  const g=ui.game;
  if (hasSequel(g) && ui.currentTab!=='first' && !Number.isInteger(ui.currentTab)) {
    if (title) title.textContent='渡云关来信';
    return renderGateBook(ui,root,portrait,enabled=>respond(ui,'track',{enabled}),()=>takeStep(ui));
  }
  const s=g.lanternStory;
  const phase=lanternPhase(g);
  const i=Number.isInteger(ui.currentTab) && ui.currentTab>=0 && ui.currentTab<=phase ? ui.currentTab : phase;
  const pages=chapters(g);
  const page=pages[i];
  const row=lanternGoal(g);
  const esc=x=>ui._esc(x);
  const button=(id,text,sub='')=>'<button type="button" data-letter-action="'+id+'">'+esc(text)+
    (sub?'<small>'+esc(sub)+'</small>':'')+'</button>';
  let controls='';
  if (i!==phase) controls=button('latest','回到当前来信');
  else if (phase===1) controls=button('hearth','“给你们留一碗热的。”','学耕作、收获和调制')+
    button('road','“别动，我去驿站接你们。”','沿路标探索青石驿');
  else if (phase===3 && closeTo(g,camp(g))) {
    controls='<div class="lantern-notes" role="status">敲碗　'+(ui._lanternMiss?'敲错了。从头再试。':
      ['轻叩两次，再让余音响起来。','短　·　待续','短　·　短　·　待续'][s.rhythm])+'</div>'+
      button('short','短叩')+button('long','长鸣');
  } else {
    if (phase>=4) controls+=button('continue',hasSequel(g)?'返回后续卷册':'续读 · 山门之外');
    if (phase===2 && s.route==='road' && closeTo(g,frontierBearing(g,'ferry')))
      controls=button('read','俯身读刻字');
    else if (row.button.type!=='book') controls+=button('step',row.button.label);
    if (phase===2) controls+=s.route==='road'?button('hearth','改为备饭'):button('road','改走驿路');
    if (phase>=4) controls+=button('finish','收信归卷');
  }
  const nav=pages.slice(0,phase+1).map((p,n)=>'<button type="button" data-leaf="'+n+'" aria-current="'+(i===n?'step':'false')+
    '"><span>0'+(n+1)+'</span>'+phaseNames[n]+'</button>').join('');
  const tracked=s.tracking && (!g.trailJournal?.page || g.trailJournal.page==='main');
  const advice=phase===1?'回信前，还能改走另一条路。':row.hint;
  root.innerHTML='<article class="lantern-book"><header><span>渡云关来信　/　卷一</span>'+
    '<nav aria-label="已经收到的书信">'+nav+'</nav></header>'+
    '<section><figure><img alt="" src="'+esc(portrait(page.face))+'"><figcaption>'+page.speaker+'<small>'+page.seal+'</small></figcaption></figure>'+
    '<div class="lantern-lines"><h3>'+page.title+'</h3><p>'+esc(page.scene)+'</p><blockquote>'+esc(page.line)+'</blockquote><p>'+esc(page.tail)+'</p></div></section>'+
    '<footer>'+(i===phase?'<div class="lantern-next"><b>'+esc(phase===1?'你怎么回答阿满？':row.title)+'</b><span>'+esc(advice)+'</span></div>':'')+
    '<div class="lantern-buttons">'+controls+'</div></footer>'+
    '<div class="lantern-foot"><span>来信随个人存档保留</span>'+
    (phase<4?button('track',tracked?'暂不跟随':'跟随故事'):'')+'</div></article>';
  const redraw=()=>{ ui._renderQuestBox(); ui.renderModal(); };
  root.querySelector('.lantern-book').onclick=e=>{
    const b=e.target.closest('button');
    if (!b || ui.currentModal!=='lantern' || !root.contains(b)) return;
    if (g.lanternStory!==s || lanternPhase(g)!==phase) { ui.currentTab=null;redraw();return; }
    ui._lanternMiss=false;
    if (b.hasAttribute('data-leaf')) { ui.currentTab=Number(b.dataset.leaf);redraw();return; }
    const a=b.dataset.letterAction;
    ui.currentTab=null;
    if (a==='latest') { ui.currentTab=phase;redraw();return; }
    if (a==='continue') {
      if (!hasSequel(g) && !turnGatePage(g,'begin').ok) { g.toast?.('请回到地表再接信。','warn');return; }
      redraw();return;
    }
    if (a==='step') { takeStep(ui,hasSequel(g));return; }
    if (a==='track' || a==='finish') {
      if (respond(ui,'track',{ enabled:a==='track' && !tracked }).ok) ui.closeModal();
      ui._renderQuestBox();
      return;
    }
    const result=respond(ui,a,{phase,beat:s.rhythm});
    if (result.ok) {
      ui._lanternMiss=!!result.missed;
      g.audio?.play?.(a==='long'?'gong':'click');
    }
    redraw();
  };
}
