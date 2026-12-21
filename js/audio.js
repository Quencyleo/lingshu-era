// 灵枢纪元 · 程序化国风自适应配乐 + 触感音效合成器
// 纯 Web Audio API，零外部音频依赖。
//
// 公开接口（向后兼容）：
//   new SoundEngine()
//   .play(type, opts?)      type: click sword gun magic mine harvest hit gong warn build dash boss tame coin
//                                 chop plant water cannon lightning meteor orbital achievement hurt
//                                 yamato_beam star_slash supernova plasma_laser shield_hit warp_jump
//                                 fish_bite fish_perfect reforge_anvil reforge_legend boss_telegraph boss_phase2 firework
//                                 combo_detonate overclock_on shield_reflect realm_portal wave_horn
//                                 formation_hum formation_hit formation_break boss_victory_hush
//                                 mine_granite mine_slate mine_copper mine_crystal cave_breakthrough warning_bell guardian_roar
//                                 orbital_charge orbital_lance_impact terraforming_quake railcannon_fire rocket_launch
//                                 vehicle_engine vehicle_ram bionic_toggle disassemble_clink silenced_shot drop_pod_boom
//                                 loot_pop loot_magnet_pickup dash_whoosh crit_crunch coop_join
//                                 combo_milestone blessing_pick chain_lightning frost_nova revive_chime rift_portal
//                                 realm_cleave_mountain realm_shatter_ground realm_sever_river monster_lunge raider_horn
//                                 sword_unsheath sword_flight charge_slash
//                           opts: { volume?: 0..2, pan?: -1..1, pitch?: 0.5..2, combo?: number, tier?: number }（可选）；亦提供 .playSfx(type, opts?) 别名
//   .startBgm() / .stopBgm()
//   .toggleMute() -> boolean muted
//   .setMood(mood, opts?)   mood: 'day' | 'night' | 'combat' | 'siege' | 'cavern' | 'space' | 'festival' | 'realm' | 'boss' | 'apex' | 'guardian' | 'cosmic_descent'（默认 'day'）
//   .setBossPhase(phase)    phase: 1 | 2 | 3（一阶紧张旋律 / 二阶强烈战鼓滚奏 / 三阶归宗重现开局首日古筝主旋律）
//   .setWeatherAmbience(w)  weatherId: 'clear' | 'rain' | 'fog' | 'snow' | 'blood'（灵雨柔和雨丝 + 远处低沉春雷）
//   .getMood() / .getBossPhase() / .getWeatherAmbience() / .setMuted(b) / .isMuted() / .setVolume(v) / .setMusicVolume(v) / .setSfxVolume(v) / .setAmbienceVolume(v)
//
// 信号链：
//   乐器音符 → musicBus → musicDuck → musicLP ─┐
//   环境雨景 → ambienceBus ────────────────────┼→ 压缩器 → 软削波 → masterGain(静音淡入淡出) → 输出
//   音效声部 → sfxBus ──────────────────────────┤
//   混响(程序化脉冲响应) / 回声(带反馈滤波延迟) ─┘

const D3 = 146.83;
const MAJ = [0, 2, 4, 7, 9];   // 宫 商 角 徵 羽（D 宫五声）
const MIN = [0, 3, 5, 7, 10];  // 羽调式色彩（D 小五声）
const LOOKAHEAD = 0.32;        // 调度前瞻（秒）
const TICK_MS = 50;

const MOODS = {
  day:      { bpm: 78,  steps: 8,  sub: 2, level: 0.85, lp: 9500,  rev: 0.22, echo: 1.5 },
  night:    { bpm: 54,  steps: 8,  sub: 2, level: 0.9,  lp: 5200,  rev: 0.42, echo: 1.5 },
  cavern:   { bpm: 50,  steps: 8,  sub: 2, level: 0.85, lp: 4200,  rev: 0.62, echo: 1.0 },
  combat:   { bpm: 126, steps: 16, sub: 4, level: 0.45, lp: 14000, rev: 0.14, echo: 3.0 },
  siege:    { bpm: 102, steps: 16, sub: 4, level: 0.48, lp: 14000, rev: 0.2,  echo: 3.0 },
  space:    { bpm: 112, steps: 16, sub: 4, level: 0.46, lp: 15500, rev: 0.36, echo: 3.0 },
  festival: { bpm: 108, steps: 16, sub: 4, level: 0.78, lp: 13500, rev: 0.28, echo: 2.0 },
  realm:    { bpm: 68,  steps: 16, sub: 4, level: 0.82, lp: 8200,  rev: 0.56, echo: 3.0 },
  boss:           { bpm: 132, steps: 16, sub: 4, level: 0.48, lp: 15000, rev: 0.24, echo: 2.0 },
  apex:           { bpm: 118, steps: 16, sub: 4, level: 0.48, lp: 15500, rev: 0.36, echo: 3.0 },
  guardian:       { bpm: 96,  steps: 16, sub: 4, level: 0.56, lp: 13500, rev: 0.44, echo: 3.0 },
  cosmic_descent: { bpm: 100, steps: 16, sub: 4, level: 0.50, lp: 15500, rev: 0.48, echo: 3.0 },
};
// 阶段直呼别名（支持 setMood('boss2') / setMood('apex_phase3') / setMood('guardian2') / setMood('cosmic_descent2') 等直观写法）
const MOOD_ALIAS = {
  boss1: ['boss', 1], boss_phase1: ['boss', 1],
  boss2: ['boss', 2], boss_phase2: ['boss', 2],
  boss3: ['boss', 3], boss_phase3: ['boss', 3],
  apex1: ['apex', 1], apex_phase1: ['apex', 1],
  apex2: ['apex', 2], apex_phase2: ['apex', 2],
  apex3: ['apex', 3], apex_phase3: ['apex', 3],
  apex_guizong: ['apex', 3], apex_homecoming: ['apex', 3],
  guardian1: ['guardian', 1], guardian_phase1: ['guardian', 1],
  guardian2: ['guardian', 2], guardian_phase2: ['guardian', 2],
  guardian3: ['guardian', 3], guardian_phase3: ['guardian', 3],
  cosmic_descent1: ['cosmic_descent', 1], cosmic_descent_phase1: ['cosmic_descent', 1],
  cosmic_descent2: ['cosmic_descent', 2], cosmic_descent_phase2: ['cosmic_descent', 2],
  cosmic_descent3: ['cosmic_descent', 3], cosmic_descent_phase3: ['cosmic_descent', 3],
  orbital_descent: ['cosmic_descent', 1], descent: ['cosmic_descent', 1],
};
const SFX_GAIN = 1.8; // 音效总线内部增益：保证打击反馈永远压过配乐
// 单项音效响度微调（离线渲染测得后平衡）
const TRIM = {
  click: 1.3, sword: 1.8, gun: 1.2, magic: 1.3, mine: 1.5, hit: 1.3, gong: 0.8, build: 1.5, dash: 1.5,
  boss: 0.8, chop: 1.3, plant: 1.8, water: 1.4, meteor: 0.8, orbital: 0.85, achievement: 0.9, hurt: 1.4,
  yamato_beam: 0.92, star_slash: 1.05, supernova: 0.82, plasma_laser: 1.25, shield_hit: 1.35, warp_jump: 1.15,
  fish_bite: 1.35, fish_perfect: 1.05, reforge_anvil: 1.15, reforge_legend: 0.9,
  boss_telegraph: 1.15, boss_phase2: 0.85, firework: 1.0,
  combo_detonate: 0.92, overclock_on: 1.08, shield_reflect: 1.25, realm_portal: 1.05, wave_horn: 0.9,
  formation_hum: 1.0, formation_hit: 1.2, formation_break: 0.88, boss_victory_hush: 0.96,
  mine_granite: 1.35, mine_slate: 2.0, mine_copper: 1.35, mine_crystal: 1.3,
  cave_breakthrough: 1.0, warning_bell: 0.95, guardian_roar: 0.85,
  orbital_charge: 1.0, orbital_lance_impact: 0.82, terraforming_quake: 0.9, railcannon_fire: 0.92,
  rocket_launch: 1.3, vehicle_engine: 1.15, vehicle_ram: 1.65, bionic_toggle: 1.95,
  disassemble_clink: 1.55, silenced_shot: 2.05, drop_pod_boom: 0.9,
  loot_pop: 2.15, loot_magnet_pickup: 2.25, dash_whoosh: 2.65, crit_crunch: 1.75, coop_join: 1.35,
  combo_milestone: 1.25, blessing_pick: 1.25, chain_lightning: 1.45, frost_nova: 1.45, revive_chime: 1.3, rift_portal: 1.15,
  realm_cleave_mountain: 1.0, realm_shatter_ground: 0.95, realm_sever_river: 1.0, monster_lunge: 1.45, raider_horn: 1.25,
  sword_unsheath: 1.35, sword_flight: 1.35, charge_slash: 1.75,
};

// 白昼：古筝和弦进行（五声度数，0 = D3）
const DAY_CHORDS = [[0, 2, 3], [-1, 0, 2], [1, 3, 4], [3, 4, 6], [0, 2, 3], [3, 4, 6], [-1, 0, 2], [0, 2, 3]];
const DAY_ARPS = [
  [0, 1, 2, 3, 4, 3, 2, 1],
  [0, 2, 4, 5, 4, 2, 3, 1],
  [0, 1, 2, 4, 3, 2, null, 1],
  [0, 2, 3, 5, null, 4, 2, 1],
  [0, 1, 3, 2, 4, 5, 4, 2],
];
// 夜晚：羽调幽远进行
const NIGHT_CHORDS = [[-1, 0, 2], [1, 3, 4], [-1, 0, 2], [2, 3, 4]];

// 战鼓谱：B=大鼓 M=中鼓 r=鼓边 c=小镲 .=休止
const DRUMS = {
  combat: ['B.rBM.r.B.rBM.rM', 'B.rBM.r.B.rBMcrM', 'B.rBM.r.B.rBM.rM', 'B.rBM.r.B.MMMMMM'],
  siege:  ['B..rB.rMB..rB.MM', 'B..rBcrMB..rB.MM', 'B..rB.rMB..rBcMM', 'B.B.B.B.BMBMMMMM'],
  space:  ['B..rB.M.B.rBM.rM', 'B..rB.M.B.rBMcrM', 'B.r.B.M.B.rBM.M.', 'B.rBM.M.BMBMMMMM'],
  boss:     ['B.rBM.rBB.rBM.rM', 'B.rBMcrBB.rBM.MM', 'B.rBM.rBB.rBMcrM', 'B.BMB.BMBMMMMMMM'],
  apex:           ['B..rB.M.B.rBM.rM', 'B.rBM.M.B.rBMcrM', 'B.r.B.M.B.rBM.MM', 'B.BMB.BMBMMMMMMM'],
  guardian:       ['B...r.B.M.B..rM.', 'B...r.B.M.B.crM.', 'B..r..B.M.B..rMM', 'B.B.M.B.M.BMMMMM'],
  cosmic_descent: ['B...B.r.M.B..rM.', 'B...B.r.M.B.crMM', 'B..rB.M.B.rBM.rM', 'B.B.M.B.BMBMMMMM'],
};
// 战斗低音铜管riff [步, 度数, 时值步]（D 小五声，0 = D2）
const RIFF_COMBAT = [[0, 0, 2], [3, 0, 1], [4, 2, 2], [6, 0, 1], [8, 3, 2], [11, 2, 1], [12, 1, 2], [14, 0, 2]];
const RIFF_SIEGE = [[0, 0, 4], [6, 0, 2], [8, -1, 3], [11, 0, 1], [12, 2, 4]];
const RIFF_ROOTS = [0, 0, -1, -2];
// 英雄唢呐主旋律（D 小五声，0 = D4）
const LEAD = [
  [[0, 3, 6], [6, 4, 2], [8, 5, 8]],
  [[0, 6, 4], [4, 5, 4], [8, 4, 4], [12, 3, 4]],
  [[0, 2, 6], [6, 3, 2], [8, 4, 8]],
  [[0, 5, 12], [12, 4, 2], [14, 3, 2]],
];
// 深空舰队决战：8小节史诗进行（D→C→F→G→D→C→G→A，D小五声度数）
const SPACE_ROOTS = [0, -1, 1, 2, 0, -1, 2, 3];
const SPACE_ARPS = [
  [0, null, 2, null, 3, 5, null, 3, 0, null, 2, 5, 6, null, 3, null],
  [0, null, 3, 5, null, 7, 5, null, 0, null, 2, null, 4, 6, 5, null],
];
const SPACE_BELLS = [
  [[0, 5], [8, 3], [12, 4]],
  [[0, 4], [6, 5], [12, 2]],
  [[0, 6], [8, 5], [12, 3]],
  [[0, 5], [4, 6], [8, 7], [12, 5]],
];
const SPACE_LEAD = [
  [[0, 5, 6], [6, 6, 2], [8, 7, 6], [14, 6, 2]],
  [[0, 5, 4], [4, 4, 4], [8, 3, 8]],
  [[0, 6, 6], [6, 7, 2], [8, 8, 8]],
  [[0, 7, 4], [4, 6, 4], [8, 5, 8]],
];
// 佳节欢庆：8小节明亮宫调式进行（D→A→E→F#→D→B→A→D，D大五声度数）
const FEST_CHORDS = [
  [0, 2, 3], [3, 4, 5], [1, 3, 4], [2, 3, 5],
  [0, 2, 3], [4, 5, 6], [3, 4, 6], [0, 2, 3],
];
const FEST_ARPS = [
  [0, null, 2, 3, 5, null, 3, 2, 0, null, 3, 5, 4, null, 2, null],
  [0, null, 3, 2, 4, null, 5, 3, 0, null, 2, 4, 5, null, 3, null],
];
// 清脆竹笛欢快主旋律（[步, D大五声度数, 时值步]，0 = D3 → 10 = D5）
const FEST_FLUTE = [
  [[0, 10, 3], [3, 11, 1], [4, 12, 4], [8, 13, 3], [11, 12, 1], [12, 10, 4]],
  [[0, 13, 4], [4, 14, 2], [6, 13, 2], [8, 12, 4], [12, 11, 4]],
  [[0, 12, 3], [3, 13, 1], [4, 15, 4], [8, 14, 2], [10, 13, 2], [12, 12, 4]],
  [[0, 13, 4], [4, 12, 2], [6, 11, 2], [8, 10, 6]],
  [[0, 15, 3], [3, 14, 1], [4, 13, 4], [8, 12, 2], [10, 13, 2], [12, 15, 4]],
  [[0, 14, 4], [4, 13, 2], [6, 12, 2], [8, 13, 4], [12, 11, 4]],
  [[0, 12, 2], [2, 13, 2], [4, 14, 4], [8, 15, 4], [12, 13, 4]],
  [[0, 12, 3], [3, 11, 1], [4, 10, 8]],
];
const FEST_BELLS = [
  [[0, 10], [8, 13]],
  [[0, 13], [8, 12]],
  [[0, 12], [8, 15]],
  [[0, 13], [8, 10], [12, 13]],
];
const FEST_PERC = ['M..r.rM.M..r.rc.', 'M..r.rM.M.rM.rM.'];
// 秘境探索：8小节幽玄持续音进行 + 古琴泛音点阵 + 空灵玉磬（D小五声）
const REALM_ROOTS = [0, 0, -1, -2, 0, 1, -1, -2];
const REALM_HARMONICS = [
  [[0, 5], [3, 7], [6, 8], [10, 7], [13, 5]],
  [[0, 8], [4, 7], [9, 5], [12, 4]],
  [[0, 7], [3, 8], [7, 10], [11, 8], [14, 7]],
  [[0, 5], [6, 4], [10, 3], [14, 5]],
];
const REALM_QING = [
  [[4, 10], [12, 13]],
  [[8, 12]],
  [[4, 13], [12, 10]],
  [[6, 12], [14, 15]],
];
// Boss 专属紧张对决旋律（D小五声，凌厉紧迫切分进行）
const BOSS_ROOTS = [0, 0, -1, 1, 0, -2, -1, 3];
const BOSS_RIFF = [[0, 0, 2], [2, 0, 1], [3, 1, 1], [4, 0, 2], [6, -1, 2], [8, 2, 2], [10, 1, 2], [12, 0, 2], [14, -1, 2]];
const BOSS_LEAD = [
  [[0, 5, 3], [3, 6, 1], [4, 5, 2], [6, 3, 2], [8, 4, 4], [12, 3, 2], [14, 2, 2]],
  [[0, 3, 4], [4, 5, 2], [6, 6, 2], [8, 7, 6], [14, 6, 2]],
  [[0, 8, 3], [3, 7, 1], [4, 6, 4], [8, 5, 3], [11, 4, 1], [12, 3, 4]],
  [[0, 4, 4], [4, 5, 4], [8, 6, 4], [12, 5, 4]],
];
// 归宗三阶乐章：深空交响中重现开局首日古筝主旋律（对应 DAY_CHORDS 与首日 D 大五声核心主题）
const APEX_HOME_FLUTE = [
  [[0, 10, 8], [8, 12, 8]],
  [[0, 13, 6], [6, 12, 2], [8, 10, 8]],
  [[0, 11, 6], [6, 12, 2], [8, 13, 8]],
  [[0, 14, 6], [6, 13, 2], [8, 12, 8]],
];
// 太古山灵交锋：编钟 + 古笛 + 深沉战鼓（8小节远古祭礼五声进行，D小五声）
const GUARDIAN_ROOTS = [0, 0, -1, -2, 1, 0, -1, 3];
const GUARDIAN_BELLS = [
  [[0, 5], [6, 8], [10, 7]],
  [[0, 7], [6, 5], [12, 4]],
  [[0, 8], [6, 10], [10, 8], [14, 7]],
  [[0, 5], [4, 7], [8, 8], [12, 5]],
];
const GUARDIAN_FLUTE = [
  [[0, 10, 6], [6, 12, 4], [10, 11, 6]],
  [[0, 10, 4], [4, 8, 6], [10, 7, 6]],
  [[0, 11, 6], [6, 12, 4], [10, 13, 6]],
  [[0, 12, 4], [4, 11, 4], [8, 10, 8]],
];
// 天外临凡：日蚀母舰降临 8 小节史诗进行（D→C→B♭/A→G→D→F→C→A，低沉引力铜管+极光星碎+编钟反击）
const DESCENT_ROOTS = [0, -1, -2, -3, 0, 1, -1, -2];
const DESCENT_ARPS = [
  [12, null, 10, null, 8, null, 7, 5, 10, null, 8, null, 7, null, 5, null],
  [13, null, 11, 10, null, 8, 7, null, 12, null, 10, null, 8, 7, null, null],
];
const DESCENT_LEAD = [
  [[0, 5, 8], [8, 7, 4], [12, 6, 4]],
  [[0, 5, 6], [6, 3, 2], [8, 2, 8]],
  [[0, 7, 6], [6, 8, 2], [8, 10, 8]],
  [[0, 8, 4], [4, 7, 4], [8, 5, 8]],
];

// 新旧键名别名（方便其他模块调用直觉名称）
const ALIAS = {
  explosion: 'cannon', bomb: 'cannon', boom: 'cannon',
  thunder: 'lightning', zap: 'lightning', shock: 'lightning',
  laser: 'orbital', beam: 'orbital',
  levelup: 'achievement', quest: 'achievement', unlock: 'achievement',
  axe: 'chop', tree: 'chop', wood: 'chop',
  seed: 'plant', sow: 'plant', irrigate: 'water', splash: 'water',
  damage: 'hurt', pickaxe: 'mine', ore: 'mine',
  yamato: 'yamato_beam', star_cannon: 'yamato_beam',
  sword_rain: 'star_slash', dimension_slash: 'star_slash',
  nova: 'supernova', big_bang: 'supernova',
  plasma: 'plasma_laser', space_laser: 'plasma_laser',
  shield: 'shield_hit', deflect: 'shield_hit',
  warp: 'warp_jump', blink: 'warp_jump', teleport: 'warp_jump',
  bite: 'fish_bite', fishing_bite: 'fish_bite',
  catch_perfect: 'fish_perfect',
  anvil: 'reforge_anvil', forge: 'reforge_anvil', reforge: 'reforge_anvil',
  legend_forge: 'reforge_legend',
  telegraph: 'boss_telegraph',
  phase2: 'boss_phase2', roar: 'boss_phase2',
  fireworks: 'firework',
  combo: 'combo_detonate', detonate: 'combo_detonate', shatter: 'combo_detonate',
  overclock: 'overclock_on', overdrive: 'overclock_on',
  reflect: 'shield_reflect', parry: 'shield_reflect',
  portal: 'realm_portal', realm_enter: 'realm_portal',
  horn: 'wave_horn', blood_horn: 'wave_horn', wave_warn: 'wave_horn',
  array_hum: 'formation_hum', formation_on: 'formation_hum',
  array_hit: 'formation_hit', dome_hit: 'formation_hit',
  array_break: 'formation_break', pillar_break: 'formation_break',
  victory_hush: 'boss_victory_hush', apex_victory: 'boss_victory_hush',
  granite: 'mine_granite', slate: 'mine_slate', copper_ore: 'mine_copper', crystal_ore: 'mine_crystal',
  cavern_open: 'cave_breakthrough', breakthrough: 'cave_breakthrough',
  pass_bell: 'warning_bell', alarm_bell: 'warning_bell',
  mountain_roar: 'guardian_roar', spirit_roar: 'guardian_roar',
  lance_charge: 'orbital_charge', lance_impact: 'orbital_lance_impact', orbital_impact: 'orbital_lance_impact',
  quake: 'terraforming_quake', terraform: 'terraforming_quake',
  railcannon: 'railcannon_fire', railgun: 'railcannon_fire',
  rocket: 'rocket_launch', launch: 'rocket_launch',
  engine: 'vehicle_engine', ram: 'vehicle_ram',
  bionic: 'bionic_toggle', implant: 'bionic_toggle',
  salvage: 'disassemble_clink', disassemble: 'disassemble_clink',
  silenced: 'silenced_shot', suppressed: 'silenced_shot',
  drop_pod: 'drop_pod_boom', pod_impact: 'drop_pod_boom',
  loot_burst: 'loot_pop',
  loot_pickup: 'loot_magnet_pickup', magnet_pickup: 'loot_magnet_pickup', pickup: 'loot_magnet_pickup',
  dodge: 'dash_whoosh', roll: 'dash_whoosh', whoosh: 'dash_whoosh',
  crit: 'crit_crunch', critical: 'crit_crunch', crit_hit: 'crit_crunch',
  player_join: 'coop_join', room_join: 'coop_join', friend_join: 'coop_join',
  streak_milestone: 'combo_milestone', kill_streak: 'combo_milestone',
  boon_pick: 'blessing_pick', card_pick: 'blessing_pick', rift_blessing: 'blessing_pick',
  chain_zap: 'chain_lightning', arc_lightning: 'chain_lightning',
  frost_ring: 'frost_nova', ice_nova: 'frost_nova', freeze: 'frost_nova',
  revive: 'revive_chime', rescue: 'revive_chime', coop_revive: 'revive_chime',
  rift_enter: 'rift_portal', rift_open: 'rift_portal', expedition_start: 'rift_portal',
  cleave_mountain: 'realm_cleave_mountain', split_mountain: 'realm_cleave_mountain',
  shatter_ground: 'realm_shatter_ground', earth_shatter: 'realm_shatter_ground', ground_rift: 'realm_shatter_ground',
  sever_river: 'realm_sever_river', part_water: 'realm_sever_river', evaporate_water: 'realm_sever_river',
  lunge: 'monster_lunge', pounce: 'monster_lunge', zombie_lunge: 'monster_lunge',
  bandit_horn: 'raider_horn', rally_horn: 'raider_horn', reinforce_horn: 'raider_horn',
  unsheath: 'sword_unsheath', sword_draw: 'sword_unsheath', draw_sword: 'sword_unsheath',
  fly_sword: 'sword_flight', sword_glide: 'sword_flight', flying_sword_on: 'sword_flight',
  lotus_slash: 'charge_slash', charged_slash: 'charge_slash', sword_wave: 'charge_slash',
};
// 每种音效最小触发间隔（毫秒），防止机枪式叠音爆音
const THROTTLE = {
  click: 25, sword: 45, gun: 45, magic: 55, mine: 40, harvest: 50, hit: 35, gong: 160, warn: 220,
  build: 50, dash: 80, boss: 400, tame: 200, coin: 40, chop: 40, plant: 60, water: 90, cannon: 70,
  lightning: 70, meteor: 90, orbital: 160, achievement: 300, hurt: 110,
  yamato_beam: 180, star_slash: 160, supernova: 320, plasma_laser: 50, shield_hit: 55, warp_jump: 100,
  fish_bite: 120, fish_perfect: 200, reforge_anvil: 90, reforge_legend: 300,
  boss_telegraph: 160, boss_phase2: 450, firework: 110,
  combo_detonate: 140, overclock_on: 240, shield_reflect: 65, realm_portal: 220, wave_horn: 400,
  formation_hum: 260, formation_hit: 70, formation_break: 280, boss_victory_hush: 600,
  mine_granite: 42, mine_slate: 42, mine_copper: 42, mine_crystal: 45,
  cave_breakthrough: 240, warning_bell: 350, guardian_roar: 450,
  orbital_charge: 280, orbital_lance_impact: 220, terraforming_quake: 260, railcannon_fire: 180,
  rocket_launch: 350, vehicle_engine: 140, vehicle_ram: 90, bionic_toggle: 75,
  disassemble_clink: 70, silenced_shot: 45, drop_pod_boom: 160,
  loot_pop: 26, loot_magnet_pickup: 22, dash_whoosh: 55, crit_crunch: 42, coop_join: 180,
  combo_milestone: 140, blessing_pick: 160, chain_lightning: 48, frost_nova: 75, revive_chime: 220, rift_portal: 200,
  realm_cleave_mountain: 140, realm_shatter_ground: 160, realm_sever_river: 180, monster_lunge: 75, raider_horn: 260,
  sword_unsheath: 140, sword_flight: 150, charge_slash: 95,
};
const CRITICAL = new Set([
  'achievement', 'boss', 'gong', 'warn', 'hurt', 'click',
  'yamato_beam', 'star_slash', 'supernova', 'warp_jump',
  'fish_bite', 'fish_perfect', 'reforge_legend', 'boss_telegraph', 'boss_phase2',
  'combo_detonate', 'overclock_on', 'realm_portal', 'wave_horn',
  'formation_hum', 'formation_break', 'boss_victory_hush',
  'cave_breakthrough', 'warning_bell', 'guardian_roar',
  'orbital_charge', 'orbital_lance_impact', 'terraforming_quake',
  'railcannon_fire', 'rocket_launch', 'drop_pod_boom',
  'crit_crunch', 'coop_join',
  'combo_milestone', 'blessing_pick', 'revive_chime', 'rift_portal',
  'realm_cleave_mountain', 'realm_shatter_ground', 'realm_sever_river', 'raider_horn',
  'sword_unsheath', 'charge_slash',
]);

const R = (amt = 0.08) => 1 + (Math.random() - 0.5) * amt;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const pf = (scale, deg, base = D3) => {
  const n = scale.length;
  const oct = Math.floor(deg / n);
  const idx = ((deg % n) + n) % n;
  return base * Math.pow(2, oct + scale[idx] / 12);
};

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.brownBuffer = null;
    this.pinkBuffer = null;
    this.muted = false;
    this.volume = 0.9;
    this.musicVolume = 1.0;
    this.sfxVolume = 1.0;
    this.ambienceVolume = 1.0;

    this.bgmTimer = null;
    this.bgmStep = 0;      // 兼容旧字段
    this.bgmPhraseIdx = 0; // 兼容旧字段

    this._mood = 'day';
    this._wantMood = 'day';
    this._wantSince = 0;
    this._bossPhase = 1;
    this._victoryHushUntil = 0;
    this._victorySilenceUntil = 0;
    this._skipDuck = false;
    this._weather = 'clear';
    this._rainNodes = null;
    this._nextThunderAt = 0;
    this._nextT = 0;
    this._barStep = 0;
    this._bar = 0;
    this._arp = DAY_ARPS[0];
    this._mel = 10;
    this._erhuMel = 5;
    this._voices = 0;
    this._last = {};
    this._lootCombo = 0;
    this._lastLootMs = 0;

    // 兼容旧字段：五声音阶表
    this.scale = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];
    this.bassScale = [146.83, 164.81, 185.0, 220.0, 246.94];
  }

  // ───────────────────────── 初始化 / 总线 ─────────────────────────

  _ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        this._buildGraph();
      } catch (e) {
        this.ctx = null;
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _buildGraph() {
    const ctx = this.ctx;
    this._initNoiseBuffer();

    // 主输出：压缩器 → 软削波 → 主音量
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.volume;
    this.masterGain.connect(ctx.destination);

    this.limiter = ctx.createWaveShaper();
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      const ax = Math.abs(x);
      curve[i] = ax <= 0.7 ? x : Math.sign(x) * (0.7 + 0.3 * Math.tanh((ax - 0.7) / 0.3));
    }
    this.limiter.curve = curve;
    this.limiter.oversample = '2x';
    this.limiter.connect(this.masterGain);

    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16;
    this.comp.knee.value = 12;
    this.comp.ratio.value = 3.5;
    this.comp.attack.value = 0.005;
    this.comp.release.value = 0.25;
    this.comp.connect(this.limiter);

    // 混响：程序化脉冲响应
    this.reverbIn = ctx.createGain();
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._makeIR(2.8, 2.6);
    const revOut = ctx.createGain();
    revOut.gain.value = 0.85;
    this.reverbIn.connect(this.reverb);
    this.reverb.connect(revOut);
    revOut.connect(this.comp);

    // 回声：带滤波反馈的延迟线（洞穴 / 竹林空谷感）
    this.echoIn = ctx.createGain();
    this.echoDelay = ctx.createDelay(2.0);
    this.echoDelay.delayTime.value = 0.58;
    const echoLP = ctx.createBiquadFilter();
    echoLP.type = 'lowpass';
    echoLP.frequency.value = 2800;
    const echoFb = ctx.createGain();
    echoFb.gain.value = 0.38;
    const echoOut = ctx.createGain();
    echoOut.gain.value = 0.6;
    this.echoIn.connect(this.echoDelay);
    this.echoDelay.connect(echoLP);
    echoLP.connect(echoFb);
    echoFb.connect(this.echoDelay);
    echoLP.connect(echoOut);
    echoOut.connect(this.comp);
    this._send(echoOut, 0.25, this.reverbIn);

    // 音乐总线
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVolume * MOODS[this._mood].level;
    this.musicDuck = ctx.createGain();
    this.musicLP = ctx.createBiquadFilter();
    this.musicLP.type = 'lowpass';
    this.musicLP.frequency.value = MOODS[this._mood].lp;
    this.musicLP.Q.value = 0.5;
    this.musicBus.connect(this.musicDuck);
    this.musicDuck.connect(this.musicLP);
    this.musicLP.connect(this.comp);
    this.musicRev = ctx.createGain();
    this.musicRev.gain.value = MOODS[this._mood].rev;
    this.musicLP.connect(this.musicRev);
    this.musicRev.connect(this.reverbIn);

    // 音效总线
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxVolume * SFX_GAIN;
    this.sfxBus.connect(this.comp);
    this._send(this.sfxBus, 0.08, this.reverbIn);

    // 环境声景总线（灵雨细丝与远处春雷：极低音量柔滑滤波，随静音自动启停）
    this.ambienceBus = ctx.createGain();
    this.ambienceBus.gain.value = 0;
    this.ambienceBus.connect(this.comp);
    this._send(this.ambienceBus, 0.14, this.reverbIn);
    if (this._weather === 'rain') {
      this._updateWeatherAmbience(0.6);
    }
  }

  _initNoiseBuffer() {
    if (!this.ctx || this.noiseBuffer) return;
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * 2);
    const white = this.ctx.createBuffer(1, len, rate);
    const brown = this.ctx.createBuffer(1, len, rate);
    const w = white.getChannelData(0);
    const b = brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const r = Math.random() * 2 - 1;
      w[i] = r;
      last = (last + 0.02 * r) / 1.02;
      b[i] = last * 3.5;
    }
    this.noiseBuffer = white;
    this.brownBuffer = brown;

    // 4 秒无缝循环立体声粉红噪声（温润自然雨丝基底，无高频刺耳杂音）
    const pLen = Math.floor(rate * 4);
    const fade = Math.min(Math.floor(rate * 0.25), Math.floor(pLen / 8));
    const pink = this.ctx.createBuffer(2, pLen, rate);
    for (let ch = 0; ch < 2; ch++) {
      const out = pink.getChannelData(ch);
      const tmp = new Float32Array(pLen + fade);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < pLen + fade; i++) {
        const x = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + x * 0.0555179;
        b1 = 0.99332 * b1 + x * 0.0750759;
        b2 = 0.96900 * b2 + x * 0.1538520;
        b3 = 0.86650 * b3 + x * 0.3104856;
        b4 = 0.55000 * b4 + x * 0.5329522;
        b5 = -0.7616 * b5 - x * 0.0168980;
        tmp[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11;
        b6 = x * 0.115926;
      }
      for (let i = 0; i < pLen; i++) {
        if (i < fade) {
          const k = 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
          out[i] = tmp[i] * k + tmp[pLen + i] * (1 - k);
        } else {
          out[i] = tmp[i];
        }
      }
    }
    this.pinkBuffer = pink;
  }

  _makeIR(sec, decay) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * sec);
    const buf = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const tt = i / len;
        const nz = Math.random() * 2 - 1;
        lp += (nz - lp) * (0.18 + 0.7 * (1 - tt)); // 尾音逐渐变暗
        d[i] = lp * Math.pow(1 - tt, decay);
      }
      // 早期反射
      for (let k = 0; k < 6; k++) {
        const idx = Math.floor(rate * (0.008 + Math.random() * 0.07));
        if (idx < len) d[idx] += (Math.random() < 0.5 ? -1 : 1) * (0.5 - k * 0.06);
      }
    }
    return buf;
  }

  _out() {
    return this.sfxBus || this.masterGain || this.ctx.destination;
  }

  _track(node) {
    this._voices++;
    node.onended = () => { this._voices = Math.max(0, this._voices - 1); };
  }

  _send(node, amt, target) {
    if (!amt || !target) return;
    const g = this.ctx.createGain();
    g.gain.value = amt;
    node.connect(g);
    g.connect(target);
  }

  _pan(dest, pan) {
    if (!pan || !this.ctx.createStereoPanner) return dest;
    const p = this.ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    p.connect(dest);
    return p;
  }

  _voice(vol = 1, pan = 0, rev = 0, echo = 0) {
    const g = this.ctx.createGain();
    g.gain.value = vol;
    g.connect(this._pan(this.sfxBus, pan));
    if (rev) this._send(g, rev, this.reverbIn);
    if (echo) this._send(g, echo, this.echoIn);
    return g;
  }

  // ───────────────────────── 基础合成原语 ─────────────────────────

  // 振荡器：频率扫掠 + 快起指数衰减包络 + 可选滤波器
  _osc(dest, o) {
    const ctx = this.ctx;
    const t = o.t;
    const dur = Math.max(0.02, o.dur);
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    const f0 = Math.max(20, o.f0);
    const f1 = Math.max(20, o.f1 == null ? o.f0 : o.f1);
    osc.frequency.value = f0;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) {
      const gt = t + Math.max(0.005, o.glide == null ? dur : o.glide);
      if (o.lin) osc.frequency.linearRampToValueAtTime(f1, gt);
      else osc.frequency.exponentialRampToValueAtTime(f1, gt);
    }
    if (o.detune) osc.detune.setValueAtTime(o.detune, t);

    const g = ctx.createGain();
    const atk = Math.max(0.001, Math.min(o.atk == null ? 0.006 : o.atk, dur * 0.5));
    const vol = Math.max(0.0002, o.vol);
    g.gain.value = 0;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + atk);
    if (o.hold) g.gain.setValueAtTime(vol, t + Math.min(dur * 0.9, atk + o.hold));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    let head = osc;
    if (o.filter) {
      const fl = ctx.createBiquadFilter();
      fl.type = o.filter.type || 'lowpass';
      fl.Q.value = o.filter.q == null ? 0.8 : o.filter.q;
      fl.frequency.value = o.filter.f0;
      fl.frequency.setValueAtTime(o.filter.f0, t);
      if (o.filter.f1 && o.filter.f1 !== o.filter.f0) {
        fl.frequency.exponentialRampToValueAtTime(o.filter.f1, t + (o.filter.time || dur));
      }
      if (o.filter.gain != null) fl.gain.value = o.filter.gain;
      osc.connect(fl);
      head = fl;
    }
    head.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.05);
    this._track(osc);
    return osc;
  }

  // 滤波噪声：带通/低通/高通 + 三点扫频
  _nz(dest, o) {
    const ctx = this.ctx;
    const t = o.t;
    const dur = Math.max(0.01, o.dur);
    const src = ctx.createBufferSource();
    src.buffer = o.brown ? this.brownBuffer : this.noiseBuffer;
    src.loop = true;
    const fl = ctx.createBiquadFilter();
    fl.type = o.ftype || 'bandpass';
    fl.Q.value = o.q == null ? 1 : o.q;
    const f0 = o.f0 || 1000;
    const f1 = o.f1 || f0;
    fl.frequency.value = f0;
    fl.frequency.setValueAtTime(f0, t);
    if (o.fm) fl.frequency.exponentialRampToValueAtTime(o.fm, t + dur * 0.4);
    if (f1 !== f0 || o.fm) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);

    const g = ctx.createGain();
    g.gain.value = 0;
    if (o.env) {
      o.env(g.gain, t, dur);
    } else {
      const atk = Math.max(0.001, Math.min(o.atk == null ? 0.01 : o.atk, dur * 0.5));
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, o.vol), t + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    }
    src.connect(fl);
    fl.connect(g);
    g.connect(dest);
    const off = Math.random() * Math.max(0, src.buffer.duration - 0.1);
    src.start(t, off);
    src.stop(t + dur + 0.05);
    this._track(src);
    return src;
  }

  // 电弧噼啪：随机门控高频噪声
  _crackle(dest, t, dur, vol) {
    const step = 0.011;
    this._nz(dest, {
      t, dur, ftype: 'highpass', f0: 2200, q: 0.7,
      env: (p, t0, d) => {
        p.setValueAtTime(0, t0);
        const n = Math.max(1, Math.floor(d / step));
        for (let i = 0; i < n; i++) {
          const e = 1 - i / n;
          p.setValueAtTime(Math.random() < 0.55 ? vol * e * (0.35 + Math.random() * 0.65) : 0, t0 + i * step);
        }
        p.setValueAtTime(0, t0 + d);
      },
    });
  }

  // ───────────────────────── 国风乐器 ─────────────────────────

  // 古筝拨弦：三角波基音 + 2/3 次泛音 + 指甲拨弦噪声 + 由明转润滤波 + 可选揉弦
  _pluck(freq, vol = 0.06, dur = 0.8, when, dest, pan = 0, vib = false) {
    const ctx = this.ctx || this._ensure();
    if (!ctx) return;
    const t = when == null ? ctx.currentTime : when;
    const out = this._pan(dest || this.musicBus || this._out(), pan);

    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = 0.9;
    fl.frequency.value = Math.min(7000, freq * 7);
    fl.frequency.setValueAtTime(Math.min(7000, freq * 7), t);
    fl.frequency.exponentialRampToValueAtTime(Math.max(600, freq * 1.7), t + Math.max(0.12, dur * 0.6));
    fl.connect(out);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(fl);

    if (vib && dur > 1.0) {
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = 5.2;
      lg.gain.setValueAtTime(0, t);
      lg.gain.setValueAtTime(0, t + 0.3);
      lg.gain.linearRampToValueAtTime(14, t + 0.75);
      lfo.connect(lg);
      lg.connect(osc.detune);
      lfo.start(t);
      lfo.stop(t + dur + 0.05);
      this._track(lfo);
    }
    osc.start(t);
    osc.stop(t + dur + 0.05);
    this._track(osc);

    this._osc(fl, { type: 'sine', f0: freq * 2.003, t, dur: Math.max(0.1, dur * 0.45), vol: vol * 0.28, atk: 0.004 });
    this._osc(fl, { type: 'sine', f0: freq * 3.01, t, dur: Math.max(0.08, dur * 0.22), vol: vol * 0.12, atk: 0.003 });
    this._nz(out, { t, dur: 0.028, vol: vol * 0.32, ftype: 'bandpass', f0: Math.min(6500, freq * 4), q: 2.2, atk: 0.001 });
  }

  // 竹笛 / 洞箫：倚音滑入 + 延迟颤音 + 气息噪声
  _flute(freq, vol = 0.02, dur = 2.6, when) {
    const ctx = this.ctx || this._ensure();
    if (!ctx) return;
    const t = when == null ? ctx.currentTime : when;
    const out = ctx.createGain();
    out.gain.value = 1;
    out.connect(this._pan(this.musicBus || this._out(), 0.25));
    this._send(out, 0.22, this.echoIn);

    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = 2600;
    fl.connect(out);

    const attack = Math.min(0.35, dur * 0.22);
    const env = ctx.createGain();
    env.gain.value = 0;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + attack);
    env.gain.linearRampToValueAtTime(vol * 0.82, t + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    env.connect(fl);

    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 4.8;
    lg.gain.setValueAtTime(0, t);
    lg.gain.setValueAtTime(0, t + dur * 0.3);
    lg.gain.linearRampToValueAtTime(freq * 0.007, t + dur * 0.55);
    lfo.connect(lg);

    [[1, 1], [2, 0.16], [3, 0.06]].forEach(([m, a]) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq * m * 0.97, t);
      o.frequency.linearRampToValueAtTime(freq * m, t + 0.12);
      og.gain.value = a;
      lg.connect(o.frequency);
      o.connect(og);
      og.connect(env);
      o.start(t);
      o.stop(t + dur + 0.05);
      this._track(o);
    });
    lfo.start(t);
    lfo.stop(t + dur + 0.05);
    this._track(lfo);

    // 气息：起音吐字更明显，之后细细的气流
    this._nz(out, {
      t, dur, ftype: 'bandpass', f0: freq * 2, q: 5,
      env: (p, t0, d) => {
        p.setValueAtTime(0.0001, t0);
        p.linearRampToValueAtTime(vol * 0.5, t0 + 0.05);
        p.linearRampToValueAtTime(vol * 0.16, t0 + 0.25);
        p.exponentialRampToValueAtTime(0.0001, t0 + d);
      },
    });
  }

  // 二胡：双锯齿 + 琴筒共鸣峰 + 滑音 + 延迟揉弦 + 弓毛噪声
  _erhu(freq, vol, dur, t, drone = false) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 1;
    out.connect(this._pan(this.musicBus, -0.2));
    this._send(out, 0.12, this.echoIn);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 170;
    const body = ctx.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.value = 950;
    body.Q.value = 1.1;
    body.gain.value = 6;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = drone ? 1500 : 2500;
    hp.connect(body);
    body.connect(lp);

    const env = ctx.createGain();
    const atk = Math.min(drone ? 1.2 : 0.28, dur * 0.3);
    env.gain.value = 0;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + atk);
    env.gain.linearRampToValueAtTime(vol * 0.78, t + dur * 0.5);
    env.gain.linearRampToValueAtTime(vol * 0.92, t + dur * 0.75);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    lp.connect(env);
    env.connect(out);

    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = drone ? 4.2 : 5.3;
    lg.gain.setValueAtTime(0, t);
    lg.gain.setValueAtTime(0, t + Math.min(0.35, dur * 0.3));
    lg.gain.linearRampToValueAtTime(freq * (drone ? 0.004 : 0.012), t + Math.min(0.9, dur * 0.6));
    lfo.connect(lg);

    [-4, 4].forEach((dt) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.detune.value = dt;
      o.frequency.setValueAtTime(freq * (drone ? 1 : 0.95), t);
      o.frequency.linearRampToValueAtTime(freq, t + 0.18);
      lg.connect(o.frequency);
      o.connect(hp);
      o.start(t);
      o.stop(t + dur + 0.05);
      this._track(o);
    });
    lfo.start(t);
    lfo.stop(t + dur + 0.05);
    this._track(lfo);

    this._nz(out, { t, dur, vol: vol * 0.1, ftype: 'bandpass', f0: Math.min(5000, freq * 4), q: 3, atk: atk });
  }

  // 古琴：温润低音拨弦带吟猱下滑；harmonic=true 时为清透空灵泛音（支持立体声定位与回声）
  _guqin(freq, vol, dur, t, harmonic = false, pan = -0.1, echo = 0) {
    const out = this.ctx.createGain();
    out.gain.value = 1;
    out.connect(this._pan(this.musicBus, pan));
    if (echo || harmonic) this._send(out, echo || 0.36, this.echoIn);
    if (harmonic) {
      this._osc(out, { type: 'sine', f0: freq * 2, t, dur, vol, atk: 0.003 });
      this._osc(out, { type: 'sine', f0: freq * 4.006, t, dur: dur * 0.48, vol: vol * 0.28, atk: 0.003 });
      this._nz(out, { t, dur: 0.016, vol: vol * 0.16, ftype: 'bandpass', f0: Math.min(6000, freq * 6), q: 3.0, atk: 0.001 });
      return;
    }
    const filter = { type: 'lowpass', f0: Math.min(4000, freq * 5), f1: Math.max(260, freq * 1.4), time: dur * 0.5, q: 0.7 };
    this._osc(out, { type: 'triangle', f0: freq, f1: freq * 0.985, t, dur, vol, atk: 0.008, filter });
    this._osc(out, { type: 'sine', f0: freq * 2, f1: freq * 1.97, t, dur: dur * 0.5, vol: vol * 0.35, atk: 0.006 });
    this._nz(out, { t, dur: 0.05, vol: vol * 0.25, ftype: 'lowpass', f0: 1800, q: 0.7, atk: 0.002 });
  }

  // 秘境幽邃空间脉动：深潜次低音 + 呼吸五度共振滤脉
  _realmPulse(rootFreq, vol, dur, t) {
    const ctx = this.ctx;
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = 2.6;
    fl.frequency.value = 170;
    fl.frequency.setValueAtTime(170, t);
    fl.frequency.exponentialRampToValueAtTime(560, t + Math.max(0.18, dur * 0.35));
    fl.frequency.exponentialRampToValueAtTime(150, t + dur);

    const env = ctx.createGain();
    env.gain.value = 0;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + Math.min(0.28, dur * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    fl.connect(env);
    env.connect(this.musicBus);
    this._send(env, 0.28, this.echoIn);

    this._osc(this.musicBus, {
      type: 'sine',
      f0: Math.max(30, rootFreq * 0.5),
      f1: Math.max(28, rootFreq * 0.49),
      t,
      dur,
      vol: vol * 1.1,
      atk: Math.min(0.22, dur * 0.2),
    });

    [[rootFreq, 'triangle', -6, 0.75], [rootFreq * 1.5, 'sine', 6, 0.45]].forEach(([f, ty, dt, a]) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = ty;
      o.frequency.value = f;
      o.detune.value = dt;
      og.gain.value = a;
      o.connect(og);
      og.connect(fl);
      o.start(t);
      o.stop(t + dur + 0.05);
      this._track(o);
    });
  }

  // 玉磬 / 风铃：非谐波泛音钟鸣
  _chime(freq, vol, t, dest, echo = 0.4, pan = 0, dur = 2.2) {
    const out = this.ctx.createGain();
    out.gain.value = 1;
    out.connect(this._pan(dest || this.musicBus, pan));
    if (echo) this._send(out, echo, this.echoIn);
    [[1, 1, 1], [2.76, 0.35, 0.5], [5.4, 0.15, 0.25], [8.93, 0.06, 0.12]].forEach(([m, a, d]) => {
      if (freq * m < 16000) this._osc(out, { type: 'sine', f0: freq * m, t, dur: dur * d, vol: vol * a, atk: 0.002 });
    });
  }

  // 水滴
  _drip(t) {
    const f = 700 + Math.random() * 700;
    const out = this.ctx.createGain();
    out.connect(this._pan(this.musicBus, (Math.random() - 0.5) * 1.4));
    this._send(out, 0.55, this.echoIn);
    this._osc(out, { type: 'sine', f0: f, f1: f * 2.2, glide: 0.05, t, dur: 0.09, vol: 0.022, atk: 0.002 });
  }

  // 夏夜虫鸣
  _cricket(t) {
    const f = 4200 + Math.random() * 700;
    const out = this._pan(this.musicBus, (Math.random() - 0.5) * 1.6);
    for (let i = 0; i < 3; i++) {
      this._osc(out, { type: 'sine', f0: f, t: t + i * 0.07, dur: 0.045, vol: 0.004, atk: 0.006 });
    }
  }

  // 笙 / 暖垫和声
  _pad(freqs, vol, dur, t) {
    freqs.forEach((f) => {
      this._osc(this.musicBus, { type: 'triangle', f0: f, t, dur, vol, atk: dur * 0.35, hold: dur * 0.25, detune: -5, filter: { type: 'lowpass', f0: 1100 } });
      this._osc(this.musicBus, { type: 'sine', f0: f * 2, t, dur, vol: vol * 0.5, atk: dur * 0.4, hold: dur * 0.2, detune: 5 });
    });
  }

  // 洞穴低吟：锯齿 + 次低音 + 缓慢呼吸滤波
  _caveDrone(freq, vol, dur, t) {
    const ctx = this.ctx;
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = 320;
    fl.Q.value = 3;
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 0.09;
    lg.gain.value = 180;
    lfo.connect(lg);
    lg.connect(fl.frequency);
    const env = ctx.createGain();
    env.gain.value = 0;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + Math.min(2.2, dur * 0.3));
    env.gain.setValueAtTime(vol, t + dur * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    fl.connect(env);
    env.connect(this.musicBus);
    [[freq, 'sawtooth', 0.7], [freq * 0.5, 'sine', 1.0], [freq * 1.5, 'sawtooth', 0.35]].forEach(([f, ty, a]) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = ty;
      o.frequency.value = f;
      o.detune.value = (Math.random() - 0.5) * 10;
      og.gain.value = a;
      o.connect(og);
      og.connect(fl);
      o.start(t);
      o.stop(t + dur + 0.05);
      this._track(o);
    });
    lfo.start(t);
    lfo.stop(t + dur + 0.05);
    this._track(lfo);
  }

  // 太鼓 / 战鼓：big 大鼓、mid 中鼓、rim 鼓边
  _taiko(t, vol, kind, dest) {
    const d = dest || this.musicBus;
    if (kind === 'rim') {
      this._nz(d, { t, dur: 0.035, vol, ftype: 'bandpass', f0: 3200, q: 3, atk: 0.001 });
      this._osc(d, { type: 'square', f0: 1700, f1: 1500, t, dur: 0.02, vol: vol * 0.3, atk: 0.001 });
      return;
    }
    const big = kind === 'big';
    const p = (big ? 62 : 128) * R(0.03);
    this._osc(d, { type: 'sine', f0: p * 2.4, f1: p, glide: 0.045, t, dur: big ? 0.75 : 0.32, vol, atk: 0.002 });
    this._osc(d, { type: 'sine', f0: p * 1.02, f1: p * 0.82, t, dur: big ? 0.9 : 0.38, vol: vol * 0.5, atk: 0.004 });
    this._osc(d, { type: 'triangle', f0: p * 1.6, f1: p * 1.2, t, dur: big ? 0.14 : 0.09, vol: vol * 0.25, atk: 0.001 });
    this._nz(d, { t, dur: big ? 0.09 : 0.05, vol: vol * 0.45, ftype: 'lowpass', f0: big ? 1400 : 2600, f1: big ? 300 : 600, q: 0.7, atk: 0.001 });
  }

  // 铙钹 / 小镲
  _cymbal(t, vol, dur, dest) {
    const d = dest || this.musicBus;
    this._nz(d, { t, dur, vol, ftype: 'highpass', f0: 6000, q: 0.5, atk: 0.002 });
    this._nz(d, { t, dur: dur * 0.6, vol: vol * 0.6, ftype: 'bandpass', f0: 4200, q: 1.5, atk: 0.002 });
  }

  // 铜管 / 号角：双锯齿 + 包络滤波开合
  _brass(freq, vol, dur, t, dest, opt = {}) {
    const ctx = this.ctx;
    const d = dest || this.musicBus;
    const atk = Math.min(opt.atk == null ? 0.04 : opt.atk, dur * 0.5);
    const rel = Math.min(opt.rel == null ? 0.12 : opt.rel, dur * 0.4);
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = opt.q == null ? 2.2 : opt.q;
    const lo = Math.max(120, freq * 1.3);
    const hi = Math.max(lo + 10, Math.min(opt.bright ? 5200 : 3200, freq * (opt.bright ? 9 : 6)));
    fl.frequency.value = lo;
    fl.frequency.setValueAtTime(lo, t);
    fl.frequency.exponentialRampToValueAtTime(hi, t + Math.max(0.02, atk * 1.5));
    fl.frequency.exponentialRampToValueAtTime(Math.max(lo, hi * 0.45), t + Math.max(atk * 1.5 + 0.05, dur * 0.8));
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + atk);
    g.gain.linearRampToValueAtTime(vol * 0.8, t + Math.max(atk + 0.01, dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    fl.connect(g);
    g.connect(d);
    const voices = [[-7, 'sawtooth', 1, 1], [7, 'sawtooth', 1, 1]];
    if (opt.sub) voices.push([0, 'square', 0.5, 0.5]);
    voices.forEach(([dt, ty, mul, amp]) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = ty;
      o.detune.value = dt;
      const f = freq * mul;
      o.frequency.setValueAtTime(opt.scoop ? f * 0.94 : f, t);
      if (opt.scoop) o.frequency.linearRampToValueAtTime(f, t + 0.08);
      if (opt.fall) o.frequency.exponentialRampToValueAtTime(f * opt.fall, t + dur);
      og.gain.value = amp;
      o.connect(og);
      og.connect(fl);
      o.start(t);
      o.stop(t + dur + 0.05);
      this._track(o);
    });
  }

  // 唢呐：鼻音共鸣峰 + 倚音上滑 + 揉音
  _suona(freq, vol, dur, t) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.connect(this._pan(this.musicBus, 0.15));
    this._send(out, 0.12, this.echoIn);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 350;
    const pk = ctx.createBiquadFilter();
    pk.type = 'peaking';
    pk.frequency.value = 1500;
    pk.Q.value = 1.2;
    pk.gain.value = 7;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 4200;
    const env = ctx.createGain();
    env.gain.value = 0;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.03);
    env.gain.linearRampToValueAtTime(vol * 0.8, t + dur * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    hp.connect(pk);
    pk.connect(lp);
    lp.connect(env);
    env.connect(out);
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 5.8;
    lg.gain.setValueAtTime(0, t);
    lg.gain.setValueAtTime(0, t + Math.min(0.15, dur * 0.3));
    lg.gain.linearRampToValueAtTime(freq * 0.008, t + Math.min(0.5, dur * 0.7));
    lfo.connect(lg);
    [['sawtooth', 1], ['square', 0.4]].forEach(([ty, a]) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = ty;
      o.frequency.setValueAtTime(freq * 0.89, t);
      o.frequency.linearRampToValueAtTime(freq, t + 0.07);
      lg.connect(o.frequency);
      og.gain.value = a;
      o.connect(og);
      og.connect(hp);
      o.start(t);
      o.stop(t + dur + 0.05);
      this._track(o);
    });
    lfo.start(t);
    lfo.stop(t + dur + 0.05);
    this._track(lfo);
  }

  // 铜锣：非谐波泛音簇 + 槌击 + 金属微光
  _gongHit(freq, vol, dur, t, dest) {
    const d = dest || this.musicBus;
    [[1, 1], [1.004, 0.6], [1.47, 0.5], [2.09, 0.35], [2.56, 0.22], [3.37, 0.14], [4.2, 0.08]].forEach(([m, a], i) => {
      this._osc(d, { type: 'sine', f0: freq * m * 1.012, f1: freq * m, glide: 0.25, t, dur: dur * (1 - i * 0.09), vol: vol * a, atk: 0.004 + i * 0.002 });
    });
    this._nz(d, { t, dur: 0.12, vol: vol * 0.5, ftype: 'lowpass', f0: 700, f1: 200, q: 0.7, atk: 0.002 });
    this._nz(d, { t, dur: dur * 0.5, vol: vol * 0.06, ftype: 'bandpass', f0: 3000, q: 0.6, atk: 0.05 });
  }

  // 宏大低频深空合成器铺底：次低音引力层 + 失谐锯齿星云和声 + 呼吸低通滤波
  _spacePad(rootFreq, vol, dur, t) {
    const ctx = this.ctx;
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = 1.6;
    fl.frequency.value = 220;
    fl.frequency.setValueAtTime(220, t);
    fl.frequency.exponentialRampToValueAtTime(1450, t + Math.max(0.25, dur * 0.45));
    fl.frequency.exponentialRampToValueAtTime(380, t + dur);

    const env = ctx.createGain();
    const atk = Math.min(0.85, dur * 0.28);
    env.gain.value = 0;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + atk);
    env.gain.linearRampToValueAtTime(vol * 0.86, t + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    fl.connect(env);
    env.connect(this.musicBus);
    this._send(env, 0.2, this.echoIn);

    // 深空引力次低音直接绕过高频滤波，保持浑厚干净
    this._osc(this.musicBus, {
      type: 'sine',
      f0: Math.max(28, rootFreq * 0.5),
      t,
      dur,
      vol: vol * 1.15,
      atk: Math.min(0.55, dur * 0.22),
      hold: dur * 0.45,
    });

    [
      [rootFreq, 'sawtooth', -9, 0.78],
      [rootFreq, 'sawtooth', 9, 0.78],
      [rootFreq * 1.5, 'triangle', 5, 0.52],
    ].forEach(([f, ty, dt, a]) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = ty;
      o.frequency.value = f;
      o.detune.value = dt;
      og.gain.value = a;
      o.connect(og);
      og.connect(fl);
      o.start(t);
      o.stop(t + dur + 0.05);
      this._track(o);
    });
  }

  // 仙乐编钟：双基音青铜拍频 + 经典编钟泛音列 + 软槌击音 + 立体声回声
  _bianzhong(freq, vol, dur, t, pan = 0, dest) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 1;
    out.connect(this._pan(dest || this.musicBus, pan));
    if (!dest) this._send(out, 0.34, this.echoIn);
    [
      [1.0, 1.0, 1.0],
      [1.0035, 0.56, 0.9],
      [2.015, 0.34, 0.6],
      [2.985, 0.16, 0.35],
    ].forEach(([m, a, d]) => {
      if (freq * m < 16000) {
        this._osc(out, { type: 'sine', f0: freq * m, t, dur: dur * d, vol: vol * a, atk: 0.003 });
      }
    });
    this._nz(out, { t, dur: 0.028, vol: vol * 0.42, ftype: 'lowpass', f0: 980, f1: 300, q: 0.8, atk: 0.001 });
  }

  // 星辰古筝：带立体声回声的空灵星海拨弦
  _starPluck(freq, vol, dur, t, pan = 0) {
    const out = this.ctx.createGain();
    out.gain.value = 1;
    out.connect(this.musicBus);
    this._send(out, 0.34, this.echoIn);
    this._pluck(freq, vol, dur, t, out, pan, false);
  }

  // 清脆欢快竹笛（梆笛）：快起吐音 + 明亮偶次泛音 + 轻快颤音 + 灵动气息
  _dizi(freq, vol, dur, t, pan = 0.2) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 1;
    out.connect(this._pan(this.musicBus, pan));
    this._send(out, 0.18, this.echoIn);

    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = 4600;
    fl.connect(out);

    const atk = Math.min(0.038, dur * 0.22);
    const env = ctx.createGain();
    env.gain.value = 0;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + atk);
    env.gain.linearRampToValueAtTime(vol * 0.85, t + Math.max(atk + 0.02, dur * 0.72));
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    env.connect(fl);

    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 6.2;
    lg.gain.value = 0;
    lg.gain.setValueAtTime(0, t);
    lg.gain.setValueAtTime(0, t + Math.min(0.14, dur * 0.35));
    lg.gain.linearRampToValueAtTime(freq * 0.0065, t + Math.min(0.32, dur * 0.65));
    lfo.connect(lg);

    [[1, 1.0], [2, 0.28], [3, 0.09]].forEach(([m, a]) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = m === 2 ? 'triangle' : 'sine';
      o.frequency.value = freq * m * 0.96;
      o.frequency.setValueAtTime(freq * m * 0.96, t);
      o.frequency.linearRampToValueAtTime(freq * m, t + 0.036);
      og.gain.value = a;
      lg.connect(o.frequency);
      o.connect(og);
      og.connect(env);
      o.start(t);
      o.stop(t + dur + 0.05);
      this._track(o);
    });
    lfo.start(t);
    lfo.stop(t + dur + 0.05);
    this._track(lfo);

    this._nz(out, { t, dur: Math.min(0.12, dur * 0.6), vol: vol * 0.34, ftype: 'bandpass', f0: Math.min(5800, freq * 2.5), q: 4.2, atk: 0.006 });
  }

  // ───────────────────────── 环境天气声景（灵雨细丝 + 远处春雷） ─────────────────────────

  setWeatherAmbience(weatherId) {
    const id = typeof weatherId === 'string'
      ? weatherId
      : (weatherId && typeof weatherId.id === 'string' ? weatherId.id : 'clear');
    const prev = this._weather;
    this._weather = id || 'clear';
    if (this._weather !== prev || (this._weather === 'rain' && this.ctx && !this._rainNodes)) {
      this._updateWeatherAmbience();
    }
    return this._weather;
  }

  getWeatherAmbience() {
    return this._weather;
  }

  setAmbienceVolume(v) {
    this.ambienceVolume = clamp(Number(v) || 0, 0, 1.5);
    this._updateWeatherAmbience(0.12);
  }

  _isRainAudible() {
    return !this.muted
      && this._weather === 'rain'
      && this._mood !== 'cavern'
      && this._mood !== 'space'
      && this._mood !== 'realm'
      && this._mood !== 'apex';
  }

  _ensureRainLoop() {
    if (!this.ctx || !this.ambienceBus || !this.pinkBuffer || this._rainNodes) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 层次1：屋檐竹林细雨暖底（160Hz~1350Hz 温和带通，零刺耳白噪）
    const bodySrc = ctx.createBufferSource();
    bodySrc.buffer = this.pinkBuffer;
    bodySrc.loop = true;
    const bodyHP = ctx.createBiquadFilter();
    bodyHP.type = 'highpass';
    bodyHP.frequency.value = 165;
    bodyHP.Q.value = 0.5;
    const bodyLP = ctx.createBiquadFilter();
    bodyLP.type = 'lowpass';
    bodyLP.frequency.value = 1350;
    bodyLP.Q.value = 0.5;
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.044;
    bodySrc.connect(bodyHP);
    bodyHP.connect(bodyLP);
    bodyLP.connect(bodyGain);
    bodyGain.connect(this.ambienceBus);

    // 层次2：微风轻拂灵雨丝（慢速呼吸调制 1850~2450Hz，自然流动感）
    const silkSrc = ctx.createBufferSource();
    silkSrc.buffer = this.pinkBuffer;
    silkSrc.loop = true;
    const silkBP = ctx.createBiquadFilter();
    silkBP.type = 'bandpass';
    silkBP.frequency.value = 2100;
    silkBP.Q.value = 0.75;
    const silkLfo = ctx.createOscillator();
    const silkLfoGain = ctx.createGain();
    silkLfo.frequency.value = 0.085;
    silkLfoGain.gain.value = 340;
    silkLfo.connect(silkLfoGain);
    silkLfoGain.connect(silkBP.frequency);
    const silkGain = ctx.createGain();
    silkGain.gain.value = 0.015;
    silkSrc.connect(silkBP);
    silkBP.connect(silkGain);
    silkGain.connect(this.ambienceBus);

    bodySrc.start(now);
    silkSrc.start(now, 1.37);
    silkLfo.start(now);
    this._rainNodes = { bodySrc, silkSrc, silkLfo };
  }

  _updateWeatherAmbience(tc) {
    if (!this.ctx || !this.ambienceBus) return;
    const now = this.ctx.currentTime;
    // P1-13: 凯旋静默独占期内不打断已编排的静默包络
    if (this._victoryHushUntil > 0 && now < this._victoryHushUntil) return;
    const active = this._isRainAudible();
    if (active) this._ensureRainLoop();
    const g = this.ambienceBus.gain;
    const target = active ? this.ambienceVolume : 0.0;
    const smooth = tc != null ? tc : (active ? 0.55 : 0.45);
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.setTargetAtTime(target, now, smooth);
    if (active && (!this._nextThunderAt || this._nextThunderAt < now)) {
      this._nextThunderAt = now + 9 + Math.random() * 14;
    } else if (!active) {
      this._nextThunderAt = 0;
    }
  }

  // 远处低沉春雷：温润遥远滚雷，绝不突兀吓人
  _distantThunder(t) {
    if (!this.ctx || !this.ambienceBus || !this.brownBuffer) return;
    const out = this.ctx.createGain();
    out.gain.value = 1;
    out.connect(this._pan(this.ambienceBus, (Math.random() - 0.5) * 1.1));
    this._send(out, 0.48, this.reverbIn);

    const dur = 3.6 + Math.random() * 1.4;
    this._nz(out, {
      t, dur, ftype: 'lowpass', f0: 170, fm: 120, f1: 55, q: 0.7, brown: true,
      env: (p, t0, d) => {
        p.setValueAtTime(0.0001, t0);
        p.linearRampToValueAtTime(0.046, t0 + 0.55);
        p.linearRampToValueAtTime(0.028, t0 + 1.15);
        p.linearRampToValueAtTime(0.042, t0 + 1.65);
        p.exponentialRampToValueAtTime(0.0001, t0 + d);
      },
    });
    this._osc(out, {
      type: 'sine',
      f0: 46 + Math.random() * 8,
      f1: 28,
      t: t + 0.12,
      dur: dur * 0.78,
      vol: 0.022,
      atk: 0.48,
    });
  }

  // 战鼓密集滚奏：二阶段狂暴与高潮冲锋专用渐强连击
  _drumRoll(t, sd, count = 6, vol = 0.082) {
    if (!this.ctx || !this.musicBus) return;
    const step = clamp(sd * 0.5, 0.045, 0.09);
    for (let i = 0; i < count; i++) {
      const k = 0.55 + (i / Math.max(1, count - 1)) * 0.55;
      this._taiko(t + i * step, vol * k, i === count - 1 ? 'big' : 'mid');
    }
  }

  // ───────────────────────── 自适应配乐调度 ─────────────────────────

  setMood(mood, opts) {
    let m = 'day';
    let optPhase = null;
    if (typeof mood === 'string') {
      if (Object.hasOwn(MOOD_ALIAS, mood)) {
        m = MOOD_ALIAS[mood][0];
        optPhase = MOOD_ALIAS[mood][1];
      } else if (Object.hasOwn(MOODS, mood)) {
        m = mood;
      }
    }
    if (typeof opts === 'number') {
      optPhase = opts;
    } else if (opts && typeof opts === 'object' && opts.phase != null) {
      optPhase = opts.phase;
    }
    const prevWant = this._wantMood;
    const isBossMood = m === 'boss' || m === 'apex' || m === 'guardian' || m === 'cosmic_descent';
    const leavingBossMood = (
      prevWant === 'boss' || prevWant === 'apex' || prevWant === 'guardian' || prevWant === 'cosmic_descent'
      || this._mood === 'boss' || this._mood === 'apex' || this._mood === 'guardian' || this._mood === 'cosmic_descent'
    ) && !isBossMood;
    const isCalmMood = m !== 'boss' && m !== 'apex' && m !== 'guardian' && m !== 'cosmic_descent' && m !== 'combat' && m !== 'siege' && m !== 'space';
    if (m !== prevWant) {
      this._wantMood = m;
      this._wantSince = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      if (!this.ctx || this.ctx.state !== 'running') {
        this._mood = m;
      }
    }
    if (optPhase != null) {
      this.setBossPhase(optPhase);
    } else if (leavingBossMood || isCalmMood) {
      // P1-12: 离开 Boss/Apex/Guardian/CosmicDescent 曲风或切回探索曲风时强制确定性复位至 Phase 1
      this._bossPhase = 1;
    }
    return m;
  }

  getMood() {
    return this._wantMood;
  }

  // P1-12 确定性 Boss / 终极试炼 / 太古山灵 / 天外临凡阶段调度（1|2|3）：状态驱动三乐章切换，绝不依赖音效触发
  setBossPhase(phase) {
    const n = Number(phase);
    const p = Number.isFinite(n) ? clamp(Math.round(n), 1, 3) : 1;
    const prev = this._bossPhase;
    this._bossPhase = p;
    const inBattle = this._mood === 'boss' || this._mood === 'apex' || this._mood === 'guardian' || this._mood === 'cosmic_descent' || this._mood === 'space' || this._mood === 'siege' || this._mood === 'combat';
    if (p !== prev && inBattle && this.ctx && this.ctx.state === 'running' && this.musicBus && !this.muted && !this.isVictoryHushActive()) {
      const t = this.ctx.currentTime + 0.02;
      const cfg = MOODS[this._mood] || MOODS.boss;
      const sd = 60 / cfg.bpm / cfg.sub;
      if (p === 2) {
        // 切入二阶段：强烈战鼓滚奏 + 铜镲炸裂
        this._drumRoll(t, sd, 6, 0.09);
        this._cymbal(t + 0.28, 0.032, 0.95);
      } else if (p === 3) {
        // 切入三阶段·归宗：玉磬空灵清音 + 开局首日 D 大五声古筝归乡上行
        this._gongHit(146.83, 0.052, 3.2, t);
        this._bianzhong(587.33, 0.036, 2.4, t + 0.05, -0.35);
        this._bianzhong(880.0, 0.03, 2.2, t + 0.14, 0.35);
        [5, 7, 8, 10, 9, 8, 7].forEach((deg, i) => {
          this._starPluck(pf(MAJ, deg, D3), 0.024 + i * 0.002, 1.4, t + 0.08 + i * 0.075, -0.45 + i * 0.15);
        });
      }
    }
    return this._bossPhase;
  }

  getBossPhase() {
    return this._bossPhase;
  }

  isVictoryHushActive() {
    return !!(this.ctx && this._victoryHushUntil > 0 && this.ctx.currentTime < this._victoryHushUntil);
  }

  startBgm() {
    if (this.bgmTimer) return;
    this._nextT = 0;
    this.bgmTimer = setInterval(() => this._tick(), TICK_MS);
  }

  stopBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  _tick() {
    const ctx = this.ctx;
    if (this.muted || !ctx || ctx.state !== 'running' || !this.musicBus) {
      this._nextT = 0;
      return;
    }
    const now = ctx.currentTime;
    if (!this._nextT || this._nextT < now - 0.2) {
      // 首次启动 / 标签页切回后重新对齐
      this._nextT = now + 0.06;
      this._barStep = 0;
    }
    let guard = 0;
    while (this._nextT < now + LOOKAHEAD && guard++ < 64) {
      this._maybeSwitchMood();
      const cfg = MOODS[this._mood];
      const sd = 60 / cfg.bpm / cfg.sub;
      if (this._voices < 210) {
        try {
          this._scheduleStep(this._barStep, this._bar, this._nextT, sd);
        } catch (e) { /* 单步失败不影响后续 */ }
      }
      this._nextT += sd;
      this._barStep++;
      this.bgmStep = this._barStep;
      if (this._barStep >= cfg.steps) {
        this._barStep = 0;
        this._bar++;
        this.bgmPhraseIdx = this._bar;
      }
    }
    // 确定性同步终极试炼实时阶段（1|2|3 双向精确映射，供未显式调 setBossPhase 时兜底）
    if (typeof window !== 'undefined' && window.game && window.game.spaceBattle && window.game.spaceBattle.active) {
      const sb = window.game.spaceBattle;
      if (this._mood === 'apex' && sb.apex && sb.apex.stage != null) {
        const liveStage = clamp(Math.round(Number(sb.apex.stage) || 1), 1, 3);
        if (liveStage !== this._bossPhase) this.setBossPhase(liveStage);
      }
    }
    // 灵雨环境偶发远处低沉春雷（凯旋静默独占期内静默不发雷）
    if (this._isRainAudible() && !this.isVictoryHushActive() && this._nextThunderAt > 0 && now >= this._nextThunderAt && this._voices < 190) {
      this._distantThunder(now + 0.08);
      this._nextThunderAt = now + 16 + Math.random() * 16;
    }
  }

  _maybeSwitchMood() {
    const want = this._wantMood;
    if (want === this._mood) return;
    const intense = want === 'combat' || want === 'siege' || want === 'space' || want === 'boss' || want === 'apex' || want === 'guardian' || want === 'cosmic_descent';
    const curIntense = this._mood === 'combat' || this._mood === 'siege' || this._mood === 'space' || this._mood === 'boss' || this._mood === 'apex' || this._mood === 'guardian' || this._mood === 'cosmic_descent';
    const cfg = MOODS[this._mood];
    if (intense || want === 'realm') {
      if (this._barStep % cfg.sub !== 0) return; // 下一拍立即切入战斗 / Boss / 山灵 / 天外临凡 / 终极试炼 / 深空 / 秘境
    } else {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (curIntense && nowMs - this._wantSince < 3500) return; // 战斗余韵，防止来回抖动
      if (this._barStep !== 0 && !curIntense && this._mood !== 'realm') return;
      if ((curIntense || this._mood === 'realm') && this._barStep % cfg.sub !== 0) return;
    }
    this._applyMood(want, this._nextT);
  }

  _applyMood(m, t) {
    const prev = this._mood;
    this._mood = m;
    this._barStep = 0;
    this._bar = 0;
    const cfg = MOODS[m];
    const sd = 60 / cfg.bpm / cfg.sub;
    const now = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(this.musicVolume * cfg.level, now, 0.5);
    this.musicLP.frequency.setTargetAtTime(cfg.lp, now, 0.8);
    this.musicRev.gain.setTargetAtTime(cfg.rev, now, 0.8);
    this.echoDelay.delayTime.setTargetAtTime(clamp(sd * cfg.echo, 0.25, 0.9), now, 0.3);

    const wasCalm = prev !== 'combat' && prev !== 'siege' && prev !== 'space' && prev !== 'boss' && prev !== 'apex' && prev !== 'guardian' && prev !== 'cosmic_descent';
    if (m === 'combat' && wasCalm) {
      this._taiko(t, 0.12, 'big');
      this._taiko(t + 0.07, 0.09, 'big');
      this._cymbal(t, 0.03, 0.9);
    } else if (m === 'siege') {
      this._brass(73.42, 0.05, 2.4, t, null, { atk: 0.5, rel: 0.8, sub: true, scoop: true });
      this._brass(110, 0.035, 2.4, t + 0.05, null, { atk: 0.5, rel: 0.8 });
      this._gongHit(98, 0.06, 3.5, t);
    } else if (m === 'boss') {
      // Boss 专属对决入场：青铜战号齐鸣 + 战鼓连击
      this._taiko(t, 0.13, 'big');
      this._drumRoll(t + 0.08, sd, 5, 0.08);
      this._brass(73.42, 0.052, 1.8, t, null, { atk: 0.12, rel: 0.5, sub: true, scoop: true });
      this._brass(110.0, 0.036, 1.8, t + 0.04, null, { atk: 0.15, rel: 0.5 });
      this._cymbal(t, 0.03, 1.0);
    } else if (m === 'apex') {
      // 终极试炼·太初归源入场：深空交响涌起 + 帝王编钟 + 古锣
      this._spacePad(73.42, 0.044, 3.4, t);
      this._gongHit(73.42, 0.058, 3.8, t);
      this._bianzhong(587.33, 0.038, 2.6, t + 0.04, -0.35);
      this._bianzhong(880.0, 0.032, 2.4, t + 0.12, 0.35);
      if (this._bossPhase >= 3) {
        for (let i = 0; i < 7; i++) {
          this._starPluck(pf(MAJ, 5 + i, D3), 0.02 + i * 0.002, 1.2, t + 0.05 + i * 0.05, -0.5 + i * 0.16);
        }
      }
    } else if (m === 'space') {
      // 深空跃迁入场：星海低频涌起 + 青铜古锣 + 编钟天音 + 古筝星辰上行刮奏
      this._spacePad(73.42, 0.042, 3.2, t);
      this._gongHit(73.42, 0.055, 3.8, t);
      this._bianzhong(587.33, 0.036, 2.8, t + 0.04, -0.3);
      this._bianzhong(880.0, 0.03, 2.6, t + 0.12, 0.35);
      for (let i = 0; i < 8; i++) {
        this._starPluck(pf(MIN, 5 + i), 0.015 + i * 0.0022, 1.0, t + 0.05 + i * 0.042, -0.55 + i * 0.15);
      }
    } else if (m === 'festival') {
      // 佳节欢庆入场：喜庆编钟清韵 + 轻快古筝滚拂上行
      this._bianzhong(587.33, 0.036, 1.8, t, -0.3);
      this._bianzhong(880.0, 0.03, 1.6, t + 0.09, 0.3);
      for (let i = 0; i < 6; i++) {
        this._pluck(pf(MAJ, 10 + i), 0.02 + i * 0.0025, 0.85, t + 0.03 + i * 0.032, null, -0.45 + i * 0.18);
      }
    } else if (m === 'realm') {
      // 踏入秘境入场：幽邃空间脉动 + 空灵玉磬五度 + 古琴清透泛音级进
      this._realmPulse(73.42, 0.044, 2.8, t);
      this._chime(587.33, 0.024, t + 0.03, this.musicBus, 0.55, -0.35, 2.8);
      this._chime(880.0, 0.018, t + 0.16, this.musicBus, 0.55, 0.35, 2.6);
      [0, 1, 3, 5].forEach((d, i) => {
        this._guqin(pf(MIN, d + 5, D3), 0.03, 2.4, t + 0.08 + i * 0.11, true, -0.4 + i * 0.26, 0.45);
      });
    } else if (m === 'guardian') {
      // 太古山灵交锋入场：沉重山岳大鼓 + 远古青铜编钟五度 + 苍茫古笛长啸 + 镇山铜锣
      this._taiko(t, 0.14, 'big');
      this._gongHit(98.0, 0.06, 3.6, t + 0.02);
      this._bianzhong(293.66, 0.044, 2.6, t + 0.04, -0.35);
      this._bianzhong(440.0, 0.036, 2.5, t + 0.14, 0.35);
      this._flute(587.33, 0.024, 2.6, t + 0.18);
    } else if (m === 'cosmic_descent') {
      // 天外临凡入场：遮天母舰日蚀重低铜管齐鸣 + 深空引力铺底 + 巨锣 + 天穹极光星碎下行
      this._spacePad(55.0, 0.046, 3.6, t);
      this._brass(55.0, 0.056, 2.6, t, null, { atk: 0.35, rel: 0.8, sub: true, scoop: true });
      this._brass(73.42, 0.046, 2.5, t + 0.04, null, { atk: 0.38, rel: 0.8 });
      this._brass(110.0, 0.032, 2.4, t + 0.08, null, { atk: 0.4, rel: 0.8 });
      this._gongHit(73.42, 0.06, 3.8, t + 0.02);
      [1174.66, 880.0, 698.46, 587.33].forEach((f, i) => {
        this._chime(f, 0.02 - i * 0.002, t + 0.08 + i * 0.11, this.musicBus, 0.55, 0.45 - i * 0.3, 2.2);
      });
    } else if (!wasCalm) {
      // 战斗结束：一声余韵锣 + 古筝下行
      this._gongHit(146.83, 0.035, 3, t);
      for (let i = 0; i < 6; i++) this._pluck(pf(MAJ, 12 - i), 0.022, 1.2, t + 0.1 + i * 0.06, null, 0.4 - i * 0.12);
    }
    this._updateWeatherAmbience(0.6);
  }

  _scheduleStep(s, bar, t, sd) {
    switch (this._mood) {
      case 'night': return this._mNight(s, bar, t, sd);
      case 'cavern': return this._mCavern(s, bar, t, sd);
      case 'combat': return this._mBattle(s, bar, t, sd, false);
      case 'siege': return this._mBattle(s, bar, t, sd, true);
      case 'space': return this._mSpace(s, bar, t, sd);
      case 'festival': return this._mFestival(s, bar, t, sd);
      case 'realm': return this._mRealm(s, bar, t, sd);
      case 'boss': return this._mBoss(s, bar, t, sd);
      case 'apex': return this._mApex(s, bar, t, sd);
      case 'guardian': return this._mGuardian(s, bar, t, sd);
      case 'cosmic_descent': return this._mCosmicDescent(s, bar, t, sd);
      default: return this._mDay(s, bar, t, sd);
    }
  }

  // 白昼：古筝五声琶音 + 低音弦 + 笙垫 + 竹笛长音 + 段落刮奏
  _mDay(s, bar, t, sd) {
    const ch = DAY_CHORDS[bar % DAY_CHORDS.length];
    if (s === 0) this._arp = DAY_ARPS[(Math.random() * DAY_ARPS.length) | 0];
    const k = (this._arp || DAY_ARPS[0])[s];
    if (k != null) {
      const deg = ch[k % 3] + 5 * Math.floor(k / 3) + 5;
      const f = pf(MAJ, deg);
      const vel = s === 0 ? 0.046 : s === 4 ? 0.04 : 0.03 + Math.random() * 0.01;
      const pan = clamp((deg - 9) * 0.08, -0.6, 0.6);
      if (s > 0 && Math.random() < 0.14) {
        this._pluck(pf(MAJ, deg - 1), vel * 0.5, 0.35, t, null, pan);
        this._pluck(f, vel, 1.5, t + 0.07, null, pan);
      } else {
        this._pluck(f, vel, s === 0 ? 1.9 : 1.4, t, null, pan, s === 0);
      }
    }
    if (s === 0) this._pluck(pf(MAJ, ch[0]), 0.046, 2.8, t, null, -0.25);
    else if (s === 4 && Math.random() < 0.7) this._pluck(pf(MAJ, ch[2]), 0.03, 1.9, t, null, -0.2);
    if (s === 0 && bar % 2 === 0) this._pad([pf(MAJ, ch[0] + 5), pf(MAJ, ch[2] + 5)], 0.0075, sd * 16, t);

    const sec = Math.floor(bar / 8) % 2;
    const p = bar % 4;
    const prob = sec ? 1 : 0.45;
    if (s === 0 && Math.random() < (p === 0 || p === 3 ? 0.8 : 0.4) * prob) {
      const cands = [];
      ch.forEach((d) => [d + 5, d + 10].forEach((x) => { if (x >= 8 && x <= 14) cands.push(x); }));
      cands.sort((a, b) => Math.abs(a - this._mel) - Math.abs(b - this._mel));
      const pick = cands.length ? cands[Math.random() < 0.7 ? 0 : Math.min(cands.length - 1, 1)] : 10;
      this._mel = pick;
      this._flute(pf(MAJ, pick), 0.022, sd * (p === 3 ? 7.5 : 4.2), t);
    } else if (s === 4 && (p === 1 || p === 2) && Math.random() < 0.45 * prob) {
      const nd = clamp(this._mel + (Math.random() < 0.5 ? -1 : 1), 8, 14);
      this._mel = nd;
      this._flute(pf(MAJ, nd), 0.018, sd * 3.6, t);
    }
    if (bar % 8 === 7 && s === 6) {
      for (let i = 0; i < 9; i++) this._pluck(pf(MAJ, 5 + i), 0.014 + i * 0.0025, 0.9, t + i * 0.038, null, -0.5 + i * 0.12);
    }
  }

  // 夜晚：古琴低音 + 二胡长弓持续音与幽咽旋律 + 风铃滴落 + 虫鸣
  _mNight(s, bar, t, sd) {
    const ch = NIGHT_CHORDS[bar % NIGHT_CHORDS.length];
    if (s === 0) this._guqin(pf(MAJ, ch[0]), 0.07, 5.0, t);
    if (s === 0 && bar % 2 === 0) this._erhu(pf(MAJ, ch[0] + 5), 0.016, sd * 15.5, t, true);
    if (bar % 4 === 1 || bar % 4 === 3) {
      const pickNear = () => {
        const opts = [];
        for (let d = 3; d <= 9; d++) if (ch.some((c) => ((d - c) % 5 + 5) % 5 === 0) || Math.random() < 0.3) opts.push(d);
        opts.sort((a, b) => Math.abs(a - this._erhuMel) - Math.abs(b - this._erhuMel));
        return opts.length ? opts[(Math.random() * Math.min(3, opts.length)) | 0] : 5;
      };
      if (s === 2 && Math.random() < 0.8) {
        this._erhuMel = pickNear();
        this._erhu(pf(MAJ, this._erhuMel), 0.024, sd * 3.6, t);
      } else if (s === 6 && Math.random() < 0.5) {
        this._erhuMel = pickNear();
        this._erhu(pf(MAJ, this._erhuMel), 0.02, sd * 2.2, t);
      }
    }
    if (s === 4 && Math.random() < 0.4) this._guqin(pf(MAJ, ch[1] + 5), 0.035, 2.5, t, true);
    if (Math.random() < (s % 2 ? 0.2 : 0.1)) {
      this._chime(pf(MAJ, 15 + ((Math.random() * 5) | 0)), 0.012 + Math.random() * 0.008, t + Math.random() * sd * 0.3, this.musicBus, 0.5, (Math.random() - 0.5) * 1.2);
    }
    if (s === 3 && Math.random() < 0.35) this._cricket(t);
  }

  // 洞窟：低吟呼吸 + 古琴 + 水滴回声 + 冷冽晶鸣 + 偶发二胡
  _mCavern(s, bar, t, sd) {
    if (s === 0 && bar % 2 === 0) this._caveDrone(73.42, 0.03, sd * 16 + 1.5, t);
    if (s === 0 && Math.random() < 0.7) this._guqin(pf(MIN, [0, -2, -1, 0][bar % 4]), 0.06, 5.5, t);
    if (Math.random() < 0.2) this._drip(t + Math.random() * sd * 0.8);
    if (Math.random() < 0.1) {
      this._chime(pf(MIN, 11 + ((Math.random() * 5) | 0)), 0.011, t + Math.random() * sd * 0.5, this.musicBus, 0.6, (Math.random() - 0.5) * 1.4, 2.8);
    }
    if (bar % 4 === 2 && s === 0) this._erhu(pf(MIN, [0, 2, 3][(Math.random() * 3) | 0]), 0.016, sd * 7, t);
  }

  // 战斗 / 攻城：战鼓 + 铜管低音riff + 强力和弦 + 唢呐英雄主题 (+ 攻城号角与铜锣)
  _mBattle(s, bar, t, sd, siege) {
    const pats = DRUMS[siege ? 'siege' : 'combat'];
    const ch = pats[bar % 4][s];
    const accent = bar % 4 === 3 && s >= 10 ? 0.7 + (s - 10) * 0.07 : 1;
    if (ch === 'B') this._taiko(t, (siege ? 0.14 : 0.12) * accent, 'big');
    else if (ch === 'M') this._taiko(t, 0.07 * accent, 'mid');
    else if (ch === 'r') this._taiko(t, 0.028, 'rim');
    else if (ch === 'c') this._cymbal(t, 0.018, 0.25);
    if (!siege && (s === 4 || s === 12) && bar % 2 === 1) this._cymbal(t, 0.012, 0.18);

    const root = RIFF_ROOTS[bar % 4];
    const riff = siege ? RIFF_SIEGE : RIFF_COMBAT;
    riff.forEach(([st, deg, len]) => {
      if (st === s) this._brass(pf(MIN, deg + root, 73.42), siege ? 0.05 : 0.042, len * sd * 0.92, t, null, { sub: true, atk: 0.015, rel: 0.05, q: 3 });
    });

    if (s === 0 && bar % 2 === 0) {
      const rf = pf(MIN, root, 146.83);
      [rf, rf * 1.5, rf * 2].forEach((f, i) => this._brass(f, 0.022 - i * 0.004, siege ? 0.9 : 0.55, t, null, { bright: true, atk: 0.03, scoop: i === 0 }));
    }

    const cyc = bar % 8;
    if (cyc >= 4) {
      LEAD[cyc - 4].forEach(([st, deg, len]) => {
        if (st === s) this._suona(pf(MIN, deg, siege ? 146.83 : 293.66), 0.022, len * sd * 0.95, t);
      });
    }
    if (siege) {
      if (s === 0 && bar % 4 === 0 && bar > 0) {
        this._brass(73.42, 0.045, sd * 14, t, null, { atk: 0.6, rel: 0.8, sub: true, scoop: true });
      }
      if (s === 0 && bar % 8 === 0) this._gongHit(98, 0.05, 3.5, t);
    } else if (s === 0 && bar % 8 === 0 && bar > 0) {
      this._cymbal(t, 0.025, 1.0);
    }
    // 二阶段及以上自动叠加强烈战鼓滚奏
    if (this._bossPhase >= 2) {
      if (s === 12 && bar % 2 === 1) this._drumRoll(t, sd, 6, 0.072);
      else if (s === 6 && bar % 2 === 0) this._taiko(t, 0.09, 'big');
    }
  }

  // 深空星际舰队决战：古筝星辰分解和弦 + 宏大深空低频合成器铺底 + 宇宙战鼓 + 仙乐编钟 + 史诗主旋律
  _mSpace(s, bar, t, sd) {
    // 若通过 setBossPhase(3) 进入归宗三阶，无缝切入归宗星海首日古筝乐章
    if (this._bossPhase >= 3) {
      return this._mApexHomecoming(s, bar, t, sd);
    }
    const rootDeg = SPACE_ROOTS[bar % SPACE_ROOTS.length];
    const rootLow = pf(MIN, rootDeg, 73.42);
    const cyc = bar % 8;

    // 1. 宏大低频深空合成器铺底（每小节换和弦持续呼吸）
    if (s === 0) {
      this._spacePad(rootLow, 0.036, sd * 17.5, t);
    }

    // 2. 宇宙战鼓脉冲（大鼓 + 中鼓滚奏 + 鼓边 + 铙钹；二阶段强化滚奏）
    const dPat = DRUMS.space[bar % 4][s];
    const fillBoost = bar % 4 === 3 && s >= 10 ? 0.78 + (s - 10) * 0.06 : 1;
    if (dPat === 'B') this._taiko(t, 0.125 * fillBoost, 'big');
    else if (dPat === 'M') this._taiko(t, 0.068 * fillBoost, 'mid');
    else if (dPat === 'r') this._taiko(t, 0.026, 'rim');
    else if (dPat === 'c') this._cymbal(t, 0.022, 0.42);
    if (this._bossPhase >= 2) {
      if (s === 12 && bar % 2 === 1) this._drumRoll(t, sd, 6, 0.076);
      else if ((s === 2 || s === 10) && bar % 2 === 0) this._taiko(t, 0.062, 'mid');
    }

    // 3. 脉动深空合成低音（驱动舰队冲锋：强拍厚重双铜管，弱拍紧致单振脉冲）
    if (s % 4 === 0) {
      const bassDeg = s === 12 ? rootDeg + 3 : rootDeg;
      this._brass(pf(MIN, bassDeg, 73.42), 0.038, sd * 1.8, t, null, {
        sub: true,
        atk: 0.012,
        rel: 0.05,
        q: 2.6,
      });
    } else if (s % 2 === 0) {
      const bassDeg = s === 14 ? rootDeg + 3 : rootDeg;
      const bf = pf(MIN, bassDeg, 73.42);
      this._osc(this.musicBus, {
        type: 'sawtooth',
        f0: bf,
        t,
        dur: sd * 1.35,
        vol: 0.028,
        atk: 0.008,
        filter: { type: 'lowpass', f0: bf * 5.2, f1: bf * 1.8, q: 2.2 },
      });
    }

    // 4. 古筝星辰分解和弦（双八度立体声星轨回声）
    const arpPat = SPACE_ARPS[Math.floor(bar / 2) % SPACE_ARPS.length];
    const ak = arpPat[s];
    if (ak != null) {
      const deg = rootDeg + ak + 5;
      const f = pf(MIN, deg, D3);
      const vel = s === 0 ? 0.044 : s % 4 === 0 ? 0.036 : 0.026 + Math.random() * 0.008;
      const pan = clamp(((s % 8) - 3.5) * 0.18, -0.68, 0.68);
      this._starPluck(f, vel, s % 4 === 0 ? 1.25 : 0.78, t, pan);
    }

    // 5. 仙乐编钟：庄严宇宙仙侠礼乐和鸣
    SPACE_BELLS[bar % 4].forEach(([st, deg]) => {
      if (st === s) {
        const bf = pf(MIN, rootDeg + deg, D3);
        const pan = st === 0 ? -0.35 : st >= 12 ? 0.35 : 0.15;
        this._bianzhong(bf, st === 0 ? 0.036 : 0.028, sd * 10, t, pan);
      }
    });

    // 6. 乐段高潮（第 4~7 小节）：宏大铜管强力和弦 + 仙笛/唢呐史诗星海主题
    if (cyc >= 4) {
      if (s === 0 && cyc % 2 === 0) {
        const rf = pf(MIN, rootDeg, 146.83);
        [rf, rf * 1.5, rf * 2].forEach((f, i) => {
          this._brass(f, 0.022 - i * 0.004, sd * 8.5, t, null, { bright: true, atk: 0.06, rel: 0.25, scoop: i === 0 });
        });
      }
      SPACE_LEAD[cyc - 4].forEach(([st, deg, len]) => {
        if (st === s) {
          const lf = pf(MIN, deg, 293.66);
          this._suona(lf, 0.018, len * sd * 0.92, t);
          if (len >= 6) this._flute(lf * 2, 0.011, len * sd * 0.9, t + 0.03);
        }
      });
    } else if (s === 0 && cyc % 2 === 1) {
      // A段穿插高空星辰玉磬点缀
      this._chime(pf(MIN, rootDeg + 12, D3), 0.015, t, this.musicBus, 0.55, 0.45, 2.4);
    }

    // 7. 每 8 小节首拍巨型星际铜锣 + 尾拍古筝冲天星河刮奏
    if (s === 0 && cyc === 0) {
      this._gongHit(73.42, 0.052, 3.8, t);
      if (bar > 0) this._cymbal(t, 0.028, 1.3);
    }
    if (cyc === 7 && s === 12) {
      for (let i = 0; i < 8; i++) {
        this._starPluck(pf(MIN, 5 + i, D3), 0.014 + i * 0.0024, 0.9, t + i * 0.045, -0.6 + i * 0.17);
      }
    }
  }

  // 佳节欢庆：清脆竹笛主旋律 + 轻快古筝滚拂 + 喜庆编钟 + 轻盈堂鼓节拍
  _mFestival(s, bar, t, sd) {
    const cyc = bar % 8;
    const ch = FEST_CHORDS[cyc];

    // 1. 轻快古筝主干分解和弦与低音拨弦
    const arpPat = FEST_ARPS[bar % FEST_ARPS.length];
    const ak = arpPat[s];
    if (ak != null) {
      const deg = ch[ak % 3] + 5 * Math.floor(ak / 3) + 5;
      const f = pf(MAJ, deg, D3);
      const vel = s === 0 ? 0.044 : s % 4 === 0 ? 0.036 : 0.026 + Math.random() * 0.007;
      const pan = clamp(((s % 8) - 3.5) * 0.15, -0.58, 0.58);
      this._pluck(f, vel, s % 4 === 0 ? 1.05 : 0.65, t, null, pan, false);
    }
    if (s === 0) this._pluck(pf(MAJ, ch[0], D3), 0.046, 1.9, t, null, -0.25);
    else if (s === 8) this._pluck(pf(MAJ, ch[2], D3), 0.034, 1.4, t, null, -0.18);

    // 2. 喜庆古筝滚拂花指（每逢双数小节句尾或乐段衔接轻盈刮奏）
    if ((cyc === 3 || cyc === 7) && s === 12) {
      const dir = cyc === 7 ? 1 : -1;
      for (let i = 0; i < 6; i++) {
        const d = dir > 0 ? (8 + i) : (14 - i);
        this._pluck(pf(MAJ, d, D3), 0.018 + i * 0.0025, 0.72, t + i * 0.03, null, (-0.45 + i * 0.18) * dir);
      }
    } else if (cyc % 2 === 1 && s === 14) {
      for (let i = 0; i < 3; i++) {
        this._pluck(pf(MAJ, ch[0] + 10 + i, D3), 0.02, 0.55, t + i * 0.028, null, 0.25 + i * 0.12);
      }
    }

    // 3. 清脆竹笛主旋律（8小节欢腾句式）
    FEST_FLUTE[cyc].forEach(([st, deg, len]) => {
      if (st === s) {
        const ff = pf(MAJ, deg, D3);
        const pan = cyc % 2 === 0 ? 0.22 : -0.15;
        this._dizi(ff, 0.025, len * sd * 0.92, t, pan);
      }
    });

    // 4. 喜庆编钟（清亮节庆和鸣）
    FEST_BELLS[bar % 4].forEach(([st, deg]) => {
      if (st === s) {
        const pan = st === 0 ? -0.35 : 0.35;
        this._bianzhong(pf(MAJ, deg, D3), st === 0 ? 0.032 : 0.024, sd * 10, t, pan);
      }
    });

    // 5. 轻盈堂鼓、檀板与小铙节拍
    const pc = FEST_PERC[bar % 2][s];
    if (pc === 'M') this._taiko(t, s === 0 ? 0.048 : 0.036, 'mid');
    else if (pc === 'r') this._taiko(t, 0.02, 'rim');
    else if (pc === 'c') this._cymbal(t, 0.014, 0.22);

    // 6. 暖笙和声垫底（每2小节铺一层暖意）
    if (s === 0 && bar % 2 === 0) {
      this._pad([pf(MAJ, ch[0] + 5, D3), pf(MAJ, ch[2] + 5, D3)], 0.0065, sd * 16, t);
    }
  }

  // 秘境探索：古琴泛音 + 空灵玉磬 + 低沉幽邃空间脉动 + 偶发孤寂洞箫
  _mRealm(s, bar, t, sd) {
    const cyc = bar % 8;
    const rootDeg = REALM_ROOTS[cyc];
    const rootLow = pf(MIN, rootDeg, 73.42);

    // 1. 低沉幽邃空间脉动（0 / 6 / 10 切分呼吸低脉，营造秘境压迫与神秘感）
    if (s === 0) {
      this._realmPulse(rootLow, 0.044, sd * 9.5, t);
    } else if (s === 6 || s === 10) {
      this._realmPulse(rootLow, s === 6 ? 0.026 : 0.022, sd * 5.2, t);
    }

    // 2. 古琴低音散音托底（每2小节首拍吟猱余韵）
    if (s === 0 && bar % 2 === 0) {
      this._guqin(pf(MIN, rootDeg, D3), 0.058, sd * 18, t, false, -0.18, 0.22);
    }

    // 3. 古琴清透泛音（星布回声，空灵古奥）
    REALM_HARMONICS[bar % REALM_HARMONICS.length].forEach(([st, deg]) => {
      if (st === s) {
        const pan = clamp(((st % 10) - 4.5) * 0.14, -0.62, 0.62);
        this._guqin(pf(MIN, rootDeg + deg, D3), st === 0 ? 0.036 : 0.028, sd * 9, t, true, pan, 0.48);
      }
    });

    // 4. 空灵玉磬点染（长尾混响回声）
    REALM_QING[bar % REALM_QING.length].forEach(([st, deg]) => {
      if (st === s) {
        const pan = st < 8 ? -0.45 : 0.45;
        this._chime(pf(MIN, deg, D3), 0.017, t, this.musicBus, 0.58, pan, 2.9);
      }
    });

    // 5. 偶发幽远洞箫与深处心跳暗鼓（每 4 小节尾部提示秘境深处危局）
    if ((cyc === 3 || cyc === 7) && s === 0) {
      this._flute(pf(MIN, cyc === 7 ? 10 : 8, D3), 0.016, sd * 14, t);
    }
    if (s === 0 && bar % 4 === 2) {
      this._taiko(t, 0.046, 'big');
    } else if (s === 12 && cyc === 7) {
      this._taiko(t, 0.038, 'big');
      this._taiko(t + sd * 2, 0.03, 'mid');
    }
  }

  // Boss 专属紧张对决配乐：疾驰战鼓 + 暗铜低音切分 + 凌厉二胡/唢呐对决旋律（二阶叠加强烈战鼓滚奏）
  _mBoss(s, bar, t, sd) {
    if (this._bossPhase >= 3) {
      return this._mApexHomecoming(s, bar, t, sd);
    }
    const cyc = bar % 8;
    const root = BOSS_ROOTS[cyc];
    const p2 = this._bossPhase >= 2;

    // 1. 高压疾驰战鼓（二阶段自动叠加强烈滚奏与双踩连鼓）
    const dPat = DRUMS.boss[bar % 4][s];
    const boost = bar % 4 === 3 && s >= 10 ? 0.76 + (s - 10) * 0.06 : 1;
    if (dPat === 'B') this._taiko(t, (p2 ? 0.135 : 0.118) * boost, 'big');
    else if (dPat === 'M') this._taiko(t, (p2 ? 0.078 : 0.064) * boost, 'mid');
    else if (dPat === 'r') this._taiko(t, 0.03, 'rim');
    else if (dPat === 'c') this._cymbal(t, p2 ? 0.024 : 0.018, 0.34);

    if (p2) {
      if (s === 12 && bar % 2 === 1) this._drumRoll(t, sd, 6, 0.082);
      else if (s === 14 && bar % 2 === 0) this._drumRoll(t, sd, 4, 0.068);
      if ((s === 4 || s === 12) && bar % 2 === 0) this._cymbal(t, 0.014, 0.22);
    }

    // 2. 紧张低音切分铜管 Riff
    BOSS_RIFF.forEach(([st, deg, len]) => {
      if (st === s) {
        const bf = pf(MIN, deg + root, 73.42);
        if (st % 4 === 0) {
          this._brass(bf, 0.044, len * sd * 0.9, t, null, { sub: true, atk: 0.012, rel: 0.04, q: 3.0 });
        } else {
          this._osc(this.musicBus, {
            type: 'sawtooth',
            f0: bf,
            t,
            dur: len * sd * 0.85,
            vol: 0.03,
            atk: 0.006,
            filter: { type: 'lowpass', f0: bf * 5.8, f1: bf * 1.9, q: 2.5 },
          });
        }
      }
    });

    // 3. 急促古筝张力拨弦（紧咬节拍，增强国风对决肃杀感）
    if (s % 4 === 0 || (p2 && s % 4 === 2)) {
      const gDeg = root + (s % 8 === 0 ? 5 : s % 8 === 4 ? 7 : 8);
      this._pluck(pf(MIN, gDeg, D3), s % 4 === 0 ? 0.036 : 0.024, 0.52, t, null, (s % 8 < 4) ? -0.35 : 0.35);
    }

    // 4. Boss 专属凌厉主旋律（A段冷冽二胡、B段炽烈唢呐 + 强力铜管和弦）
    const phrase = BOSS_LEAD[bar % 4];
    phrase.forEach(([st, deg, len]) => {
      if (st === s) {
        const lf = pf(MIN, deg, 293.66);
        if (cyc < 4 && !p2) {
          this._erhu(lf, 0.022, len * sd * 0.92, t, false);
        } else {
          this._suona(lf, p2 ? 0.022 : 0.019, len * sd * 0.92, t);
        }
      }
    });

    if (s === 0 && bar % 2 === 0) {
      const rf = pf(MIN, root, 146.83);
      [rf, rf * 1.5].forEach((f, i) => {
        this._brass(f, 0.022 - i * 0.004, sd * 5.5, t, null, { bright: p2, atk: 0.025, scoop: i === 0 });
      });
    }
    if (s === 0 && cyc === 0) {
      this._gongHit(98.0, 0.048, 2.8, t);
    }
  }

  // 终极试炼·太初归源三阶交响：一阶天工 / 二阶道法战鼓滚奏 / 三阶归宗重现开局首日古筝主旋律
  _mApex(s, bar, t, sd) {
    if (this._bossPhase >= 3) {
      return this._mApexHomecoming(s, bar, t, sd);
    }
    const cyc = bar % 8;
    const rootDeg = SPACE_ROOTS[cyc];
    const rootLow = pf(MIN, rootDeg, 73.42);
    const p2 = this._bossPhase >= 2;

    // 1. 宏大深空合成器铺底
    if (s === 0) {
      this._spacePad(rootLow, p2 ? 0.04 : 0.035, sd * 17.5, t);
    }

    // 2. 史诗宇宙战鼓（二阶段叠加强烈战鼓滚奏与密集双踩）
    const dPat = DRUMS.apex[bar % 4][s];
    const boost = bar % 4 === 3 && s >= 10 ? 0.78 + (s - 10) * 0.06 : 1;
    if (dPat === 'B') this._taiko(t, (p2 ? 0.138 : 0.122) * boost, 'big');
    else if (dPat === 'M') this._taiko(t, (p2 ? 0.078 : 0.066) * boost, 'mid');
    else if (dPat === 'r') this._taiko(t, 0.028, 'rim');
    else if (dPat === 'c') this._cymbal(t, p2 ? 0.026 : 0.02, 0.48);

    if (p2) {
      if (s === 12 && bar % 2 === 1) this._drumRoll(t, sd, 6, 0.082);
      else if (s === 6 && bar % 2 === 0) this._drumRoll(t, sd, 4, 0.064);
    }

    // 3. 脉动深空铜管低音
    if (s % 4 === 0) {
      this._brass(pf(MIN, s === 12 ? rootDeg + 3 : rootDeg, 73.42), 0.04, sd * 1.8, t, null, { sub: true, atk: 0.012, rel: 0.05, q: 2.6 });
    } else if (s % 2 === 0) {
      const bf = pf(MIN, rootDeg, 73.42);
      this._osc(this.musicBus, {
        type: 'sawtooth',
        f0: bf,
        t,
        dur: sd * 1.35,
        vol: p2 ? 0.03 : 0.025,
        atk: 0.008,
        filter: { type: 'lowpass', f0: bf * (p2 ? 6.0 : 4.8), f1: bf * 1.8, q: 2.2 },
      });
    }

    // 4. 古筝星辰分解和弦 + 仙乐编钟
    const arpPat = SPACE_ARPS[Math.floor(bar / 2) % SPACE_ARPS.length];
    const ak = arpPat[s];
    if (ak != null) {
      const deg = rootDeg + ak + 5;
      const pan = clamp(((s % 8) - 3.5) * 0.18, -0.68, 0.68);
      this._starPluck(pf(MIN, deg, D3), s % 4 === 0 ? 0.038 : 0.026, s % 4 === 0 ? 1.2 : 0.78, t, pan);
    }
    SPACE_BELLS[bar % 4].forEach(([st, deg]) => {
      if (st === s) {
        this._bianzhong(pf(MIN, rootDeg + deg, D3), st === 0 ? 0.036 : 0.028, sd * 10, t, st === 0 ? -0.35 : 0.35);
      }
    });

    // 5. 史诗主旋律（二阶全程炽烈爆发）
    if (p2 || cyc >= 4) {
      SPACE_LEAD[bar % 4].forEach(([st, deg, len]) => {
        if (st === s) {
          const lf = pf(MIN, deg, 293.66);
          this._suona(lf, p2 ? 0.02 : 0.017, len * sd * 0.92, t);
          if (len >= 6) this._flute(lf * 2, 0.011, len * sd * 0.9, t + 0.03);
        }
      });
    }
    if (s === 0 && cyc === 0) {
      this._gongHit(73.42, 0.055, 3.6, t);
      if (bar > 0) this._cymbal(t, 0.028, 1.2);
    }
  }

  // 三阶段·归宗乐章：在宏大深空交响与战鼓之上，温柔明亮地重现开局首日 D 大五声古筝主旋律！
  _mApexHomecoming(s, bar, t, sd) {
    const cyc = bar % 8;
    const ch = DAY_CHORDS[cyc]; // 与开局首日完全一致的和弦进行！
    const rootLow = pf(MAJ, ch[0], 73.42);

    // 1. 宏大温暖 D 大调深空交响铺底
    if (s === 0) {
      this._spacePad(rootLow, 0.038, sd * 17.5, t);
    }

    // 2. 壮阔英雄战鼓 + 冲锋滚奏
    if (s === 0 || s === 8) this._taiko(t, 0.12, 'big');
    else if (s === 4 || s === 12) this._taiko(t, 0.072, 'mid');
    else if (s === 6 || s === 14) this._taiko(t, 0.03, 'rim');
    if (s === 12 && bar % 2 === 1) this._drumRoll(t, sd, 6, 0.072);
    if (s === 0 && bar % 4 === 0) this._cymbal(t, 0.026, 1.2);

    // 3. 开局首日古筝主旋律核心重现（以星辰回声古筝清晰奏出首日 DAY_ARPS 琶音与低音共鸣弦！）
    if (s % 2 === 0) {
      const halfStep = s >> 1;
      const arpSeq = DAY_ARPS[bar % 2];
      const k = arpSeq[halfStep];
      if (k != null) {
        const deg = ch[k % 3] + 5 * Math.floor(k / 3) + 5;
        const f = pf(MAJ, deg, D3);
        const vel = halfStep === 0 ? 0.052 : halfStep === 4 ? 0.046 : 0.038;
        const pan = clamp((deg - 9) * 0.09, -0.62, 0.62);
        this._starPluck(f, vel, halfStep === 0 ? 1.85 : 1.35, t, pan);
      }
    }
    if (s === 0) this._starPluck(pf(MAJ, ch[0], D3), 0.048, 2.4, t, -0.25);

    // 4. 温暖深情的归乡竹笛主题 + 庄严仙乐编钟礼赞
    APEX_HOME_FLUTE[bar % 4].forEach(([st, deg, len]) => {
      if (st === s) {
        this._flute(pf(MAJ, deg, D3), 0.025, len * sd * 0.96, t);
      }
    });
    if (s === 0) {
      this._bianzhong(pf(MAJ, ch[0] + 10, D3), 0.034, sd * 12, t, -0.35);
    } else if (s === 8) {
      this._bianzhong(pf(MAJ, ch[2] + 10, D3), 0.026, sd * 10, t, 0.35);
    }

    // 5. 每 4 小节温暖铜管强力和弦 + 第 8 小节星河古筝冲天刮奏
    if (s === 0 && bar % 2 === 0) {
      const rf = pf(MAJ, ch[0], 146.83);
      [rf, rf * 1.5].forEach((f, i) => {
        this._brass(f, 0.022 - i * 0.004, sd * 10, t, null, { atk: 0.14, rel: 0.4, scoop: i === 0 });
      });
    }
    if (s === 0 && cyc === 0) {
      this._gongHit(146.83, 0.052, 3.6, t);
    }
    if (cyc === 7 && s === 12) {
      for (let i = 0; i < 8; i++) {
        this._starPluck(pf(MAJ, 5 + i, D3), 0.018 + i * 0.0024, 1.0, t + i * 0.045, -0.55 + i * 0.16);
      }
    }
  }

  // 太古山灵交锋：庄严青铜编钟 + 苍茫悠远古笛 + 深沉远古战鼓（支持 1|2|3 阶段确定性升阶）
  _mGuardian(s, bar, t, sd) {
    const cyc = bar % 8;
    const p2 = this._bossPhase >= 2;
    const p3 = this._bossPhase >= 3;
    const scale = p3 ? MAJ : MIN;
    const rootDeg = GUARDIAN_ROOTS[cyc];
    const rootLow = pf(scale, rootDeg, 73.42);

    // 1. 山脉地脉低沉呼吸托底
    if (s === 0) {
      this._realmPulse(rootLow, p2 ? 0.046 : 0.038, sd * 17.5, t);
    }

    // 2. 深沉战鼓祭礼节拍（二阶段自动叠加强烈战鼓滚奏）
    const dPat = DRUMS.guardian[bar % 4][s];
    const boost = bar % 4 === 3 && s >= 10 ? 0.78 + (s - 10) * 0.06 : 1;
    if (dPat === 'B') this._taiko(t, (p2 ? 0.145 : 0.13) * boost, 'big');
    else if (dPat === 'M') this._taiko(t, (p2 ? 0.08 : 0.066) * boost, 'mid');
    else if (dPat === 'r') this._taiko(t, 0.028, 'rim');
    else if (dPat === 'c') this._cymbal(t, p2 ? 0.024 : 0.018, 0.45);
    if (p2) {
      if (s === 12 && bar % 2 === 1) this._drumRoll(t, sd, 6, 0.078);
      else if (s === 4 && bar % 2 === 0) this._taiko(t, 0.095, 'big');
    }

    // 3. 庄严青铜编钟和鸣（低沉主钟 + 山谷立体声回响）
    GUARDIAN_BELLS[bar % 4].forEach(([st, deg]) => {
      if (st === s) {
        const pan = st === 0 ? -0.38 : st >= 10 ? 0.38 : 0.12;
        this._bianzhong(pf(scale, rootDeg + deg, D3), st === 0 ? 0.042 : 0.03, sd * 12, t, pan);
      }
    });
    if (s === 0 && bar % 2 === 0) {
      this._bianzhong(pf(scale, rootDeg, D3), 0.036, sd * 16, t, -0.18);
    }

    // 4. 苍茫悠远古笛主旋律（高耸山巅的肃穆仙韵）
    if (p2 || cyc >= 2) {
      GUARDIAN_FLUTE[bar % 4].forEach(([st, deg, len]) => {
        if (st === s) {
          const ff = pf(scale, deg, D3);
          this._flute(ff, p2 ? 0.026 : 0.022, len * sd * 0.95, t);
          if (p3 && len >= 6) {
            this._starPluck(ff, 0.026, 1.35, t + 0.02, 0.3);
          }
        }
      });
    }

    // 5. 古琴山岳低音与泛音应答 + 8小节镇山大铜锣
    if (bar % 2 === 1 && (s === 4 || s === 12)) {
      this._guqin(pf(scale, rootDeg + (s === 4 ? 5 : 8), D3), 0.032, sd * 10, t, true, s === 4 ? -0.42 : 0.42, 0.44);
    }
    if (s === 0 && cyc === 0) {
      this._gongHit(98.0, 0.056, 3.6, t);
      if (bar > 0) this._cymbal(t, 0.026, 1.2);
    }
  }

  // 天外临凡史诗动态曲风：日蚀重低铜管 + 深空引力铺底 + 极光星碎古筝 + 警世编钟 + 战鼓三阶推进
  _mCosmicDescent(s, bar, t, sd) {
    const cyc = bar % 8;
    const p2 = this._bossPhase >= 2;
    const p3 = this._bossPhase >= 3;
    const scale = p3 ? MAJ : MIN;
    const rootDeg = DESCENT_ROOTS[cyc];
    const rootLow = pf(scale, rootDeg, 73.42);

    // 1. 压迫感深空日蚀低频铺底
    if (s === 0) {
      this._spacePad(rootLow, p2 ? 0.044 : 0.038, sd * 17.5, t);
    }

    // 2. 宏大日蚀铜管压境（每2小节首拍厚重低频号角齐鸣）
    if (s === 0 && bar % 2 === 0) {
      this._brass(rootLow, p2 ? 0.054 : 0.048, sd * 12, t, null, { atk: 0.28, rel: 0.65, sub: true, scoop: true, q: 2.0 });
      this._brass(rootLow * 1.5, 0.032, sd * 10, t + 0.04, null, { atk: 0.32, rel: 0.65, bright: p3 });
    } else if (s === 8 && p2) {
      this._brass(pf(scale, rootDeg + 2, 73.42), 0.036, sd * 6, t, null, { atk: 0.06, rel: 0.25, sub: true });
    }

    // 3. 毁灭与反击战鼓（二阶段自动叠加强烈滚奏与双踩）
    const dPat = DRUMS.cosmic_descent[bar % 4][s];
    const boost = bar % 4 === 3 && s >= 10 ? 0.78 + (s - 10) * 0.06 : 1;
    if (dPat === 'B') this._taiko(t, (p2 ? 0.14 : 0.125) * boost, 'big');
    else if (dPat === 'M') this._taiko(t, (p2 ? 0.078 : 0.064) * boost, 'mid');
    else if (dPat === 'r') this._taiko(t, 0.028, 'rim');
    else if (dPat === 'c') this._cymbal(t, p2 ? 0.026 : 0.02, 0.55);
    if (p2) {
      if (s === 12 && bar % 2 === 1) this._drumRoll(t, sd, 6, 0.082);
      else if (s === 6 && bar % 2 === 0) this._taiko(t, 0.095, 'big');
    }

    // 4. 极光裂变星碎古筝（下行冰冷星辰，三阶转明亮英雄上行）
    const arpPat = DESCENT_ARPS[bar % DESCENT_ARPS.length];
    const ak = arpPat[s];
    if (ak != null) {
      const deg = rootDeg + (p3 ? (15 - ak) : ak);
      const pan = clamp(((s % 8) - 3.5) * 0.2, -0.72, 0.72);
      this._starPluck(pf(scale, deg, D3), s % 4 === 0 ? 0.036 : 0.024, 1.05, t, pan);
    }

    // 5. 警世青铜编钟与天穹反击主旋律
    if (s === 0) {
      this._bianzhong(pf(scale, rootDeg + 10, D3), 0.036, sd * 13, t, -0.4);
    } else if (s === 10) {
      this._bianzhong(pf(scale, rootDeg + 7, D3), 0.028, sd * 10, t, 0.4);
    }
    if (p2 || cyc >= 4) {
      DESCENT_LEAD[bar % 4].forEach(([st, deg, len]) => {
        if (st === s) {
          const lf = pf(scale, deg, 293.66);
          if (p2 || p3) this._suona(lf, 0.02, len * sd * 0.92, t);
          else this._flute(lf * 2, 0.018, len * sd * 0.95, t);
        }
      });
    }

    // 6. 每 8 小节巨型星海镇山铜锣
    if (s === 0 && cyc === 0) {
      this._gongHit(73.42, 0.058, 3.8, t);
      if (bar > 0) this._cymbal(t, 0.028, 1.3);
    }
  }

  // ───────────────────────── 静音 / 音量 ─────────────────────────

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      const g = this.masterGain.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.setTargetAtTime(this.muted ? 0.0 : this.volume, now, 0.05);
    }
    if (!this.muted) {
      this._nextT = 0;
      this._ensure();
    }
    this._updateWeatherAmbience(0.08);
    return this.muted;
  }

  isMuted() {
    return this.muted;
  }

  setVolume(v) {
    this.volume = clamp(Number(v) || 0, 0, 1.5);
    if (this.masterGain && this.ctx && !this.muted) this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
  }

  setMusicVolume(v) {
    this.musicVolume = clamp(Number(v) || 0, 0, 1.5);
    if (this.musicBus && this.ctx) this.musicBus.gain.setTargetAtTime(this.musicVolume * MOODS[this._mood].level, this.ctx.currentTime, 0.1);
  }

  setSfxVolume(v) {
    this.sfxVolume = clamp(Number(v) || 0, 0, 1.5);
    if (this.sfxBus && this.ctx) this.sfxBus.gain.setTargetAtTime(this.sfxVolume * SFX_GAIN, this.ctx.currentTime, 0.05);
  }

  // 大爆炸时音乐短暂避让（侧链感，纯 Web Audio 精确延时调度；P1-13 受凯旋静默独占锁严格保护）
  _duck(amount = 0.45, dur = 0.6, delay = 0) {
    if (!this.musicDuck || !this.ctx || this._skipDuck) return false;
    const now = this.ctx.currentTime;
    const start = now + Math.max(0, delay);
    if (this._victoryHushUntil > 0 && (now < this._victoryHushUntil || start < this._victoryHushUntil)) {
      return false;
    }
    const g = this.musicDuck.gain;
    g.cancelScheduledValues(start);
    g.setValueAtTime(delay > 0 ? 1.0 : g.value, start);
    g.linearRampToValueAtTime(clamp(amount, 0.05, 1.0), start + 0.03);
    g.setTargetAtTime(1.0, start + 0.08, Math.max(0.05, dur / 3));
    return true;
  }

  // 公开侧链避让别名（同样受 _victoryHushUntil 独占静默锁保护）
  duckBgm(amount = 0.45, dur = 0.6, delay = 0) {
    return this._duck(amount, dur, delay);
  }

  // ───────────────────────── 兼容旧版私有方法 ─────────────────────────

  _tone(wave, fStart, fEnd, vol, dur, delay = 0) {
    const ctx = this._ensure();
    if (!ctx) return;
    if (this._victorySilenceUntil > 0 && ctx.currentTime < this._victorySilenceUntil) return;
    this._osc(this._out(), { type: wave, f0: fStart, f1: fEnd, t: ctx.currentTime + delay, dur, vol, atk: Math.min(0.012, dur * 0.2) });
  }

  _noiseSweep(fStart, fMid, fEnd, vol, dur, q = 2.0) {
    const ctx = this._ensure();
    if (!ctx) return;
    if (this._victorySilenceUntil > 0 && ctx.currentTime < this._victorySilenceUntil) return;
    this._nz(this._out(), { t: ctx.currentTime, dur, vol, f0: fStart, fm: fMid, f1: fEnd, q, atk: 0.015 });
  }

  // ───────────────────────── 音效入口 ─────────────────────────

  play(type, opts) {
    const ctx = this._ensure();
    if (!ctx || !this.sfxBus || typeof type !== 'string') return false;
    const key = Object.hasOwn(ALIAS, type) ? ALIAS[type] : type;
    const fnName = '_s_' + key;
    if (!Object.hasOwn(SoundEngine.prototype, fnName) && typeof this[fnName] !== 'function') return false;
    const fn = this[fnName];
    if (typeof fn !== 'function') return false;
    // P1-13: boss_victory_hush 的 0..0.60s 绝对静默窗内拦截普通音效（零音频节点调度），除非显式 bypassHush
    if (
      this._victorySilenceUntil > 0
      && ctx.currentTime < this._victorySilenceUntil
      && key !== 'boss_victory_hush'
      && !(opts && opts.bypassHush)
    ) {
      return false;
    }
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const gap = Object.hasOwn(THROTTLE, key) ? THROTTLE[key] : 28;
    if (nowMs - (this._last[key] || 0) < gap) return false;
    if (this._voices > 260 && !CRITICAL.has(key)) return false;
    this._last[key] = nowMs;
    const trim = Object.hasOwn(TRIM, key) ? TRIM[key] : 1;
    const vol = (opts && opts.volume != null ? clamp(Number(opts.volume) || 0, 0, 2) : 1) * trim;
    const pan = opts && opts.pan ? clamp(Number(opts.pan) || 0, -1, 1) : 0;
    const prevSkipDuck = this._skipDuck;
    this._skipDuck = !!(opts && opts.skipDuck);
    try {
      fn.call(this, ctx.currentTime + 0.004, vol, pan, opts);
      return true;
    } catch (e) { /* 音效失败绝不影响游戏 */ } finally {
      this._skipDuck = prevSkipDuck;
    }
    return false;
  }

  // 兼容别名：playSfx
  playSfx(type, opts) {
    return this.play(type, opts);
  }

  // 解析可选递进音调倍率 opts.pitch（默认 1.0，安全钳位 0.5..2.0）
  _pitchMult(opts) {
    if (!opts || typeof opts !== 'object') return 1;
    const raw = Number(opts.pitch);
    return Number.isFinite(raw) && raw > 0 ? clamp(raw, 0.5, 2.0) : 1;
  }

  // UI 点击：木珠轻叩
  _s_click(t, v, p) {
    const o = this._voice(v, p);
    this._osc(o, { type: 'triangle', f0: 1750 * R(), f1: 1200, t, dur: 0.035, vol: 0.045, atk: 0.002 });
    this._osc(o, { type: 'sine', f0: 900, f1: 700, t, dur: 0.05, vol: 0.03, atk: 0.002 });
    this._nz(o, { t, dur: 0.02, vol: 0.02, ftype: 'highpass', f0: 4000, q: 0.7, atk: 0.001 });
  }

  // 剑斩：破风啸 + 剑身金属清鸣（支持可选 opts.pitch）
  _s_sword(t, v, p, opts) {
    const o = this._voice(v, p, 0.06);
    const pm = this._pitchMult(opts);
    const r = (pm !== 1 ? R(0.03) : R()) * pm;
    this._nz(o, { t, dur: 0.16, vol: 0.09, ftype: 'bandpass', f0: clamp(700 * r, 120, 12000), fm: clamp(3200 * r, 300, 13000), f1: clamp(1100 * pm, 150, 12000), q: 1.6, atk: 0.02 });
    this._osc(o, { type: 'sawtooth', f0: clamp(480 * r, 80, 10000), f1: clamp(140 * pm, 40, 6000), t, dur: 0.1, vol: 0.032, atk: 0.004, filter: { type: 'lowpass', f0: clamp(2400 * pm, 400, 13500) } });
    [[2630, 0.018, 0.2], [3970, 0.01, 0.13], [5210, 0.006, 0.08]].forEach(([f, a, d]) => {
      this._osc(o, { type: 'sine', f0: clamp(f * r, 120, 13500), t: t + 0.03, dur: d, vol: a, atk: 0.002 });
    });
  }

  // 灵铳：击发脆响 + 低频后坐 + 硝烟尾
  _s_gun(t, v, p) {
    const o = this._voice(v, p, 0.08);
    const r = R(0.1);
    this._nz(o, { t, dur: 0.07, vol: 0.1, ftype: 'bandpass', f0: 2400 * r, f1: 600, q: 0.9, atk: 0.001 });
    this._osc(o, { type: 'square', f0: 260 * r, f1: 55, t, dur: 0.1, vol: 0.06, atk: 0.002, filter: { type: 'lowpass', f0: 1800, f1: 300 } });
    this._osc(o, { type: 'sine', f0: 120, f1: 45, t, dur: 0.12, vol: 0.09, atk: 0.002 });
    this._nz(o, { t: t + 0.02, dur: 0.22, vol: 0.025, ftype: 'lowpass', f0: 900, f1: 200, q: 0.5, atk: 0.01 });
  }

  // 法术：上行灵光 + 星屑闪烁
  _s_magic(t, v, p) {
    const o = this._voice(v, p, 0.2, 0.15);
    this._osc(o, { type: 'sine', f0: 520 * R(), f1: 1140, t, dur: 0.22, vol: 0.05, atk: 0.01 });
    this._osc(o, { type: 'triangle', f0: 780, f1: 1560, t: t + 0.03, dur: 0.18, vol: 0.024, atk: 0.01 });
    for (let i = 0; i < 4; i++) {
      this._osc(o, { type: 'sine', f0: 1800 + Math.random() * 2400, t: t + 0.04 + i * 0.035, dur: 0.15, vol: 0.011, atk: 0.002 });
    }
    this._nz(o, { t, dur: 0.25, vol: 0.018, ftype: 'highpass', f0: 6000, q: 0.5, atk: 0.04 });
  }

  // 采矿：镐击闷响 + 晶石非谐波清鸣（支持 opts.pitch 递升手感：如 0.85 → 1.38 越敲越脆！）
  _s_mine(t, v, p, opts) {
    const o = this._voice(v, p, 0.15);
    const pm = this._pitchMult(opts);
    const r = (pm !== 1 ? R(0.03) : R()) * pm;
    this._osc(o, { type: 'triangle', f0: clamp(320 * r, 80, 10000), f1: clamp(110 * pm, 40, 4000), t, dur: 0.08, vol: 0.07, atk: 0.001 });
    this._nz(o, { t, dur: 0.04, vol: 0.07, ftype: 'bandpass', f0: clamp(3000 * pm, 600, 13000), q: 1.5, atk: 0.001 });
    const b = 1650 * (pm !== 1 ? R(0.03) : R(0.14)) * pm;
    [[1, 0.03, 0.45], [1.51, 0.018, 0.32], [2.37, 0.012, 0.22], [3.11, 0.006, 0.15]].forEach(([m, a, d]) => {
      this._osc(o, { type: 'sine', f0: clamp(b * m, 120, 13500), t: t + 0.004, dur: d, vol: a, atk: 0.001 });
    });
  }

  // 收获：古筝双音 + 叶片沙沙 + 闪光
  _s_harvest(t, v, p) {
    const o = this._voice(v, p, 0.1);
    this._pluck(587.33, 0.06, 0.3, t, o);
    this._pluck(880, 0.06, 0.4, t + 0.07, o);
    this._nz(o, { t, dur: 0.12, vol: 0.03, ftype: 'bandpass', f0: 3500, q: 0.8, atk: 0.01 });
    this._osc(o, { type: 'sine', f0: 1760, t: t + 0.12, dur: 0.2, vol: 0.012, atk: 0.002 });
  }

  // 命中：闷击 + 撕裂 + 皮肉噪声（支持可选 opts.pitch）
  _s_hit(t, v, p, opts) {
    const o = this._voice(v, p);
    const pm = this._pitchMult(opts);
    const r = (pm !== 1 ? R(0.04) : R(0.12)) * pm;
    this._osc(o, { type: 'sine', f0: clamp(170 * r, 45, 4000), f1: clamp(50 * pm, 28, 1200), t, dur: 0.14, vol: 0.1, atk: 0.001 });
    this._osc(o, { type: 'sawtooth', f0: clamp(160 * r, 45, 4000), f1: clamp(55 * pm, 28, 1200), t, dur: 0.1, vol: 0.04, atk: 0.002, filter: { type: 'lowpass', f0: clamp(1600 * pm, 300, 12000), f1: clamp(400 * pm, 120, 6000) } });
    this._nz(o, { t, dur: 0.07, vol: 0.08, ftype: 'bandpass', f0: clamp(1200 * pm, 300, 11000), f1: clamp(400 * pm, 120, 6000), q: 1.2, atk: 0.001 });
  }

  // 受伤：沉闷撞击 + 喉音共鸣 + 刺痛不协和
  _s_hurt(t, v, p) {
    const o = this._voice(v, p, 0.05);
    this._osc(o, { type: 'sine', f0: 140, f1: 45, t, dur: 0.16, vol: 0.1, atk: 0.001 });
    this._osc(o, { type: 'sawtooth', f0: 210 * R(), f1: 130, t, dur: 0.17, vol: 0.05, atk: 0.006, filter: { type: 'bandpass', f0: 700, q: 2.5 } });
    this._nz(o, { t, dur: 0.05, vol: 0.07, ftype: 'bandpass', f0: 900, q: 1, atk: 0.001 });
    this._osc(o, { type: 'sine', f0: 311, t: t + 0.01, dur: 0.2, vol: 0.014, atk: 0.005 });
    this._osc(o, { type: 'sine', f0: 330, t: t + 0.01, dur: 0.2, vol: 0.014, atk: 0.005 });
  }

  // 大捷 / 突破：古铜锣 + 古筝五声和弦
  _s_gong(t, v, p) {
    const o = this._voice(v, p, 0.35);
    this._gongHit(110, 0.085, 3.2, t, o);
    [293.66, 440, 587.33, 880].forEach((f, i) => this._pluck(f, 0.06, 1.45, t + i * 0.075, o, (i - 1.5) * 0.25));
  }

  // 警报：双声号角 + 战鼓
  _s_warn(t, v, p) {
    const o = this._voice(v, p, 0.15);
    this._osc(o, { type: 'sawtooth', f0: 190, f1: 128, t, dur: 0.38, vol: 0.06, atk: 0.02, filter: { type: 'lowpass', f0: 1400, f1: 500 } });
    this._osc(o, { type: 'triangle', f0: 142.5, f1: 96, t: t + 0.03, dur: 0.42, vol: 0.05, atk: 0.02 });
    this._taiko(t, 0.07, 'mid', o);
  }

  // 建造：木石落榫 + 玉扣清响 + 扬尘
  _s_build(t, v, p) {
    const o = this._voice(v, p, 0.08);
    this._osc(o, { type: 'triangle', f0: 190 * R(), f1: 80, t, dur: 0.09, vol: 0.08, atk: 0.001 });
    this._nz(o, { t, dur: 0.06, vol: 0.07, ftype: 'lowpass', f0: 600, q: 0.7, atk: 0.001 });
    this._osc(o, { type: 'triangle', f0: 740, f1: 1080, t: t + 0.038, dur: 0.065, vol: 0.045, atk: 0.002 });
    this._osc(o, { type: 'sine', f0: 1480, f1: 1180, t: t + 0.045, dur: 0.05, vol: 0.022, atk: 0.002 });
    this._nz(o, { t: t + 0.03, dur: 0.15, vol: 0.014, ftype: 'highpass', f0: 2500, q: 0.5, atk: 0.02 });
  }

  // 冲刺：剑气破风 + 玉光剑鸣
  _s_dash(t, v, p) {
    const o = this._voice(v, p, 0.08);
    this._nz(o, { t, dur: 0.2, vol: 0.09, ftype: 'bandpass', f0: 500, fm: 2600, f1: 700, q: 1.6, atk: 0.03 });
    this._osc(o, { type: 'sine', f0: 340, f1: 1020, t, dur: 0.12, vol: 0.05, atk: 0.008 });
    this._osc(o, { type: 'triangle', f0: 1020, f1: 620, t: t + 0.08, dur: 0.11, vol: 0.035, atk: 0.004 });
  }

  // Boss 降临：青铜战号 + 战鼓 + 地鸣
  _s_boss(t, v, p) {
    const o = this._voice(v, p, 0.3);
    this._duck(0.4, 1.2);
    [73.42, 110.0, 147.8].forEach((f, i) => {
      this._brass(f, i === 0 ? 0.075 : 0.05, 0.9, t, o, { atk: 0.06, rel: 0.4, fall: 0.88, sub: i === 0 });
    });
    this._taiko(t, 0.13, 'big', o);
    this._nz(o, { t, dur: 1.4, vol: 0.07, ftype: 'lowpass', f0: 220, f1: 80, q: 0.7, atk: 0.1, brown: true });
    this._pluck(220.0, 0.06, 1.15, t, o);
  }

  // 驯服：五声上行琶音 + 仙灵晶鸣
  _s_tame(t, v, p) {
    const o = this._voice(v, p, 0.2, 0.2);
    [587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
      this._pluck(f, 0.055, 0.65, t + i * 0.072, o, (i - 1.5) * 0.2);
      this._osc(o, { type: 'sine', f0: f * 2, t: t + i * 0.072, dur: 0.24, vol: 0.016, atk: 0.003 });
    });
    this._chime(1760, 0.02, t + 0.32, o, 0, 0, 1.4);
  }

  // 灵石入账：双金属币叮当
  _s_coin(t, v, p) {
    const o = this._voice(v, p, 0.06);
    this._osc(o, { type: 'sine', f0: 987.77, t, dur: 0.09, vol: 0.06, atk: 0.002 });
    this._osc(o, { type: 'triangle', f0: 1975.53, t, dur: 0.06, vol: 0.018, atk: 0.002 });
    this._osc(o, { type: 'sine', f0: 1318.51, t: t + 0.065, dur: 0.24, vol: 0.07, atk: 0.002 });
    this._osc(o, { type: 'triangle', f0: 2637.02, t: t + 0.065, dur: 0.15, vol: 0.02, atk: 0.002 });
    this._nz(o, { t: t + 0.065, dur: 0.05, vol: 0.012, ftype: 'highpass', f0: 7000, q: 0.5, atk: 0.001 });
  }

  // 伐木：斧刃切入 + 木干共振 + 低频闷震 + 木屑（支持可选 opts.pitch 递升砍伐手感）
  _s_chop(t, v, p, opts) {
    const o = this._voice(v, p, 0.1);
    const pm = this._pitchMult(opts);
    const r = (pm !== 1 ? R(0.03) : R(0.12)) * pm;
    this._nz(o, { t, dur: 0.035, vol: 0.09, ftype: 'bandpass', f0: clamp(2200 * r, 450, 12500), q: 2.5, atk: 0.001 });
    this._osc(o, { type: 'triangle', f0: clamp(210 * r, 55, 6000), f1: clamp(175 * r, 45, 5000), t, dur: 0.18, vol: 0.08, atk: 0.002 });
    this._osc(o, { type: 'sine', f0: clamp(470 * r, 100, 9000), f1: clamp(430 * r, 90, 8500), t, dur: 0.12, vol: 0.045, atk: 0.002 });
    this._osc(o, { type: 'sine', f0: clamp(920 * r, 180, 12000), t, dur: 0.06, vol: 0.02, atk: 0.001 });
    this._osc(o, { type: 'sine', f0: clamp(95 * pm, 36, 2000), f1: clamp(60 * pm, 28, 1200), t, dur: 0.1, vol: 0.07, atk: 0.001 });
    this._nz(o, { t: t + 0.02, dur: 0.06, vol: 0.02, ftype: 'highpass', f0: clamp(3000 * pm, 900, 13000), q: 0.6, atk: 0.003 });
  }

  // 播种：松土轻拍 + 嫩芽灵光
  _s_plant(t, v, p) {
    const o = this._voice(v, p, 0.08, 0.15);
    this._nz(o, { t, dur: 0.06, vol: 0.08, ftype: 'lowpass', f0: 500, q: 0.7, atk: 0.002 });
    this._nz(o, { t: t + 0.09, dur: 0.06, vol: 0.06, ftype: 'lowpass', f0: 380, q: 0.7, atk: 0.002 });
    this._osc(o, { type: 'sine', f0: 180, f1: 120, t, dur: 0.06, vol: 0.04, atk: 0.002 });
    [2349.3, 2960, 3520].forEach((f, i) => {
      this._osc(o, { type: 'sine', f0: f * R(0.04), t: t + 0.12 + i * 0.05, dur: 0.25, vol: 0.01, atk: 0.002 });
    });
  }

  // 浇水：水花 + 细流 + 气泡 + 水光
  _s_water(t, v, p) {
    const o = this._voice(v, p, 0.12, 0.1);
    this._nz(o, { t, dur: 0.28, vol: 0.06, ftype: 'bandpass', f0: 2800, f1: 700, q: 0.8, atk: 0.01 });
    this._nz(o, { t, dur: 0.35, vol: 0.02, ftype: 'highpass', f0: 1500, q: 0.5, atk: 0.05 });
    for (let i = 0; i < 4; i++) {
      const f = 380 + Math.random() * 320;
      this._osc(o, { type: 'sine', f0: f, f1: f * 1.8, t: t + 0.05 + i * 0.06 + Math.random() * 0.02, dur: 0.05 + Math.random() * 0.03, vol: 0.03, atk: 0.003 });
    }
    this._osc(o, { type: 'sine', f0: 2960, t: t + 0.2, dur: 0.2, vol: 0.008, atk: 0.002 });
    this._osc(o, { type: 'sine', f0: 3951, t: t + 0.26, dur: 0.18, vol: 0.006, atk: 0.002 });
  }

  // 火炮：初爆脆裂 + 重低音轰鸣 + 滚滚余震
  _s_cannon(t, v, p) {
    const o = this._voice(v, p, 0.35);
    this._duck(0.5, 0.6);
    const r = R(0.1);
    this._nz(o, { t, dur: 0.05, vol: 0.12, ftype: 'highpass', f0: 1500, q: 0.6, atk: 0.001 });
    this._osc(o, { type: 'sine', f0: 95 * r, f1: 32, t, dur: 0.9, vol: 0.2, atk: 0.003 });
    this._osc(o, { type: 'triangle', f0: 60 * r, f1: 30, t, dur: 0.6, vol: 0.1, atk: 0.003 });
    this._nz(o, { t, dur: 1.3, vol: 0.12, ftype: 'lowpass', f0: 900, f1: 90, q: 0.6, atk: 0.005 });
    this._nz(o, { t: t + 0.05, dur: 1.4, vol: 0.06, ftype: 'lowpass', f0: 260, f1: 70, q: 0.7, atk: 0.1, brown: true });
  }

  // 陨星：破空呼啸 + 撼地巨爆 + 碎石飞溅
  _s_meteor(t, v, p) {
    const o = this._voice(v, p, 0.45);
    this._osc(o, { type: 'sine', f0: 2400, f1: 420, t, dur: 0.28, vol: 0.03, atk: 0.04 });
    this._nz(o, { t, dur: 0.3, vol: 0.05, ftype: 'bandpass', f0: 3000, f1: 800, q: 1.2, atk: 0.08 });
    const ti = t + 0.24;
    this._nz(o, { t: ti, dur: 0.06, vol: 0.13, ftype: 'highpass', f0: 1200, q: 0.6, atk: 0.001 });
    this._osc(o, { type: 'sine', f0: 70, f1: 25, t: ti, dur: 1.4, vol: 0.24, atk: 0.003 });
    this._osc(o, { type: 'triangle', f0: 48, f1: 24, t: ti, dur: 0.9, vol: 0.1, atk: 0.004 });
    this._nz(o, { t: ti, dur: 1.9, vol: 0.14, ftype: 'lowpass', f0: 1200, f1: 60, q: 0.6, atk: 0.005 });
    this._nz(o, { t: ti + 0.05, dur: 2.0, vol: 0.07, ftype: 'lowpass', f0: 240, f1: 60, q: 0.7, atk: 0.15, brown: true });
    for (let i = 0; i < 6; i++) {
      this._nz(o, { t: ti + 0.12 + Math.random() * 0.9, dur: 0.04, vol: 0.02, ftype: 'highpass', f0: 2000 + Math.random() * 2000, q: 0.8, atk: 0.001 });
    }
    this._duck(0.35, 1.0, 0.24);
  }

  // 雷击：电弧噼啪 + 嗡鸣 + 闪击下扫 + 远雷滚动
  _s_lightning(t, v, p) {
    const o = this._voice(v, p, 0.4);
    this._crackle(o, t, 0.35, 0.12);
    const buzz = this._osc(o, { type: 'sawtooth', f0: 90, t, dur: 0.3, vol: 0.05, atk: 0.003, filter: { type: 'bandpass', f0: 900, q: 0.8 } });
    for (let i = 1; i < 15; i++) buzz.frequency.setValueAtTime(60 + Math.random() * 110, t + i * 0.02);
    this._osc(o, { type: 'square', f0: 3200, f1: 200, t, dur: 0.12, vol: 0.03, atk: 0.001 });
    this._nz(o, { t: t + 0.12, dur: 1.6, vol: 0.1, ftype: 'lowpass', f0: 420, f1: 80, q: 0.6, atk: 0.08, brown: true });
  }

  // 天基轨道炮：充能上扫 → 光束 + 电弧 → 冲击轰鸣
  _s_orbital(t, v, p) {
    const o = this._voice(v, p, 0.45);
    this._osc(o, { type: 'sine', f0: 180, f1: 1800, t, dur: 0.34, vol: 0.04, atk: 0.25, hold: 0.05 });
    this._osc(o, { type: 'sawtooth', f0: 90, f1: 900, t, dur: 0.34, vol: 0.02, atk: 0.25, hold: 0.05, filter: { type: 'lowpass', f0: 2200 } });
    const tb = t + 0.32;
    [110, 111.3].forEach((f) => this._osc(o, { type: 'sawtooth', f0: f, f1: f * 0.7, t: tb, dur: 0.55, vol: 0.045, atk: 0.005, filter: { type: 'lowpass', f0: 3000, f1: 600 } }));
    this._osc(o, { type: 'square', f0: 55, t: tb, dur: 0.5, vol: 0.035, atk: 0.005 });
    this._crackle(o, tb, 0.45, 0.1);
    this._osc(o, { type: 'sine', f0: 80, f1: 28, t: tb + 0.02, dur: 1.0, vol: 0.18, atk: 0.003 });
    this._nz(o, { t: tb + 0.02, dur: 1.2, vol: 0.09, ftype: 'lowpass', f0: 1000, f1: 80, q: 0.6, atk: 0.005 });
    this._duck(0.4, 0.8, 0.32);
  }

  // 成就：古筝刮奏引子 + 玉磬礼乐和弦 + 低锣托底
  _s_achievement(t, v, p) {
    const o = this._voice(v, p, 0.45, 0.25);
    this._duck(0.6, 1.4);
    for (let i = 0; i < 7; i++) this._pluck(pf(MAJ, 8 + i), 0.02 + i * 0.003, 0.7, t + i * 0.03, o, -0.5 + i * 0.16);
    const tc = t + 0.22;
    [587.33, 739.99, 880.0, 1174.66].forEach((f, i) => this._chime(f, 0.05, tc + i * 0.06, o, 0, (i - 1.5) * 0.3, 2.4));
    this._gongHit(146.83, 0.045, 2.5, tc, o);
    this._chime(1975.53, 0.025, tc + 0.45, o, 0, 0.3, 1.6);
  }

  // 歼星主炮：高压蓄能尖啸 → 低频维度撕裂主炮轰鸣 + 离子电弧余震
  _s_yamato_beam(t, v, p) {
    const o = this._voice(v, p, 0.48, 0.16);
    // 阶段1：0~0.38s 反应炉高压蓄能尖啸
    this._osc(o, { type: 'sine', f0: 190, f1: 2450, t, dur: 0.38, vol: 0.046, atk: 0.26, hold: 0.06 });
    this._osc(o, { type: 'sawtooth', f0: 95, f1: 1225, t, dur: 0.38, vol: 0.026, atk: 0.26, hold: 0.05, filter: { type: 'bandpass', f0: 420, f1: 4200, q: 3.8 } });
    this._osc(o, { type: 'triangle', f0: 62, f1: 290, t, dur: 0.36, vol: 0.035, atk: 0.2 });
    this._nz(o, { t, dur: 0.36, vol: 0.045, ftype: 'bandpass', f0: 520, f1: 5200, q: 2.2, atk: 0.26 });

    // 阶段2：0.36s 主炮爆发射束 + 低频撕裂轰鸣
    const tb = t + 0.36;
    this._duck(0.32, 1.35, 0.35);
    this._nz(o, { t: tb, dur: 0.07, vol: 0.12, ftype: 'highpass', f0: 1600, q: 0.6, atk: 0.001 });
    this._osc(o, { type: 'sine', f0: 118, f1: 27, t: tb, dur: 1.35, vol: 0.2, atk: 0.003 });
    this._osc(o, { type: 'square', f0: 55, f1: 34, t: tb, dur: 0.92, vol: 0.042, atk: 0.005, filter: { type: 'lowpass', f0: 520, f1: 140 } });
    [82.41, 83.8, 123.47].forEach((f, i) => {
      this._osc(o, {
        type: 'sawtooth',
        f0: f,
        f1: f * 0.68,
        t: tb,
        dur: 0.96,
        vol: i === 2 ? 0.032 : 0.044,
        atk: 0.006,
        filter: { type: 'lowpass', f0: 4200, f1: 320, q: 2.4 },
      });
    });
    this._crackle(o, tb, 0.82, 0.095);
    this._nz(o, { t: tb, dur: 1.15, vol: 0.1, ftype: 'bandpass', f0: 1750, f1: 240, q: 0.9, atk: 0.005 });
    this._nz(o, { t: tb + 0.04, dur: 1.5, vol: 0.075, ftype: 'lowpass', f0: 280, f1: 65, q: 0.7, atk: 0.08, brown: true });
  }

  // 降维星剑斩：凌厉仙剑清鸣 → 空间裂缝撕扯 → 立体声万剑齐发
  _s_star_slash(t, v, p) {
    const o = this._voice(v, p, 0.42, 0.28);
    const r = R(0.06);
    // 阶段1：凌厉剑鸣破空
    this._nz(o, { t, dur: 0.18, vol: 0.085, ftype: 'bandpass', f0: 900 * r, fm: 5600 * r, f1: 1400, q: 1.8, atk: 0.015 });
    [[1760, 0.028, 0.36], [2637, 0.02, 0.28], [3520, 0.014, 0.22], [4698, 0.009, 0.16]].forEach(([f, a, d]) => {
      this._osc(o, { type: 'sine', f0: f * 1.14 * r, f1: f * r, glide: 0.04, t, dur: d, vol: a, atk: 0.002 });
    });

    // 阶段2：维度撕裂低吼 + 电弧
    const tr = t + 0.11;
    this._duck(0.55, 0.85, 0.11);
    this._osc(o, { type: 'sine', f0: 128, f1: 34, t: tr, dur: 0.55, vol: 0.13, atk: 0.003 });
    [440, 447].forEach((f) => {
      this._osc(o, {
        type: 'sawtooth',
        f0: f * r,
        f1: f * 0.17,
        t: tr,
        dur: 0.52,
        vol: 0.036,
        atk: 0.008,
        filter: { type: 'bandpass', f0: 2300, f1: 240, q: 2.6 },
      });
    });
    this._crackle(o, tr, 0.44, 0.075);

    // 阶段3：立体声万剑齐发（8道五声剑啸左右穿梭）
    const swordNotes = [587.33, 698.46, 783.99, 880.0, 1046.5, 1174.66, 1396.91, 1760.0];
    swordNotes.forEach((f, i) => {
      const ts = t + 0.16 + i * 0.055;
      const sp = clamp(((i % 2 === 0 ? -1 : 1) * (0.28 + (i / swordNotes.length) * 0.55)) + p * 0.2, -0.95, 0.95);
      const po = this._pan(o, sp);
      this._nz(po, { t: ts, dur: 0.085, vol: 0.048, ftype: 'bandpass', f0: 1400 + i * 260, fm: 4800, f1: 1100, q: 2.4, atk: 0.004 });
      this._osc(po, { type: 'sine', f0: f * 2.02, f1: f * 1.98, t: ts, dur: 0.22, vol: 0.018, atk: 0.002 });
      this._osc(po, { type: 'triangle', f0: f, f1: f * 0.72, t: ts, dur: 0.11, vol: 0.022, atk: 0.002 });
    });
  }

  // 超新星大爆炸：重力坍缩深潜 → 瞬寂爆裂 → 毁天灭地星爆 + 结晶星尘余韵
  _s_supernova(t, v, p) {
    const o = this._voice(v, p, 0.52, 0.3);
    // 阶段1：0~0.42s 重力坍缩吸扯与低频下潜
    this._osc(o, { type: 'sine', f0: 320, f1: 38, t, dur: 0.42, vol: 0.085, atk: 0.28, hold: 0.08 });
    this._osc(o, { type: 'triangle', f0: 640, f1: 54, t, dur: 0.4, vol: 0.036, atk: 0.26 });
    this._nz(o, {
      t, dur: 0.42, ftype: 'bandpass', f0: 2800, f1: 160, q: 1.5,
      env: (param, t0, d) => {
        param.setValueAtTime(0.0001, t0);
        param.exponentialRampToValueAtTime(0.085, t0 + d - 0.03);
        param.linearRampToValueAtTime(0.0001, t0 + d);
      },
    });

    // 阶段2：0.46s 超新星毁天灭地大爆炸
    const te = t + 0.46;
    this._duck(0.28, 1.85, 0.45);
    this._nz(o, { t: te, dur: 0.075, vol: 0.13, ftype: 'highpass', f0: 1350, q: 0.5, atk: 0.001 });
    this._osc(o, { type: 'sine', f0: 84, f1: 22, t: te, dur: 1.95, vol: 0.23, atk: 0.003 });
    this._osc(o, { type: 'triangle', f0: 54, f1: 21, t: te, dur: 1.35, vol: 0.1, atk: 0.004 });
    this._nz(o, { t: te, dur: 2.05, vol: 0.135, ftype: 'lowpass', f0: 1850, f1: 55, q: 0.6, atk: 0.004 });
    this._nz(o, { t: te + 0.05, dur: 2.35, vol: 0.08, ftype: 'lowpass', f0: 240, f1: 55, q: 0.7, atk: 0.12, brown: true });
    this._gongHit(73.42, 0.055, 2.3, te + 0.01, o);

    // 阶段3：0.90s~2.70s 结晶星尘璀璨余韵
    const dust = [1174.66, 1318.51, 1479.98, 1760.0, 1975.53, 2349.32, 2637.02];
    dust.forEach((f, i) => {
      const td = te + 0.44 + i * 0.12 + Math.random() * 0.05;
      const pan = clamp(-0.8 + i * 0.27, -0.9, 0.9);
      this._chime(f, 0.018 - i * 0.0012, td, o, 0, pan, 1.45);
    });
  }

  // 双联星际灵能炮火：清脆错峰双连发 + 灵能晶频 + 利落低频弹射
  _s_plasma_laser(t, v, p) {
    const o = this._voice(v, p, 0.1, 0.08);
    const base = R(0.08);
    [0, 0.048].forEach((off, idx) => {
      const ts = t + off;
      const r = base * (idx === 0 ? 1 : 1.07);
      const po = this._pan(o, clamp(p + (idx === 0 ? -0.16 : 0.16), -1, 1));
      this._osc(po, {
        type: 'sawtooth',
        f0: 1680 * r,
        f1: 280 * r,
        glide: 0.075,
        t: ts,
        dur: 0.095,
        vol: 0.044,
        atk: 0.001,
        filter: { type: 'lowpass', f0: 3800, f1: 680, q: 1.4 },
      });
      this._osc(po, { type: 'sine', f0: 2850 * r, f1: 1080 * r, glide: 0.065, t: ts, dur: 0.085, vol: 0.024, atk: 0.001 });
      this._osc(po, { type: 'sine', f0: 210 * r, f1: 72, t: ts, dur: 0.06, vol: 0.052, atk: 0.001 });
      this._nz(po, { t: ts, dur: 0.028, vol: 0.042, ftype: 'highpass', f0: 3400, q: 0.8, atk: 0.001 });
    });
  }

  // 结晶护盾偏转震荡：晶格三音偏折 + 能量场拍频颤振 + 弹反高扫
  _s_shield_hit(t, v, p) {
    const o = this._voice(v, p, 0.22, 0.16);
    const r = R(0.1);
    // 晶格偏转清响（微上弯表现力场弹开）
    [[1180, 0.034, 0.34], [1890, 0.024, 0.26], [2740, 0.015, 0.18]].forEach(([f, a, d]) => {
      this._osc(o, { type: 'sine', f0: f * r, f1: f * 1.075 * r, glide: 0.05, t, dur: d, vol: a, atk: 0.002 });
    });
    // 能量护盾 26Hz 拍频震荡场
    this._osc(o, { type: 'triangle', f0: 320 * r, f1: 195 * r, t, dur: 0.24, vol: 0.036, atk: 0.002, filter: { type: 'bandpass', f0: 620, q: 2.0 } });
    this._osc(o, { type: 'triangle', f0: 346 * r, f1: 212 * r, t, dur: 0.24, vol: 0.032, atk: 0.002, filter: { type: 'bandpass', f0: 640, q: 2.0 } });
    // 偏转冲击 + 跳弹噪声
    this._osc(o, { type: 'sine', f0: 155, f1: 62, t, dur: 0.11, vol: 0.068, atk: 0.001 });
    this._nz(o, { t, dur: 0.095, vol: 0.052, ftype: 'bandpass', f0: 4200 * r, f1: 1700, q: 3.4, atk: 0.001 });
  }

  // 星门跃迁：空间折叠双向扭曲 → 曲率破壁瞬发 → 星海抵达清韵
  _s_warp_jump(t, v, p) {
    const o = this._voice(v, p, 0.34, 0.35);
    const r = R(0.06);
    // 阶段1：空间折叠（高频急升 + 低频深潜的反向扭曲错觉）
    this._osc(o, { type: 'sine', f0: 215 * r, f1: 1320 * r, t, dur: 0.2, vol: 0.048, atk: 0.035 });
    this._osc(o, { type: 'triangle', f0: 224 * r, f1: 1410 * r, t, dur: 0.2, vol: 0.032, atk: 0.035, filter: { type: 'bandpass', f0: 700, f1: 3200, q: 2.2 } });
    this._osc(o, { type: 'sine', f0: 135, f1: 42, t, dur: 0.22, vol: 0.082, atk: 0.01 });
    this._nz(o, { t, dur: 0.24, vol: 0.075, ftype: 'bandpass', f0: 360, fm: 3800, f1: 820, q: 2.8, atk: 0.035 });

    // 阶段2：曲率脱离瞬间爆音 + 星门抵近清鸣
    const tx = t + 0.17;
    this._osc(o, { type: 'sine', f0: 185, f1: 46, t: tx, dur: 0.24, vol: 0.11, atk: 0.002 });
    this._nz(o, { t: tx, dur: 0.11, vol: 0.065, ftype: 'bandpass', f0: 2700, f1: 580, q: 1.4, atk: 0.002 });
    [880.0, 1318.51, 1760.0].forEach((f, i) => {
      this._chime(f, 0.018 - i * 0.002, tx + 0.02 + i * 0.045, o, 0, clamp(p + (i - 1) * 0.35, -0.9, 0.9), 0.95);
    });
  }

  // 灵鱼咬钩：浮标下沉水花咚声 + 清脆双音玉铃提示
  _s_fish_bite(t, v, p) {
    const o = this._voice(v, p, 0.14, 0.08);
    const r = R(0.08);
    this._osc(o, { type: 'sine', f0: 260 * r, f1: 740 * r, glide: 0.065, t, dur: 0.095, vol: 0.065, atk: 0.002 });
    this._osc(o, { type: 'sine', f0: 160, f1: 68, t, dur: 0.075, vol: 0.055, atk: 0.002 });
    this._nz(o, { t, dur: 0.15, vol: 0.055, ftype: 'bandpass', f0: 2600 * r, f1: 880, q: 1.1, atk: 0.004 });
    // 高辨识度清亮叮咚提醒
    this._osc(o, { type: 'sine', f0: 1318.51, t: t + 0.018, dur: 0.14, vol: 0.045, atk: 0.002 });
    this._osc(o, { type: 'triangle', f0: 2637.02, t: t + 0.018, dur: 0.08, vol: 0.014, atk: 0.002 });
    this._osc(o, { type: 'sine', f0: 1975.53, t: t + 0.075, dur: 0.24, vol: 0.055, atk: 0.002 });
    this._osc(o, { type: 'triangle', f0: 3951.07, t: t + 0.075, dur: 0.12, vol: 0.016, atk: 0.002 });
  }

  // 完美垂钓：跃水大浪花 + 欢快五声古筝上行 + 仙灵玉磬和弦
  _s_fish_perfect(t, v, p) {
    const o = this._voice(v, p, 0.34, 0.22);
    this._nz(o, { t, dur: 0.26, vol: 0.068, ftype: 'bandpass', f0: 1200, fm: 3600, f1: 900, q: 1.0, atk: 0.012 });
    [520, 680, 880].forEach((f, i) => {
      this._osc(o, { type: 'sine', f0: f, f1: f * 1.9, t: t + 0.02 + i * 0.045, dur: 0.065, vol: 0.028, atk: 0.002 });
    });
    const notes = [587.33, 659.25, 739.99, 880.0, 1174.66];
    notes.forEach((f, i) => {
      this._pluck(f, 0.048 + i * 0.004, 0.72, t + 0.05 + i * 0.045, o, clamp(-0.45 + i * 0.22, -0.8, 0.8));
    });
    const tc = t + 0.27;
    [880.0, 1174.66, 1479.98].forEach((f, i) => {
      this._chime(f, 0.032 - i * 0.004, tc + i * 0.04, o, 0, (i - 1) * 0.35, 1.45);
    });
  }

  // 灵火打铁淬炼：重锤落砧沉响 + 精钢泛音震颤 + 炉火淬水滋滋声
  _s_reforge_anvil(t, v, p) {
    const o = this._voice(v, p, 0.24, 0.08);
    const r = R(0.08);
    // 重锤钝击
    this._osc(o, { type: 'triangle', f0: 195 * r, f1: 68, t, dur: 0.11, vol: 0.09, atk: 0.001 });
    this._osc(o, { type: 'sine', f0: 112 * r, f1: 46, t, dur: 0.13, vol: 0.085, atk: 0.001 });
    this._nz(o, { t, dur: 0.028, vol: 0.095, ftype: 'highpass', f0: 3200, q: 0.7, atk: 0.001 });
    // 铁砧清越金属泛音簇
    [
      [940, 0.046, 0.56],
      [1580, 0.034, 0.44],
      [2410, 0.024, 0.34],
      [3620, 0.015, 0.24],
      [4980, 0.009, 0.16],
    ].forEach(([f, a, d]) => {
      this._osc(o, { type: 'sine', f0: f * r, f1: f * 0.996 * r, t: t + 0.002, dur: d, vol: a, atk: 0.001 });
    });
    // 灵火淬炼尾气嘶鸣
    this._nz(o, { t: t + 0.045, dur: 0.28, vol: 0.038, ftype: 'bandpass', f0: 3800, f1: 1550, q: 1.0, atk: 0.02 });
  }

  // 仙品/洪荒神兵出世：神锤震天 + 灵火呼啸 + 古筝金光滚拂 + 编钟古锣礼赞
  _s_reforge_legend(t, v, p) {
    const o = this._voice(v, p, 0.48, 0.28);
    this._duck(0.45, 1.5);
    // 阶段1：神锤落砧巨响
    this._osc(o, { type: 'sine', f0: 110, f1: 38, t, dur: 0.45, vol: 0.15, atk: 0.002 });
    this._nz(o, { t, dur: 0.04, vol: 0.11, ftype: 'highpass', f0: 2600, q: 0.6, atk: 0.001 });
    [[987.77, 0.045, 0.75], [1661.22, 0.03, 0.58], [2637.02, 0.02, 0.42]].forEach(([f, a, d]) => {
      this._osc(o, { type: 'sine', f0: f, t: t + 0.002, dur: d, vol: a, atk: 0.001 });
    });
    // 阶段2：灵火腾空 + 7音古筝金光滚拂
    this._nz(o, { t: t + 0.04, dur: 0.36, vol: 0.055, ftype: 'bandpass', f0: 600, fm: 4200, f1: 1200, q: 1.4, atk: 0.08 });
    for (let i = 0; i < 7; i++) {
      this._pluck(pf(MAJ, 10 + i, D3), 0.024 + i * 0.0035, 0.85, t + 0.06 + i * 0.034, o, -0.55 + i * 0.18);
    }
    // 阶段3：洪荒编钟天音和弦 + 青铜古锣 + 星辰结晶余韵
    const tc = t + 0.28;
    this._gongHit(146.83, 0.058, 2.6, tc, o);
    [587.33, 880.0, 1174.66].forEach((f, i) => {
      this._bianzhong(f, 0.042 - i * 0.004, 2.2, tc + i * 0.055, (i - 1) * 0.35, o);
    });
    [1479.98, 1760.0, 2349.32].forEach((f, i) => {
      this._chime(f, 0.02 - i * 0.003, tc + 0.26 + i * 0.09, o, 0, (i - 1) * 0.45, 1.5);
    });
  }

  // Boss 地面预警：紧张上扬蓄力鸣响 + 双重锁定锐音（高清晰度提示玩家走位）
  _s_boss_telegraph(t, v, p) {
    const o = this._voice(v, p, 0.22, 0.12);
    // 紧张上升拍频蓄力
    this._osc(o, { type: 'sawtooth', f0: 175, f1: 440, t, dur: 0.46, vol: 0.042, atk: 0.08, filter: { type: 'bandpass', f0: 520, f1: 1850, q: 2.4 } });
    this._osc(o, { type: 'sawtooth', f0: 182, f1: 454, t, dur: 0.46, vol: 0.034, atk: 0.08, filter: { type: 'bandpass', f0: 560, f1: 1920, q: 2.4 } });
    this._nz(o, { t, dur: 0.42, vol: 0.042, ftype: 'bandpass', f0: 680, f1: 2600, q: 2.0, atk: 0.14 });
    // 双重锐利警示锁音
    this._osc(o, { type: 'triangle', f0: 880, f1: 860, t: t + 0.01, dur: 0.11, vol: 0.048, atk: 0.003 });
    this._osc(o, { type: 'triangle', f0: 1174.66, f1: 1150, t: t + 0.14, dur: 0.16, vol: 0.058, atk: 0.003 });
    this._osc(o, { type: 'sine', f0: 2349.32, t: t + 0.14, dur: 0.12, vol: 0.02, atk: 0.002 });
  }

  // Boss 二阶段狂暴觉醒：古龙/魔皇共振怒啸 + 撼地冲击波 + 暗铜战号（P1-12 纯音效，绝不副作用改写 BGM 阶段）
  _s_boss_phase2(t, v, p) {
    const o = this._voice(v, p, 0.46, 0.18);
    this._duck(0.32, 1.65);
    // 1. 撼地冲击波 + 巨型战鼓
    this._taiko(t, 0.14, 'big', o);
    this._osc(o, { type: 'sine', f0: 88, f1: 24, t, dur: 1.38, vol: 0.19, atk: 0.003 });
    // 2. 共振峰咆哮（双失谐低锯齿穿过咆哮共鸣滤波）
    const ctx = this.ctx;
    const roarFl = ctx.createBiquadFilter();
    roarFl.type = 'bandpass';
    roarFl.Q.value = 2.8;
    roarFl.frequency.value = 380;
    roarFl.frequency.setValueAtTime(380, t);
    roarFl.frequency.exponentialRampToValueAtTime(1180, t + 0.24);
    roarFl.frequency.exponentialRampToValueAtTime(240, t + 1.35);
    const roarEnv = ctx.createGain();
    roarEnv.gain.value = 0;
    roarEnv.gain.setValueAtTime(0.0001, t);
    roarEnv.gain.linearRampToValueAtTime(0.088, t + 0.12);
    roarEnv.gain.linearRampToValueAtTime(0.072, t + 0.72);
    roarEnv.gain.exponentialRampToValueAtTime(0.0001, t + 1.42);
    roarFl.connect(roarEnv);
    roarEnv.connect(o);
    [92, 95.5, 138].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.linearRampToValueAtTime(f * 1.55, t + 0.22);
      osc.frequency.exponentialRampToValueAtTime(f * 0.56, t + 1.38);
      g.gain.value = i === 2 ? 0.45 : 0.85;
      osc.connect(g);
      g.connect(roarFl);
      osc.start(t);
      osc.stop(t + 1.46);
      this._track(osc);
    });
    // 3. 暗黑战号与嘶吼沙砾电弧
    [73.42, 103.83, 110.0].forEach((f, i) => {
      this._brass(f, i === 0 ? 0.06 : 0.036, 1.15, t + 0.05, o, { atk: 0.08, rel: 0.45, fall: 0.85, sub: i === 0 });
    });
    this._nz(o, { t, dur: 1.5, vol: 0.085, ftype: 'lowpass', f0: 460, f1: 90, q: 0.7, atk: 0.08, brown: true });
    this._crackle(o, t + 0.04, 0.52, 0.07);
  }

  // 佳节烟花：升空哨音 → 高空礼花砰然绽放 → 立体声璀璨星火噼啪散落
  _s_firework(t, v, p) {
    const o = this._voice(v, p, 0.4, 0.22);
    const r = R(0.12);
    // 阶段1：升空咻鸣
    this._osc(o, { type: 'sine', f0: 940 * r, f1: 2520 * r, t, dur: 0.24, vol: 0.024, atk: 0.025 });
    this._nz(o, { t, dur: 0.24, vol: 0.028, ftype: 'bandpass', f0: 2400, f1: 4600, q: 2.2, atk: 0.03 });
    // 阶段2：高空轰然绽放
    const tb = t + 0.26;
    this._osc(o, { type: 'sine', f0: 148 * r, f1: 42, t: tb, dur: 0.36, vol: 0.14, atk: 0.002 });
    this._nz(o, { t: tb, dur: 0.42, vol: 0.105, ftype: 'lowpass', f0: 2600, f1: 220, q: 0.6, atk: 0.002 });
    // 阶段3：漫天星火噼啪 + 璀璨光点微响
    this._crackle(o, tb + 0.04, 0.72, 0.068);
    const sparkNotes = [1760, 2093, 2349.3, 2637, 2960, 3520, 3951];
    for (let i = 0; i < 7; i++) {
      const ts = tb + 0.08 + i * 0.095 + Math.random() * 0.05;
      const sp = clamp(p + (Math.random() - 0.5) * 1.4, -0.95, 0.95);
      const po = this._pan(o, sp);
      this._nz(po, { t: ts, dur: 0.024, vol: 0.026, ftype: 'highpass', f0: 3800 + Math.random() * 2400, q: 0.8, atk: 0.001 });
      this._osc(po, { type: 'sine', f0: sparkNotes[i] * R(0.05), t: ts, dur: 0.16, vol: 0.011, atk: 0.002 });
    }
  }

  // 雷火元素爆燃轰鸣：高压电弧引爆 + 炽金熔火震荡波 + 破甲碎裂金鸣
  _s_combo_detonate(t, v, p) {
    const o = this._voice(v, p, 0.44, 0.18);
    const r = R(0.08);
    this._duck(0.42, 0.95);
    // 1. 高压雷链引燃闪击
    this._crackle(o, t, 0.34, 0.11);
    this._osc(o, { type: 'square', f0: 3400 * r, f1: 240, t, dur: 0.11, vol: 0.032, atk: 0.001 });
    // 2. 炽火重低音爆燃冲击
    const tb = t + 0.022;
    this._nz(o, { t: tb, dur: 0.06, vol: 0.12, ftype: 'highpass', f0: 1500, q: 0.6, atk: 0.001 });
    this._osc(o, { type: 'sine', f0: 108 * r, f1: 26, t: tb, dur: 1.05, vol: 0.21, atk: 0.003 });
    this._osc(o, { type: 'triangle', f0: 66 * r, f1: 28, t: tb, dur: 0.72, vol: 0.095, atk: 0.003 });
    this._nz(o, { t: tb, dur: 1.25, vol: 0.125, ftype: 'lowpass', f0: 1650, f1: 75, q: 0.6, atk: 0.004 });
    this._nz(o, { t: tb + 0.04, dur: 1.35, vol: 0.068, ftype: 'lowpass', f0: 260, f1: 65, q: 0.7, atk: 0.09, brown: true });
    // 3. 破甲易伤碎晶金属声
    [[1320, 0.026, 0.28], [1865, 0.019, 0.22], [2640, 0.012, 0.16]].forEach(([f, a, d]) => {
      this._osc(o, { type: 'sine', f0: f * r, f1: f * 0.92 * r, t: tb + 0.015, dur: d, vol: a, atk: 0.002 });
    });
  }

  // 天工超频启动：灵机涡轮电流飙升 → 充能锁频 → 青金能量脉动和弦
  _s_overclock_on(t, v, p) {
    const o = this._voice(v, p, 0.3, 0.22);
    // 阶段1：0~0.32s 灵能反应炉电流急升
    this._osc(o, { type: 'sawtooth', f0: 165, f1: 1320, t, dur: 0.33, vol: 0.036, atk: 0.16, hold: 0.05, filter: { type: 'bandpass', f0: 460, f1: 4400, q: 3.2 } });
    this._osc(o, { type: 'sine', f0: 330, f1: 2640, t, dur: 0.32, vol: 0.028, atk: 0.18 });
    this._crackle(o, t + 0.04, 0.28, 0.075);
    this._nz(o, { t, dur: 0.32, vol: 0.04, ftype: 'bandpass', f0: 600, f1: 4200, q: 2.0, atk: 0.18 });
    // 阶段2：0.30s 超频锁定冲击 + 清亮五度共鸣光环
    const tl = t + 0.3;
    this._osc(o, { type: 'sine', f0: 135, f1: 52, t: tl, dur: 0.26, vol: 0.11, atk: 0.002 });
    this._nz(o, { t: tl, dur: 0.06, vol: 0.065, ftype: 'highpass', f0: 2600, q: 0.7, atk: 0.001 });
    [[587.33, 0.036, 0.62], [880.0, 0.028, 0.56], [1174.66, 0.02, 0.48]].forEach(([f, a, d], i) => {
      this._osc(o, { type: 'triangle', f0: f, f1: f * 1.005, t: tl + i * 0.02, dur: d, vol: a, atk: 0.004 });
    });
    this._osc(o, { type: 'sine', f0: 587.33 + 18, t: tl + 0.01, dur: 0.45, vol: 0.015, atk: 0.01 });
  }

  // 青铜灵盾弹反：重盾磕碰 + 青铜板金鸣偏折 + 弹丸跳飞锐啸
  _s_shield_reflect(t, v, p) {
    const o = this._voice(v, p, 0.26, 0.14);
    const r = R(0.09);
    // 1. 钝重金铁碰撞
    this._osc(o, { type: 'triangle', f0: 280 * r, f1: 112, t, dur: 0.085, vol: 0.078, atk: 0.001 });
    this._nz(o, { t, dur: 0.024, vol: 0.085, ftype: 'highpass', f0: 2900, q: 0.8, atk: 0.001 });
    // 2. 青铜灵盾偏折泛音列（带轻上扬弹反感）
    [
      [780, 0.044, 0.42],
      [1340, 0.032, 0.34],
      [2190, 0.022, 0.26],
      [3380, 0.013, 0.18],
    ].forEach(([f, a, d]) => {
      this._osc(o, { type: 'sine', f0: f * r, f1: f * 1.085 * r, glide: 0.038, t: t + 0.002, dur: d, vol: a, atk: 0.001 });
    });
    // 3. 反弹弹丸呼啸飞离
    const po = this._pan(o, clamp(p + (Math.random() < 0.5 ? -0.35 : 0.35), -0.9, 0.9));
    this._osc(po, { type: 'sine', f0: 2150 * r, f1: 920 * r, t: t + 0.014, dur: 0.13, vol: 0.024, atk: 0.004 });
    this._nz(po, { t: t + 0.012, dur: 0.12, vol: 0.04, ftype: 'bandpass', f0: 2950 * r, f1: 1050, q: 4.4, atk: 0.004 });
  }

  // 秘境古阵传送门：虚空灵风旋转 + 古阵和声嗡鸣 + 五声玉磬古琴空灵回响
  _s_realm_portal(t, v, p) {
    const o = this._voice(v, p, 0.48, 0.42);
    // 1. 古阵灵风旋涡
    this._nz(o, { t, dur: 0.92, vol: 0.055, ftype: 'bandpass', f0: 320, fm: 1950, f1: 480, q: 2.4, atk: 0.18 });
    [146.83, 220.0, 293.66].forEach((f, i) => {
      this._osc(o, { type: 'sine', f0: f * 0.98, f1: f, t, dur: 1.05, vol: 0.036 - i * 0.006, atk: 0.22, hold: 0.25 });
    });
    this._osc(o, { type: 'sine', f0: 298.66, t, dur: 0.95, vol: 0.016, atk: 0.22 });
    // 2. 五声玉磬与古琴泛音立体声空灵升腾
    const portalNotes = [587.33, 698.46, 880.0, 1046.5, 1174.66];
    portalNotes.forEach((f, i) => {
      const ts = t + 0.06 + i * 0.075;
      const pan = clamp(-0.6 + i * 0.3, -0.85, 0.85);
      this._chime(f, 0.024 - i * 0.002, ts, o, 0, pan, 1.55);
      this._osc(this._pan(o, -pan), { type: 'sine', f0: f * 2, t: ts + 0.02, dur: 0.85, vol: 0.011, atk: 0.004 });
    });
  }

  // 血月三波来袭低沉古战号：苍凉青铜号角和声 + 远方双响战鼓 + 暗锣余震
  _s_wave_horn(t, v, p) {
    const o = this._voice(v, p, 0.45, 0.2);
    this._duck(0.52, 1.55);
    // 1. 低沉苍凉古战号（D2 基音 + A2 五度 + F2 小三度暗色）
    this._brass(73.42, 0.082, 2.05, t, o, { atk: 0.36, rel: 0.65, sub: true, scoop: true, fall: 0.96, q: 1.8 });
    this._brass(110.0, 0.048, 1.95, t + 0.04, o, { atk: 0.4, rel: 0.65, scoop: true, fall: 0.96, q: 1.6 });
    this._brass(87.31, 0.026, 1.85, t + 0.08, o, { atk: 0.45, rel: 0.65, fall: 0.95, q: 1.4 });
    // 号口气鸣砂砾感
    this._nz(o, { t, dur: 1.65, vol: 0.026, ftype: 'bandpass', f0: 620, f1: 420, q: 2.2, atk: 0.35 });
    // 2. 双响重战鼓 + 深沉青铜古锣
    this._taiko(t + 0.02, 0.125, 'big', o);
    this._taiko(t + 0.48, 0.105, 'big', o);
    this._gongHit(98.0, 0.045, 2.4, t + 0.04, o);
  }

  // 护山大阵启阵：八卦金钟庄严共鸣 + 能量穹顶升腾 + 八方灵柱级进点亮
  _s_formation_hum(t, v, p) {
    const o = this._voice(v, p, 0.48, 0.36);
    this._duck(0.62, 1.3);
    // 1. 八卦金钟共鸣（D3 + A3 + D4 编钟叠加）
    this._bianzhong(146.83, 0.055, 2.5, t, 0, o);
    this._bianzhong(293.66, 0.042, 2.3, t + 0.02, -0.25, o);
    this._bianzhong(440.0, 0.032, 2.0, t + 0.06, 0.25, o);
    // 2. 护山穹顶能量场嗡鸣展开（带 6.5Hz 灵韵拍频）
    [146.83, 220.0, 293.66, 300.16].forEach((f, i) => {
      this._osc(o, {
        type: i < 2 ? 'sine' : 'triangle',
        f0: f * 0.985,
        f1: f,
        t: t + 0.04,
        dur: 1.95,
        vol: i === 0 ? 0.05 : i === 3 ? 0.018 : 0.028,
        atk: 0.32,
        hold: 0.5,
        filter: { type: 'lowpass', f0: 320, f1: 2400, time: 0.65, q: 1.5 },
      });
    });
    // 3. 八方灵柱逐根点亮（立体声环绕八音玉磬）
    const pillars = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98];
    pillars.forEach((f, i) => {
      const ts = t + 0.08 + i * 0.055;
      const pan = clamp(-0.75 + i * 0.215, -0.9, 0.9);
      this._chime(f, 0.017, ts, o, 0, pan, 1.25);
    });
  }

  // 护山大阵承伤：宏大灵罩弹震 + 22Hz 八卦涟漪颤音 + 灵光四散
  _s_formation_hit(t, v, p) {
    const o = this._voice(v, p, 0.28, 0.2);
    const r = R(0.08);
    // 1. 灵罩弹性承伤闷震
    this._osc(o, { type: 'sine', f0: 165 * r, f1: 56, t, dur: 0.22, vol: 0.095, atk: 0.002 });
    this._osc(o, { type: 'triangle', f0: 225 * r, f1: 92, t, dur: 0.18, vol: 0.048, atk: 0.002 });
    // 2. 八卦穹顶涟漪拍频共振（22Hz 脉冲波纹感）
    this._osc(o, { type: 'sine', f0: 587.33 * r, f1: 618 * r, glide: 0.05, t: t + 0.004, dur: 0.42, vol: 0.036, atk: 0.002 });
    this._osc(o, { type: 'sine', f0: 609.33 * r, f1: 640 * r, glide: 0.05, t: t + 0.004, dur: 0.42, vol: 0.03, atk: 0.002 });
    this._osc(o, { type: 'triangle', f0: 880 * r, f1: 938 * r, glide: 0.06, t: t + 0.006, dur: 0.3, vol: 0.022, atk: 0.002 });
    // 3. 灵光偏折碎星
    this._nz(o, { t, dur: 0.16, vol: 0.052, ftype: 'bandpass', f0: 3600 * r, f1: 1150, q: 2.5, atk: 0.002 });
    this._chime(1174.66 * r, 0.016, t + 0.008, o, 0, clamp(p, -0.8, 0.8), 0.72);
  }

  // 灵柱破阵：低频震撼坍塌 + 阵盾溃散电弧 + 碎晶跌落 + 破锣警示
  _s_formation_break(t, v, p) {
    const o = this._voice(v, p, 0.46, 0.22);
    this._duck(0.32, 1.45);
    // 1. 灵柱倒塌震撼重低音冲击
    this._taiko(t, 0.145, 'big', o);
    this._osc(o, { type: 'sine', f0: 112, f1: 24, t, dur: 1.35, vol: 0.22, atk: 0.003 });
    this._nz(o, { t, dur: 1.25, vol: 0.125, ftype: 'lowpass', f0: 1050, f1: 65, q: 0.6, atk: 0.004 });
    this._nz(o, { t: t + 0.04, dur: 1.4, vol: 0.078, ftype: 'lowpass', f0: 260, f1: 58, q: 0.7, atk: 0.08, brown: true });
    // 2. 阵盾失能急坠啸鸣 + 断裂电弧
    [440, 449].forEach((f) => {
      this._osc(o, {
        type: 'sawtooth',
        f0: f,
        f1: f * 0.16,
        t: t + 0.015,
        dur: 0.72,
        vol: 0.038,
        atk: 0.006,
        filter: { type: 'lowpass', f0: 2800, f1: 180, q: 2.8 },
      });
    });
    this._crackle(o, t + 0.02, 0.62, 0.095);
    // 3. 灵晶碎裂散落 + 破阵沉锣
    this._gongHit(98.0, 0.052, 2.2, t + 0.02, o);
    for (let i = 0; i < 6; i++) {
      const ts = t + 0.05 + i * 0.075 + Math.random() * 0.03;
      const sf = 2800 - i * 310 + Math.random() * 180;
      const po = this._pan(o, clamp((Math.random() - 0.5) * 1.5, -0.9, 0.9));
      this._osc(po, { type: 'sine', f0: sf, f1: sf * 0.88, t: ts, dur: 0.22, vol: 0.018, atk: 0.001 });
    }
  }

  // 斩落终极 Boss 凯旋：0.6s 戏剧性全域寂静 → 辉煌天道礼赞和弦 + 首日古筝归乡刮奏（P1-13 独占静默锁保护）
  _s_boss_victory_hush(t, v, p) {
    const o = this._voice(v, p, 0.52, 0.32);
    // P1-13: 0..0.60s 绝对静默窗拦截普通音效节点调度；0..2.85s 独占锁禁止普通音效 duckBgm 覆写包络
    this._victorySilenceUntil = t + 0.60;
    this._victoryHushUntil = t + 2.85;
    // 阶段1：0.00s ~ 0.60s 戏剧性彻底寂静（音乐总线与环境总线瞬降静音，仅留一缕渐逝余光）
    if (this.musicDuck && this.ctx) {
      const g = this.musicDuck.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(Math.max(0.0001, g.value), t);
      g.linearRampToValueAtTime(0.0001, t + 0.025);
      g.setValueAtTime(0.0001, t + 0.6);
      g.setTargetAtTime(1.0, t + 2.8, 0.75);
    }
    if (this.ambienceBus && this.ctx) {
      const ag = this.ambienceBus.gain;
      const restore = this._isRainAudible() ? this.ambienceVolume : 0.0;
      ag.cancelScheduledValues(t);
      ag.setValueAtTime(ag.value, t);
      ag.linearRampToValueAtTime(0.0, t + 0.025);
      ag.setValueAtTime(0.0, t + 0.6);
      if (restore > 0) ag.setTargetAtTime(restore, t + 2.8, 0.75);
    }
    // 极轻一缕瞬灭星尘余息，衬托 0.6s 真空震撼
    this._osc(o, { type: 'sine', f0: 1760, f1: 1740, t, dur: 0.16, vol: 0.008, atk: 0.004 });

    // 阶段2：精准 0.60s 后绽放辉煌 D 大调凯旋礼赞交响和弦！
    const tv = t + 0.6;
    this._gongHit(146.83, 0.072, 3.4, tv, o);
    this._osc(o, { type: 'sine', f0: 73.42, t: tv, dur: 2.8, vol: 0.095, atk: 0.06, hold: 0.8 });
    // 辉煌铜管大三和弦绽放（D3 + A3 + D4 + F#4 + A4）
    [
      [146.83, 0.044, true],
      [220.0, 0.034, false],
      [293.66, 0.032, false],
      [369.99, 0.028, false],
      [440.0, 0.026, false],
    ].forEach(([f, a, sub], i) => {
      this._brass(f, a, 2.75, tv + i * 0.022, o, { atk: 0.16, rel: 0.85, bright: i >= 2, sub });
    });
    // 庄严仙乐编钟礼赞（立体声展开）
    [587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
      this._bianzhong(f, 0.042 - i * 0.004, 2.6, tv + 0.03 + i * 0.05, -0.5 + i * 0.34, o);
    });
    // 温暖首日古筝归乡上行大刮奏 + 星辰玉磬尾韵
    for (let i = 0; i < 9; i++) {
      this._pluck(pf(MAJ, 5 + i, D3), 0.02 + i * 0.0025, 1.35, tv + 0.08 + i * 0.048, o, -0.6 + i * 0.15);
    }
    [1479.98, 1760.0, 2349.32].forEach((f, i) => {
      this._chime(f, 0.018 - i * 0.002, tv + 0.55 + i * 0.11, o, 0, (i - 1) * 0.45, 1.8);
    });
  }

  // 凿花岗岩：厚重钝响（低频闷砸 + 沉重石屑，支持 opts.pitch 递升敲岩反馈）
  _s_mine_granite(t, v, p, opts) {
    const o = this._voice(v, p, 0.09);
    const pm = this._pitchMult(opts);
    const r = (pm !== 1 ? R(0.03) : R(0.12)) * pm;
    this._osc(o, { type: 'sine', f0: clamp(148 * r, 45, 4000), f1: clamp(50 * pm, 28, 1500), t, dur: 0.12, vol: 0.095, atk: 0.001 });
    this._osc(o, { type: 'triangle', f0: clamp(215 * r, 60, 5000), f1: clamp(82 * pm, 34, 2200), t, dur: 0.095, vol: 0.068, atk: 0.001, filter: { type: 'lowpass', f0: clamp(720 * pm, 220, 8000), q: 0.8 } });
    this._nz(o, { t, dur: 0.075, vol: 0.078, ftype: 'bandpass', f0: clamp(680 * r, 180, 9000), f1: clamp(240 * pm, 90, 4000), q: 1.1, atk: 0.001 });
    this._nz(o, { t: t + 0.008, dur: 0.11, vol: 0.042, ftype: 'lowpass', f0: clamp(420 * pm, 140, 5000), f1: clamp(140 * pm, 60, 2200), q: 0.7, atk: 0.004, brown: true });
    this._nz(o, { t: t + 0.02, dur: 0.028, vol: 0.026, ftype: 'bandpass', f0: clamp(1120 * r, 300, 11000), q: 2.0, atk: 0.001 });
  }

  // 凿页岩：脆裂层断（干脆片石崩裂 + 错落层片剥落声，支持 opts.pitch 递升）
  _s_mine_slate(t, v, p, opts) {
    const o = this._voice(v, p, 0.12);
    const pm = this._pitchMult(opts);
    const r = (pm !== 1 ? R(0.03) : R(0.14)) * pm;
    // 主干脆裂
    this._osc(o, { type: 'triangle', f0: clamp(420 * r, 100, 9000), f1: clamp(175 * r, 60, 4500), t, dur: 0.058, vol: 0.082, atk: 0.001 });
    this._nz(o, { t, dur: 0.036, vol: 0.11, ftype: 'bandpass', f0: clamp(2450 * r, 500, 12800), f1: clamp(1300 * pm, 300, 10000), q: 1.8, atk: 0.001 });
    // 两道错落层岩崩片声
    this._nz(this._pan(o, clamp(p - 0.22, -0.9, 0.9)), { t: t + 0.022, dur: 0.026, vol: 0.075, ftype: 'bandpass', f0: clamp(1850 * r, 450, 12500), q: 2.2, atk: 0.001 });
    this._nz(this._pan(o, clamp(p + 0.24, -0.9, 0.9)), { t: t + 0.048, dur: 0.03, vol: 0.062, ftype: 'bandpass', f0: clamp(2950 * r, 650, 13000), q: 2.1, atk: 0.001 });
    this._nz(o, { t: t + 0.015, dur: 0.095, vol: 0.028, ftype: 'highpass', f0: clamp(2100 * pm, 700, 12000), q: 0.7, atk: 0.003 });
  }

  // 凿铜矿：清脆铜鸣（利落镐击 + 温润赤铜金属泛音列，支持 opts.pitch 递升）
  _s_mine_copper(t, v, p, opts) {
    const o = this._voice(v, p, 0.18, 0.08);
    const pm = this._pitchMult(opts);
    const r = (pm !== 1 ? R(0.03) : R(0.1)) * pm;
    this._osc(o, { type: 'triangle', f0: clamp(290 * r, 80, 7000), f1: clamp(112 * pm, 42, 3200), t, dur: 0.068, vol: 0.065, atk: 0.001 });
    this._nz(o, { t, dur: 0.025, vol: 0.072, ftype: 'highpass', f0: clamp(3100 * pm, 900, 13000), q: 0.8, atk: 0.001 });
    // 清脆赤铜金属共鸣簇
    [
      [1180, 0.038, 0.38],
      [1785, 0.026, 0.29],
      [2890, 0.016, 0.21],
      [4120, 0.009, 0.14],
    ].forEach(([f, a, d]) => {
      const ff = clamp(f * r, 120, 13500);
      this._osc(o, { type: 'sine', f0: ff, f1: ff * 0.996, t: t + 0.002, dur: d, vol: a, atk: 0.001 });
    });
  }

  // 凿晶脉：晶脉泛音（清透琉璃敲击 + 五声高晶泛音微光 + 碎晶跌落，支持 opts.pitch 递升）
  _s_mine_crystal(t, v, p, opts) {
    const o = this._voice(v, p, 0.28, 0.22);
    const pm = this._pitchMult(opts);
    const r = (pm !== 1 ? R(0.025) : R(0.08)) * pm;
    this._osc(o, { type: 'sine', f0: clamp(460 * r, 120, 9000), f1: clamp(190 * pm, 65, 4200), t, dur: 0.055, vol: 0.042, atk: 0.001 });
    this._nz(o, { t, dur: 0.02, vol: 0.048, ftype: 'highpass', f0: clamp(4500 * pm, 1200, 13500), q: 0.8, atk: 0.001 });
    // 晶脉空灵泛音列（带轻拍频闪耀）
    [
      [1760, 0.034, 0.58],
      [1764, 0.018, 0.52],
      [2637, 0.024, 0.44],
      [3520, 0.015, 0.34],
      [5274, 0.008, 0.22],
    ].forEach(([f, a, d]) => {
      this._osc(o, { type: 'sine', f0: clamp(f * r, 150, 13500), t: t + 0.003, dur: d, vol: a, atk: 0.001 });
    });
    // 两粒碎晶星光回响
    this._osc(this._pan(o, clamp(p - 0.3, -0.9, 0.9)), { type: 'sine', f0: clamp(3951 * r, 240, 13500), t: t + 0.045, dur: 0.18, vol: 0.012, atk: 0.002 });
    this._osc(this._pan(o, clamp(p + 0.3, -0.9, 0.9)), { type: 'sine', f0: clamp(4698 * r, 240, 13500), t: t + 0.095, dur: 0.16, vol: 0.01, atk: 0.002 });
  }

  // 凿穿山腹洞厅：落石崩塌 → 空谷幽风洞厅回声 → 清脆暗泉水滴与玉磬发现和弦
  _s_cave_breakthrough(t, v, p) {
    const o = this._voice(v, p, 0.56, 0.48);
    // 1. 岩壁贯通崩落
    this._osc(o, { type: 'sine', f0: 128, f1: 36, t, dur: 0.48, vol: 0.13, atk: 0.003 });
    this._nz(o, { t, dur: 0.58, vol: 0.09, ftype: 'lowpass', f0: 1100, f1: 150, q: 0.7, atk: 0.005 });
    this._nz(o, { t: t + 0.03, dur: 0.72, vol: 0.055, ftype: 'lowpass', f0: 320, f1: 90, q: 0.7, atk: 0.04, brown: true });
    for (let i = 0; i < 4; i++) {
      this._nz(this._pan(o, (i % 2 === 0 ? -0.45 : 0.45)), { t: t + 0.06 + i * 0.075, dur: 0.035, vol: 0.036, ftype: 'bandpass', f0: 950 + i * 260, q: 1.6, atk: 0.001 });
    }
    // 2. 空谷洞厅幽风涌流与低沉石室共鸣
    this._nz(o, { t: t + 0.08, dur: 1.75, vol: 0.044, ftype: 'bandpass', f0: 240, fm: 680, f1: 195, q: 2.5, atk: 0.28 });
    this._osc(o, { type: 'sine', f0: 146.83, t: t + 0.12, dur: 1.65, vol: 0.034, atk: 0.34, hold: 0.35 });
    this._osc(o, { type: 'sine', f0: 220.0, t: t + 0.16, dur: 1.55, vol: 0.022, atk: 0.36 });
    // 3. 洞府水滴与发现玉磬三音
    this._osc(this._pan(o, -0.4), { type: 'sine', f0: 780, f1: 1560, glide: 0.05, t: t + 0.24, dur: 0.1, vol: 0.024, atk: 0.002 });
    this._osc(this._pan(o, 0.42), { type: 'sine', f0: 1020, f1: 2040, glide: 0.05, t: t + 0.44, dur: 0.1, vol: 0.02, atk: 0.002 });
    [587.33, 880.0, 1174.66].forEach((f, i) => {
      this._chime(f, 0.022 - i * 0.003, t + 0.28 + i * 0.11, o, 0, (i - 1) * 0.42, 1.85);
    });
  }

  // 警世灵钟：低沉悠远古青铜关钟（沉重撞木 + 慢拍频巨钟泛音列，响彻山关）
  _s_warning_bell(t, v, p) {
    const o = this._voice(v, p, 0.52, 0.36);
    this._duck(0.62, 1.4);
    // 1. 巨木撞钟闷响
    this._nz(o, { t, dur: 0.075, vol: 0.075, ftype: 'lowpass', f0: 480, f1: 140, q: 0.7, atk: 0.002 });
    this._osc(o, { type: 'sine', f0: 94, f1: 66, t, dur: 0.18, vol: 0.085, atk: 0.003 });
    // 2. 古青铜巨钟经典泛音列（含 0.55Hz 慢拍频与苍凉小三度泛音）
    [
      [110.0, 0.085, 3.4],
      [110.55, 0.058, 3.25],
      [220.0, 0.052, 2.75],
      [220.9, 0.032, 2.55],
      [261.63, 0.026, 2.1],
      [329.63, 0.022, 1.75],
      [440.0, 0.018, 1.45],
      [660.0, 0.009, 0.95],
      [880.0, 0.006, 0.68],
    ].forEach(([f, a, d], i) => {
      this._osc(o, { type: 'sine', f0: f * 1.004, f1: f, glide: 0.12, t: t + 0.004, dur: d, vol: a, atk: 0.004 + i * 0.0015 });
    });
  }

  // 太古山灵怒吼：大地板块低频震颤 + 远古巨灵共振峰长啸 + 镇山铜锣余威
  _s_guardian_roar(t, v, p) {
    const o = this._voice(v, p, 0.5, 0.24);
    this._duck(0.34, 1.75);
    // 1. 太古地鸣重低音（板块错动与巨型山鼓）
    this._taiko(t, 0.145, 'big', o);
    this._osc(o, { type: 'sine', f0: 68, f1: 24, t, dur: 2.1, vol: 0.21, atk: 0.015 });
    this._osc(o, { type: 'triangle', f0: 44, f1: 21, t, dur: 1.65, vol: 0.095, atk: 0.02 });
    this._nz(o, { t, dur: 2.25, vol: 0.105, ftype: 'lowpass', f0: 195, f1: 52, q: 0.7, atk: 0.12, brown: true });
    // 2. 太古山灵空腔共振咆哮（三锯齿穿过低沉巨腔共振峰）
    const ctx = this.ctx;
    const cavFl = ctx.createBiquadFilter();
    cavFl.type = 'bandpass';
    cavFl.Q.value = 3.0;
    cavFl.frequency.value = 260;
    cavFl.frequency.setValueAtTime(260, t);
    cavFl.frequency.exponentialRampToValueAtTime(740, t + 0.36);
    cavFl.frequency.exponentialRampToValueAtTime(175, t + 1.85);
    const cavEnv = ctx.createGain();
    cavEnv.gain.value = 0;
    cavEnv.gain.setValueAtTime(0.0001, t);
    cavEnv.gain.linearRampToValueAtTime(0.088, t + 0.22);
    cavEnv.gain.linearRampToValueAtTime(0.072, t + 0.95);
    cavEnv.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
    cavFl.connect(cavEnv);
    cavEnv.connect(o);
    [65.41, 67.2, 98.0].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.linearRampToValueAtTime(f * 1.32, t + 0.34);
      osc.frequency.exponentialRampToValueAtTime(f * 0.62, t + 1.85);
      g.gain.value = i === 2 ? 0.45 : 0.85;
      osc.connect(g);
      g.connect(cavFl);
      osc.start(t);
      osc.stop(t + 1.95);
      this._track(osc);
    });
    // 3. 山灵远古神威铜锣与岩晶微震
    this._gongHit(73.42, 0.052, 2.3, t + 0.04, o);
    this._nz(o, { t: t + 0.06, dur: 0.95, vol: 0.036, ftype: 'bandpass', f0: 1550, f1: 520, q: 1.6, atk: 0.08 });
  }

  // 天基光矛高能蓄力：渐升轨道光束共振 + 加速锁定预警脉冲 + 电离滋滋声
  _s_orbital_charge(t, v, p) {
    const o = this._voice(v, p, 0.42, 0.25);
    this._duck(0.6, 1.35);
    // 1. 轨道光矛连续升频共振
    this._osc(o, { type: 'sawtooth', f0: 73.42, f1: 293.66, t, dur: 1.45, vol: 0.044, atk: 0.35, hold: 0.2, filter: { type: 'bandpass', f0: 260, f1: 3600, q: 3.8 } });
    this._osc(o, { type: 'sine', f0: 180, f1: 1620, t, dur: 1.42, vol: 0.036, atk: 0.45, hold: 0.15 });
    this._osc(o, { type: 'sine', f0: 186, f1: 1675, t, dur: 1.42, vol: 0.024, atk: 0.45, hold: 0.15 });
    this._nz(o, { t: t + 0.12, dur: 1.32, vol: 0.045, ftype: 'bandpass', f0: 420, f1: 4800, q: 2.2, atk: 0.55 });
    this._crackle(o, t + 0.45, 0.95, 0.068);
    // 2. 6 次加速锁定锐鸣
    [0.08, 0.32, 0.53, 0.71, 0.87, 1.01].forEach((off, i) => {
      this._osc(o, { type: 'triangle', f0: 880 + i * 165, f1: 910 + i * 165, t: t + off, dur: 0.09, vol: 0.032 + i * 0.004, atk: 0.002 });
    });
  }

  // 碎岳/蒸海擎天垂直光矛砸地：天穹撕裂 + 行星级低频巨爆 + 离子电弧 + 焦熔晶化余鸣
  _s_orbital_lance_impact(t, v, p) {
    const o = this._voice(v, p, 0.55, 0.25);
    this._duck(0.28, 1.85);
    // 1. 垂直光柱贯地撕裂
    this._nz(o, { t, dur: 0.075, vol: 0.135, ftype: 'highpass', f0: 1450, q: 0.5, atk: 0.001 });
    this._osc(o, { type: 'sawtooth', f0: 3100, f1: 110, glide: 0.16, t, dur: 0.42, vol: 0.046, atk: 0.002, filter: { type: 'lowpass', f0: 4200, f1: 280 } });
    // 2. 行星级震荡冲击波
    this._osc(o, { type: 'sine', f0: 76, f1: 21, t: t + 0.008, dur: 2.1, vol: 0.24, atk: 0.003 });
    this._osc(o, { type: 'triangle', f0: 48, f1: 19, t: t + 0.01, dur: 1.5, vol: 0.105, atk: 0.004 });
    this._nz(o, { t: t + 0.01, dur: 2.15, vol: 0.14, ftype: 'lowpass', f0: 2200, f1: 55, q: 0.6, atk: 0.004 });
    this._nz(o, { t: t + 0.05, dur: 2.4, vol: 0.088, ftype: 'lowpass', f0: 260, f1: 52, q: 0.7, atk: 0.12, brown: true });
    // 3. 离子电弧 + 末世青铜震锣 + 焦熔晶化高鸣
    this._crackle(o, t + 0.02, 0.95, 0.1);
    this._gongHit(73.42, 0.058, 2.35, t + 0.015, o);
    this._nz(o, { t: t + 0.12, dur: 0.72, vol: 0.032, ftype: 'highpass', f0: 3500, q: 0.6, atk: 0.04 });
  }

  // 移山填海地壳板块隆鸣：深沉板块翻涌 + 落岩崩移 + 道法重塑神圣编钟共鸣
  _s_terraforming_quake(t, v, p) {
    const o = this._voice(v, p, 0.5, 0.3);
    this._duck(0.44, 1.7);
    // 1. 地壳板块翻涌重低音
    this._osc(o, { type: 'sine', f0: 54, f1: 31, t, dur: 2.3, vol: 0.16, atk: 0.18, hold: 0.5 });
    this._nz(o, { t, dur: 2.35, vol: 0.115, ftype: 'lowpass', f0: 220, fm: 165, f1: 62, q: 0.7, atk: 0.16, brown: true });
    this._nz(o, { t: t + 0.05, dur: 2.1, vol: 0.068, ftype: 'bandpass', f0: 380, fm: 260, f1: 120, q: 1.3, atk: 0.2 });
    // 2. 山石滚移与浪涛呼啸
    this._nz(o, { t: t + 0.1, dur: 1.65, vol: 0.036, ftype: 'bandpass', f0: 240, fm: 960, f1: 260, q: 1.8, atk: 0.3 });
    for (let i = 0; i < 6; i++) {
      const ts = t + 0.12 + i * 0.22 + Math.random() * 0.06;
      const po = this._pan(o, clamp((Math.random() - 0.5) * 1.5, -0.9, 0.9));
      this._osc(po, { type: 'triangle', f0: 145 + Math.random() * 55, f1: 58, t: ts, dur: 0.11, vol: 0.055, atk: 0.002 });
      this._nz(po, { t: ts, dur: 0.08, vol: 0.045, ftype: 'bandpass', f0: 760 + Math.random() * 500, q: 1.4, atk: 0.002 });
    }
    // 3. 移山填海伟力神圣编钟和声
    this._bianzhong(146.83, 0.045, 2.3, t + 0.12, -0.25, o);
    this._bianzhong(220.0, 0.034, 2.1, t + 0.24, 0.25, o);
    this._bianzhong(293.66, 0.026, 1.9, t + 0.36, 0, o);
  }

  // 九霄乾坤拒止巨炮：高压电容放电 → 20马赫电磁音爆 → 冲天呼啸与炮管金鸣
  _s_railcannon_fire(t, v, p) {
    const o = this._voice(v, p, 0.44, 0.18);
    this._duck(0.38, 1.2);
    // 1. 瞬时电容电磁充能锐鸣
    this._osc(o, { type: 'sawtooth', f0: 240, f1: 3600, t, dur: 0.075, vol: 0.042, atk: 0.004, filter: { type: 'bandpass', f0: 1200, f1: 4200, q: 2.0 } });
    this._crackle(o, t, 0.22, 0.095);
    // 2. 0.06s 磁轨超高速发射音爆 + 重后坐低频
    const tf = t + 0.06;
    this._nz(o, { t: tf, dur: 0.055, vol: 0.135, ftype: 'highpass', f0: 1650, q: 0.6, atk: 0.001 });
    this._osc(o, { type: 'sine', f0: 128, f1: 27, t: tf, dur: 1.12, vol: 0.21, atk: 0.002 });
    this._osc(o, { type: 'square', f0: 88, f1: 38, t: tf, dur: 0.48, vol: 0.042, atk: 0.003, filter: { type: 'lowpass', f0: 720, f1: 160 } });
    // 3. 破穹高空弹道尖啸与炮轨残振
    this._nz(o, { t: tf, dur: 0.95, vol: 0.092, ftype: 'bandpass', f0: 2900, f1: 360, q: 1.3, atk: 0.004 });
    [[620, 0.032, 0.55], [1180, 0.022, 0.42], [2140, 0.014, 0.28]].forEach(([f, a, d]) => {
      this._osc(o, { type: 'sine', f0: f, f1: f * 0.985, t: tf + 0.006, dur: d, vol: a, atk: 0.002 });
    });
  }

  // 破穹运载火箭点火升空：释放夹钳 → 点火爆燃 → 持续轰鸣直冲九霄
  _s_rocket_launch(t, v, p) {
    const o = this._voice(v, p, 0.46, 0.22);
    this._duck(0.42, 1.9);
    // 1. 发射架夹钳脱扣金鸣 + 点火爆燃
    this._osc(o, { type: 'triangle', f0: 860, f1: 520, t, dur: 0.09, vol: 0.048, atk: 0.002 });
    this._osc(o, { type: 'sine', f0: 1540, t: t + 0.01, dur: 0.14, vol: 0.026, atk: 0.002 });
    this._nz(o, { t: t + 0.06, dur: 0.26, vol: 0.095, ftype: 'lowpass', f0: 1450, f1: 280, q: 0.7, atk: 0.015 });
    // 2. 持续轰鸣火箭主推尾焰（渐强升空再远去）
    const tl = t + 0.14;
    this._nz(o, {
      t: tl, dur: 2.35, ftype: 'lowpass', f0: 240, fm: 620, f1: 150, q: 0.7, brown: true,
      env: (param, t0, d) => {
        param.setValueAtTime(0.0001, t0);
        param.linearRampToValueAtTime(0.145, t0 + 0.45);
        param.linearRampToValueAtTime(0.125, t0 + 1.35);
        param.exponentialRampToValueAtTime(0.0001, t0 + d);
      },
    });
    this._nz(o, {
      t: tl, dur: 2.25, ftype: 'bandpass', f0: 420, fm: 1680, f1: 360, q: 0.85,
      env: (param, t0, d) => {
        param.setValueAtTime(0.0001, t0);
        param.linearRampToValueAtTime(0.095, t0 + 0.55);
        param.linearRampToValueAtTime(0.075, t0 + 1.35);
        param.exponentialRampToValueAtTime(0.0001, t0 + d);
      },
    });
    this._osc(o, { type: 'sawtooth', f0: 56, f1: 112, glide: 0.9, t: tl, dur: 2.05, vol: 0.044, atk: 0.35, hold: 0.6, filter: { type: 'lowpass', f0: 260, f1: 140 } });
    this._crackle(o, tl + 0.08, 1.35, 0.062);
  }

  // 陆行灵能战车引擎：低沉温润双缸脉动 + 轻柔灵能涡轮微鸣（高频连播零耳疲劳）
  _s_vehicle_engine(t, v, p) {
    const o = this._voice(v, p, 0.05);
    const r = R(0.06);
    this._osc(o, { type: 'sawtooth', f0: 66 * r, f1: 72 * r, t, dur: 0.22, vol: 0.055, atk: 0.035, hold: 0.04, filter: { type: 'lowpass', f0: 250, q: 1.4 } });
    this._osc(o, { type: 'triangle', f0: 100 * r, f1: 108 * r, t, dur: 0.2, vol: 0.038, atk: 0.03, filter: { type: 'lowpass', f0: 320, q: 1.0 } });
    this._osc(o, { type: 'sine', f0: 340 * r, f1: 368 * r, t, dur: 0.18, vol: 0.011, atk: 0.03 });
    this._nz(o, { t, dur: 0.16, vol: 0.016, ftype: 'bandpass', f0: 520, q: 1.1, atk: 0.025 });
  }

  // 武装战车高速撞击碾压：重甲闷撞 + 钢铁保险杠变形金鸣 + 碎石飞溅
  _s_vehicle_ram(t, v, p) {
    const o = this._voice(v, p, 0.16);
    const r = R(0.1);
    this._osc(o, { type: 'sine', f0: 142 * r, f1: 36, t, dur: 0.28, vol: 0.14, atk: 0.001 });
    this._osc(o, { type: 'triangle', f0: 94 * r, f1: 34, t, dur: 0.22, vol: 0.075, atk: 0.002 });
    this._osc(o, { type: 'sawtooth', f0: 235 * r, f1: 64, t, dur: 0.14, vol: 0.042, atk: 0.002, filter: { type: 'lowpass', f0: 1500, f1: 320 } });
    this._nz(o, { t, dur: 0.16, vol: 0.095, ftype: 'bandpass', f0: 1650 * r, f1: 380, q: 1.0, atk: 0.001 });
    [[640, 0.028, 0.24], [1190, 0.018, 0.18], [1920, 0.011, 0.12]].forEach(([f, a, d]) => {
      this._osc(o, { type: 'sine', f0: f * r, t: t + 0.003, dur: d, vol: a, atk: 0.001 });
    });
    this._nz(o, { t: t + 0.025, dur: 0.18, vol: 0.032, ftype: 'bandpass', f0: 2400, f1: 760, q: 1.2, atk: 0.005 });
  }

  // 赛博灵枢义体开关：精密微舵机咔哒 + 电磁线圈升频 + 灵玉芯片确认清音
  _s_bionic_toggle(t, v, p) {
    const o = this._voice(v, p, 0.12, 0.1);
    const r = R(0.05);
    this._nz(o, { t, dur: 0.02, vol: 0.048, ftype: 'highpass', f0: 3800, q: 0.8, atk: 0.001 });
    this._osc(o, { type: 'triangle', f0: 1350 * r, f1: 820 * r, t, dur: 0.035, vol: 0.036, atk: 0.001 });
    this._osc(o, { type: 'sine', f0: 260 * r, f1: 1040 * r, t: t + 0.014, dur: 0.22, vol: 0.042, atk: 0.012 });
    this._osc(o, { type: 'triangle', f0: 520 * r, f1: 2080 * r, t: t + 0.018, dur: 0.18, vol: 0.018, atk: 0.012 });
    this._osc(o, { type: 'sine', f0: 1760, f1: 2349.32, glide: 0.045, t: t + 0.13, dur: 0.16, vol: 0.028, atk: 0.002 });
  }

  // 废墟零件拆解：棘轮扳手咔哒 + 三声散落金属螺母/铜件叮当脆响
  _s_disassemble_clink(t, v, p) {
    const o = this._voice(v, p, 0.14);
    const r = R(0.1);
    this._nz(o, { t, dur: 0.03, vol: 0.055, ftype: 'bandpass', f0: 2600 * r, q: 2.0, atk: 0.001 });
    this._osc(o, { type: 'triangle', f0: 620 * r, f1: 310 * r, t, dur: 0.045, vol: 0.042, atk: 0.001 });
    [
      [0.032, 1420, 2680, -0.25, 0.15],
      [0.092, 1980, 3520, 0.22, 0.14],
      [0.152, 2540, 4310, -0.1, 0.18],
    ].forEach(([off, f1, f2, panOff, dur]) => {
      const po = this._pan(o, clamp(p + panOff, -0.9, 0.9));
      this._osc(po, { type: 'sine', f0: f1 * r, t: t + off, dur, vol: 0.034, atk: 0.001 });
      this._osc(po, { type: 'sine', f0: f2 * r, t: t + off, dur: dur * 0.65, vol: 0.018, atk: 0.001 });
      this._nz(po, { t: t + off, dur: 0.016, vol: 0.024, ftype: 'highpass', f0: 4200, q: 0.8, atk: 0.001 });
    });
  }

  // 消音器微声点射：紧致气闷噗嗤 + 枪机机械回弹脆响（绝无刺耳爆轰）
  _s_silenced_shot(t, v, p) {
    const o = this._voice(v, p, 0.04);
    const r = R(0.1);
    this._nz(o, { t, dur: 0.055, vol: 0.072, ftype: 'bandpass', f0: 1650 * r, f1: 520, q: 1.3, atk: 0.001 });
    this._osc(o, { type: 'sine', f0: 295 * r, f1: 92, t, dur: 0.048, vol: 0.062, atk: 0.001 });
    this._nz(o, { t: t + 0.002, dur: 0.022, vol: 0.042, ftype: 'highpass', f0: 3400, q: 0.9, atk: 0.001 });
    this._osc(o, { type: 'triangle', f0: 2350 * r, f1: 1080 * r, t: t + 0.003, dur: 0.038, vol: 0.018, atk: 0.001 });
  }

  // 高轨空投舱砸地：再入破空尖啸 → 铁甲深坑巨震 → 舱门液压泄气嘶鸣
  _s_drop_pod_boom(t, v, p) {
    const o = this._voice(v, p, 0.42, 0.16);
    const r = R(0.08);
    // 阶段1：0~0.22s 高轨再入呼啸
    this._osc(o, { type: 'sine', f0: 2200 * r, f1: 350, t, dur: 0.23, vol: 0.032, atk: 0.04 });
    this._nz(o, { t, dur: 0.24, vol: 0.055, ftype: 'bandpass', f0: 3200, f1: 740, q: 1.4, atk: 0.05 });
    // 阶段2：0.21s 装甲舱体砸地深坑巨震 + 钢铁空腔巨响
    const ti = t + 0.21;
    this._duck(0.42, 0.95, 0.2);
    this._osc(o, { type: 'sine', f0: 96 * r, f1: 25, t: ti, dur: 1.15, vol: 0.21, atk: 0.002 });
    this._osc(o, { type: 'triangle', f0: 62 * r, f1: 24, t: ti, dur: 0.72, vol: 0.09, atk: 0.003 });
    this._nz(o, { t: ti, dur: 1.2, vol: 0.125, ftype: 'lowpass', f0: 1250, f1: 68, q: 0.6, atk: 0.004 });
    this._nz(o, { t: ti + 0.04, dur: 1.35, vol: 0.068, ftype: 'lowpass', f0: 260, f1: 60, q: 0.7, atk: 0.09, brown: true });
    [[380, 0.042, 0.48], [690, 0.028, 0.36], [1140, 0.018, 0.26], [1890, 0.01, 0.18]].forEach(([f, a, d]) => {
      this._osc(o, { type: 'sine', f0: f * r, t: ti + 0.004, dur: d, vol: a, atk: 0.001 });
    });
    // 阶段3：0.54s 舱门爆开液压泄压嘶嘶声
    this._nz(o, { t: ti + 0.33, dur: 0.32, vol: 0.036, ftype: 'highpass', f0: 2200, q: 0.7, atk: 0.015 });
  }

  // 爆装清脆弹出：弹性升频气泡波普 + 木玉清叩 + 微光星屑
  _s_loot_pop(t, v, p) {
    const o = this._voice(v, p, 0.12);
    const r = R(0.14);
    this._osc(o, { type: 'sine', f0: 320 * r, f1: 890 * r, glide: 0.048, t, dur: 0.068, vol: 0.072, atk: 0.001 });
    this._osc(o, { type: 'triangle', f0: 1480 * r, f1: 760 * r, t, dur: 0.032, vol: 0.042, atk: 0.001 });
    this._nz(o, { t, dur: 0.018, vol: 0.038, ftype: 'highpass', f0: 3600, q: 0.8, atk: 0.001 });
    this._osc(o, { type: 'sine', f0: 1760 * r, t: t + 0.026, dur: 0.12, vol: 0.022, atk: 0.002 });
  }

  // 磁吸爆装连击拾取：支持 opts.combo 递升 D 大五声音阶（叮-叮-叮，连击越高越璀璨！）
  _s_loot_magnet_pickup(t, v, p, opts) {
    const o = this._voice(v, p, 0.18, 0.14);
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let rawCombo = null;
    if (typeof opts === 'number') {
      rawCombo = opts;
    } else if (opts && typeof opts === 'object') {
      if (opts.combo != null) rawCombo = opts.combo;
      else if (opts.streak != null) rawCombo = opts.streak;
    }
    let c;
    if (rawCombo != null && Number.isFinite(Number(rawCombo))) {
      c = clamp(Math.round(Number(rawCombo)), 0, 15);
      this._lootCombo = c;
      this._lastLootMs = nowMs;
    } else {
      c = (nowMs - this._lastLootMs < 680) ? Math.min(15, this._lootCombo + 1) : 0;
      this._lootCombo = c;
      this._lastLootMs = nowMs;
    }
    // D5 (587.33Hz) 沿宫商角徵羽递升至 D7 (2349.32Hz)，高连击附加璀璨和声星光
    const freq = pf(MAJ, 10 + Math.min(c, 10), D3);
    const hiFreq = Math.min(5400, freq * 2);
    // 1. 磁吸飞入滑音 + 清脆玉磬主音（微拍频闪亮）
    this._osc(o, { type: 'sine', f0: freq * 0.74, f1: freq, glide: 0.02, t, dur: 0.24, vol: 0.056, atk: 0.001 });
    this._osc(o, { type: 'sine', f0: freq * 1.003, t: t + 0.002, dur: 0.3, vol: 0.032, atk: 0.001 });
    this._osc(o, { type: 'triangle', f0: hiFreq, t: t + 0.003, dur: 0.14, vol: 0.022, atk: 0.001 });
    this._nz(o, { t, dur: 0.015, vol: 0.024, ftype: 'highpass', f0: 4200, q: 0.8, atk: 0.001 });
    // 2. 连击爽感递增：4连起叠五度灵光，8连起叠双辉高八度玉辉
    if (c >= 4) {
      const f5 = Math.min(5600, freq * 1.5);
      this._osc(o, { type: 'sine', f0: f5, t: t + 0.026, dur: 0.18, vol: 0.024, atk: 0.002 });
    }
    if (c >= 8) {
      this._osc(o, { type: 'sine', f0: hiFreq, t: t + 0.052, dur: 0.22, vol: 0.02, atk: 0.002 });
    }
  }

  // 轻快灵气闪避翻滚风声：利落破风气流 + 无敌帧瞬启清风微光（高爽零耳疲劳）
  _s_dash_whoosh(t, v, p) {
    const o = this._voice(v, p, 0.1);
    const r = R(0.1);
    this._nz(o, { t, dur: 0.17, vol: 0.095, ftype: 'bandpass', f0: 440 * r, fm: 2450 * r, f1: 780, q: 1.5, atk: 0.012 });
    this._nz(o, { t, dur: 0.048, vol: 0.045, ftype: 'highpass', f0: 2700, q: 0.8, atk: 0.004 });
    this._osc(o, { type: 'sine', f0: 480 * r, f1: 1220 * r, t, dur: 0.095, vol: 0.036, atk: 0.005 });
    this._osc(o, { type: 'triangle', f0: 980 * r, f1: 620 * r, t: t + 0.045, dur: 0.085, vol: 0.018, atk: 0.003 });
  }

  // 暴击重击碎裂感：顿帧胸口重锤 + 护甲脆裂双炸 + 五声金玉暴击高鸣
  _s_crit_crunch(t, v, p) {
    const o = this._voice(v, p, 0.14);
    const r = R(0.08);
    // 1. 重击次低频胸腔冲击
    this._osc(o, { type: 'sine', f0: 195 * r, f1: 42, t, dur: 0.19, vol: 0.155, atk: 0.001 });
    this._osc(o, { type: 'sawtooth', f0: 340 * r, f1: 72, t, dur: 0.11, vol: 0.068, atk: 0.001, filter: { type: 'lowpass', f0: 2600, f1: 420 } });
    // 2. 骨甲碎裂双段高脆瞬态
    this._nz(o, { t, dur: 0.085, vol: 0.12, ftype: 'bandpass', f0: 1650 * r, f1: 520, q: 1.1, atk: 0.001 });
    this._nz(o, { t, dur: 0.032, vol: 0.085, ftype: 'highpass', f0: 3300, q: 0.8, atk: 0.001 });
    this._nz(o, { t: t + 0.022, dur: 0.034, vol: 0.065, ftype: 'highpass', f0: 4500, q: 0.9, atk: 0.001 });
    // 3. 英雄金玉暴击三泛音清辉
    [[1318.5, 0.034, 0.24], [1975.5, 0.024, 0.18], [2959.9, 0.014, 0.12]].forEach(([f, a, d]) => {
      this._osc(o, { type: 'sine', f0: f * r, t: t + 0.004, dur: d, vol: a, atk: 0.001 });
    });
  }

  // 好友进房清脆双音提示：清润 D5 → A5 五声上行玉铃双音（明朗亲切）
  _s_coop_join(t, v, p) {
    const o = this._voice(v, p, 0.24, 0.18);
    // 第一声：清亮 D5 (587.33Hz)
    const p1 = this._pan(o, clamp(p - 0.14, -0.9, 0.9));
    this._osc(p1, { type: 'sine', f0: 587.33, t, dur: 0.34, vol: 0.064, atk: 0.002 });
    this._osc(p1, { type: 'triangle', f0: 1174.66, t, dur: 0.22, vol: 0.026, atk: 0.002 });
    this._nz(p1, { t, dur: 0.014, vol: 0.022, ftype: 'highpass', f0: 4000, q: 0.8, atk: 0.001 });
    // 第二声：跃升 A5 (880.0Hz) + 八度玉辉
    const t2 = t + 0.11;
    const p2 = this._pan(o, clamp(p + 0.14, -0.9, 0.9));
    this._osc(p2, { type: 'sine', f0: 880.0, t: t2, dur: 0.56, vol: 0.072, atk: 0.002 });
    this._osc(p2, { type: 'sine', f0: 882.4, t: t2, dur: 0.48, vol: 0.026, atk: 0.002 });
    this._osc(p2, { type: 'triangle', f0: 1760.0, t: t2, dur: 0.34, vol: 0.028, atk: 0.002 });
    this._osc(p2, { type: 'sine', f0: 2349.32, t: t2 + 0.008, dur: 0.26, vol: 0.014, atk: 0.003 });
    this._nz(p2, { t: t2, dur: 0.015, vol: 0.024, ftype: 'highpass', f0: 4500, q: 0.8, atk: 0.001 });
  }

  // 连斩狂热里程碑（3/10/25 连斩热血升阶和弦）：战鼓激荡 + 英雄铜管五度齐鸣 + 剑气古筝上行刮奏
  _s_combo_milestone(t, v, p, opts) {
    const o = this._voice(v, p, 0.34, 0.2);
    let tier = 2;
    if (typeof opts === 'number') {
      tier = opts >= 25 ? 3 : opts >= 10 ? 2 : opts >= 1 && opts <= 3 ? Math.round(opts) : 1;
    } else if (opts && typeof opts === 'object') {
      if (opts.tier != null && Number.isFinite(Number(opts.tier))) {
        tier = clamp(Math.round(Number(opts.tier)), 1, 3);
      } else {
        const cnt = Number(opts.count != null ? opts.count : opts.combo);
        if (Number.isFinite(cnt)) tier = cnt >= 25 ? 3 : cnt >= 10 ? 2 : 1;
      }
    }
    // 1. 热血战鼓起势 + 胸腔低频脉冲
    this._taiko(t, tier >= 3 ? 0.125 : 0.095, tier >= 3 ? 'big' : 'mid', o);
    this._osc(o, { type: 'sine', f0: 146.83, f1: 73.42, t, dur: 0.22, vol: 0.11, atk: 0.002 });
    // 2. 英雄升阶铜管和弦（三阶升八度并叠加金色镲片气势）
    const root = tier >= 3 ? 293.66 : 220.0;
    const brassChord = tier >= 3 ? [root, root * 1.25, root * 1.5, root * 2] : [root, root * 1.5];
    brassChord.forEach((f, i) => {
      this._brass(f, (i === 0 ? 0.052 : 0.036) * (tier >= 3 ? 1.05 : 0.92), tier >= 3 ? 0.85 : 0.65, t + i * 0.025, o, { atk: 0.03, rel: 0.32, bright: tier >= 2, scoop: i === 0 });
    });
    // 3. 激昂 D 大五声剑气古筝疾速上行 + 金玉清辉
    const degs = tier >= 3 ? [10, 12, 13, 15, 17] : tier === 2 ? [10, 12, 13, 15] : [10, 13, 15];
    degs.forEach((deg, i) => {
      const f = pf(MAJ, deg, D3);
      const pan = clamp(-0.42 + i * 0.22, -0.8, 0.8);
      this._pluck(f, 0.044 + i * 0.004, 0.72, t + i * 0.038, o, pan, false);
      this._osc(this._pan(o, pan), { type: 'sine', f0: Math.min(5400, f * 2), t: t + i * 0.038, dur: 0.28, vol: 0.018, atk: 0.002 });
    });
    if (tier >= 2) {
      this._cymbal(t + 0.05, tier >= 3 ? 0.034 : 0.022, tier >= 3 ? 0.85 : 0.55, o);
    }
  }

  // 三选一肉鸽赐福金玉圣光音：温暖圣光和弦铺底 + 立体声五声玉磬级进 + 星尘金辉
  _s_blessing_pick(t, v, p) {
    const o = this._voice(v, p, 0.42, 0.32);
    // 1. 温暖庄严圣光低音与五度光晕
    this._osc(o, { type: 'sine', f0: 146.83, t, dur: 0.82, vol: 0.075, atk: 0.03, hold: 0.16 });
    [293.66, 440.0, 587.33].forEach((f, i) => {
      this._osc(o, { type: 'triangle', f0: f, t: t + 0.01 * i, dur: 0.78, vol: 0.034 - i * 0.005, atk: 0.045, hold: 0.15, filter: { type: 'lowpass', f0: 2600, f1: 1100 } });
    });
    // 2. 五声金玉圣光级进（D5 → E5 → F#5 → A5 → D6 立体声展开）
    [587.33, 659.25, 739.99, 880.0, 1174.66].forEach((f, i) => {
      const ts = t + i * 0.046;
      const pan = clamp(-0.46 + i * 0.23, -0.85, 0.85);
      const po = this._pan(o, pan);
      this._osc(po, { type: 'sine', f0: f, t: ts, dur: 0.58 + i * 0.08, vol: 0.048 + i * 0.004, atk: 0.002 });
      this._osc(po, { type: 'sine', f0: f * 1.0035, t: ts, dur: 0.5 + i * 0.06, vol: 0.022, atk: 0.002 });
      this._osc(po, { type: 'triangle', f0: Math.min(5400, f * 2), t: ts + 0.004, dur: 0.26, vol: 0.018, atk: 0.002 });
    });
    // 3. 顶部金玉星屑圣光尾韵
    [2349.32, 2959.96, 3520.0].forEach((f, i) => {
      this._osc(this._pan(o, (i - 1) * 0.4), { type: 'sine', f0: f, t: t + 0.16 + i * 0.045, dur: 0.36, vol: 0.015, atk: 0.006 });
    });
    this._nz(o, { t: t + 0.02, dur: 0.42, vol: 0.02, ftype: 'highpass', f0: 4600, q: 0.6, atk: 0.06 });
  }

  // 连锁闪电电弧跳跃：3 段高速跳频锐利电弧 + 高压噼啪电离桥接 + 紧致瞬态击穿
  _s_chain_lightning(t, v, p, opts) {
    const o = this._voice(v, p, 0.14);
    const r = R(0.1);
    const hops = opts && typeof opts === 'object' && Number.isFinite(Number(opts.hops || opts.bounces))
      ? clamp(Math.round(Number(opts.hops || opts.bounces)), 1, 4)
      : 3;
    // 1. 瞬态击穿低频小脉冲
    this._osc(o, { type: 'sine', f0: 230 * r, f1: 72, t, dur: 0.065, vol: 0.082, atk: 0.001 });
    // 2. 多段左右跳跃清脆电弧（逐跳略升频，体现弹射加速感）
    const hopPans = [-0.36, 0.32, -0.18, 0.42];
    for (let i = 0; i < hops; i++) {
      const th = t + i * 0.042;
      const po = this._pan(o, clamp(p + hopPans[i % hopPans.length], -0.9, 0.9));
      const scale = 1 + i * 0.22;
      this._osc(po, {
        type: 'sawtooth',
        f0: 1950 * r * scale,
        f1: 540 * r * scale,
        t: th,
        dur: 0.052,
        vol: 0.052 * (1 - i * 0.08),
        atk: 0.001,
        filter: { type: 'bandpass', f0: Math.min(5600, 2600 * scale), f1: 1100, q: 2.2 },
      });
      this._osc(po, { type: 'square', f0: Math.min(4800, 1280 * r * scale), f1: 420 * r, t: th, dur: 0.036, vol: 0.028, atk: 0.001, filter: { type: 'highpass', f0: 1400, q: 0.8 } });
      this._nz(po, { t: th, dur: 0.026, vol: 0.072 * (1 - i * 0.1), ftype: 'highpass', f0: 3600, q: 0.9, atk: 0.001 });
    }
    // 3. 贯穿跳跃的高压电离噼啪声
    this._crackle(o, t + 0.006, 0.05 + hops * 0.045, 0.095);
  }

  // 冰霜新星冻结碎裂：极寒气旋急冻 + 冰封闷震 + 6 粒立体声琉璃冰晶清脆炸裂
  _s_frost_nova(t, v, p) {
    const o = this._voice(v, p, 0.34, 0.22);
    const r = R(0.08);
    // 1. 瞬时冰封低沉凝结 + 极寒气旋扫频
    this._osc(o, { type: 'triangle', f0: 215 * r, f1: 58, t, dur: 0.15, vol: 0.095, atk: 0.001 });
    this._nz(o, { t, dur: 0.28, vol: 0.095, ftype: 'bandpass', f0: 920 * r, fm: 5200, f1: 1450, q: 2.0, atk: 0.012 });
    this._nz(o, { t: t + 0.02, dur: 0.36, vol: 0.048, ftype: 'highpass', f0: 4400, q: 0.7, atk: 0.015 });
    // 2. 6 枚交错冰晶脆裂高频泛音簇（带双晶拍频）
    [
      [0.012, 2637.0, -0.52, 0.24],
      [0.032, 3135.9, 0.48, 0.22],
      [0.055, 3520.0, -0.28, 0.26],
      [0.078, 4186.0, 0.34, 0.2],
      [0.105, 4698.6, -0.42, 0.18],
      [0.135, 5274.0, 0.52, 0.16],
    ].forEach(([off, f, panOff, dur]) => {
      const po = this._pan(o, clamp(p + panOff, -0.9, 0.9));
      this._osc(po, { type: 'sine', f0: f * r, t: t + off, dur, vol: 0.028, atk: 0.001 });
      this._osc(po, { type: 'sine', f0: Math.min(7200, f * 1.006 * r), t: t + off, dur: dur * 0.75, vol: 0.014, atk: 0.001 });
      this._nz(po, { t: t + off, dur: 0.016, vol: 0.038, ftype: 'highpass', f0: 5200, q: 1.0, atk: 0.001 });
    });
    // 3. 寒霜凝寂清音余韵
    this._osc(o, { type: 'sine', f0: 2349.32 * r, f1: 1760.0 * r, glide: 0.18, t: t + 0.03, dur: 0.42, vol: 0.022, atk: 0.01 });
  }

  // 联机救起队友温暖共振和弦：温润低音托底 + D 大九和弦心暖绽放 + 清润双玉铃归生
  _s_revive_chime(t, v, p) {
    const o = this._voice(v, p, 0.46, 0.28);
    this._duck(0.68, 0.85);
    // 1. 温暖厚实生命脉动托底（D3 + A3）
    this._osc(o, { type: 'sine', f0: 146.83, t, dur: 1.25, vol: 0.088, atk: 0.06, hold: 0.35 });
    this._osc(o, { type: 'sine', f0: 220.0, t: t + 0.03, dur: 1.18, vol: 0.056, atk: 0.08, hold: 0.3 });
    // 2. D 大九温暖共振和弦（D4 / F#4 / A4 / D5 / E5 依次柔和展开）
    [
      [293.66, 0.044, 0.02, -0.3],
      [369.99, 0.038, 0.07, 0.3],
      [440.0, 0.036, 0.12, -0.18],
      [587.33, 0.032, 0.17, 0.18],
      [659.25, 0.024, 0.23, 0],
    ].forEach(([f, a, off, panOff]) => {
      const po = this._pan(o, clamp(p + panOff, -0.9, 0.9));
      this._osc(po, { type: 'triangle', f0: f, t: t + off, dur: 1.05 - off * 0.4, vol: a, atk: 0.065, hold: 0.22, filter: { type: 'lowpass', f0: 2200, f1: 950 } });
      this._osc(po, { type: 'sine', f0: f * 1.0025, t: t + off, dur: 0.95 - off * 0.4, vol: a * 0.6, atk: 0.07, hold: 0.2 });
    });
    // 3. 归生希望双玉铃高音（A5 → D6）与柔光气息
    this._chime(880.0, 0.032, t + 0.09, o, 0.22, -0.26, 1.05);
    this._chime(1174.66, 0.034, t + 0.22, o, 0.26, 0.28, 1.35);
    this._nz(o, { t: t + 0.05, dur: 0.65, vol: 0.018, ftype: 'bandpass', f0: 3200, f1: 4800, q: 1.4, atk: 0.15 });
  }

  // 上古肉鸽秘境传送旋涡：双声道引力涡流扫频 + 封阵古锣启动 + 交错星尘时空碎音
  _s_rift_portal(t, v, p) {
    const o = this._voice(v, p, 0.5, 0.36);
    this._duck(0.55, 0.95);
    // 1. 深层时空引力涡流低频牵引
    this._osc(o, { type: 'sine', f0: 56, f1: 146.83, glide: 0.48, t, dur: 1.05, vol: 0.145, atk: 0.06, hold: 0.16 });
    this._osc(o, { type: 'sine', f0: 146.83, f1: 48, t: t + 0.48, dur: 0.72, vol: 0.115, atk: 0.04 });
    // 2. 左右错相旋转涡流噪声与锯齿空间共鸣
    const pL = this._pan(o, clamp(p - 0.55, -0.95, 0.95));
    const pR = this._pan(o, clamp(p + 0.55, -0.95, 0.95));
    this._nz(pL, { t, dur: 0.95, vol: 0.088, ftype: 'bandpass', f0: 180, fm: 1650, f1: 420, q: 2.6, atk: 0.14 });
    this._nz(pR, { t: t + 0.06, dur: 0.92, vol: 0.082, ftype: 'bandpass', f0: 260, fm: 2250, f1: 340, q: 2.8, atk: 0.16 });
    this._osc(pL, { type: 'sawtooth', f0: 146.83, f1: 293.66, t: t + 0.04, dur: 0.88, vol: 0.034, atk: 0.14, filter: { type: 'bandpass', f0: 320, f1: 1850, q: 2.4 } });
    this._osc(pR, { type: 'sawtooth', f0: 148.4, f1: 296.8, t: t + 0.08, dur: 0.86, vol: 0.032, atk: 0.14, filter: { type: 'bandpass', f0: 420, f1: 2150, q: 2.4 } });
    // 3. 古阵破界铜锣 + 旋转升维时空星芒
    this._gongHit(110.0, 0.052, 1.85, t + 0.04, o);
    [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, i) => {
      const ts = t + 0.1 + i * 0.068;
      const pan = clamp((i % 2 === 0 ? -1 : 1) * (0.48 - i * 0.06), -0.85, 0.85);
      this._chime(f, 0.022 + i * 0.002, ts, o, 0.3, pan, 0.85);
    });
  }

  // 筑基·裂岩剑气：凌厉剑气劈空 → 山体巨岩裂断轰鸣 → 立体声落石翻滚崩塌
  _s_realm_cleave_mountain(t, v, p) {
    const o = this._voice(v, p, 0.44, 0.22);
    const r = R(0.06);
    this._duck(0.55, 0.95);
    // 1. 0.00s 裂岩剑气锋锐斩空 + 剑身清越龙吟
    this._nz(o, { t, dur: 0.19, vol: 0.115, ftype: 'bandpass', f0: 1150 * r, fm: 4400 * r, f1: 1550, q: 1.5, atk: 0.004 });
    [[2349.32, 0.03, 0.34], [3520.0, 0.02, 0.24], [5274.0, 0.011, 0.15]].forEach(([f, a, d]) => {
      this._osc(o, { type: 'sine', f0: f * r, f1: f * 0.985 * r, t: t + 0.003, dur: d, vol: a, atk: 0.001 });
    });
    // 2. 0.04s 山崖劈裂板块重击 + 巨岩塌方轰鸣
    const ts = t + 0.04;
    this._osc(o, { type: 'sine', f0: 114 * r, f1: 26, t: ts, dur: 0.98, vol: 0.2, atk: 0.002 });
    this._osc(o, { type: 'triangle', f0: 74 * r, f1: 24, t: ts, dur: 0.68, vol: 0.095, atk: 0.003 });
    this._nz(o, { t: ts, dur: 0.85, vol: 0.125, ftype: 'lowpass', f0: 1450, f1: 140, q: 0.7, atk: 0.004 });
    this._nz(o, { t: ts + 0.03, dur: 1.25, vol: 0.09, ftype: 'lowpass', f0: 360, f1: 68, q: 0.7, atk: 0.06, brown: true });
    // 3. 立体声滚岩崩石连击（5 块碎岩错落砸地）
    [
      [0.08, -0.52, 165, 920],
      [0.16, 0.48, 195, 1380],
      [0.25, -0.3, 145, 1120],
      [0.35, 0.36, 175, 1650],
      [0.46, -0.18, 132, 840],
    ].forEach(([off, panOff, fLow, fRock]) => {
      const po = this._pan(o, clamp(p + panOff, -0.9, 0.9));
      this._osc(po, { type: 'triangle', f0: fLow * r, f1: 52, t: t + off, dur: 0.095, vol: 0.065, atk: 0.001 });
      this._nz(po, { t: t + off, dur: 0.068, vol: 0.058, ftype: 'bandpass', f0: fRock * r, q: 1.5, atk: 0.001 });
    });
  }

  // 金丹·震地成渊：重砸大地次低频爆裂 → 放射状岩层龟裂脆响 → 灵隙地渊余震古鸣
  _s_realm_shatter_ground(t, v, p) {
    const o = this._voice(v, p, 0.48, 0.24);
    const r = R(0.06);
    this._duck(0.45, 1.15);
    // 1. 震地重砸极低频冲击 + 岩层撕裂锯齿脉冲
    this._osc(o, { type: 'sine', f0: 94 * r, f1: 20, t, dur: 1.35, vol: 0.22, atk: 0.002 });
    this._osc(o, { type: 'sawtooth', f0: 148 * r, f1: 32, t, dur: 0.36, vol: 0.062, atk: 0.002, filter: { type: 'lowpass', f0: 1650, f1: 140 } });
    this._nz(o, { t, dur: 1.15, vol: 0.135, ftype: 'bandpass', f0: 1850 * r, f1: 240, q: 0.9, atk: 0.002 });
    this._nz(o, { t: t + 0.03, dur: 1.48, vol: 0.095, ftype: 'lowpass', f0: 260, f1: 55, q: 0.7, atk: 0.08, brown: true });
    // 2. 四道向外放射状地面龟裂脆响 + 焦晶碎裂
    [
      [0.018, -0.58, 2200],
      [0.065, 0.56, 2850],
      [0.12, -0.34, 1750],
      [0.185, 0.38, 3300],
    ].forEach(([off, panOff, cf]) => {
      const po = this._pan(o, clamp(p + panOff, -0.9, 0.9));
      this._nz(po, { t: t + off, dur: 0.045, vol: 0.082, ftype: 'highpass', f0: cf, q: 0.9, atk: 0.001 });
      this._osc(po, { type: 'triangle', f0: 320 * r, f1: 78, t: t + off, dur: 0.075, vol: 0.052, atk: 0.001 });
    });
    this._crackle(o, t + 0.02, 0.55, 0.09);
    // 3. 金丹开渊神威铜锣与地脉共鸣
    this._gongHit(98.0, 0.048, 1.9, t + 0.02, o);
  }

  // 元婴·一剑断江：破浪剑意横斩 → 截流空化巨震 → 漫天沸腾蒸汽啸鸣与焦床嘶嘶
  _s_realm_sever_river(t, v, p) {
    const o = this._voice(v, p, 0.5, 0.3);
    const r = R(0.06);
    this._duck(0.48, 1.25);
    // 1. 0.00s 一剑斩江锐利剑鸣与破风弧光
    this._nz(o, { t, dur: 0.22, vol: 0.11, ftype: 'bandpass', f0: 950 * r, fm: 4900 * r, f1: 1250, q: 1.5, atk: 0.006 });
    this._osc(o, { type: 'sine', f0: 680 * r, f1: 2959.96 * r, glide: 0.06, t, dur: 0.16, vol: 0.042, atk: 0.002 });
    this._osc(o, { type: 'sine', f0: 2959.96 * r, f1: 1760.0 * r, glide: 0.28, t: t + 0.05, dur: 0.42, vol: 0.024, atk: 0.004 });
    // 2. 0.045s 断水截流重浪空化冲击
    const tw = t + 0.045;
    this._osc(o, { type: 'sine', f0: 118 * r, f1: 32, t: tw, dur: 0.78, vol: 0.175, atk: 0.003 });
    this._nz(o, { t: tw, dur: 0.72, vol: 0.095, ftype: 'bandpass', f0: 340, fm: 1320, f1: 260, q: 1.2, atk: 0.02 });
    // 3. 0.06s 宽立体声沸腾蒸汽啸鸣直冲云霄（核心辨识度！）
    const ts = t + 0.06;
    const pL = this._pan(o, clamp(p - 0.48, -0.9, 0.9));
    const pR = this._pan(o, clamp(p + 0.48, -0.9, 0.9));
    this._nz(pL, {
      t: ts, dur: 1.52, ftype: 'bandpass', f0: 1850, fm: 6100, f1: 1350, q: 1.4,
      env: (param, t0, d) => {
        param.setValueAtTime(0.0001, t0);
        param.linearRampToValueAtTime(0.115, t0 + 0.16);
        param.linearRampToValueAtTime(0.072, t0 + 0.72);
        param.exponentialRampToValueAtTime(0.0001, t0 + d);
      },
    });
    this._nz(pR, {
      t: ts + 0.03, dur: 1.48, ftype: 'highpass', f0: 3100, q: 0.7,
      env: (param, t0, d) => {
        param.setValueAtTime(0.0001, t0);
        param.linearRampToValueAtTime(0.088, t0 + 0.18);
        param.linearRampToValueAtTime(0.052, t0 + 0.78);
        param.exponentialRampToValueAtTime(0.0001, t0 + d);
      },
    });
    // 沸水汽化高频啸音与焦床气泡噼啪
    this._osc(o, { type: 'sine', f0: 2349.32 * r, f1: 1479.98 * r, t: ts + 0.04, dur: 0.95, vol: 0.02, atk: 0.12 });
    this._crackle(o, ts + 0.04, 0.95, 0.085);
  }

  // 尸傀/妖兽猛扑嘶吼：喉腔共振凶戾咆哮 + 粗砺嘶气 + 扑杀破风前摇（清晰闪避听觉信号）
  _s_monster_lunge(t, v, p) {
    const o = this._voice(v, p, 0.16);
    const r = R(0.12);
    const ctx = this.ctx;
    // 1. 喉腔共振凶戾嘶吼（双失谐锯齿穿过上扬再压低的兽喉共振峰）
    const formFl = ctx.createBiquadFilter();
    formFl.type = 'bandpass';
    formFl.Q.value = 3.2;
    formFl.frequency.value = 760 * r;
    formFl.frequency.setValueAtTime(760 * r, t);
    formFl.frequency.exponentialRampToValueAtTime(1680 * r, t + 0.12);
    formFl.frequency.exponentialRampToValueAtTime(520 * r, t + 0.36);
    const formEnv = ctx.createGain();
    formEnv.gain.value = 0;
    formEnv.gain.setValueAtTime(0.0001, t);
    formEnv.gain.linearRampToValueAtTime(0.115, t + 0.032);
    formEnv.gain.linearRampToValueAtTime(0.082, t + 0.18);
    formEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    formFl.connect(formEnv);
    formEnv.connect(o);
    [126, 132.5].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = f * r;
      osc.frequency.setValueAtTime(f * r, t);
      osc.frequency.linearRampToValueAtTime(f * 1.65 * r, t + 0.11);
      osc.frequency.exponentialRampToValueAtTime(f * 0.68 * r, t + 0.37);
      og.gain.value = i === 0 ? 0.85 : 0.65;
      osc.connect(og);
      og.connect(formFl);
      osc.start(t);
      osc.stop(t + 0.4);
      this._track(osc);
    });
    // 2. 胸腔低吼爆发 + 粗砺嘶哈破风扑杀声
    this._osc(o, { type: 'triangle', f0: 98 * r, f1: 46, t, dur: 0.24, vol: 0.095, atk: 0.008 });
    this._nz(o, { t, dur: 0.32, vol: 0.088, ftype: 'bandpass', f0: 1450 * r, fm: 3100 * r, f1: 880, q: 1.8, atk: 0.015 });
    this._nz(o, { t: t + 0.075, dur: 0.14, vol: 0.055, ftype: 'highpass', f0: 2500, q: 0.9, atk: 0.01 });
  }

  // 掠夺者求援号角：急促粗犷双音战号（D4 急促吹响 → F4 长鸣示警合围，带山谷回声）
  _s_raider_horn(t, v, p) {
    const o = this._voice(v, p, 0.42, 0.35);
    const r = R(0.04);
    // 第一声：短促急吹警示（D4 293.66Hz 粗犷上滑）
    this._brass(293.66 * r, 0.058, 0.24, t, o, { atk: 0.025, rel: 0.08, scoop: true, bright: true, q: 2.6 });
    this._nz(o, { t, dur: 0.2, vol: 0.036, ftype: 'bandpass', f0: 1150, q: 2.2, atk: 0.015 });
    // 第二声：急升小三度求援长啸（F4 349.23Hz + 粗砺五度泛音 C5 523.25Hz，尾音略沉）
    const t2 = t + 0.24;
    this._brass(349.23 * r, 0.072, 0.84, t2, o, { atk: 0.04, rel: 0.28, scoop: true, fall: 0.955, bright: true, sub: true, q: 2.4 });
    this._brass(523.25 * r, 0.028, 0.74, t2 + 0.02, o, { atk: 0.05, rel: 0.26, fall: 0.955, bright: true });
    this._nz(o, { t: t2, dur: 0.65, vol: 0.032, ftype: 'bandpass', f0: 1380, f1: 920, q: 2.4, atk: 0.03 });
  }

  // 元婴断江 0.16s 清越拔剑金属颤音：玉鞘锐擦 → 护手铿然锁音 → 龙吟清越金属双频颤鸣
  _s_sword_unsheath(t, v, p) {
    const o = this._voice(v, p, 0.36, 0.24);
    const r = R(0.04);
    this._duck(0.62, 0.48);
    // 1. 0.00..0.15s 剑刃出鞘清冽金属摩擦锐啸
    this._nz(o, { t, dur: 0.155, vol: 0.088, ftype: 'bandpass', f0: 2150 * r, f1: 7200 * r, q: 4.2, atk: 0.012 });
    this._nz(o, { t, dur: 0.15, vol: 0.045, ftype: 'highpass', f0: 4600, q: 0.9, atk: 0.018 });
    this._osc(o, { type: 'sawtooth', f0: 1320 * r, f1: 4180 * r, t, dur: 0.135, vol: 0.028, atk: 0.012, filter: { type: 'highpass', f0: 2600, q: 1.2 } });
    // 2. 0.11s 剑锷脱鞘「铿！」清脆锁音
    this._osc(o, { type: 'triangle', f0: 2960 * r, f1: 1240 * r, t: t + 0.105, dur: 0.026, vol: 0.044, atk: 0.001 });
    this._nz(o, { t: t + 0.105, dur: 0.018, vol: 0.052, ftype: 'highpass', f0: 5200, q: 1.0, atk: 0.001 });
    // 3. 0.03..0.68s 清越龙吟剑身金属颤音（微拍频双泛音列营造真实钢刃颤振）
    [
      [1760.0, 0.044, 0.68, -0.18],
      [1768.5, 0.032, 0.64, 0.18],
      [2637.0, 0.03, 0.54, -0.28],
      [2647.5, 0.02, 0.5, 0.28],
      [3520.0, 0.018, 0.42, 0],
      [4698.6, 0.011, 0.3, -0.22],
      [5873.3, 0.007, 0.22, 0.22],
    ].forEach(([f, a, d, panOff]) => {
      const po = this._pan(o, clamp(p + panOff, -0.9, 0.9));
      this._osc(po, { type: 'sine', f0: f * r, f1: f * 0.997 * r, t: t + 0.035, dur: d, vol: a, atk: 0.065 });
    });
  }

  // 金丹御剑凌波清风剑鸣：飞剑出鞘腾空滑音 + 立体声山间清风掠袖 + 青玉剑身清鸣
  _s_sword_flight(t, v, p) {
    const o = this._voice(v, p, 0.34, 0.26);
    const r = R(0.05);
    // 1. 飞剑腾空御气双五度上扬共鸣（D5→A5 & A5→D6）
    this._osc(o, { type: 'sine', f0: 587.33 * r, f1: 880.0 * r, glide: 0.22, t, dur: 0.78, vol: 0.052, atk: 0.035, hold: 0.16 });
    this._osc(o, { type: 'sine', f0: 590.0 * r, f1: 884.0 * r, glide: 0.22, t: t + 0.01, dur: 0.72, vol: 0.024, atk: 0.04, hold: 0.14 });
    this._osc(o, { type: 'triangle', f0: 880.0 * r, f1: 1174.66 * r, glide: 0.24, t: t + 0.03, dur: 0.68, vol: 0.028, atk: 0.04, filter: { type: 'lowpass', f0: 3600, f1: 1800 } });
    // 2. 立体声清风掠空拂袖气流
    const pL = this._pan(o, clamp(p - 0.36, -0.9, 0.9));
    const pR = this._pan(o, clamp(p + 0.36, -0.9, 0.9));
    this._nz(pL, { t, dur: 0.74, vol: 0.068, ftype: 'bandpass', f0: 460 * r, fm: 2550, f1: 1120, q: 1.7, atk: 0.07 });
    this._nz(pR, { t: t + 0.04, dur: 0.7, vol: 0.058, ftype: 'bandpass', f0: 620 * r, fm: 2950, f1: 1320, q: 1.8, atk: 0.08 });
    // 3. 青玉飞剑稳态轻鸣泛音
    [
      [1760.0, 0.026, 0.62, -0.25],
      [2637.0, 0.018, 0.48, 0.25],
      [3520.0, 0.01, 0.36, 0],
    ].forEach(([f, a, d, panOff]) => {
      this._osc(this._pan(o, clamp(p + panOff, -0.9, 0.9)), { type: 'sine', f0: f * r, t: t + 0.06, dur: d, vol: a, atk: 0.018 });
    });
  }

  // 筑基蓄力青莲剑气破空斩：厚重气浪重斩 + 宽幅弯月裂空嘶啸 + 青莲五声剑鸣横扫立体声
  _s_charge_slash(t, v, p) {
    const o = this._voice(v, p, 0.3, 0.18);
    const r = R(0.06);
    // 1. 0.00s 剑气出刃重击气浪 + 锯齿弯月斩波
    this._osc(o, { type: 'sine', f0: 225 * r, f1: 48, t, dur: 0.24, vol: 0.155, atk: 0.001 });
    this._osc(o, { type: 'sawtooth', f0: 587.33 * r, f1: 196 * r, t, dur: 0.25, vol: 0.058, atk: 0.002, filter: { type: 'lowpass', f0: 3400, f1: 420 } });
    // 2. 破空宽幅气刃撕裂噪声
    this._nz(o, { t, dur: 0.29, vol: 0.135, ftype: 'bandpass', f0: 640 * r, fm: 3950 * r, f1: 860, q: 1.3, atk: 0.005 });
    this._nz(o, { t, dur: 0.082, vol: 0.088, ftype: 'highpass', f0: 3100, q: 0.8, atk: 0.001 });
    // 3. 青莲五声剑鸣自左向右横扫扇面（呼应宽幅青玉弯月剑气！）
    [
      [1174.66, 0.036, 0.38, 0.004, -0.45],
      [1760.0, 0.03, 0.34, 0.022, -0.18],
      [2349.32, 0.024, 0.3, 0.042, 0.12],
      [3520.0, 0.016, 0.24, 0.062, 0.38],
      [4698.6, 0.01, 0.18, 0.08, 0.52],
    ].forEach(([f, a, d, off, panOff]) => {
      const po = this._pan(o, clamp(p + panOff, -0.9, 0.9));
      this._osc(po, { type: 'sine', f0: f * r, f1: f * 0.985 * r, t: t + off, dur: d, vol: a, atk: 0.002 });
    });
  }
}
