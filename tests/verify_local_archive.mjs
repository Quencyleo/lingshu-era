import assert from 'node:assert/strict';
import { localSaveText,parseLocalSave } from '../js/localTileArchive.js';
import { LingShuGame } from '../js/game.js';

const rows=Array.from({length:8000},(_,i)=>[i%100-50,Math.floor(i/100)-80,
  i%5===0 ? {ground:'grass',rock:{type:'granite',hp:12,maxHp:12},building:null} :
            {ground:'grass',resource:null,biome:'bamboo',tilled:false,crop:null,isCourtyard:false}]);
rows[100][2].building={id:'artisan_keg',artisan:{inputId:'rice',progress:1.25}};
function data(rev=1,name='新宗门') {
  return {
    meta:{savedAtMs:1760020000000+rev,saveRev:rev},sectName:name,ext:{note:[null,'记事',1]},
    player:{name:'陆青',hp:100,maxHp:100,x:44,y:44},inv:{credits:100},
    worlds:{
      surface:{isInfinite:true,modifiedTiles:rows,seed:17,spawnedChunks:['3,4']},
      cavern:{isInfinite:true,modifiedTiles:rows.slice(0,600),seed:18},other:{modifiedTiles:{'1,2':{ground:'snow'}}}
    }
  };
}
const str=o=>JSON.stringify(o);
const original=str(data()),packed=localSaveText(original);
assert(packed.length<original.length/4);
assert.equal(localSaveText(packed),packed);
assert.equal(str(parseLocalSave(packed)),original);
assert.equal(str(parseLocalSave(original)),original);
const restored=parseLocalSave(packed).worlds;
restored.surface.modifiedTiles[0][2].rock.hp=4;
assert.equal(restored.surface.modifiedTiles[5][2].rock.hp,12);
assert.equal(restored.cavern.modifiedTiles[0][2].rock.hp,12);
// 结构仍然合法的损坏也必须在展开前被拦截。
for(const change of [
  x=>x.save.worlds.surface.modifiedTiles.splice(-3),
  x=>x.save.worlds.surface.modifiedTiles[2]=1,
  x=>x.save.worlds.cavern.modifiedTiles[0]++,
  x=>x.books.surface[0].rock.hp--,
  x=>x.save.meta.saveRev++,
  x=>x.save.ext.note[1]='变动',
  x=>delete x.check,
  x=>x.check=String(x.check),
]){
  const v=JSON.parse(packed); change(v);
  assert.throws(()=>parseLocalSave(str(v)),/索引损坏/);
}
// 给错误形状的样本独立生成正确校验值，确保仍真正覆盖结构和展开上限。
function withCheck(v) {
  const {check,...data}=v;
  const body=str(data).slice(0,-1);
  let h=0x811c9dc5;
  for (let i=0;i<body.length;i++) h=Math.imul(h^body.charCodeAt(i),0x01000193);
  return str({...data,check:h>>>0});
}
assert.equal(withCheck(JSON.parse(packed)),packed);
for(const change of [
  x=>x.save.worlds.surface.modifiedTiles.pop(),
  x=>x.save.worlds.surface.modifiedTiles[2]=-1,
  x=>x.save.worlds.surface.modifiedTiles[2]='1',
  x=>x.save.worlds.surface.modifiedTiles[2]=123456789,
  x=>x.books.cavern[0]=null,
  x=>x.books['unknown']=[{}],
  x=>x.books.surface[1]={a:'x'.repeat(9000)},
]){
  const v=JSON.parse(packed); change(v);
  assert.throws(()=>parseLocalSave(withCheck(v)),/索引损坏/);
}
const weird=data();weird.worlds.surface.modifiedTiles=[...rows,[1,2,3]];
assert.equal(localSaveText(str(weird)),str(weird));
assert.equal(localSaveText('{"old":true}'),'{"old":true}');
console.log('[PASS] complete independent layer and tile recovery, negative coordinates, old and damaged records');

const g=Object.create(LingShuGame.prototype);
const db=new Map();
const key='lingshu_save_slot1';
const bk=key+'_backup';
let quota=Infinity;
db.set(key,original);
globalThis.localStorage={
  getItem:k=>db.get(k)??null,
  setItem(k,v) {
    let size=v.length;
    for (const [slot,text] of db) if (slot!==k) size+=text.length;
    if (size>quota) throw new Error('quota');
    db.set(k,v);
  }
};
g._slotOpGen={};
assert.equal(g._validateAndSanitizeSaveData(parseLocalSave(packed)).ok,true);
const write=(n,t)=>g._writeLocalSaveMonotonic('slot1',str(data(n,t)));
assert.equal(write(2).status,'committed');
const backup=db.get(key+'_backup');
assert(backup.length<original.length/4);
assert.equal(str(parseLocalSave(backup)),original);
assert.equal(write(1).status,'stale');
assert.equal(write(2).status,'idempotent');
assert.equal(write(2,'另一处').status,'conflict');
assert.equal(parseLocalSave(db.get('lingshu_save_conflict_slot1')).sectName,'另一处');
assert.equal(db.get(key+'_backup'),backup);
assert.equal(str(parseLocalSave(db.get(key))),str(data(2)));
assert.equal(write(3).status,'committed');
assert.equal(str(parseLocalSave(db.get(key+'_backup'))),str(data(2)));
console.log('[PASS] browser-only storage preserves timestamps, recovery, idempotence and conflict copy');

const copy=n=>localSaveText(str(data(n)));
const rev=k=>parseLocalSave(db.get(k)).meta.saveRev;
db.clear();
db.set(key,original);
quota=original.length+1;
assert(copy(2).length+packed.length<quota);
assert.equal(write(2).status,'committed');
assert.equal(rev(key),2);
assert.equal(rev(bk),1);
const prior=[...db],gen=g._slotOpGen.slot1;
quota=db.get(key).length+db.get(bk).length;
assert.throws(()=>write(3,'长'.repeat(400)),/quota/);
assert.deepEqual([...db],prior);
assert.equal(g._slotOpGen.slot1,gen);
console.log('[PASS] full old slot makes room for both compact copies, failed write preserves both generations');

quota=Infinity;
db.set(key,packed);
const current=copy(3);
db.set(bk,current);
assert.equal(write(2).status,'stale');
assert.equal(write(3,'异档').status,'conflict');
assert.equal(db.get(key),packed);
assert.equal(db.get(bk),current);
assert.equal(write(3).status,'committed');
assert.equal(rev(key),3);
assert.equal(db.get(bk),current);
const broken=JSON.parse(copy(4));
broken.save.worlds.surface.modifiedTiles.splice(-3);
db.set(key,str(broken));
assert.equal(write(3).status,'committed');
assert.equal(db.get(key),current);
assert.equal(db.get(bk),current);
db.set(key,packed);
assert.equal(write(4).status,'committed');
assert.equal(rev(key),4);
assert.equal(db.get(bk),current);
console.log('[PASS] recovery from a newer backup, damaged primary, stale writes and equal-stamp conflicts');

// 离线读档经过正式候选筛选、净化和回写，只在世界替换边界捕获结果。
globalThis.window={};
globalThis.fetch=async()=>({status:503,ok:false});
g.getPlayerId=()=>'archive-test';
g.toast=()=>{};
g._sessionGen=1;
g._captureRuntimeRollbackSnapshot=()=>null;
let applied;
g._applySaveData=d=>{applied=d;};
db.set(key,str(broken));
assert.equal(await g.loadGame('slot1'),true);
assert.equal(applied.meta.saveRev,3);
assert.ok(str(applied.worlds)===str(data(3).worlds));
assert.equal(db.get(key),current);
assert.equal(db.get(bk),current);
db.set(key,str(broken));
db.set(bk,'{');
applied=null;
assert.equal(await g.loadGame('slot1'),false);
assert.equal(applied,null);
assert.equal(g._loadingSave,false);
assert.equal(db.get(key),str(broken));
assert.equal(db.get(bk),'{');
console.log('[PASS] offline load repairs the main slot and leaves runtime untouched when both copies are damaged');

// 桌面文件、前次备份和缓存是不同的写入结果，按确认过的介质提示。
window.lingshuDesktop={isDesktop:true};
window.location={href:'http://127.0.0.1/'};
const WebRequest=globalThis.Request;
globalThis.Request=class extends WebRequest {
  constructor(url,opts){super(new URL(url,window.location.href),opts);}
};
let message='';
g.audio={play(){}};
g.toast=text=>{message=text;};
g._saveSessionId=5;
g._sessionGen=1;
async function record(rev,body) {
  message='';
  globalThis.fetch=async()=>({status:body?200:503,ok:!!body,json:async()=>body});
  const r=await g.saveGame('slot2',{_frozenJson:str(data(rev))});
  assert.equal(r.ok,true);
  return message;
}
const disk={ok:true,localSaved:true,steamSynced:false};
assert.match(await record(5,disk),/本机文件已写入）/);
assert.match(await record(6,{...disk,backedUp:true}),/上一版已备份/);
assert.match(await record(7,null),/仅本机缓存成功/);
assert.match(await record(8,{...disk,steamSynced:true}),/已同步云存档/);
globalThis.Request=WebRequest;
console.log('[PASS] desktop file, backup, cache-only and cloud acknowledgements');
