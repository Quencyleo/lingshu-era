namespace LingShu.Game;

// The hull is derived from the connected tiles at the helm. The same geometry is used for local moves and trade voyages.
public sealed partial class Valley
{
    public bool Shipyard;
    public int Dockings;
    public HashSet<int> Hull(int helm)
    {
        var cells = new HashSet<int>();
        if (!grid.Has(helm) || Tiles[helm].B != Block.Helm || Tiles[helm].F != Base.Deck) return cells;
        var todo = new Queue<int>();
        todo.Enqueue(helm); cells.Add(helm);
        while (todo.Count > 0)
        {
            int i = todo.Dequeue();
            for (int k = 0; k < 4; k++)
            {
                int p = grid.Near(i, k);
                if (grid.Has(p) && Tiles[p].F == Base.Deck && cells.Add(p)) todo.Enqueue(p);
            }
        }
        return cells;
    }
    public int Destination(int i, int helm, int to) => grid.At(i % W + to % W - helm % W, i / W + to / W - helm / W);
    public bool FreeBerth(int p, HashSet<int> hull)
    {
        if (!grid.Has(p) || Trader?.At == p || p == Gate(0) || p == Gate(2)) return false;
        if (hull.Contains(p)) return true;
        Cell cell = Tiles[p];
        return cell.T == Terrain.Grass && cell.F == Base.Earth && cell.B == Block.None && !cell.Mark && cell.Roof == Ceiling.Auto
            && !People.Any(q => q.Trip == 0 && q.At == p) && !Bots.Any(q => q.At == p);
    }
    public string CheckMove(HashSet<int> hull, int helm, int to)
    {
        if (hull.Count < 8 || hull.Count(i => Tiles[i].B == Block.Motor) < 2) return "同一船体至少需要八格舟板和两座灵机";
        if (Foes.Count > 0) return "迎敌中，暂不能移泊";
        if (Pack[3] < 1) return "移泊需要一枚灵石";
        if (!grid.Has(to) || to == helm) return "请选择新的船舵落点";
        if (Trader != null && hull.Contains(Trader.At)) return "商旅还在甲板上";
        foreach (int i in hull)
        {
            if (!FreeBerth(Destination(i, helm, to), hull)) return "落点被占用或超出地图";
        }
        return "";
    }
    void Moor(int helm, int to)
    {
        var hull = Hull(helm);
        string error = CheckMove(hull, helm, to);
        if (error != "") { Hint(error); return; }
        int delta = to - helm;
        var manifest = hull.Select(i => (i, c: Tiles[i])).ToArray();
        foreach (var (i, c) in manifest) Tiles[i] = default;
        foreach (var (i, c) in manifest) Tiles[i + delta] = c;
        foreach (var a in People)
        {
            if (a.Trip != 0) continue;
            if (hull.Contains(a.At))
            {
                a.At += delta; a.Step = 0; a.Prev = -1;
                if (a.Target >= 0 && !hull.Contains(a.Target)) Idle(a);
            }
            if (hull.Contains(a.Target)) a.Target += delta;
        }
        foreach (var bot in Bots)
        {
            if (hull.Contains(bot.At)) { bot.At += delta; bot.Prev = -1; bot.Step = 0; }
            if (hull.Contains(bot.To)) bot.To += delta;
            if (hull.Contains(bot.Reserved)) bot.Reserved += delta;
        }
        for (int i = 0; i < Fx.Count; i++)
        {
            var f = Fx[i];
            Fx[i] = f with { At = hull.Contains(f.At) ? f.At + delta : f.At, From = hull.Contains(f.From) ? f.From + delta : f.From };
        }
        Pack[3]--; Dockings++; Rebuild();
        Effect(to, "落舟", 1, helm); Message($"归舟移泊 · {hull.Count} 格，耗 1 灵石。");
    }

    public static Valley Demonstration() => Flotilla(2728, -1, 0);

    // Use the same order path as player construction at the chosen landing site.
    public static Valley Flotilla(int seed, int site, int mode)
    {
        var v = Start(seed, site, mode);
        v.Shipyard = true;
        void Build(Block b, int x, int y)
        {
            v.Apply(new(Op.Place, (int)b, Pos(x, y)));
        }
        for (int x = 21; x <= 31; x++) for (int y = 9; y <= 20; y++)
        {
            if (y != 15) v.Tiles[Pos(x, y)] = default;
        }
        // Relocate the two starting fields and beds displaced by the dry dock.
        for (int x = 17; x <= 18; x++)
        {
            v.Tiles[Pos(x, 16)] = new() { B = Block.Farm };
            v.Tiles[Pos(x, 17)] = new() { B = Block.Bed };
        }
        v.Tiles[Pos(32, 8)] = new() { B = Block.Sword };
        v.Tiles[Pos(32, 21)] = new() { B = Block.Pillar };
        v.People[0].At = Pos(20, 14); v.People[1].At = Pos(18, 14);
        v.Pack = [32, 180, 95, 24, 8, 0, 20]; v.Rebuild();
        Build(Block.Wall, 17, 13);
        for (int x = 21; x <= 31; x++) for (int y = 9; y <= 13; y++)
        {
            if ((x <= 22 && y == 11) || (x <= 21 && Math.Abs(y - 11) == 2) || x >= 30 && Math.Abs(y - 11) > 31 - x) continue;
            Build(Block.Deck, x, y);
        }
        for (int x = 23; x <= 27; x++) for (int y = 9; y <= 13; y++)
        {
            if (x != 23 && x != 27 && y != 9 && y != 13) continue;
            Build((x == 27 && y == 11 || x == 25 && y == 13) ? Block.Door : Block.Wall, x, y);
        }
        Build(Block.Motor, 21, 10); Build(Block.Motor, 21, 12); Build(Block.Helm, 29, 11);
        Build(Block.Store, 24, 10); Build(Block.Keg, 25, 10); Build(Block.Basket, 26, 10);
        Build(Block.Bed, 24, 12); Build(Block.Bed, 26, 12); Build(Block.Bot, 25, 11);
        v.Apply(new(Op.Touch, 0, Pos(24, 10)));
        v.Fx.Clear(); v.History.Clear();
        v.Message("按空格开工，G 看航线。船上酒坊靠岸后也能继续酿酒。");
        return v;
    }
}
