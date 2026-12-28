using System.Collections.Generic;
using UnityEngine;
using LingShu.Game;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        const int Bronze=0xc4863c, Brass=0xffce69, Patina=0x287770, Lacquer=0x762e22,
            Enamel=0xd5deda, Graphite=0x273340, Steel=0x617380, Safety=0xffad27, Ice=0x54e7eb;
        static void StudioFurniture(Surface s,Block b)
        {
            void Box(float x,float y,float z,float w,float h,float d,int c)=>s.Box(x,z,y,w,d,h,c);
            void Band(float y,float radius,float height,int c)
            {
                for(int j=-4;j<=4;j++)
                {
                    float r=2*radius*Mathf.Sqrt(1-j*j/21f);
                    s.Box(0,j*radius*.22f,y,r,radius*.223f,height,c);
                }
            }
            int[] sides={-1,1};
            if(b==Block.Crucible)
            {
                Band(.002f,.459f,.078f,0x43424b);Band(.078f,.408f,.032f,Bronze);
                foreach(int x in sides)foreach(int z in sides)
                {
                    Box(x*.206f,.108f,z*.19f,.092f,.243f,.091f,Bronze);
                    Box(x*.213f,.114f,z*.199f,.129f,.053f,.114f,Brass);
                }
                Band(.199f,.216f,.08f,0x44191b);
                Band(.275f,.28f,.075f,0x80441e); Band(.35f,.335f,.081f,Bronze);
                Band(.43f,.37f,.181f,0x24625e); Band(.603f,.344f,.067f,Bronze);
                Band(.664f,.294f,.066f,0x164349);Band(.725f,.323f,.05f,Brass);
                for(int j=0;j<12;j++)
                {
                    float a=j*Mathf.PI/6;
                    Box(.35f*Mathf.Sin(a),.48f,.35f*Mathf.Cos(a),.064f,.078f,.074f,Brass);
                }
                foreach(int j in sides)
                {
                    Box(.377f*j,.462f,0,.19f,.085f,.1f,Bronze);
                    Box(.449f*j,.493f,0,.07f,.337f,.09f,Brass);
                    Box(.387f*j,.777f,0,.185f,.076f,.097f,Brass);
                }
                Band(.765f,.264f,.051f,Patina);Band(.815f,.197f,.056f,0x39998c);
                Band(.87f,.115f,.036f,Bronze);Band(.905f,.072f,.09f,0x62f5c6);
                Box(0,.461f,-.373f,.116f,.123f,.064f,0x98ffd6);
            }
            if(b==Block.Cabinet)
            {
                Box(0,0,.071f,.94f,1.012f,.527f,0x411f25);
                for(int i=-1;i<=1;i++)for(int j=0;j<4;j++)
                {
                    float y=j*.212f+.102f;
                    Box(.286f*i,y,-.208f,.269f,.19f,.075f,(i+j)%2==0?0xa3542f:0x8c402a);
                    Box(.286f*i,y+.097f,-.252f,.108f,.053f,.021f,0xfee0a0);
                    Box(.286f*i,y+.041f,-.27f,.046f,.043f,.046f,Bronze);
                }
                foreach(int x in sides)
                {
                    Box(.45f*x,.056f,-.21f,.058f,.926f,.093f,Lacquer);
                    Box(.45f*x,.876f,-.21f,.07f,.038f,.108f,Brass);
                }
                Box(0,.973f,.051f,.987f,.1f,.671f,Lacquer);
                Box(0,1.066f,.015f,.98f,.027f,.65f,Bronze);
                foreach(int k in new[]{-1,0,1})
                {
                    float h=k==0?.21f:.146f;
                    Box(.284f*k,1.09f,0,.172f,h,.18f,k==0?Patina:0xf0e2b7);
                    Box(.284f*k,1.08f+h,0,.134f,.051f,.14f,0xa63124);
                    Box(.284f*k,1.123f+h,0,.067f,.018f,.085f,Brass);
                }
            }
            if(b==Block.ToolRack)
            {
                Box(0,.01f,.07f,.942f,.717f,.61f,Graphite);
                Box(0,.61f,.241f,.94f,.651f,.169f,Steel);
                Box(0,.705f,.153f,.84f,.51f,.032f,Graphite);
                foreach(int x in sides)
                {
                    Box(.218f*x,.074f,-.263f,.408f,.515f,.078f,Enamel);
                    for(int j=0;j<3;j++)Box(.218f*x,.159f+j*.143f,-.303f,.293f,.039f,.022f,Steel);
                    Box(.429f*x,.034f,-.24f,.072f,.566f,.16f,Steel);
                    Box(.429f*x,.82f,.169f,.073f,.396f,.191f,Enamel);
                }
                Box(0,.617f,0,.963f,.075f,.72f,Enamel);Box(0,1.214f,.193f,.974f,.081f,.277f,Enamel);
                Box(0,1.19f,.066f,.693f,.053f,.072f,Ice);
                for(int i=-2;i<=2;i++)
                {
                    Box(i*.145f,.81f,.094f,.047f,.271f,.054f,i%2==0?Safety:0xb8cbd5);
                    Box(i*.145f,1.07f,.096f,.11f,.055f,.057f,Enamel);
                }
                Box(.16f,.706f,-.09f,.296f,.066f,.241f,Steel);
                Box(-.21f,.7f,-.096f,.189f,.144f,.194f,0xd06029);
            }
            if(b==Block.Assembler)
            {
                Box(0,.008f,0,.938f,.199f,.913f,Graphite);
                Box(0,.17f,0,.969f,.193f,.932f,Enamel);
                Box(0,.354f,0,.779f,.016f,.757f,Graphite);
                foreach(int x in sides)
                {
                    Box(x*.433f,.34f,0,.11f,.107f,.741f,Graphite);
                    for(int j=-2;j<=2;j++)for(int k=0;k<3;k++)
                        Box(x*(.395f+.034f*k),.447f,.145f*j+.018f*k,.035f,.018f,.078f,Safety);
                    Box(x*.256f,.37f,0,.042f,.052f,.636f,Enamel);
                    Box(x*.42f,.097f,-.459f,.095f,.218f,.062f,Steel);
                }
                for(int j=-3;j<=3;j++)for(int k=0;k<3;k++)
                    Box(j*.108f-.014f*k,.369f,.43f-k*.043f,.068f,.019f,.042f,Safety);
                Box(0,.37f,0,.32f,.056f,.29f,Steel);Box(.024f,.427f,0,.195f,.055f,.231f,Ice);
                Box(-.292f,.387f,.211f,.31f,.163f,.294f,Graphite);
                Box(-.292f,.54f,.211f,.255f,.107f,.245f,Safety);
                Box(-.292f,.642f,.211f,.228f,.066f,.215f,Steel);
                Box(.311f,.37f,.279f,.238f,.292f,.175f,Enamel);
                Box(.311f,.486f,.18f,.185f,.142f,.036f,Graphite);
                for(int k=0;k<3;k++)Box(.26f+.056f*k,.506f,.161f,.027f,.047f+.023f*k,.028f,Ice);
                Box(0,.109f,-.467f,.551f,.132f,.031f,Graphite);
                for(int k=0;k<4;k++)Box(-.19f+.077f*k,.147f,-.487f,.046f,.064f,.036f,Steel);
            }
        }
        readonly List<(int cell,Transform head,MeshRenderer hot,MeshRenderer ready,Light light)> motors=
            new List<(int,Transform,MeshRenderer,MeshRenderer,Light)>();
        void StationMotor(int tile, Vector3 pos)
        {
            bool machine=game.Tiles[tile].B==Block.Assembler;
            var arm=Draw(scenery,"solid",Carve(machine?"gripper":"incense",s=>{
                if(machine)
                {
                    // Oversized shoulder, articulated white boom, twin yellow fingers.
                    for(int k=0;k<6;k++)s.Box(-.014f*k,.012f*k,.072f*k,.182f,.188f,.107f,Safety);
                    s.Box(-.08f,.062f,.38f,.252f,.243f,.197f,Graphite);
                    foreach(int j in new[]{-1,1})
                    {
                        s.Box(-.08f,.193f*j+.062f,.407f,.128f,.15f,.128f,Steel);
                        s.Box(-.08f,.266f*j+.062f,.438f,.076f,.033f,.069f,Safety);
                    }
                    for(int k=0;k<7;k++)
                    {
                        s.Box(-.025f+.057f*k,.031f-.041f*k,.492f-.033f*k,.153f,.166f,.145f,Enamel);
                        s.Box(-.025f+.057f*k,.031f-.041f*k,.632f-.033f*k,.084f,.061f,.018f,k==3?Ice:Steel);
                    }
                    s.Box(.317f,-.217f,.247f,.193f,.177f,.173f,Safety);
                    s.Box(.317f,-.217f,.095f,.155f,.156f,.158f,Graphite);
                    s.Box(.317f,-.217f,.049f,.145f,.146f,.05f,Ice);
                    foreach(int j in new[]{-1,1})
                    {
                        s.Box(.317f+.084f*j,-.217f,-.089f,.055f,.071f,.211f,Safety);
                        s.Box(.317f+.067f*j,-.217f,-.093f,.074f,.071f,.056f,Graphite);
                    }
                }
                else
                {
                    // Three small puffs wind up from the vents. Rotating around the lid keeps the bronze body fixed.
                    for(int n=0;n<4;n++)s.Box(.045f*Mathf.Cos(n*2f),.071f*Mathf.Sin(1.7f*n),n*.093f,.049f,.049f,.044f,0xa3e6cb);
                }
            })).transform;
            arm.position=pos+(machine?new Vector3(-.292f,.686f,.211f):new Vector3(0,1.018f,0));
            var heat=Draw(scenery,"lamp",Carve(machine?"weld":"embers",s=>{
                if(machine){
                    s.Box(.041f,-.017f,.494f,.083f,.096f,.091f,0x77fbff);
                    s.Box(.166f,-.49f,.145f,.125f,.021f,.084f,Ice);
                }else{
                    s.Box(0,0,.124f,.396f,.398f,.146f,0xff7d1b);
                    s.Box(0,0,.739f,.477f,.476f,.038f,0xffd271);
                }
            }));
            heat.transform.position=pos;
            var output=Draw(scenery,"lamp",Carve(machine?"case-ready":"pill-ready",s=>{
                s.Box(0,0,0,.153f,.142f,.146f,machine?Ice:Brass);
                s.Box(0,0,.142f,.094f,.092f,.051f,0xffedb6);
            }));
            output.transform.position=pos+(machine?new Vector3(.107f,.556f,-.09f):Vector3.up*1.106f);
            var light=PointLight(scenery,pos+new Vector3(.04f,1.18f,-.36f),
                machine?new Color(.27f,.79f,1f):new Color(1f,.40f,.088f),3.3f);
            motors.Add((tile,arm,heat,output,light));
        }
        void RunStations()
        {
            foreach(var m in motors)
            {
                var cell=game.Tiles[m.cell];bool busy=cell.Work>0;
                bool metal=cell.B==Block.Assembler;
                m.head.gameObject.SetActive(busy||metal);
                float t=(cell.Work+elapsed*10*game.Rate[m.cell])*.068f;
                m.head.localRotation=Quaternion.Euler(0,metal?(busy?Mathf.Sin(t)*29:-23):t*42,0);
                m.hot.enabled=busy&&(!metal||Mathf.Abs(Mathf.Sin(t))<.45f);
                m.ready.enabled=cell.Count==1;
                // A hot crucible and a live welding head throw different light onto the
                // same floor. The simulation clock freezes their glow when paused.
                m.light.enabled=busy||cell.Count>0;
                m.light.intensity=!busy?.44f:metal?(m.hot.enabled?2.44f:1.04f):1.85f+.23f*Mathf.Sin(t*1.9f);
            }
        }
    }
}
