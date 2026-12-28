using UnityEngine;
using LingShu.Game;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        // The same geometry is shared by the river bank and the herb harvest tiles.
        void Sprig(Vector3 at,int seed,float scale)
        {
            var mesh=Carve("Golden sprig",s=>{
                for(int j=0;j<7;j++)
                {
                    float a=2.4f*j,x=Mathf.Cos(a),z=Mathf.Sin(a);
                    for(int k=0;k<3;k++)
                    {
                        float d=(.08f+k*.066f);
                        s.Box(x*d,z*d,k*(.065f+.017f*(j%3)),.10f-k*.016f,.10f-k*.016f,.11f,
                            k==2?0x95e6a8:k==1?0x4db48e:0x236858);
                    }
                }
                for(int i=-1;i<=1;i++)
                {
                    float x=i*.123f,z=i==0?.073f:-.055f,h=.49f-.117f*Mathf.Abs(i)+i*.043f;
                    s.Box(x,z,0,.036f,.043f,h,0x38775b);
                    s.Box(x,z,h-.04f,.118f,.115f,.127f,0xffaf33);
                    s.Box(x,z,h+.049f,.075f,.079f,.072f,0xffec8a);
                }
            });
            var plant=Draw(scenery,"solid",mesh);
            plant.transform.SetPositionAndRotation(at,Quaternion.Euler(0,seed%360,0));
            plant.transform.localScale=Vector3.one*scale;
        }
        void Crystal(Vector3 at,int seed)
        {
            var mesh=Carve("Blue jade",s=>{
                for(int i=0;i<5;i++)
                {
                    float x=i==0?0:Mathf.Cos(i*1.55f)*.207f,z=i==0?0:Mathf.Sin(i*1.55f)*.202f;
                    float h=i==0?.66f:.31f+.055f*i, w=i==0?.187f:.109f;
                    s.Box(x,z,-.03f,w*1.2f,w*1.2f,.22f,0x164467);
                    s.Box(x,z,.18f,w,w,h-.18f,0x2386b1);
                    s.Box(x,z,h*.65f,w+.004f,w+.004f,h*.35f,0x63ddec);
                    s.Box(x,z,h,w*.63f,w*.63f,.049f,0xddfff1);
                    s.Box(x-.018f,z-w*.5f,.24f,.043f,.02f,h-.24f,0x9dfff2);
                }
            });
            var r=Draw(scenery,"solid",mesh);
            r.transform.SetPositionAndRotation(at,Quaternion.Euler(0,seed%60-30,0));
        }
        void Landmark(int i,Block b)
        {
            var model=Carve("Relic "+b,s=>{
                s.Box(0,0,0,1.38f,1.35f,.14f,0x354359);
                s.Box(0,0,.14f,1.21f,1.23f,.10f,0x9eb3b2);
                s.Box(0,0,.24f,1.18f,1.17f,.19f,0x4b606a);
                s.Box(0,0,.43f,1.32f,1.33f,.085f,0x9b9586);
                if(b==Block.Ruin)
                {
                    for(int x=-1;x<=1;x+=2)for(int z=-1;z<=1;z+=2)
                    {
                        s.Box(x*.46f,z*.46f,.5f,.15f,.15f,1.02f,0x98382b);
                        s.Box(x*.46f,z*.46f,.53f,.20f,.20f,.14f,0xf1a847);
                        s.Box(x*.46f,z*.46f,1.32f,.25f,.25f,.15f,0xe09346);
                    }
                    s.Box(0,0,.52f,.59f,.55f,.21f,0x724928);
                    s.Box(0,0,.73f,.32f,.35f,.31f,0x52d2c3);
                    for(int j=0;j<6;j++)
                    {
                        float w=1.86f-.24f*j;
                        s.Box(0,0,1.45f+j*.102f,w,w,.122f,j==0?0xc68b45:j%2==0?0x326772:0x203f4b);
                    }
                    for(int x=-1;x<=1;x+=2)for(int z=-1;z<=1;z+=2)
                        s.Box(x*.885f,z*.885f,1.53f,.127f,.127f,.17f,0xf3bb61);
                    s.Box(0,0,2.04f,.22f,.22f,.18f,0xd88c49);
                    s.Box(0,0,2.22f,.13f,.13f,.13f,0x9dffea);
                }
                else if(b==Block.Sword)
                {
                    s.Box(0,0,.5f,.61f,.44f,.28f,0x2a394f);
                    s.Box(0,0,.77f,.24f,.115f,1.01f,0xd9e7ce);
                    s.Box(0,0,.77f,.088f,.136f,1.04f,0x256880);
                    s.Box(0,0,1.73f,.85f,.19f,.13f,0xe5ae50);
                    s.Box(0,0,1.81f,.148f,.15f,.44f,0x83342f);
                    s.Box(0,0,2.23f,.185f,.185f,.12f,0xf9c761);
                    for(int j=-1;j<=1;j+=2)s.Box(j*.378f,0,1.62f,.13f,.18f,.19f,0xb76f42);
                }
                else
                {
                    s.Box(0,0,.50f,.66f,.66f,1.39f,0x334870);
                    for(int j=-1;j<=1;j+=2)
                    {
                        s.Box(0,.336f*j,.62f,.076f,.05f,1.12f,0x8dd7f3);
                        s.Box(.336f*j,0,.62f,.05f,.076f,1.12f,0x8dd7f3);
                    }
                    s.Box(0,0,1.8f,.79f,.79f,.14f,0xb39f78);
                    s.Box(0,0,1.94f,.47f,.47f,.13f,0x5276ab);
                    s.Box(0,0,2.1f,.26f,.26f,.27f,0xa3ffed);
                }
            });
            var r=Draw(scenery,"solid",model);
            r.transform.position=Pos3(i);
            obstructions.Add(r.bounds);props.Add((i,r.transform));
        }
    }
}
