using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;
using UnityEngine.Rendering;
using LingShu.Game;
using static LingShu.Game.Valley;
using Land=LingShu.Game.Terrain;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        sealed class Surface
        {
            readonly List<Vector3> xyz=new List<Vector3>();
            readonly List<Vector2> uv=new List<Vector2>();
            readonly List<Color32> tint=new List<Color32>();
            readonly List<int> triangles=new List<int>();
            public void Face(Vector3 a,Vector3 b,Vector3 c,Vector3 d,Color32 color)
            {
                int k=xyz.Count;
                xyz.Add(a);xyz.Add(b);xyz.Add(c);xyz.Add(d);
                uv.Add(Vector2.zero);uv.Add(Vector2.up);uv.Add(Vector2.one);uv.Add(Vector2.right);
                for(int j=0;j<4;j++)tint.Add(color);
                triangles.Add(k);triangles.Add(k+1);triangles.Add(k+2);triangles.Add(k);triangles.Add(k+2);triangles.Add(k+3);
            }
            public void SurfaceTint(Vector3 a,Vector3 b,Vector3 c,Vector3 d,Color32 ca,Color32 cb,Color32 cc,Color32 cd)
            {
                int i=tint.Count;
                Face(a,b,c,d,ca);
                tint[i+1]=cb;tint[i+2]=cc;tint[i+3]=cd;
            }
            public void Box(float x,float z,float y,float w,float d,float h,int rgb)
            {
                float l=x-w/2, r=x+w/2, s=z-d/2, n=z+d/2;
                Vector3 a=new Vector3(l,y,s), b=new Vector3(l,y,n), c=new Vector3(r,y,n), e=new Vector3(r,y,s);
                Vector3 t=Vector3.up*h;
                Color32 color=Ink(rgb);
                Face(a+t,b+t,c+t,e+t,color);Face(b,b+t,a+t,a,color);
                Face(a,a+t,e+t,e,color);Face(e,e+t,c+t,c,color);
                Face(c,c+t,b+t,b,color);Face(e,c,b,a,color);
            }
            public bool Empty=>xyz.Count==0;
            public void Clear(){xyz.Clear();uv.Clear();tint.Clear();triangles.Clear();}
            public Mesh Bake()
            {
                Mesh m=new Mesh();
                if(xyz.Count>65535)m.indexFormat=IndexFormat.UInt32;
                m.SetVertices(xyz);m.SetUVs(0,uv);m.SetColors(tint);m.SetTriangles(triangles,0);
                m.RecalculateNormals();m.RecalculateBounds(); return m;
            }
        }
        static Color32 Ink(int c) => new Color32((byte)(c>>16),(byte)(c>>8),(byte)c,255);
        static Vector3 Pos3(int i,float y=0) => new Vector3(i%W,y,-(i/W));
        readonly Dictionary<string,Texture2D> textures=new Dictionary<string,Texture2D>();
        readonly Dictionary<string,Material> materials=new Dictionary<string,Material>();
        readonly Dictionary<string,Surface> surfaces=new Dictionary<string,Surface>();
        readonly List<Mesh> transientMeshes=new List<Mesh>();
        readonly List<Bounds> obstructions=new List<Bounds>();
        readonly List<(int cell,MeshRenderer sprite)> animated=new List<(int,MeshRenderer)>();
        readonly Dictionary<string,MeshRenderer> actors=new Dictionary<string,MeshRenderer>();
        readonly List<string> vanished=new List<string>();
        readonly HashSet<string> present=new HashSet<string>();
        Transform scenery,ceiling;
        LineRenderer outline;
        Light lampLight;
        Shader jade;
        static readonly int[] grasses={0,1,2,5,6,11,12,18,21,22,26,30};
        Texture2D Picture(string id)
        {
            if(textures.TryGetValue(id,out var found))return found;
            using(var f=typeof(Valley).Assembly.GetManifestResourceStream("art/"+id+".png"))
            {
                if(f==null)throw new FileNotFoundException("Sprite "+id);
                using(var ms=new MemoryStream())
                {
                    f.CopyTo(ms);
                    var t=new Texture2D(2,2,TextureFormat.RGBA32,false);
                    if(!t.LoadImage(ms.ToArray(),true))throw new InvalidDataException(id);
                    t.name=id;t.filterMode=FilterMode.Point;t.wrapMode=TextureWrapMode.Clamp;
                    textures.Add(id,t);return t;
                }
            }
        }
        Material Paint(string id)
        {
            if(materials.TryGetValue(id,out Material m))return m;
            m=new Material(jade){name=id,enableInstancing=true};
            int finish=id=="meadow"?-2:id=="leaf"?6:id=="slate"?7:id=="alloy"?1:id=="timber"?2:id=="brass"?3:id=="masonry"?4:id=="lacquer"?5:id=="solid"||id=="lamp"?0:-1;
            m.SetFloat("_Finish",finish);
            if(finish==-1)m.mainTexture=Picture(id);
            m.SetFloat("_Glow",id=="lamp"?.30f:id.EndsWith("_lit")?.32f:.01f);
            if(id.StartsWith("water"))m.SetFloat("_Water",1f);
            materials.Add(id,m);return m;
        }
        Surface Layer(string id)
        {
            if(!surfaces.TryGetValue(id,out var value))surfaces[id]=value=new Surface();
            return value;
        }
        void InitArt()
        {
            jade=Resources.Load<Shader>("Jade");
            lampLight=PointLight(transform, Pos3(Home,1.1f),new Color(.5f,1,.94f),4.6f);
            outline=new GameObject("Cell").AddComponent<LineRenderer>();
            outline.positionCount=4;outline.loop=true;outline.widthMultiplier=.046f;
            outline.sharedMaterial=new Material(Shader.Find("Sprites/Default"));
            outline.shadowCastingMode=ShadowCastingMode.Off;
        }
        Light PointLight(Transform root,Vector3 pos,Color color,float range)
        {
            var l=new GameObject("Lantern").AddComponent<Light>();
            l.transform.SetParent(root,false);l.transform.position=pos;l.type=LightType.Point;
            l.shadows=LightShadows.None;l.color=color;l.range=range;l.intensity=1.28f;return l;
        }
        MeshRenderer Draw(Transform root,string id,Mesh mesh)
        {
            var node=new GameObject(id);node.transform.SetParent(root,false);
            node.AddComponent<MeshFilter>().sharedMesh=mesh;
            var r=node.AddComponent<MeshRenderer>();r.sharedMaterial=Paint(id);
            r.shadowCastingMode=ShadowCastingMode.TwoSided;r.receiveShadows=true;
            return r;
        }
        bool Boundary(int x,int y) => x>=0&&x<W&&y>=0&&y<H&&game.Tiles[Pos(x,y)].B.Boundary();
        void Wall(int i,bool door)
        {
            int x=i%W,y=i/W;
            bool ew=Boundary(x-1,y)||Boundary(x+1,y),ns=Boundary(x,y-1)||Boundary(x,y+1);
            bool vert=ns&&!ew;
            obstructions.Add(new Bounds(Pos3(i,.92f),new Vector3(vert?.6f:1.12f,1.95f,ns?1.12f:.6f)));
            int mask=WallSide(x,y);
            bool alloy=game.Tiles[i].B is Block.SteelDoor or Block.SteelWall;
            void Part(float u,float z,float bottom,float w,float d,float height,int color,bool glow=false)
            {
                var s=Partition(mask,glow?1:0);
                if(vert)s.Box(x+z,-y+u,bottom,d,w,height,color);
                else s.Box(x+u,-y+z,bottom,w,d,height,color);
            }
            Sill(Layer("solid"),x,y,alloy);
            WallSection(Partition(mask,2),x,-y,vert,ew&&ns,alloy,door);
            if(alloy){SteelWallParts(mask,x,-y,vert,ew&&ns,door);return;}
            Part(0,0,0,1,.23f,1.5f,door?0x923d26:0x80412d);
            Part(0,0,0,1,.34f,.15f,0x51434b);
            Part(0,0,.12f,1,.37f,.059f,0xaa8161);
            Part(0,0,.46f,1,.3f,.051f,0x52271e);
            Part(0,0,1.29f,1,.32f,.067f,0x52271e);
            Part(0,0,1.49f,1,.39f,.18f,0x254359);
            Part(0,0,1.66f,1,.10f,.06f,0x487a80);
            Part(0,0,1.39f,1,.32f,.062f,0xe3a870);
            if(ew&&ns)
            {
                Partition(mask,0).Box(x,-y,0,.32f,1,1.52f,0x64352c);
                Partition(mask,0).Box(x,-y,1.51f,.39f,1,.16f,0x254359);
            }
            foreach(int j in new[]{-1,1})
            {
                Part(j*.43f,0,.13f,.103f,.35f,1.33f,0x9b4221);
                Part(j*.43f,0,.04f,.151f,.4f,.19f,0x524548);
                Part(j*.43f,0,.225f,.163f,.412f,.046f,0xb5854e);
                Part(j*.43f,0,1.29f,.152f,.42f,.12f,0x783029);
                Part(j*.43f,0,1.4f,.202f,.51f,.06f,0xc78644);
                if(!door)continue;
                Part(.188f*j,0,.14f,.34f,.27f,1.16f,0xb8532f);
                Part(.08f*j,0,.7f,.06f,.30f,.095f,0xfbd080);
                Part(.58f*j,-.28f,1.03f,.17f,.17f,.31f,0xff6b29,true);
                Part(.58f*j,-.28f,.84f,.025f,.025f,.16f,0xbf4021);
                Part(.58f*j,-.28f,1.17f,.18f,.18f,.017f,0xb1441e);
                Part(.58f*j,-.28f,1.35f,.035f,.035f,.16f,0x613332);
                Part(.58f*j,-.28f,1.33f,.21f,.21f,.05f,0x603326);
                Part(.58f*j,-.28f,.98f,.18f,.18f,.05f,0x70332b);
            }
            if(door)
            {
                Part(0,-.19f,0,.9f,.63f,.073f,0x997659);
                Part(0,-.14f,.07f,.82f,.39f,.064f,0xb69a75);
                Part(0,-.147f,.24f,.69f,.03f,.04f,0x652d22);
                Part(0,-.147f,.89f,.69f,.03f,.04f,0x652d22);
                Part(0,-.159f,.13f,.04f,.03f,1.17f,0x632820);
                Part(0,-.22f,1.34f,.56f,.11f,.205f,0xd19951);
                Part(0,-.23f,1.34f,.52f,.12f,.173f,0x173b41);
                for(int k=-1;k<=1;k++)Part(k*.092f,-.3f,1.407f,.042f,.03f,.055f,0xe5ae58);
                PointLight(scenery,Pos3(i,1)+(vert?Vector3.left:Vector3.back)*.64f,new Color(1,.45f,.11f),2.25f);return;
            }
            if(ew&&ns)return;
            Part(0,0,.54f,.74f,.24f,.72f,0xffaa53,true);
            for(int k=-2;k<=2;k++)Part(.13f*k,0,.185f,.016f,.245f,.27f,0x592c27);
            for(int n=-2;n<=2;n++)Part(.125f*n,0,.49f,.035f,.27f,.79f,0x632825);
            for(int n=0;n<=2;n++)Part(0,0,.50f+n*.36f,.78f,.28f,.05f,0x562226);
        }
        void Roof()
        {
            var covered=new bool[W*H];var metal=new bool[W*H];
            for(int i=0;i<W*H;i++)
            {
                covered[i]=game.Covered[i];metal[i]=covered[i]&&game.Tiles[i].Roof==Ceiling.Panel;
                if(!game.Tiles[i].B.Boundary())continue;
                for(int u=Math.Max(0,i%W-1);u<=Math.Min(W-1,i%W+1);u++)
                for(int v=Math.Max(0,i/W-1);v<=Math.Min(H-1,i/W+1);v++)
                {
                    int neighbor=Pos(u,v);
                    covered[i]|=game.Covered[neighbor];
                    metal[i]|=game.Covered[neighbor]&&game.Tiles[neighbor].Roof==Ceiling.Panel;
                }
            }
            bool Roofed(int x,int y) => x>=0&&x<W&&y>=0&&y<H&&covered[Pos(x,y)]&&!metal[Pos(x,y)];
            var mesh=new Surface();
            Vector3 Peak(int x,int y)
            {
                int n=(Roofed(x-1,y-1)?1:0)+(Roofed(x,y-1)?1:0)+(Roofed(x-1,y)?1:0)+(Roofed(x,y)?1:0);
                float h=1.78f+(n==1?.214f:0);
                for(int j=1;j<=5;j++)
                {
                    bool solid=true;
                    for(int a=-j;a<j&&solid;a++)for(int b=-j;b<j;b++)if(!Roofed(x+a,y+b)){solid=false;break;}
                    if(!solid)break;
                    h+=j==1?.29f:.52f;
                }
                return new Vector3(x-.5f,h,.5f-y);
            }
            for(int i=0;i<covered.Length;i++)
            {
                if(!covered[i])continue;
                int x=i%W,y=i/W;
                if(metal[i]){WorkshopRoof(mesh,metal,x,y);continue;}
                var a=Peak(x,y);var b=Peak(x+1,y);var c=Peak(x+1,y+1);var d=Peak(x,y+1);
                if(!Roofed(x-1,y)){a.x-=.18f;d.x-=.18f;}
                if(!Roofed(x+1,y)){b.x+=.18f;c.x+=.18f;}
                if(!Roofed(x,y-1)){a.z+=.18f;b.z+=.18f;}
                if(!Roofed(x,y+1)){c.z-=.18f;d.z-=.18f;}
                Vector3 P(float u,float v) => Vector3.Lerp(Vector3.Lerp(a,b,u),Vector3.Lerp(d,c,u),v);
                for(int k=0;k<7;k++)
                {
                    float t=k/7f,w=(k+1)/7f;
                    var rise=Vector3.up*.038f;
                    mesh.Face(P(t,0),P(w,0),P(w,1),P(t,1),Ink(0x19324a));
                    mesh.Face(P(t,0)+rise,P(t+.041f,0),P(t+.041f,1),P(t,1)+rise,Ink(0x326578));
                }
                // Cap the ridge along the local roof, without assuming a rectangular room.
                // A two-cell-wide crown has a flat strip. Cap the centre rather than
                // leaving a line of bare flat tiles where the two pitches meet.
                if(a.y>2.45f&&a.y==b.y&&a.y==c.y&&a.y==d.y&&Peak(x,y-1).y<a.y&&Peak(x,y+2).y<d.y)
                {
                    var p=(a+c)*.5f;
                    mesh.Box(p.x,p.z,p.y+.019f,1.03f,.243f,.12f,0x164459);
                    mesh.Box(p.x,p.z,p.y+.132f,1.015f,.133f,.074f,0x468480);
                    foreach(int sign in new[]{-1,1})
                    {
                        float edge=p.x+.45f*sign;
                        mesh.Box(edge,p.z,p.y+.112f,.092f,.235f,.084f,0xbc7b33);
                        if(Peak(x+(sign<0?-1:2),y).y>=p.y)continue;
                        mesh.Box(edge+.131f*sign,p.z,p.y+.151f,.301f,.195f,.105f,0x235764);
                        mesh.Box(edge+.238f*sign,p.z,p.y+.247f,.121f,.166f,.133f,0xd99c48);
                        mesh.Box(edge+.291f*sign,p.z,p.y+.369f,.08f,.115f,.124f,0xffd47e);
                    }
                }
                if(d.y>2.5f&&c.y>2.5f&&d.y>a.y&&Peak(x,y+2).y<d.y)
                {
                    var mid=(d+c)*.5f;
                    mesh.Box(mid.x,mid.z,mid.y+.018f,1.04f,.157f,.102f,0x163342);
                    mesh.Box(mid.x,mid.z,mid.y+.12f,1.04f,.088f,.049f,0x417b78);
                    foreach(int side in new[]{-1,1})
                    {
                        float edge=mid.x+side*.501f;
                        mesh.Box(edge,mid.z,mid.y+.105f,.064f,.14f,.08f,0xffbd63);
                    }
                }
                if(a.y>2.5f&&d.y>2.5f&&b.y<a.y&&Peak(x-1,y).y<a.y)
                {
                    var mid=(a+d)*.5f;
                    mesh.Box(mid.x,mid.z,mid.y+.018f,.159f,1.04f,.102f,0x163342);
                    mesh.Box(mid.x,mid.z,mid.y+.12f,.087f,1.04f,.049f,0x417b78);
                }
                void Eave(Vector3 l,Vector3 r)
                {
                    var h=Vector3.down*.105f;
                    mesh.Face(l,r,r+h,l+h,Ink(0x85432c));
                    mesh.Face(l+h,r+h,r+1.53f*h,l+1.53f*h,Ink(0x1e4246));
                    mesh.Face(l-h*.28f,r-h*.28f,r,l,Ink(0xffcf84));
                }
                if(!Roofed(x,y-1))Eave(a,b);
                if(!Roofed(x,y+1))Eave(c,d);
                if(!Roofed(x-1,y))Eave(d,a);
                if(!Roofed(x+1,y))Eave(b,c);
            }
            var roofMesh=mesh.Bake();transientMeshes.Add(roofMesh);
            ceiling=Draw(scenery,"solid",roofMesh).transform;ceiling.name="Roof coverage";
        }
    }
}
