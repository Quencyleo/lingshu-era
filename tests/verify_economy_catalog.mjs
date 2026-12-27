import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PYTHON_BIN } from './python_bin.mjs';
import { ITEMS, RECIPES, ECONOMY_CRAFTED_ITEMS } from '../js/config.js';
import { KITCHEN_MENU } from '../js/kitchenCatalog.js';
import { recordProduction, serializeEconomyState, validateEconomyState } from '../js/farmEconomy.js';

const goods = Object.keys(ITEMS).filter(id=>ITEMS[id].cat !== 'currency').sort();
const crafted = new Set(RECIPES.flatMap(r => Object.keys(r.out || {})).filter(id => goods.includes(id)));
const game = {day:3, inv:{}, stats:{}};
for (const itemId of Object.keys(KITCHEN_MENU)) {
  assert.ok(!crafted.has(itemId), '伙房专菜不应绕过司厨工序');
  assert.ok(recordProduction(game,{itemId,quantity:2,source:'crafted',quality:'normal'}).ok);
  crafted.add(itemId);
}
assert.deepEqual([...crafted].sort(),ECONOMY_CRAFTED_ITEMS);
assert.ok(recordProduction(game,{itemId:'leather',quantity:1,source:'market'}).ok);
assert.ok(!recordProduction(game,{itemId:'credits',quantity:3,source:'market'}).ok);
assert.ok(!recordProduction(game,{itemId:'leather',quantity:2,source:'crafted'}).ok);
const eco = serializeEconomyState(game);
assert.ok(validateEconomyState(eco));
const probe = spawnSync(PYTHON_BIN,['-c',`
import json, server, sys
items, outputs, eco = json.load(sys.stdin)
assert sorted(server._VALID_NON_CURRENCY_ITEMS) == items
assert sorted(server._VALID_RECIPE_OUTPUT_ITEMS) == outputs
assert server._is_valid_farm_economy_section(eco)
lot = eco['ledger'][-1]
assert lot['itemId'] == 'leather'
lot['source'] = 'crafted'
assert not server._is_valid_farm_economy_section(eco)
lot['itemId'] = 'unknown_menu'
assert not server._is_valid_farm_economy_section(eco)
`],{cwd:fileURLToPath(new URL('..',import.meta.url)),windowsHide:true,encoding:'utf8',
  input:JSON.stringify([goods, ECONOMY_CRAFTED_ITEMS, eco])});
assert.equal(probe.status,0,probe.error?.message || probe.stderr);
console.log('[PASS] Inventory and production catalogues agree across client and save service');
