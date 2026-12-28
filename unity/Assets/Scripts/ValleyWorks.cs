using System;
using System.Collections.Generic;
using UnityEngine;
using LingShu.Game;
using static LingShu.Game.Valley;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        readonly List<(int tile,Transform rotor)> turbines=new List<(int,Transform)>();
        readonly List<(int tile,MeshRenderer field)> shields=new List<(int,MeshRenderer)>();
        Material membrane;
        Transform flame;
        void Furnish(int tile)
        {
            var block=game.Tiles[tile].B;
            float floor=game.Tiles[tile].F==Base.Earth?0:.065f;
            var pos=Pos3(tile,floor);
            MeshRenderer Model(string name,Action<Surface> make,bool lit=false)
            {
                var piece=Draw(scenery,lit?"lamp":"solid",Carve(name,make));
                piece.name=name;piece.transform.position=pos;return piece;
            }
            var part=Model(block.ToString(),s=>Fitting(s,block));
            if(block is Block.Store or Block.Keg or Block.Basket || block.Station())props.Add((tile,part.transform));
            if(block.Station())StationMotor(tile,pos);
            if(block==Block.Keg || block==Block.Farm || block==Block.Basket || block==Block.Store)
            {
                var crop=Model("Stock",s=>s.Box(0,0,0,.12f,.18f,.15f,0xffd57a));
                animated.Add((tile,crop));
            }
            if(block==Block.Wind)
            {
                var fan=Model("Wind rotor",s=>{
                    s.Box(0,0,-.093f,.188f,.15f,.192f,0xcf9654);
                    for(int j=0;j<4;j++)
                    for(int k=0;k<5;k++)
                    {
                        float a=j*Mathf.PI*.5f;
                        float d=.13f+k*.083f;
                        s.Box(Mathf.Cos(a)*d,0,Mathf.Sin(a)*d-.055f,.094f,.045f,.112f,k==4?0xeb7d4e:0xe5e5c3);
                        if(k>1)s.Box(Mathf.Cos(a)*d-Mathf.Sin(a)*.09f,0,Mathf.Sin(a)*d+Mathf.Cos(a)*.09f-.05f,.095f,.042f,.1f,0x83c0bf);
                    }
                });
                fan.transform.position=pos+new Vector3(0,1.36f,-.172f);turbines.Add((tile,fan.transform));
            }
            if(block==Block.Dome)
            {
                Model("Dome crystal",s=>s.Box(0,0,.85f,.192f,.193f,.39f,0x46d8ee),true);
                if(membrane==null)membrane=new Material(Resources.Load<Shader>("Membrane"));
                var bubble=Model("Local field",s=>{
                    Vector3 Shell(int i,int j)
                    {
                        float a=i*(Mathf.PI/32),t=j*(Mathf.PI/32);
                        float r=Mathf.Cos(t)*5;
                        return new Vector3(Mathf.Sin(a)*r,Mathf.Sin(t)*4.25f,Mathf.Cos(a)*r);
                    }
                    for(int i=0;i<64;i++)for(int j=0;j<16;j++)s.Face(Shell(i,j),Shell(i+1,j),Shell(i+1,j+1),Shell(i,j+1),Ink(0xffffff));
                });
                bubble.sharedMaterial=membrane;bubble.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;
                bubble.receiveShadows=false;shields.Add((tile,bubble));
            }
            if(block==Block.Lamp)
            {
                Model("Heart light",s=>{
                    s.Box(0,0,.81f,.25f,.25f,.32f,0x3ae5d8);
                    s.Box(0,0,.875f,.28f,.28f,.16f,0x91ffdc);
                },true);
                flame=Model("Flame",s=>{
                    s.Box(0,0,0,.215f,.19f,.24f,0xf64811);
                    s.Box(-.034f,0,.19f,.13f,.115f,.173f,0xff9018);
                    s.Box(.021f,.01f,.33f,.066f,.07f,.09f,0xffcc41);
                    s.Box(0,-.058f,.011f,.129f,.143f,.167f,0xffca42);
                },true).transform;
                flame.position=pos+new Vector3(-.77f,.09f,0);
            }
        }
        static void Fitting(Surface s,Block block)
        {
            const int dark=0x352733,wood=0x935332,gold=0xe8a44a,pale=0xe2bb79,iron=0x3c505b,tile=0x21666a;
            void B(float x,float y,float z,float w,float h,float d,int c)=>s.Box(x,z,y,w,d,h,c);
            void Band(float y,float size,float h,int color)
            {
                B(0,y,0,size,h,size*.63f,color);
                B(0,y+.002f,0,size*.63f,h,size,color);
                B(0,y+.004f,0,size*.84f,h,size*.84f,color);
            }
            int[] pair={-1,1};
            switch(block)
            {
                case Block.Crucible:case Block.Cabinet:case Block.Assembler:case Block.ToolRack:
                    StudioFurniture(s,block);break;
                case Block.Lamp:
                    Band(0,.83f,.157f,iron);Band(.16f,.619f,.11f,0x648385);
                    B(0,.26f,0,.19f,.47f,.19f,dark);Band(.58f,.31f,.1f,gold);
                    B(0,.69f,0,.49f,.09f,.49f,dark);
                    B(0,.777f,0,.5f,.04f,.5f,0xd58d39);
                    foreach(int x in pair)foreach(int z in pair)
                    {
                        B(x*.19f,.79f,z*.19f,.057f,.397f,.057f,dark);
                        B(x*.264f,1.19f,z*.264f,.11f,.08f,.11f,tile);
                        B(x*.273f,1.25f,z*.273f,.06f,.052f,.06f,gold);
                    }
                    B(0,1.149f,0,.6f,.057f,.6f,gold);
                    for(int n=0;n<4;n++)B(0,1.2f+n*.05f,0,.54f-.112f*n,.056f,.54f-.112f*n,n%2==0?tile:0x164d59);
                    B(0,1.405f,0,.11f,.106f,.11f,pale);
                    for(int n=0;n<9;n++)B(-.77f+Mathf.Cos(n*.698f)*.23f,0,Mathf.Sin(n*.698f)*.23f,.16f,.092f,.17f,n%2==0?iron:0x637782);
                    break;
                case Block.Keg:
                    Band(0,.6f,.84f,wood);Band(.15f,.679f,.54f,0xae6b36);
                    foreach(float y in new[]{.035f,.19f,.596f,.777f})Band(y,.715f,.055f,iron);
                    Band(.832f,.61f,.034f,pale);
                    B(0,.371f,-.35f,.15f,.192f,.06f,0xbc3921);
                    B(0,.398f,-.391f,.074f,.136f,.056f,gold);
                    break;
                case Block.Store:
                    B(0,.04f,0,.91f,.55f,.74f,wood); B(0,.59f,0,.95f,.124f,.77f,0xb98045);
                    foreach(int x in pair)B(.305f*x,.008f,0,.106f,.733f,.8f,iron);
                    B(0,.408f,-.405f,.223f,.216f,.1f,gold);B(0,.45f,-.465f,.131f,.13f,.05f,0x2d949b);break;
                case Block.Basket:
                    B(0,0,0,.882f,.075f,.64f,wood);
                    foreach(int x in pair)
                    {
                        B(.412f*x,0,0,.06f,.334f,.65f,wood);
                        for(int n=0;n<3;n++)B(0,n*.115f,.32f*x,.9f,.093f,.054f,n==1?wood:pale);
                    }
                    break;
                case Block.Farm:
                    for(int j=0;j<3;j++)B(j*.323f-.322f,.007f,0,.256f,.028f,.954f,0x73442c);
                    break;
                case Block.Wind:
                    Band(0,.544f,.16f,iron);Band(.15f,.398f,.15f,gold);
                    B(0,.29f,0,.139f,1.084f,.139f,0xbecdc7);B(0,1.252f,0,.266f,.213f,.297f,tile);break;
                case Block.Dome:
                    Band(0,.76f,.16f,iron);Band(.16f,.622f,.087f,0x53bbca);
                    Band(.247f,.54f,.102f,iron);Band(.345f,.316f,.313f,0x1c535f);
                    foreach(int x in pair)for(int n=0;n<7;n++)B(x*(.19f+.08f*Mathf.Sin(n*.66f)),.44f+n*.125f,0,.11f,.148f,.18f,n%3==2?0x72e7e4:iron);
                    Band(.64f,.33f,.113f,0x72ced6);break;
                case Block.Helm:
                    B(0,.01f,0,.753f,.18f,.63f,wood);B(0,.15f,0,.174f,.75f,.16f,dark);
                    for(int i=0;i<16;i++)B(.28f*Mathf.Cos(i*.3927f),.655f+.28f*Mathf.Sin(i*.3927f),-.179f,.123f,.136f,.1f,gold);
                    B(0,.668f,-.17f,.797f,.067f,.114f,pale);B(0,.334f,-.17f,.063f,.77f,.13f,pale);break;
                case Block.Motor:
                    Band(0,.83f,.51f,iron);Band(.506f,.747f,.15f,0x57bbba);Band(.656f,.865f,.12f,dark);Band(.782f,.51f,.199f,gold);
                    B(-.42f,.105f,0,.23f,.359f,.615f,0x45dcca);break;
                case Block.Table:
                    foreach(int x in pair)foreach(int z in pair)B(x*.33f,0,z*.262f,.082f,.431f,.087f,dark);
                    B(0,.418f,0,.957f,.106f,.81f,wood);foreach(int x in pair)B(.213f*x,.524f,0,.18f,.087f,.18f,0xd5e0d5);break;
                case Block.Altar:
                    Band(0,.88f,.17f,iron);Band(.17f,.718f,.08f,gold);
                    Band(.25f,.52f,.38f,tile);Band(.63f,.67f,.108f,pale);
                    Band(.74f,.32f,.24f,0x4ecccc);Band(.97f,.16f,.15f,0x9dfbe8);break;
                case Block.Tower:
                    Band(0,.797f,.21f,iron);Band(.21f,.594f,.723f,wood);Band(.928f,.81f,.13f,tile);
                    B(0,1.058f,0,.862f,.163f,.207f,dark);B(0,1.165f,-.089f,.114f,.065f,.861f,pale);break;
                case Block.Spike:
                    for(int i=0;i<9;i++){float x=(i%3-1)*.29f,z=(i/3-1)*.29f;B(x,0,z,.141f,.231f,.14f,iron);B(x,.225f,z,.079f,.14f,.079f,pale);}break;
            }
        }
        void Goods(Surface s,Block block,int phase)
        {
            if(block==Block.Keg)s.Box(.107f,0,.873f,.13f,.135f,.073f,phase==2?0x8e3241:phase==1?0x6ac3cb:0x895a3b);
            if(block==Block.Store && phase>0)s.Box(0,0,.735f,.47f,.3f,.077f,0xecc574);
            if(block==Block.Basket&&phase>0)
                for(int i=0;i<phase;i++)
                {
                    float x=(i-1)*.245f;
                    s.Box(x,0,.112f,.221f,.227f,.284f,0x7da988);
                    s.Box(x,0,.396f,.116f,.134f,.121f,0xb83d39);
                    s.Box(x,0,.51f,.143f,.144f,.073f,0xe6b061);
                }
            if(block!=Block.Farm)return;
            for(int j=0;j<9;j++)
            {
                float x=(j%3-1)*.32f,z=(j/3-1)*.31f,h=.089f+.116f*phase+(j%4)*.024f;
                bool ripe=phase==4;
                s.Box(x,z,.035f,.053f,.055f,h,ripe?0xb3a739:0x50984b);
                for(int k=0;k<3;k++)
                {
                    float a=j+k*2.1f;
                    for(int n=0;n<3;n++)s.Box(x+Mathf.Sin(a)*(.032f+n*.039f),z+Mathf.Cos(a)*(.032f+n*.039f),h*.43f+n*.036f,.061f,.067f,.071f,ripe?0xf3ba3c:0x80c45a);
                    if(ripe)s.Box(x+.058f*Mathf.Sin(a),z+.058f*Mathf.Cos(a),h-.076f,.061f,.065f,.156f,0xffd978);
                }
            }
        }
        void RefreshWorks()
        {
            RunStations();
            if(flame!=null)flame.localScale=new Vector3(1,.89f+.17f*Mathf.Sin(Time.time*8)+.063f*Mathf.Sin(Time.time*17),1);
            foreach(var t in turbines)t.rotor.localRotation=Quaternion.Euler(0,0,game.Tick*7.3f+elapsed*73);
            int power=game.Away?0:Math.Min(shields.Count,turbines.Count*2);
            for(int j=0;j<shields.Count;j++)shields[j].field.enabled=power<3 && j<power;
            heavens.SetFloat("_Ward",power>=3?1f:0f);
            heavens.SetFloat("_Impact",game.LastImpactAt<0?0:Mathf.Clamp01(1-(game.Tick-game.LastImpact)/15f));
            foreach(var o in animated)
            {
                var cell=game.Tiles[o.cell];
                int phase=cell.B==Block.Keg?(cell.Aging?2:cell.Work>0?1:0):cell.B==Block.Farm?
                    (cell.Count>0?4:Mathf.Clamp(1+cell.Work/160,1,3)):Mathf.Clamp(cell.Count,0,3);
                bool show=phase>0 || cell.B==Block.Keg;
                if(o.sprite.enabled!=show)o.sprite.enabled=show;
                if(!show)continue;
                string key=cell.B+" "+phase;
                var mf=o.sprite.GetComponent<MeshFilter>();
                if(mf.sharedMesh.name!=key)mf.sharedMesh=Carve(key,s=>Goods(s,cell.B,phase));
            }
            present.Clear();
            for(int i=0;i<game.Bots.Count;i++)
            {
                var bot=game.Bots[i];string id="carrier"+i;
                var p=Tween(bot.At,bot.Prev,bot.Step,4)+Vector3.up*(.68f+.045f*Mathf.Sin(Time.time*3+i));
                present.Add(id);
                if(!actors.TryGetValue(id,out var unit))
                {
                    unit=actors[id]=Draw(sceneRoot,"solid",Carve("carrier",s=>{
                        s.Box(0,0,0,.38f,.33f,.274f,0x256172);
                        s.Box(0,0,.27f,.31f,.28f,.075f,0xdcb05a);
                        s.Box(0,-.172f,.084f,.26f,.04f,.087f,0x75ffec);
                        foreach(int j in new[]{-1,1}){
                            s.Box(.26f*j,0,.12f,.14f,.14f,.17f,0xebac4a);
                            s.Box(.324f*j,0,.25f,.19f,.5f,.047f,0x569b9d);}
                    }));
                }
                unit.transform.SetPositionAndRotation(p,Quaternion.Euler(0,-90*Heading(bot.Prev,bot.At),0));
                if(bot.Cargo!=0)
                {
                    string payload=id+(bot.Cargo<0?" rice":" wine");present.Add(payload);
                    if(!actors.TryGetValue(payload,out var box))box=actors[payload]=Draw(sceneRoot,"solid",Carve(bot.Cargo<0?"bag":"flask",s=>{
                        s.Box(0,0,0,.19f,.2f,.174f,bot.Cargo<0?0xefbe6e:0x59b590);
                        s.Box(0,0,.17f,.114f,.11f,.077f,bot.Cargo<0?0xefd591:0xbe3d45);}));
                    box.transform.position=p+Vector3.down*.216f;
                }
            }
            vanished.Clear();
            foreach(var pair in actors)if(!present.Contains(pair.Key))vanished.Add(pair.Key);
            foreach(var key in vanished){Destroy(actors[key].gameObject);actors.Remove(key);}
        }
    }
}
