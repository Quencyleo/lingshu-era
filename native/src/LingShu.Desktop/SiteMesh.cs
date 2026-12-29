using System.Numerics;
namespace LingShu.Desktop;

sealed partial class View
{
    readonly bool[] canopy = new bool[W * H];
    readonly float[] roofLift = new float[(W + 1) * (H + 1)];
    bool Tiled(int x, int y) => (uint)x < W && (uint)y < H && canopy[Pos(x, y)];
    // Extend only roofs that are really supported in the simulation. The same
    // mesh works on player-added rooms, dismantled rooms and moving hulls.
    void RoofMesh()
    {
        for (int i = 0; i < W * H; i++)
        {
            int x = i % W, y = i / W;
            bool roof = world.Covered[i];
            if (!roof && Bound(x, y))
            {
                for (int v = Math.Max(0, y - 1); v <= Math.Min(H - 1, y + 1) && !roof; v++)
                    for (int u = Math.Max(0, x - 1); u <= Math.Min(W - 1, x + 1); u++)
                        if (world.Covered[Pos(u, v)]) { roof = true; break; }
            }
            canopy[i] = roof;
        }
        for (int y = 0; y <= H; y++)
        for (int x = 0; x <= W; x++)
        {
            int count = (Tiled(x - 1, y - 1) ? 1 : 0) + (Tiled(x - 1, y) ? 1 : 0)
                + (Tiled(x, y - 1) ? 1 : 0) + (Tiled(x, y) ? 1 : 0);
            int inset = 0;
            if (count == 4)
            {
                for (int r = 1; r <= 4; r++)
                {
                    bool full = true;
                    for (int j = y - r; j < y + r && full; j++)
                    for (int i = x - r; i < x + r; i++)
                        if (!Tiled(i, j)) { full = false; break; }
                    if (!full) break;
                    inset++;
                }
            }
            roofLift[y * (W + 1) + x] = 1.73f + inset * .37f + (count == 1 ? .18f : 0);
        }
    }
    static PointF Corner(Vector3 v) => new(v.X, v.Y);
    void Panel(Vector3 a, Vector3 b, Vector3 c, Vector3 e, Color shade)
    {
        if (Math.Min(Math.Min(a.Z, b.Z), Math.Min(c.Z, e.Z)) < .38f) return;
        PointF[] p = [Corner(a), Corner(b), Corner(c), Corner(e)];
        d.G.FillPolygon(d.Brush(shade), p);
    }
    void Beam(Vector3 a, Vector3 b, int rgb, int size, int alpha = 255)
    {
        if (a.Z < .38f || b.Z < .38f) return;
        d.G.DrawLine(d.Pen(C(rgb, alpha), Math.Clamp(size, 1, 18)), Corner(a), Corner(b));
    }
    void BuildingTile(OrbitCamera camera, int i, int px)
    {
        int x = i % W, y = i / W;
        var t = world.Tiles[i];
        bool rock = t.T is Terrain.Rock or Terrain.Ore;
        bool door = t.B == Block.Door;
        int code = Atlas.Hash(x, y, world.MapSeed);
        float raise = Math.Clamp(camera.Tilt / 47, 0, 1);
        float h = (rock ? .68f + (code % 14) / 24f : 1.74f) * raise;
        bool ns = Bound(x, y + 1) || Bound(x, y - 1);
        bool ew = Bound(x + 1, y) || Bound(x - 1, y);
        float rx = rock ? .5f : ew || !ns ? .5f : .16f;
        float ry = rock ? .5f : ns || !ew ? .5f : .16f;
        Vector3 At(float u, float v, float z) => camera.Project(x + rx * u, y + ry * v, z * h);
        void Side(float u, float v, float du, float dv, bool east)
        {
            Vector3 P(float a, float b) => At(u + du * a, v + dv * a, b);
            void Patch(float l, float r, float b, float top, int rgb) => Panel(P(l,b), P(r,b), P(r,top), P(l,top), C(rgb));
            if (rock)
            {
                Patch(0, 1, 0, 1, east ? 0x394053 : 0x505566);
                Patch(.13f,.51f,.19f,.97f,0x424855); Patch(.51f,.92f,.06f,.88f,0x343952);
                Patch(.18f,.87f,.48f,.54f,0x5b5864); return;
            }
            Patch(0,1,0,1,east ? 0x582c36 : 0x803933);
            Patch(0,1,0,.1f,0x403948); Patch(0,1,.1f,.15f,0x957668);
            Patch(0,1,.84f,.94f,0x512530); Patch(0,1,.92f,.96f,0xc46a3a);
            if (east ? ry > .25f : rx > .25f)
            {
                if (door)
                {
                    bool open = world.People.Any(p => p.Trip == 0 && p.At == i) || world.Bots.Any(b => b.At == i);
                    Patch(.08f,.92f,.03f,.89f,open ? 0x371e2e : 0x9b3d25);
                    if (!open)
                    {
                        Patch(.48f,.52f,.05f,.89f,0x321b28);
                        Patch(.33f,.39f,.39f,.45f,0xf5ae4f); Patch(.61f,.67f,.39f,.45f,0xf5ae4f);
                    }
                }
                else
                {
                    Patch(.1f,.91f,.29f,.81f,0x2c1b31); Patch(.14f,.87f,.33f,.77f,0xffb964);
                    Patch(.12f,.91f,.52f,.56f,0x663028);
                    for (int n = 1; n < 4; n++) Patch(.12f + n * .18f, .16f + n * .18f, .31f, .79f, 0x743830);
                }
            }
            Patch(0,.07f,.12f,.97f,0xb95632); Patch(.94f,1,.11f,.97f,0x421e30);
        }
        if (camera.Sin > 0) Side(-1,-1,0,2,true); else Side(1,-1,0,2,true);
        if (camera.Cos > 0) Side(-1,1,2,0,false); else Side(-1,-1,2,0,false);
        var a = At(-1,-1,1); var b = At(1,-1,1); var c = At(1,1,1); var e = At(-1,1,1);
        Panel(a,b,c,e,C(rock ? 0x788279 : 0x38505a));
        Beam(a,b,rock ? 0xb9b197 : 0xd5a06b,px/19);
        Beam(e,c,rock ? 0x616a67 : 0x20212f,px/20);
        if (rock) Panel(At(-.8f,-.85f,1),At(.65f,-.85f,1),At(.35f,.28f,1),At(-.85f,.55f,1),C(0x949686));
        if (door && raise > .42f)
        {
            foreach (int side in new[]{-1,1})
            {
                var q = VerticalDoor(i) ? At(1.2f,side,.76f) : At(side,1.2f,.76f);
                if (q.Z <= 1) continue;
                int r = Math.Clamp(px / 10, 3, 26);
                d.Oval((int)q.X-r,(int)q.Y-r,r*2,r*2+3,C(0xe75733));
                d.Glow((int)q.X,(int)q.Y,r*4,C(0xff8835,163));
                d.Fill((int)q.X-r/3,(int)q.Y-r/2,r, r+2,Gold);
            }
        }
    }
    void Shingles(OrbitCamera camera, int i, int px)
    {
        int x = i % W, y = i / W;
        int at = x + y * (W + 1);
        Vector3 TopAt(int u, int v)
        {
            float dx = x + u - .5f, dy = y + v - .5f;
            if (!Tiled(x + 2 * u - 1, y)) dx += (2 * u - 1) * .18f;
            if (!Tiled(x, y + 2 * v - 1)) dy += (2 * v - 1) * .18f;
            return camera.Project(dx, dy, roofLift[at + u + v * (W + 1)]);
        }
        var a = TopAt(0,0); var b = TopAt(1,0); var c = TopAt(1,1); var e = TopAt(0,1);
        int alpha = Math.Clamp((int)((camera.Tilt - 47) * 15), 0, 255);
        Panel(a,b,c,e,C(0x243352,alpha));
        int line = Math.Clamp(px / 40, 1, 6);
        for (int j = 0; j <= 8; j++)
        {
            float k = j / 8f;
            Beam(Vector3.Lerp(a,b,k),Vector3.Lerp(e,c,k),j%2==0?0x56808f:0x344b70,line,alpha);
            if (j%2==0) Beam(Vector3.Lerp(a,e,k),Vector3.Lerp(b,c,k),0x1c2944,line,alpha);
        }
        void Trim(Vector3 l, Vector3 r)
        {
            Beam(l,r,0x251e33,line * 4,alpha);
            Beam(l,r,0xb2683f,line * 2,alpha);
            Beam(l,r,0xffc175,line,alpha);
        }
        if (!Tiled(x-1,y)) Trim(a,e);
        if (!Tiled(x+1,y)) Trim(b,c);
        if (!Tiled(x,y-1)) Trim(a,b);
        if (!Tiled(x,y+1)) Trim(e,c);
    }
}
