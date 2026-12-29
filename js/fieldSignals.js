import { skyKey } from './fieldDials.js';

// 入袋账只订阅已结算的拾取，绝不在渲染、重绘或超时时修改物资。
// 随本次世界的短时特效一起释放，不向存档和同伴状态写入界面计时器。
const ribbons = new WeakMap();
const receiptLimit = 4;
const receiptTime = 2.25;

function ribbonsFor(game) {
  const token = game.floats || game;
  let state = ribbons.get(token);
  if (!state) {
    state = { rows: [], dirty: false, layer: game.activeLayer };
    ribbons.set(token, state);
  }
  if (state.layer !== game.activeLayer) {
    state.layer = game.activeLayer;
    state.rows.length = 0;
    state.dirty = true;
  }
  return state;
}

export function receiveNotice(game, drop, qty, name) {
  if (!drop?.itemId || drop.visualOnly || !Number.isSafeInteger(qty) || qty <= 0) return;
  const st = ribbonsFor(game);
  const quality = drop.harvest?.quality || drop.quality || '';
  const item = drop.itemId;
  const row = st.rows.find(r => r.item === item && r.quality === quality);
  if (row) {
    row.qty += qty;
    row.life = receiptTime;
  } else {
    st.rows.push({ item, name: name || item, qty, quality, rarity: drop.rarity, life: receiptTime });
    // 只有前四行计时；短促的整箱掉落可依次看清。限制极端事件产生的滞后。
    if (st.rows.length > 16) st.rows.shift();
  }
  st.dirty = true;
}

export function stepReceipts(game, dt, root) {
  const st = ribbonsFor(game);
  for (let i = Math.min(st.rows.length, receiptLimit) - 1; i >= 0; --i) {
    const row = st.rows[i];
    const wasFading = row.life < 0.34;
    row.life -= dt;
    if (row.life <= 0) {
      st.rows.splice(i, 1);
      st.dirty = true;
    } else if (!wasFading && row.life < 0.34) st.dirty = true;
  }
  if (!root || (!st.dirty && root._receiptState === st)) return st.rows;
  root._receiptState = st;
  st.dirty = false;
  const shown = st.rows.slice(0, receiptLimit);
  for (const node of [...root.children]) {
    if (!shown.some(row => node === row.node)) node.remove();
  }
  for (const row of shown) {
    if (!row.node) {
      const li = document.createElement('li');
      const icon = document.createElement('img');
      icon.alt = '';
      const url = game.sprites?.getItemDataUrl?.(row.item);
      if (url) icon.src = url;
      else icon.hidden = true;
      const label = document.createElement('span');
      const mark = row.quality === 'gold' ? '金品 ' : row.quality === 'silver' ? '银品 ' : '';
      label.textContent = mark + row.name;
      const qty = document.createElement('b');
      li.append(icon, label, qty);
      li.classList.toggle('precious', !!mark || ['legendary', 'epic'].includes(row.rarity));
      row.node = li;
      root.appendChild(li);
    }
    row.node.lastElementChild.textContent = '+' + row.qty;
    row.node.classList.toggle('receding', row.life < 0.34);
  }
  return st.rows;
}

// 连续伤害仅在同一着力点、同一伤害表现的短窗口内相加。
// 对话、破招与警示原样保留，短时重复的同一条只显示一次。
export function queueFieldText(game, x, y, text, color) {
  if (!text || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const list = game.floats;
  const label = String(text);
  const match = /^(暴击\s*)?-(\d+)(!)?$/.exec(label);
  const crit = !!match?.[1];
  const life = match ? (crit ? 1.04 : 0.83) : 1.32;
  for (let i = list.length - 1; i >= 0; --i) {
    const old = list[i];
    if (!old || old.layer !== game.activeLayer || old.color !== color) continue;
    if (Math.abs(old.x - x) > 3 || Math.abs(old.sourceY - y) > 3) continue;
    if (match && old.damage != null && old.crit === crit && old.life > life - 0.17) {
      old.damage += Number(match[2]);
      old.text = crit ? '暴击 -' + old.damage + '!' : '-' + old.damage;
      old.life = life;
      old.y = y;
      return;
    }
    if (!match && old.text === label && old.life > life - 0.46) return;
  }
  list.push({ x, y, sourceY: y, text: label, color, life, layer: game.activeLayer,
    crit, damage: match ? Number(match[2]) : null });
  if (list.length > 96) list.splice(0, list.length - 96);
}

// 在最终屏幕上按实际字宽避让。绑定到地形使用的同一相机变换，缩放不改变字号。
export function drawFieldText(ctx, game, renderer, width, height, clean) {
  const list = game.floats;
  if (!list?.length) return;
  const scale = renderer._frameEff;
  const dpr = renderer._dpr || 1;
  const slots = [];
  const fontScale = Math.min(1.5, Math.max(0.85, (game.a11y?.fontScale || 100) / 100));
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(16,25,32,0.85)';
  ctx.lineWidth = 3;
  for (let i = list.length - 1; i >= 0 && slots.length < 28; i--) {
    const f = list[i];
    if (f.layer != null && f.layer !== game.activeLayer) continue;
    const x0 = Math.round((f.x * scale + renderer._frameWorldTx) / dpr);
    const y0 = Math.round((f.y * scale + renderer._frameWorldTy) / dpr) - 17;
    if (x0 < -8 || x0 > width + 8 || y0 < -6 || y0 > height + 10) continue;
    const label = clean(f.text);
    if (!label) continue;
    const size = Math.round((f.crit ? 20 : f.damage != null ? 16 : 14) * fontScale);
    ctx.font = 'bold ' + size + 'px "Microsoft YaHei", sans-serif';
    const w = Math.ceil(Math.min(width - 36, ctx.measureText(label).width)) + 8;
    const x = Math.round(Math.min(width - w / 2 - 6, Math.max(w / 2 + 6, x0)));
    const h = size + 5;
    let y = y0;
    for (const occupied of slots) {
      if (Math.abs(occupied.x - x) * 2 >= w + occupied.w) continue;
      if (Math.abs(occupied.y - y) * 2 < h + occupied.h) y = occupied.y - Math.ceil((occupied.h + h) / 2);
    }
    if (y < h / 2 || y0 - y > 110) continue;
    let at = slots.length;
    while (at && slots[at - 1].y < y) --at;
    slots.splice(at, 0, { x, y, w, h });
    ctx.globalAlpha = Math.min(1, Math.max(0, f.life / 0.26));
    ctx.strokeText(label, x, y, w);
    ctx.fillStyle = f.color || '#faf4df';
    ctx.fillText(label, x, y, w);
  }
  ctx.restore();
}

// 复用原有控件和事件，快捷键、引导高亮、突破与手柄焦点保持同一个目标。
export function mountFieldHud(ui) {
  const left = document.getElementById('topLeftHud');
  const dock = document.getElementById('vitalBars');
  const clock = document.getElementById('clockPlaque');
  if (!left || !dock || !clock || ui.fieldPortrait) return;
  left.prepend(dock);
  const meals = document.createElement('div');
  meals.className = 'field-meals';
  meals.hidden = true;
  meals.setAttribute('aria-label','应急干粮');
  dock.after(meals);
  ui.fieldMeals = meals;
  dock.classList.add('field-vitals');
  const face = document.createElement('button');
  face.type = 'button';
  face.className = 'field-face';
  const img = document.createElement('img');
  img.draggable = false;
  img.alt = '';
  face.appendChild(img);
  face.addEventListener('click', () => {
    if (ui.game.running && !ui.game.activeEvent) ui.openModal('profile', null, { bypassLock: true });
  });
  ui.fieldPortrait = img;
  dock.prepend(face);
  for (const kind of ['Hp','Hunger','Sanity','Qi']) {
    const tube = document.getElementById('tube' + kind);
    if (!tube) continue;
    const pic = document.createElement('img');
    pic.src = ui.game.sprites.getItemDataUrl('vital_' + kind.toLowerCase());
    pic.alt = '';
    pic.draggable = false;
    tube.querySelector('.vtube-icon')?.replaceWith(pic);
    tube.setAttribute('role','meter');
  }
  const sky = document.createElement('img');
  sky.draggable = false;
  sky.alt = '';
  sky.className = 'field-dial';
  clock.prepend(sky);
  ui.fieldDial = sky;
}

// 从落点和存档恢复时也显示，不依赖“刚好穿过 25”这个时刻。
function refreshRations(ui) {
  const g=ui.game, el=ui.fieldMeals;
  if (!el) return;
  const rows=g.fieldMeals?.();
  if (!rows) {
    if (!el.hidden) el.hidden=true;
    return;
  }
  el.hidden=false;
  const starving=g.player.hunger<=0;
  const key=[starving,...rows.map(r=>r.id+'/'+r.qty+'/'+r.gain)].join('|');
  if (el.dataset.meals===key) return;
  el.dataset.meals=key;
  el.classList.toggle('starving',starving);
  const alert=document.createElement('strong');
  alert.textContent=starving?'挨饿掉血':'腹饥';
  el.replaceChildren(alert);
  for (const {id,qty,gain} of rows) {
    const button=document.createElement('button');
    button.type='button';
    button.dataset.meal=id;
    const img=document.createElement('img');
    img.alt='';
    img.src=g.sprites.getItemDataUrl(id);
    img.draggable=false;
    const name={ration:'罐头',spirit_meal:'仙膳',rice:'灵稻'}[id];
    button.title='吃一份'+name+' · 饱食 +'+gain+' · 可用 '+qty;
    button.setAttribute('aria-label',button.title);
    button.append(img,'+'+gain);
    // 闭包固定一份食物。仓库变动时不得悄悄换成另一道菜。
    button.addEventListener('click',()=>g.eatFieldMeal(id));
    el.append(button);
  }
  if (!rows.length) {
    const open=document.createElement('button');
    open.type='button';
    open.textContent='查行囊与仓库';
    open.addEventListener('click',()=>ui.openModal('inventory','grid'));
    el.append(open);
  }
}

export function refreshFieldHud(ui, realm, atPeak) {
  const img = ui.fieldPortrait;
  if (!img) return;
  const g = ui.game, p = g.player;
  refreshRations(ui);
  const sky = ui.fieldDial;
  const key = skyKey(g);
  if (sky.dataset.phase !== key) {
    sky.dataset.phase = key;
    sky.src = g.sprites.getItemDataUrl('dial_' + key);
  }
  const pct = atPeak ? 100 : Math.max(0, Math.min(100, (p.cult || 0) / Math.max(1, realm.reqCult) * 100));
  const face = img.parentElement;
  const portrait = ui._getPortraitUrlForDir(p, 'south');
  if (portrait && img._art !== portrait) {
    img._art = portrait;
    img.src = portrait;
  }
  const title = (p.name || g.playerName || '掌门') + ' · ' + (atPeak ? realm.name : '修为 ' + Math.floor(pct) + '%') + ' · 查看人物';
  if (face.title !== title) {
    face.title = title;
    face.setAttribute('aria-label', title);
  }
  face.style.setProperty('--progress', pct.toFixed(1) + '%');
  face.classList.toggle('in-peril', p.hp < p.maxHp * .3);
}

// 战斗中只保留一行提示位。普通提示不顶掉警报，短时间的同文消息只计一次时间。
const dispatches=new WeakMap();
export function showFieldMessage(ui, box, message, kind='') {
  if (!message || !box) return;
  let st=dispatches.get(ui);
  if (!st || st.source!==ui._logBuffer || st.box!==box) {
    if(st)clearTimeout(st.timer);
    st={source:ui._logBuffer,box,active:null,pending:[],timer:null};
    dispatches.set(ui,st);
    box.replaceChildren();
    box.setAttribute('role','status');
    box.setAttribute('aria-live','polite');
    box.setAttribute('aria-atomic','true');
  }
  const archive=note=>{
    if(!note||!ui.game?.running||!st.source||ui._logBuffer!==st.source)return;
    if(!st.source.slice(0,4).some(e=>e.msg===note.msg&&e.day===ui.game.day))ui.addLogEntry?.(note.msg,note.kind);
  };
  const modal=box.classList.contains('modal-active');
  const action={msg:message,kind,count:1,born:Date.now(),modal};
  function pump() {
    clearTimeout(st.timer);
    if(st.source!==ui._logBuffer||dispatches.get(ui)!==st)return;
    while(st.pending.length){
      const next=st.pending.shift();
      if(Date.now()-next.born>5500 || next.modal!==box.classList.contains('modal-active')){
        archive(next);continue;
      }
      st.active=next;
      const node=document.createElement('div'),label=document.createElement('span');
      node.className='toast signal-ribbon '+next.kind;
      label.textContent=next.msg;
      node.appendChild(label);
      next.badge=document.createElement('b');
      if(next.count>1)next.badge.textContent='×'+next.count;
      node.appendChild(next.badge);
      box.replaceChildren(node);
      const time=Math.max(next.kind==='warn'?2400:1760,Math.min(4600,880+next.msg.length*60));
      st.timer=setTimeout(()=>{
        node.classList.add('signal-out');
        st.timer=setTimeout(()=>{node.remove();st.active=null;pump();},160);
      },time);
      return;
    }
    st.active=null;
    box.replaceChildren();
  }
  if(st.active&&st.active.modal!==modal){
    archive(st.active);
    st.pending.forEach(archive);
    st.active=null;st.pending=[];
  }
  const merge=st.active?.msg===message?st.active:st.pending.find(entry=>entry.msg===message);
  if(merge){
    merge.count+=1;
    if(merge.badge)merge.badge.textContent='×'+merge.count;
    return;
  }
  if(kind==='warn'){
    st.pending.unshift(action);
    if(st.active&&st.active.kind!=='warn'){
      archive(st.active);
      st.active=null;
    }
  }else st.pending.push(action);
  while(st.pending.length>3){
    const i=st.pending.findIndex(entry=>entry.kind!=='warn');
    archive(st.pending.splice(Math.max(i,0),1)[0]);
  }
  if(!st.active)pump();
}
export function clearFieldMessages(ui) {
  const st=dispatches.get(ui);
  if(!st)return;
  clearTimeout(st.timer);
  st.box.replaceChildren();
  dispatches.delete(ui);
}
