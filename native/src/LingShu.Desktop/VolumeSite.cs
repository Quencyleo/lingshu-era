namespace LingShu.Desktop;

sealed partial class Volume
{
    const int Beam = 0x672c24, Post = 0xb24526, GoldTrim = 0xf1ad48, Slate = 0x314554, Jade = 0x2a716f;
    int Rand(int x, int y) => Atlas.Hash(x, y, 1241);
    void Tree(int x, int y, bool cherry)
    {
        Box(x - 1, y - 2, 0, 4, 4, 20, 0x613823);
        for (int k = 0; k < 13; k++)
        {
            int q = Rand(k + x, y), a = x - 7 + q % 15, b = y - 6 + q / 31 % 13;
            int h = 13 + q / 83 % 9 - (Math.Abs(x - a) + Math.Abs(y - b)) / 4;
            Box(Math.Min(x, a), Math.Min(y, b), h - 2, 2 + Math.Abs(x - a), 2 + Math.Abs(y - b), 2, 0x703822);
            Box(a - 5, b - 5, h, 10, 11, 6, cherry ? 0xb34b61 : 0x386440);
            Box(a - 4, b - 4, h + 4, 9, 10, 5, cherry ? 0xe4757c : 0x589050);
            Box(a - 3, b - 3, h + 8, 7, 7, 3, cherry ? 0xffb4a0 : 0x95ba52);
        }
    }
    void Barrel3(int x, int y)
    {
        Box(x - 4, y - 4, 1, 9, 9, 11, 0xa7602d);
        for (int k = 0; k < 9; k += 3)
        {
            Box(x - 4 + k, y - 4, 2, 1, 9, 9, 0xcf873b);
            Box(x - 4, y - 4 + k, 2, 9, 1, 9, 0xd99143);
        }
        foreach (int z in new[] { 2, 9 })
        {
            Box(x - 5, y - 4, z, 11, 9, 1, Slate); Box(x - 4, y - 5, z, 9, 11, 1, Slate);
        }
        Box(x - 3, y - 3, 12, 7, 7, 1, 0xd99443); Box(x - 1, y + 4, 5, 3, 1, 3, 0xbc2e1c); Box(x, y + 5, 6, 1, 1, 1, 0xffd674);
        Box(x + 2, y + 2, 13, 1, 1, 1, Beam);
    }
    void Supply(int x, int y, bool basket)
    {
        Box(x - 5, y - 4, 1, 10, 8, 7, 0xb87433);
        if (basket)
        {
            for (int z = 2; z < 9; z += 2) Box(x - 5, y - 4, z, 10, 8, 1, 0xd69742);
            Box(x - 3, y - 2, 9, 3, 4, 3, 0xa43328); Box(x + 1, y - 2, 9, 3, 4, 3, 0x327753);
        }
        else
        {
            Box(x - 5, y - 4, 7, 10, 8, 2, Beam); Box(x - 4, y - 4, 9, 8, 8, 1, GoldTrim);
            for (int t = -4; t <= 4; t += 7) Box(x + t, y - 4, 2, 1, 8, 8, Slate);
            Box(x - 1, y + 4, 5, 2, 1, 3, GoldTrim);
        }
    }
    void AxisWall(int x, int y, bool across, bool door, bool low)
    {
        void B(int u, int v, int z, int w, int l, int h, int color)
        {
            if (across) Box(x + u, y + v, z, w, l, h, color); else Box(x + v, y + u, z, l, w, h, color);
        }
        B(-7, -2, 0, 14, 5, 3, 0x807c74);
        B(-7, -2, 2, 14, 5, 1, 0xbab69d);
        if (low)
        {
            if (door) { B(-5, -2, 1, 10, 5, 3, 0); B(-5, -2, 1, 10, 5, 1, 0xa87749); }
            else { B(-7, -1, 3, 14, 3, 2, Beam); B(-7, -2, 5, 14, 4, 1, Post); }
            return;
        }
        B(-7, -1, 3, 14, 3, 21, door ? Post : 0xe8c68d);
        B(-7, -2, 20, 14, 5, 4, Beam); B(-7, -2, 22, 14, 5, 1, GoldTrim);
        for (int k = -7; k <= 7; k += 14)
        {
            B(k - 1, -2, 2, 3, 5, 21, Beam); B(k, -2, 3, 1, 5, 18, Post);
            B(k - 1, -2, 4, 3, 5, 1, GoldTrim); B(k - 1, -2, 19, 3, 5, 1, GoldTrim);
        }
        if (door)
        {
            B(-5, -2, 2, 10, 5, 18, 0x812723);
            B(-4, -2, 3, 8, 5, 15, 0xbc4028); B(0, -2, 2, 1, 5, 18, Beam);
            for (int k = -3; k < 4; k += 5) B(k, -2, 10, 2, 6, 2, 0xffbf58);
            B(-6, -2, 1, 12, 8, 1, 0xaaa593); B(-6, 6, 0, 12, 3, 1, 0xa29e86);
            for (int k = -7; k <= 7; k += 14)
            {
                B(k, 3, 18, 1, 3, 5, Beam); B(k - 1, 4, 14, 3, 4, 5, 0xe53820);
                B(k - 1, 5, 15, 3, 3, 3, 0xff8122); B(k, 5, 12, 1, 1, 2, GoldTrim);
            }
        }
        else
        {
            B(-5, -2, 4, 10, 5, 4, 0x8b3921);
            B(-5, -2, 8, 10, 5, 1, Beam);
            B(-5, -1, 9, 10, 3, 9, 0xffc768);
            for (int k = -5; k <= 5; k += 3) B(k, -2, 9, 1, 5, 10, 0x79331b);
            for (int z = 9; z <= 18; z += 4) B(-5, -2, z, 10, 5, 1, 0x80391f);
        }
    }
    void Hip(int x, int y, int w, int h)
    {
        int rise = 0;
        for (int j = 0; j < h; j++)
        {
            int a = Math.Min(j, h - 1 - j);
            int z = 25 + (int)(a * .38 + a * a * .006);
            rise = Math.Max(rise, z);
            int inset = a * 2 / 5;
            for (int k = 0; k < inset; k++)
            {
                int level = 25 + (int)((z - 25) * Math.Pow(k / (double)inset, 1.25));
                int color = k == 0 ? GoldTrim : j % 3 == 0 ? 0x3c8481 : k % 2 == 0 ? 0x286276 : 0x225369;
                foreach (int u in new[] { x + k, x + w - k - 1 })
                {
                    Box(u, y + j, 22, 1, 1, level - 22, 0x193d4e);
                    Box(u, y + j, level, 1, 1, j % 3 == 0 ? 2 : 1, color);
                }
            }
            for (int i = inset; i < w - inset; i++)
            {
                int edge = Math.Min(i, w - 1 - i) - inset;
                int b = z + (edge < 8 ? (8 - edge) * (8 - edge) / 15 : 0);
                Box(x + i, y + j, b - 3, 1, 1, 3, edge < 2 ? GoldTrim : 0x173b47);
                int color = edge < 2 ? 0xdda74f : i % 3 == 1 ? 0x41918b : a % 5 == 0 ? 0x285869 : 0x276978;
                Box(x + i, y + j, b, 1, 1, (i % 3 == 1 || edge == 0) ? 2 : 1, color);
                if (a == 0) Box(x + i, y + j, b - 2, 1, 1, 1, 0xe1a349);
            }
        }
        int mid = y + h / 2;
        Box(x + h / 6, mid - 2, rise + 1, w - h / 3, 4, 3, 0x163444);
        Box(x + h / 6, mid - 1, rise + 4, w - h / 3, 2, 1, 0x73a898);
        for (int s = 0; s < 2; s++)
        {
            int u = x + (s == 0 ? h / 6 - 1 : w - h / 6 - 2);
            for (int k = 0; k < 4; k++) Box(u + (s == 0 ? -k : k), mid - 2, rise + 2 + k, 3, 4, 2, GoldTrim);
        }
        Box(x + w / 2 - 2, mid - 2, rise + 4, 4, 4, 2, GoldTrim);
        Box(x + w / 2 - 1, mid - 1, rise + 6, 2, 2, 2, 0x76ead2);
    }
    public Volume(Valley v, int anchor, bool section, int yaw)
    {
        int ox = anchor % W - 4, oy = anchor / W - 3;
        int Id(int x, int y) => x + ox < 0 || x + ox >= W || y + oy < 0 || y + oy >= H ? -1 : Pos(x + ox, y + oy);
        bool Wall(int x, int y) => Id(x, y) >= 0 && v.Tiles[Id(x, y)].B.Boundary();
        for (int a = 0; a < 9; a++) for (int b = 0; b < 8; b++)
        {
            int i = Id(a, b); if (i < 0) continue;
            int x = a * 14, y = b * 14;
            var t = v.Tiles[i]; bool path = (i / W == 15 || i % W == 21 && i / W > 10 && i / W < 19);
            for (int u = 0; u < 14; u += 2) for (int j = 0; j < 14; j += 2)
            {
                int k = Rand(x + u, y + j), bottom = -10 + k % 3;
                Box(x + u, y + j, bottom, 2, 2, -bottom - 3, Shade(0x655346, .8f + k % 6 * .06f));
                int ground = t.T == Terrain.Water ? 0x348997 : path ? 0x9b9b85 : 0x78a250;
                Box(x + u, y + j, -3, 2, 2, 3, Shade(ground, .9f + k % 7 * .03f));
                if (!path && t.T == Terrain.Grass && t.B == Block.None && t.F == Base.Earth && k % 11 == 1)
                {
                    Box(x + u, y + j, 0, 1, 1, 1 + k % 3, 0x6a913c);
                    if (k % 4 == 0) Box(x + u, y + j, 1 + k % 3, 1, 1, 1, k % 5 != 0 ? 0xf6c65a : 0xf9ede2);
                }
            }
            if (t.F != Base.Earth || t.B.Boundary())
            {
                for (int j = 0; j < 14; j += 2) Box(x, y + j, 0, 14, 2, 1, Shade(0xbe854e, 1 - .035f * (j % 5)));
            }
            switch (t.T)
            {
                case Terrain.Tree: Tree(x + 7, y + 7, Rand(i, 2) % 3 == 0); break;
                case Terrain.Ore: case Terrain.Rock: Box(x, y, 0, 14, 14, 10, 0x757e79); Box(x + 2, y + 2, 10, 9, 10, 4, 0x89948a); break;
                case Terrain.Herb: Box(x + 4, y + 3, 0, 4, 7, 4, 0x68ba6d); Box(x + 5, y + 6, 4, 2, 2, 2, GoldTrim); break;
            }
            switch (t.B)
            {
                case Block.Keg: Barrel3(x + 7, y + 7); break;
                case Block.Basket: case Block.Store: Supply(x + 7, y + 7, t.B == Block.Basket); break;
                case Block.Farm: Box(x, y, 0, 14, 14, 1, 0x7c4e2e); for (int k = 2; k < 14; k += 4) Box(x + k, y + 1, 1, 1, 12, 4, 0xc4b845); break;
            }
        }
        // Extrude the real timber grid, with a low front edge only in cutaway view.
        var angle = yaw * Math.PI / 180;
        for (int a = 0; a < 9; a++) for (int b = 0; b < 8; b++)
        {
            if (!Wall(a, b)) continue; bool door = v.Tiles[Id(a, b)].B == Block.Door;
            bool across = Wall(a + 1, b) || Wall(a - 1, b);
            bool along = Wall(a, b - 1) || Wall(a, b + 1);
            bool lowX = section && (a - 4) * Math.Sin(angle) > 0;
            bool lowY = section && (b - 3) * Math.Cos(angle) > 0;
            if (across || !along) AxisWall(a * 14 + 7, b * 14 + 7, true, door, lowY);
            if (along && !door) AxisWall(a * 14 + 7, b * 14 + 7, false, false, lowX);
        }
        var cells = Enumerable.Range(0, W * H).Where(j => v.Rooms[anchor] > 0 && v.Rooms[j] == v.Rooms[anchor]).ToList();
        if (!section && cells.Count > 0)
        {
            int l = cells.Min(i => i % W) - ox - 1, r = cells.Max(i => i % W) - ox + 1;
            int top = cells.Min(i => i / W) - oy - 1, bottom = cells.Max(i => i / W) - oy + 1;
            bool ok = cells.All(i => v.Covered[i]) && l >= 0 && r < 9 && top >= 0 && bottom < 8 && cells.Count == (r - l - 1) * (bottom - top - 1);
            for (int k = l; k <= r; k++) ok &= Wall(k, top) && Wall(k, bottom);
            for (int k = top; k <= bottom; k++) ok &= Wall(l, k) && Wall(r, k);
            if (ok)
            {
                Hip(l * 14 - 3, top * 14 - 2, (r - l + 1) * 14 + 6, (bottom - top + 1) * 14 + 4);
                int sy = bottom * 14 + 7;
                for (int u = l; u <= r; u++)
                {
                    if (v.Tiles[Id(u, bottom)].B != Block.Door) continue;
                    int door = u * 14 + 7;
                    Box(door - 6, sy + 4, 19, 12, 1, 5, 0x7c4b20);
                    Box(door - 5, sy + 5, 20, 10, 1, 3, 0x122c31);
                    for (int n = 0; n < 3; n++) Box(door - 3 + 3 * n, sy + 6, 21, 1, 1, 1, 0xffd46e);
                    for (int j = 0; j < 3; j++) Box(door - 5 + j % 2, sy + 7 + j * 4, 0, 10, 3, 1, 0xb9ad91);
                }
                if (r - l >= 4)
                {
                    int tag = l * 14 + 18;
                    Box(tag - 5, sy + 3, 21, 11, 3, 1, 0x72341f);
                    Box(tag - 3, sy + 5, 8, 7, 1, 13, 0xd32b1d);
                    Box(tag - 3, sy + 6, 9, 7, 1, 1, 0xf3af49);
                    for (int k = -2; k <= 2; k++) Box(tag - 2 + Math.Abs(k), sy + 6, 15 + k, 5 - 2 * Math.Abs(k), 1, 1, 0xffe2a0);
                    Box(tag, sy + 6, 15, 1, 1, 1, 0x882d21);
                    for (int j = 0; j < 2; j++)
                    {
                        int bx = tag + j * 6 - 3, by = sy + 6 + j * 2;
                        Box(bx - 2, by - 2, 1, 5, 5, 5, 0xa95c29);
                        Box(bx - 2, by - 2, 5, 5, 5, 1, 0x472d25);
                        Box(bx - 1, by - 1, 6, 3, 3, 1, 0xdc9f55);
                    }
                }
                foreach (int bx in new[] { l * 14 + 4, r * 14 + 10 })
                {
                    for (int k = -3; k < 4; k++)
                    {
                        int height = 2 + Rand(bx, k) % 4;
                        Box(bx + k, sy + 6 + k % 3, 0, 3, 4, height, 0x457441);
                        Box(bx + k, sy + 7 + k % 3, height, 2, 2, 1, k % 3 == 0 ? 0xe96c42 : 0x89ac47);
                    }
                }
            }
        }
    }
}
