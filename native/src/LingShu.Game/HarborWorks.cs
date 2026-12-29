using System.Text.Json.Serialization;
namespace LingShu.Game;

public sealed partial class Valley
{
    public const int MaxWorks = 2;
    public int TideLevel, ForgeLevel, WorkStage, FiredAt;
    public bool Equipped;
    [JsonIgnore] int[] workshops = [];
    [JsonIgnore] public int WaterReach => TideLevel > 0 ? 4 : 2;
    [JsonIgnore] public int WaterBonus => TideLevel >= 2 ? 2 : 0;
    [JsonIgnore] public int TowerDamage => ForgeLevel > 0 ? 19 : 14;
    [JsonIgnore] public int LampArmor => ForgeLevel >= 2 ? 5 : 0;
    [JsonIgnore] public int WorkCost => Equipped ? 1 : 2;
    [JsonIgnore] public int WorkLevel => LevelAt(Local);
    [JsonIgnore] public int Heat => 80 - Math.Abs((Clock - FiredAt) % 80 - 40) * 2;
    [JsonIgnore] public bool HotEnough => Heat >= LowHeat && Heat <= HighHeat;
    [JsonIgnore] public bool FinishedHere => WorkStage == 2 || WorkLevel == MaxWorks;
    [JsonIgnore] public int WorkSite => Local == 0 ? WorkStage == 0 ? LeftLock : RightLock : Furnace;
    [JsonIgnore] public Person? Foreman => People.Find(p => p.Id == 0 && p.Able) ?? People.Find(p => p.Able);
    public const int LeftLock = 15 * W + 14, RightLock = 15 * W + 28, Furnace = 15 * W + 27;
    public int LevelAt(int port) => port == 0 ? TideLevel : ForgeLevel;
    public static string WorksName(int port) => port == 0 ? "听潮水渠" : "砺石军炉";
    public string NextBenefit(int port) => (port, LevelAt(port)) switch
    {
        (0, 0) => "灌溉距离 2 格变 4 格",
        (0, 1) => "每块临水稻田多收 2 米",
        (0, _) => "灌溉 4 格 · 临水多收 2 米",
        (1, 0) => "全谷弩台伤害 14 变 19",
        (1, 1) => "归灯每次受击少掉 5 点",
        _ => "弩伤 19 · 归灯减伤 5"
    };

    // Cache room membership at rebuild time. A cabin on another moored ship cannot
    // supply this departure. Open skylights and incomplete floors disqualify the room.
    void FindWorkshops()
    {
        var rooms = new Dictionary<int, (int flags, int keg)>();
        for (int i = 0; i < Tiles.Length; i++)
        {
            int room = Rooms[i];
            if (room <= 0) continue;
            rooms.TryGetValue(room, out var r);
            if (Rate[i] != 4) r.flags |= 16;
            if (Tiles[i].B == Block.Keg) { r.flags |= 1; r.keg = i; }
            if (Tiles[i].B == Block.Store) r.flags |= 2;
            if (Tiles[i].B == Block.Basket) r.flags |= 4;
            for (int k = 0; k < 4; k++)
            {
                int n = grid.Near(i, k);
                if (grid.Has(n) && Tiles[n].B == Block.Door) r.flags |= 8;
            }
            rooms[room] = r;
        }
        workshops = rooms.Values.Where(r => r.flags == 15).Select(r => r.keg).ToArray();
    }
    public bool HasWorkshop(HashSet<int> hull) =>
        workshops.Any(i => Tiles[i].F != Base.Deck || hull.Contains(i));

    void OrderWork(int at)
    {
        if (FinishedHere) { Hint(WorkLevel == MaxWorks ? "此港工事已完工" : "本趟已交工，下一趟再来"); return; }
        if (at != WorkSite) { Hint(Local == 0 && WorkStage == 0 ? "先开西闸，再接东渠" : "跟随金色标记前往工位"); return; }
        if (Unloaded == 0) { Hint("先在市集交 1 壶酒，取到开工凭据"); return; }
        if (Foreman is not { } p) return;
        if (WorkStage == 1 && Local == 1 && Dist(p.At, at) <= 1 && p.Step == 0)
        {
            if (!HotEnough) { Hint("看炉温，游标进入青色区按 E 落锤"); return; }
            FinishWork(p); return;
        }
        if (grid.Next(p.At, at, QuayPath, 1) < 0) { Hint("无法到岸，返航后检查船舱门和跳板"); return; }
        if (p.Task == "赴工" && p.Target == at) return;
        p.Target = at; p.Task = "赴工"; p.Work = 0;
        if (Pace == 0) Pace = 1;
        Hint(p.Name + (Local == 1 ? "前往军炉" : WorkStage == 0 ? "前往西闸" : "前往东渠"));
    }

    bool QuayPath(int i) => Pass(i) && (Tiles[i].F == Base.Deck ||
        Tiles[i].F == Base.Floor && !(i / W == 15 && (i % W is 20 or 21 or 22 || People.Any(p => p.At == i))));

    void WorkAtQuay()
    {
        foreach (var crew in People) if (crew.Step > 0) crew.Step--;
        if (Foreman is not { Task: "赴工" } p || p.Target != WorkSite || FinishedHere || Unloaded == 0) return;
        if (!Walk(p, WorkSite, 1, QuayPath) || p.Step > 0 || ++p.Work < 8) return;
        p.Target = -1; p.Task = "靠港"; p.Work = 0;
        if (WorkStage == 0)
        {
            WorkStage = 1; FiredAt = Clock;
            Message(Local == 0 ? "西闸已开。去东渠接通水道，按 E 派人。" : "军炉升温。游标进入青色区时按 E 落锤。");
        }
        else if (Local == 0) FinishWork(p);
        else Hint("就位，炉温进入青色区时按 E 落锤");
    }

    bool TakeShipWine(int due)
    {
        if (due < 1 || InBaskets < due) return false;
        for (int i = 0; i < Tiles.Length && due > 0; i++)
        {
            ref var c = ref Tiles[i];
            if (c.F != Base.Deck || c.B != Block.Basket || c.Count <= 0) continue;
            int take = Math.Min(due, c.Count); c.Count -= take; due -= take;
        }
        return due == 0;
    }
    void FinishWork(Person p)
    {
        // Payment happens once, at the final worksite. Partial work and missed strikes
        // consume nothing. Market deliveries and an in-transit bottle never count twice.
        if (WorkStage != 1 || FinishedHere || Unloaded == 0 || p.Step > 0 || Dist(p.At, WorkSite) > 1) return;
        if (!TakeShipWine(WorkCost)) { Hint($"还需船筐存酒 {WorkCost} 壶，备齐后重新按 E"); return; }
        string benefit = NextBenefit(Local);
        if (Local == 0) TideLevel++; else ForgeLevel++;
        WorkStage = 2; p.Task = "交工"; p.Target = -1;
        Effect(WorkSite, "完工", 1);
        Message($"{WorksName(Local)}第 {WorkLevel} 期 · 船筐用酒 {WorkCost} 壶，{benefit}。");
    }
}
