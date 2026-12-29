using System.Runtime.InteropServices;
namespace LingShu.Desktop;

sealed partial class View
{
    readonly SkyLens lens = new();
    Bitmap? vista, plane;
    int shownParts = -1, flightAt = -20000, skySeed;
    readonly int[] groundSamples = new int[W * H * 48 * 48];
    readonly int[] rayPixels = new int[Width * Height];
    OrbitCamera? lastOrbit;

    void ReleaseSky()
    {
        vista?.Dispose(); vista = null;
        plane?.Dispose(); plane = null;
    }

    // Only distant mountains, moon and mirrors are cached. The settlement,
    // its occupants and even their positions between ticks are always live.
    void SkyBehind(OrbitCamera c)
    {
        if (c.Horizon < c.Area.Top - 45) return;
        if (vista == null || skySeed != world.MapSeed || shownParts != world.ArcPieces)
        {
            if (skySeed == world.MapSeed && shownParts >= 0 && world.ArcPieces > shownParts) flightAt = anim;
            skySeed = world.MapSeed;
            shownParts = world.ArcPieces;
            vista ??= new(Width, Height, PixelFormat.Format32bppPArgb);
            var old = d.G;
            try
            {
                using var g = Graphics.FromImage(vista);
                d.Begin(g); Firmament(lens, vista); SolarArray(lens, shownParts);
            }
            finally { d.Begin(old); }
        }
        int x = skyOffsetX = (int)(c.MidX - Width / 2 - c.Heading * MathF.PI / 180 * OrbitCamera.Focal);
        int y = skyOffsetY = (int)(c.Horizon - lens.Horizon);
        var clip = d.G.Save();
        if (x > c.Area.Left || x + Width < c.Area.Right)
        {
            // The sun belongs to one bearing; the far range continues around the valley.
            var hills = d.Image("starfall_range");
            int start = x - 184;
            while (start > 0) start -= 1808;
            for (; start < Width; start += 1808) d.G.DrawImage(hills, start, y - 7, 1808, 704);
        }
        if (x + Width > 0 && x < Width)
        {
            d.G.TranslateTransform(x, y);
            d.G.DrawImageUnscaled(vista, 0, 0);
            StarDust(); ArrayLight(shownParts);
        }
        d.G.Restore(clip);
        if (Amber < 1)
        {
            int h = Math.Max(1, (int)c.Horizon + 40);
            using var bright = new LinearGradientBrush(new Rectangle(0,-1,Width,h+2), C(0x3994f2, (int)(102*(1-Amber))), C(0xffecc3, 0), 90f);
            d.G.FillRectangle(bright, 0, 0, Width, h);
        }
    }

    // Sample the SAME tile bake used in the management view, before trees, walls
    // and actors have been drawn. No separate diorama or list of scenic objects.
    void ReadFloor(Bitmap map)
    {
        var bits = map.LockBits(new(0, 0, map.Width, map.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppPArgb);
        try { Marshal.Copy(bits.Scan0, groundSamples, 0, groundSamples.Length); }
        finally { map.UnlockBits(bits); }
        lastOrbit = null;
    }

    void DrawFloor(OrbitCamera c)
    {
        if (plane == null || !Equals(lastOrbit, c))
        {
            plane ??= new(Width, Height, PixelFormat.Format32bppPArgb);
            var area = c.Area;
            int edge = area.Right;
            float eye = c.Distance, height = c.MidY;
            Parallel.For(area.Y, area.Bottom, y =>
            {
                float u = height - y;
                float divisor = OrbitCamera.Focal * c.Fall - u * c.Rise;
                int offset = y * Width;
                if (divisor < .001f) { Array.Clear(rayPixels, offset, edge); return; }
                float dist = u * eye / divisor;
                float step = (eye + dist * c.Rise) / OrbitCamera.Focal;
                float dx = c.Cos * step, dy = c.Sin * step;
                float wx = c.X + .5f + c.Sin * dist - c.MidX * dx;
                float wy = c.Y + .5f - c.Cos * dist - c.MidX * dy;
                int fog = (int)Math.Clamp((dist - 2) * 8 * c.Rise, 0, 228);
                int dusk = (int)(100 * c.Rise);
                for (int x = 0; x < edge; x++, wx += dx, wy += dy)
                {
                    int value;
                    if (wx >= 0 && wx < W && wy >= 0 && wy < H)
                    {
                        int p = groundSamples[(int)(wy * 48) * W * 48 + (int)(wx * 48)];
                        int r = (p >> 16 & 255), g = (p >> 8 & 255), b = (p & 255);
                        r = ((r + (dusk * 13 >> 6)) * (256 - fog) + 237 * fog) >> 8;
                        g = ((g - (g * dusk >> 9)) * (256 - fog) + 158 * fog) >> 8;
                        b = ((b + (dusk * 21 >> 6)) * (256 - fog) + 162 * fog) >> 8;
                        value = unchecked((int)0xff000000) | (Math.Min(255,r) << 16) | (g << 8) | Math.Min(255,b);
                    }
                    else
                    {
                        // Fade the unplayable margin into distant hills instead of cloning tiles.
                        float excess = Math.Max(Math.Max(-wx, wx - W), Math.Max(-wy, wy - H));
                        int a = (int)Math.Clamp(255 - excess * 32, 0, 255);
                        if (c.Horizon < area.Y - 45 || y > c.Horizon + 51) a = 255;
                        value = (a << 24) | (a * 48 / 255 << 16) | (a * 70 / 255 << 8) | (a * 72 / 255);
                    }
                    rayPixels[offset + x] = value;
                }
            });
            var bits = plane.LockBits(new(0, 0, Width, Height), ImageLockMode.WriteOnly, PixelFormat.Format32bppPArgb);
            try { Marshal.Copy(rayPixels, 0, bits.Scan0, rayPixels.Length); }
            finally { plane.UnlockBits(bits); }
            lastOrbit = c;
        }
        d.G.DrawImageUnscaled(plane, 0, 0);
    }
    void CastShadows()
    {
        for (int i = 0; i < W * H; i++)
        {
            var t = world.Tiles[i];
            bool tree = t.T == Terrain.Tree;
            bool rock = t.T is Terrain.Rock or Terrain.Ore;
            int reach = tree ? 51 : t.B.Boundary() ? 30 : rock ? 22 : t.B.Relic() ? 55 : 0;
            if (reach == 0) continue;
            int x = i % W * 48, y = i / W * 48;
            if (tree || t.B.Relic())
            {
                d.Oval(x + 13, y + 33, reach + 23, 41, C(0x161d35, 65));
                d.Oval(x + 22, y + 37, reach, 28, C(0x151b30, 44));
            }
            else
            {
                Point[] shape = [new(x, y + 40), new(x + 36, y + 6), new(x + 45 + reach, y + 9 + reach),
                    new(x + 44 + reach, y + 44 + reach), new(x + reach, y + 43 + reach)];
                d.G.FillPolygon(d.Brush(C(0x111c33, 74)), shape);
            }
        }
    }
}
