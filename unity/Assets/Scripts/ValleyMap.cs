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
                var tree=Card(cell,key%5==0?"oak":"pine",1.63f+.08f*(key%14));
                tree.transform.position=new Vector3(x,(a+b+c+d)*.25f-.073f,-y);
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
        void BuildMap()
        {
            if(scenery!=null)Destroy(scenery.gameObject);
            foreach(var m in transientMeshes)Destroy(m);
            transientMeshes.Clear();surfaces.Clear();greenery.Clear();props.Clear();animated.Clear();
            drawn=game.Revision;
            scenery=new GameObject("Terrain and buildings").transform;
            scenery.SetParent(sceneRoot,false);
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
                        if(k%3!=0)Card(i,"herb",.36f).transform.position+=new Vector3(side*.46f,0,.18f);
                    }
                }
                if(c.F!=Base.Earth)
                {
                    s.Box(x,z,0,1,1,.039f,0x542d23);
                    for(int j=0;j<5;j++)s.Box(x,z-.4f+.2f*j,.036f,.99f,.185f,.026f,(k+j)%2==0?0xb9794f:0xa76c48);
                }
                if(c.T==Land.Tree)
                    Card(i,(k%8) switch {0 or 1=>"blossom_tree",2=>"bamboo",3 or 4=>"pine",_=>"oak"},1.88f+k%12*.056f);
                if(c.T==Land.Herb)Card(i,"herb",.91f);
                if(c.T==Land.Rock||c.T==Land.Ore)
                {
                    float h=.42f+(k%9)*.084f;
                    Outcrop(s,x,z,h,k,c.T==Land.Ore);
                    if(c.T==Land.Ore)Card(i,"spirit_ore",.88f,h-.04f);
                }
                switch(c.B)
                {
                    case Block.Wall:case Block.Door:Wall(i,c.B==Block.Door);break;
                    case Block.Store:props.Add((i,Card(i,"storage_chest",1,.065f).transform));break;
                    case Block.Basket:props.Add((i,Card(i,"street_prop_baskets",1,.065f).transform));break;
                    case Block.Keg:
                        var keg=Card(i,"ferment_barrel_0",1.04f,.065f);
                        animated.Add((i,keg));props.Add((i,keg.transform));break;
                    case Block.Farm: animated.Add((i,Card(i,"rice_1",1)));break;
                    case Block.Bed:
                        s.Box(x,z,0,.72f,.96f,.23f,0x7b4432);
                        s.Box(x,z,.23f,.64f,.87f,.12f,0xb04847);
                        s.Box(x,z+.31f,.35f,.55f,.22f,.07f,0xfee3b8);
                        s.Box(x,z+.45f,.2f,.77f,.08f,.35f,0x86452a);
                        break;
                    case Block.Lamp:Card(i,"spirit_lamp",1.43f);animated.Add((i,Card(i,"campfire_0",.72f)));break;
                    case Block.Table:Card(i,"dining_table",1.15f);break;
                    case Block.Tower:Card(i,"arrow_turret",1.32f);break;
                    case Block.Spike:Card(i,"spike_trap",.96f);break;
                    case Block.Altar:Card(i,"spirit_pillar",1.22f);break;
                    case Block.Sword:Card(i,"court_sword_tomb_ruin",2.4f);break;
                    case Block.Ruin:Card(i,"court_jade_pavilion_ruin",2.94f);break;
                    case Block.Pillar:Card(i,"court_frost_monolith_ruin",2.1f);break;
                }
            }
            foreach(var pair in surfaces)
            {
                Mesh m=pair.Value.Bake(); transientMeshes.Add(m);
                Draw(scenery,pair.Key,m);
            }
            Roof();
        }
        static Vector3 Tween(int at,int prev,int step,int duration) => prev>=0&&step>0&&Dist(at,prev)==1
            ? Vector3.Lerp(Pos3(at),Pos3(prev),Mathf.Clamp01(step/(float)duration)):Pos3(at);
        void RefreshArt()
        {
            // The camera never reloads a scene. It changes only the projections of
            // these exact same objects, including during construction and combat.
            var face=Quaternion.Euler(pitch*.72f,yaw,0);
            foreach(var node in greenery)
            {
                node.rotation=face;
                var p=eye.transform.InverseTransformPoint(node.position);
                bool near=p.z>0&&p.z<3.6f&&node.localScale.x>1.7f&&pitch<29;
                if(node.gameObject.activeSelf==near)node.gameObject.SetActive(!near);
            }
            bool visible=RoofShown;
            if(ceiling.gameObject.activeSelf!=visible)ceiling.gameObject.SetActive(visible);
            foreach(var obj in animated)
            {
                var cell=game.Tiles[obj.cell];
                if(cell.B==Block.Keg)obj.sprite.sharedMaterial=Paint("ferment_barrel_"+(cell.Work>0?game.Tick/4%2:0));
                if(cell.B==Block.Farm)obj.sprite.sharedMaterial=Paint("rice_"+(cell.Count>0?4:Mathf.Clamp(1+cell.Work/160,1,4)));
                if(cell.B==Block.Lamp)
                {
                    obj.sprite.transform.position=Pos3(obj.cell)+Vector3.left*.78f;
                    obj.sprite.sharedMaterial=Paint("campfire_"+(int)(Time.time*8)%4);
                }
            }
            present.Clear();
            void Figure(string key,string id,Vector3 pos,float size)
            {
                present.Add(key);
                if(!actors.TryGetValue(key,out var r))actors[key]=r=Draw(sceneRoot,id,upright);
                r.sharedMaterial=Paint(id);
                var tex=Picture(id);
                r.transform.SetPositionAndRotation(pos+Vector3.up*.022f,face);
                r.transform.localScale=new Vector3(size,size*tex.height/tex.width,1);
            }
            foreach(var a in game.People)
            {
                if(a.Trip!=0)continue;
                int dir=(a.Dir+Mathf.RoundToInt(yaw/90)+4000)%4;
                Figure("ally"+a.Id,"p"+a.Id+"_"+dir+"_"+(a.Step>0?(a.Step+1)%4:0),Tween(a.At,a.Prev,a.Step,4),a.Hp>0?1.06f:.62f);
            }
            for(int i=0;i<game.Bots.Count;i++)
            {
                var bot=game.Bots[i];
                var p=Tween(bot.At,bot.Prev,bot.Step,4)+Vector3.up*(.31f+.06f*Mathf.Sin(Time.time*4));
                Figure("bot"+i,"i_jade_pendant",p,.65f);
                if(bot.Cargo!=0)Figure("goods"+i,bot.Cargo<0?"i_rice":"i_spirit_wine",p+Vector3.up*.42f,.4f);
            }
            for(int i=0;i<game.Foes.Count;i++)
            {
                var e=game.Foes[i];
                Figure("enemy"+i,e.Type==2?"boss_crystal_dragon":e.Type==1?"shadow_fiend":"raider",Tween(e.At,e.Prev,e.Step,7),e.Type==2?2.35f:1.05f);
            }
            vanished.Clear();
            foreach(var pair in actors)if(!present.Contains(pair.Key))vanished.Add(pair.Key);
            foreach(var key in vanished){Destroy(actors[key].gameObject);actors.Remove(key);}
            outline.enabled=target>=0&&!photo&&!Blocked;
            if(outline.enabled)
            {
                var a=Pos3(target,.118f);
                var ink=tool==Block.None||game.Buildable(target,tool)&&game.Afford(tool)?new Color(1,.85f,.43f):new Color(1,.24f,.2f);
                outline.startColor=outline.endColor=ink;
                outline.SetPosition(0,a+new Vector3(-.49f,0,-.49f));outline.SetPosition(1,a+new Vector3(-.49f,0,.49f));
                outline.SetPosition(2,a+new Vector3(.49f,0,.49f));outline.SetPosition(3,a+new Vector3(.49f,0,-.49f));
            }
        }
    }
}
