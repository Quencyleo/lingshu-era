// 常住人物的发冠、体格和衣料固定。眉眼等细节由世界种子和人物编号派生。
import { TILE_SIZE } from './config.js';
import { attachTownCounter } from './townFavors.js';
import { isTileBlocked, getTile } from './world.js';
import { angleToCardinalDir, triggerStrike } from './combatAnim.js';
import { ensureEntityAppearance, setEntityAppearanceField } from './characterAppearance.js';

// 每城依次为执事、两名街坊、巡卫。执事沿用聚落表中的名称与服务。
const locals = {
  qingyun_town: [
    { gender: 'M', age: 66, hair: 'scholar_cap', hairCol: 'silver', body: 'grand_robe', face: 'round', eye: 'crescent', feat: 'sage_whiskers', outfit: 'scholar_gown' },
    { name: '蜂娘·阿棠', gender: 'F', hair: 'twin_buns', hairCol: 'chestnut', body: 'petite', face: 'heart', eye: 'lotus', outfit: 'farmer_linen', feat: 'freckles',
      day: '看见花上的蜂了么？我追着它们，才在井东边安下第一个蜂箱。', night: '蜂群归巢了。明早要是起雾，你可别把露水当蜜。' },
    { name: '酒博士·徐禾', gender: 'M', hair: 'bamboo_hat', hairCol: 'ink', body: 'stocky', face: 'pear', brow: 'brush', outfit: 'merchant_gold', feat: 'split_beard',
      day: '灵稻别都卖了。两碗米能助人引气，余下的我才肯收去酿酒。', night: '井北那家灯还亮着。说好只温一壶，老林又去添炭了。' },
    { name: '巡卫·杜桥', gender: 'M', body: 'burly', hair: 'iron_helm', outfit: 'guard_brig', feat: 'stubble', weapon: 'spear' },
    { name: '弓手·阿荻', gender: 'F', body: 'slim', hair: 'ribbon_pony', outfit: 'ranger_cloak', weapon: 'bow' },
    { name: '剑士·孟双', gender: 'M', body: 'balanced', hair: 'ronin_bun', outfit: 'sword_white', feat: 'cheek_scar' },
  ],
  ironforge_city: [
    { gender: 'M', age: 51, hair: 'artisan_goggles', hairCol: 'ash', body: 'giant_ursine', face: 'broad', skin: 'copper', brow: 'heroic', feat: 'full_beard', outfit: 'smith_apron' },
    { name: '铆工·连枝', gender: 'F', lineage: 'jiou', hair: 'cyber_braid', body: 'mech_chassis', outfit: 'cyber_vest', feat: 'cyber_line',
      day: '我把手掌换成了铜的。试炉温时，师父再也不抢我的火钳了。', night: '听见库房那一声轻响了吗？又有一批零件沿着传送带入库。' },
    { name: '炉匠·石小满', gender: 'M', hair: 'monk_headband', body: 'balanced', skin: 'bronze', outfit: 'alchemy_red', feat: 'round_glasses',
      day: '玉米和葵花也能炼机械灵油。别笑，昨夜那台装配机就是吃它醒的。', night: '白天天光太亮，瞧不清钢色。入夜才是我开炉的好时候。' },
    { name: '槊卫·常青', gender: 'F', hair: 'high_ponytail', body: 'agile_beast', outfit: 'iron_lamellar', weapon: 'spear' },
    { name: '卫长·晏平', gender: 'M', hair: 'iron_helm', body: 'giant_ursine', outfit: 'crimson_armor', feat: 'goatee' },
    { name: '巡卫·罗钧', gender: 'M', hair: 'cropped_neat', body: 'burly', outfit: 'guard_brig', feat: 'eyepatch' },
    { name: '弩卫·小霁', gender: 'F', hair: 'asym_short', body: 'slim', outfit: 'cyber_vest', feat: 'spirit_monocle', weapon: 'crossbow' },
  ],
  herb_valley: [
    { gender: 'F', age: 62, hair: 'jade_hairpin', hairCol: 'snow', body: 'slim', brow: 'willow', eye: 'gentle', feat: 'jade_earrings', outfit: 'healer_jade' },
    { name: '采药人·辛夷', gender: 'F', hair: 'herbal_kerchief', hairCol: 'ink', body: 'balanced', outfit: 'celadon_hanfu',
      day: '灵芝配上纯化灵石，炼气的根基才稳。急着上山的人最容易漏了脚边那一丛。', night: '温泉水凉得慢。赶了这么远的路，去泡一会儿再走吧。' },
    { name: '药师·沉香', gender: 'M', lineage: 'fox_yaoxiu', hair: 'long_flowing', hairCol: 'auburn', body: 'slim', outfit: 'noble_purple', feat: 'tear_mole',
      day: '我替人熬花果露，大家都爱甜。轮到我自己，倒喜欢茶叶的苦味。', night: '你看泉边的雾。天一黑，我的尾巴就沾上水珠，怎么也甩不干。' },
    { name: '谷卫·云岫', gender: 'F', hair: 'cloud_updo', body: 'willowy', face: 'long', eye: 'starlit', outfit: 'sword_white', feat: 'rouge' },
    { name: '谷卫·辛夔', gender: 'M', hair: 'sage_topbun', body: 'grand_robe', outfit: 'ranger_cloak', feat: 'goatee', weapon: 'bow' },
  ],
  frost_citadel: [
    { gender: 'M', age: 41, hair: 'sword_crown', hairCol: 'raven', body: 'burly', face: 'square', brow: 'scarred', eye: 'martial', feat: 'cheek_scar', outfit: 'frost_fur', weapon: 'sword' },
    { name: '猎户·白栎', gender: 'M', lineage: 'tiger_yaoxiu', hair: 'wild_martial', hairCol: 'snow', body: 'giant_ursine', outfit: 'ranger_cloak', weapon: 'bow',
      day: '雪上小蹄印，前轻后重，多半是刚停住的羊。把干草留好，凑齐一对再回程。', night: '先是树梢一抖，才听见巨猿落地的声音。别在石崖下过夜。' },
    { name: '织户·乌兰', gender: 'F', hair: 'frost_braids', hairCol: 'walnut', body: 'balanced', face: 'diamond', eye: 'wry', brow: 'slope', outfit: 'frost_fur', feat: 'silver_rings',
      day: '城上穿的雪裘，一半是我缝的。给你捎句话，兽皮也能缝储物袋。', night: '风一停，城头反倒冷。等天亮得给北门那班人再添两层衬里。' },
    { name: '哨骑·钟黎', gender: 'F', hair: 'plume_crown', body: 'slim', outfit: 'crimson_armor', weapon: 'spear' },
    { name: '雪卫·杭松', gender: 'M', hair: 'iron_helm', body: 'burly', outfit: 'guard_brig', feat: 'war_paint' },
    { name: '弓手·耿霜', gender: 'M', hair: 'star_cowl', hairCol: 'ash', body: 'agile_beast', brow: 'crest', eye: 'martial', outfit: 'night_garb', feat: 'eyepatch', weapon: 'bow' },
    { name: '雪卫·东山', gender: 'M', lineage: 'juxiong', hair: 'cropped_neat', body: 'giant_ursine', outfit: 'iron_lamellar', feat: 'stubble' },
  ],
  ember_port: [
    { gender: 'M', age: 44, hair: 'noble_coronet', hairCol: 'ink', body: 'grand_robe', face: 'round', eye: 'phoenix', feat: 'goatee', outfit: 'merchant_gold' },
    { name: '舵师·辛潮', gender: 'F', lineage: 'dragon_born', hair: 'side_braid', hairCol: 'frost', body: 'strongback', eye: 'lynx', brow: 'wing', feat: 'cloud_tattoo', outfit: 'harbor_coat',
      day: '一条水线一条星路。亲手下过龙骨才知道，造星舟也得先有船坞。', night: '看右舷那颗星。它从海面升起来，我就知道返航的船要靠岸了。' },
    { name: '验货人·贺三', gender: 'M', hair: 'fluffy_wave', hairCol: 'flax', body: 'petite', outfit: 'desert_wrap', feat: 'round_glasses',
      day: '仓里放得下，身上未必带得走。出了城再翻口袋就迟喽。', night: '连夜交货的人最爱催秤。你先去听一会儿潮，验好我喊你。' },
    { name: '水卫·南漪', gender: 'F', hair: 'twin_tails', body: 'petite', outfit: 'guard_brig', weapon: 'bow' },
    { name: '巡卫·柯岳', gender: 'M', hair: 'monk_headband', body: 'burly', outfit: 'iron_lamellar', weapon: 'spear' },
    { name: '水卫·折玉', gender: 'F', lineage: 'lingyu', hair: 'dragon_circlet', body: 'slim', outfit: 'starship_gold' },
  ],
};

const guardLines = [
  ['西边我守着。若是带伤来的，去找广场上的执事。', '更鼓一过，连路旁的灯笼也像伏兵。'],
  ['你见过野外的古迹么？拾到的东西先装进行囊。', '夜行的人，记得先看退路。'],
  ['怪物近身别急着出剑，留一步闪避，等它露出破绽。', '我这班站到天明。远处有亮光也别急着追。'],
  ['有些妖兽看着温驯，惊了却会回头。别在它身边冲刺。', '门外的黑影若是突然消失了，可得当心身后。'],
];
const features = ['hair', 'hairCol', 'body', 'face', 'brow', 'eye', 'skin', 'feat', 'outfit'];

// 常住户随地形重建，复用旧的串行 ID。种子只取静态信息，姿势、坐标、步态不改变五官。
export function styleResident(npc, slot, world) {
  const profile = locals[npc.townId]?.[slot];
  if (!profile) return npc;
  attachTownCounter(npc,world);
  if (profile.name) npc.name = profile.name;
  npc.gender = profile.gender;
  npc.age = profile.age || 29;
  if (profile.weapon) npc.weapon = profile.weapon;
  npc.appearanceSeed = world.seed;
  if (!passable(world, npc.x, npc.y)) {
    for (const [ox, oy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
      const x = npc.x + ox * TILE_SIZE, y = npc.y + oy * TILE_SIZE;
      if (!passable(world, x, y)) continue;
      npc.x = npc.homeX = x;
      npc.y = npc.homeY = y;
      break;
    }
  }
  const app = ensureEntityAppearance(npc, { lineage: profile.lineage || 'human' });
  for (const field of features) if (profile[field]) setEntityAppearanceField(npc, field, profile[field]);
  if (!npc.isLeader) {
    const lines = guardLines[(slot - 3 + guardLines.length) % guardLines.length];
    npc.greeting = profile.day || lines[0];
    npc.nightGreeting = profile.night || lines[1];
  }
  npc.walkPhase = (app.seed % 19) / 19;
  return npc;
}

export function greetResident(npc, game) {
  const hour = game.timeOfDay ?? 10;
  const dx = game.player.x - npc.x, dy = game.player.y - npc.y;
  npc.facingDir = angleToCardinalDir(Math.atan2(dy, dx), npc.facingDir);
  npc.vx = npc.vy = 0;
  npc.greetTimer = 2.4;
  return (hour >= 19 || hour < 6) && npc.nightGreeting ? npc.nightGreeting : npc.greeting;
}

export function raiseGuardWeapon(npc, angle) {
  npc.vx = npc.vy = 0;
  npc.greetTimer = 0.38;
  npc.facingDir = angleToCardinalDir(angle, npc.facingDir);
  triggerStrike(npc, { angle, weaponType: npc.weapon === 'bow' || npc.weapon === 'crossbow' ? 'ranged' : 'magic' });
}

function passable(world, x, y) {
  const tx = Math.floor(x / TILE_SIZE), ty = Math.floor(y / TILE_SIZE);
  const tile = getTile(world, tx, ty, false);
  return tile && !tile.townAwning && !tile.building && !tile.buildingPartOf && !isTileBlocked(world, tx, ty, false, false, false);
}

export function walkResident(npc, world, dt) {
  npc.vx = npc.vy = 0;
  if (npc.greetTimer > 0) {
    npc.greetTimer = Math.max(0, npc.greetTimer - dt);
    return;
  }
  npc.wanderTimer = (npc.wanderTimer ?? 2) - dt;
  if (npc.wanderTimer <= 0) {
    npc.wanderTimer = 3 + Math.random() * 3;
    const reach = npc.isLeader ? 20 : (npc.isGuard ? 72 : 54);
    for (let i = 0; i < 4; i++) {
      const angle = Math.random() * Math.PI * 2;
      const x = npc.homeX + Math.cos(angle) * reach, y = npc.homeY + Math.sin(angle) * reach;
      if (passable(world, x, y)) { npc.targetX = x; npc.targetY = y; break; }
    }
  }
  if (!Number.isFinite(npc.targetX) || !Number.isFinite(npc.targetY)) return;
  const dx = npc.targetX - npc.x, dy = npc.targetY - npc.y, d = Math.hypot(dx, dy);
  if (d <= 2) return;
  const speed = Math.min(npc.isGuard ? 36 : 24, d / dt);
  const vx = dx * speed / d, vy = dy * speed / d;
  const x = npc.x + vx * dt, y = npc.y + vy * dt;
  if (!passable(world, x, y)) {
    npc.targetX = npc.targetY = null;
    npc.wanderTimer = 0.55;
    return;
  }
  npc.x = x; npc.y = y; npc.vx = vx; npc.vy = vy;
  npc.facingDir = angleToCardinalDir(Math.atan2(vy, vx), npc.facingDir);
}
