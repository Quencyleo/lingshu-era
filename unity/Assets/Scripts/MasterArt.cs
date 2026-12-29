using System;
using UnityEngine;
namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        // Preserve the original skeleton, weapon sockets and action states. The coat,
        // topknot and curved collars belong to the 3D world, not the old HUD portrait.
        static void Turned(Surface m,Vector3 p,float x,float z,float rx,float rz,float h,int ink,int sides=14)
        {
            Vector3 high=p+Vector3.up*h;
            Vector3 a=Vector3.right*x,b=Vector3.right*rx;
            var tone=Ink(ink);
            for(int j=1;j<=sides;j++){
                var dir=Across(j*2*Mathf.PI/sides);
                var c=new Vector3(dir.x*rx,0,dir.z*rz);var d=new Vector3(dir.x*x,0,dir.z*z);
                m.Face(p+a,high+b,high+c,p+d,tone);
                m.Face(high,high+c,high+b,high,tone);
                a=d;b=c;
            }
        }
        Miniature SectLeader(Vector3 at)
        {
            const int ink=0x203446,sky=0x698eac,pearl=0xe0e1cc,gilt=0xdeb467,jadeGreen=0x56b2ac;
            const int hair=0x1d202d,lockLight=0x333543,skin=0xf3c6a0;
            var f=new Miniature{style=3,root=new GameObject("掌门").transform};
            f.root.SetParent(sceneRoot,false);f.root.position=at;f.root.localScale=Vector3.one*.057f;
            Transform Part(Transform parent,string key,Vector3 offset,Action<Surface> shape){
                var t=Draw(parent,"lacquer",Carve("master."+key,shape)).transform;
                t.localPosition=offset;t.name=key;return t;
            }
            f.body=Part(f.root,"robe",Vector3.zero,m=>{
                void Coat(float y,float r,float s,float h,int color)=>Turned(m,Vector3.up*y,r,r*.73f,s,s*.73f,h,color,18);
                Coat(2.31f,4.85f,4.61f,.62f,ink);
                Coat(2.92f,4.65f,4.58f,.34f,gilt);
                Coat(3.26f,4.58f,4.34f,1.43f,sky);
                Coat(4.69f,4.37f,2.98f,4.86f,pearl);
                for(int j=0;j<14;j++){
                    var d=Across(j*.448799f);
                    Twig(m,new Vector3(4.55f*d.x,3.38f,3.32f*d.z),new Vector3(3.02f*d.x,9.42f,2.22f*d.z),.242f,.11f,j%4==0?gilt:0xabc7cb,4);
                }
                Coat(9.3f,3.25f,3.16f,1.59f,ink);Coat(9.68f,3.31f,3.28f,.29f,gilt);
                Coat(10.89f,2.97f,3.97f,4.18f,0xa9c8d8);
                Coat(15.07f,3.97f,1.46f,1.28f,pearl);
                Coat(16.34f,1.47f,1.52f,.87f,skin);
                // Crossing collar: the left lapel covers the right (viewed from the front).
                Twig(m,new Vector3(-2.69f,15.85f,-1.54f),new Vector3(.45f,12.99f,-2.56f),.57f,.49f,pearl,7);
                Twig(m,new Vector3(2.55f,15.85f,-1.54f),new Vector3(-2.38f,10.84f,-1.94f),.66f,.54f,ink,7);
                Twig(m,new Vector3(2.62f,15.97f,-1.94f),new Vector3(-2.26f,10.98f,-2.39f),.24f,.21f,gilt,5);
                Bud(m,new Vector3(.26f,10.01f,-2.39f),.72f,.64f,0x285753,jadeGreen);
                for(int k=-1;k<=1;k+=2){
                    Twig(m,new Vector3(1.74f*k,10.24f,1.91f),new Vector3(3.65f*k,4.13f,4.56f),.599f,.327f,k==1?sky:ink);
                    Bud(m,new Vector3(3.65f*k,4.13f,4.56f),.411f,.639f,gilt,pearl);
                }
            });
            f.head=Part(f.body,"jade hairpin",new Vector3(0,16.3f,-.1f),m=>{
                void Head(float z,float y,float r,float s,float h,int c)=>Turned(m,new Vector3(0,y,z),r,r*.916f,s,s*.916f,h,c);
                Head(-.44f,0,1.31f,2.73f,1.19f,skin);
                Head(-.44f,1.19f,2.73f,2.97f,2.97f,skin);
                Head(.59f,.64f,2.36f,3.39f,3.13f,hair);
                Head(.02f,3.53f,3.36f,3.12f,1.47f,hair);
                Head(.02f,5,3.12f,1.83f,1.3f,lockLight);
                Head(.34f,6.28f,1.89f,1.61f,.47f,gilt);
                Head(.52f,6.75f,1.66f,1.84f,.89f,hair);
                Head(.52f,7.64f,1.84f,1.07f,.82f,lockLight);
                for(int i=-1;i<=1;i+=2){
                    m.Box(1.24f*i,-2.88f,1.87f,.95f,.457f,.62f,0x26202a);
                    m.Box(1.39f*i,-2.91f,2.49f,.87f,.347f,.142f,0x583d2f);
                    Twig(m,new Vector3(2.61f*i,4.19f,-1.63f),new Vector3(2.651f*i,-2.28f,-1.39f),.741f,.091f,hair);
                    Twig(m,new Vector3(.27f*i,5.33f,-2.23f),new Vector3(2.06f*i,2.91f,-2.453f),.78f,.093f,lockLight);
                }
                for(int j=-2;j<=2;j++){
                    var a=new Vector3(j*.931f,4.25f,1.69f);
                    var b=new Vector3(j*1.19f,.149f,2.81f);
                    Twig(m,a,b,1.183f,.88f,j%2==0?hair:lockLight);
                    Twig(m,b,new Vector3(j*.87f-1.159f,-7.54f+.913f*Mathf.Abs(j),5.015f),.88f,.17f,hair);
                }
                Twig(m,new Vector3(-3.02f,6.81f,.35f),new Vector3(3.5f,7.34f,.35f),.163f,.19f,gilt);
                Bud(m,new Vector3(3.53f,7.34f,.35f),.461f,.54f,0x2d7e80,jadeGreen);
                Bud(m,new Vector3(0,6.59f,-1.182f),.694f,.627f,0x46777e,jadeGreen);
                Twig(m,new Vector3(2.67f,6.9f,.34f),new Vector3(3.86f,3.84f,1.24f),.106f,.097f,gilt);
                Bud(m,new Vector3(3.86f,3.84f,1.24f),.366f,.627f,gilt,jadeGreen);
            });
            void Arm(Surface m){
                Turned(m,Vector3.up*-6.81f,1.82f,2.11f,1.8f,2.04f,.73f,ink);
                Turned(m,Vector3.up*-6.08f,1.84f,2.07f,1.76f,2.01f,.293f,gilt);
                Turned(m,Vector3.up*-5.79f,1.76f,2.01f,1.28f,1.58f,5.94f,pearl);
                Turned(m,Vector3.up*-.726f,1.48f,1.85f,1.51f,1.88f,.92f,sky);
                Turned(m,Vector3.up*.194f,1.51f,1.88f,1.49f,1.83f,.286f,gilt);
                Turned(m,Vector3.up*.48f,1.49f,1.83f,.75f,1.33f,.66f,pearl);
                Bud(m,new Vector3(0,-6.97f,-.367f),.94f,.924f,skin,skin);
            }
            void Foot(Surface m){
                Turned(m,Vector3.up*-4.44f,1.02f,1.41f,1.08f,1.19f,4.94f,ink);
                Turned(m,new Vector3(0,-5,-.72f),1.17f,2.09f,1.12f,1.93f,1.48f,0x262732);
            }
            f.left=Part(f.body,"sleeve",new Vector3(-4.01f,14.46f,0),Arm);
            f.right=Part(f.body,"sleeve",new Vector3(4.01f,14.46f,0),Arm);
            f.bootL=Part(f.root,"boot",new Vector3(-1.47f,5,0),Foot);
            f.bootR=Part(f.root,"boot",new Vector3(1.47f,5,0),Foot);
            return f;
        }
    }
}
