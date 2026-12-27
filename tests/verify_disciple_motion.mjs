import assert from 'node:assert/strict';
import * as A from '../js/characterAppearance.js';
import { PixelRenderer } from '../js/renderer.js';
import { companionPerson } from '../js/companionArt.js';
import { DUTY_IDS,discipleMotion,noteDuty } from '../js/dutyArt.js';
import { installHeadlessCanvasShim,lintRgbaAsset } from '../tools/pixel_workbench.mjs';

installHeadlessCanvasShim();
const seed=i=>({id:'test_'+i,appearance:{...A.generateAppearanceFromSeed(711+i*23),bodyIdx:i}});
const workers=[companionPerson('lin_shuang'),...Array.from({length:11},(_,i)=>seed(i))];
let frames=0;
for(const [index,d] of workers.entries()) {
  const old=structuredClone(d);
  for (const job of DUTY_IDS) for (const dir of A.CHAR_DIRS) {
    const samples=new Set();
    for(let phase=0;phase<4;phase++) {
      const wf=job==='bundle'||job==='crate'?phase:0;
      const id=['chibi:duty',index,job,dir,phase].join('_');
      const {w,h,rgba,part,mat}=A.renderAppearanceSurface(d,'map',dir,wf,0,job,phase);
      assert.deepEqual(lintRgbaAsset(rgba,w,h,{id,profile:'character',mat,part}).issues,[],id);
      assert.deepEqual([w,h],[64,80]);
      if (!index) {
        const sprite=A.getCharacterMapSprite(d,wf,{dir,duty:job,dutyFrame:phase});
        assert.deepEqual([sprite.drawW,sprite.drawH,sprite.hdScale],[32,40,2]);
        assert.equal(Boolean(sprite.cargoSlot),job==='crate');
        assert(!sprite._emissiveCanvas);
        const bytes=Buffer.from(sprite.getContext('2d').getImageData(0,0,w,h).data);
        assert(bytes.equals(Buffer.from(rgba)));
        samples.add(bytes.toString('base64'));
      }
      frames++;
    }
    if (!index && dir!=='north') assert(samples.size>=2,job+' '+dir+' static');
  }
  assert.deepEqual(old,d);
}
console.log('[PASS] '+frames+' poses across all body shapes, four directions, tools, role continuity and actual cached canvases.');

const d={...seed(0),x:100,y:100,role:'worker',hp:100,maxHp:100,state:'宗门休整',mood:55};
const g={activeLayer:'surface',elapsed:0,player:{x:200,y:200}};
const sample=(low=false,combat=false)=>discipleMotion(g,d,g.elapsed,low,combat);
const move=(dx=0,dy=0,dt=.1)=>{g.elapsed+=dt;d.x+=dx;d.y+=dy;return sample();};
assert.equal(sample().step,0);
assert.deepEqual([move(4).step,move(5).step,move(9).step,move(7).step],[1,2,3,0]);
assert.equal(move(-4).dir,'west');
assert.equal(move(0,-4).dir,'north');
assert.equal(move(0,4).dir,'south');
assert.equal(move().step,0);
assert.equal(move(400).step,0,'teleports do not fake a step');
assert.equal(sample().id,'');
d._scheduleMode='sleep';
assert.equal(sample().id,'rest');
d._scheduleMode='anything';
for(const [state,id] of [['独自静坐','rest'],['追思故人','rest'],['同门谈心','talk'],['同门传习','study'],['掌勺 · 药羹','cook'],['下夜巡守','watch']]){
  d.state=state;
  assert.equal(sample().id,id);
  assert.equal(sample(true).phase,2);
  assert.equal(sample(false,true).id,'');
}
d.state='篝火夜话';
d._aiTask={kind:'campfire',tx:1,ty:2};
assert.equal(sample().id,'','walk before sitting down');
d._aiTask.tx=Math.floor(d.x/32);
assert.equal(sample().id,'talk');
assert.equal(sample().dir,'north');
d._aiTask.kind='research';d.state='研习：农学';
assert.equal(sample().id,'study');
d.state='打理灵田';
const tile={x:17,y:3};
const snapshot=structuredClone(d);
noteDuty(g,d,'plant',tile);
assert.equal(sample().id,'plant');
assert.equal(sample().dir,'east');
assert.deepEqual(d,snapshot,'visual event does not enter the save');
assert.equal(move(0,0,1.5).id,'');
noteDuty(g,d,'axe',tile);
assert.equal(sample().phase,2);
assert.equal(move(0,0,.25).phase,3);
assert.equal(move(10).id,'','other side of a field');
noteDuty(g,d,'pick',tile);
d.drafted=true;
assert.equal(sample().id,'');
d.drafted=false;
assert.equal(sample().id,'');
noteDuty(g,d,'hammer',tile);
g.activeLayer='siege';
assert.equal(sample().id,'');
g.activeLayer='surface';
d._haulCarrying={itemId:'wood',qty:2};
assert.equal(sample().id,'bundle');
d._haulCarrying.itemId='rice';
assert.equal(sample().id,'crate');
d.state='激战 敌寇';
assert.equal(sample().id,'');
d.state='搬运归仓';
const images=[];
const item={width:32};
const renderer={_drawPixelShadow(){},_shouldShowWorldLabel(){return false;},sprites:{items:{rice:item}}};
const ctx={drawImage(...a){images.push(a);}};
PixelRenderer.prototype._drawDisciple.call(renderer,ctx,g,d,g.elapsed,.016);
assert.equal(images.length,2);
assert(images[0][0].cargoSlot);
assert.equal(images[1][0],item,'crate bears the actual item');
assert.deepEqual(images[1].slice(-2),[6,6]);
d._haulCarrying=null;
d.state='捧碗用饭';d.mealBreak=1.4;
images.length=0;
PixelRenderer.prototype._drawDisciple.call(renderer,ctx,g,d,g.elapsed,.016);
assert.equal(images.length,1);
assert.equal(images[0][0],A.getCharacterMapSprite(d,0,{dir:'south',duty:'meal',dutyFrame:1}));
console.log('[PASS] distance gait, stable rest, real cargo, meal, shared conversation, low effects, action expiry and combat precedence.');
