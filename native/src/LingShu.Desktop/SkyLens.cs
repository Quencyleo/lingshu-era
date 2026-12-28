using System.Numerics;
using System.Runtime.InteropServices;

namespace LingShu.Desktop;

// A low, off-axis perspective camera looking north along the approach to the lamp.
// A tile is 14 world units. All layers (blocks, crops and the sky) use the same camera.
readonly record struct SkyLens(int Yaw, int Pitch, int Step)
{
    public const float Focal = 835;
    public float X => 21.85f;
    public float Y => 22.6f - Step * .65f;
    public float Z => .77f;
    public float Horizon => 646 + Pitch * 15;
    public float Sin => MathF.Sin(Yaw * MathF.PI / 180);
    public float Cos => MathF.Cos(Yaw * MathF.PI / 180);
    public Vector3 Project(float x, float y, float z = 0)
    {
        float dx = x - X, dy = y - Y, s = Sin, c = Cos;
        float forward = dx * s - dy * c;
        float zoom = Focal / Math.Max(.03f, forward);
        return new(720 + zoom * (dx * c + dy * s), Horizon + zoom * (Z - z), forward);
    }
    public Vector3 Sun => Project(30, -70, 33);
    public Vector3 Luna => Project(12, -70, 17);
}

sealed partial class Volume
{
    // Trace through the existing construction voxels, not a second model of the house.
    public Bitmap Perspective(SkyLens lens, int anchor)
    {
        float ox = (lens.X - (anchor % W - 4)) * 14, oy = (lens.Y - (anchor / W - 3)) * 14, oz = lens.Z * 14;
        float c = lens.Cos, s = lens.Sin;
        Array.Clear(result);
        for (int px = 0; px < SW; px++)
        {
            float x = (px * 2 + 1 - 720) / SkyLens.Focal;
            float dx = x * c + s, dy = x * s - c;
            if (Math.Abs(dx) < .00001f) dx = .00001f;
            if (dy >= -.01f) continue;
            float tx1 = -ox / dx, tx2 = (NX - ox) / dx;
            float enter = Math.Max(.01f, Math.Max((NY - oy) / dy, Math.Min(tx1, tx2))) + .001f;
            float exit = Math.Min(-oy / dy, Math.Max(tx1, tx2));
            if (exit <= enter) continue;
            for (int py = 0; py < SH; py++)
            {
                float dz = (lens.Horizon - (py * 2 + 1)) / SkyLens.Focal;
                if (Math.Abs(dz) < .00001f) dz = .00001f;
                float height = oz + enter * dz;
                if (height < 0 || height >= NZ - Z0) continue;
                int ix = (int)(ox + enter * dx), iy = (int)(oy + enter * dy), iz = (int)height;
                int ax = dx > 0 ? 1 : -1, az = dz > 0 ? 1 : -1;
                float tx = (ix + (ax > 0 ? 1 : 0) - ox) / dx, ty = (iy - oy) / dy, tz = (iz + (az > 0 ? 1 : 0) - oz) / dz;
                float bx = Math.Abs(1 / dx), by = -1 / dy, bz = Math.Abs(1 / dz);
                float t = enter, shade = .94f;
                while (t < exit && (uint)iz < NZ - Z0)
                {
                    int color = Read(ix, iy, iz);
                    if (color != 0)
                    {
                        float light = shade * Light(ix, iy, iz);
                        bool emissive = color is 0xffc768 or 0xff8122 or 0xe53820 or 0xf1ad48 or 0xffe2a0 or 0xffd46e;
                        if (emissive) light = 1.14f;
                        float fog = Math.Clamp((t - 70) / 470f, .04f, .38f);
                        float intensity = light * (1 - fog);
                        int r = Math.Min(255, (int)((color >> 16 & 255) * intensity + 195 * fog));
                        int g = Math.Min(255, (int)((color >> 8 & 255) * intensity * .92f + 146 * fog));
                        int b = Math.Min(255, (int)((color & 255) * intensity * .98f + 170 * fog));
                        result[py * SW + px] = unchecked((int)0xff000000) | (r << 16) | (g << 8) | b;
                        break;
                    }
                    if (tz < tx && tz < ty) { iz += az; t = tz; tz += bz; shade = az < 0 ? 1.23f : .48f; }
                    else if (tx < ty) { ix += ax; t = tx; tx += bx; shade = ax > 0 ? .66f : .88f; }
                    else { iy--; t = ty; ty += by; shade = .76f; }
                }
            }
        }
        Bitmap bmap = new(SW, SH, PixelFormat.Format32bppPArgb);
        var bits = bmap.LockBits(new(0, 0, SW, SH), ImageLockMode.WriteOnly, PixelFormat.Format32bppPArgb);
        try { Marshal.Copy(result, 0, bits.Scan0, result.Length); } finally { bmap.UnlockBits(bits); }
        return bmap;
    }
}
