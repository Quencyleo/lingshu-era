using System.Numerics;
using System.Runtime.InteropServices;
namespace LingShu.Desktop;

sealed partial class VulkanWorld
{
    [StructLayout(LayoutKind.Sequential)]
    readonly record struct Vertex(Vector3 Position, Vector2 Tex, Vector4 Tint, Vector3 Style);
    Vertex[] data = new Vertex[131072];
    int count;
    readonly Dictionary<string,Rectangle> regions = [];
    OrbitCamera rig;
    int tick;
    readonly List<(Vector3 at,float size,int color,float a)> lights = [];

    public void Pack(Canvas canvas)
    {
        using var page = new Bitmap(Sheet,Sheet,PixelFormat.Format32bppPArgb);
        using (var g = Graphics.FromImage(page))
        {
            int x = 1, y = 1, line = 0;
            foreach (var id in typeof(Canvas).Assembly.GetManifestResourceNames()
                .Where(a => a.StartsWith("art/") && a.EndsWith(".png") && !a.EndsWith("starfall_range.png"))
                .Select(a => a[4..^4]).OrderByDescending(a => canvas.Image(a).Height))
            {
                var b = canvas.Image(id);
                if (x + b.Width + 1 > Sheet) { x = 1; y += line + 2; line = 0; }
                if (y + b.Height + 1 > Sheet) throw new InvalidOperationException("纹理图集空间不足");
                g.DrawImageUnscaled(b,x,y);
                regions[id] = new(x,y,b.Width,b.Height);
                x += b.Width + 2; line = Math.Max(line,b.Height);
            }
        }
        Upload(atlas,page);
    }
    void Quad(Vertex a, Vertex b, Vertex c, Vertex e)
    {
        if (count + 6 > data.Length) Array.Resize(ref data, data.Length*2);
        data[count++] = a; data[count++] = b; data[count++] = c;
        data[count++] = c; data[count++] = e; data[count++] = a;
    }
    static Vector4 Tint(int rgb, float k = 1, float alpha = 1) =>
        new((rgb >> 16 & 255) * k / 255, (rgb >> 8 & 255) * k / 255, (rgb & 255) * k / 255, alpha);
    void Surface(Vector3 a,Vector3 b,Vector3 c,Vector3 e,Vector4 tint,int mode=1)
    {
        var kind = new Vector3(0,0,mode);
        Quad(new(a,Vector2.Zero,tint,kind),new(b,Vector2.UnitX,tint,kind),new(c,Vector2.One,tint,kind),new(e,Vector2.UnitY,tint,kind));
    }
    void ScreenQuad(int mode) => Surface(default,default,default,default,Vector4.One,mode);
    void Ground(int i, bool water)
    {
        int x=i%W,y=i/W;
        Vertex Corner(float a,float b) => new(new(x+a-.5f,y+b-.5f,0),new((x+a)/W,(y+b)/H),Vector4.One,new(0,0,water?3:0));
        Quad(Corner(0,0),Corner(1,0),Corner(1,1),Corner(0,1));
    }
    // Closed, light-facing boxes in map space. The depth attachment, rather than
    // a hand-authored layer order, hides their back faces and occupants.
    void Cube(float x,float y,float z,float w,float d,float h,int color, bool lit=false)
    {
        float l=x-w/2, r=x+w/2, n=y-d/2,s=y+d/2,t=z+h;
        Vector3 a=new(l,n,t),b=new(r,n,t),c=new(r,s,t),e=new(l,s,t);
        int mode = lit ? 4 : 1;
        Surface(a,b,c,e,Tint(color,1.13f),mode);
        if (rig.Tilt == 0) return;
        Surface(a,e,new(l,s,z),new(l,n,z),Tint(color,.96f),mode);
        Surface(b,c,new(r,s,z),new(r,n,z),Tint(color,.72f),mode);
        Surface(e,c,new(r,s,z),new(l,s,z),Tint(color,.84f),mode);
        Surface(a,b,new(r,n,z),new(l,n,z),Tint(color,.64f),mode);
    }
    void Card(Vector3 at,float w,float h,float foot,Rectangle region,int mode,Vector4 tint)
    {
        Vertex V(float u,float v)
        {
            Vector2 tex = mode==5 ? new(u,v) : new((region.X+u*region.Width)/Sheet,(region.Y+v*region.Height)/Sheet);
            return new(at,tex,tint,new((u-.5f)*w,foot-(1-v)*h,mode));
        }
        Quad(V(0,0),V(1,0),V(1,1),V(0,1));
    }
    void Sprite(string id,float x,float y,float w,float z=0,float scale=1)
    {
        var rc=regions[id];
        Card(new(x,y,z),w,w*rc.Height/rc.Width*scale,.44f*rig.Fall+.04f,rc,2,Vector4.One);
    }
    void TimberWall(Valley v,int i)
    {
        int x=i%W,y=i/W;
        bool door=v.Tiles[i].B==Block.Door;
        bool Bound(int a,int b) => (uint)a<W && (uint)b<H && v.Tiles[Pos(a,b)].B.Boundary();
        bool ns=Bound(x,y-1)||Bound(x,y+1), ew=Bound(x-1,y)||Bound(x+1,y);
        bool vertical=ns && !ew;
        float h=.12f+1.54f*Math.Clamp(rig.Tilt/48,0,1);
        void Piece(float u,float offset,float baseH,float w,float d,float height,int rgb,bool lit=false)
        {
            if(vertical)Cube(x+offset,y+u,baseH*h,d,w,height*h,rgb,lit);
            else Cube(x+u,y+offset,baseH*h,w,d,height*h,rgb,lit);
        }
        Piece(0,0,0,1,.29f,1,door?0x752c2b:0x7f4536);
        if(ew&&ns)Cube(x,y,0,.29f,1,h,0x744233);
        Piece(0,0,1,1,.35f,.04f,door?0xd87539:0x375969);
        if(ew&&ns)Cube(x,y,h,.35f,1,.04f*h,0x395b67);
        Piece(0,0,1.041f,1,.048f,.011f,0xc48e57);
        if(rig.Tilt<9)return;
        Piece(0,0,0,1,.34f,.105f,0x655b5b);
        Piece(0,0,.87f,1,.36f,.073f,0x55232a);
        Piece(0,0,.94f,1,.38f,.026f,0xd0985b);
        foreach(int k in new[]{-1,1})
        {
            Piece(k*.435f,0,.10f,.098f,.38f,.82f,0x913c26);
            if(door)
            {
                Piece(k*.19f,0,.08f,.34f,.312f,.73f,0xb44120);
                Piece(k*.086f,0,.405f,.054f,.362f,.053f,0xffc64e,true);
                Piece(k*.54f,.27f,.59f,.15f,.16f,.19f,0xff7926,true);
                Piece(k*.54f,.27f,.78f,.18f,.19f,.025f,0x4f2024);
                var light = new Vector3(x+(vertical?.27f:k*.54f),y+(vertical?k*.54f:.27f),h*.69f);
                lights.Add((light,1.28f,0xff762c,.56f));
            }
        }
        if(door || (ns && ew))return;
        Piece(0,0,.31f,.73f,.304f,.47f,0xffb258,true);
        for(int n=-2;n<=2;n++)Piece(n*.116f,0,.30f,.026f,.317f,.5f,0x6b3027);
        for(int j=0;j<3;j++)Piece(0,0,.29f+j*.248f,.79f,.323f,.032f,0x56232a);
    }
    void Cover(int i,float[] heights,bool[] roofs)
    {
        int x=i%W,y=i/W;
        bool Has(int a,int b) => (uint)a<W && (uint)b<H && roofs[Pos(a,b)];
        Vector3 Node(int u,int v)
        {
            float x1=x+u-.5f, y1=y+v-.5f;
            if (!Has(x+2*u-1,y)) x1+=(2*u-1)*.17f;
            if (!Has(x,y+2*v-1)) y1+=(2*v-1)*.17f;
            return new(x1,y1,heights[x+u+(y+v)*(W+1)]);
        }
        Vector3 a=Node(0,0),b=Node(1,0),c=Node(1,1),e=Node(0,1);
        Surface(a,b,c,e,Tint(0x1c364f));
        Vector3 T(float u,float v) => Vector3.Lerp(Vector3.Lerp(a,b,u),Vector3.Lerp(e,c,u),v)+new Vector3(0,0,.014f);
        for(int j=0;j<7;j++)
        {
            float u=j/7f;
            Surface(T(u,0),T(u+.034f,0),T(u+.034f,1),T(u,1),Tint(0x486781));
            if(j%2==0)Surface(T(0,u),T(1,u),T(1,u+.028f),T(0,u+.028f),Tint(0x142d4b));
        }
        void Eave(Vector3 l,Vector3 r)
        {
            Vector3 s=new(0,0,.085f);
            Surface(l,r,r-s,l-s,Tint(0xbd6434));
            Surface(l,r,r-s*.29f,l-s*.29f,Tint(0xffbd67));
        }
        if(!Has(x-1,y))Eave(a,e);
        if(!Has(x+1,y))Eave(b,c);
        if(!Has(x,y-1))Eave(a,b);
        if(!Has(x,y+1))Eave(e,c);
    }
}
