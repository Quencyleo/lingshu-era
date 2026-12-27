// 地表生成时尚未创建镇民和建筑。奇观选址与正式建镇必须共用同一批边界。
export const TOWN_BOUNDS=Object.freeze({
  qingyun_town:Object.freeze({dx:36,dy:-8,halfW:11,halfH:9}),
  ironforge_city:Object.freeze({dx:-44,dy:-16,halfW:12,halfH:10}),
  herb_valley:Object.freeze({dx:-28,dy:36,halfW:10,halfH:9}),
  frost_citadel:Object.freeze({dx:8,dy:-56,halfW:11,halfH:9}),
  ember_port:Object.freeze({dx:52,dy:42,halfW:11,halfH:9}),
});
const limits=Object.values(TOWN_BOUNDS);

// 参数均是相对于地表出生地的闭区间。包含悬挑屋檐、桥轨和操纵台。
export function overlapsTown(x0,y0,x1,y1) {
  return limits.some(b=>x0<=b.dx+b.halfW && x1>=b.dx-b.halfW && y0<=b.dy+b.halfH && y1>=b.dy-b.halfH);
}
