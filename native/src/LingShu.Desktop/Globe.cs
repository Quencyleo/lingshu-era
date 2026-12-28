using System.Runtime.InteropServices;

namespace LingShu.Desktop;

// Orthographic projection of the atlas, with a shared inverse for rendering and picking.
// One cached surface per view. A stationary globe does not redo the pixel projection.
sealed class Globe : IDisposable
{
    public const int X = 510, Y = 427, R = 264, Side = R * 2 + 1;
    const double Rad = Math.PI / 180;
    public double East { get; private set; }
    public double North { get; private set; }
    public double Scale { get; private set; } = 1;
    double sin, cos = 1;
    readonly Bitmap disk = new(Side, Side, PixelFormat.Format32bppPArgb);
    readonly int[] pixels = new int[Side * Side];
    int[] texels = [];
    int width, height;
    bool dirty = true;

    public void Look(double east, double north, double scale = 1)
    {
        East = Math.IEEERemainder(east, 360);
        North = Math.Clamp(north, -90, 90);
        Scale = Math.Clamp(scale, 1, 4);
        (sin, cos) = Math.SinCos(North * Rad);
        dirty = true;
    }
    public static bool Inside(Point p) => (p.X - X) * (p.X - X) + (p.Y - Y) * (p.Y - Y) <= R * R;

    public Point? Project(Atlas a, int i)
    {
        double lon = (a.Longitude(i) - East) * Rad, lat = a.Latitude(i) * Rad;
        double forward = Math.Cos(lat) * Math.Cos(lon), up = Math.Sin(lat);
        double z = forward * cos + up * sin;
        if (z <= 0) return null;
        int x = X + (int)Math.Round(R * Scale * Math.Cos(lat) * Math.Sin(lon));
        int y = Y - (int)Math.Round(R * Scale * (up * cos - forward * sin));
        var p = new Point(x, y);
        return Inside(p) ? p : null;
    }
    // u,v are periodic longitude and north-to-south latitude in [0,1).
    (double u, double v) Inverse(double x, double y, double z)
    {
        double u = .5 + East / 360 + Math.Atan2(x, z * cos - y * sin) / Math.Tau;
        double v = .5 - Math.Asin(Math.Clamp(y * cos + z * sin, -1, 1)) / Math.PI;
        return (u - Math.Floor(u), Math.Clamp(v, 0, .999999999999));
    }
    public int Pick(Atlas a, Point p)
    {
        if (!Inside(p)) return -1;
        double x = (p.X - X) / (R * Scale), y = (Y - p.Y) / (R * Scale);
        var (u, v) = Inverse(x, y, Math.Sqrt(Math.Max(0, 1 - x * x - y * y)));
        return (int)(v * a.Rows) * a.Columns + (int)(u * a.Columns);
    }

    public void Texture(Bitmap source)
    {
        width = source.Width; height = source.Height;
        texels = new int[width * height];
        var bits = source.LockBits(new(0, 0, width, height), ImageLockMode.ReadOnly, PixelFormat.Format32bppPArgb);
        try { Marshal.Copy(bits.Scan0, texels, 0, texels.Length); }
        finally { source.UnlockBits(bits); }
        dirty = true;
    }

    public Bitmap Paint()
    {
        if (!dirty) return disk;
        double size = R * Scale;
        for (int j = -R; j <= R; j++)
        {
            double y = -j / size;
            int reach = (int)Math.Sqrt(R * R - j * j);
            for (int i = -reach; i <= reach; i++)
            {
                double x = i / size, z = Math.Sqrt(Math.Max(0, 1 - x * x - y * y));
                var (u, v) = Inverse(x, y, z);
                int color = texels[(int)(v * height) * width + (int)(u * width)];
                // Key light from the north-west; cool twilight and a thin sunlit atmosphere.
                double light = Math.Clamp(.59 + .62 * z + .32 * y - .39 * x, .26, 1.2);
                double edge = 1 - z;
                double haze = edge * edge * (.48 + .52 * light);
                double air = haze * haze;
                int r = Math.Min(255, (int)(((color >> 16) & 255) * light + 24 * haze + 78 * air));
                int g = Math.Min(255, (int)(((color >> 8) & 255) * light + 95 * haze + 108 * air));
                int b = Math.Min(255, (int)((color & 255) * (.16 + .89 * light) + 124 * haze + 97 * air));
                pixels[(j + R) * Side + i + R] = unchecked((int)0xff000000) | (r << 16) | (g << 8) | b;
            }
        }
        var bits = disk.LockBits(new(0, 0, Side, Side), ImageLockMode.WriteOnly, PixelFormat.Format32bppPArgb);
        try { Marshal.Copy(pixels, 0, bits.Scan0, pixels.Length); }
        finally { disk.UnlockBits(bits); }
        dirty = false;
        return disk;
    }

    public void Dispose() => disk.Dispose();
}
