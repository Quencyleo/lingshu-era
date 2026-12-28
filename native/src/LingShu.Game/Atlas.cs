namespace LingShu.Game;

public enum Biome { Sea, Plain, Forest, Mountain, River }
public readonly record struct Land(Biome Kind, int Nation, double Height, double Rain, char Cover = '.');
public sealed partial class Atlas
{
    public const int W = 68, H = 42;
    public readonly int Seed;
    public readonly Land[] Cells;
    public readonly int Columns = W, Rows = H;
    public static readonly string[] Regions = ["海域", "沃野", "密林", "群山", "河谷"];
    public static readonly string[] States = ["岚泽盟", "玄铁庭", "赤旌国"];
    public static readonly string[] Features = ["请选陆地", "平坦开阔，田地增产", "木材丰茂，草药成片", "岩脊密布，富含灵矿", "河流贯穿，临水田增产"];
    public static int Hash(int x, int y, int seed)
    {
        uint a = unchecked((uint)(seed + 193271 * x + 566657 * y));
        a ^= a >> 16; a *= 0x7feb352d; a ^= a >> 15; a *= 0x846ca68b; a ^= a >> 16;
        return (int)(a & 0x7fffffff);
    }
    public static double Noise(double x, double y, int seed)
    {
        int ix = (int)Math.Floor(x), iy = (int)Math.Floor(y);
        double u = x - ix, v = y - iy;
        u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        double R(int i, int j) => Hash(i, j, seed) / (double)int.MaxValue;
        return (R(ix, iy) * (1 - u) + R(ix + 1, iy) * u) * (1 - v) + (R(ix, iy + 1) * (1 - u) + R(ix + 1, iy + 1) * u) * v;
    }
    public Atlas(int seed)
    {
        Seed = seed;
        if (IsEarth)
        {
            Columns = EarthWidth; Rows = EarthHeight;
            Cells = ReadEarth(); return;
        }
        Cells = new Land[W * H];
        for (int y = 0; y < H; y++) for (int x = 0; x < W; x++)
        {
            double r = Math.Pow((x - 33.5) / 34, 2) + Math.Pow((y - 20.5) / 21, 2);
            double h = .68 * Noise(x / 10d, y / 10d, seed) + .32 * Noise(x / 4d, y / 4d, seed + 123) + .27 - r * .49;
            double rain = Noise(x / 7d, y / 6d, seed + 44);
            int nation = x + 6 * rain < 25 ? 0 : x + 6 * rain > 47 ? 2 : 1;
            Biome b = h < .25 ? Biome.Sea : h > .72 ? Biome.Mountain : rain > .52 ? Biome.Forest : Biome.Plain;
            Cells[y * W + x] = new(b, nation, h, rain);
        }
        // Least uphill drainage to the coast. Every predecessor points to an already settled cell.
        var costs = Enumerable.Repeat(double.PositiveInfinity, W * H).ToArray();
        var down = new int[W * H];
        var q = new PriorityQueue<int, double>();
        for (int i = 0; i < Cells.Length; i++) if (Cells[i].Kind == Biome.Sea) { costs[i] = 0; down[i] = -1; q.Enqueue(i, 0); }
        while (q.TryDequeue(out int u, out double c))
        {
            if (c > costs[u]) continue;
            foreach (int d in new[] { 1, -1, W, -W })
            {
                int v = u + d;
                if ((uint)v >= Cells.Length || Math.Abs(u % W - v % W) > 1) continue;
                double cost = c + 1 + Math.Max(0, Cells[u].Height - Cells[v].Height) * 45;
                if (costs[v] <= cost) continue;
                costs[v] = cost; down[v] = u; q.Enqueue(v, cost);
            }
        }
        for (int sector = 0; sector < 6; sector++)
        {
            int i = Enumerable.Range(0, W * H).Where(j => j % W * 6 / W == sector).MaxBy(j => Cells[j].Height + .008 * costs[j]);
            for (int steps = 0; steps < W * H && i >= 0 && Cells[i].Kind is not (Biome.Sea or Biome.River); steps++)
            {
                Cells[i] = Cells[i] with { Kind = Biome.River }; i = down[i];
            }
        }
    }
    public int Port(int origin, int country)
    {
        var preferred = country == 0 ? Biome.River : Biome.Mountain;
        return Enumerable.Range(0, Cells.Length)
            .Where(i => i != origin && Cells[i].Nation == country && Cells[i].Kind != Biome.Sea)
            .OrderBy(i => Cells[i].Kind != preferred)
            .ThenBy(i => IsEarth ? Distance(i, country == 0 ? 115 : 66, country == 0 ? 31 : 35) : Math.Abs(i / W - 21) + Math.Abs(i % W - (country == 0 ? 16 : 35)))
            .FirstOrDefault(-1);
    }
    public int Pick(Biome b, int nation = -1) => IsEarth ? Near(b, 114, 30.5, nation) : Enumerable.Range(0, W * H).Where(i => Cells[i].Kind != Biome.Sea)
      .MinBy(i => (Cells[i].Kind == b ? 0 : 10000) + (nation < 0 || Cells[i].Nation == nation ? 0 : 100) + Math.Abs(i / W - 21) + Math.Abs(i % W - 34));
}

public sealed partial class Valley
{
    public static Valley Start(int seed, int site, int difficulty = 1)
    {
        var atlas = new Atlas(seed);
        if (site < 0 || site >= atlas.Cells.Length || atlas.Cells[site].Kind == Biome.Sea) site = atlas.Pick(Biome.River);
        var patch = atlas.Cells[site];
        var v = new Valley { Seed = seed, Site = site, Mode = difficulty, Ground = patch.Kind, Local = patch.Nation };
        v.Rep[v.Local] += 20;
        v.Generate(patch);
        v.People.AddRange([new() { Id = 0, At = Pos(20, 16) }, new() { Id = 1, At = Pos(24, 14) }, new() { Id = 2, At = Pos(16, 14) }]);
        v.Pack = [18, 32, 12, 9, 3, 0, 4];
        v.Message("归灯谷安营。先把两份米装进酒桶。");
        v.Rebuild();
        return v;
    }
    void GenerateTerrain(Land patch)
    {
        int s = MapSeed;
        for (int x = 0; x < W; x++) for (int y = 0; y < H; y++)
        {
            int i = Pos(x, y), dx = x - 21, dy = y - 15;
            double stone = Atlas.Noise(x / 5d, y / 4d, s) + .26 * Atlas.Noise(x / 2d, y / 2d, s + 3);
            double woods = Atlas.Noise(x / 4d, y / 4d, s + 16);
            int k = Atlas.Hash(x, y, s) % 100;
            int riverX = 11 + (int)Math.Round(1.1 * Math.Sin(y * .32 + s % 7) + .32 * Math.Sin(.62 * y));
            var land = Terrain.Grass;
            if (Ground == Biome.River && x >= riverX - (y % 11 < 4 ? 1 : 0) && x <= riverX + 1) land = Terrain.Water;
            else if (Math.Abs(dx) > 6 || Math.Abs(dy) > 5)
            {
                if (stone > (Ground == Biome.Mountain ? .56 : .97) - patch.Height * .06) land = k < (Ground == Biome.Mountain ? 18 : 10) ? Terrain.Ore : Terrain.Rock;
                else if (k < (Ground == Biome.Forest ? 55 : 23) * woods + patch.Rain * 9) land = Terrain.Tree;
                else if (k > 95) land = Terrain.Herb;
            }
            else if (Math.Abs(dy) >= 4 && k < 17) land = Terrain.Tree;
            if (y == 15) { if (land == Terrain.Water) Tiles[i].B = Block.Bridge; else land = Terrain.Grass; }
            Tiles[i].T = land;
        }
    }
    void Generate(Land patch)
    {
        GenerateTerrain(patch);
        for (int x = 15; x <= 19; x++) for (int y = 10; y <= 13; y++)
        {
            ref var c = ref Tiles[Pos(x, y)]; c.T = Terrain.Grass;
            if (x == 15 || x == 19 || y == 10 || y == 13) c.B = Block.Wall;
            else c.F = Base.Floor;
        }
        Tiles[Pos(18, 13)].B = Block.Door; Tiles[Pos(17, 13)].B = Block.None;
        void Place(int x, int y, Block b) { Tiles[Pos(x, y)].T = Terrain.Grass; Tiles[Pos(x, y)].B = b; }
        Place(16, 11, Block.Store); Place(17, 11, Block.Keg); Place(18, 11, Block.Basket);
        Place(21, 15, Block.Lamp); Place(24, 12, Block.Farm); Place(25, 12, Block.Farm);
        Place(22, 18, Block.Bed); Place(23, 18, Block.Bed);
        Place(27, 9, Block.Sword); Place(14, 20, Block.Ruin); Place(29, 19, Block.Pillar);
        foreach (var p in new[] { Pos(14, 12), Pos(19, 18), Pos(28, 16), Pos(23, 10), Pos(18, 20) }) Tiles[p].T = Terrain.Tree;
        Tiles[Pos(26, 17)].T = Terrain.Ore; Tiles[Pos(15, 17)].T = Terrain.Herb;
        Tiles[Pos(25, 17)].T = Terrain.Rock;
        // Keep an access path to each relic in every biome.
        for (int y = 9; y <= 20; y++) foreach (int x in new[] { 14, 27, 29 }) Tiles[Pos(x, y)].T = Terrain.Grass;
        Tiles[Pos(15, 18)].T = Terrain.Grass;
        Tiles[Pos(16, 18)].T = Terrain.Grass;
    }
}
