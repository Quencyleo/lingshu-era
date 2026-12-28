using System.Numerics;
using System.Runtime.InteropServices;
namespace LingShu.Desktop;

sealed partial class View
{
    static Color Mix(Color a, Color b, double t)
    {
        t = Math.Clamp(t, 0, 1);
        return Color.FromArgb((int)(a.R + (b.R - a.R) * t), (int)(a.G + (b.G - a.G) * t), (int)(a.B + (b.B - a.B) * t));
    }
    static float LunarRadius(Vector3 moon) => 19100 / Math.Max(45, moon.Z);
    // The eclipse is an artistic composition. No astronomical ephemeris or simulation time is used.
    Bitmap Firmament(SkyLens lens)
    {
        const int w = 720, h = 450;
        int[] sky = new int[w * h];
        var sun = lens.Sun; var moon = lens.Luna;
        double size = LunarRadius(moon);
        bool satellite = world.Seed == Atlas.EarthSeed;
        for (int j = 0; j < h; j++)
        {
            double y = 2 * j, u = Math.Clamp((y - lens.Horizon + 650) / 650, 0, 1);
            var zenith = Mix(C(0x111d40), C(0x34568a), u / .49);
            var dusk = Mix(zenith, C(0x6fa6c5), (u - .47) / .34);
            var baseColor = Mix(dusk, C(0xffce9d), (u - .79) / .21);
            for (int i = 0; i < w; i++)
            {
                double x = i * 2, a = x - sun.X, b = y - sun.Y, dist = Math.Sqrt(a * a + b * b);
                double edge = Math.Sqrt((x - moon.X) * (x - moon.X) + (y - moon.Y) * (y - moon.Y)) - size;
                double noise = Atlas.Noise(a / 90, b / 70, 48);
                double clouds = Atlas.Noise(a / 129, b / 13 + noise * 2, 91) * .68 + Atlas.Noise(a / 27, b / 5, 13) * .32;
                double mist = Math.Max(0, clouds - .54) * Math.Clamp((u - .33) * 2.2, 0, 1);
                double band = Math.Max(0, 1 - Math.Abs(y - .33 * x + 113) / 210);
                double milky = Math.Max(0, noise - .18) * band * band;
                double light = 1 / (1 + dist * dist / 49000);
                double r = baseColor.R + light * 100 + mist * 245 + milky * 20;
                double g = baseColor.G + light * 53 + mist * 142 + milky * 11;
                double blue = baseColor.B + light * 24 + mist * 84 + milky * 31;
                if (satellite && edge < 0)
                {
                    double crater = Atlas.Noise(a / 39, b / 36, 158) * .6 + Atlas.Noise(a / 12, b / 11, 43) * .35 + noise * .2;
                    double top = Math.Clamp((y - (moon.Y - size)) / (size * 1.39), 0, 1);
                    double fog = .14 + .86 * Math.Pow(top, .85);
                    double low = 1 - fog;
                    double rim = 1 / (1 - edge * .11);
                    r = r * fog + (47 + crater * 31 + rim * 63) * low;
                    g = g * fog + (62 + crater * 21 + rim * 44) * low;
                    blue = blue * fog + (103 + crater * 27 + rim * 35) * low;
                }
                double halo = 104 / (1 + dist * dist / 8200) + 172 / (1 + dist * dist / 1450);
                if (satellite) halo += Math.Exp(-Math.Abs(edge) * .42) * light * 215;
                double disk = (!satellite || edge > 0) ? Math.Clamp((26 - dist) * .8, 0, 1) * 240 : 0;
                double flare = 62 / (1 + Math.Abs(b) * .44) / (1 + Math.Abs(a) / 175);
                double grain = Atlas.Hash(i, j, 97) % 5 - 2;
                int Pixel(double q) => Math.Clamp((int)(q + grain), 0, 255);
                sky[j * w + i] = unchecked((int)0xff000000) | Pixel(r + halo + disk + flare) << 16 | Pixel(g + halo * .7 + disk + flare * .66) << 8 | Pixel(blue + halo * .32 + disk + flare * .44);
            }
        }
        Bitmap image = new(w, h, PixelFormat.Format32bppPArgb);
        var lockBits = image.LockBits(new(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppPArgb);
        try { Marshal.Copy(sky, 0, lockBits.Scan0, sky.Length); } finally { image.UnlockBits(lockBits); }
        return image;
    }
    void Stars(SkyLens lens)
    {
        var sun = lens.Sun;
        var moon = lens.Luna;
        for (int n = 0; n < 1650; n++)
        {
            int seed = Atlas.Hash(n, 115, 438);
            int x = (int)sun.X - 1270 + seed % 2540, y = (int)sun.Y - 645 + seed / 3701 % 940;
            if (x < 0 || x >= Width || y < 0 || y >= Height) continue;
            if (world.Seed == Atlas.EarthSeed && Vector2.Distance(new(x, y), new(moon.X, moon.Y)) < LunarRadius(moon)) continue;
            int alpha = Math.Clamp((int)(225 - (y + 650 - lens.Horizon) * .37) - seed % 127, 0, 219);
            if (alpha == 0) continue;
            var c = C(n % 4 == 0 ? 0xffe0a7 : 0xc1ebff, alpha);
            d.Fill(x, y, seed % 4 == 0 ? 2 : 1, seed % 4 == 0 ? 2 : 1, c);
            if (n % 29 == 0) { d.Glow(x, y, 13, c); d.Rule(x - 5, y, x + 5, y, c); d.Rule(x, y - 4, x, y + 4, c); d.Fill(x - 1, y - 1, 3, 3, White); }
        }
    }

    void SolarArray(SkyLens lens, int built)
    {
        if (built == 0) return;
        var sun = lens.Sun; var moon = lens.Luna;
        int x = (int)sun.X, y = (int)sun.Y;
        float r = 141 * 92 / sun.Z;
        var state = d.G.Save();
        if (world.Seed == Atlas.EarthSeed)
        {
            using var path = new GraphicsPath(); float m = LunarRadius(moon);
            path.AddEllipse(moon.X - m, moon.Y - m, 2 * m, 2 * m);
            d.G.SetClip(path, CombineMode.Exclude);
        }
        d.G.SmoothingMode = SmoothingMode.AntiAlias;
        PointF Ring(double t, float scale, float incline, float axis)
        {
            double px = Math.Cos(t) * r * scale, py = Math.Sin(t) * r * scale * incline;
            return new((float)(x + px * Math.Cos(axis) - py * Math.Sin(axis)), (float)(y + px * Math.Sin(axis) + py * Math.Cos(axis)));
        }
        void LineBetween(PointF a, PointF b, int rgb, int alpha, float width = 1) => d.G.DrawLine(d.Pen(C(rgb, alpha), width), a, b);
        // Twelve separately supplied fan-shaped sun mirrors. Several tilted bands cross their central axle.
        for (int orbit = 0; orbit < 3; orbit++)
        {
            float axis = orbit == 0 ? -.39f : orbit == 1 ? .72f : -1.22f;
            float incline = orbit == 0 ? .38f : orbit == 1 ? .24f : .53f;
            float radius = orbit == 0 ? 1.19f : orbit == 1 ? .83f : .95f;
            PointF At(double t, float scale = 1) => Ring(t, radius * scale, incline, axis);
            int pieces = orbit == 0 ? built : orbit == 1 ? Math.Min(12, built + 1) : built;
            for (int i = 0; i < 12; i++)
            {
                double angle = (i - 5) * Math.Tau / 12;
                for (int k = 0; k < 12; k++)
                {
                    double t = angle + k * Math.Tau / 144, next = t + Math.Tau / 144;
                    var p = At(t); var q = At(next);
                    if (i >= pieces) { if (k % 3 == 0) LineBetween(p, q, 0xc0ebff, 95); continue; }
                    float inset = orbit == 0 ? .89f : .94f;
                    var p2 = At(t, inset); var q2 = At(next, inset);
                    int warm = orbit == 0 ? 0xffce75 : 0x8cf6fa;
                    if (k != 0 && (orbit == 0 || k % 3 != 0))
                        d.G.FillPolygon(d.Brush(C(warm, k % 2 == 0 ? 100 : 70)), new[] { p, p2, q2, q });
                    LineBetween(p, q, warm, 50, 6);
                    LineBetween(p, q, 0xfff6cf, 240, orbit == 0 ? 1.8f : 1);
                    LineBetween(p2, q2, warm, 216);
                    if (k % 2 == 0) LineBetween(p, q2, 0xfff9c9, 211);
                    if (k % 3 == 0) LineBetween(p, p2, 0x966641, 180, 1.3f);
                    if (k == 0 || k == 6)
                    {
                        int u = (int)p.X, v = (int)p.Y;
                        d.Glow(u, v, k == 0 ? 18 : 8, C(warm, 174));
                        d.Oval(u - 2, v - 2, 5, 5, White);
                        if (k == 0) { d.Rule(u - 5, v, u + 5, v, White); d.Rule(u, v - 6, u, v + 6, Mint); }
                    }
                }
            }
        }
        d.G.Restore(state);
        d.Glow(x, y, 63, C(0xffd169, 179)); d.Glow(x, y, 31, C(0xffffdd, 235));
    }

    void Peaks(SkyLens lens)
    {
        for (int k = 0; k < 5; k++)
        {
            int center = (int)lens.Horizon + k * 13 - 21;
            var shade = Mix(C(0xd9a89d), C(0x273855), k / 4d);
            for (int x = 0; x < Width; x += 2)
            {
                int wx = x + lens.Yaw * (14 + k);
                double shape = Atlas.Noise(wx / 195d, k * 1.2, world.MapSeed + k * 4) * .65 +
                    Atlas.Noise(wx / 72d, 1, k + 4) * .24 + Atlas.Noise(wx / 16d, k, 112) * .11;
                double valley = Math.Min(1, Math.Abs(wx - 730) / 390d);
                int h = (int)(shape * (135 - k * 20) * (valley + .36));
                int top = center - h - Atlas.Hash(wx, k, 125) % (2 + k);
                d.Fill(x, top, 2, Math.Max(1, Height - top), shade);
                if (k >= 3 && x % 4 == 0)
                {
                    int tree = Atlas.Hash(wx, k, 99) % 24;
                    for (int n = 0; n < tree; n += 3) d.Fill(x - n / 5, top - tree + n, 1 + n * 2 / 5, 4, shade);
                }
            }
        }
    }
}
