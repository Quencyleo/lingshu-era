namespace LingShu.Desktop;

sealed partial class View
{
    int helm = -1;
    HashSet<int> hull = [];
    readonly HashSet<int> masts = [], gangways = [], figureheads = [];

    // Anchors follow the connected deck, not a bounding rectangle. Only fit a sail above
    // an unobstructed edge so the rig cannot conceal a workshop or another vessel.
    void RigShips()
    {
        var v = world;
        masts.Clear(); gangways.Clear(); figureheads.Clear();
        var fitted = new HashSet<int>();
        foreach (int at in v.Find(Block.Helm))
        {
            if (fitted.Contains(at)) continue;
            var cells = v.Hull(at);
            if (cells.Count < 8) continue;
            fitted.UnionWith(cells);
            int prow = cells.Where(i => i % W < W - 1 && v.Tiles[i].B == Block.None &&
                !cells.Contains(i + 1) && v.Tiles[i + 1].B == Block.None && v.Tiles[i + 1].F != Base.Deck)
                .OrderByDescending(i => i % W).ThenBy(i => Math.Abs(i / W - at / W)).FirstOrDefault(-1);
            if (prow >= 0 && prow % W >= at % W) figureheads.Add(prow);
            int mast = cells.Where(i => i % W > 0 && i % W < W - 2 && i / W > 2 &&
                cells.Contains(i + 1) && v.Tiles[i].B == Block.None && v.Tiles[i + 1].B == Block.None &&
                !cells.Contains(i - W) && !cells.Contains(i - W + 1) && v.Tiles[i - 1].B is Block.None or Block.Wall &&
                Enumerable.Range(1, 3).All(y => Enumerable.Range(-1, 4).All(x =>
                    v.Tiles[i - W * y + x] is { B: Block.None, F: not Base.Deck })))
                .OrderBy(i => Math.Abs(i % W - at % W + 1) * 2 + Math.Abs(i / W - at / W + 2)).FirstOrDefault(-1);
            if (mast >= 0) masts.Add(mast);
            int gate = cells.Where(i => i / W < H - 1 && v.Pass(i) && !cells.Contains(i + W) &&
                v.Pass(i + W) && (!v.Away || v.Tiles[i + W].F == Base.Floor))
                .OrderByDescending(i => v.Tiles[i].B == Block.Door).ThenByDescending(i => i / W)
                .ThenBy(i => Math.Abs(i % W - at % W)).FirstOrDefault(-1);
            if (gate >= 0) gangways.Add(gate);
        }
    }
    public void DockView()
    {
        page = ""; tile = 50; cx = 22; cy = 14; selected = 2; tab = 4; roofs = false; Clear();
    }
    void SelectShip()
    {
        if (helm >= 0) { Clear(); return; }
        int anchor = CellAt(mouse.X, mouse.Y);
        if (anchor < 0) anchor = Pos(cx, cy);
        Clear(); roofs = false;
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
        bool fitting = helm < 0 && tool == Block.None && !roofs;
        bool tide = world.Away && world.Local == 0;
        int wet = (anim / 200 + u) % 3, depth = tile * 5 / 8;
        int rail = tile * 3 / 8;
        if (left) d.Draw("voyage_rim_aft", x - h - rail / 2, y - h, rail, tile);
        if (right) d.Draw("voyage_rim_stem", x + h - rail / 2, y - h, rail, tile);
        if (south)
        {
            bool a = left || FloorAt(u - 1, v + 1) == Base.Deck;
            bool b = right || FloorAt(u + 1, v + 1) == Base.Deck;
            string part = a && b ? "cap" : a ? "stern" : b ? "stem" : u % 2 == 0 ? "brace" : "porthole";
            bool blocked = v < H - 1 && world.Tiles[i + W].B != Block.None;
            if (blocked || !fitting) depth = tile / 5;
            int baseY = y + h - 3;
            if (fitting && !blocked)
                d.Oval(x - h + tile / 10, baseY + depth - tile / 5, tile, tile / 4, C(0x081e27, 122));
            d.Draw("voyage_bilge_" + part, x - h, baseY, tile, depth);
            if (fitting && !blocked && tide && v < H - 1 && world.Tiles[i + W].T == Terrain.Water)
                d.Draw("voyage_wake_" + wet, x - h, baseY + depth * 2 / 3, tile, tile * 13 / 32);
            if (fitting && !blocked && gangways.Contains(i))
                d.Sprite("voyage_gangway", x, baseY + tile * 4 / 5, tile);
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
        if (!fitting) return;
        if (left && south && world.Tiles[i].B == Block.Motor && v < H - 1 &&
            world.Tiles[i + W].B == Block.None && (u == 0 || world.Tiles[i - 1].B == Block.None))
        {
            int turn = world.Speed > 0 ? anim / 135 % 4 : 0;
            int px = x - h, py = y + tile;
            d.Sprite("voyage_paddle_" + turn, px, py, tile * 6 / 5);
            if (tide) d.Sprite("voyage_wake_" + wet, px, py + tile / 6, tile);
        }
        if (figureheads.Contains(i))
            d.Sprite("voyage_bow", x + h / 2, y + h, tile * 7 / 5);
        if (masts.Contains(i))
        {
            int w = world.Away ? tile * 5 / 2 : tile * 2;
            d.Sprite("voyage_sail", x + h, y + h - 1, w);
        }
    }
    void Machinery(Block b, int x, int y, int size)
    {
        int pulse = size >= 40 && world.Pace > 0 ? anim / 155 % 3 : 0;
        if (b == Block.Motor && size >= 40)
        {
            int l = size / 2;
            d.Glow(x - l, y - l, l + 8, C(0x72ece6, 135));
            for (int j = -1; j <= 1; j++)
            {
                int span = size / 6 + ((j + pulse + 3) % 3) * 4;
                d.Rule(x - l - span, y - l + j * 4, x - l + 6, y - l + j * 4, C(0x80e3e6, 156), 2);
            }
        }
        d.Sprite(b == Block.Helm ? "voyage_helm" : "voyage_motor_" + pulse, x, y, size);
    }
}
