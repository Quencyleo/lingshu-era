using System.Numerics;
namespace LingShu.Desktop;

// Subdivide an icosahedron, then use the dual mesh. The twelve original vertices
// are the pentagonal hubs. Each hub owns a real set of contiguous sun mirrors.
static class MirrorSwarm
{
    public readonly record struct Plate(Vector3 Center, Vector3[] Corners, int Sector);
    public static readonly Plate[] Shell = Construct();
    static Plate[] Construct()
    {
        float phi = (1 + MathF.Sqrt(5)) / 2;
        List<Vector3> nodes = [];
        foreach (int a in new[] {-1, 1}) foreach (int b in new[] {-1, 1})
        {
            nodes.Add(Vector3.Normalize(new(a, b * phi, 0)));
            nodes.Add(Vector3.Normalize(new(0, a, b * phi)));
            nodes.Add(Vector3.Normalize(new(b * phi, 0, a)));
        }
        List<(int A, int B, int C)> faces = [];
        bool Near(int a, int b) => Vector3.Dot(nodes[a], nodes[b]) > .44f;
        for (int a = 0; a < 12; a++)
            for (int b = a + 1; b < 12; b++)
                for (int c = b + 1; c < 12; c++)
                    if (Near(a,b) && Near(a,c) && Near(b,c)) faces.Add((a,b,c));

        Dictionary<(int,int),int> edges = [];
        int Mid(int a, int b)
        {
            var key = (Math.Min(a,b), Math.Max(a,b));
            if (edges.TryGetValue(key, out int old)) return old;
            int next = nodes.Count;
            nodes.Add(Vector3.Normalize(nodes[a] + nodes[b])); edges[key] = next;
            return next;
        }
        for (int pass = 0; pass < 2; pass++)
        {
            List<(int,int,int)> split = [];
            foreach (var (a,b,c) in faces)
            {
                int i = Mid(a,b), j = Mid(b,c), k = Mid(c,a);
                split.Add((a,i,k)); split.Add((i,b,j)); split.Add((k,j,c)); split.Add((i,j,k));
            }
            faces = split;
        }
        var tilt = Quaternion.CreateFromYawPitchRoll(.29f, .37f, -.35f);
        for (int n = 0; n < nodes.Count; n++) nodes[n] = Vector3.Transform(nodes[n], tilt);
        var polys = nodes.Select(_ => new List<Vector3>()).ToArray();
        foreach (var (a,b,c) in faces)
        {
            var v = Vector3.Normalize(nodes[a] + nodes[b] + nodes[c]);
            polys[a].Add(v); polys[b].Add(v); polys[c].Add(v);
        }
        // Face the first module toward the valley, then build around the rim.
        int[] order = Enumerable.Range(0,12).OrderByDescending(i=>nodes[i].Z + nodes[i].Y*.35f - nodes[i].X*.37f).ToArray();
        int[] hubs = [order[0],order[6],order[1],order[7],order[2],order[8],
                      order[3],order[4],order[9],order[10],order[11],order[5]];
        return nodes.Select((v,i) =>
        {
            Vector3 right = Vector3.Normalize(Vector3.Cross(Vector3.UnitY, v)), up = Vector3.Cross(v, right);
            float Phase(Vector3 p) => MathF.Atan2(Vector3.Dot(p,up), Vector3.Dot(p,right));
            Vector3[] corners = polys[i].OrderBy(Phase).ToArray();
            int sector = Array.IndexOf(hubs, hubs.MaxBy(n=>Vector3.Dot(nodes[n],v)));
            return new Plate(v, corners, sector);
        }).OrderBy(p=>p.Center.Z).ToArray();
    }
}

sealed partial class View
{
    readonly List<PointF> beacons = [];
    readonly PointF[] hubs = new PointF[ArcLimit];
    const float MirrorScale = 17250;
    static PointF Transit(Vector3 sun, double a, float band = 1)
    {
        float r = MirrorScale / sun.Z;
        float x = MathF.Cos((float)a) * 1.94f * r * band;
        float y = MathF.Sin((float)a) * .302f * r * band;
        return new(sun.X + x * .935f + y * .355f, sun.Y - x * .355f + y * .935f);
    }
    // Keep the projected geometry when the camera is stationary. Light packets travel
    // independently; building a module updates this cache, not the game clock.
    void ExcludeMoon(SkyLens cam)
    {
        if(world.Seed!=Atlas.EarthSeed)return;
        var m=cam.Luna; float r=LunarRadius(m);
        using var disk=new GraphicsPath();disk.AddEllipse(m.X-r,m.Y-r,2*r,2*r);
        d.G.SetClip(disk,CombineMode.Exclude);
    }
    void SolarArray(SkyLens cam, int built)
    {
        beacons.Clear();
        var s = cam.Sun; float r = MirrorScale / s.Z;
        var g = d.G; var old = g.Save();
        g.SmoothingMode = SmoothingMode.AntiAlias;
        ExcludeMoon(cam);
        PointF Project(Vector3 v) => new(s.X + r * v.X, s.Y + r * v.Y);
        void Path(PointF a, PointF b, int color, int opacity, float width=1)
            => g.DrawLine(d.Pen(C(color, opacity),width),a,b);
        void Belt(bool fore)
        {
            for (int i=0;i<288;i++)
            {
                if ((i<144)!=fore || (i/24+8)%12>=built) continue;
                double a=i*Math.Tau/288, b=(i+1)*Math.Tau/288;
                PointF u=Transit(s,a),v=Transit(s,b),p=Transit(s,a,.946f),q=Transit(s,b,.946f);
                int strength=fore?224:114;
                if(i%6!=5) g.FillPolygon(d.Brush(C(0x142751,fore?183:77)),new[]{u,v,q,p});
                Path(u,v,0x6cfbff,36,6);
                Path(u,v,0xa4fdff,strength,1.45f);
                Path(p,q,0xffde92,strength);
                if(i%2==0) Path(p,v,0x5dbbcb,157);
                if(i%6==0)
                {
                    Path(Transit(s,a,1.012f),Transit(s,a,.929f),0xfff5c4,strength,1.5f);
                    if(i%12==0) beacons.Add(u);
                }
            }
        }
        Belt(false);
        foreach(var f in MirrorSwarm.Shell)
        {
            var v=f.Center;
            bool core=f.Corners.Length==5;
            var center=Project(v);
            if(core) hubs[f.Sector]=center;
            if(f.Sector>=built) continue;
            bool front=v.Z>0;
            // Far scaffold is deliberately much fainter than the sun-facing mirror rims.
            if(!front && v.Z<-.38f && !core) continue;
            PointF[] rim=f.Corners.Select(Project).ToArray();
            PointF[] Inset(float k)=>rim.Select(p=>new PointF(center.X+(p.X-center.X)*k, center.Y+(p.Y-center.Y)*k)).ToArray();
            bool gold = f.Sector%3!=1;
            int tint=gold?0xffb44b:0x76f7ff;
            if(!front)
            {
                g.DrawPolygon(d.Pen(C(0xfbe4bc,85)),rim);
                if(core)d.Glow((int)center.X,(int)center.Y,12,C(0xffca64,126));
                continue;
            }
            var face=Inset(.88f);
            if(v.Z<.91f)
            {
                int alpha=(int)(144-95*v.Z);
                g.FillPolygon(d.Brush(C(gold?0xc86534:0x285589,alpha)),face);
                g.DrawPolygon(d.Pen(C(tint,169)),face);
                if (v.Z<.8f)
                {
                    var inner=Inset(.7f);
                    for(int i=0;i<face.Length;i++)
                    {
                        int j=(i+1)%face.Length;
                        if ((i+f.Sector)%4==0) continue;
                        g.FillPolygon(d.Brush(C(gold?0x83464f:0x195084,153)),new[]{face[i],face[j],inner[j],inner[i]});
                        Path(inner[i],inner[j],0xffedb3,195);
                        Path(inner[j],face[i],0xfee199,111);
                    }
                }
            }
            g.DrawPolygon(d.Pen(C(tint,34),6),rim);
            g.DrawPolygon(d.Pen(C(gold?0xffefb8:0xc3ffff,219),1.35f),rim);
            if(core)
            {
                g.DrawPolygon(d.Pen(C(0xfffbd9,243),2),Inset(.61f));
                beacons.Add(center);
            }
            for(int i=0;i<rim.Length;i++)
            {
                var a=rim[i]; var b=face[(i+1)%rim.Length];
                if(core) Path(center,a,0xffd97c,158);
                Path(a,b,0xffda89,97);
                if(i%2==0)d.Oval((int)a.X-1,(int)a.Y-1,3,3,C(0xfffedb));
            }
        }
        // Two narrow ribbons of independent mirrors beyond the collection cage.
        for(int k=0;k<216;k++)
        {
            if((k/18+3)%12>=built)continue;
            float t=k*MathF.Tau/216;
            PointF Outer(float a,float stretch=1)
            {
                float u=MathF.Cos(a)*r*1.34f*stretch,w=MathF.Sin(a)*r*.55f*stretch;
                return new(s.X+u*.724f-w*.69f,s.Y+w*.724f+u*.69f);
            }
            var a=Outer(t);var b=Outer(t+.027f);
            Path(a,b,0xffdb9f,156);
            if(k%3==0)Path(Outer(t,1.015f),Outer(t+.022f,1.015f),0xffffdc,189,2);
            if(k%18==0)beacons.Add(a);
        }
        Belt(true);
        g.Restore(old);
    }

    void Spark(int x,int y,int r,int rgb, int alpha=218)
    {
        if(x < -r || x > Width+r || y < -r || y > Height+r) return;
        d.Glow(x,y,r,C(rgb,alpha/2));d.Glow(x,y,r/3,C(rgb,alpha));
        var c=C(0xfffce6,alpha);
        d.Rule(x-r/3,y,x+r/3,y,c);d.Rule(x,y-r/2,x,y+r/2,c);
        d.Fill(x-1,y-1,3,3,c);
    }
    void ArrayLight(int parts)
    {
        var s=lens.Sun;
        int x=(int)s.X,y=(int)s.Y;
        d.Glow(x,y,144,C(0xffa242,73));
        d.Glow(x,y,88,C(0xffd15d,186));d.Glow(x,y,51,C(0xffffdb,223));
        d.Glow(x,y,44,C(0xfffeeb,230));
        d.Oval(x-20,y-20,40,40,C(0xfffdea));
        var state=d.G.Save();
        ExcludeMoon(lens);
        for(int i=0;i<beacons.Count;i++)
        {
            var p=beacons[i];
            float wave=.5f+.5f*MathF.Cos(i*5+anim*.0023f);
            Spark((int)p.X,(int)p.Y,(int)(12+23*wave),i%3==0?0x6affff:0xffd468,171+(int)(80*wave));
        }
        for(int j=0;j<6;j++)
        {
            for(int i=0;i<23;i++)
            {
                double a=(j/6d+anim/29800d-i/1055d+1)%1;
                if((8+(int)(12*a))%12>=parts)continue;
                var p=Transit(s,a*Math.Tau);
                if(i==0)Spark((int)p.X,(int)p.Y,24,0x72eaff);
                else d.Fill((int)p.X,(int)p.Y,3,2,C(0x93faff,213-i*9));
            }
        }
        d.G.Restore(state);
        if(parts==ArcLimit) d.Glow(x,y,215,C(0xffbc68,33+(int)(23*Math.Cos(anim*.0026))));
    }
}
