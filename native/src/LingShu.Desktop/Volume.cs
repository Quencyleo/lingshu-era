using System.Numerics;
using System.Runtime.InteropServices;
namespace LingShu.Desktop;

// A small, optional orthographic study. The third axis is cosmetic; this writes no simulation state.
// Draw the exposed cube faces with a depth buffer so the same geometry can be inspected from any side.
sealed partial class Volume
{
    const int NX = 126, NY = 112, NZ = 80, SW = 720, SH = 450;
    const int Z0 = 12;
    readonly int[] vox = new int[NX * NY * NZ], result = new int[SW * SH];
    readonly float[] depth = new float[SW * SH];
    int Read(int x, int y, int z) => (uint)x < NX && (uint)y < NY && (uint)(z + Z0) < NZ ? vox[x + NX * (y + NY * (z + Z0))] : 0;
    void Box(int x, int y, int z, int w, int l, int h, int col)
    {
        for (int k = Math.Max(-Z0, z); k < Math.Min(z + h, NZ - Z0); k++)
            for (int j = Math.Max(0, y); j < Math.Min(y + l, NY); j++)
            {
                int i = Math.Max(0, x), n = Math.Min(x + w, NX) - i;
                if (n > 0) Array.Fill(vox, col, i + NX * (j + NY * (k + Z0)), n);
            }
    }
    static int Shade(int col, float scale)
    {
        int r = (int)Math.Min(255, (col >> 16 & 255) * scale);
        int g = (int)Math.Min(255, (col >> 8 & 255) * scale);
        int b = (int)Math.Min(255, (col & 255) * scale);
        return r << 16 | g << 8 | b;
    }
    float Light(int x, int y, int z)
    {
        for (int t = 2; t < 52 && z + t < 67; t++)
        {
            if (Read(x - t * 4 / 5, y + t / 2, z + t) != 0) return .67f;
        }
        return 1f;
    }
    void Quad(Vector3 p, Vector3 a, Vector3 b, int col)
    {
        float det = a.X * b.Y - a.Y * b.X;
        if (MathF.Abs(det) < .001f) return;
        int x0 = Math.Max(0, (int)(p.X + Math.Min(0, a.X) + Math.Min(0, b.X)));
        int y0 = Math.Max(0, (int)(p.Y + Math.Min(0, a.Y) + Math.Min(0, b.Y)));
        int x1 = Math.Min(SW - 1, (int)(p.X + Math.Max(0, a.X) + Math.Max(0, b.X)));
        int y1 = Math.Min(SH - 1, (int)(p.Y + Math.Max(0, a.Y) + Math.Max(0, b.Y)));
        for (int py = y0; py <= y1; py++) for (int px = x0; px <= x1; px++)
        {
            float u = ((px + .5f - p.X) * b.Y - (py + .5f - p.Y) * b.X) / det;
            float v = ((py + .5f - p.Y) * a.X - (px + .5f - p.X) * a.Y) / det;
            if (u < -.0001f || v < -.0001f || u > 1.0001f || v > 1.0001f) continue;
            int i = py * SW + px; float z = p.Z + a.Z * u + b.Z * v;
            if (z >= depth[i]) { depth[i] = z; result[i] = col | unchecked((int)0xff000000); }
        }
    }
    public Bitmap Render(int yaw, int elevation)
    {
        float c = MathF.Cos(yaw * MathF.PI / 180), s = MathF.Sin(yaw * MathF.PI / 180);
        float sl = MathF.Sin(elevation * MathF.PI / 180), rise = MathF.Cos(elevation * MathF.PI / 180);
        float f = Math.Min(3.5f, 314 / (sl * 168 + 21 * rise));
        var dx = new Vector3(c, s * sl, s * rise) * f;
        var dy = new Vector3(-s, c * sl, c * rise) * f;
        var dz = new Vector3(0, -rise, sl) * f;
        var o = new Vector3(SW * .5f, SH * .5f + 10, 0) - dx * (NX / 2) - dy * (NY / 2);
        Array.Clear(result); Array.Fill(depth, float.NegativeInfinity);
        int xdir = s > 0 ? 1 : -1, ydir = c > 0 ? 1 : -1;
        for (int z = -Z0; z < NZ - Z0; z++) for (int y = 0; y < NY; y++) for (int x = 0; x < NX; x++)
        {
            int color = Read(x, y, z); if (color == 0) continue;
            bool top = Read(x, y, z + 1) == 0, left = Read(x + xdir, y, z) == 0, front = Read(x, y + ydir, z) == 0;
            if (!top && !left && !front) continue;
            var p = o + dx * x + dy * y + dz * z;
            float a = Light(x, y, z);
            if (color is 0xffc768 or 0xff8122 or 0xe53820 or 0xf1ad48) a = Math.Max(.94f, a);
            if (top)
            {
                int contact = (Read(x + 1, y, z + 1) == 0 ? 0 : 1) + (Read(x, y + 1, z + 1) == 0 ? 0 : 1) + (Read(x - 1, y, z + 1) == 0 ? 0 : 1) + (Read(x, y - 1, z + 1) == 0 ? 0 : 1);
                Quad(p + dz, dx, dy, Shade(color, a * (1.12f - .085f * contact)));
            }
            if (left) Quad(xdir > 0 ? p + dx : p, dy, dz, Shade(color, (xdir > 0 ? .66f : .95f) * a));
            if (front) Quad(ydir > 0 ? p + dy : p, dx, dz, Shade(color, (ydir > 0 ? .94f : .71f) * a));
        }
        Bitmap b = new(SW, SH, PixelFormat.Format32bppPArgb);
        var data = b.LockBits(new Rectangle(0, 0, SW, SH), ImageLockMode.WriteOnly, PixelFormat.Format32bppPArgb);
        Marshal.Copy(result, 0, data.Scan0, result.Length); b.UnlockBits(data);
        return b;
    }
}
