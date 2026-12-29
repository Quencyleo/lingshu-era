// 浏览器槽位的无损表示。网络、导出与存档校验始终使用展开的标准数据。
// 只合并完全相同的地块状态。每份主档和备份各自带表，不依赖缓存或另一个槽。
const tag='tile-book-1';
const expansionLimit=32*1024*1024;
const record=v=>!!v && typeof v==='object' && !Array.isArray(v);
const layers=['surface','cavern'];

// 采用与角色种子相同的 FNV-1a 字符校验，检测本地副本的意外损坏。
// 覆盖存档、地块表和所有索引，完整三元组丢失或合法索引错位也必须回退到备份。
function archiveCheck(text) {
  let h=2166136261;
  for (let i=0;i<text.length;i++) h=Math.imul(h^text.charCodeAt(i),16777619);
  return h>>>0;
}

export function localSaveText(raw,parsed) {
  if (typeof raw!=='string' || raw.length<65536 || raw.length>expansionLimit) return raw;
  const data=parsed??JSON.parse(raw);
  if (!record(data?.worlds)) return raw;
  const worlds={...data.worlds};
  const books={};
  for (const layer of layers) {
    const world=worlds[layer],list=world?.modifiedTiles;
    if (!Array.isArray(list) || list.length<128) continue;
    if (list.length>500000) return raw;
    const ids=new Map(),book=[],coords=[];
    for (const row of list) {
      if (!Array.isArray(row) || row.length!==3 || !Number.isSafeInteger(row[0]) ||
          !Number.isSafeInteger(row[1]) || !record(row[2])) return raw;
      const token=JSON.stringify(row[2]);
      let i=ids.get(token);
      if (i===undefined) {
        i=book.length;
        book.push(row[2]);
        ids.set(token,i);
      }
      coords.push(row[0],row[1],i);
    }
    if (book.length===list.length) continue;
    books[layer]=book;
    worlds[layer]={...world,modifiedTiles:coords};
  }
  if (!Object.keys(books).length) return raw;
  // 固定末字段，直接校验其前面的原文，避免在列出多个大槽位时反复序列化。
  const body=JSON.stringify({localEncoding:tag,books,save:{...data,worlds}}).slice(0,-1);
  const packed=body+',"check":'+archiveCheck(body)+'}';
  return packed.length<raw.length ? packed : raw;
}

export function parseLocalSave(raw) {
  const value=JSON.parse(raw);
  if (value?.localEncoding!==tag) return value;
  const {books,save,check}=value;
  function damaged() { throw new Error('本地地块索引损坏'); }
  if (!Number.isInteger(check) || check<0 || check>0xffffffff) damaged();
  const suffix=',"check":'+check+'}';
  if (!raw.endsWith(suffix) || archiveCheck(raw.slice(0,-suffix.length))!==check) damaged();
  if (!record(save?.worlds) || !record(books) || !Object.keys(books).length) damaged();
  let remaining=expansionLimit;
  for (const layer of Object.keys(books)) {
    if (!layers.includes(layer)) damaged();
    const book=books[layer];
    const world=save.worlds[layer],coords=world?.modifiedTiles;
    if (!Array.isArray(book) || !book.length || !Array.isArray(coords) ||
        !coords.length || coords.length%3 || coords.length>3*500000 || book.length>coords.length/3) damaged();
    const table=book.map(patch=>{
      if (!record(patch)) damaged();
      const text=JSON.stringify(patch);
      const flat=Object.values(patch).every(v=>v===null || typeof v!=='object');
      return {text,flat,patch};
    });
    const rows=[];
    for (let off=0;off<coords.length;off+=3) {
      const x=coords[off],y=coords[off+1],i=coords[off+2];
      if (!Number.isSafeInteger(x)||!Number.isSafeInteger(y)||!Number.isInteger(i)||i<0||i>=table.length) damaged();
      const {text,flat,patch}=table[i];
      remaining-=text.length+String(x).length+String(y).length+5;
      if (remaining<0) damaged();
      // 地块与地块内的作物、矿石、工位必须独立，避免一处砍伐让另一处消失。
      rows.push([x,y,flat?{...patch}:JSON.parse(text)]);
    }
    world.modifiedTiles=rows;
  }
  return save;
}
