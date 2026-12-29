namespace LingShu.Desktop;

sealed partial class View
{
    readonly Globe globe = new();
    readonly int[] capitals = new int[3];
    readonly int[] spots = new int[5];
    static readonly string[] places = ["长江", "黄河", "青藏高原", "尼罗河", "亚马孙河"];
    internal int LandingSite => chosen;
    internal double CameraEast => globe.East;
    bool flat, turning;
    int rememberedSeed;
    Point? grab;
    double startEast, startNorth;
    static readonly Rectangle paper = new(68, 164, 884, 546);

    void SwitchWorld(Atlas a)
    {
        atlas = a;
        if (!a.IsEarth) rememberedSeed = a.Seed;
        chosen = a.Pick(Biome.River);
        for (int k = 0; k < 3; k++) capitals[k] = a.Pick(Biome.Plain, k);
        if (a.IsEarth)
        {
            spots[0] = chosen;
            spots[1] = a.Near(Biome.River, 113.7, 34.8);
            spots[2] = a.Near(Biome.Mountain, 88, 33);
            spots[3] = a.Near(Biome.River, 31, 28);
            spots[4] = a.Near(Biome.River, -60, -3);
            globe.Look(102, 26);
        }
        else globe.Look(a.Longitude(chosen), a.Latitude(chosen));
        grab = null;
    }

    void CenterOn(int i)
    {
        if (atlas == null || i < 0 || i >= atlas.Cells.Length || atlas.Cells[i].Kind == Biome.Sea) return;
        chosen = i;
        globe.Look(atlas.Longitude(i), atlas.Latitude(i), globe.Scale);
    }

    void Magnify(int direction)
    {
        if (atlas == null || flat || chosen < 0) return;
        globe.Look(globe.East, globe.North, globe.Scale * (direction > 0 ? Math.Sqrt(2) : 1 / Math.Sqrt(2)));
    }

    void PickSite(int i)
    {
        if (atlas == null || i < 0) return;
        if (atlas.Cells[i].Kind == Biome.Sea) { Show("这里是水域，请选择陆地或河谷"); return; }
        chosen = i;
        if (flat || globe.Project(atlas, i) == null) CenterOn(i);
    }

    public bool BeginTurn(Point p)
    {
        if (!IsLanding || flat || atlas == null || !Globe.Inside(p)) return false;
        grab = p; turning = false; startEast = globe.East; startNorth = globe.North;
        return true;
    }

    public bool Turning(Point p)
    {
        if (grab is not Point from || !IsLanding) return false;
        mouse = p;
        int dx = p.X - from.X, dy = p.Y - from.Y;
        if (!turning && dx * dx + dy * dy < 25) return true;
        turning = true;
        globe.Look(startEast - dx * .32 / globe.Scale, startNorth + dy * .29 / globe.Scale, globe.Scale);
        return true;
    }

    public void EndTurn(Point p)
    {
        if (grab == null) return;
        Turning(p); grab = null;
        if (!turning && atlas != null && IsLanding) PickSite(globe.Pick(atlas, p));
        turning = false;
    }

    bool ChartKey(Keys key)
    {
        if (flat || atlas == null) return false;
        switch (key)
        {
            case Keys.Left: globe.Look(globe.East - 15 / globe.Scale, globe.North, globe.Scale); return true;
            case Keys.Right: globe.Look(globe.East + 15 / globe.Scale, globe.North, globe.Scale); return true;
            case Keys.Up: globe.Look(globe.East, globe.North + 12 / globe.Scale, globe.Scale); return true;
            case Keys.Down: globe.Look(globe.East, globe.North - 12 / globe.Scale, globe.Scale); return true;
            case Keys.Home: CenterOn(chosen); return true;
            default: return false;
        }
    }

    void PaintPlanet(Atlas map)
    {
        if (planet != null && planetSeed == map.Seed) return;
        planet?.Dispose();
        planet = new Bitmap(map.Columns * 13, map.Rows * 13, PixelFormat.Format32bppPArgb);
        var old = d.G;
        using (var g = Graphics.FromImage(planet))
        {
            d.Begin(g);
            for (int i = 0; i < map.Cells.Length; i++)
            {
                int u = i % map.Columns, row = i / map.Columns;
                int x = u * 13, y = row * 13;
                var c = map.Cells[i];
                int k = Atlas.Hash(u, row, map.Seed);
                Land west = map.Cells[i + (u == 0 ? map.Columns - 1 : -1)], north = map.Cells[i >= map.Columns ? i - map.Columns : i];
                Land east = map.Cells[i + (u == map.Columns - 1 ? 1 - map.Columns : 1)], south = map.Cells[i + map.Columns < map.Cells.Length ? i + map.Columns : i];
                bool coast = west.Kind != Biome.Sea || east.Kind != Biome.Sea || north.Kind != Biome.Sea || south.Kind != Biome.Sea;
                int rgb = c.Cover switch
                {
                    'i' => 0xc8e0dc,
                    'd' => 0xd3ac65,
                    _ => c.Kind switch
                    {
                        Biome.Sea => coast ? 0x287486 : c.Height > .14 ? 0x18536d : 0x103954,
                        Biome.Forest => 0x386e4a,
                        Biome.Plain => c.Rain > .3 ? 0x91ad5c : 0xc0ad64,
                        Biome.River => map.IsEarth ? 0x77a660 : 0x389fc3,
                        _ => 0x8d8167
                    }
                };
                d.Fill(x, y, 13, 13, C(rgb));
                d.Fill(x, y, 13, 13, C(k % 2 == 0 ? 0x12251d : 0xffedc3, k % (c.Kind == Biome.Sea ? 12 : 26)));
                if (c.Cover == 'i') { if (k % 4 == 0) d.Fill(x + 2, y + 6, 8, 2, C(0xeef7ed)); }
                else if (c.Kind == Biome.Mountain)
                {
                    for (int j = 0; j < 6; j++)
                    {
                        d.Fill(x + 6 - j, y + 1 + 2 * j, j + 1, 2, C(j < 2 ? 0xfff3cd : 0x716646));
                        d.Fill(x + 7, y + 1 + 2 * j, j + 1, 2, C(j < 2 ? 0xcddfd6 : 0x454842));
                    }
                }
                else if (c.Kind == Biome.Forest)
                {
                    d.Fill(x + 6, y + 7, 2, 5, C(0x443527)); d.Oval(x + 2, y + 2, 9, 9, C(0x1d4735)); d.Oval(x + 3, y + 1, 6, 6, C(0x6da155));
                }
                else if (map.IsEarth && c.Kind == Biome.River)
                {
                    // Connect river tiles, keeping the banks visible at higher magnification.
                    void Channel(int dx, int dy)
                    {
                        int ry = row + dy;
                        if (ry < 0 || ry >= map.Rows) return;
                        int rx = (u + dx + map.Columns) % map.Columns;
                        if (map.Cells[ry * map.Columns + rx].Kind != Biome.River) return;
                        d.Rule(x + 6, y + 6, x + 6 + 7 * dx, y + 6 + 7 * dy, C(0x3f96bc), 5);
                        d.Rule(x + 6, y + 6, x + 6 + 7 * dx, y + 6 + 7 * dy, C(0x81dbde), 2);
                    }
                    Channel(-1, 0); Channel(1, 0); Channel(0, 1); Channel(0, -1);
                    foreach (int dx in new[] { -1, 1 }) foreach (int dy in new[] { -1, 1 })
                        if ((dx < 0 ? west : east).Kind != Biome.River && (dy < 0 ? north : south).Kind != Biome.River) Channel(dx, dy);
                    d.Oval(x + 4, y + 4, 5, 5, C(0x66c5d7));
                }
                else if (c.Kind == Biome.River || c.Kind == Biome.Sea && k % 8 == 0) d.Fill(x + 3, y + 6, 7, 2, C(0xb2edda, 118));
                if (c.Kind == Biome.Sea && coast)
                {
                    var surf = C(0x69c9b7, 195);
                    if (west.Kind != Biome.Sea) d.Fill(x, y, 2, 13, surf);
                    if (north.Kind != Biome.Sea) d.Fill(x, y, 13, 2, surf);
                    if (east.Kind != Biome.Sea) d.Fill(x + 11, y, 2, 13, surf);
                    if (south.Kind != Biome.Sea) d.Fill(x, y + 11, 13, 2, surf);
                }
                if (c.Kind != Biome.Sea && !map.IsEarth)
                {
                    if (west.Kind != Biome.Sea && west.Nation != c.Nation) d.Fill(x, y, 2, 13, Gold);
                    if (north.Kind != Biome.Sea && north.Nation != c.Nation) d.Fill(x, y, 13, 2, Gold);
                }
            }
        }
        d.Begin(old); globe.Texture(planet, map); planetSeed = map.Seed;
    }

    static Point PaperPoint(Atlas a, int i) => new(paper.X + (int)((i % a.Columns + .5) * paper.Width / a.Columns),
        paper.Y + (int)((i / a.Columns + .5) * paper.Height / a.Rows));
    static int OnPaper(Atlas a, Point p) => paper.Contains(p) ?
        (p.X - paper.X) * a.Columns / paper.Width + (p.Y - paper.Y) * a.Rows / paper.Height * a.Columns : -1;

    void Heavens()
    {
        const int x = Globe.X, y = Globe.Y, r = Globe.R;
        d.Glow(x, y, 503, C(0x166ba0, 102));
        d.Glow(x-155,y-172,305,C(0x6ec9ff,90));
        for (int k = 0; k < 350; k++)
        {
            int z = Atlas.Hash(k, 41, 2026);
            int sx = 27 + z % 940, sy = 134 + (z / 1031) % 589;
            if (Globe.Inside(new(sx, sy))) continue;
            int size = 1 + k % 2;
            d.Fill(sx, sy, size, size, C(k % 5 == 0 ? 0xffda8b : 0xb1ebe0, 40 + z % 137));
            if (k % 19 == 0)
            {
                d.Glow(sx, sy, 9, C(0x8ae6da, 100)); d.Rule(sx - 3, sy, sx + 3, sy, Mint); d.Rule(sx, sy - 3, sx, sy + 3, Mint);
            }
        }
        var old = d.G.Save();
        d.G.TranslateTransform(x, y); d.G.RotateTransform(-20);
        d.G.DrawEllipse(d.Pen(C(0xd0bd82, 93)), -438, -143, 876, 286);
        d.G.DrawEllipse(d.Pen(C(0x73bbaf, 50)), -460, -160, 920, 320);
        d.G.Restore(old);
        d.G.SmoothingMode = SmoothingMode.AntiAlias;
        for (int n = 1; n <= 19; n += 2)
            d.G.DrawEllipse(d.Pen(C(0x79eedb, Math.Max(3, 62 - n * 4)), 3), x - r - n, y - r - n, 2 * r + 2 * n, 2 * r + 2 * n);
        d.G.DrawEllipse(d.Pen(C(0x72afac, 110)), x - r - 26, y - r - 26, 2 * r + 52, 2 * r + 52);
        for (int k = 0; k < 120; k++)
        {
            double a = k * Math.Tau / 120;
            int dx = (int)(Math.Cos(a) * (r + 26)), dy = (int)(Math.Sin(a) * (r + 26));
            int distance = r + (k % 10 == 0 ? 14 : 22);
            d.Rule(x + dx, y + dy, x + (int)(Math.Cos(a) * distance), y + (int)(Math.Sin(a) * distance), k % 10 == 0 ? Gold : C(0x7dbfae, 129), k % 10 == 0 ? 2 : 1);
        }
        d.G.SmoothingMode = SmoothingMode.None;
        d.G.DrawImageUnscaled(globe.Paint(), x - r, y - r);
        d.Glow(x-160,y-211,91,C(0xffd999,112));
        Spark(x-160,y-211,39,0xffe3b2);
        d.Rule(x-249,y-211,x-71,y-211,C(0xffdfb1,70));
        for(int j=0;j<2;j++)
        {
            double a=anim*.00024+1.75+j*3.17;
            double rx=(438+j*22)*Math.Cos(a),ry=(143+j*17)*Math.Sin(a);
            if(rx*rx+ry*ry<(r+7)*(r+7))continue;
            int sx=x+(int)(rx*.94+ry*.342),sy=y+(int)(ry*.94-rx*.342);
            Spark(sx,sy,16,0x84ffef);
        }
    }

    void Mark(Atlas a, int hover)
    {
        Point? Position(int i) => flat ? PaperPoint(a, i) : globe.Project(a, i);
        var marker = Position(chosen);
        var occupied = new List<Rectangle>();
        if (marker is Point c) occupied.Add(new(c.X - 24, c.Y - 24, 48, 48));
        if (!a.IsEarth)
        {
            for (int k = 0; k < 3; k++)
            {
                if (Position(capitals[k]) is not Point p) continue;
                var box = new Rectangle(p.X - 38, p.Y - 38, 76, 63);
                if (occupied.Any(rect => rect.IntersectsWith(box)) || !flat && Math.Abs(p.X - Globe.X) > 235) continue;
                d.Sprite("town_banner", p.X, p.Y, 35);
                Tag(p.X, p.Y - 4, Atlas.States[k], Polity[k], 14);
                occupied.Add(box);
            }
        }
        if (marker is Point m)
        {
            int r = a.IsEarth ? 11 : 16;
            d.G.SmoothingMode = SmoothingMode.AntiAlias;
            int halo = r+4+anim%1900/125;
            d.G.DrawEllipse(d.Pen(C(0xffdb7c,198-anim%1900/10),2),m.X-halo,m.Y-halo,2*halo,2*halo);
            d.G.DrawEllipse(d.Pen(Black, 5), m.X - r, m.Y - r, 2 * r, 2 * r);
            d.G.DrawEllipse(d.Pen(Gold, 2), m.X - r, m.Y - r, 2 * r, 2 * r);
            d.G.SmoothingMode = SmoothingMode.None;
            d.Fill(m.X - 3, m.Y - 3, 7, 7, Black); d.Fill(m.X - 2, m.Y - 2, 5, 5, White);
        }
        if (hover >= 0 && !turning && Position(hover) is Point h)
        {
            int size = flat ? Math.Max(5, paper.Width / a.Columns) : (int)Math.Clamp(Globe.R * globe.Scale * Math.PI / a.Rows, 7, 45);
            d.Frame(h.X - size / 2, h.Y - size / 2, size, size, a.Cells[hover].Kind == Biome.Sea ? Dim : White);
        }
    }

    // Astronomical marker only: it has no landing hit box and never competes with the world picker.
    void MoonMarker(string name)
    {
        const int x = 839, y = 225;
        d.Glow(x, y, 55, C(0xc3edf0, 78));
        int[] tones = [0x213242, 0x3e5361, 0x657784, 0x91a2ab, 0xb9c4bf, 0xdce0cb, 0xfff4d4];
        for (int j = -15; j <= 15; j++)
        {
            for (int i = -15; i <= 15; i++)
            {
                int r = i * i + j * j;
                if (r > 225) continue;
                double z = Math.Sqrt(225 - r);
                double light = (-.61 * i - .42 * j + .68 * z) / 15;
                int tone = (int)Math.Floor(1 + 5.8 * light);
                if (Atlas.Noise((i + 20) / 4d, (j + 20) / 4d, 71) < .4) tone--;
                foreach (var (a, b, radius) in lunarCraters)
                {
                    int distance = (i - a) * (i - a) + (j - b) * (j - b);
                    if (distance < radius * radius) tone -= i + j < a + b ? 2 : 1;
                    else if (distance < radius * radius + radius * 2 && i + j > a + b) tone++;
                }
                d.Fill(x + 2 * i, y + 2 * j, 2, 2, C(tones[Math.Clamp(tone, 0, 6)]));
            }
        }
        d.Text(name, x - 48, y + 33, 96, 26, 15, White, 1, true);
        if ((mouse.X - x) * (mouse.X - x) + (mouse.Y - y) * (mouse.Y - y) < 1024)
            tip = "地球的天然卫星 · " + name + "   /   当前仅作轨道标记";
    }
    static readonly (int x, int y, int r)[] lunarCraters = [(-6, -5, 4), (3, -8, 3), (-2, 6, 3), (-11, 2, 2), (5, 0, 2)];

    void StarChart(Atlas a)
    {
        PaintPlanet(a);
        var range = d.Image("starfall_range");
        d.G.DrawImage(range, new Rectangle(0, 0, Width, Height), 0, 0, range.Width, range.Height * 2 / 3, GraphicsUnit.Pixel);
        using (var shade = new LinearGradientBrush(new Rectangle(0, -1, Width, Height + 2), C(0x09182a, 155), C(0x071221, 245), 90f))
            d.G.FillRectangle(shade, 0, 0, Width, Height);
        d.Rule(61, 151, 960, 151, C(0x83c2dc, 77));
        d.Rule(61, 151, 123, 151, Gold, 2);
        d.Sprite("i_jade_pendant", 87, 103, 61);
        d.Text("灵枢纪元", 133, 31, 255, 75, 48, White, 0, true, true);
        d.Text("七 夜 归 灯", 383, 48, 222, 47, 22, Gold);
        Button(610, 53, 125, 43, a.IsEarth ? "地球  ·  已载入" : "地球地图包", () =>
        {
            if (!Atlas.HasEarth) { Show("请安装 worlds/earth-v1.map 并重启游戏"); return; }
            SwitchWorld(new Atlas(a.IsEarth ? (rememberedSeed > 0 ? rememberedSeed : 2728) : Atlas.EarthSeed));
        }, a.IsEarth, a.IsEarth ? "切回程序生成的星球" : "真实海陆、主要水系与山脉，搭配架空势力", 15);
        Button(757, 53, 98, 43, "球面", () => flat = false, !flat);
        Button(862, 53, 98, 43, "平面", () => flat = true, flat);
        d.Text(flat ? "在山河图上点击陆地，或在下方挑选地貌" : "拖动星球旋转   ·   滚轮缩放   ·   点击陆地选址", 67, 100, 875, 38, 17, Dim);
        int hover;
        if (flat)
        {
            d.Fill(60, 156, 900, 562, JadePanel); d.Trim(60, 156, 900, 562, Line);
            d.G.DrawImage(planet!, paper);
            Hot(paper.X, paper.Y, paper.Width, paper.Height, () => PickSite(OnPaper(a, mouse)));
            hover = OnPaper(a, mouse);
        }
        else
        {
            Heavens();
            if (a.Moons.Count == 1) MoonMarker(a.Moons[0]);
            Hot(Globe.X - Globe.R, Globe.Y - Globe.R, Globe.R * 2 + 1, Globe.R * 2 + 1, () => PickSite(globe.Pick(a, mouse)));
            hover = globe.Pick(a, mouse);
            int first = a.IsEarth ? 279 : 329;
            d.Text(a.IsEarth ? "地球  /  地标" : "山河  /  势力", 55, first - 46, 148, 34, 17, Gold, 1, true);
            for (int j = 0; j < (a.IsEarth ? spots.Length : 3); j++)
            {
                int i = a.IsEarth ? spots[j] : capitals[j];
                string name = a.IsEarth ? places[j] : Atlas.States[j];
                Button(60, first + j * 53, 139, 41, name, () => CenterOn(i), i == chosen, "定位至" + name, 16);
            }
            d.Text($"{globe.Scale:0.0} ×", 832, 289, 117, 38, 17, Gold, 1, true);
            Button(834, 336, 54, 42, "＋", () => Magnify(1), false, "放大", 20);
            Button(895, 336, 54, 42, "－", () => Magnify(-1), false, "缩小", 20);
            Button(834, 391, 115, 42, "回到落点", () => CenterOn(chosen), false, "Home  将已选格转回正面", 15);
            Button(834, 446, 115, 42, "全貌", () => globe.Look(globe.East, globe.North), false, "恢复原始缩放", 15);
            if (globe.Project(a, chosen) == null) d.Text("落点在视野外", 815, 501, 151, 36, 15, Gold, 1);
        }
        Mark(a, hover);
        Biome[] types = [Biome.River, Biome.Mountain, Biome.Forest, Biome.Plain];
        for (int i = 0; i < 4; i++)
        {
            var t = types[i];
            Button(60 + 156 * i, 743, 144, 47, Atlas.Regions[(int)t], () => CenterOn(a.IsEarth ? a.Near(t, globe.East, globe.North) : a.Pick(t)), a.Cells[chosen].Kind == t, Atlas.Features[(int)t]);
        }
        Button(698, 743, 262, 47, "换一颗星球", () => SwitchWorld(new Atlas(Random.Shared.Next(100000, 999999))));
        string coord = a.IsEarth ? $"地球    {Math.Abs(a.Longitude(chosen)):0.##}°{(a.Longitude(chosen) < 0 ? "W" : "E")}    {Math.Abs(a.Latitude(chosen)):0.##}°{(a.Latitude(chosen) < 0 ? "S" : "N")}" : $"星图 {a.Seed}     坐标 {chosen % a.Columns}，{chosen / a.Columns}";
        d.Text(coord, 62, 803, 402, 45, 16, Dim);
        string probe = a.IsEarth ? "海陆与主要水系取自 Natural Earth   /   架空势力" : flat || globe.Scale >= 2.25 ? "金线为国境   /   点击势力或地貌快速定位" : "滚轮放大或切换平面，查看国境与地貌";
        if (hover >= 0 && !turning)
        {
            var t = a.Cells[hover];
            probe = t.Kind == Biome.Sea ? "水域   /   请选择陆地" : Atlas.States[t.Nation] + "  ·  " + Atlas.Regions[(int)t.Kind] + "   /   " + Atlas.Features[(int)t.Kind];
        }
        d.Text(probe, 457, 803, 501, 45, 16, hover >= 0 ? Mint : Dim, 2);
    }
}
