using System.Numerics;
namespace LingShu.Desktop;

sealed partial class View
{
    public bool AtGround => page == "sky";
    SkyLens lens;
    Bitmap? vista;
    bool hideSky;
    int shownParts = -1;
    public void SkyPreset()
    {
        page = "sky"; resume = 0; lens = new(); hideSky = false; ReleaseSky();
    }
    void SkyOpen()
    {
        if (world.Away) { Show("请先回到山谷"); return; }
        Open("sky"); lens = new(); hideSky = false; ReleaseSky();
    }
    void ReleaseSky() { vista?.Dispose(); vista = null; }
    void SkyKey(Keys k)
    {
        switch (k)
        {
            case Keys.V: ReleaseSky(); Inspect(); return;
            case Keys.T: case Keys.Escape: ReleaseSky(); Close(); return;
            case Keys.H: hideSky = !hideSky; return;
            case Keys.B: if (!hideSky) send(new(Op.RaiseArc)); return;
            case Keys.Left: case Keys.Q: lens = lens with { Yaw = Math.Max(-32, lens.Yaw - 4) }; break;
            case Keys.Right: case Keys.E: lens = lens with { Yaw = Math.Min(32, lens.Yaw + 4) }; break;
            case Keys.W: lens = lens with { Step = Math.Min(4, lens.Step + 1) }; break;
            case Keys.S: lens = lens with { Step = Math.Max(-5, lens.Step - 1) }; break;
            case Keys.Up: lens = lens with { Pitch = Math.Min(10, lens.Pitch + 2) }; break;
            case Keys.Down: lens = lens with { Pitch = Math.Max(-9, lens.Pitch - 2) }; break;
            case Keys.Home: lens = new(); break;
            default: return;
        }
        ReleaseSky();
    }
    void Field(SkyLens cam)
    {
        int h = (int)cam.Horizon + 28;
        int vanishing = (int)cam.Project(cam.X, -100).X;
        for (int y = h; y < Height; y += 2)
        {
            double a = (y - h) / (double)(Height - h);
            d.Fill(0, y, Width, 2, Mix(C(0xbba55d), C(0x233730), Math.Sqrt(a)));
            int w = (int)((y - cam.Horizon) * .84);
            d.Fill(vanishing - w, y, 2 * w, 2, Mix(C(0xeab87c), C(0x614f3a), Math.Sqrt(a)));
            for (int j = 0; j < 20; j++)
            {
                int r = Atlas.Hash(j, y, world.MapSeed);
                d.Fill(r % Width, y, 2 + r % 25, 2, C(j % 3 == 0 ? 0x0d2f25 : 0xffde8c, 31));
            }
        }
        // Distant tree silhouettes.
        for (int k = 0; k < 64; k++)
        {
            float tx = k * .8f - 2;
            int seed = Atlas.Hash(k, 53, world.MapSeed);
            var p = cam.Project(tx, 2 + seed % 5);
            if (p.X < -140 || p.X > Width + 140 || Math.Abs(tx - 21.8) < 3.3) continue;
            d.Sprite(seed % 6 == 1 ? "bamboo" : seed % 3 == 0 ? "pine" : "oak", (int)p.X, (int)p.Y, 65 + seed % 65);
        }
        d.Fill(0, h - 114, Width, 136, C(0xfed48c, 17));
        int workshop = Pos(17, 11);
        using var house = new Volume(world, workshop, false, 0).Perspective(cam, workshop);
        d.G.DrawImage(house, 0, 0, Width, Height);
        int second = Pos(25, 10);
        if (world.Tiles[second].F == Base.Deck)
        {
            using var deck = new Volume(world, second, false, 0).Perspective(cam, second);
            d.G.DrawImage(deck, 0, 0, Width, Height);
        }
        for (int k = 0; k < 2; k++)
        {
            var p = cam.Project(18.5f + k * .38f, 13.96f, 1.24f);
            if (world.Tiles[Pos(18, 13)].B == Block.Door) d.Glow((int)p.X, (int)p.Y, 48, C(0xff8626, 103));
        }
        var lamp = cam.Project(21.5f, 15.5f);
        int lx = (int)lamp.X, ly = (int)lamp.Y;
        d.Oval(lx - 53, ly - 7, 105, 16, C(0x32201e, 142));
        d.Glow(lx, ly - 70, 101, C(0xffac4a, 170));
        d.Sprite("spirit_lamp", lx, ly, 106); d.Sprite("spirit_lamp_lit", lx, ly, 106);
        d.Glow(lx, ly - 70, 32, C(0x86fceb, 175));
        foreach (var p in world.People.Where(a => a.Trip == 0 && a.At / W >= 14).OrderBy(a => a.At / W))
        {
            Vector3 f = cam.Project(p.At % W + .5f, p.At / W + .5f);
            if (f.Z < 2 || f.X < -100 || f.X > 1540) continue;
            int w = (int)(SkyLens.Focal * .75 / f.Z);
            d.Oval((int)f.X - w / 2, (int)f.Y - 8, w, 12, C(0x2c1e2c, 124));
            d.Sprite($"p{p.Id}_2_0", (int)f.X, (int)f.Y, w);
        }
        // Layer actual fields ahead of the actors, and close grass on the sides of the path.
        foreach (int i in world.Find(Block.Farm).OrderBy(i => i / W))
        {
            if (i / W < 14) continue;
            var p = cam.Project(i % W + .5f, i / W + .5f);
            if (p.Z < 1 || p.X < -200 || p.X > 1640) continue;
            int w = (int)(SkyLens.Focal / p.Z);
            for (int n = 0; n < 3; n++) d.Sprite("rice_" + (world.Tiles[i].Count > 0 ? 4 : 1 + world.Tiles[i].Work / 160), (int)p.X + (n - 1) * w / 3, (int)p.Y, w * 3 / 5);
        }
        for (int k = 0; k < 2500; k++)
        {
            int seed = Atlas.Hash(k, 123, world.MapSeed);
            int x = seed % Width;
            double u = k / 2500d;
            int y = (int)(h + 70 + u * (Height - h - 40));
            int side = x - vanishing;
            if (Math.Abs(side) < (y - h) * .89 + seed % 80) continue;
            int size = (int)((12 + seed % 95) * u * (.28 + Math.Abs(side) / 870d));
            int lean = seed % 26 - 9;
            int top = y - size;
            var shade = Mix(C(side < 0 ? 0xc78337 : 0x768745), C(0x102b31), u);
            d.Rule(x, y, x + lean, top, shade, 2 + seed % 4);
            d.Rule(x, y - size / 3, x - lean, top + size / 5, shade, 2);
            if (seed % 3 == 0) d.Rule(x + lean, top, x + lean + 6, top - size / 4, Mix(shade, C(0xffdc6d), .15 + seed % 7 * .1), 2 + seed % 5);
            if (seed % 31 == 0) d.Oval(x + lean - 3, top - 2, 7, 5, C(0xffc463, 195));
        }
    }
    void SkyCache()
    {
        ReleaseSky(); shownParts = world.ArcPieces;
        vista = new Bitmap(Width, Height, PixelFormat.Format32bppPArgb);
        var old = d.G;
        using var g = Graphics.FromImage(vista);
        d.Begin(g);
        using (var sky = Firmament(lens)) g.DrawImage(sky, 0, 0, Width, Height);
        Stars(lens); SolarArray(lens, shownParts); Peaks(lens); Field(lens);
        d.Begin(old);
    }
    void SkyDraw()
    {
        if (vista == null || shownParts != world.ArcPieces) SkyCache();
        d.G.DrawImageUnscaled(vista!, 0, 0);
        var sun = lens.Sun; var lamp = lens.Project(21.5f, 15.5f);
        if (world.ArcPieces > 0)
        {
            for (int k = 0; k < 3; k++)
            {
                double phase = ((anim + 1830 * k) % 5950) / 5950d;
                int x0 = (int)lamp.X, y0 = (int)lamp.Y - 70;
                for (int n = 0; n < 22; n++)
                {
                    double t = phase - n * .004; if (t < 0) break;
                    int x = (int)(x0 + (sun.X - x0 + 78) * t + Math.Sin(t * Math.PI) * (130 + k * 52));
                    int y = (int)(y0 + (sun.Y - y0 + 16) * t);
                    if (n == 0) d.Glow(x, y, 15, C(0x5fdafe, 173));
                    d.Fill(x, y, 3, 3, C(0x92faff, 217 - 9 * n));
                }
            }
        }
        for (int i = 0; i < 60; i++)
        {
            int k = Atlas.Hash(i, 7, world.Seed);
            int x = (int)((k % Width + anim * .012) % Width), y = (int)lens.Horizon + 9 + k % 219 + (int)(8 * Math.Sin(i + anim * .001));
            d.Glow(x, y, 6, C(0xffd14e, 101)); d.Fill(x, y, 2, 2, C(0xffef9d, 194));
        }
        if (hideSky) return;
        d.Text("望 天", 43, 26, 150, 53, 34, Gold, 0, true, true);
        d.Text("归灯谷   /   暮色试景", 157, 34, 410, 42, 18, White);
        d.Text("V 观筑   Q E 转头    ↑ ↓ 俯仰    W S 前后    Home 复位    H 隐藏", 742, 34, 650, 42, 16, White, 2);
        d.Fill(40, 796, 1360, 73, C(0x10242e, 225));
        d.Text($"日冕阵  {world.ArcPieces} / {ArcLimit}", 65, 810, 205, 42, 22, Gold, 0, true);
        string issue = world.ArcIssue();
        d.Text(issue == "" ? $"石料 {world.Pack[2]}   灵石 {world.Pack[3]}     /     合拢后每晨修复 20 灯火" : issue, 274, 811, 587, 42, 17, White);
        if (issue == "") Button(864, 810, 321, 44, "B   送上 2 石料、1 灵石", () => SkyKey(Keys.B), true);
        Button(1200, 810, 178, 44, "T   回山谷", () => SkyKey(Keys.T));
    }
}
