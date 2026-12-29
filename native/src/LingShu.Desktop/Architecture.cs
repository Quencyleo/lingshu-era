namespace LingShu.Desktop;

sealed partial class View
{
    bool roofs;
    public bool RoofOverlay => roofs;
    bool Bound(int x, int y) => (uint)x < W && (uint)y < H && world.Tiles[Pos(x, y)].B.Boundary();
    Base FloorAt(int x, int y) => (uint)x < W && (uint)y < H ? world.Tiles[Pos(x, y)].F : Base.Earth;
    void FrameHouses()
    {
        var v = world; var timber = new Timber(d);
        // Follow actual floor edges and continue their planks up to the narrow wall footprint.
        // Corners are drawn in quarters so exterior grass never leaks into a paved room.
        for (int i = 0; i < W * H; i++)
        {
            if (!v.Tiles[i].B.Boundary() || v.Tiles[i].F != Base.Earth) continue;
            int x = i % W, y = i / W;
            for (int a = 0; a < 2; a++) for (int b = 0; b < 2; b++)
            {
                int dx = 2 * a - 1, dy = 2 * b - 1;
                Base f = FloorAt(x + dx, y);
                if (f == Base.Earth) f = FloorAt(x, y + dy);
                if (f == Base.Earth && Bound(x + dx, y) && Bound(x, y + dy)) f = FloorAt(x + dx, y + dy);
                if (f == Base.Earth) continue;
                var area = d.G.Save();
                d.G.SetClip(new Rectangle(48 * x + 24 * a, 48 * y + 24 * b, 24, 24), CombineMode.Intersect);
                timber.Boards(48 * x, 48 * y, v.MapSeed, f == Base.Deck);
                d.G.Restore(area);
            }
        }
        for (int i = 0; i < W * H; i++)
        {
            if (!v.Tiles[i].B.Boundary()) continue;
            int x = i % W, y = i / W, px = x * 48 + 24, py = y * 48 + 24;
            if (Bound(x, y + 1) || Bound(x, y - 1))
            {
                d.Fill(px - 14, py - 19, 40, 48, C(0x171619, 72));
                d.Fill(px + 14, py - 22, 6, 48, C(0x171619, 55));
            }
            if (Bound(x + 1, y) || Bound(x - 1, y))
            {
                d.Fill(px - 21, py - 10, 48, 39, C(0x171619, 83));
                d.Fill(px - 24, py + 21, 48, 4, C(0x171619, 60));
            }
        }
        for (int i = 0; i < W * H; i++)
        {
            var c = v.Tiles[i]; if (!c.B.Boundary()) continue;
            int x = i % W, y = i / W, px = x * 48 + 24, py = y * 48 + 24;
            if (c.B == Block.Door) timber.Door(px, py, VerticalDoor(i), false);
            else timber.Wall(px, py, Bound(x, y - 1), Bound(x + 1, y), Bound(x, y + 1), Bound(x - 1, y));
        }
    }
    bool VerticalDoor(int i)
    {
        int x = i % W, y = i / W;
        return (Bound(x, y - 1) || Bound(x, y + 1)) && !(Bound(x - 1, y) && Bound(x + 1, y));
    }
    void DoorInUse(int i, int x, int y)
    {
        var v = world;
        if (!v.People.Any(p => p.Trip == 0 && p.At == i) && !v.Bots.Any(b => b.At == i) && v.Trader?.At != i) return;
        var s = d.G.Save();
        d.G.TranslateTransform(x, y); d.G.ScaleTransform(tile / 48f, tile / 48f);
        new Timber(d).Door(0, 0, VerticalDoor(i), true);
        d.G.Restore(s);
    }
    void ToggleRoof()
    {
        if (helm >= 0) Clear(); Level(); roofs = !roofs;
        if (!roofs && tool.IsRoofOrder()) Clear();
    }
    static readonly Rectangle roofBox = new(14, Top + 51, 322, 96);
    void RoofControls()
    {
        if (!roofs) return;
        int x = roofBox.Left, y = roofBox.Top;
        d.Fill(x, y, 322, 96, C(0x0a1c21, 242)); d.Frame(x, y, 322, 96, Line);
        d.Text("屋顶", x + 11, y + 5, 58, 28, 16, Gold, 0, true);
        d.Text("青：有顶", x + 65, y + 6, 87, 26, 14, Mint);
        d.Text("橙：露天", x + 153, y + 6, 92, 26, 14, Red);
        Button(x + 257, y + 6, 55, 22, "收起", ToggleRoof, false, "R 退出覆盖视图", 13);
        Block[] choices = [Block.Roof, Block.Skylight, Block.AutoRoof];
        for (int k = 0; k < 3; k++)
        {
            Block b = choices[k];
            Button(x + 10 + k * 102, y + 35, 97, 30, Book.Plans[b].Name, () =>
            {
                hand = -1; tool = tool == b ? Block.None : b;
            }, tool == b, Book.Plans[b].Hint, 14);
        }
        d.Text(tool.IsRoofOrder() ? "右键拖绘区域，Esc 收起工具" : "选择区域规则  ·  R 返回经营", x + 10, y + 65, 301, 28, 13, Dim);
    }
    void RoofLayer()
    {
        if (!roofs) return;
        var v = world; int h = tile / 2;
        for (int i = 0; i < W * H; i++)
        {
            bool covered = v.Covered[i];
            if (v.Rooms[i] < 0 || (!covered && v.Rooms[i] == 0 && v.Tiles[i].Roof == Ceiling.Auto)) continue;
            int x = X(i) - h, y = Y(i) - h;
            if (x >= Edge || y >= Bottom || x + tile < 0 || y + tile < Top) continue;
            Color c = covered ? Mint : Red;
            d.Fill(x, y, tile, tile, covered ? C(0x2ee2b0, 78) : C(0xff8849, 72));
            d.Frame(x, y, tile + 1, tile + 1, Color.FromArgb(88, c));
            if (!covered)
            {
                d.Rule(x + 4, y + tile - 5, x + tile - 5, y + 4, Color.FromArgb(180, c), 2);
                if (v.Tiles[i].Roof == Ceiling.Covered) d.Rule(x + 4, y + 4, x + tile - 5, y + tile - 5, Red, 2);
            }
            else if (v.Tiles[i].Roof == Ceiling.Covered)
            {
                d.Fill(x + 3, y + 3, 6, 6, Mint);
            }
            if (i % W == 0 || v.Covered[i - 1] != covered) d.Fill(x, y, 2, tile, c);
            if (i % W == W - 1 || v.Covered[i + 1] != covered) d.Fill(x + tile - 2, y, 2, tile, c);
            if (i < W || v.Covered[i - W] != covered) d.Fill(x, y, tile, 2, c);
            if (i >= W * (H - 1) || v.Covered[i + W] != covered) d.Fill(x, y + tile - 2, tile, 2, c);
        }
    }
}
