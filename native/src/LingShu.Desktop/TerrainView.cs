namespace LingShu.Desktop;

sealed partial class View
{
    int cx = 21, cy = 15, tile = 46;
    const int Middle = (Top + Bottom) / 2;
    int X(int i) => Edge / 2 + (i % W - cx) * tile;
    int Y(int i) => Middle + (i / W - cy) * tile;
    int CellAt(int x, int y)
    {
        if (x < 0 || x >= Edge || y < Top || y >= Bottom) return -1;
        int a = cx + (int)Math.Floor((x - Edge * .5) / tile + .5), b = cy + (int)Math.Floor((y - Middle) / (double)tile + .5);
        return a < 0 || a >= W || b < 0 || b >= H ? -1 : Pos(a, b);
    }
    public void Pan(int dx, int dy)
    {
        int x = Math.Min(20, Edge / (2 * tile)), y = Math.Min(14, (Bottom - Top) / (2 * tile));
        cx = Math.Clamp(cx + dx, x, W - 1 - x); cy = Math.Clamp(cy + dy, y, H - 1 - y);
    }
    public void Wheel(int d)
    {
        if (IsLanding) { Magnify(d); return; }
        if (page != "" || world.Event != null) return;
        tile = Math.Clamp(tile + Math.Sign(d) * 4, 26, 94); Pan(0, 0);
    }
    Bitmap? terrain;
    int baked = -1, bakedSeed;
    static readonly int[] grass = [0, 1, 2, 5, 6, 11, 12, 18, 21, 22, 26, 30];
    void Bake()
    {
        var v = world;
        if (terrain != null && baked == v.Revision && bakedSeed == v.MapSeed) return;
        baked = v.Revision; bakedSeed = v.MapSeed;
        terrain ??= new Bitmap(W * 48, H * 48, PixelFormat.Format32bppPArgb);
        Graphics old = d.G;
        using var g = Graphics.FromImage(terrain); d.Begin(g);
        g.Clear(C(0x345038));
        var timber = new Timber(d);
        for (int i = 0; i < W * H; i++)
        {
            int x = i % W * 48, y = i / W * 48, k = Atlas.Hash(i % W, i / W, v.MapSeed);
            var c = v.Tiles[i];
            int kind = grass[k % grass.Length];
            d.Draw("grass_" + kind, x, y, 48, 48);
            if (c.T == Terrain.Water)
            {
                d.Draw("water_" + k % 4, x, y, 48, 48);
                if (i % W > 0 && v.Tiles[i - 1].T != Terrain.Water) { d.Fill(x, y, 4, 48, C(0x86c1a9, 130)); d.Fill(x, y, 2, 48, C(0xdad695, 180)); }
                if (i % W < W - 1 && v.Tiles[i + 1].T != Terrain.Water) d.Fill(x + 45, y, 3, 48, C(0x92c4af, 140));
                if (c.B == Block.Bridge) d.Draw("bridge", x, y, 48, 48);
            }
            else if (c.T == Terrain.Grass && c.F == Base.Earth)
            {
                if (i / W == 15 || i % W == 21 && i / W > 10 && i / W < 19)
                {
                    d.Draw("path", x, y, 48, 48); d.Fill(x, y, 48, 48, C(0x536c39, 75));
                }
                else if (k % 5 == 1)
                {
                    d.Fill(x + 10, y + 16, 4, 3, C(0xffebbb, 175)); d.Fill(x + 16, y + 21, 3, 2, C(0xffc77b, 167));
                }
            }
            if (v.Away && v.Local == 1 && c.F == Base.Earth && i % W is >= 12 and <= 30 && i / W is >= 6 and <= 18)
                d.Draw("voyage_yard_" + k % 3, x, y, 48, 48);
            if (c.F != Base.Earth)
            {
                if (c.F == Base.Deck) d.Draw("voyage_deck_" + k % 3, x, y, 48, 48);
                else if (v.Away) d.Draw((v.Local == 0 ? "voyage_wharf_" : "voyage_yard_") + k % 3, x, y, 48, 48);
                else timber.Boards(x, y, v.MapSeed);
                if (c.F == Base.Deck) timber.DeckRim(x, y,
                FloorAt(i % W, i / W - 1) != Base.Deck, FloorAt(i % W + 1, i / W) != Base.Deck,
                FloorAt(i % W, i / W + 1) != Base.Deck, FloorAt(i % W - 1, i / W) != Base.Deck);
            }
            if (v.Indoor(i))
            {
                d.Fill(x, y, 48, 48, C(0xffc277, 16));


            }
            if (c.B == Block.Farm) d.Draw("tilled_wet", x, y, 48, 48);
        }
        for (int i = 0; i < W * H; i++)
        {
            var c = v.Tiles[i]; int x = i % W * 48, y = i / W * 48, k = Atlas.Hash(i % W, i / W, v.MapSeed);
            if (c.T is Terrain.Rock or Terrain.Ore)
            {
                bool edge = i / W == H - 1 || v.Tiles[i + W].T is not (Terrain.Rock or Terrain.Ore);
                d.Fill(x, y, 48, 48, C(0x27353b));
                d.Fill(x, y, 48, edge ? 36 : 48, C(0x596464));
                d.Fill(x + 1, y + 3, 44, edge ? 24 : 36, C(0x758580)); d.Fill(x + 4, y, 35, 5, C(0xacb4a0));
                d.Fill(x + 5, y + 6, 20, 11, C(0x91a092)); d.Fill(x + 26, y + 21, 19, 12, C(0x546265));
                if (edge) for (int p = 3; p < 48; p += 13) d.Fill(x + p, y + 35, 5, 9, C(0x43525a));
                if (c.T == Terrain.Ore) d.Sprite("spirit_ore", x + 24, y + 42, 44);
            }
            if (c.T == Terrain.Herb) d.Sprite("herb", x + 24, y + 48, 45);
            if (c.T == Terrain.Tree)
            {
                string tree = (k % 8) switch { 0 or 1 => "blossom_tree", 2 => "bamboo", 3 or 4 => "pine", _ => "oak" };
                int w = 64 + k % 32; d.Oval(x - 10, y + 26, 68, 22, C(0x12241e, 120)); d.Sprite(tree, x + 24, y + 51, w);
            }
            if (c.B.Relic())
            {
                string key = c.B switch { Block.Pillar => "court_frost_monolith_ruin", Block.Sword => "court_sword_tomb_ruin", _ => "court_jade_pavilion_ruin" };
                d.Oval(x - 24, y + 22, 96, 26, C(0x10282a, 150)); d.Sprite(key, x + 24, y + 45, c.B == Block.Ruin ? 124 : 94);
            }
        }

        FrameHouses();
        RigShips();
        d.Begin(old);
    }
    void Bot(int x, int y, int w, int flap)
    {
        int p = Math.Max(1, w / 16);
        void R(int a, int b, int m, int n, int rgb) => d.Fill(x + (a - 8) * p, y + (b - 8) * p, m * p, n * p, C(rgb));
        R(3, 4, 10, 9, 0x182f38); R(4, 3, 8, 11, 0x553e23); R(4, 4, 8, 8, 0xf0b252);
        R(4, 7, 8, 4, 0x213345); R(5, 8, 2, 2, 0x73fff5); R(9, 8, 2, 2, 0x73fff5);
        R(7, 1, 2, 3, 0x825338); R(6, 0, 4, 2, 0x6af1ec); R(6, 12, 4, 2, 0xffce6d);
        R(0, 5 + flap, 3, 4, 0x804532); R(13, 5 + flap, 3, 4, 0x804532);
        R(0, 5 + flap, 3, 2, 0xf8df8b); R(13, 5 + flap, 3, 2, 0xf8df8b);
    }
    static string? Symbol(Block b) => b switch
    {
        Block.Wall => "wood_fence",
        Block.Door => "town_banner",
        Block.Floor => "stone_floor",
        Block.Bridge => "bridge",
        Block.Bed => "med_bed",
        Block.Farm => "rice_4",
        Block.Altar => "spirit_pillar",
        Block.Lamp => "spirit_lamp",
        Block.Motor => "alchemy_stove",
        Block.Deck => "bridge",
        Block.Helm => "warning_bell",
        Block.Spike => "spike_trap",
        Block.Lightning => "i_flying_sword",
        Block.Heal => "i_bandage",
        Block.Fix => "i_wood",
        Block.Store => "storage_chest",
        Block.Table => "dining_table",
        Block.Tower => "arrow_turret",
        Block.Remove => "i_tool_axe",
        Block.Harvest => "i_tool_pick",
        _ => null
    };
    void Icon(Block b, int x, int y, int w)
    {
        if (b is Block.Motor or Block.Helm) Machinery(b, x, y, w);
        else if (b is Block.Basket or Block.Keg) d.Sprite(b == Block.Keg ? "ferment_barrel_0" : "street_prop_baskets", x, y, w);
        else if (b == Block.Bot) Bot(x, y - w / 2, w, 0);
        else if (Symbol(b) is string id) d.Sprite(id, x, y, w);
    }
}
