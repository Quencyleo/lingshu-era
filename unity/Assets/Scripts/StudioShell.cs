using System.Collections.Generic;
using UnityEngine;
using LingShu.Game;
using static LingShu.Game.Valley;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        MeshRenderer guides,ghost;
        MeshFilter ghostMesh;
        Block ghostTool;
        static void GridLines(Surface s)
        {
            const float r=4.5f,t=.011f;
            for(int i=0;i<=9;i++)
            {
                float m=i-r;
                var ink=new Color32(209,242,227,(byte)(48+(4.5f-Mathf.Abs(m))*15));
                s.Face(new Vector3(m-t,0,-r),new Vector3(m-t,0,r),new Vector3(m+t,0,r),new Vector3(m+t,0,-r),ink);
                s.Face(new Vector3(-r,0,m-t),new Vector3(-r,0,m+t),new Vector3(r,0,m+t),new Vector3(r,0,m-t),ink);
            }
        }
        static void Blueprint(Surface s,Block b)
        {
            if(b.Boundary())
            {
                bool metal=b==Block.SteelDoor||b==Block.SteelWall;
                int trim=metal?0xbdd5db:0xb96d38;
                s.Box(0,0,0,1,.28f,.13f,trim);
                s.Box(0,0,1.39f,1,.28f,.14f,trim);
                foreach(int k in new[]{-1,1})s.Box(k*.429f,0,.13f,.099f,.28f,1.26f,trim);
                if(b.IsDoor())s.Box(0,0,.137f,.72f,.164f,1.23f,metal?0x65818b:0x943d29);
                else for(int i=-2;i<=2;i++)s.Box(i*.145f,0,.14f,.041f,.092f,1.27f,metal?0x99c6d0:0xffba60);
            }
            else if(b.Paving())StudioFloor(s,0,0,b==Block.Plate,0);
            else if(b.IsRoofOrder())
            {
                // Outline the eaves at working height and leave the square below visible.
                for(int k=-1;k<=1;k+=2)
                {
                    s.Box(k*.465f,0,1.67f,.067f,.99f,.054f,0x75f6d5);
                    s.Box(0,k*.465f,1.67f,.891f,.067f,.054f,0x75f6d5);
                    s.Box(k*.465f,.465f,0,.021f,.021f,1.67f,0x75f6d5);
                }
            }
            else StudioFurniture(s,b);
        }
        void AimBuild()
        {
            bool active=studioMenu&&outline.enabled&&!RoofShown&&System.Array.IndexOf(studioTools,tool)>=0;
            if(guides==null && !active)return;
            if(guides==null)
            {
                guides=Draw(transform,"solid",Carve("Construction grid",GridLines));
                guides.sharedMaterial=outline.sharedMaterial;
                ghost=Draw(transform,"solid",guides.GetComponent<MeshFilter>().sharedMesh);
                ghostMesh=ghost.GetComponent<MeshFilter>();
                ghost.shadowCastingMode=guides.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
                guides.receiveShadows=ghost.receiveShadows=false;
            }
            guides.enabled=active;
            ghost.enabled=active&&tool!=Block.Remove&&tool!=Block.Skylight&&game.Buildable(target,tool)&&game.Afford(tool);
            if(!active)return;
            int x=target%W,y=target/W;
            guides.transform.position=Pos3(Pos(Mathf.Clamp(x,4,W-5),Mathf.Clamp(y,4,H-5)),.103f);
            if(!ghost.enabled)return;
            if(ghostTool!=tool)
            {
                ghostTool=tool;
                ghostMesh.sharedMesh=Carve("Draft "+tool,s=>Blueprint(s,tool));
            }
            ghost.transform.position=Pos3(target,game.Tiles[target].F==Base.Earth?.012f:.084f);
            bool ns=(Boundary(x,y+1)||Boundary(x,y-1))&&!Boundary(x+1,y)&&!Boundary(x-1,y);
            ghost.transform.localRotation=Quaternion.Euler(0,tool.Boundary()&&ns?90:0,0);
        }
        // Batch by the outward side. Turning the camera only switches mesh visibility;
        // a cut wall still blocks movement and keeps its roof and production bonus.
        readonly Dictionary<int,Surface> wallParts=new Dictionary<int,Surface>();
        readonly List<(int mask,bool low,MeshRenderer piece)> wallLayers=new List<(int,bool,MeshRenderer)>();
        readonly List<(int tile,bool missing)> roofGuides=new List<(int,bool)>();
        int WallSide(int x,int y)
        {
            bool Room(int u,int v)=>u>=0&&u<W&&v>=0&&v<H&&game.Rooms[Pos(u,v)]>0;
            int side=(Room(x,y-1)?1:0)|(Room(x,y+1)?2:0)|(Room(x-1,y)?4:0)|(Room(x+1,y)?8:0);
            if(side==0)
            {
                if(Room(x-1,y-1))side|=5;
                if(Room(x+1,y-1))side|=9;
                if(Room(x-1,y+1))side|=6;
                if(Room(x+1,y+1))side|=10;
            }
            return side;
        }
        Surface Partition(int mask,int style)
        {
            int key=mask*3+style;
            if(!wallParts.TryGetValue(key,out var s))wallParts[key]=s=new Surface();
            return s;
        }
        void BakePartitions()
        {
            foreach(var item in wallParts)
            {
                var mesh=item.Value.Bake();transientMeshes.Add(mesh);
                var r=Draw(scenery,item.Key%3==1?"lamp":"solid",mesh);
                wallLayers.Add((item.Key/3,item.Key%3==2,r));
            }
            for(int i=0;i<game.Tiles.Length;i++)
                if(game.Rooms[i]>0||game.Tiles[i].Roof!=Ceiling.Auto)
                    roofGuides.Add((i,!game.Covered[i]));
        }
        void RevealPartitions(bool closed)
        {
            var v=(eye.transform.position-pivot); v.y=0;v.Normalize();
            int shade=(v.z<-.32f?1:v.z>.32f?2:0)|(v.x>.32f?4:v.x<-.32f?8:0);
            foreach(var wall in wallLayers)
            {
                bool cut=!closed&&((wall.mask&shade)!=0 || pitch>75 || (studioMenu&&tool!=Block.None&&wall.mask==0));
                wall.piece.enabled=wall.low==cut;
            }
        }
        static void WallSection(Surface s,float x,float z,bool vert,bool joint,bool steel,bool door)
        {
            void Piece(float u,float height,float span,float thick,float h,int col)
            {
                if(vert)s.Box(x,z+u,height,thick,span,h,col);
                else s.Box(x+u,z,height,span,thick,h,col);
            }
            int shadow=steel?0x253543:0x462621, rim=steel?0x9ab2bc:0xb9793b;
            Piece(0,0,1,.39f,.17f,shadow);
            Piece(0,.162f,1,.35f,.055f,rim);
            Piece(0,.215f,1,.31f,.057f,steel?0x4e6375:0x25565a);
            if(joint)
            {
                s.Box(x,z,0,.36f,1,.265f,shadow);
                s.Box(x,z,.265f,.318f,1,.013f,steel?0x4e6375:0x25565a);
            }
            if(door)Piece(0,.273f,.78f,.29f,.019f,steel?0x49d9d6:0xd4502e);
            foreach(int k in new[]{-1,1})Piece(k*.435f,.27f,.117f,.37f,.067f,rim);
            if(joint){s.Box(x,z,.27f,.424f,.424f,.104f,rim);s.Box(x,z,.373f,.315f,.315f,.043f,shadow);}
        }
        void SteelWallParts(int mask,int x,int z,bool vert,bool joint,bool door)
        {
            var solid=Partition(mask,0);
            void B(float u,float v,float y,float w,float d,float h,int c,bool lamp=false)
            {
                var s=lamp?Partition(mask,1):solid;
                if(vert)s.Box(x+v,z+u,y,d,w,h,c);else s.Box(x+u,z+v,y,w,d,h,c);
            }
            const int edge=0x253646,steel=0x778994,light=0xc1d1d0,orange=0xf8ad3c;
            B(0,0,0,1,.39f,1.68f,edge);B(0,0,.075f,.99f,.46f,.15f,steel);
            B(0,0,1.5f,1,.47f,.14f,steel);B(0,0,1.64f,1,.38f,.064f,light);
            if(joint)
            {
                solid.Box(x,z,0,.38f,1,1.66f,edge);
                solid.Box(x,z,1.52f,.46f,1,.14f,steel);
                B(0,0,.11f,.55f,.55f,1.55f,steel);B(0,0,1.65f,.56f,.56f,.08f,light);
            }
            foreach(int j in new[]{-1,1})
            {
                B(.448f*j,0,.18f,.088f,.51f,1.325f,steel);
                B(.45f*j,0,.3f,.09f,.519f,.065f,orange);
                if(door)
                {
                    B(.20f*j,0,.19f,.365f,.41f,1.24f,light);
                    B(.19f*j,0,.25f,.30f,.435f,.47f,steel);
                    B(.19f*j,0,1.047f,.28f,.45f,.194f,edge);
                    B(.19f*j,0,1.093f,.21f,.47f,.092f,0x4acdd2,true);
                    B(0,.255f*j,.09f,.76f,.21f,.08f,steel);
                }
            }
            if(door) {B(0,0,1.45f,.54f,.49f,.061f,0x6dffe8,true);return;}
            if(joint)return;
            B(0,0,.27f,.773f,.422f,.478f,light);B(0,0,1.12f,.773f,.426f,.315f,light);
            B(0,0,.81f,.746f,.414f,.247f,0x295575);
            B(0,0,.886f,.743f,.42f,.091f,0x5dacc2,true);
            B(0,0,1.1f,.802f,.45f,.047f,steel);
            for(int n=-2;n<=2;n++)B(n*.109f,0,.345f,.056f,.431f,.167f,0x435565);
        }
        // Skirting lives in the wall's half-cell, never in an unpaved playable square.
        // It remains attached to the foundation even when the camera cuts the wall away.
        void Sill(Surface s,int x,int y,bool steel)
        {
            bool Finished(int u,int v)=>u>=0&&u<W&&v>=0&&v<H&&game.Tiles[Pos(u,v)].F!=Base.Earth;
            int stone=steel?0x465b69:0x57433b, trim=steel?0x99aeb7:0xc49353;
            for(int i=-1;i<=1;i+=2)
            {
                if(Finished(x+i,y))
                {
                    s.Box(x+.307f*i,-y,.002f,.386f,.998f,.06f,stone);
                    s.Box(x+.447f*i,-y,.062f,.029f,.978f,.01f,trim);
                }
                if(Finished(x,y+i))
                {
                    s.Box(x,-y-.307f*i,.002f,1,.386f,.059f,stone);
                    s.Box(x,-y-.447f*i,.061f,.978f,.029f,.01f,trim);
                }
                for(int j=-1;j<=1;j+=2)
                    if(Finished(x+i,y+j)&&Boundary(x+i,y)&&Boundary(x,y+j))
                        s.Box(x+.315f*i,-y-.315f*j,.001f,.37f,.37f,.059f,stone);
            }
        }
        static void StudioFloor(Surface s,int x,int z,bool steel,int k)
        {
            s.Box(x,z,0,1,1,.048f,steel?0x283749:0x34343c);
            if(steel)
            {
                s.Box(x,z,.044f,.977f,.977f,.023f,0x687e8c);
                s.Box(x,z,.066f,.868f,.868f,.008f,k%2==0?0x8094a0:0x79909d);
                for(int j=-1;j<=1;j+=2)
                {
                    s.Box(x+.42f*j,z,.073f,.023f,.56f,.005f,0xb8ced0);
                    for(int a=-1;a<=1;a+=2)s.Box(x+.405f*j,z+.4f*a,.074f,.053f,.053f,.012f,0x364552);
                }
            }
            else
            {
                s.Box(x,z,.04f,.976f,.976f,.03f,k%2==0?0x798580:0x88918c);
                for(int j=-1;j<=1;j+=2)
                {
                    s.Box(x+.37f*j,z+.41f*j,.07f,.16f,.027f,.005f,0xdec082);
                    s.Box(x+.432f*j,z+.34f*j,.07f,.026f,.159f,.005f,0xdec082);
                }
            }
        }
        static void WorkshopRoof(Surface s,bool[] tiles,int x,int y)
        {
            bool PanelAt(int a,int b)=>a>=0&&b>=0&&a<W&&b<H&&tiles[Pos(a,b)];
            int z=-y;
            s.Box(x,z,1.682f,1.001f,1.001f,.13f,0x283745);
            s.Box(x,z,1.81f,.979f,.98f,.046f,0x889ca7);
            bool outer=false;
            foreach(int d in new[]{-1,1})
            {
                if(!PanelAt(x+d,y)){
                    outer=true;
                    s.Box(x+.49f*d,z,1.71f,.15f,1.04f,.21f,0x45586a);
                    s.Box(x+.49f*d,z,1.918f,.15f,1.04f,.053f,0xc6d4d4);
                }
                if(!PanelAt(x,y+d)){
                    outer=true;
                    s.Box(x,z-.49f*d,1.708f,1.07f,.15f,.213f,0x45586a);
                    s.Box(x,z-.49f*d,1.92f,1.07f,.15f,.053f,0xc6d4d4);
                    s.Box(x,z-.573f*d,1.802f,.36f,.033f,.067f,0xeeb04d);
                }
            }
            if(outer)return;
            if(y%3==0)
            {
                s.Box(x,z,1.85f,.991f,.795f,.102f,0x31475e);
                for(int j=-2;j<=2;j++)s.Box(x+j*.192f,z,1.949f,.16f,.70f,.046f,0x397fa3);
                s.Box(x,z-.168f,1.995f,1,.043f,.028f,0x86cfe1);
            }
            else if((x+y)%4==1)
            {
                s.Box(x,z,1.854f,.68f,.713f,.12f,0x394957);
                for(int k=-2;k<=2;k++)s.Box(x,z+k*.12f,1.97f,.59f,.073f,.06f,0x9cabb4);
            }
        }
    }
}
