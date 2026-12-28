namespace LingShu.Desktop;

sealed partial class View
{
    sealed record Shell(int Left, int Top, int Wide, int High, int Interior, Bitmap Art, bool Brewery, int Entry);
    readonly List<Shell> roofs = [];
    bool cutaway;
    bool[] underneath = new bool[W * H];
    public bool Cutaway => cutaway;
    public int RoofCount => roofs.Count;
    public int VisibleRoofs { get; private set; }
    bool Bound(int x, int y) => (uint)x < W && (uint)y < H && world.Tiles[Pos(x, y)].B.Boundary();
    void ClearRoofs()
    {
        foreach (var r in roofs) r.Art.Dispose();
        roofs.Clear();
    }
    void FrameHouses()
    {
        ClearRoofs();
        var v = world; var a = new Timber(d);
        // Work in runs, not repeated square wall stamps. North: tall back wall. South: low section.
        for (int i = 0; i < W * H; i++)
        {
            int x = i % W, y = i / W;
            if (!Bound(x, y)) continue;
            int px = x * 48, py = y * 48;
            if (Bound(x + 1, y) || Bound(x - 1, y))
            {
                d.Fill(px + 3, py + 32, 50, 20, C(0x21201d, 80));
                d.Fill(px, py + 37, 48, 9, C(0x221017, 85));
            }
            if (Bound(x, y + 1) || Bound(x, y - 1))
            {
                bool roomOnLeft = x > 0 && (v.Tiles[i - 1].F == Base.Floor || v.Rooms[i - 1] > 0);
                bool roomOnRight = x < W - 1 && (v.Tiles[i + 1].F == Base.Floor || v.Rooms[i + 1] > 0);
                if (roomOnLeft) a.Boards(px, py, v.MapSeed);
                else if (roomOnRight) a.Boards(px, py, v.MapSeed);
                if (roomOnLeft) d.Fill(px + 24, py, 24, 48, C(0x202b25, 190));
                if (roomOnRight) d.Fill(px, py, 24, 48, C(0x202b25, 190));
            }
        }
        for (int x = 0; x < W; x++) for (int y = 0; y < H; y++)
        {
            if (!Bound(x, y) || Bound(x, y - 1) || !Bound(x, y + 1)) continue;
            int last = y; while (Bound(x, last + 1)) last++;
            a.Upright(x * 48 + 24, y * 48 + 10, last * 48 + 36);
        }
        for (int y = 0; y < H; y++) for (int x = 0; x < W; x++)
        {
            if (!Bound(x, y) || Bound(x - 1, y)) continue;
            int last = x; while (Bound(last + 1, y)) last++;
            int n = last - x + 1, px = x * 48, py = y * 48;
            bool top = false, south = false;
            for (int u = x; u <= last; u++)
            {
                if (Bound(u, y + 1) || y < H - 1 && v.Rooms[Pos(u, y + 1)] > 0) top = true;
                if (Bound(u, y - 1) || y > 0 && v.Rooms[Pos(u, y - 1)] > 0) south = true;
            }
            bool Door(int k) => v.Tiles[Pos(x + k, y)].B == Block.Door;
            if (n == 1 && (south || top) && !Door(0)) continue;
            if (south && !top)
            {
                for (int k = 0; k < n; k++)
                {
                    int off = px + 48 * k;
                    if (v.Rooms[Pos(x + k, y - 1)] > 0) a.Boards(off, py, v.MapSeed);
                    if (Door(k)) { a.Facade(off, py + 39, 1, 42, _ => true, true); continue; }
                    int end = k; while (end < n - 1 && !Door(end + 1)) end++;
                    int l = k == 0 && Bound(x, y - 1) ? 14 : 0, r = end == n - 1 && Bound(last, y - 1) ? 14 : 0;
                    a.Rail(off + l, py + 39, (end - k + 1) * 48 - l - r);
                    k = end;
                }
            }
            else if (n >= 2)
            {
                a.Facade(px + 1, py + 39, n, 55, Door, true);
                a.Roof(px - 8, py - 49, n * 48 + 16, 28, true);
                if (n >= 3) { a.Lantern(px + 7, py - 14); a.Lantern(px + n * 48 - 5, py - 14); }
            }
            else
            {
                a.Facade(px, py + 39, 1, 48, Door, true);
                a.Roof(px - 3, py - 24, 54, 12, true);
            }
        }
        // Use the same connected interior ids as production. No roof over an open gap, cave,
        // irregular courtyard or natural rock. The frame remains visible for those cases.
        foreach (var group in Enumerable.Range(0, W * H).Where(i => v.Rooms[i] > 0).GroupBy(i => v.Rooms[i]))
        {
            int x = group.Min(i => i % W) - 1, y = group.Min(i => i / W) - 1;
            int x2 = group.Max(i => i % W) + 1, y2 = group.Max(i => i / W) + 1;
            int nx = x2 - x + 1, ny = y2 - y + 1;
            if (group.Count() != (nx - 2) * (ny - 2) || nx < 3 || ny < 3) continue;
            bool sealedFrame = true;
            for (int u = x; u <= x2; u++) sealedFrame &= Bound(u, y) && Bound(u, y2);
            for (int b = y; b <= y2; b++) sealedFrame &= Bound(x, b) && Bound(x2, b);
            if (!sealedFrame) continue;
            bool brewery = group.Any(i => v.Tiles[i].B == Block.Keg);
            bool bedroom = group.Any(i => v.Tiles[i].B == Block.Bed);
            int width = nx * 48, depth = ny * 48;
            var roof = new Bitmap(width + 64, depth + 96, PixelFormat.Format32bppPArgb);
            var old = d.G;
            using var g = Graphics.FromImage(roof);
            d.Begin(g);
            const int left = 32, up = 64;
            g.Clear(Color.Transparent);
            bool Door(int k) => v.Tiles[Pos(x + k, y2)].B == Block.Door;
            int entry = Enumerable.Range(0, nx).FirstOrDefault(Door, -1);
            int front = depth + up - 9;
            // A restored patch of ground hides the tall cutaway wall behind the exterior.
            var patch = new Rectangle(x * 48 - left, y * 48 - up, width + 64, depth + 96);
            if (baseGround != null) g.DrawImage(baseGround, new Rectangle(0, 0, patch.Width, patch.Height), patch, GraphicsUnit.Pixel);
            d.Fill(left + 5, up + 73, width + 10, depth - 66, C(0x12201a, 100));
            d.Fill(left + 1, up + 73, width + 4, depth - 71, C(0x100f10, 105));
            d.Fill(left + 6, up + 73, width - 12, depth - 101, C(0x532424));
            a.Facade(left, front, nx, 83, Door);
            a.Roof(left - 12, up - 14, width + 24, depth - 85);
            if (nx >= 3 && entry >= 0)
            {
                int mid = left + entry * 48 + 24;
                a.Sign(mid, front - 84, brewery ? "酒坊" : bedroom ? "云舍" : "山居");
                if (brewery && nx >= 4)
                {
                    int side = entry > 1 ? left + 46 : left + width - 46;
                    a.WineFlag(side, front - 69);
                    d.Sprite("ferment_barrel_0", side + 10, front + 4, 33);
                    d.Sprite("ferment_barrel_1", side - 11, front + 6, 27);
                }
                d.Sprite("berry_bush", left + 3, front + 9, 32);
                d.Sprite("herb", left + width - 4, front + 8, 29);
            }
            else if (nx >= 3)
            {
                a.Lantern(left + 14, front - 73); a.Lantern(left + width - 14, front - 73);
            }
            d.Begin(old);
            roofs.Add(new(x, y, nx, ny, group.Key, roof, brewery, entry));
        }
    }
    void RoofLayer(int hover, int night)
    {
        VisibleRoofs = 0;
        Array.Clear(underneath);
        if (cutaway || hand >= 0 || tool != Block.None) return;
        foreach (var r in roofs)
        {
            int i = Pos(r.Left, r.Top);
            int x = X(i) - tile / 2, y = Y(i) - tile / 2, w = r.Wide * tile, h = r.High * tile;
            if (x + w < -tile || y + h < Top - tile || x >= Edge + tile || y >= Bottom + tile) continue;
            if (hover >= 0 && mouse.X >= x - 12 && mouse.X <= x + w + 12 && mouse.Y >= y - tile && mouse.Y <= y + h + 7) continue;
            if (world.Foes.Any(e => world.Rooms[e.At] == r.Interior)) continue;
            for (int u = r.Left; u < r.Left + r.Wide; u++)
                for (int b = r.Top; b < r.Top + r.High; b++) underneath[Pos(u, b)] = true;
            VisibleRoofs++;
            int pad = tile * 32 / 48, topPad = tile * 64 / 48;
            d.G.DrawImage(r.Art, x - pad, y - topPad, w + pad * 2, h + topPad + pad);
            if (night > 0 && r.Entry >= 0)
            {
                int mid = x + tile * r.Entry + tile / 2;
                d.Glow(mid - tile, y + h - tile * 3 / 2, tile, C(0xff9f39, 113));
                d.Glow(mid + tile, y + h - tile * 3 / 2, tile, C(0xff9f39, 113));
            }
        }
    }
}
