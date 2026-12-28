using LingShu.Engine;
using LingShu.ModKit;
#if NETSTANDARD2_1
using Newtonsoft.Json;
#else
using System.Text.Json;
using System.Text.Json.Serialization;
#endif
namespace LingShu.Game;

public enum Terrain { Grass, Water, Rock, Ore, Tree, Herb }
public enum Base { Earth, Floor, Deck, Paver, Plate }
public enum Ceiling { Auto, Covered, Open, Panel }
public enum Item { Rice, Wood, Stone, Jade, Herb, Wine, Coin }
public enum Block { None, Lamp, Wall, Door, Floor, Bridge, Farm, Bed, Keg, Store, Basket, Bot, Tower, Spike, Altar, Table, Deck, Helm, Motor, Sword, Ruin, Pillar, Remove, Harvest, Lightning, Heal, Fix, Roof, Skylight, AutoRoof, Wind, Dome,
    SteelWall, SteelDoor, Paver, Plate, Panel, Crucible, Cabinet, Assembler, ToolRack }
public enum Op { Speed, Place, Touch, Order, Decide, Trade, Focus, Launch, Continue, Save, Load, Fresh, Cancel, Moor, Flotilla, Sail, Unload, GoHome, RaiseArc, Outpost, Escort, Provision, ReserveWine, Cook, Eat, Toast, Dose }
public readonly record struct Cmd(Op Op, int Arg = 0, int Tile = -1, int Who = 0);
public record Plan(string Name, string Hint, int Wood = 0, int Stone = 0, int Jade = 0, int Coin = 0);
public static class Book
{
    public static readonly string[] Items = ["稻米", "木材", "石料", "灵石", "草药", "米酒", "铜钱"];
    public static readonly string[] Land = ["草地", "河水", "岩壁", "灵矿", "树木", "草药"];
    public static readonly string[] Cast = ["顾长风", "苏清秋", "陈墨白", "阿禾", "谢无咎"];
    public static readonly string[] Jobs = ["护卫", "农师", "匠师", "酿师", "游侠"];
    public static readonly string[] Lore = ["护短 · 挡在同伴前，擅长近战", "仁心 · 自动用药救治倒地门人", "巧手 · 能自动用木料修灯", "旧方 · 所有酒桶多产一壶", "追风 · 远射，独自出谷也不惧伤"];
    public static readonly Dictionary<Block, Plan> Plans = new()
    {
        [Block.None] = new("空手", "右键传令、采收、操作设施"),
        [Block.Lamp] = new("归灯", "守住七夜。修灯需要木料"),
        [Block.Wall] = new("木墙", "阻挡通行，围出室内。右键拖绘", 1),
        [Block.Door] = new("木门", "封闭房间，仍能通行。可覆盖墙", 2),
        [Block.Floor] = new("地板", "室内铺满地板：生产额外 +50%", 1),
        [Block.Bridge] = new("栈桥", "只可铺在河上，接通两岸", 2),
        [Block.Farm] = new("稻田", "室外每 24 秒成熟，近水增产", 3),
        [Block.Bed] = new("卧榻", "每人一床；室内床额外恢复", 3),
        [Block.Keg] = new("酒桶", "右键投 2 米，18 秒出酒；室内加速", 4, 1),
        [Block.Store] = new("原料仓", "手持米放入 6 份；空手取回", 3),
        [Block.Basket] = new("成品筐", "机关人存酒；空手右键收回", 2),
        [Block.Bot] = new("机关人", "仓 → 桶 → 筐。每次实地搬运", 4, 2, 2, 8),
        [Block.Tower] = new("弩台", "半径 5 格自动射击，敌军会拆毁", 7, 4, 1),
        [Block.Spike] = new("地刺", "触发一次，造成 55 点伤害", 2, 1),
        [Block.Altar] = new("聚灵阵", "室内加速，凝成灵石或供人修行", 3, 4, 1),
        [Block.Table] = new("饭桌", "晨食共享，每天全员信赖 +5", 3),
        [Block.Deck] = new("舟板", "连铺 8 格，装上舵和两座引擎", 1, 1),
        [Block.Helm] = new("船舵", "G 走商 · F 移泊 · 空手右键选择远航结局", 4, 1, 1),
        [Block.Motor] = new("灵机", "放在舟板上，为归舟提供动力", 2, 3, 2),
        [Block.Sword] = new("断剑冢", "右键派人离谷 26 秒，带回剑诀"),
        [Block.Ruin] = new("古丹阁", "右键派人离谷 26 秒，寻找丹方"),
        [Block.Pillar] = new("霜碑", "右键派人离谷 26 秒，叩问来客"),
        [Block.Remove] = new("拆除", "先拆家具再拆地面，退部分材料"),
        [Block.Harvest] = new("开采", "拖选林木、草药和岩壁，门人前往开采"),
        [Block.Lightning] = new("落雷", "半径 2 格，造成 46 点伤害", 0, 0, 2),
        [Block.Heal] = new("回春", "耗草药 1，治疗或唤醒附近门人"),
        [Block.Fix] = new("修灯", "立即恢复 30 点灯火", 3),
        [Block.Roof] = new("补顶", "沿墙四格可加盖；户外雨棚不算室内"),
        [Block.Skylight] = new("留空", "留出采光天井，格下作物能生长"),
        [Block.AutoRoof] = new("自动", "按房间封闭情况自动铺顶或揭顶"),
        [Block.Wind] = new("风力机", "每台为两座护盾塔供能", 3, 1),
        [Block.Dome] = new("护盾塔", "供电后守五格，三塔并网覆盖全境", 3, 2, 1),
        [Block.SteelWall] = new("钢墙", "拼接墙板，右键拖动连续铺设", Stone: 1),
        [Block.SteelDoor] = new("气密门", "保留通行，可覆盖墙体", Stone: 2),
        [Block.Paver] = new("青石砖", "铺满内室，再逐格加盖屋顶", Stone: 1),
        [Block.Plate] = new("钢地板", "防滑地板，未手动加盖的格子留空", Stone: 1),
        [Block.Panel] = new("金属顶", "轻钢顶板，四格内需有支撑；R 查看"),
        [Block.Crucible] = new("丹炉", "两株草药炼一枚回元丹，配百子柜提速", 2, 2, 1),
        [Block.Cabinet] = new("百子柜", "同室丹炉可获得炼丹房加成", 2),
        [Block.Assembler] = new("装配台", "两石一木制一具机匣，配工具架提速", 2, 2, 1),
        [Block.ToolRack] = new("工具架", "同室装配台可获得车间加成", 1, 1)
    };
    public static int CostTick(this Block b) => b switch { Block.Keg => 360, Block.Farm => 480, Block.Altar => 640, Block.Crucible => 480, Block.Assembler => 600, _ => 0 };
    public static bool Relic(this Block b) => b is Block.Sword or Block.Pillar or Block.Ruin;
    public static bool IsRoofOrder(this Block b) => b is Block.Roof or Block.Skylight or Block.AutoRoof or Block.Panel;
    public static bool IsWall(this Block b) => b is Block.Wall or Block.SteelWall;
    public static bool IsDoor(this Block b) => b is Block.Door or Block.SteelDoor;
    public static bool Boundary(this Block b) => b.IsWall() || b.IsDoor();
    public static bool Station(this Block b) => b is Block.Crucible or Block.Assembler;
    public static bool Paving(this Block b) => b is Block.Floor or Block.Paver or Block.Plate;
}
public struct Cell
{
    public Terrain T;
    public Base F;
    public Block B;
    public int Count, Work, Damage;
    public bool Mark, Aging;
    public Ceiling Roof;
}
public sealed record Person
{
    public int Id, At, Prev = -1, Step, Dir, Hp = 100, Trust = 70, Level, Target = -1, Work, Cool, Down, Trip, Guard, Study;
    public int VintageUntil, SoberAt, SafeUntil, MealReady;
    public Block Relic;
    public string Task = "待命", Memory = "初入山谷";
    [JsonIgnore] public string Name => Book.Cast[Id];
    [JsonIgnore] public bool Able => Hp > 0 && Trip == 0;
}
public sealed record Robot
{
    public int At, Prev = -1, Step, To = -1, Cargo, Reserved = -1;
    public string Task = "候命";
}
public sealed record Hostile
{
    public int At, Prev = -1, Hp, Max, Step, Cool, Type;
}
public sealed record Decision(string Title, string Body, int Portrait, string[] Options, int Actor = -1);
public sealed record Vfx(int At, int From, string Label, int Life, int Kind);
public sealed partial class Valley
{
    public const int W = 42, H = 30, Home = 15 * W + 21, DayTicks = 600, Dark = 430;
    public static int Pos(int x, int y) => y * W + x;
    public static int Dist(int i, int j) => Math.Abs(i % W - j % W) + Math.Abs(i / W - j / W);
    public static int Radius2(int i, int j) => (i % W - j % W) * (i % W - j % W) + (i / W - j / W) * (i / W - j / W);
    public int Schema = 1, Seed, Site, Mode, Local, Tick, Day = 1, Pace, Clock, Lamp = 100, Revision, Focus = -1;
    public int Rescued, Pledge, Tribute, Extra, Victory, Slain, Produced, Sales, Honor, Refused;
    public bool Endless, Sailing, EmergencyWine;
    public int ArcPieces;
    public Biome Ground;
    public Cell[] Tiles = new Cell[W * H];
    public int[] Pack = new int[7], Rep = [10, 0, -25];
    public int[] TradeDay = new int[3];
    public List<Person> People = [];
    public List<Robot> Bots = [];
    public List<Hostile> Foes = [];
    public List<string> History = [];
    [JsonIgnore] public List<Vfx> Fx = [];
    [JsonIgnore] public int[] Rooms = [], Rate = [];
    [JsonIgnore] public bool[] Covered = [], Supported = [];
    public bool Indoor(int i) => Rooms[i] > 0 && Covered[i];
    public Decision? Event;
    public string Note = "";
    public int Notice;
    readonly Grid grid = new(W, H);
    [JsonIgnore] public int MapSeed => unchecked(Seed + Site * 2111);
    [JsonIgnore] public int Speed => Event != null || Victory != 0 ? 0 : Pace;
    [JsonIgnore] public int Front => (Day + MapSeed % 2 + 2) % 2 == 0 ? Pos(0, 15) : Pos(W - 1, 15);
    [JsonIgnore] public bool Raid => !Away && Mode > 0 && (Mode == 2 || Day % 2 == 1) && Day != Tribute;
    [JsonIgnore] public int Beds => Tiles.Count(t => t.B == Block.Bed);
    public void Hint(string s) { Note = s; Notice++; }
    public void Message(string s)
    {
        History.Insert(0, $"{Day}日  {s}"); if (History.Count > 70) History.RemoveAt(History.Count - 1);
        Hint(s);
    }
    public void Effect(int t, string s, int type = 0, int from = -1) => Fx.Add(new(t, from, s, 12, type));
    public int Qty(Item i) => Pack[(int)i];
    public bool Pass(int i) => grid.Has(i) && !Tiles[i].B.IsWall() &&
        (Tiles[i].T is Terrain.Grass or Terrain.Herb || Tiles[i].B == Block.Bridge);
    public void Rebuild()
    {
        Rooms = grid.Rooms(i => Tiles[i].B.Boundary() || Tiles[i].T is Terrain.Rock or Terrain.Ore);
        bool[] bare = new bool[Rooms.Length + 1];
        for (int i = 0; i < Rooms.Length; i++) if (Rooms[i] > 0 && Tiles[i].F == Base.Earth) bare[Rooms[i]] = true;
        // Coverage is a layer, not an alias for a closed room. Rebuild derived arrays instead
        // of editing the ones shared by the previous read-only rendering snapshot.
        Supported = new bool[Rooms.Length]; Covered = new bool[Rooms.Length]; Rate = new int[Rooms.Length];
        for (int i = 0; i < Rooms.Length; i++) if (Rooms[i] < 0)
        {
            for (int dy = -4; dy <= 4; dy++)
            {
                int reach = 4 - Math.Abs(dy);
                for (int dx = -reach; dx <= reach; dx++)
                {
                    int j = grid.At(i % W + dx, i / W + dy);
                    if (j >= 0 && Rooms[j] >= 0) Supported[j] = true;
                }
            }
        }
        for (int i = 0; i < Rooms.Length; i++)
        {
            var t = Tiles[i];
            Covered[i] = Supported[i] && t.T is not (Terrain.Tree or Terrain.Water) && !t.B.Relic() &&
                (t.Roof is Ceiling.Covered or Ceiling.Panel || t.Roof == Ceiling.Auto && Rooms[i] > 0);
            Rate[i] = !Indoor(i) ? 2 : bare[Rooms[i]] ? 3 : 4;
        }
        AssessStudios();
        Revision++;
    }
    public Valley Freeze()
    {
        var v = (Valley)MemberwiseClone();
        v.Network = Network with { };
        v.Trader = Trader is null ? null : Trader with { };
        v.Pack = [.. Pack]; v.Rep = [.. Rep]; v.TradeDay = [.. TradeDay]; v.Tiles = [.. Tiles];
        v.People = People.Select(a => a with { }).ToList(); v.Bots = Bots.Select(a => a with { }).ToList();
        v.Foes = Foes.Select(a => a with { }).ToList(); v.Fx = [.. Fx]; v.History = [.. History]; return v;
    }
#if NETSTANDARD2_1
    public string Serialize() => JsonConvert.SerializeObject(this);
#else
    static readonly JsonSerializerOptions options = new() { IncludeFields = true };
    public string Serialize() => JsonSerializer.Serialize(this, options);
#endif
    public static Valley Read(string json)
    {
#if NETSTANDARD2_1
        var v = JsonConvert.DeserializeObject<Valley>(json) ?? throw new InvalidDataException();
#else
        var v = JsonSerializer.Deserialize<Valley>(json, options) ?? throw new InvalidDataException();
#endif
        if (v.Pills < 0 || v.Cores < 0 || v.Vintage < 0 || v.Banquets < 0 || v.Charge < 0 || v.Charge > MaxCharge ||
          v.Tiles.Any(t => t.Aging && (t.B != Block.Keg || t.Work < 0 || t.Count < 0 || t.Count > 1 || (t.Work > 0) == (t.Count > 0))) ||
          v.Network is null || !v.Network.Valid() || v.ArcPieces is < 0 or > ArcLimit || v.Schema != (v.Away ? 2 : 1) || v.Tiles.Length != W * H || v.Tiles[Home].B != Block.Lamp || v.Pack.Length != 7 || v.Rep.Length != 3 ||
          v.Contract is < -1 or > 2 || v.Trader is { } m && (!v.grid.Has(m.At) || m.Country is < 0 or > 2) || v.TradeDay.Length != 3 || v.People.Any(a => !v.grid.Has(a.At) || a.Id < 0 || a.Id >= 5) ||
          v.Bots.Any(a => !v.grid.Has(a.At)) || v.Foes.Any(a => !v.grid.Has(a.At)) || v.Site < 0 || v.Site >= Atlas.SiteCount(v.Seed) ||
          v.Tiles.Any(c => !Enum.IsDefined(c.B) || !Enum.IsDefined(c.F) || c.B.IsRoofOrder() || c.B.Paving() || !ValidBatch(c) || !Enum.IsDefined(c.T) || !Enum.IsDefined(c.Roof))) throw new InvalidDataException("存档格式不匹配");
        if (v.Seed == Atlas.EarthSeed && !Atlas.HasEarth) throw new InvalidDataException("请恢复地球地图包后再读档");
        v.ValidatePassage();
        int rev = v.Revision; v.Rebuild(); v.Revision = rev; return v;
    }
}
public sealed class ModHub : IRegistry
{
    readonly List<Func<Dawn, Gift?>> rules = [];
    public void AtDawn(Func<Dawn, Gift?> rule) => rules.Add(rule);
    public void Run(Valley v)
    {
        foreach (var f in rules.ToArray())
        {
            try
            {
                var gift = f(new(v.Day, v.People.Count, v.Local, v.Pack[0], v.Pack[5]));
                if (gift == null) continue;
                v.Message(gift.Message);
                v.Pack[0] += Math.Clamp(gift.Grain, 0, 99);
                v.Pack[4] += Math.Clamp(gift.Herbs, 0, 99);
                v.Pack[3] += Math.Clamp(gift.Jade, 0, 99);
            }
            catch (Exception e) { rules.Remove(f); v.Message("扩展停用：" + e.GetType().Name); }
        }
    }
}
