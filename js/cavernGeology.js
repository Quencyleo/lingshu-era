// 矿体按十三格岩区生成。每个世界坐标可单独求值，跨区块、存档与换主保持一致。
export const SEAM_VERSION=1;
const names=['iron_ore','copper_ore','coal','spirit_ore'];
const size=13;
function field(a,b,k) {
  let h=Math.imul(a,374761393)+Math.imul(b,668265263)+Math.imul(k,0x4f1bbcd);
  h=Math.imul(h^(h>>>15),0x85ebca6b);
  return (h^(h>>>16))>>>0;
}
export function veinAt(x,y,seed,distance) {
  if(distance<8)return null;
  const ax=Math.floor(x/size),ay=Math.floor(y/size);
  const h=field(ax,ay,seed+701);
  if(h%100<22)return null;
  const m=field(ax,ay,seed+307);
  const roll=m%100;
  const kind=roll<32?0:roll<61?1:roll<86?2:distance>=15?3:2;
  const east=!!(h&32768);
  const cx=ax*size+4+((m>>>12)%5),cy=ay*size+4+((h>>>16)%5);
  const u=east?x-cx:y-cy,v=east?y-cy:x-cx;
  const run=1+((h>>>20)%3);
  if(Math.abs(u)>run)return null;
  const slope=(h&2048)?1:-1;
  const centre=slope*Math.round(u*((m&32768) ? .57 : .28));
  // 转向内侧补一块矿片，使矿带可以沿采掘面顺行。
  if(v!==centre && !(v===centre-slope && (u===0 || centre!==slope*Math.round((u-1)*((m&32768) ? .57 : .28)))))return null;
  const hp=[90,90,70,110][kind];
  const grade=1+Math.min(4,Math.floor(distance/38));
  const amount=Math.max(6,12+grade*9+field(x,y,seed)%13-Math.abs(u)*4);
  return {type:names[kind],hp,maxHp:hp,vein:true,reserves:amount};
}
