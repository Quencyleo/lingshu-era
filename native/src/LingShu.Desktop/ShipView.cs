namespace LingShu.Desktop;

sealed partial class View
{
    int helm = -1;
    HashSet<int> hull = [];
    public void DockView()
    {
        Level(); page = ""; tile = 50; cx = 22; cy = 14; selected = 2; tab = 4; roofs = false; Clear();
    }
    void SelectShip()
    {
        if (helm >= 0) { Clear(); return; }
        int anchor = CellAt(mouse.X, mouse.Y);
        if (anchor < 0) anchor = Pos(cx, cy);
        Level(); Clear(); roofs = false;
        helm = world.Find(Block.Helm).OrderBy(i => Dist(i, anchor)).FirstOrDefault(-1);
        if (helm < 0) { Show("先在舟板上放置船舵。"); return; }
        hull = world.Hull(helm);
        Show("右键指定船舵的新落点 · Esc 取消");
    }
    void Moor(int to)
    {
        hull = world.Hull(helm);
        string reason = world.CheckMove(hull, helm, to);
        if (reason != "") { Show(reason); return; }
        send(new(Op.Moor, helm, to)); Clear();
    }
    void Berth(int hover)
    {
        if (helm < 0) return;
        if (world.Tiles[helm].B != Block.Helm) { Clear(); return; }
        int h = tile / 2;
        foreach (int i in hull) d.Frame(X(i) - h, Y(i) - h, tile, tile, C(0xffd986, 160));
        if (hover < 0) return;
        string reason = world.CheckMove(hull, helm, hover);
        foreach (int i in hull)
        {
            int p = world.Destination(i, helm, hover); if (p < 0) continue;
            int x = X(p), y = Y(p);
            Color color = world.FreeBerth(p, hull) ? Mint : Red;
            d.Fill(x - h + 1, y - h + 1, tile - 2, tile - 2, Color.FromArgb(98, color));
            if (world.Tiles[i].B.Boundary()) d.Frame(x - h + 2, y - h + 2, tile - 4, tile - 4, color, 2);
        }
        Tag(Math.Clamp(X(hover), 165, Edge - 165), Math.Max(Top + 35, Y(hover) - h - 32),
            reason == "" ? $"右键移泊 · {hull.Count} 格 · 1 灵石" : reason, reason == "" ? Gold : Red);
    }
    void Rim(int i, int x, int y)
    {
        int u = i % W, v = i / W, h = tile / 2;
        bool left = FloorAt(u - 1, v) != Base.Deck, right = FloorAt(u + 1, v) != Base.Deck;
        bool north = FloorAt(u, v - 1) != Base.Deck, south = FloorAt(u, v + 1) != Base.Deck;
        if (right) d.Fill(x + h, y - h + 6, tile / 7, tile - 6, C(0x10202a, 100));
        if (south)
        {
            d.Fill(x - h, y + h, tile, 6, C(0x32212c));
            d.Fill(x - h + 2, y + h, tile - 3, 3, C(0x855035));
            d.Fill(x - h + 2, y + h + 5, tile, tile / 5, C(0x071818, 113));
        }
        if (north || south)
        {
            int l = north ? y - h + 5 : y + h - 6;
            d.Fill(x - h + 5, l - 1, tile - 10, 2, C(0xdbc078));
            d.Fill(x - 4, l - 2, 8, 4, C(0x285257)); d.Fill(x - 2, l - 1, 4, 2, Mint);
        }
        if (right && (north || south))
        {
            int direction = north ? 1 : -1;
            int origin = north ? y - h : y + h;
            for (int n = 0; n < h; n += 2)
            {
                int k = n * 2 / 3;
                d.Fill(x + h - k - 7, origin + n * direction, k + 7, 2, C(0x303c42));
                d.Fill(x + h - k - 7, origin + n * direction, 3, 2, Gold);
                if (k > 5) d.Fill(x + h - k - 4, origin + n * direction, 3, 2, C(0x72c3aa));
            }
        }
        if (left && world.Tiles[i].B == Block.Motor) d.Glow(x - h, y, h + 4, C(0x75f8e4, 106));
    }
    void Machinery(Block b, int x, int y, int size)
    {
        var m = d.G.Save(); d.G.TranslateTransform(x - size / 2, y - size); d.G.ScaleTransform(size / 48f, size / 48f);
        void R(int a, int c, int w, int h, int rgb) => d.Fill(a, c, w, h, C(rgb));
        const int ink = 0x212532, gold = 0xe6a346, jade = 0x428489;
        R(4, 6, 40, 38, ink); R(6, 7, 36, 34, 0x374d59); R(7, 7, 33, 2, 0x739295);
        R(7, 12, 34, 25, 0x202d38);
        if (b == Block.Motor)
        {
            if (size >= 40)
            {
                int pulse = world.Pace > 0 ? anim / 90 % 3 : 0;
                d.Glow(-5, 24, 24, C(0x6af7e0, 150));
                R(-6 - pulse * 3, 18, 17 + pulse * 3, 11, 0x247b96); R(-3 - pulse * 2, 21, 14 + pulse * 2, 6, 0x78f7e3);
            }
            R(0, 12, 15, 24, ink); R(1, 14, 13, 20, jade); R(1, 20, 14, 8, 0x88e6d9);
            R(11, 7, 23, 34, 0x263a46); R(13, 9, 19, 30, jade);
            for (int k = 0; k < 3; k++)
            {
                R(9 + 9 * k, 7, 4, 34, 0x7f4525); R(9 + 9 * k, 8, 3, 30, gold); R(9 + 9 * k, 10, 3, 4, 0xffdb84);
            }
            R(31, 13, 11, 23, ink); R(33, 16, 7, 16, 0x41837d); R(35, 17, 3, 12, 0x84ffe1);
        }
        else
        {
            d.Oval(8, 8, 32, 32, C(0x244c58)); d.G.DrawEllipse(d.Pen(C(gold), 3), 9, 9, 30, 30);
            for (int k = 0; k < 8; k++)
            {
                double a = Math.PI * k / 4;
                int px = 24 + (int)Math.Round(19 * Math.Cos(a)), py = 24 + (int)Math.Round(19 * Math.Sin(a));
                d.Rule(24, 24, px, py, C(gold), 2); R(px - 2, py - 2, 4, 4, 0xffdd90);
            }
            for (int k = -8; k <= 8; k++)
            {
                int n = 8 - Math.Abs(k); R(24 - n, 24 + k, 2 * n + 1, 1, ink);
                if (n >= 3) R(26 - n, 24 + k, 2 * n - 3, 1, k < 0 ? 0xadfff3 : 0x56c4bc);
            }
        }
        d.G.Restore(m);
    }
}
