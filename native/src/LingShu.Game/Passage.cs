using System.Text.Json.Serialization;
namespace LingShu.Game;

// Immutable while away, including in the renderer's snapshots. The shoreline excludes the ship;
// the only live copy of its cargo, machines and production is on the active map.
internal sealed record Anchorage(int Site, int Local, Biome Ground, int Clock, int Helm, int Berth,
    int[] Footprint, Cell[] Shore, Robot[] LandBots, Person[] Roster, Merchant? Trader);

public sealed partial class Valley
{
    public const int Fare = 2, PortTicks = 450, OrderSize = 3;
    public static readonly string[] Ports = ["听潮埠", "砺石关"];
    public static readonly string[] Rewards = ["9 铜钱", "1 灵石、4 石料"];
    [JsonInclude] internal Anchorage? Anchor { get; private set; }
    public int Voyages, Unloaded;
    [JsonIgnore] public bool Away => Anchor != null;
    [JsonIgnore] public int Origin => Anchor?.Site ?? Site;
    [JsonIgnore] public int InBaskets => Tiles.Where(t => t.F == Base.Deck && t.B == Block.Basket).Sum(t => t.Count);
    [JsonIgnore] public int InPortSeconds => Math.Max(0, (PortTicks - Clock + 9) / 10);

    public string SailingProblem(HashSet<int> hull)
    {
        if (Away) return "请先返航";
        if (hull.Count < 8 || hull.Count(i => Tiles[i].B == Block.Motor) < 2) return "连铺至少 8 格舟板，装上船舵和 2 座灵机";
        if (hull.Max(i => i % W) - hull.Min(i => i % W) >= 17 ||
            hull.Max(i => i / W) - hull.Min(i => i / W) >= 8) return "客港泊位最多容纳 17 × 8 格的船";
        if (Foes.Count != 0 || People.Any(p => !p.Able)) return "先击退来敌，等所有门人归队并恢复行动";
        if (Trader != null && hull.Contains(Trader.At)) return "商旅还在船上，请等他下船";
        return Pack[3] < NextFare ? $"往返需要 {NextFare} 灵石" : "";
    }

    static Robot Carry(Robot bot, HashSet<int> hull, int delta)
    {
        int Shift(int i) => hull.Contains(i) ? i + delta : -1;
        return bot with { At = bot.At + delta, Prev = Shift(bot.Prev), To = Shift(bot.To), Reserved = Shift(bot.Reserved) };
    }

    void Sail(int helm, int country)
    {
        if (country is < 0 or > 1) { Hint("未知航线"); return; }
        var hull = Hull(helm);
        string problem = SailingProblem(hull);
        if (problem != "") { Hint(problem); return; }
        var map = new Atlas(Seed);
        int destination = map.Port(Site, country);
        if (destination < 0) { Hint("此星图没有对应的客港"); return; }
        Equipped = HasWorkshop(hull);
        Land region = map.Cells[destination];
        var port = new Valley { Seed = Seed, Site = destination, Ground = region.Kind, Local = country };
        port.GenerateTerrain(region);
        port.BuildQuay();
        // Bottom-align the vessel one tile north of the market. Keep the real, possibly irregular footprint.
        int dx = 21 - (hull.Min(i => i % W) + hull.Max(i => i % W)) / 2;
        int dy = 13 - hull.Max(i => i / W), delta = Pos(dx, dy);
        var shore = (Cell[])Tiles.Clone();
        foreach (int i in hull)
        {
            port.Tiles[i + delta] = Tiles[i];
            shore[i] = default;
        }
        Anchor = new(Site, Local, Ground, Clock, helm, helm + delta, hull.ToArray(), shore,
            Bots.Where(b => !hull.Contains(b.At)).ToArray(), People.ToArray(), Trader);
        Bots = Bots.Where(b => hull.Contains(b.At)).Select(b => Carry(b, hull, delta)).ToList();
        People = People.Select(p => p with
        {
            At = hull.Contains(p.At) ? p.At + delta : Pos(15 + p.Id * 2 + (p.Id >= 3 ? 2 : 0), 15),
            Step = 0,
            Prev = -1,
            Target = -1,
            Task = "靠港"
        }).ToList();
        Trader = null;
        Tiles = port.Tiles; Site = destination; Local = country; Ground = region.Kind;
        Schema = 2; Clock = 0; Unloaded = 0; Pack[3] -= NextFare; PilotSeal = false;
        Fx.Clear(); Rebuild();
        Message($"停靠{Ports[country]} · 船坊照常开工，右键市集交酒，G 返航。");
    }

    void BuildQuay()
    {
        for (int y = 4; y <= 19; y++) for (int x = 10; x <= 32; x++)
        {
            bool wharf = y is 14 or 15 or 16 && x is >= 12 and <= 30;
            if (wharf) { Tiles[Pos(x, y)] = new() { F = Base.Floor }; continue; }
            if (Local == 0)
            {
                if (y <= 13 || y == 17 && x is >= 13 and <= 29) Tiles[Pos(x, y)] = new() { T = Terrain.Water };
                else if (y <= 18) Tiles[Pos(x, y)] = default;
            }
            else
            {
                bool ridge = y <= 5 || y < 14 && x is < 12 or > 30;
                Tiles[Pos(x, y)] = ridge ? new() { T = y == 5 && x % 6 == 0 ? Terrain.Ore : Terrain.Rock } : default;
            }
        }
        Tiles[Home].B = Block.Lamp;
    }

    void PortCommand(Cmd c)
    {
        if (c.Op == Op.GoHome) { GoHome(); return; }
        if (c.Op == Op.Barter) { Barter(c.Arg); return; }
        if (c.Op == Op.Quay || c.Op == Op.Touch && c.Arg == -1 &&
            (Local == 0 ? c.Tile is LeftLock or RightLock : c.Tile == Furnace))
        { OrderWork(c.Tile); return; }
        if (c.Op == Op.Unload || c.Op == Op.Touch && c.Tile == Home && c.Arg == -1) { Unload(); return; }
        if (c.Op == Op.Touch && grid.Has(c.Tile) && Tiles[c.Tile].F == Base.Deck &&
            (c.Arg == -1 && Tiles[c.Tile].B is Block.Store or Block.Keg or Block.Basket ||
             c.Arg == (int)Item.Rice && Tiles[c.Tile].B is Block.Store or Block.Keg ||
             c.Arg == (int)Item.Wine && Tiles[c.Tile].B == Block.Basket))
        {
            Touch(c.Tile, c.Arg, null); return;
        }
        Hint("客港只接待船坊作业和交货。按 G 返航后再建设。");
    }

    void Unload()
    {
        if (Unloaded >= OrderSize) { Hint("这趟的订单已满，按 G 返航"); return; }
        int i = Array.FindIndex(Tiles, c => c.B == Block.Basket && c.F == Base.Deck && c.Count > 0);
        if (i < 0) { Hint("船筐里还没有酒。可等机关人送来，或把背包里的酒放入筐中。"); return; }
        Tiles[i].Count--; Unloaded++; Sales++;
        if (Local == 0) Pack[(int)Item.Coin] += 9;
        else { Pack[(int)Item.Jade]++; Pack[(int)Item.Stone] += 4; }
        Rep[Local] = Math.Min(100, Rep[Local] + 3);
        Effect(Home, "+" + Rewards[Local], 1, i);
        Message($"{Ports[Local]}收酒 {Unloaded}/{OrderSize} · 换得 {Rewards[Local]}。");
    }

    void GoHome()
    {
        if (Anchor is not { } home) return;
        var hull = Hull(home.Berth);
        int delta = home.Helm - home.Berth;
        string completion = WorkStage == 2 ? WorksName(Local) + "已启用。" : "";
        var land = (Cell[])home.Shore.Clone();
        foreach (int i in hull) land[i + delta] = Tiles[i];
        Bots = home.LandBots.Select(b => b with { }).Concat(Bots.Select(b => Carry(b, hull, delta))).ToList();
        People = home.Roster.Select(p => p with { }).ToList();
        Trader = home.Trader is null ? null : home.Trader with { };
        Tiles = land; Site = home.Site; Local = home.Local; Ground = home.Ground; Clock = home.Clock;
        Anchor = null; Schema = 1; Voyages++; Pace = 0; Fx.Clear(); Rebuild();
        Equipped = false; WorkStage = FiredAt = Bartered = 0;
        Message($"第 {Voyages} 趟归航 · 已交 {Unloaded} 壶。{completion}船货带回原泊位，空格继续。");
    }

    void ValidatePassage()
    {
        if (TideLevel is < 0 or > MaxWorks || ForgeLevel is < 0 or > MaxWorks || WorkStage is < 0 or > 2 ||
            Bartered is < 0 or > 2 || !Away && (Equipped || WorkStage != 0 || FiredAt != 0 || Bartered != 0) ||
            Away && PilotSeal != (Local == 0 && Bartered == 2) ||
            Away && (FiredAt < 0 || FiredAt > Clock || WorkStage > 0 && Unloaded < 1 || WorkStage == 2 && WorkLevel < 1))
            throw new InvalidDataException("港口工事存档不匹配");
        if (Anchor is not { } home) return;
        var hull = Hull(home.Berth);
        if (Local is < 0 or > 1 || Clock is < 0 or >= PortTicks || Unloaded is < 0 or > OrderSize ||
            home.Site < 0 || home.Site >= Atlas.SiteCount(Seed) || home.Site == Site || home.Local is < 0 or > 2 ||
            !Enum.IsDefined(home.Ground) || home.Shore is not { Length: W * H } || home.Shore[Home].B != Block.Lamp ||
            home.Shore.Any(c => !ValidCell(c)) || home.Footprint == null || home.Roster == null || home.LandBots == null ||
            home.Roster.Any(p => !ValidCrew(p)) || home.LandBots.Any(b => !ValidBot(b)) ||
            home.Trader is { } m && (!grid.Has(m.At) || m.Country is < 0 or > 2) ||
            !grid.Has(home.Helm) || hull.Count < 8 || hull.Count != home.Footprint.Length ||
            !hull.SetEquals(home.Footprint.Select(i => Destination(i, home.Helm, home.Berth))) ||
            home.Footprint.Any(i => !grid.Has(i) || !home.Shore[i].Equals(default(Cell))) ||
            Bots.Any(b => !hull.Contains(b.At)) || Foes.Count > 0 || Event != null || Victory != 0)
            throw new InvalidDataException("航程或原泊位数据不完整");
    }
}
