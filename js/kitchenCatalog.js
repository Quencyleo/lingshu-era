// 伙房专菜使用独立菜单，不能从随身制作或工坊双成工单绕过人手与灶位。
export const KITCHEN_MENU = Object.freeze({
  mess_porridge: {
    name:'金丝鸡子粥', icon:'粥', route:'home', sec:8, portions:2, price:28,
    cost:{rice:2,spirit_egg:1}, hunger:58, hp:6, rest:5, joy:8,
    desc:'鸡蛋打散入稻米，临熄火搅成金丝。家常饭，优先留给饿肚子的门人。',
  },
  mess_dairy: {
    name:'乳香薯泥', icon:'乳', route:'home', sec:10, portions:2, price:32,
    cost:{spirit_milk:1,spring_potato:1,green_bean:1}, hunger:62, hp:8, rest:23, joy:6,
    desc:'牛奶慢火收浓，拌入土豆和四季豆。适合给精力见底的门人换班。',
  },
  mess_broth: {
    name:'松露羊酪羹', icon:'羹', route:'home', stove:true, sec:15, portions:2, price:86,
    cost:{artisan_goat_cheese:1,wild_truffle:1,winter_root:1,jade_garlic:1},
    hunger:70, hp:32, rest:12, joy:24,
    desc:'羊奶酪融入松露和冬根，配上蒜末。优先照料伤员，也可用于犒劳同门。',
  },
  mess_watch: {
    name:'参香咸蛋羹', icon:'守', route:'watch', stove:true, sec:14, portions:2, price:48,
    cost:{duck_egg:1,rice:2,bloodginseng:1,winter_root:1}, hunger:54, hp:18,
    desc:'鸭蛋与赤血灵参煨成。血月整锅供给守山门人，每波回气血，保护持续到退潮。',
  },
  mess_flatbread: {
    name:'腌菜肉麦饼', icon:'饼', route:'march', sec:12, portions:3, price:38,
    cost:{meat:2,cyberwheat:1,artisan_pickles:1,golden_corn:1}, hunger:64, hp:12,
    desc:'灵麦和玉米压饼，夹上腌菜肉末。耐放的干粮，出征时每名参战门人可领取一份。',
  },
  mess_medicine: {
    name:'灵芝焖肉饭', icon:'药', route:'march', stove:true, sec:18, portions:2, price:56,
    cost:{artisan_duck_mayo:1,meat:1,lingzhi:1,crimson_tomato:1,rice:1}, hunger:56, hp:38,
    desc:'灵芝肉饭配番茄与鸭蛋酱。行军药膳，伤重时打开，一人一份。',
  },
});
export const KITCHEN_ITEMS = Object.freeze(Object.fromEntries(Object.entries(KITCHEN_MENU).map(
  ([id,{name,icon,price,hunger,hp,desc}]) => [id,{name,icon,uiIcon:'food',cat:'food',price,hunger,hp,desc}],
)));
export const KITCHEN_CATEGORIES = Object.freeze(Object.fromEntries(Object.keys(KITCHEN_ITEMS).map(id => [id,'consumable'])));
