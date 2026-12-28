using System;
using UnityEngine;
using LingShu.Game;
using static LingShu.Game.Valley;
using Land=LingShu.Game.Terrain;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        readonly System.Collections.Generic.List<(int tile,Transform transform)> props=new System.Collections.Generic.List<(int,Transform)>();
        // Only the inner cells are playable. Carry the edge's river and forest down a
        // shallow slope so a low camera sees the real skyline, not the back of a box.
        void Foothills()
        {
            int seed=game.MapSeed;
            float Alt(int x,int y)
            {
                float rim=Mathf.Max(Mathf.Max(-x,x-W),Mathf.Max(-y,y-H));
                float t=Mathf.SmoothStep(0,1,Mathf.Clamp01(rim/7));
                return -.019f+t*(Mathf.PerlinNoise(x*.117f+32,y*.117f+42)*1.86f-.76f)
                    -Mathf.Max(0,rim-9)*.23f;
            }
            const int margin=15;
            for(int y=-margin;y<H+margin;y++)
            for(int x=-margin;x<W+margin;x++)
            {
                if(x>=0&&y>=0&&x<W&&y<H)continue;
                int key=Atlas.Hash(x,y,seed);
                int cell=Pos(Mathf.Clamp(x,0,W-1),Mathf.Clamp(y,0,H-1));
                bool wet=game.Tiles[cell].T==Land.Water;
                float a=Alt(x,y+1),b=Alt(x,y),c=Alt(x+1,y),d=Alt(x+1,y+1);
                if(wet){a-=.056f;b-=.056f;c-=.056f;d-=.056f;}
                var soil=Layer(wet?"water_"+key%4:"grass_"+grasses[key%grasses.Length]);
                soil.Face(new Vector3(x-.5f,a,-y-.5f),new Vector3(x-.5f,b,-y+.5f),
                    new Vector3(x+.5f,c,-y+.5f),new Vector3(x+.5f,d,-y-.5f),Ink(0x78999a));
                if(wet||key%8!=0)continue;
                Tree(-1,key%5==0?0:1,new Vector3(x,(a+b+c+d)*.25f-.073f,-y),1.63f+.08f*(key%14),key);
            }
        }
        void Outcrop(Surface s,float x,float z,float height,int seed,bool ore)
        {
            void Rock(float cx,float cz,float size,float h,int offset)
            {
                const int sides=7;
                float step=-Mathf.PI*2/sides;
                Vector3 Vertex(int j,float radius)
                {
                    float angle=(j%sides)*step+(offset%17)*.135f;
                    float len=radius*size*(.89f+Atlas.Hash(j%sides,offset,seed)%15*.012f);
                    return new Vector3(Mathf.Cos(angle)*len,0,Mathf.Sin(angle)*len);
                }
                var origin=new Vector3(cx,-.024f,cz);
                var centre=origin+new Vector3(.045f,h,-.047f);
                for(int n=0;n<sides;n++)
                {
                    var a=Vertex(n,1);var b=Vertex(n+1,1);
                    var u=origin+a*.92f+Vector3.up*(h*.55f);
                    var v=origin+b*.92f+Vector3.up*(h*.55f);
                    var r=centre+a*.64f+Vector3.up*(a.x*.19f);
                    var t=centre+b*.64f+Vector3.up*(b.x*.19f);
                    s.Face(origin+a,origin+b,v,u,Ink((seed+n)%2==0?0x35434f:0x3d4a53));
                    s.Face(u,v,t,r,Ink((n+offset)%3==0?0x536773:0x607582));
                    var shade=ore?0x699499:((seed+offset)%4==0?0x708689:0x798962);
                    s.Face(centre,r,t,centre,Ink(shade));
                }
            }
            Rock(x-.07f,z+.045f,.535f,height,seed%11);
            Rock(x+.27f,z-.225f,.31f,height*.51f,11+seed%7);
            Rock(x-.29f,z-.315f,.195f,height*.24f,19+seed%5);
        }
        // Construction should not regenerate the river banks, distant hills and every
        // individual tree on each mouse movement. A harvest, a bridge or a new map still
        // invalidates the terrain. Keep obstruction data alongside the corresponding mesh.
        Transform landscape;
        int terrainSeed;
        readonly int[] terrainKeys=new int[W*H];
        readonly System.Collections.Generic.List<Mesh> terrainMeshes=new System.Collections.Generic.List<Mesh>();
        readonly System.Collections.Generic.List<Bounds> terrainBlocks=new System.Collections.Generic.List<Bounds>();
        void EnsureTerrain()
        {
            bool changed=drawn<0 || landscape==null || terrainSeed!=game.MapSeed;
            for(int i=0;i<terrainKeys.Length;i++)
            {
                var c=game.Tiles[i];
                int key=(int)c.T*3+(c.B==Block.Farm?1:c.B==Block.Bridge?2:0);
                if(terrainKeys[i]!=key)changed=true;
                terrainKeys[i]=key;
            }
            if(!changed)return;
            terrainSeed=game.MapSeed;
            if(landscape!=null)Destroy(landscape.gameObject);
            foreach(var m in terrainMeshes)Destroy(m);
            terrainMeshes.Clear();terrainBlocks.Clear();forest.Clear();
            landscape=scenery=new GameObject("Landscape").transform;
            landscape.SetParent(sceneRoot,false);
            Surface s=Layer("solid");
            Foothills();
            for(int i=0;i<W*H;i++)
            {
                int x=i%W,y=i/W,z=-y;
                var c=game.Tiles[i];int k=Atlas.Hash(x,y,game.MapSeed);
                bool water=c.T==Land.Water;
                string key=water?"water_"+k%4:y==15||x==21&&y>10&&y<19?"path":"grass_"+grasses[k%grasses.Length];
                if(c.B==Block.Bridge)key="bridge";
                if(c.B==Block.Farm)key="tilled_wet";
                float top=water&&c.B!=Block.Bridge?-.073f:0;
                Layer(key).Face(new Vector3(x-.5f,top,z-.5f),new Vector3(x-.5f,top,z+.5f),
                    new Vector3(x+.5f,top,z+.5f),new Vector3(x+.5f,top,z-.5f),Ink(0xffffff));
                if(water)
                {
                    if(c.B==Block.Bridge)
                    {
                        s.Box(x,z,-.145f,1,.97f,.14f,0x5c382b);
                        foreach(int side in new[]{-1,1})s.Box(x,z+side*.43f,0,1,.084f,.09f,0xb37548);
                    }
                    else foreach(int side in new[]{-1,1})
                    {
                        if(x+side<0||x+side>=W||game.Tiles[i+side].T==Land.Water)continue;
                        s.Box(x+side*.472f,z,-.105f,.076f,1,.123f,0xb4ac72);
                        if(k%3!=0)Sprig(Pos3(i)+new Vector3(side*.46f,0,.18f),k,.48f);
                    }
                }
                if(c.T==Land.Tree)
                    Tree(i,(k%8) switch {0 or 1=>2,2=>3,3 or 4=>1,_=>0},Pos3(i),1.97f+k%12*.058f,k);
                if(c.T==Land.Herb)Sprig(Pos3(i),k,1f);
                if(c.T==Land.Rock||c.T==Land.Ore)
                {
                    float h=.42f+(k%9)*.084f;
                    Outcrop(s,x,z,h,k,c.T==Land.Ore);
                    terrainBlocks.Add(new Bounds(Pos3(i,h*.5f),new Vector3(1,h,1)));
                    if(c.T==Land.Ore)Crystal(Pos3(i,h-.13f),k);
                }
            }
            foreach(var pair in surfaces)
            {
                Mesh m=pair.Value.Bake(); terrainMeshes.Add(m);
                Draw(scenery,pair.Key,m);
            }
            surfaces.Clear();
        }
        void BuildMap()
        {
            if(scenery!=null)Destroy(scenery.gameObject);
            foreach(var m in transientMeshes)Destroy(m);
            transientMeshes.Clear();surfaces.Clear();obstructions.Clear();props.Clear();animated.Clear();shields.Clear();turbines.Clear();flame=null;
            wallParts.Clear();wallLayers.Clear();motors.Clear();roofGuides.Clear();
            EnsureTerrain();
            obstructions.AddRange(terrainBlocks);
            drawn=game.Revision;
            scenery=new GameObject("Buildings").transform;
            scenery.SetParent(sceneRoot,false);
            Surface s=Layer("solid");
            for(int i=0;i<W*H;i++)
            {
                int x=i%W,y=i/W,z=-y;
                var c=game.Tiles[i];int k=Atlas.Hash(x,y,game.MapSeed);
                if(c.F==Base.Paver||c.F==Base.Plate) StudioFloor(s,x,z,c.F==Base.Plate,k);
                else if(c.F!=Base.Earth)
                {
                    s.Box(x,z,0,1,1,.039f,0x542d23);
                    if(c.F==Base.Deck)s.Box(x,z,.035f,1,1,.03f,0xa87434);
                    for(int j=0;j<5;j++)s.Box(x,z-.4f+.2f*j,.044f,.99f,.185f,.026f,c.F==Base.Deck?((k+j)%2==0?0x6e4742:0x865046):((k+j)%2==0?0xb9794f:0xa76c48));
                }
                switch(c.B)
                {
                    case Block.SteelWall:case Block.SteelDoor:
                    case Block.Wall:case Block.Door:Wall(i,c.B.IsDoor());break;
                    case Block.Crucible:case Block.Cabinet:case Block.Assembler:case Block.ToolRack:
                        Furnish(i);break;
                    case Block.Store:case Block.Keg:case Block.Basket:case Block.Farm:case Block.Wind:
                    case Block.Helm:case Block.Motor:case Block.Dome:case Block.Table:case Block.Lamp:
                    case Block.Tower:case Block.Spike:case Block.Altar:
                        Furnish(i);break;
                    case Block.Bed:
                        s.Box(x,z,0,.72f,.96f,.23f,0x7b4432);
                        s.Box(x,z,.23f,.64f,.87f,.12f,0xb04847);
                        s.Box(x,z+.31f,.35f,.55f,.22f,.07f,0xfee3b8);
                        s.Box(x,z+.45f,.2f,.77f,.08f,.35f,0x86452a);
                        break;
                    case Block.Sword:case Block.Ruin:case Block.Pillar:Landmark(i,c.B);break;
                }
            }
            foreach(var pair in surfaces)
            {
                Mesh m=pair.Value.Bake(); transientMeshes.Add(m);
                Draw(scenery,pair.Key,m);
            }
            BakePartitions(); Roof();
        }
        static Vector3 Tween(int at,int prev,int step,int duration) => prev>=0&&step>0&&Dist(at,prev)==1
            ? Vector3.Lerp(Pos3(at),Pos3(prev),Mathf.Clamp01(step/(float)duration)):Pos3(at);
        void RefreshArt()
        {
            // The camera never reloads a scene. It changes only the projections of
            // these exact same objects, including during construction and combat.
            bool visible=RoofShown;
            if(ceiling.gameObject.activeSelf!=visible)ceiling.gameObject.SetActive(visible);
            RevealPartitions(visible);
            UpdateUnits();
            RevealView();
            RefreshWorks();
            outline.enabled=target>=0&&!photo&&!Blocked;
            AimBuild();
            if(outline.enabled)
            {
                var a=Pos3(target,tool.IsRoofOrder()&&visible?2.06f:game.Tiles[target].B.Boundary()?.43f:.118f);
                var ink=tool==Block.None||game.Buildable(target,tool)&&game.Afford(tool)?new Color(1,.85f,.43f):new Color(1,.24f,.2f);
                outline.startColor=outline.endColor=ink;
                outline.SetPosition(0,a+new Vector3(-.49f,0,-.49f));outline.SetPosition(1,a+new Vector3(-.49f,0,.49f));
                outline.SetPosition(2,a+new Vector3(.49f,0,.49f));outline.SetPosition(3,a+new Vector3(.49f,0,-.49f));
            }
        }
    }
}
