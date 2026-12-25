// 地心要塞 · 离屏像素画。图标按原尺寸单独绘制，机关共用底座与转轴。
import { FORTRESS_ITEMS, FORTRESS_BUILDINGS, FORTRESS_ENEMIES } from './fortressCatalog.js';

export const FORTRESS_ITEM_IDS = Object.freeze(Object.keys(FORTRESS_ITEMS));
export const FORTRESS_BUILDING_IDS = Object.freeze(Object.keys(FORTRESS_BUILDINGS));
export const FORTRESS_ENEMY_IDS = Object.freeze(Object.keys(FORTRESS_ENEMIES));

const INK = '#101321';
const RIM = '#251625';
const STEEL = '#50637d';
const SILVER = '#a8c5d5';
const BRONZE = '#a75b2b';
const GOLD = '#efaf48';
const SUN = '#fff2a0';
const JADE = '#47edce';
const MINT = '#dcfff0';

export function registerFortressSprites(sprites, helpers) {
  const { makeOutlinedSprite, px, pxLine, pxEllipse } = helpers;
  const mk16 = (outline, draw) => makeOutlinedSprite(16, 16, outline, draw);
  const mk32 = (outline, draw) => makeOutlinedSprite(32, 32, outline, draw);

  // 按像素中心逐行填充凸多边形，保留矿晶切面、犄角与甲片的硬边。
  function facet(ctx, color, points) {
    const ys = points.map(p => p[1]);
    const bottom = Math.max(...ys);
    for (let y = Math.min(...ys); y < bottom; y++) {
      let left = Infinity, right = -Infinity;
      for (let i = 0; i < points.length; i++) {
        const [x1, y1] = points[i];
        const [x2, y2] = points[(i + 1) % points.length];
        if ((y1 > y) === (y2 > y)) continue;
        const x = x1 + (x2 - x1) * (y + 0.5 - y1) / (y2 - y1);
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
      const x = Math.ceil(left - 0.5);
      if (right > left) px(ctx, x, y, Math.ceil(right - 0.5) - x, 1, color);
    }
  }

  function glint(ctx, x, y, color) {
    px(ctx, x - 1, y, 3, 1, color);
    px(ctx, x, y - 1, 1, 3, color);
    px(ctx, x, y, 1, 1, '#ffffff');
  }

  function rivet(ctx, x, y) {
    px(ctx, x, y, 3, 3, '#482a29');
    px(ctx, x, y, 2, 2, GOLD);
    px(ctx, x, y, 1, 1, SUN);
  }

  // 青光菌伞，伞缘下方留一线发光的菌褶。
  function mushroom(ctx, x, y, r) {
    px(ctx, x - 1, y, 2, r, '#729eac');
    px(ctx, x - 1, y + 1, 1, r - 1, MINT);
    pxEllipse(ctx, x, y, r, r * 0.45, '#173a67');
    pxEllipse(ctx, x, y - 1, r, r * 0.55, '#128e9e');
    pxEllipse(ctx, x, y - 2, r * 0.76, r * 0.54, '#32cdb7');
    px(ctx, x - r + 1, y, 2 * r - 2, 1, JADE);
    px(ctx, x - 1, y - 3, 2, 1, MINT);
  }

  function wineJar(ctx, x, y) {
    pxEllipse(ctx, x, y, 5.5, 5, '#482035');
    pxEllipse(ctx, x, y - 1, 5, 3.8, '#914238');
    pxEllipse(ctx, x - 1, y - 2, 3.8, 2.5, '#cc6836');
    px(ctx, x - 4, y - 3, 2, 2, '#ffd278');
    px(ctx, x - 3, y - 7, 6, 3, '#602334');
    px(ctx, x - 4, y - 7, 8, 2, '#d83242');
    px(ctx, x - 3, y - 8, 6, 1, '#ff7352');
    px(ctx, x - 3, y - 5, 6, 1, GOLD);
    pxLine(ctx, x + 2, y - 5, x + 5, y - 2, '#fc4543');
    for (let i = -2; i <= 2; i++) {
      const w = 2 - Math.abs(i);
      px(ctx, x - w, y + i, w * 2 + 1, 1, SUN);
    }
    px(ctx, x, y - 1, 1, 3, '#a3273d');
    px(ctx, x - 1, y, 3, 1, '#a3273d');
  }

  function crystal(ctx, x, y, w, h, lean) {
    const tip = x + lean, joint = y - h + w;
    facet(ctx, '#a14b28', [[x - w, y], [tip - w, joint], [tip, y - h], [tip + w, joint], [x + w, y]]);
    facet(ctx, GOLD, [[x - w, y], [tip - w, joint], [tip, joint + 1], [x + 1, y]]);
    facet(ctx, '#ffda59', [[tip - w, joint], [tip, y - h], [tip + w, joint], [tip, joint + 1]]);
    pxLine(ctx, tip, y - h, tip - w, joint, SUN);
    pxLine(ctx, tip, joint, x, y - 1, '#fff6b2');
    pxLine(ctx, tip + w - 1, joint, x + w - 1, y - 1, '#e6842e');
  }

  const art = { ...helpers, mk16, mk32, facet, glint, rivet, mushroom, wineJar, crystal };
  drawItems(sprites.items, art);
  drawBuildings(sprites, art);
  drawEnemies(sprites, art);
  drawTiles(sprites, art);
}

function drawItems(items, art) {
  const { mk16, px, pxLine, pxEllipse, pxRing, facet, glint, mushroom, wineJar, crystal } = art;

  // 地底灵菌木：斜切年轮、青色菌丝和侧生的两朵小菌。
  items.cavern_fungus_wood = mk16(INK, ctx => {
    pxLine(ctx, 2, 8, 8, 2, '#4c2b38', 6);
    pxEllipse(ctx, 11, 5, 3.5, 3.5, '#874843');
    pxLine(ctx, 3, 8, 9, 2, '#c07b53', 2);
    pxLine(ctx, 6, 10, 13, 3, '#995451');
    pxLine(ctx, 8, 11, 13, 6, '#31b49b');
    pxEllipse(ctx, 5, 11, 3.8, 3.8, '#64333b');
    pxEllipse(ctx, 5, 11, 3, 3, '#efbc79');
    pxRing(ctx, 5, 11, 2, 2, 1, 1, '#b36b47');
    px(ctx, 4, 10, 1, 1, SUN);
    px(ctx, 2, 4, 5, 2, '#167a80');
    px(ctx, 3, 3, 3, 2, JADE);
    px(ctx, 10, 9, 4, 2, '#148984');
    px(ctx, 11, 9, 2, 1, MINT);
  });

  items.plump_shroom = mk16('#0b172c', ctx => {
    pxEllipse(ctx, 8, 11, 3.6, 3.5, '#6a78a6');
    pxEllipse(ctx, 7.5, 11, 2.5, 3, '#e3e5c5');
    mushroom(ctx, 8, 7, 7);
    px(ctx, 6, 10, 3, 3, '#fff4ce');
    px(ctx, 4, 5, 2, 1, '#edfff7');
    px(ctx, 8, 3, 2, 2, '#dcfff0');
    px(ctx, 11, 5, 1, 1, JADE);
    for (const x of [4, 6, 9, 11]) px(ctx, x, 8, 1, 1, '#92ffe9');
  });

  items.fortress_ale = mk16('#260f20', ctx => wineJar(ctx, 8, 10));

  items.adamantine_ore = mk16(INK, ctx => {
    pxEllipse(ctx, 8, 10, 6.7, 4.5, '#35304b');
    facet(ctx, '#726483', [[2, 11], [4, 6], [8, 8], [6, 12]]);
    crystal(ctx, 8, 11, 3, 10, 1);
    crystal(ctx, 6, 12, 2, 6, -3);
    crystal(ctx, 10, 13, 2, 7, 3);
    px(ctx, 6, 12, 3, 2, STEEL);
    px(ctx, 5, 11, 2, 1, SILVER);
    px(ctx, 3, 12, 1, 1, GOLD);
  });

  items.adamantine_bar = mk16('#2d1620', ctx => {
    facet(ctx, '#b95b23', [[1, 10], [3, 6], [11, 3], [14, 5], [15, 10], [6, 14], [1, 13]]);
    facet(ctx, '#ee9026', [[6, 10], [14, 6], [15, 10], [6, 14]]);
    facet(ctx, '#ffd75a', [[2, 7], [10, 3], [14, 5], [6, 10]]);
    pxLine(ctx, 3, 7, 10, 4, '#fffcd4');
    pxLine(ctx, 6, 10, 13, 6, SUN);
    px(ctx, 5, 10, 1, 3, '#ffdc64');
    px(ctx, 8, 6, 2, 1, '#c9742a');
    glint(ctx, 12, 4, SUN);
  });

  items.mechanism_gear = mk16(INK, ctx => {
    pxLine(ctx, 3, 9, 9, 3, '#344863', 4);
    pxLine(ctx, 4, 9, 9, 4, SILVER, 2);
    pxLine(ctx, 6, 6, 9, 9, GOLD);
    for (const [x, y, r] of [[11, 5, 3.4], [5, 11, 3.7]]) {
      pxEllipse(ctx, x, y, r, r, BRONZE);
      pxRing(ctx, x, y - 0.5, r, r - 0.5, 2, 2, GOLD);
      pxEllipse(ctx, x, y, 2, 2, '#253149');
      px(ctx, x - 1, y - 1, 2, 1, '#77bdd0');
      px(ctx, x - 2, y - 3, 2, 1, SUN);
    }
  });

  items.trapped_cage = mk16(INK, ctx => {
    pxRing(ctx, 8, 4, 3, 3, 1.5, 1.5, GOLD);
    px(ctx, 2, 5, 12, 9, '#25172e');
    px(ctx, 4, 8, 2, 1, '#ff664b');
    px(ctx, 9, 8, 2, 1, '#ff664b');
    for (const x of [2, 6, 9, 13]) {
      px(ctx, x, 5, 1, 8, SILVER);
      px(ctx, x, 10, 1, 3, STEEL);
    }
    for (const y of [4, 12]) {
      px(ctx, 1, y, 14, 2, STEEL);
      px(ctx, 2, y, 12, 1, SILVER);
    }
    px(ctx, 7, 5, 3, 6, GOLD);
    px(ctx, 8, 6, 1, 3, '#ca2639');
    px(ctx, 7, 7, 3, 1, '#ca2639');
  });

  items.artifact_shard = mk16('#170f32', ctx => {
    facet(ctx, '#6243b2', [[2, 7], [8, 1], [13, 6], [8, 15]]);
    facet(ctx, '#b278ff', [[2, 7], [8, 1], [6, 8], [8, 15]]);
    facet(ctx, '#edb1ff', [[8, 1], [13, 6], [6, 8]]);
    facet(ctx, '#386ec6', [[6, 8], [13, 6], [8, 15]]);
    facet(ctx, JADE, [[5, 7], [8, 4], [10, 7], [8, 12]]);
    glint(ctx, 7, 7, MINT);
    pxLine(ctx, 2, 10, 6, 12, GOLD);
    pxLine(ctx, 9, 11, 13, 8, SUN);
    px(ctx, 13, 3, 1, 1, SUN);
  });
}

function drawBuildings({ buildings, items }, art) {
  const { mk16, mk32, px, pxLine, pxEllipse, pxRing, rivet, glint } = art;

  // 螺旋石级沿井口逐阶收窄，阶鼻朝光，越往下石色越冷。
  buildings.spiral_stair = mk32(INK, ctx => {
    pxEllipse(ctx, 16, 18, 14.5, 11.5, '#273047');
    pxEllipse(ctx, 16, 16, 14.5, 11.5, STEEL);
    pxRing(ctx, 16, 15, 14.5, 11, 13, 10, SILVER);
    pxEllipse(ctx, 16, 16, 13, 10, '#101529');
    const stone = ['#d7e2dc', '#abc5c6', '#8ba6b8', '#66829e', '#495977', '#343f5b'];
    const turn = 2 * Math.PI;
    for (let y = 5; y < 28; y++) {
      for (let x = 2; x < 30; x++) {
        const dx = x + 0.5 - 16, dy = (y + 0.5 - 16) * 1.28;
        const phase = ((Math.atan2(dy, dx) - 1.56 + turn) % turn) / turn;
        const step = Math.floor(phase * 12);
        const r = Math.hypot(dx, dy), inner = 6 - step * 0.32;
        if (r < inner || r > 13 - step * 0.34) continue;
        const edge = (phase * 12) % 1;
        const shade = Math.floor(step / 2);
        const color = r < inner + 1 ? GOLD : edge < 0.2 ? '#242c43'
          : edge < 0.37 ? stone[Math.max(0, shade - 1)] : stone[shade];
        px(ctx, x, y, 1, 1, color);
      }
    }
    for (const [y, w] of [[22, 6], [25, 8], [28, 10]]) {
      px(ctx, 16 - w, y - 1, w, 3, '#3c465a');
      px(ctx, 16 - w, y - 1, w, 2, '#879aac');
      px(ctx, 16 - w, y - 1, w, 1, '#e2e4cf');
    }
    for (const [x, y] of [[5, 19], [24, 24]]) {
      px(ctx, x - 2, y - 4, 5, 7, '#26374e');
      px(ctx, x - 1, y - 4, 1, 6, SILVER);
      px(ctx, x - 3, y - 5, 7, 2, BRONZE);
      px(ctx, x - 2, y - 5, 5, 1, GOLD);
      pxEllipse(ctx, x + 0.5, y - 7, 2.5, 2.5, '#14979a');
      glint(ctx, x, y - 8, JADE);
    }
  });
  items.spiral_stair = mk16(INK, ctx => {
    pxEllipse(ctx, 8, 8, 7, 5.5, '#26304b');
    pxRing(ctx, 8, 7, 7, 5, 5, 3.5, '#859fb3');
    pxLine(ctx, 3, 5, 6, 3, '#e6ebd8');
    px(ctx, 10, 5, 2, 3, STEEL);
    px(ctx, 8, 7, 4, 1, JADE);
    for (let i = 0; i < 3; i++) {
      px(ctx, 5 - i, 8 + i * 2, 4 + i, 2, STEEL);
      px(ctx, 5 - i, 8 + i * 2, 4 + i, 1, '#e7eddc');
    }
  });

  drawMagmaWorks(buildings, items, art);
  drawDefenses(buildings, items, art);

  // 青云酒肆：挑檐、流苏灯、封泥酒坛和台面上的两只白瓷盏。
  buildings.tavern_counter = art.makeOutlinedSprite(64, 32, '#201522', ctx => {
    for (const x of [5, 54]) {
      px(ctx, x, 5, 5, 25, '#582d27');
      px(ctx, x + 1, 6, 2, 21, '#be6940');
    }
    px(ctx, 5, 6, 54, 3, '#803a2b');
    for (const [y, x, color] of [[2, 12, '#75bcb1'], [3, 9, '#3c848b'], [5, 6, '#28556b'], [7, 3, '#1f344d']]) {
      px(ctx, x, y, 64 - 2 * x, 2, color);
      for (let i = x + 1; i < 63 - x; i += 5) px(ctx, i, y, 1, 2, '#173749');
    }
    for (const x of [2, 57]) {
      px(ctx, x, 4, 5, 4, '#254256');
      px(ctx, x, 4, 5, 1, '#77b5a4');
    }
    px(ctx, 4, 8, 56, 1, GOLD);
    px(ctx, 4, 19, 56, 10, '#54282b');
    for (let x = 6; x < 57; x += 7) {
      px(ctx, x, 20, 6, 8, '#a35432');
      px(ctx, x, 21, 1, 6, '#d98c50');
      px(ctx, x + 3, 23, 1, 4, '#793831');
    }
    px(ctx, 3, 28, 58, 2, '#6c352c');
    px(ctx, 3, 28, 58, 1, '#dc8f48');
    px(ctx, 2, 17, 60, 5, '#653029');
    px(ctx, 2, 17, 60, 3, '#e69954');
    px(ctx, 3, 19, 58, 1, '#ffda85');
    for (const x of [6, 28, 53]) {
      px(ctx, x, 21, 4, 8, '#492333');
      rivet(ctx, x + 1, 22);
    }
    for (const x of [11, 52]) {
      px(ctx, x - 1, 8, 2, 10, '#c02b38');
      pxEllipse(ctx, x, 12, 4, 4, '#b51f34');
      pxEllipse(ctx, x, 12, 3, 3.6, '#ff5936');
      px(ctx, x - 1, 10, 2, 4, '#ffca58');
      px(ctx, x - 2, 15, 4, 1, GOLD);
    }
    art.wineJar(ctx, 21, 15);
    art.wineJar(ctx, 42, 14);
    for (const x of [28, 33]) {
      px(ctx, x, 16, 4, 2, '#82bdc2');
      px(ctx, x, 16, 4, 1, MINT);
      px(ctx, x + 1, 18, 2, 1, '#468187');
    }
    // 手绘九行小篆酒旗，不依赖宿主字体。
    px(ctx, 36, 19, 12, 11, '#8e1d31');
    px(ctx, 37, 20, 10, 9, '#bc2834');
    px(ctx, 36, 19, 12, 1, GOLD);
    art.drawGrid(ctx, [
      'G..GGGGGGG',
      '.G...G.G..',
      '...GGGGGGG',
      'G..G.G.G.G',
      '.G.GG..GGG',
      '...G.....G',
      '.G.GGGGGGG',
      'G..G.....G',
      '...GGGGGGG',
    ], { G: SUN }, 37, 20);
  });
  items.tavern_counter = mk16('#291524', ctx => {
    px(ctx, 2, 3, 12, 2, '#2d5965');
    px(ctx, 4, 2, 8, 1, '#6bc1b0');
    px(ctx, 3, 5, 1, 6, BRONZE);
    px(ctx, 11, 5, 2, 4, '#ff403a');
    px(ctx, 6, 6, 3, 4, '#9d3c2d');
    px(ctx, 6, 6, 3, 1, GOLD);
    px(ctx, 2, 10, 12, 4, '#9f5430');
    px(ctx, 1, 9, 14, 2, '#efac62');
    px(ctx, 8, 10, 4, 4, '#cc2938');
    px(ctx, 9, 11, 2, 1, SUN);
  });
}

function drawMagmaWorks(buildings, items, art) {
  const { mk16, mk32, px, pxLine, pxEllipse, pxRing, facet, rivet, makeOutlinedSprite } = art;
  // 炉膛由暗红外焰逐层收至白炽焰心，火舌向上错开。
  function fire(ctx, x, y, r) {
    pxEllipse(ctx, x, y, r, r * 0.55, '#b51f2d');
    for (const [dx, height, width, c] of [
      [-0.5, 1.25, 0.44, '#fb4327'], [0.48, 1.55, 0.5, '#ff5720'],
      [-0.1, 1.88, 0.62, '#ff8023'], [0.24, 1.16, 0.58, '#ffcf34'],
      [-0.28, 0.91, 0.38, '#ffdf45'], [0, 0.73, 0.37, '#fffacd'],
    ]) {
      const cx = x + Math.round(dx * r), w = Math.round(width * r);
      const top = y - Math.round(height * r);
      facet(ctx, c, [[cx - w, y], [cx - w + 1, y - 3], [cx + 1, top], [cx + w, y - 1], [cx + w, y + 1]]);
    }
    px(ctx, x - r + 1, y + 1, 2 * r - 2, 1, '#ffad23');
    px(ctx, x - Math.floor(r / 2), y + 1, r, 1, SUN);
  }

  buildings.magma_smelter = mk32('#1e1020', ctx => {
    // 烟囱、铜箍和鼓腹青砖窑。
    px(ctx, 10, 4, 12, 9, '#463344');
    px(ctx, 11, 5, 3, 7, '#96605a');
    pxEllipse(ctx, 16, 5, 7, 3.5, '#333044');
    pxRing(ctx, 16, 4, 7, 3, 5, 1.5, '#b88b76');
    pxEllipse(ctx, 16, 4, 5, 1.5, '#ed3f21');
    px(ctx, 14, 3, 4, 1, '#ffbf40');
    pxEllipse(ctx, 16, 19, 12.5, 11.5, '#322639');
    pxEllipse(ctx, 15, 17, 11, 8, '#674658');
    for (const [x, y, w] of [[9, 10, 6], [16, 10, 6], [6, 13, 5], [12, 13, 8], [21, 13, 4]]) {
      px(ctx, x, y, w, 2, '#886056');
      px(ctx, x, y, w - 1, 1, '#c4916e');
    }
    for (const [x, y] of [[9, 8], [4, 16], [3, 25]]) {
      px(ctx, x, y, 32 - 2 * x, 2, '#68332f');
      px(ctx, x, y, 32 - 2 * x, 1, GOLD);
    }
    pxEllipse(ctx, 16, 23, 9, 9, BRONZE);
    pxEllipse(ctx, 16, 23, 8, 8, '#32172c');
    pxEllipse(ctx, 16, 23, 7, 7, '#9e1a29');
    fire(ctx, 16, 25, 6);
    px(ctx, 6, 27, 20, 3, '#5f3740');
    px(ctx, 8, 27, 16, 1, '#ee6134');
    px(ctx, 14, 27, 5, 4, '#ff7423');
    px(ctx, 15, 27, 2, 3, '#fff263');
    for (const x of [4, 25]) rivet(ctx, x, 20);
    for (const [x, y] of [[5, 7], [24, 3], [26, 9]]) px(ctx, x, y, 1, 2, '#ffad38');
  });
  items.magma_smelter = mk16(RIM, ctx => {
    px(ctx, 5, 2, 6, 6, '#644252');
    px(ctx, 4, 2, 8, 1, GOLD);
    px(ctx, 6, 1, 4, 1, '#ff6232');
    pxEllipse(ctx, 8, 10, 6.5, 5, '#8c5e53');
    px(ctx, 2, 7, 12, 1, '#ffc257');
    pxEllipse(ctx, 8, 11, 4.5, 4, '#471c2d');
    fire(ctx, 8, 12, 3);
  });

  buildings.magma_forge = makeOutlinedSprite(64, 64, '#160f1c', ctx => {
    // 双烟道、悬山青瓦与铜脊兽。
    for (const x of [10, 43]) {
      px(ctx, x, 6, 11, 17, '#382b40');
      px(ctx, x + 1, 6, 4, 14, '#78525a');
      for (const y of [5, 11]) {
        px(ctx, x - 1, y, 13, 3, '#512d32');
        px(ctx, x - 1, y, 13, 1, '#c38c64');
      }
      px(ctx, x + 1, 4, 9, 1, '#ff652d');
      px(ctx, x + 3, 2, 2, 2, '#ffad35');
      px(ctx, x + 7, 1, 1, 1, SUN);
    }
    px(ctx, 6, 20, 52, 37, '#2c2334');
    for (let row = 0; row < 5; row++) {
      for (let x = 7 + (row % 2) * 4; x < 53; x += 9) {
        px(ctx, x, 23 + row * 6, 8, 5, '#563748');
        px(ctx, x, 23 + row * 6, 8, 1, '#8a5150');
      }
    }
    px(ctx, 4, 52, 56, 8, '#332638');
    px(ctx, 3, 55, 58, 3, '#835054');
    px(ctx, 3, 55, 58, 1, '#df8052');
    for (let i = 0; i < 6; i++) {
      const x = 22 - 3 * i, y = 9 + i * 2;
      px(ctx, x, y, 64 - x * 2, 3, '#1c2b43');
      px(ctx, x, y, 64 - x * 2, 1, '#507687');
      for (let j = x + 1; j < 63 - x; j += 6) px(ctx, j, y, 2, 2, '#354d67');
    }
    px(ctx, 18, 8, 28, 2, BRONZE);
    px(ctx, 20, 8, 24, 1, SUN);
    px(ctx, 4, 21, 56, 3, '#6f362b');
    px(ctx, 4, 21, 56, 1, GOLD);
    for (const x of [4, 52]) {
      px(ctx, x, 23, 8, 31, '#251f31');
      px(ctx, x + 1, 24, 5, 29, '#68414a');
      px(ctx, x + 1, 24, 2, 28, '#c16a42');
      for (const y of [24, 44, 51]) {
        px(ctx, x - 1, y, 10, 3, BRONZE);
        px(ctx, x - 1, y, 10, 1, GOLD);
        rivet(ctx, x + 3, y);
      }
      const s = x === 4 ? 1 : -1, end = x === 4 ? 2 : 61;
      pxLine(ctx, end, 15, end + s * 8, 19, '#22334a', 2);
      pxLine(ctx, end, 14, end + s * 8, 18, '#85a4a5');
      px(ctx, end, 13, 1, 3, GOLD);
      px(ctx, x + 2, 30, 4, 11, '#9c2432');
      px(ctx, x + 3, 31, 2, 8, '#ff7022');
      px(ctx, x + 3, 33, 1, 5, '#ffe67a');
    }
    // 炉拱的楔石与赤金内衬。
    pxEllipse(ctx, 32, 41, 19, 18, '#ac5633');
    pxEllipse(ctx, 32, 41, 17, 16, '#482033');
    for (let i = 0; i <= 10; i++) {
      const a = i * Math.PI / 10;
      const x = Math.round(32 + 18 * Math.cos(a)), y = Math.round(41 - 17 * Math.sin(a));
      px(ctx, x - 2, y - 2, 4, 4, '#804239');
      px(ctx, x - 2, y - 2, 3, 1, '#ffad48');
    }
    pxEllipse(ctx, 32, 41, 15, 14, '#84182c');
    pxEllipse(ctx, 32, 43, 14, 11, '#d62e20');
    fire(ctx, 32, 47, 12);
    for (const [x, y] of [[23, 33], [26, 30], [41, 31], [18, 38], [44, 36]]) {
      px(ctx, x, y, 1, 2, SUN);
    }
    px(ctx, 14, 49, 36, 5, '#502739');
    px(ctx, 15, 49, 34, 2, '#ff6325');
    px(ctx, 32, 50, 14, 1, '#ffcc41');
    for (const x of [34, 42]) {
      px(ctx, x, 51, 4, 7, '#ff5b20');
      px(ctx, x + 1, 51, 2, 5, '#ffd347');
    }
    // 前景重砧、斜倚的短柄锤和出炉金锭。
    px(ctx, 8, 55, 21, 6, '#502c2b');
    px(ctx, 10, 57, 17, 3, '#985335');
    px(ctx, 12, 49, 11, 8, '#25334a');
    px(ctx, 14, 49, 3, 7, STEEL);
    px(ctx, 8, 54, 19, 3, '#30374a');
    px(ctx, 9, 54, 17, 1, SILVER);
    facet(ctx, '#273247', [[3, 43], [31, 43], [26, 49], [11, 51], [6, 48]]);
    px(ctx, 7, 44, 21, 3, STEEL);
    px(ctx, 3, 43, 28, 1, '#d1e5dc');
    px(ctx, 10, 45, 10, 1, '#8097ad');
    pxLine(ctx, 14, 41, 24, 31, '#532a2b', 3);
    pxLine(ctx, 14, 41, 24, 31, '#ec9651');
    pxLine(ctx, 6, 35, 13, 41, '#202a43', 5);
    pxLine(ctx, 6, 35, 13, 41, '#8098ad', 3);
    pxLine(ctx, 6, 35, 12, 40, SILVER);
    for (const [x, y] of [[46, 56], [54, 56], [50, 52]]) {
      px(ctx, x, y, 8, 5, '#a74824');
      px(ctx, x + 1, y, 6, 4, GOLD);
      px(ctx, x + 1, y, 6, 1, SUN);
    }
  });
  items.magma_forge = mk16(RIM, ctx => {
    fire(ctx, 9, 8, 4);
    px(ctx, 5, 10, 5, 4, STEEL);
    px(ctx, 3, 13, 10, 2, '#42435b');
    px(ctx, 4, 13, 8, 1, SILVER);
    px(ctx, 3, 8, 10, 3, '#344259');
    px(ctx, 1, 7, 14, 2, SILVER);
    px(ctx, 2, 7, 10, 1, '#fff4cb');
    rivet(ctx, 6, 9);
  });
}

function drawDefenses(buildings, items, art) {
  const { makeOutlinedSprite, mk16, mk32, px, pxLine, pxEllipse, pxRing, facet, rivet } = art;

  // 机关拉杆：手柄的方向、握球与底座指示石同时变化。
  function lever(ctx, on) {
    const grip = on ? 24 : 8;
    const light = on ? JADE : '#ff6148';
    pxEllipse(ctx, 16, 24, 13, 6, '#273046');
    pxEllipse(ctx, 16, 22, 13, 6, STEEL);
    pxRing(ctx, 16, 22, 13, 6, 11, 4.5, SILVER);
    pxEllipse(ctx, 16, 22, 10, 3.5, INK);
    for (const x of [5, 24]) rivet(ctx, x, 22);
    px(ctx, 13, 26, 6, 3, '#322339');
    px(ctx, 14, 26, 4, 2, light);
    pxLine(ctx, 14, 19, grip - 2, 5, '#253046', 5);
    pxLine(ctx, 15, 18, grip - 1, 5, '#7c92ab', 3);
    pxLine(ctx, 15, 17, grip - 1, 5, '#d7efeb');
    pxEllipse(ctx, grip, 6, 5, 5, on ? '#126062' : '#882337');
    pxEllipse(ctx, grip - 0.5, 5, 4, 3.5, light);
    px(ctx, grip - 2, 3, 3, 2, on ? MINT : '#ffe7a3');
    px(ctx, grip - 2, 9, 5, 1, GOLD);
    pxEllipse(ctx, 16, 21, 5.5, 5, '#4a2d32');
    pxEllipse(ctx, 16, 20.5, 4.5, 4, BRONZE);
    pxRing(ctx, 16, 20, 4.5, 4, 3, 2.5, GOLD);
    px(ctx, 14, 19, 4, 2, INK);
    px(ctx, 15, 19, 2, 1, SUN);
  }
  buildings.mech_lever = mk32(INK, ctx => lever(ctx, false));
  buildings.mech_lever_on = mk32(INK, ctx => lever(ctx, true));
  items.mech_lever = mk16(INK, ctx => {
    pxEllipse(ctx, 8, 12, 6.5, 2.5, STEEL);
    px(ctx, 3, 11, 10, 1, SILVER);
    pxLine(ctx, 8, 11, 3, 3, '#8299ae', 3);
    pxLine(ctx, 8, 10, 3, 3, '#eaffff');
    pxEllipse(ctx, 4, 4, 3, 3, '#c02e3c');
    px(ctx, 2, 2, 3, 2, '#ff7651');
    px(ctx, 3, 2, 1, 1, SUN);
    rivet(ctx, 8, 10);
  });

  // 同一套绞盘，放下露出横贯的木板，吊起露出铁面斜撑与锁印。
  function bridge(ctx, raised) {
    const top = raised ? 4 : 10, bottom = 26;
    px(ctx, 4, top, 56, bottom - top + 2, '#252336');
    for (let i = 0; i < 9; i++) {
      const x = 5 + i * 6;
      const face = raised ? (i % 2 ? '#344057' : '#43506a') : (i % 2 ? '#ac613c' : '#c07b43');
      px(ctx, x, top + 1, 5, bottom - top - 2, face);
      px(ctx, x, top + 1, 1, bottom - top - 2, raised ? '#7187a1' : '#f3bb6c');
      px(ctx, x + 3, top + 3 + i % 4, 1, i % 2 ? 4 : 6, raised ? '#263048' : '#814234');
      if (raised) {
        px(ctx, x, top - 2, 5, 3, STEEL);
        px(ctx, x, top - 2, 5, 1, SILVER);
      }
    }
    for (const y of [top, 23]) {
      px(ctx, 4, y, 56, 4, '#232637');
      px(ctx, 4, y, 56, 2, STEEL);
      px(ctx, 4, y, 56, 1, SILVER);
      for (let x = 11; x < 56; x += 8) rivet(ctx, x, y + 1);
    }
    if (raised) {
      for (const x of [10, 52]) {
        pxLine(ctx, x, 7, 30, 20, '#18253a', 4);
        pxLine(ctx, x, 7, 30, 20, '#927249', 2);
        pxLine(ctx, x, 7, 30, 20, GOLD);
      }
      facet(ctx, '#491c31', [[32, 6], [42, 15], [32, 24], [22, 15]]);
      facet(ctx, GOLD, [[32, 7], [40, 15], [32, 23], [24, 15]]);
      facet(ctx, '#a82736', [[32, 9], [38, 15], [32, 21], [26, 15]]);
      px(ctx, 31, 11, 2, 8, SUN);
      px(ctx, 28, 14, 8, 2, SUN);
    } else {
      // 两段低垂的铁索与顺行的铜箭头。
      for (let i = 0; i < 13; i++) {
        const x = 8 + 4 * i;
        const y = 4 + Math.round(5 * Math.sin(i * Math.PI / 12));
        pxRing(ctx, x, y, 3, 2, 1.5, 1, i % 2 ? SILVER : STEEL);
      }
      for (const x of [15, 45]) {
        pxLine(ctx, x, 15, x + 3, 18, '#ffe399', 2);
        pxLine(ctx, x, 21, x + 3, 18, '#ffe399', 2);
      }
    }
    for (const x of [2, 55]) {
      px(ctx, x, 5, 7, 24, '#28374e');
      px(ctx, x + 1, 6, 2, 22, '#718ca4');
      for (const y of [4, 21]) {
        px(ctx, x - 1, y, 9, 7, '#342338');
        px(ctx, x - 1, y, 9, 1, GOLD);
        pxEllipse(ctx, x + 3.5, y + 3.5, 3, 2.5, BRONZE);
        px(ctx, x + 2, y + 2, 3, 3, raised ? '#ff5142' : JADE);
        px(ctx, x + 2, y + 2, 2, 1, SUN);
      }
    }
  }
  buildings.drawbridge = makeOutlinedSprite(64, 32, INK, ctx => bridge(ctx, false));
  buildings.drawbridge_raised = makeOutlinedSprite(64, 32, INK, ctx => bridge(ctx, true));
  items.drawbridge = mk16(INK, ctx => {
    px(ctx, 2, 7, 12, 6, '#71342b');
    for (const x of [4, 7, 10]) px(ctx, x, 7, 2, 5, '#e99551');
    pxLine(ctx, 2, 4, 7, 7, SILVER);
    pxLine(ctx, 8, 7, 13, 4, SILVER);
    for (const x of [1, 12]) {
      px(ctx, x, 4, 3, 10, STEEL);
      px(ctx, x, 5, 1, 7, SILVER);
      rivet(ctx, x, 3);
    }
    px(ctx, 3, 12, 10, 1, GOLD);
  });

  function trapBase(ctx) {
    px(ctx, 2, 7, 28, 19, '#24273a');
    px(ctx, 5, 5, 22, 23, '#343348');
    px(ctx, 3, 7, 26, 17, STEEL);
    px(ctx, 4, 8, 24, 15, '#212438');
    px(ctx, 5, 6, 22, 1, SILVER);
    px(ctx, 5, 25, 22, 1, '#7089a1');
    for (const x of [3, 26]) for (const y of [7, 22]) rivet(ctx, x, y);
  }

  buildings.cage_trap = mk32(INK, ctx => {
    trapBase(ctx);
    // 开笼状态的两扇栅门向外张开，中间露出压盘与诱饵。
    for (const s of [-1, 1]) {
      const x = 16 + s * 10;
      for (let i = -1; i <= 1; i++) {
        const y = 15 + i * 5;
        pxLine(ctx, x - 1, y + 2, x + s * 4 - 1, y - 2, STEEL, 3);
        pxLine(ctx, x - 1, y + 1, x + s * 4 - 1, y - 3, '#d4e2db');
      }
      px(ctx, x - 1, 9, 2, 14, '#7993a6');
      px(ctx, x + s * 4 - 1, 5, 2, 15, SILVER);
    }
    pxEllipse(ctx, 16, 17, 9, 7.5, BRONZE);
    pxEllipse(ctx, 16, 16, 8, 6.5, '#21555e');
    pxRing(ctx, 16, 16, 8.5, 6.5, 7, 5, GOLD);
    pxRing(ctx, 16, 16, 6.5, 5, 5.5, 4, JADE);
    pxLine(ctx, 12, 17, 18, 13, '#b75a39', 3);
    pxLine(ctx, 12, 17, 18, 13, '#fff2c6', 2);
    for (const [x, y] of [[11, 16], [13, 18], [17, 12], [19, 14]]) px(ctx, x, y, 2, 2, '#fff2c6');
    for (const x of [10, 14, 18]) {
      px(ctx, x, 5, 3, 4, '#7993a6');
      px(ctx, x, 5, 3, 1, '#daf1e9');
      px(ctx, x, 22, 3, 5, '#819db0');
      px(ctx, x, 22, 3, 1, '#e0f0e5');
    }
  });
  items.cage_trap = mk16(INK, ctx => {
    pxEllipse(ctx, 8, 10, 7, 4.5, STEEL);
    pxEllipse(ctx, 8, 9, 5, 3.5, '#19434d');
    pxRing(ctx, 8, 9, 5, 3.5, 3.5, 2, GOLD);
    px(ctx, 7, 8, 2, 2, JADE);
    for (const x of [1, 4, 10, 13]) {
      px(ctx, x, 4, 2, 5, STEEL);
      px(ctx, x, 3, 1, 5, '#dbefef');
    }
    px(ctx, 3, 12, 10, 1, SILVER);
  });

  function saw(ctx, x, y, r) {
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5;
      const point = (radius, angle) => [x + Math.round(radius * Math.cos(angle)), y + Math.round(radius * Math.sin(angle))];
      facet(ctx, i < 5 ? '#8ba5bc' : '#e3f2eb', [point(r - 2, a - 0.3), point(r + 2, a), point(r - 1, a + 0.47)]);
    }
    pxEllipse(ctx, x, y, r - 1, r - 1, SILVER);
    pxRing(ctx, x, y, r - 2, r - 2, r - 3, r - 3, STEEL);
    pxEllipse(ctx, x, y, 2.5, 2.5, '#5b3331');
    rivet(ctx, x - 1, y - 1);
  }
  buildings.weapon_trap = mk32(INK, ctx => {
    trapBase(ctx);
    for (const x of [6, 23]) {
      px(ctx, x, 6, 3, 20, BRONZE);
      px(ctx, x, 6, 1, 20, GOLD);
    }
    for (const x of [9, 23]) {
      saw(ctx, x, 14, 6);
      for (const y of [21, 24]) px(ctx, x - 2, y, 4, 1, '#e94432');
    }
    px(ctx, 14, 5, 4, 22, '#763625');
    px(ctx, 15, 8, 2, 18, GOLD);
    for (const x of [3, 27]) {
      pxLine(ctx, x, 10, 15, 22, '#ece5c5');
      pxLine(ctx, x, 11, 15, 6, '#913f2a', 2);
      pxLine(ctx, x, 10, 15, 5, '#ec8642');
    }
    facet(ctx, '#fd5541', [[12, 10], [16, 2], [20, 10], [16, 8]]);
    pxLine(ctx, 15, 5, 15, 18, '#fff8d4');
    px(ctx, 14, 18, 4, 5, '#ea4030');
    rivet(ctx, 15, 23);
  });
  items.weapon_trap = mk16(INK, ctx => {
    pxLine(ctx, 2, 11, 11, 2, '#f25536', 3);
    pxLine(ctx, 1, 13, 13, 1, SUN);
    saw(ctx, 8, 8, 5);
    px(ctx, 11, 2, 3, 2, '#ff7050');
    px(ctx, 2, 11, 2, 3, '#ce293d');
  });
}

function drawEnemies(sprites, art) {
  const { makeOutlinedSprite, px, pxLine, pxEllipse, pxRing, facet, glint } = art;
  // 两侧的肢节从中线向外量，笔画宽度计入镜像，避免偶数像素画布偏移一格。
  function sides(ctx, draw) {
    for (const s of [-1, 1]) {
      const x = (dx, w = 0) => s < 0 ? 24 - dx - w : 24 + dx;
      draw({
        rect: (dx, y, w, h, c) => px(ctx, x(dx, w), y, w, h, c),
        oval: (dx, y, rx, ry, c) => pxEllipse(ctx, x(dx), y, rx, ry, c),
        line: (a, y, b, z, c, w = 1) => pxLine(ctx, x(a, w), y, x(b, w), z, c, w),
        plate: (c, points) => facet(ctx, c, points.map(([dx, y]) => [x(dx), y])),
      });
    }
  }

  // 敌人图鉴和战斗渲染按同一编号共用离屏画布。
  sprites.enemies ??= {};
  sprites.units ??= {};
  function enemy(id, outline, draw) {
    const canvas = makeOutlinedSprite(48, 48, outline, draw);
    sprites.enemies[id] = canvas;
    sprites.units[id] = canvas;
  }

  // 幽暗岩蛛：八足、翡翠节环、背甲上伪装成菌灯的眼斑。
  enemy('cavern_spider', '#0c0b1b', ctx => {
    sides(ctx, ({ line, oval, rect }) => {
      for (const [y, knee, high, tip, low] of [
        [19, 12, 5, 18, 14], [21, 18, 12, 22, 23],
        [24, 18, 23, 21, 35], [27, 12, 31, 15, 42],
      ]) {
        line(4, y, knee - 2, high, '#231832', 4);
        line(5, y, knee - 2, high, '#695487', 2);
        line(knee - 1, high, tip - 1, low - 1, '#2b1d40', 3);
        line(knee, high, tip, low - 1, '#866baf');
        line(tip, low - 1, tip - 2, low + 2, '#462e5d');
        oval(knee, high + 1, 2.5, 2.5, '#187180');
        rect(knee - 1, high, 2, 2, JADE);
      }
    });
    pxEllipse(ctx, 24, 17, 11, 13, '#251735');
    pxEllipse(ctx, 24, 16, 10, 11.5, '#503c72');
    pxEllipse(ctx, 24, 16, 8.5, 10.5, '#283354');
    pxRing(ctx, 24, 14, 7, 8, 5.5, 6, '#187b83');
    facet(ctx, '#159e9c', [[24, 5], [30, 13], [24, 22], [18, 13]]);
    facet(ctx, JADE, [[24, 7], [28, 13], [24, 18], [20, 13]]);
    pxEllipse(ctx, 24, 13, 2, 4, '#17304f');
    px(ctx, 23, 10, 2, 3, MINT);
    sides(ctx, ({ rect, line, oval }) => {
      rect(7, 13, 2, 2, JADE);
      line(5, 20, 8, 17, '#62d4c8', 2);
      oval(7, 30, 4, 5, '#412851');
      line(8, 30, 9, 35, '#987aba', 2);
      line(8, 36, 6, 38, JADE);
    });
    pxEllipse(ctx, 24, 28, 9.5, 8.5, '#1b142c');
    pxEllipse(ctx, 24, 27, 8, 7, '#433461');
    pxEllipse(ctx, 24, 29, 7.5, 5.5, '#201e3e');
    sides(ctx, ({ rect, line, oval, plate }) => {
      line(1, 24, 6, 22, '#8969a5', 2);
      rect(4, 24, 2, 2, '#42dfc7');
      rect(6, 27, 2, 2, '#3dbaab');
      oval(3, 29, 2.5, 2.5, '#0b797b');
      rect(1, 27, 3, 3, JADE);
      rect(2, 27, 2, 1, '#ffffff');
      plate('#709aa7', [[1, 33], [6, 32], [5, 37], [2, 40]]);
      line(2, 33, 3, 37, MINT, 2);
    });
  });

  // 熔岩玄蟹：毕露的赤金螯钳，凝固的玄岩壳间仍淌着岩浆。
  enemy('magma_crab', '#1b0e1c', ctx => {
    sides(ctx, ({ line, oval, plate, rect }) => {
      for (const [x, y, end] of [[18, 22, 32], [17, 29, 38], [13, 33, 42]]) {
        line(5, y + 1, x, y, '#6d2433', 4);
        line(x, y, x + 1, end - 3, '#5e2836', 4);
        line(x, y, x + 1, end - 3, '#dc4726', 2);
        line(x + 1, end - 3, x - 1, end, '#ad4a39', 2);
        rect(x, y, 2, 2, '#ffa02c');
      }
      line(10, 26, 17, 17, '#682139', 5);
      line(11, 26, 17, 17, '#ed4b25', 2);
      oval(17, 16, 6, 7, '#8c2232');
      oval(17, 15, 5.5, 5, '#d73426');
      plate('#f65c21', [[16, 17], [18, 9], [22, 4], [23, 15], [20, 19]]);
      plate('#ff9b2b', [[18, 12], [22, 4], [21, 12], [18, 15]]);
      plate('#e14624', [[13, 18], [9, 11], [9, 7], [14, 10], [16, 16]]);
      line(9, 7, 13, 11, '#ffbf49', 2);
      line(16, 12, 13, 6, '#ff7422', 2);
      line(20, 8, 21, 5, SUN);
      rect(15, 17, 4, 2, '#ff7a2c');
      rect(17, 18, 3, 1, GOLD);
    });
    pxEllipse(ctx, 24, 27, 16, 12, '#4b1d31');
    pxEllipse(ctx, 24, 25, 15, 11, '#d23525');
    pxEllipse(ctx, 24, 24, 14.5, 10, '#ff7720');
    sides(ctx, ({ plate, line, rect, oval }) => {
      plate('#342134', [[0, 14], [6, 9], [8, 18], [3, 24], [0, 21]]);
      plate('#73505a', [[2, 15], [6, 10], [6, 14], [2, 18]]);
      plate('#4a283a', [[5, 24], [9, 16], [14, 17], [15, 25], [8, 28]]);
      plate('#80404a', [[7, 22], [10, 17], [14, 17], [13, 20]]);
      line(1, 22, 5, 25, '#ffdf5c');
      line(5, 25, 9, 15, '#ffbc35');
      line(7, 27, 14, 24, '#ffbc35');
      plate('#3c2637', [[1, 29], [8, 29], [15, 26], [12, 33], [4, 36]]);
      oval(6, 29, 4.5, 3.5, '#251528');
      line(3, 29, 8, 27, '#fe5d20', 2);
      rect(5, 28, 3, 2, '#fff687');
      rect(7, 28, 1, 1, '#ffffff');
      line(2, 36, 8, 34, '#d56532', 2);
    });
    px(ctx, 23, 14, 2, 7, '#ffcf48');
    pxLine(ctx, 20, 31, 23, 33, '#ffc457', 2);
    pxLine(ctx, 26, 31, 24, 33, '#ff9432', 2);
    px(ctx, 21, 36, 6, 2, '#281426');
    for (const [x, y] of [[9, 5], [35, 6], [22, 8], [29, 4]]) px(ctx, x, y, 1, 2, '#ffac31');
  });

  // 深渊遗忘巨兽：残刻金角、层叠的紫晶鬃甲与胸前的器魂。
  enemy('forgotten_beast', '#0b0b1b', ctx => {
    sides(ctx, ({ plate, line, oval, rect }) => {
      // 冷焰从肩后探出。
      plate('#185b73', [[12, 28], [17, 12], [22, 8], [20, 17], [23, 15], [20, 28]]);
      line(17, 22, 21, 12, '#38d7c2', 2);
      line(19, 24, 22, 17, '#7ef8db');
      oval(11, 30, 10.5, 11, '#241a39');
      plate('#372856', [[3, 20], [14, 14], [21, 21], [18, 33], [7, 40]]);
      for (const [off, y] of [[12, 19], [15, 23], [16, 28]]) {
        plate('#5a3d88', [[off - 5, y + 3], [off, y - 2], [off + 6, y], [off + 3, y + 6], [off - 2, y + 8]]);
        line(off - 3, y + 1, off, y - 2, '#9670c8');
        line(off + 1, y - 2, off + 5, y, '#c593ff');
        line(off, y + 4, off + 4, y + 2, '#2a1c48', 2);
      }
      // 抱地前爪与铜环。
      oval(15, 38, 7.5, 6.5, '#312448');
      line(10, 34, 19, 31, '#864331', 3);
      line(10, 34, 19, 31, GOLD);
      for (const x of [10, 15, 20]) {
        oval(x, 39, 3, 3.5, '#533d77');
        plate('#af8eb4', [[x - 2, 40], [x + 2, 39], [x + 2, 43], [x - 1, 46]]);
        line(x - 1, 40, x - 1, 43, '#fee7b8');
      }
      rect(14, 34, 2, 2, SUN);
    });
    pxEllipse(ctx, 24, 31, 12, 13, '#1d1832');
    pxEllipse(ctx, 24, 19, 15, 15, '#271d42');
    sides(ctx, ({ plate, rect, line }) => {
      // 巨角先向外弯，再内收至断尖。角面留下两截金篆。
      plate('#804238', [[5, 16], [12, 10], [16, 2], [18, 8], [15, 15], [8, 20]]);
      plate('#dda044', [[6, 14], [12, 9], [16, 2], [16, 8], [12, 13], [8, 16]]);
      line(11, 10, 15, 3, SUN);
      line(11, 11, 15, 13, '#8e4b30');
      line(9, 13, 12, 15, '#ffe18d');
      plate('#4b3675', [[3, 24], [9, 14], [16, 16], [12, 25], [5, 32]]);
      line(8, 17, 14, 15, '#9e71d2', 2);
      line(6, 25, 13, 21, '#a87ee6', 2);
      line(5, 30, 11, 26, '#7651a5', 2);
      plate('#201731', [[1, 20], [11, 16], [8, 24], [4, 27]]);
      line(2, 21, 9, 18, '#ab3c42', 2);
      line(3, 21, 8, 19, '#ffba45', 2);
      rect(5, 20, 2, 2, '#fff9ba');
      line(2, 18, 8, 15, '#b989df', 2);
      plate('#ceb291', [[4, 25], [8, 23], [7, 29], [4, 33]]);
      line(5, 25, 5, 29, '#fff3c4');
      line(2, 34, 8, 30, BRONZE, 2);
      line(3, 35, 8, 32, GOLD);
    });
    facet(ctx, '#8863b7', [[24, 3], [31, 13], [24, 22], [17, 13]]);
    facet(ctx, '#3b235d', [[24, 6], [29, 13], [24, 20], [19, 13]]);
    facet(ctx, '#4bd9ca', [[24, 8], [27, 13], [24, 17], [21, 13]]);
    px(ctx, 23, 10, 2, 4, MINT);
    pxEllipse(ctx, 24, 25, 5, 4, '#624578');
    pxEllipse(ctx, 24, 24, 4, 2, '#201629');
    px(ctx, 22, 23, 4, 1, '#956893');
    px(ctx, 23, 25, 2, 4, '#1b1225');
    facet(ctx, '#543777', [[24, 29], [30, 36], [24, 45], [18, 36]]);
    facet(ctx, '#b780ff', [[24, 30], [28, 36], [24, 42], [20, 36]]);
    facet(ctx, JADE, [[24, 32], [26, 36], [24, 40], [22, 36]]);
    glint(ctx, 23, 35, MINT);
  });
}

function drawTiles(sprites, art) {
  const { makeSprite, mk32, px, pxLine, pxEllipse, pxRing, hashPx, facet, crystal, glint, mushroom } = art;
  const { tiles } = sprites;
  const props = sprites.props ??= {};
  const tile = draw => makeSprite(32, 32, draw);
  const cycle = Math.PI * 2 / 32;

  // 菌丝在石隙间生长，稀疏的低光菌簇留出单位脚下的暗部。
  tiles.fungus_floor = tile(ctx => {
    const rock = ['#172537', '#1b3041', '#203c48', '#24464b', '#295451'];
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const n = Math.sin((x + y) * cycle) + Math.cos((2 * y - x) * cycle) + hashPx(x, y, 39);
        px(ctx, x, y, 1, 1, rock[Math.floor(n + 2)]);
      }
    }
    for (const [x, y] of [[4, 11], [23, 25], [10, 27], [22, 6]]) {
      pxLine(ctx, x - 3, y + 1, x + 4, y - 2, '#15343e');
      pxLine(ctx, x, y, x + 4, y + 1, '#326468');
      px(ctx, x + 3, y - 2, 2, 1, '#419487');
    }
    for (const [x, y, r] of [[7, 7, 3], [11, 9, 2], [24, 22, 2]]) {
      pxEllipse(ctx, x, y + 1, r + 1, r * 0.7, '#122837');
      px(ctx, x - 1, y, 2, 2, '#499a95');
      pxEllipse(ctx, x, y - 1, r, r * 0.65, '#287b84');
      px(ctx, x - 1, y - 2, 2, 1, '#66cdb6');
    }
    for (const [x, y] of [[3, 3], [18, 14], [28, 18], [20, 24], [5, 28]]) {
      px(ctx, x, y, 1, 1, '#64cfc0');
    }
  });

  // 相位在四边周期衔接，明黄热流沿凝固的暗红岩壳分岔。
  tiles.magma_tile = tile(ctx => {
    const lava = ['#4b2233', '#762335', '#ae2927', '#d93b20', '#fb5e1b', '#ff8d21', '#ffbd32', '#ffe371'];
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const u = x * cycle, v = y * cycle;
        const a = Math.sin(2 * u + v + Math.cos(v * 2));
        const b = Math.cos(2 * v - u + Math.sin(3 * u) * 0.7);
        const heat = 5.6 - 3.7 * Math.abs(a + b) + Math.sin(3 * v + u) + hashPx(x, y, 71);
        px(ctx, x, y, 1, 1, lava[Math.max(0, Math.min(7, Math.floor(heat)))]);
      }
    }
    for (const [x, y, r] of [[6, 9, 3], [25, 18, 2], [15, 25, 3]]) {
      pxEllipse(ctx, x, y, r, 2, '#d7361e');
      pxRing(ctx, x, y, r, 2, r - 1, 1, '#ff9a22');
      px(ctx, x - 1, y - 2, 2, 1, SUN);
    }
  });

  tiles.adamantine_vein = mk32(INK, ctx => {
    // 透明石簇既可覆在岩面上，也可用作有接地阴影的矿脉资源。
    facet(ctx, '#28263c', [[2, 21], [7, 12], [17, 8], [27, 14], [30, 25], [22, 29], [7, 28]]);
    facet(ctx, '#59536a', [[2, 21], [8, 11], [17, 8], [14, 19], [7, 23]]);
    facet(ctx, '#786d82', [[3, 20], [8, 11], [12, 12], [8, 17]]);
    crystal(ctx, 15, 22, 5, 20, 3);
    crystal(ctx, 20, 24, 4, 15, 6);
    crystal(ctx, 12, 24, 3, 13, -5);
    crystal(ctx, 17, 25, 3, 10, -1);
    facet(ctx, '#433955', [[3, 25], [7, 21], [14, 23], [17, 28], [8, 28]]);
    facet(ctx, '#66526a', [[20, 26], [25, 19], [29, 23], [25, 27]]);
    pxLine(ctx, 4, 24, 9, 22, GOLD);
    pxLine(ctx, 9, 22, 14, 26, '#ffdc72');
    pxLine(ctx, 22, 25, 26, 20, '#ffc050');
    glint(ctx, 16, 5, SUN);
    glint(ctx, 24, 13, '#ffe269');
  });

  // 镂空的四向回纹。浅色刀口向下错开一个像素，与地砖原色形成凹刻。
  tiles.engraved_overlay = tile(ctx => {
    for (const [offset, c] of [[0, '#222439'], [1, '#c2995a']]) {
      for (let i = 0; i < 4; i++) {
        const corner = (x, y) => [i & 1 ? 31 - x : x, (i & 2 ? 31 - y : y) + offset];
        const stroke = (x, y, a, b) => pxLine(ctx, ...corner(x, y), ...corner(a, b), c);
        stroke(3, 10, 3, 3);
        stroke(3, 3, 10, 3);
        stroke(6, 8, 6, 6);
        stroke(6, 6, 8, 6);
        stroke(5, 15, 15, 5);
        stroke(10, 15, 15, 10);
      }
    }
    pxRing(ctx, 16, 16, 4, 4, 2.5, 2.5, '#61452f');
    pxRing(ctx, 16, 15, 4, 4, 2.5, 2.5, '#edbc67');
    px(ctx, 15, 14, 2, 2, JADE);
  });

  // 深层地图分别以地表编号和资源编号取图。
  tiles.lava ??= tiles.magma_tile;
  tiles.basalt ??= tiles.cave_stone;
  props.adamantine_vein = tiles.adamantine_vein;
  props.fungus_tree = mk32('#0a192b', ctx => {
    pxEllipse(ctx, 16, 27, 10, 3, '#233e50');
    pxEllipse(ctx, 16, 21, 5, 8, '#80739b');
    pxEllipse(ctx, 15, 20, 3.5, 8, '#b4acb5');
    mushroom(ctx, 16, 13, 14);
    pxEllipse(ctx, 16, 13, 12, 3, '#136678');
    px(ctx, 4, 12, 24, 1, '#40dcc3');
    for (const x of [7, 11, 14, 18, 21, 25]) pxLine(ctx, x, 13, 16, 16, '#6bedd7');
    px(ctx, 13, 16, 2, 8, '#c6ecdd');
    for (const [x, y] of [[7, 9], [11, 6], [20, 5], [24, 8]]) px(ctx, x, y, 2, 2, MINT);
    mushroom(ctx, 8, 23, 5);
    mushroom(ctx, 23, 24, 4);
  });
}
