import assert from 'node:assert/strict';
import { ITEMS } from '../js/config.js';
import { seasonOrders, tradePartners, saleQuote } from '../js/marketFlow.js';
import { quoteSale, getSellPrice, MARKET_BUYABLE_ITEMS } from '../js/strategy.js';
import { dispatchNetCommand } from '../js/coreRegistry.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { ensureCoreOverhaulState, storedUnits } from '../js/coreOverhaul.js';

function game(){
  const w={spawnX:0,spawnY:0,tiles:[]};
  const g={inv:{credits:1000,spirit_stone:238,rice:40}, day:1,seasonIdx:0,era:0,stats:{},marketMults:{},
    player:{x:16,y:16,hp:20},worlds:{surface:w},activeLayer:'surface',tutorialDone:true,settlements:[],
    toast(){},addLog(){},syncBackpack(){},addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;}};
  ensureCoreOverhaulState(g);
  return g;
}
const sell=(g,id,qty,expected)=>dispatchNetCommand(g,'market:trade',{id,mode:'sell',qty,expected});
const buy=(g,id,qty)=>dispatchNetCommand(g,'market:trade',{id,mode:'buy',qty});
{
  const seen=new Set();
  for(let p=0;p<128;p++){
    const g=game();g.day=p*3+1;g.seasonIdx=p%4;
    const bids=seasonOrders(g);
    assert.equal(new Set(bids).size,3);
    for(const id of bids) {
      assert(ITEMS[id]?.price>0&&!ITEMS[id]?.noSell,id);
      assert(!MARKET_BUYABLE_ITEMS.includes(id),'immediate resale '+id);
      const offer=quoteSale(g,id,100);
      assert(offer.premium&&offer.base<offer.unitPrice,id);
      assert.equal(offer.qtyAtPrice,offer.cap);
      assert.equal(offer.earned,offer.cap*offer.unitPrice+(100-offer.cap)*offer.base);
      assert.equal(offer.nextDay,g.day+3);
      seen.add(id);
    }
  }
  assert(seen.size>=38);
  console.log('[PASS] '+seen.size+' rotating bids over 128 seasons, no shop-to-shop premium');
}
{
  const g=game();
  const preview=quoteSale(g,'spirit_stone',238);
  assert.equal(preview.earned,1938);
  assert.equal(getSellPrice(g,'spirit_stone'),28);
  assert.equal(sell(g,'spirit_stone',18,1).reason,'quote_changed');
  assert.equal(g.inv.spirit_stone,238);
  assert.equal(g.marketFlow,undefined);
  assert.equal(sell(g,'spirit_stone',18,504).earned,504);
  assert.equal(getSellPrice(g,'spirit_stone'),17);
  assert.equal(quoteSale(g,'spirit_stone',220).qtyAtPrice,36);
  const save=JSON.parse(JSON.stringify(serializeExtensions(g)));
  assert.equal(save.market_flow.data.sold.spirit_stone,18);
  const fresh=game();fresh.inv={...g.inv};
  hydrateExtensions(fresh,save);
  assert.equal(getSellPrice(fresh,'spirit_stone'),17);
  let credits=504;
  for(const n of [1,2,7,4,11,34,101,60])credits+=sell(fresh,'spirit_stone',n).earned;
  assert.equal(credits,preview.earned);
  assert.equal(fresh.inv.credits,1000+preview.earned);
  const state=JSON.stringify(fresh.marketFlow);
  assert.equal(sell(fresh,'spirit_stone',2).ok,false);
  assert.equal(JSON.stringify(fresh.marketFlow),state);
  assert.equal(buy(fresh,'spirit_stone',1).ok,true);
  assert.equal(getSellPrice(fresh,'spirit_stone'),3);
  fresh.day=4;
  assert.equal(getSellPrice(fresh,'spirit_stone'),28);
  assert.equal(fresh.marketFlow.period,0,'quote must be read-only');
  assert.equal(sell(fresh,'spirit_stone',1).earned,28);
  assert.equal(fresh.marketFlow.sold.spirit_stone,1);
  console.log('[PASS] Split sales, round trips, stale bids, rejection, buyback and season boundary');
}
{
  const g=game();
  g.settlements=[{id:'mojia',faction:'player'},{id:'baigu',relation:70},{id:'qingyun',faction:'player'}];
  g.siegeCampaign={mojia:{mode:'annex',level:2},qingyun:{mode:'raze',level:2}};
  assert.equal(tradePartners(g),2);
  assert.equal(quoteSale(g,'spirit_stone').cap,27);
  assert.equal(quoteSale(g,'rice').left,24);
  const offer=quoteSale(g,'rice',40);
  g.multiplayer={connected:true,isHost:false};
  g.player.x=20*32;
  g.coreOverhaul.pocket.rice=25;
  assert.equal(sell(g,'rice',40,offer.earned).reason,'too_far');
  assert.equal(quoteSale(g,'rice').sold,0);
  assert.equal(sell(g,'rice',25).earned,24*Math.round(offer.base*1.4)+offer.base);
  assert.equal(storedUnits(g,'rice'),15);
  assert.equal(quoteSale(g,'rice').left,0);
  assert.equal(getSellPrice(g,'rice'),offer.base);
  assert.equal(quoteSale(game(),'rice').left,20);
  assert.equal(saleQuote(g,'scrap',Number.MAX_SAFE_INTEGER,10),null);
  assert.equal(quoteSale(g,'credits',100),null);
  assert.equal(quoteSale(g,'__proto__',1),null);
  assert.equal(quoteSale(g,'artisan_jam',0),null);
  console.log('[PASS] Routes, ruined capitals, guest isolation, carried goods and fair bids');
}
