using System;
using System.Collections.Generic;
using UnityEngine;
using LingShu.Game;
using static LingShu.Game.Valley;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        // Boxes are batched per moving part; their coordinates are in miniature craft units.
        readonly Dictionary<string,Mesh> carvings=new Dictionary<string,Mesh>();
        readonly Dictionary<string,Miniature> figures=new Dictionary<string,Miniature>();
        readonly List<(int cell,MeshRenderer renderer)> forest=new List<(int,MeshRenderer)>();
        readonly HashSet<string> liveUnits=new HashSet<string>();

        Mesh Carve(string key,Action<Surface> make)
        {
            if(carvings.TryGetValue(key,out var value))return value;
            var surface=new Surface();
            make(surface);
            var mesh=surface.Bake();mesh.name=key;mesh.UploadMeshData(true);
            carvings.Add(key,mesh);return mesh;
        }
        sealed class Miniature
        {
            public Transform root,body,head,left,right,bootL,bootR;
            public int style;
            public float facing;
        }

        static readonly int[] robes={0xad2335,0xd8f2f5,0x335270,0x4363a4,0x254c5b,0x8e3928,0x522f67,0x116878,0x854326};
        static readonly int[] folds={0x61152b,0x548fb0,0x17283e,0x223359,0x1b2739,0x401c2d,0x27192d,0x1a3551,0x542438};
        static readonly int[] trims={0xffc25a,0x47bed4,0xb8c6cd,0xf0e4cc,0x6affdf,0xa48754,0xf68b6e,0x4efde1,0xf7c868};
        static readonly int[] locks={0x241d33,0x172343,0x463242,0x232a44,0x30293b,0x35242c,0x271933,0x145570,0x5c3528};
        static readonly int[] skins={0xe3996f,0xffd8b9,0xe4aa80,0xffc692,0x90b9ba,0xc7855d,0x836478,0x29b9c4,0xe7b382};
        void CarveBody(Surface s,int id)
        {
            int hue=robes[id],ink=folds[id],trim=trims[id];
            void B(float x,float y,float z,float w,float h,float d,int rgb)=>s.Box(x,z,y,w,d,h,rgb);
            B(0,3,0,8,1,5.5f,ink); B(0,4,0,8.2f,.8f,5.65f,trim);
            B(0,4.8f,0,8,3.2f,5.4f,hue); B(0,8,0,7,5,5,hue);
            B(0,7.25f,0,8.15f,1.4f,5.6f,ink);B(0,7.65f,-2.85f,3,.72f,.4f,trim);
            B(0,7.39f,-3.1f,1.25f,1.24f,.38f,0x44d9c4);
            for(int n=0;n<5;n++)
            {
                B(2.35f-n,12.08f-n*.79f,-2.6f,1.4f,1.02f,.46f,trim);
                if(n<3)B(-2.35f+n,12.07f-n*.79f,-2.62f,1.36f,1.04f,.36f,0xffe7b7);
            }
            B(-2.3f,3.5f,-2.83f,.74f,3.8f,.44f,ink);
            B(2.7f,4.4f,-2.83f,.57f,2.87f,.33f,trim);
            B(0,11.5f,0,4,3,3.4f,skins[id]);
            B(0,9,2.62f,4,4,.5f,ink);
            B(0,9.7f,2.99f,.9f,2.8f,.38f,trim);
            B(0,10.61f,3f,2.73f,.89f,.39f,trim);
            if(id==0||id==4||id==5)
            {
                // Sheathed blade and bronze hilt seen when walking away.
                for(int k=0;k<11;k++)B(3.5f-.7f*k,3+k,3.35f,1.45f,1.45f,1.1f,k==0||k==9?trim:0x273042);
                B(-3.3f,12.6f,3.42f,3.55f,.77f,1.37f,trim);
                B(-4.06f,13.28f,3.4f,1.2f,2.1f,.87f,0x9c5831);
            }
            if(id==2||id==8)
            {
                B(0,5.2f,3.5f,7,6,2.9f,0x895030);
                for(int n=-1;n<=1;n+=2)B(n*2.14f,5,3.74f,.66f,6.5f,2.93f,0xe2a365);
                B(0,11,3.8f,8,1.75f,2.25f,0x63b4ac);
                B(0,11.1f,4,1.12f,1.83f,2.37f,0xeab95c);
            }
            if(id==7)
            {
                for(int k=0;k<9;k++)B(Mathf.Sin(k*.59f)*3f,6-k*.53f,3+k*1.26f,4-k*.3f,4-k*.33f,2,k%2==0?ink:hue);
                for(int j=-1;j<=1;j+=2)
                for(int k=0;k<7;k++)B(j*(4+1.27f*k),8+k,1+k*.48f,1.5f,6-k*.56f,1.79f,k%3==0?trim:hue);
            }
        }
        void CarveHead(Surface s,int id)
        {
            int hair=locks[id],skin=skins[id],accent=trims[id],shade=folds[id],black=0x191729;
            void B(float x,float y,float z,float w,float h,float d,int c)=>s.Box(x,z,y,w,d,h,c);
            B(0,.18f,-.22f,8.45f,1.7f,7.27f,skin);
            B(0,1,-.2f,10,7,8.4f,skin);
            B(0,1.43f,2.54f,11.8f,6.9f,5.5f,hair);
            B(0,6.58f,.13f,11.65f,2.78f,9.94f,hair);
            B(0,9,.21f,9.62f,1.53f,8.58f,hair);
            B(-.41f,9.89f,.32f,6.85f,1.02f,6.1f,0x3a354b);
            for(int j=-1;j<=1;j+=2)
            {
                B(j*5.13f,2.45f,-1.22f,1.25f,2.18f,1.84f,skin);
                B(j*5.42f,4.34f,-1.22f,1.26f,3.32f,6.2f,hair);
                B(j*4.64f,4.69f,-4.16f,1.33f,2.8f,1.35f,hair);
                B(j*2.23f,3.04f,-4.48f,1.32f,2.12f,.36f,black);
                B(j*2.22f,3.03f,-4.68f,.7f,.75f,.13f,id==6?0xec3327:id==7?0x37ffef:0x724635);
                B(j*2.45f,4.36f,-4.71f,.51f,.55f,.14f,0xfffaec);
                B(j*2.51f,5.65f,-4.61f,2.13f,.52f,.29f,hair);
                B(j*3.46f,2.23f,-4.5f,1.35f,.55f,.36f,id==4||id==7?0x4aeede:0xe7836f);
                if(id==0||id==1||id==3)
                {
                    B(j*5.13f,.17f,.18f,1.83f,5.33f,2.89f,hair);
                    B(j*5.05f,-1,-.12f,1.32f,2.1f,1.57f,0x38354b);
                    B(j*5.22f,1.55f,-2.19f,.67f,1.38f,.69f,accent);
                }
            }
            B(0,1.53f,-4.56f,1.3f,.44f,.35f,0x914332);
            B(-1,6.21f,-4.78f,2.52f,1.33f,1.03f,hair);
            B(-2.92f,7.55f,-4.88f,2.57f,.58f,.49f,0x534452);
            if(id==0||id==1||id==3)
            {
                B(.26f,9.94f,1.28f,4.42f,2.95f,3.75f,hair);
                B(.28f,10.18f,1.04f,4.75f,1.03f,4.26f,accent);
                B(.6f,-3.17f,4.66f,5.38f,9.06f,2.23f,hair);
                B(1.4f,-4.84f,5.28f,3.23f,5.17f,1.78f,hair);
            }
            if(id==0||id==3)
            {
                B(0,9.12f,-1.78f,7,1.45f,3.15f,0xe5a133);
                for(int k=-1;k<=1;k++)
                {
                    B(k*2.3f,10,-1.83f,1.46f,k==0?2.9f:1.85f,1.86f,0xffd670);
                    B(k*2.78f,k==0?12.48f:11.37f,-1.97f,1.21f,1.16f,1.64f,0xffeda7);
                }
                B(0,9.14f,-3.51f,1.42f,1.51f,.74f,0xef523d);
            }
            if(id==1)
            {
                B(3.21f,9,-.6f,6,1.14f,1.52f,0xff996a);
                B(5.05f,8.53f,-2.36f,3.18f,2.19f,2.94f,0xf24e72);
                B(5.05f,8.13f,-2.36f,1.56f,3.8f,3.1f,0xff809b);
                B(5.05f,9.22f,-4.12f,1.32f,1.32f,1.32f,0xffdf8b);
                B(5.9f,1.94f,3.22f,1,6.85f,1.38f,0xe84956);
            }
            if(id==2||id==8)
            {
                B(0,8,0,12,1,10,0xC89655);B(0,9,0,10.2f,3.48f,9,robes[id]);
                B(0,12.13f,0,9.78f,.78f,8.6f,shade);
                B(0,8.09f,-5.12f,1.87f,1.46f,.66f,0xffdf98);
                for(int j=-1;j<=1;j+=2)B(j*1.02f,1.65f,-4.87f,1.99f,.74f,.77f,hair);
                B(0,-.43f,-4.32f,2.06f,1.68f,1.14f,hair);
            }
            if(id==4||id==5||id==6||id==7)
            {
                B(0,6.47f,-.13f,12.04f,1.8f,10.27f,shade);
                B(0,6.66f,-5.43f,3,1.12f,.86f,accent);
                if(id!=5)for(int j=-1;j<=1;j+=2)for(int n=0;n<4;n++)
                    B(j*(4.25f+n*.76f),8.65f+n*1.15f,n*.55f,2.41f-.41f*n,1.9f,2.45f-.38f*n,n==3?0xffe290:accent);
                if(id==7){B(0,.2f,-5.65f,8.6f,3.07f,5.16f,0x239998);B(0,.9f,-8.24f,7,.72f,.25f,0x173546);}
            }
        }
        void CarveArm(Surface s,int id)
        {
            s.Box(0,0,-3,3.16f,4.28f,4.14f,robes[id]);
            s.Box(0,-.27f,-5.24f,3.55f,4.78f,2.71f,folds[id]);
            s.Box(0,-.27f,-5.76f,3.62f,4.97f,.68f,trims[id]);
            s.Box(0,-.65f,-6.85f,2.59f,3.23f,1.17f,skins[id]);
            s.Box(0,.01f,.56f,3.33f,4.56f,.67f,trims[id]);
        }
        Miniature MakeFigure(int id,Vector3 here,float scale)
        {
            var f=new Miniature{style=id,root=new GameObject(id<5?Book.Cast[id]:"Visitor "+id).transform};
            f.root.SetParent(sceneRoot,false);f.root.position=here;f.root.localScale=Vector3.one*scale;
            Transform Part(Transform owner,string name,Vector3 offset,Action<Surface> carve)
            {
                var key=name+" "+id;
                var part=Draw(owner,"solid",Carve(key,carve)).transform;
                part.name=name;part.localPosition=offset;return part;
            }
            f.body=Part(f.root,"Sash",Vector3.zero,s=>CarveBody(s,id));
            f.head=Part(f.body,"Head",new Vector3(0,12.9f,0),s=>CarveHead(s,id));
            f.left=Part(f.body,"Sleeve",new Vector3(-4.73f,11.3f,0),s=>CarveArm(s,id));
            f.right=Part(f.body,"Sleeve",new Vector3(4.73f,11.3f,0),s=>CarveArm(s,id));
            void Boot(Surface s)
            {
                s.Box(0,0,-3.5f,2.76f,3.1f,4.5f,folds[id]);s.Box(0,-.56f,-4.6f,2.92f,4.13f,1.77f,0x282130);
                s.Box(0,-.56f,-5,3,4.24f,.55f,0x5c4a4a);
            }
            f.bootL=Part(f.root,"Boot",new Vector3(-1.81f,5,0),Boot);
            f.bootR=Part(f.root,"Boot",new Vector3(1.81f,5,0),Boot);
            return f;
        }
        static int Heading(int prev,int next)=>prev<0||next==prev?0:Math.Abs(next-prev)==1?(next>prev?1:3):(next>prev?0:2);
        void UpdateUnits()
        {
            liveUnits.Clear();
            void Pose(string name,int id,int at,int prev,int steps,int duration,int direction,bool down,bool working,float size)
            {
                liveUnits.Add(name);
                var here=Tween(at,prev,steps,duration);
                bool moving=steps>0 && prev>=0 && Dist(at,prev)==1;
                if(moving&&game.Speed>0)here=Vector3.MoveTowards(here,Pos3(at),Mathf.Clamp01(elapsed*10)/duration);
                if(game.Tiles[at].F!=Base.Earth)here.y=.066f;
                if(!figures.TryGetValue(name,out var f)||f.style!=id)
                {
                    if(f!=null)Destroy(f.root.gameObject);
                    figures[name]=f=MakeFigure(id,here,size); f.facing=-direction*90;
                }
                f.facing=Mathf.MoveTowardsAngle(f.facing,-direction*90,Time.unscaledDeltaTime*860);
                f.root.SetPositionAndRotation(here+Vector3.up*(down?.27f:0),Quaternion.Euler(0,f.facing,down?87:0));
                float beat=(game.Tick+elapsed*10)*.785398f+id*2;
                float swing=moving?Mathf.Sin(beat):0;
                f.body.localPosition=Vector3.up*(Mathf.Abs(swing)*.61f+Mathf.Sin(beat*.26f)*.093f);
                f.head.localRotation=Quaternion.Euler(working?6:0,2.8f*Mathf.Sin(.19f*beat),0);
                f.bootL.localRotation=Quaternion.Euler(30*swing,0,0);
                f.bootR.localRotation=Quaternion.Euler(-30*swing,0,0);
                f.left.localRotation=Quaternion.Euler(working?45+Mathf.Sin(beat)*35:3-22*swing,0,-6);
                f.right.localRotation=Quaternion.Euler(working?33+Mathf.Sin(beat)*26:3+22*swing,0,6);
            }
            foreach(var p in game.People)if(p.Trip==0)
                Pose("ally"+p.Id,p.Id,p.At,p.Prev,p.Step,4,p.Dir,p.Hp<=0,p.Work>0||p.Cool>0,.05f);
            for(int i=0;i<game.Foes.Count;i++)
            {
                var e=game.Foes[i];
                Pose("foe"+i,5+e.Type,e.At,e.Prev,e.Step,e.Type==1?5:7,Heading(e.Prev,e.At),false,e.Cool>0,e.Type==2?.095f:.052f);
            }
            var trader=game.Trader;
            if(trader!=null)Pose("merchant",8,trader.At,trader.Prev,trader.Step,4,Heading(trader.Prev,trader.At),false,false,.049f);
            vanished.Clear();
            foreach(var row in figures)if(!liveUnits.Contains(row.Key))vanished.Add(row.Key);
            foreach(var key in vanished){Destroy(figures[key].root.gameObject);figures.Remove(key);}
        }

        // Sparse voxel canopy. Emit only the outside shell. Mesh variants are shared by
        // every instance, never rebuilt on a camera drag or a change in character facing.
        static readonly int[][] leaves={
            new[]{0x203941,0x26504a,0x34704f,0x568d45,0x83ac4d,0xb7cc58,0xe3df82},
            new[]{0x193043,0x164347,0x1f5953,0x26765e,0x36916d,0x62b27a,0x8fc881},
            new[]{0x672e50,0x8a365d,0xab406d,0xd15a78,0xea7e90,0xffac9d,0xffceae},
            new[]{0x154047,0x236352,0x388056,0x60a459,0x8ebd57,0xbcca68,0xe6e791}
        };
        void Canopy(Surface s,int kind,int seed,bool distant)
        {
            var palette=leaves[kind];
            int Hash(int x,int y,int z)=>Atlas.Hash(x+z*131,y,seed+kind*19);
            if(kind==3)
            {
                for(int j=0;j<5;j++)
                {
                    int k=Hash(j,0,0);
                    float x=(j-2)*2.53f,z=k%8-3.5f;
                    int h=17+k%9;
                    s.Box(x,z,0,.92f,.94f,h,0x3a7347);
                    for(int y=2;y<h;y+=4)
                    {
                        s.Box(x,z,y,1.19f,1.21f,.38f,0x9dbe5b);
                        if(y<7)continue;
                        int side=(j+y/4)%2==0?-1:1;
                        for(int n=0;n<4;n++)
                        {
                            s.Box(x+side*(n+.5f),z+n*.39f,y+n*.63f,1.2f,1.15f,.8f,palette[2+n]);
                            s.Box(x+side*(n+1.4f),z+n*.54f,y+n*.34f-.59f,1.27f,1.27f,.84f,palette[1+n]);
                        }
                    }
                }
                return;
            }
            bool pine=kind==1;
            int bark=kind==2?0x66353a:0x714632;
            s.Box(0,0,0,3,3,9,bark);s.Box(.41f,.32f,7,2.3f,2.3f,pine?14:10,0x875032);
            s.Box(-.89f,-1.35f,.3f,.92f,.56f,7.1f,0x965836);
            for(int j=0;j<4;j++)
            {
                float a=j*Mathf.PI/2;
                for(int n=0;n<3;n++)s.Box(Mathf.Cos(a)*(n+1),Mathf.Sin(a)*(n+1),0,1.65f,1.65f,3.24f-n*1.18f,bark);
            }
            var vox=new Dictionary<Vector3Int,int>();
            int unit=distant?2:1;
            void Puff(int x,int y,int z,int width,int tall,int shade)
            {
                for(int a=-width;a<=width;a+=unit)
                for(int b=-tall;b<=tall;b+=unit)
                for(int c=-width;c<=width;c+=unit)
                {
                    int hash=Hash(x+a,y+b,z+c);
                    float f=(a*a+c*c)/(float)(width*width)+b*b/(float)(tall*tall);
                    if(f>.84f+hash%44*.01f)continue;
                    int tone=Mathf.Clamp(shade+Mathf.RoundToInt(1.7f*b/tall)+(hash%5==0?1:0)-(hash%6==1?1:0),0,6);
                    vox[new Vector3Int((x+a)/unit,(y+b)/unit,(z+c)/unit)]=palette[tone];
                }
            }
            if(pine)
            {
                for(int j=0;j<5;j++)
                {
                    int y=8+j*3, r=7-j;
                    Puff(0,y,0,r,3,2+j/2);
                    if(!distant)for(int n=0;n<5;n++)
                    {
                        float th=n*1.2566f+j*1.88f+seed;
                        Puff(Mathf.RoundToInt((r-1)*Mathf.Cos(th)),y-1,Mathf.RoundToInt((r-1)*Mathf.Sin(th)),2,2,2+j/2);
                    }
                }
                Puff(0,22,0,2,3,4);
            }
            else
            {
                for(int j=0;j<6;j++)
                {
                    float a=j*1.0472f+seed*.63f;
                    int x=Mathf.RoundToInt(5.43f*Mathf.Cos(a)),z=Mathf.RoundToInt(5.43f*Mathf.Sin(a));
                    int h=10+Hash(j,1,0)%6;
                    for(int k=1;k<=5;k++)s.Box(x*k*.2f,z*k*.2f,5+k*(h-5)*.17f,1.84f,1.84f,2.15f,bark);
                    Puff(x,h,z,4+Hash(j,5,2)%2,3+Hash(j,9,8)%2,2+(h-10)/2);
                }
                Puff(-1,16,0,6,4,4);Puff(1,19,0,4,2,5);
            }
            var axes=new[]{Vector3Int.up,Vector3Int.down,Vector3Int.forward,Vector3Int.back,Vector3Int.left,Vector3Int.right};
            foreach(var v in vox)foreach(var side in axes)
            {
                if(vox.ContainsKey(v.Key+side))continue;
                Vector3 normal=side,center=((Vector3)v.Key+normal*.5f)*unit;
                var u=(side.y!=0?Vector3.forward:Vector3.up)*(.5f*unit);
                var w=Vector3.Cross(normal,u);
                s.Face(center-u-w,center+u-w,center+u+w,center-u+w,Ink(v.Value));
            }
        }
        Transform Tree(int tile,int kind,Vector3 at,float height,int seed)
        {
            bool distant=tile<0;
            int v=distant?0:seed%3;
            var key="Grove "+kind+"."+v+(distant?" rim":"");
            var mesh=Carve(key,s=>Canopy(s,kind,v,distant));
            var r=Draw(scenery,"solid",mesh);
            r.name=key;r.transform.SetPositionAndRotation(at,Quaternion.Euler(0,(seed%4)*90,0));
            r.transform.localScale=Vector3.one*height/(kind==1?23f:21f);
            forest.Add((tile,r));return r.transform;
        }
        void RevealView()
        {
            var point=eye.transform.position;
            Vector3 ahead=eye.transform.forward;
            foreach(var row in forest)
            {
                var delta=row.renderer.transform.position-point;
                float z=Vector3.Dot(ahead,delta);
                bool near=pitch<28&&z>-1.25f&&z<3.9f&&Mathf.Abs(Vector3.Dot(eye.transform.right,delta))<1.5f+Mathf.Max(0,z)*.52f;
                if(row.renderer.enabled==near)row.renderer.enabled=!near;
            }
        }
    }
}
