using System.Numerics;
namespace LingShu.Desktop;

// Every sample, including the cursor ray, is relative to one point on the
// simulation grid. Grid coordinates name tile centres; +Y goes south.
readonly record struct OrbitCamera(float X, float Y, int Tile, float Heading, float Tilt, bool Wide)
{
    public const float Focal = 808;
    public readonly float Sin = MathF.Sin(Heading * MathF.PI / 180), Cos = MathF.Cos(Heading * MathF.PI / 180);
    public readonly float Rise = MathF.Sin(Tilt * MathF.PI / 180), Fall = MathF.Cos(Tilt * MathF.PI / 180);
    public float Size => Tile * (1 + 1.04f * Rise * Rise * Rise * Rise);
    public float Distance => Focal / Size;
    public float MidX => Wide ? Width * .5f : Edge * .5f;
    public float MidY => (Wide ? Height * .5f : (Top + Bottom) * .5f) + (Wide ? 274 : 210) * Rise * Rise * Rise;
    public float Horizon => MidY - Focal * Fall / Math.Max(.001f, Rise);
    public Rectangle Area => Wide ? new(0, 0, Width, Height) : new(0, Top, Edge, Bottom - Top);
    public float Forward(float x, float y) => (x - X) * Sin - (y - Y) * Cos;
    public Vector3 Project(float x, float y, float z = 0)
    {
        float away = Forward(x, y);
        float depth = Distance + away * Rise - z * Fall;
        float zoom = Focal / Math.Max(.18f, depth);
        return new(MidX + ((x - X) * Cos + (y - Y) * Sin) * zoom, MidY - (away * Fall + z * Rise) * zoom, depth);
    }
    public Vector2 Ground(float x, float y)
    {
        float up = MidY - y;
        float divisor = Focal * Fall - up * Rise;
        if (divisor < .001f) return new(float.NaN, float.NaN);
        float away = up * Distance / divisor;
        float across = (x - MidX) * (Distance + away * Rise) / Focal;
        return new(X + Cos * across + Sin * away, Y + Sin * across - Cos * away);
    }
}

sealed partial class View
{
    const float EyeTilt = 83.5f;
    float yaw, tiltAngle, fromTilt, toTilt, fromYaw;
    int motion = -1;
    bool panoramic;
    public bool AtGround => motion >= 0 || tiltAngle != 0 || yaw != 0;
    bool InPerspective => AtGround || panoramic;
    OrbitCamera Rig => new((float)focusX, (float)focusY, tile, yaw, tiltAngle, panoramic);
    public void SkyPreset() { CameraStart(); tiltAngle = EyeTilt; }
    void Level()
    {
        yaw = tiltAngle = toTilt = 0; motion = -1; panoramic = false;
        silhouettes.Clear();
    }
    void SkyOpen()
    {
        if (world.Away) { Show("请先回到山谷"); return; }
        if (roofs || helm >= 0) { Show("请先退出屋顶或移泊操作"); return; }
        fromTilt = tiltAngle; fromYaw = yaw; motion = anim;
        toTilt = fromTilt > 10 ? 0 : EyeTilt;
    }
    void AnimateOrbit()
    {
        if (motion < 0) return;
        float t = Math.Clamp((anim - motion) / 900f, 0, 1);
        float u = t * t * (3 - 2 * t);
        tiltAngle = fromTilt + (toTilt - fromTilt) * u;
        if (toTilt == 0) yaw = fromYaw * (1 - u);
        if (t >= 1) { motion = -1; tiltAngle = toTilt; if (toTilt == 0) yaw = 0; }
    }
    public void Orbit(float horizontal, float vertical)
    {
        if (!Live || world.Away || roofs || helm >= 0) return;
        motion = -1;
        yaw = (float)Math.IEEERemainder(yaw + horizontal, 360);
        tiltAngle = Math.Clamp(tiltAngle + vertical, 0, EyeTilt);
        silhouettes.Clear();
    }
    bool CameraKey(Keys key)
    {
        if (world.Away || roofs || helm >= 0) return false;
        switch (key)
        {
            case Keys.Escape when panoramic: panoramic = false; return true;
            case Keys.Escape when AtGround && hand < 0 && tool == Block.None: Level(); return true;
            case Keys.H: panoramic = !panoramic; return true;
            case Keys.Home:
                yaw = 0; cx = 21; cy = 15; tile = 58; motion = -1;
                if (tiltAngle > 0) tiltAngle = EyeTilt;
                return true;
            case Keys.Q: case Keys.Left: Orbit(-8, 0); return true;
            case Keys.E: case Keys.Right: Orbit(8, 0); return true;
            case Keys.Up: Orbit(0, 7); return true;
            case Keys.Down: Orbit(0, -7); return true;
            case Keys.B when tiltAngle > 55 || (motion >= 0 && toTilt > 55):
                string issue = world.ArcIssue();
                if (issue == "") send(new(Op.RaiseArc)); else Show(issue);
                return true;
            default: return false;
        }
    }
    readonly List<(Rectangle rect, int id)> silhouettes = [];
    int PickWorld(int x, int y)
    {
        var rig = Rig;
        if (!rig.Area.Contains(x, y)) return -1;
        if (tool == Block.None)
            for (int n = silhouettes.Count - 1; n >= 0; n--)
                if (silhouettes[n].rect.Contains(x, y)) return silhouettes[n].id;
        var p = rig.Ground(x, y);
        if (!(p.X >= -.5f && p.Y >= -.5f && p.X < W - .5f && p.Y < H - .5f)) return -1;
        return Pos((int)(p.X + .5f), (int)(p.Y + .5f));
    }
}
