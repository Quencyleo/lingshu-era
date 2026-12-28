namespace LingShu.Game;

public sealed partial class Valley
{
    public int[] Find(Block b) => Enumerable.Range(0, Tiles.Length).Where(i => Tiles[i].B == b).ToArray();
    public bool Wet(int i)
    {
        for (int x = Math.Max(0, i % W - 2); x <= Math.Min(W - 1, i % W + 2); x++)
            for (int y = Math.Max(0, i / W - 2); y <= Math.Min(H - 1, i / W + 2); y++)
                if (Tiles[Pos(x, y)].T == Terrain.Water) return true;
        return false;
    }
    void Produce()
    {
        for (int i = 0; i < Tiles.Length; i++)
        {
            ref var c = ref Tiles[i];
            if (c.B.Station() && c.Work > 0)
            {
                c.Work += Rate[i];
                if (c.Work > c.B.CostTick())
                {
                    c.Work = 0; c.Count = 1;
                    Effect(i, c.B == Block.Crucible ? "丹成" : "组装完成");
                }
                continue;
            }
            if (c.B == Block.Keg && c.Work > 0)
            {
                c.Work += Rate[i];
                if (c.Aging)
                {
                    if (c.Work >= AgingCost) { c.Work = 0; c.Count = 1; Effect(i, "仙酿已成"); Message("窖藏已成，空手右键收下。"); }
                    continue;
                }
                if (c.Work >= 360)
                {
                    c.Work = 0; c.Count = People.Any(p => p.Id == 3) ? 2 : 1;
                    Produced += c.Count; Effect(i, "酒香 +" + c.Count);
                    if (Produced == c.Count) Message(Away && Bots.Count > 0 ? "第一桶酒熟了！等机关人送入船筐，再交给市集。" : "第一桶酒熟了！空手右键取酒。");
                }
            }
            if (c.B == Block.Farm && !Covered[i] && c.Count == 0)
            {
                c.Work += People.Any(p => p.Id == 1 && p.Able) ? 3 : 2;
                if (c.Work >= 480) { c.Work = 0; c.Count = 3 + (Ground == Biome.Plain ? 2 : 0) + (Wet(i) ? 3 : 0); Effect(i, "成熟"); }
            }
            if (c.B == Block.Altar && (c.Work += Rate[i]) >= 640) { c.Work = 0; Pack[3]++; Effect(i, "灵石 +1"); }
        }
    }
    void Collect(int i)
    {
        ref var c = ref Tiles[i];
        Pack[0] += c.Count; Effect(i, "稻米 +" + c.Count); c.Count = 0;
    }
    void Harvest(int i)
    {
        ref var t = ref Tiles[i];
        var (item, n) = t.T switch
        {
            Terrain.Rock => (2, 4),
            Terrain.Tree => (1, 6),
            Terrain.Ore => (3, 3),
            Terrain.Herb => (4, 2),
            _ => (0, 0)
        };
        if (n == 0) return;
        Pack[item] += n; Effect(i, Book.Items[item] + " +" + n); t.Mark = false; t.T = Terrain.Grass;
        Rebuild();
    }
    // Reserve each destination before loading, never teleport stock through closed walls.
    void Deliver(Robot bot)
    {
        if (bot.Step > 0) { bot.Step--; return; }
        if (Clock % 4 != 0) return;
        bool Free(int i) => !Bots.Any(b => b != bot && (b.Reserved == i || b.To == i));
        bool ValidKeg(int i) => grid.Has(i) && Tiles[i].B == Block.Keg && Tiles[i].Count == 0 && Tiles[i].Work == 0;
        // Shipboard carriers stay on connected deck. A land carrier never deserts its workshop for a ship.
        bool deck = Tiles[bot.At].F == Base.Deck;
        bool Route(int i) => Pass(i) && (Tiles[i].F == Base.Deck) == deck;
        bool Reach(int a, int b) => Route(b) && grid.Next(a, b, Route) >= 0;
        int Nearest(Block b, Func<int, bool> valid, int origin) =>
            Find(b).Where(i => valid(i) && Reach(origin, i)).OrderBy(i => Dist(origin, i)).FirstOrDefault(-1);
        if (bot.Cargo == 0)
        {
            bot.Reserved = -1; bot.To = -1;
            int full = Nearest(Block.Keg, i => Tiles[i].Count > 0 && !Tiles[i].Aging && Free(i), bot.At);
            if (full >= 0 && Nearest(Block.Basket, _ => true, full) >= 0) { bot.To = full; bot.Task = "取酒"; }
            else
            {
                int store = Nearest(Block.Store, i => Tiles[i].Count >= 2, bot.At);
                if (store >= 0)
                {
                    bot.Reserved = Nearest(Block.Keg, i => ValidKeg(i) && Free(i), store);
                    if (bot.Reserved >= 0) { bot.To = store; bot.Task = "取米"; }
                }
            }
        }
        else if (bot.Cargo < 0)
        {
            if (!ValidKeg(bot.Reserved) || !Reach(bot.At, bot.Reserved))
                bot.Reserved = Nearest(Block.Keg, i => ValidKeg(i) && Free(i), bot.At);
            bot.To = bot.Reserved; bot.Task = "投米";
        }
        else
        {
            bot.To = Nearest(Block.Basket, _ => true, bot.At); bot.Task = "送酒";
        }
        if (bot.To < 0) { bot.Task = bot.Cargo == 0 ? "待料 / 待路" : "停运 · 查路"; return; }
        int u = grid.Next(bot.At, bot.To, Route);
        if (u < 0) { bot.Task = "道路不通"; return; }
        if (u != bot.At) { bot.Prev = bot.At; bot.At = u; bot.Step = 3; return; }
        ref Cell t = ref Tiles[u];
        switch (t.B)
        {
            case Block.Store when t.Count >= 2: t.Count -= 2; bot.Cargo = -2; break;
            case Block.Keg when bot.Cargo < 0: t.Work = 1; bot.Cargo = 0; bot.Reserved = -1; Effect(u, "自动投米"); break;
            case Block.Keg when bot.Cargo == 0 && !t.Aging: bot.Cargo = t.Count; t.Count = 0; break;
            case Block.Basket: t.Count += bot.Cargo; Effect(u, "入筐 +" + bot.Cargo); bot.Cargo = 0; break;
        }
        bot.To = -1; bot.Step = 3;
    }
    void Bond(Person a, int delta, string memory)
    {
        a.Trust = Math.Clamp(a.Trust + delta, 0, 100); a.Memory = memory;
    }
    void Idle(Person a) { a.Target = -1; a.Work = a.Guard = 0; a.Task = "待命"; }
    void Think(Person p)
    {
        if (p.Id == 2 && p.Trust >= 25 && Lamp <= 70 && Pack[1] >= 3) { Place(Block.Fix, Home); p.Memory = "修好了归灯"; return; }
        if (p.Trust < 25) { p.Task = "散心"; return; }
        if (Clock % 10 != p.Id) return;
        int Pick(Func<int, bool> f, int range = 0) => Enumerable.Range(0, Tiles.Length)
            .Where(i => f(i) && !People.Any(q => q != p && q.Target == i))
            .OrderBy(i => Dist(i, p.At)).FirstOrDefault(i => grid.Next(p.At, i, Pass, range) >= 0, -1);
        int t = Pick(i => Tiles[i].Mark, 1);
        if (t >= 0) { p.Task = "开采"; p.Target = t; return; }
        if (p.Id == 1 || Pack[0] < People.Count * 3 || !People.Any(a => a.Id == 1 && a.Able))
        {
            t = Pick(i => Tiles[i].B == Block.Farm && Tiles[i].Count > 0);
            if (t >= 0) { p.Task = "收稻"; p.Target = t; return; }
        }
        if (p.Hp < 80)
        {
            t = Pick(i => Tiles[i].B == Block.Bed);
            if (t >= 0) { p.Task = "休养"; p.Target = t; return; }
        }
        if (p.Id == 2 && Pack[1] < 10)
        {
            t = Pick(i => Tiles[i].T == Terrain.Tree && Dist(Home, i) < 13, 1);
            if (t >= 0) { p.Task = "开采"; p.Target = t; return; }
        }
        t = Pick(i => Tiles[i].B == Block.Altar && p.Level < 3);
        if (t >= 0) { p.Task = "修行"; p.Target = t; return; }
        if (Clock % 50 < 10)
        {
            int n = Atlas.Hash(p.Id, Tick / 50, MapSeed);
            t = Pos(17 + n % 9, 13 + n / 17 % 6);
            if (Pass(t)) { p.Target = t; p.Task = p.Id == 0 ? "巡守" : "闲步"; }
        }
    }
    bool Walk(Person p, int i, int range)
    {
        if (Dist(p.At, i) <= range) return true;
        if (p.Step > 0) return false;
        int next = grid.Next(p.At, i, Pass, range);
        if (next < 0) { Idle(p); return false; }
        p.Dir = next > p.At ? (next - p.At == 1 ? 1 : 0) : (p.At - next == 1 ? 3 : 2);
        p.Prev = p.At; p.At = next; p.Step = 4; return false;
    }
    void PersonTick(Person p)
    {
        if (p.Step > 0) p.Step--; if (p.Cool > 0) p.Cool--;
        if (p.Trip > 0)
        {
            if (--p.Trip == 0)
            {
                p.At = Home; p.Prev = -1;
                if (p.Relic == Block.None) { Rescued = 2; Idle(p); }
                else Return(p);
            }
            return;
        }
        if (p.Hp <= 0) { p.Down++; p.Task = "倒地"; return; }
        var fallen = People.FirstOrDefault(q => q != p && q.Hp <= 0 && q.Trip == 0);
        if (fallen != null && Pack[4] > 0 && (p.Id == 1 || p.Id == 0 || Foes.Count == 0) && p.Trust >= 30)
        {
            if (p.Task != "救人") { Idle(p); p.Task = "救人"; }
            if (Walk(p, fallen.At, 1))
            {
                Pack[4]--; fallen.Hp = 45; fallen.Down = 0; Idle(fallen); Idle(p);
                Bond(fallen, 15, p.Name + "把我救了回来");
                Message(p.Name + "扶起了" + fallen.Name + "，用掉一份草药。");
            }
            return;
        }
        if (Foes.Count > 0 && p.Task is not ("探秘" or "驻守")) { Fight(p); return; }
        if (p.Task is "迎敌" or "救人" or "躲避") Idle(p);
        if (p.Target < 0) { Think(p); return; }
        int i = p.Target;
        ref var t = ref Tiles[i];
        if (!Walk(p, i, p.Task == "开采" ? 1 : 0)) return;
        p.Work++;
        switch (p.Task)
        {
            case "驻守":
                if (Foes.Count > 0) Shoot(p, Foes.MinBy(e => Dist(p.At, e.At))!);
                break;
            case "探秘":
                if (!t.B.Relic() || t.Count > 0 || People.Count(a => a.Able) < 2) { Idle(p); break; }
                t.Count = 1; p.Relic = t.B; p.Trip = 260; p.Task = "离谷"; p.Target = -1;
                Message(p.Name + "离谷探寻" + Book.Plans[t.B].Name + "，暂不能守家。"); break;
            case "收稻": if (t.B == Block.Farm && t.Count > 0) Collect(i); Idle(p); break;
            case "休养":
                if (t.B != Block.Bed) { Idle(p); break; }
                p.Hp = Math.Min(100, p.Hp + Rate[i]); if (p.Hp == 100) Idle(p); break;
            case "修行":
                if (t.B != Block.Altar || p.Level >= 3) { Idle(p); break; }
                if ((p.Study += Rate[i]) >= 500)
                {
                    p.Level++; p.Study = 0; Message(p.Name + "突破至第" + p.Level + "境，攻势更盛。");
                    Idle(p);
                }
                break;
            case "开采": if (p.Work >= (p.Id == 2 ? 14 : 23)) { Harvest(i); Idle(p); } break;
            default: Idle(p); break;
        }
    }
}
