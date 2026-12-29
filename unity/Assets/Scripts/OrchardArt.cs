using System;
using UnityEngine;
using LingShu.Game;
namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        static Vector3 Across(float a) => new Vector3(Mathf.Cos(a),0,Mathf.Sin(a));
        static float Sample(int seed,int n)=>(Atlas.Hash(seed%30001,n,19)%1000)*.001f;
        static bool IsDune(string s)=>s=="beach_sand"||s=="desert_sand";
        // Draw the actual cells from the save. Four half-tile patches join on shared
        // samples; the ground transitions never alter harvesting or mouse selection.
        Color32 SoilMix(int i,int j)
        {
            int x=Mathf.FloorToInt(i*.5f),y=Mathf.FloorToInt(j*.5f);
            int count=0,sand=0,dark=0,bamboo=0;
            for(int a=(i&1)-1;a<=0;a++)
            for(int b=(j&1)-1;b<=0;b++){
                var tile=CellAt(x+a,y+b);
                if(tile==null)continue;
                count++;
                if(IsDune(tile[0]))sand++;
                if(tile[0]=="mountain")bamboo+=2;
                else if(tile[1]=="bamboo")bamboo++;
                if(tile[3]!=""||tile[2]=="mountain_rock")dark+=230;
                else if(tile[0]=="mountain")dark+=97;
                else if(tile[2]!=""||tile[5]!="")dark+=157;
            }
            count=Math.Max(1,count);
            return new Color32((byte)(255*sand/count),(byte)(dark/count),(byte)(125*bamboo/count),255);
        }
        void Glade(Surface turf,int tx,int ty,int seed,bool clear,bool sandy)
        {
            for(int i=0;i<2;i++)for(int j=0;j<2;j++){
                int u=2*tx+i,v=2*ty+j;
                var nw=new Vector3(u*.5f,0,-v*.5f);
                var s=Vector3.back*.5f;var e=Vector3.right*.5f;
                turf.SurfaceTint(nw+s,nw,nw+e,nw+s+e,SoilMix(u,v+1),SoilMix(u,v),SoilMix(u+1,v),SoilMix(u+1,v+1));
            }
            if(!clear)return;
            var p=new Vector3(tx+.14f+.71f*Sample(seed,16),.006f,-ty-.19f-.6f*Sample(seed,31));
            if(seed%10==1 || (sandy&&seed%7==0)){
                for(int k=0;k<2+seed%4;k++){
                    var at=p+Across(k*1.91f+seed%29)*(.049f+k*.039f);
                    float r=.012f+Sample(seed,k)*.038f;
                    Wheel(Detail,at.x,at.z,0,r*1.24f,r*.94f,.011f+r*.22f,sandy?0x897559:0x595c49,6,sandy?0xae976b:0x777556);
                }
            }
            if(seed%4>1||sandy&&seed%12!=0)return;
            var m=Layer("leaf");
            int hue=sandy?0xb89955:seed%3==0?0x929949:0x74884e;
            for(int i=0;i<4+seed%6;i++){
                var at=p+Across(i*2.4f)*(.02f*i);
                float h=.04f+.12f*Sample(seed,i+3);
                Frond(m,at,Across(7.4f*i+seed%13),h,h*.54f,.019f,h*.23f,sandy?0x756648:0x455d31,hue);
            }
            if(seed%35==1&&!sandy)for(int k=0;k<4;k++){
                var at=p+Across(k*2.4f)*(.031f*k);
                Wheel(m,at.x,at.z,.083f+.019f*k,.014f,.022f,.024f,k%2==0?0xe7d893:0xc4b576,5);
            }
        }
        // Tapered stems, handles and joins. Front winding faces out on all axes.
        static void Twig(Surface m,Vector3 p,Vector3 q,float r,float tip,int rgb,int sides=6)
        {
            Vector3 axis=(q-p).normalized;
            Vector3 u=Vector3.Cross(axis,Mathf.Abs(axis.y)>.96f?Vector3.forward:Vector3.up).normalized;
            Vector3 v=Vector3.Cross(u,axis);
            var prev=u;
            for(int i=1;i<=sides;i++){
                float a=2*Mathf.PI*i/sides;
                var dir=u*Mathf.Cos(a)+v*Mathf.Sin(a);
                m.Face(p+prev*r,q+prev*tip,q+dir*tip,p+dir*r,Ink(rgb));
                prev=dir;
            }
        }
        static void Frond(Surface m,Vector3 p,Vector3 d,float len,float rise,float half,float arch,int low,int high)
        {
            Vector3 mid=p+d*(len*.43f)+Vector3.up*(rise*.50f+arch);
            Vector3 tip=p+d*len+Vector3.up*rise;
            Vector3 w=new Vector3(-d.z,0,d.x)*half;
            var ridge=mid+Vector3.up*(half*.44f);
            var shade=Ink(low);var color=Ink(high);
            m.SurfaceTint(p,mid+w,tip,ridge,shade,color,color,color);
            m.SurfaceTint(p,ridge,tip,mid-w,shade,color,color,shade);
        }
        static void Bud(Surface m,Vector3 p,float r,float high,int side,int light,int n=7)
        {
            Wheel(m,p.x,p.z,p.y-high,.32f*r,r,high,side,n);
            Wheel(m,p.x,p.z,p.y,r,r*.62f,high*.69f,light,n);
            Wheel(m,p.x,p.z,p.y+high*.69f,.621f*r,.12f*r,.31f*high,light,n);
        }
        static void BambooStand(Surface m,int seed)
        {
            for(int i=0;i<5;i++){
                var outwards=Across(i*2.4f+seed);
                var baseP=outwards*(i*.063f);
                var reach=Vector3.up*(.774f+.283f*Sample(seed,i+23))+outwards*(.038f*i);
                Twig(m,baseP,baseP+reach,.022f,.011f,0x759256);
                for(int k=1;k<=7;k++){
                    Vector3 joint=baseP+reach*(k/7f);
                    float w=.024f-.00145f*k;
                    Twig(m,joint-Vector3.up*.008f,joint,w,w,0xbac07c);
                    if(k<3)continue;
                    var d=Across(i*2.24f+k*2.49f+seed);
                    var tail=joint+d*(.14f+.116f*Sample(i+seed,k))+Vector3.up*(.096f-.006f*k);
                    Twig(m,joint,tail,.006f,.0025f,0x758553,4);
                    for(int j=0;j<10;j++){
                        float spin=i*2.24f+k*2.49f+seed+(j%2==0?1:-1)*(1.276f-j*.091f);
                        float len=.099f+Sample(seed+i*17,k*17+j)*.089f;
                        Vector3 root=Vector3.Lerp(joint,tail,.21f+.084f*j);
                        int hue=k<4?0x407157:k==4?0x558052:k==5?0x70934d:k==6?0x91a956:0xacc269;
                        Frond(m,root,Across(spin),len,.025f-.015f*j,.017f+.004f*(i%3),.047f,0x254d39,hue);
                    }
                }
            }
        }
        static void Crown(Surface m,int type,int seed)
        {
            if(type==3){BambooStand(m,seed);return;}
            bool plum=type==2,pine=type==1;
            var bend=new Vector3(-.064f,.37f,.026f);
            Twig(m,Vector3.zero,bend,.079f,.049f,0x5c3c2c,8);
            Twig(m,bend,Vector3.up*.86f,.05f,.015f,0x674338);
            for(int j=0;j<6;j++)Twig(m,Vector3.up*.092f,Across(j*2.404f)*.18f,.046f,.012f,0x593928,5);
            int n=pine?25:17;
            for(int i=0;i<n;i++){
                float f=i/(float)n;
                var d=Across(2.398f*i+seed*2.14f);
                float l=(pine?.236f:.289f)*Mathf.Sqrt(1-f)*(.83f+.3f*Sample(seed,i));
                var h=Vector3.up*((pine?.23f:.31f)+f*(pine?.73f:.59f));
                var center=d*l+h;
                Twig(m,Vector3.Lerp(bend,Vector3.up*.82f,f),center,.02f,.006f,0x57372b,5);
                float radius=(pine?.128f:.15f)*(.94f+.28f*Sample(seed,i+41))*(pine?1-f*.59f:1-f*.24f);
                int dark=plum?0x80424a:pine?0x203f3d:0x274831;
                int light=plum?(i<7?0xb25d61:0xdd8d91):pine?0x3d6757:0x6b8546;
                int tip=plum?(i<7?0xdc8183:i<14?0xf8b6a7:0xffd6bc):pine?(i<15?0x547d68:0x789475):(i<10?0x849640:0xb6c35c);
                Bud(m,center,radius*.83f,(pine?.44f:.77f)*radius,dark,light,7);
                for(int k=0;k<42;k++){
                    var dir=Across(k*2.399f+f*4);
                    float level=k/42f,offset=radius*Mathf.Sqrt(1-level);
                    var leaf=center+dir*offset*.75f+Vector3.up*((level-.11f)*radius*(pine?.58f:.9f));
                    Frond(m,leaf,dir,radius*(.42f+.414f*Sample(i,k)),radius*(pine?-.34f:.13f-.27f*level),radius*(pine?.138f:.266f),radius*.209f,k%2==0?dark:light,k%3==0||k>25?tip:light);
                }
            }
        }
        void Orchard(int tile,int kind,Vector3 at,float height,int seed)
        {
            var mesh=Carve("thicket."+kind+"."+(seed%4),m=>Crown(m,kind,seed%4));
            var r=Draw(scenery,"leaf",mesh);
            r.transform.SetPositionAndRotation(at,Quaternion.Euler(0,(seed%113)*3.18f,0));
            r.transform.localScale=Vector3.one*height;
            forest.Add((tile,r));
        }
        void Herbs(Vector3 p,string res,int seed)
        {
            var m=Layer("leaf");
            if(res.Contains("mushroom")||res.Contains("shroom")){
                float f=res.Contains("giant")?2.08f:1;
                for(int k=0;k<4;k++){
                    var q=p+Across(seed%7+k*2.53f)*(.099f*k*f);
                    float r=f*(k==0?.127f:.052f+.013f*k);
                    Wheel(m,q.x,q.z,0,r*.432f,r*.317f,r*1.54f,0xe3c999,7);
                    Wheel(m,q.x,q.z,1.32f*r,r*.77f,r,.19f*r,0xd4b681,10);
                    Wheel(m,q.x,q.z,1.51f*r,r,r*.64f,.47f*r,k%2==0?0x9f392b:0xb75032,10);
                    Wheel(m,q.x,q.z,1.98f*r,r*.644f,r*.3f,.17f*r,0xd55c39,10);
                    for(int j=0;j<3;j++){
                        var a=q+Across(2.62f*j+k)*r*.452f;
                        Wheel(m,a.x,a.z,2.08f*r,.15f*r,.1f*r,.061f*r,0xf7d993,5);
                    }
                }
                return;
            }
            bool berry=res=="berry_bush";
            if(berry)Bud(m,p+Vector3.up*.17f,.313f,.159f,0x1d4034,0x356444,9);
            int n=berry?58:24;
            for(int i=0;i<n;i++){
                var d=Across(2.398f*i+seed%10);var v=Sample(seed,i);
                float h=i/(float)n;
                var origin=p+Vector3.up*(berry?.103f+.231f*h:.04f*h);
                Frond(m,origin,d,(berry?.35f:.23f)*(.8f+.5f*v)*(1-.48f*h),
                    berry?.027f-.116f*v:.023f+.20f*h,berry?.087f:.045f,.101f,berry?0x193d32:0x1a5542,
                    berry?(i%3==0?0x729651:0x487951):(i%3==0?0xa7c684:0x62a380));
            }
            for(int k=0;k<(berry?14:4);k++){
                float h=Sample(seed,k+32);
                var d=Across(2.3997f*k+seed%4);
                var q=p+d*((berry?.30f:.115f)*(1-h*.68f))+Vector3.up*(berry?.285f+.16f*h:.277f+.19f*h);
                if(!berry)Twig(m,p,q,.014f,.009f,0x6c8447,4);
                Bud(m,q,berry?.046f:.043f,.046f,berry?0x7e2624:0xc78133,berry?0xd5452e:0xf5c755);
                if(berry)Wheel(m,q.x-.009f,q.z+.012f,q.y+.041f,.012f,.01f,.006f,0xfab475,5);
            }
        }
        void Planting(Vector3 p,string id,int seed)
        {
            bool rice=id=="rice";
            var m=Layer("leaf");
            for(int i=0;i<9;i++){
                var basePt=p+new Vector3((i%3-1)*.31f+.05f*Sample(seed,i),0,(i/3-1)*.29f);
                float h=.249f+.174f*Sample(seed,i+11);
                for(int j=0;j<10;j++){
                    float a=j*2.4f+i;
                    Frond(m,basePt,Across(a),.22f-j*.013f,h*(.275f+.076f*j),rice?.021f:.045f,h*.279f,
                        rice?0x526431:0x305336,rice?(j%2==0?0xb9ae4e:0x8a9b48):0x82a354);
                }
                if(rice){
                    for(int k=0;k<3;k++){
                        var dir=Across(3.3f*k+.27f*i+seed%13);
                        var head=basePt+Vector3.up*(h+.014f*k)+dir*(.061f+.028f*k);
                        Twig(m,basePt,head,.009f,.008f,0xb9aa55,4);
                        for(int j=0;j<6;j++){
                            var kernel=head+dir*(.021f*j)-Vector3.up*(.0031f*j*j);
                            Wheel(m,kernel.x,kernel.z,kernel.y,.022f,.016f,.043f,j%2==0?0xe5b354:0xffda75,5);
                        }
                    }
                }else Bud(m,basePt+Vector3.up*h,.069f,.074f,0xa43527,0xd56f3c);
            }
        }
        void Pillar(Vector3 p)
        {
            float x=p.x,z=p.z;
            int basalt=0x46565a,gilt=0xbd8c44;
            Masons.Box(x,z,.006f,.806f,.806f,.123f,0x3e474a);
            Masons.Box(x,z,.129f,.731f,.731f,.096f,0x8d8d79);
            Wheel(Vessel,x,z,.225f,.352f,.29f,.084f,gilt,8);
            Wheel(Masons,x,z,.309f,.269f,.206f,.504f,basalt,8);
            Wheel(Vessel,x,z,.814f,.221f,.356f,.114f,0x90613a,8);
            Wheel(Vessel,x,z,.928f,.355f,.345f,.058f,0xd8ab60,8);
            Wheel(Detail,x,z,.986f,.289f,.28f,.017f,0x293a3b,16);
            Wheel(LitParts,x,z,1.003f,.185f,.18f,.009f,0x719e8d,16);
            for(int i=0;i<8;i++){
                var d=Across(i*.78539816f);
                var a=p+d*.286f;
                Wheel(Vessel,a.x,a.z,.983f,.037f,.018f,.082f,gilt,6);
                Twig(Vessel,p+d*.273f+Vector3.up*.305f,p+d*.218f+Vector3.up*.818f,.018f,.013f,gilt,6);
            }
            var gem=Draw(scenery,"lamp",Carve("soul.jade",m=>{
                Wheel(m,0,0,-.234f,0,.151f,.213f,0x227c75,6);
                Wheel(m,0,0,-.021f,.151f,.139f,.119f,0x50bcab,6);
                Wheel(m,0,0,.098f,.14f,0,.173f,0x92dac0,6);
            })).transform;
            gem.position=p+Vector3.up*1.304f;turning.Add((gem,2));
        }
        static void Horned(Surface m)
        {
            const int flank=0x485958,belly=0x708078,tip=0xd2a86e;
            Turned(m,new Vector3(0,.205f,.02f),.167f,.26f,.246f,.381f,.22f,flank,10);
            Turned(m,new Vector3(0,.425f,.02f),.246f,.381f,.146f,.31f,.169f,belly,10);
            Twig(m,new Vector3(0,.37f,-.186f),new Vector3(0,.661f,-.416f),.172f,.122f,belly,9);
            Bud(m,new Vector3(0,.63f,-.425f),.173f,.152f,0x5f7066,0x829181,10);
            Bud(m,new Vector3(0,.564f,-.578f),.096f,.076f,0x353537,0xb5b8a0);
            Twig(m,new Vector3(0,.39f,.32f),new Vector3(0,.51f,.467f),.053f,.025f,0xd2c7a4);
            for(int k=-1;k<=1;k+=2){
                for(int j=-1;j<=1;j+=2){
                    var hip=new Vector3(.129f*k,.366f,.237f*j);
                    Twig(m,hip,hip-Vector3.up*.342f,.076f,.043f,flank);
                    Wheel(m,hip.x,hip.z,.008f,.054f,.05f,.068f,0x343336,6);
                }
                Bud(m,new Vector3(.122f*k,.652f,-.55f),.031f,.033f,0x272628,0x282629);
                var horn=new Vector3(.109f*k,.71f,-.417f);
                var crook=horn+new Vector3(.092f*k,.195f,.089f);
                Twig(m,horn,crook,.053f,.038f,0xa88150);
                Twig(m,crook,crook+new Vector3(-.039f*k,.065f,.138f),.039f,.002f,tip);
                Twig(m,horn,horn+new Vector3(.161f*k,.036f,.056f),.061f,.012f,0x7c867a);
            }
        }
        void Millstone(Vector3 p)
        {
            float x=p.x,z=p.z;
            Wheel(Masons,x,z,0,.411f,.44f,.117f,0x3a4348,10);
            Wheel(Vessel,x,z,.117f,.422f,.328f,.121f,0x94663a,10);
            Wheel(Vessel,x,z,.238f,.327f,.311f,.264f,0x49716c,12);
            Wheel(Vessel,x,z,.503f,.356f,.367f,.058f,0xc19258,12);
            Wheel(Detail,x,z,.56f,.318f,.317f,.018f,0x37494a);
            Wheel(Vessel,x,z,.584f,.134f,.105f,.127f,BronzeEdge);
            for(int i=0;i<4;i++){
                var d=Across(i*Mathf.PI*.5f+.1745f);
                var a=p+Vector3.up*.654f;
                Twig(Vessel,a,a+d*.383f,.036f,.05f,0xa57438);
                Twig(Vessel,a+d*.38f,a+d*.388f+Vector3.up*.086f,.051f,.045f,BronzeEdge);
            }
        }
        void PressAt(Vector3 p)
        {
            float x=p.x,z=p.z;
            Masons.Box(x,z,.004f,.903f,.811f,.119f,0x615d56);
            for(int j=-2;j<=2;j++)Timber.Box(x+.163f*j,z,.123f,.155f,.82f,.084f,0x92643c);
            Wheel(Vessel,x,z,.207f,.308f,.312f,.101f,0x98633f);
            Wheel(Timber,x,z,.308f,.316f,.347f,.189f,0x986443,16);
            Wheel(Vessel,x,z,.491f,.351f,.35f,.045f,BronzeEdge,16);
            Wheel(Timber,x,z,.536f,.278f,.271f,.046f,0x68452c,16);
            for(int k=-1;k<=1;k+=2){
                Timber.Box(x+k*.387f,z,.208f,.095f,.156f,.801f,0x64402c);
                Vessel.Box(x+k*.387f,z,.268f,.117f,.169f,.069f,BronzeEdge);
                Vessel.Box(x+k*.387f,z,.779f,.117f,.169f,.078f,BronzeEdge);
            }
            Timber.Box(x,z,.906f,.985f,.179f,.119f,0x8b5733);
            for(int i=0;i<12;i++)Wheel(Iron,x,z,.578f+.047f*i,.055f,.076f,.047f,0x594835,8);
            Span(Timber,x-.221f,z-.249f,x+.221f,z+.249f,1.134f,.058f,.062f,0x784232);
            Wheel(Vessel,x,z,1.133f,.083f,.071f,.113f,BronzeEdge,8);
        }
        static void RuneStone(Surface s,Surface l,Vector3 p)
        {
            Wheel(s,p.x,p.z,.006f,.48f,.442f,.112f,0x433950,8);
            Wheel(s,p.x,p.z,.118f,.42f,.412f,.025f,0x846c66,12);
            Wheel(l,p.x,p.z,.143f,.363f,.365f,.018f,0x967dc2,20);
            Wheel(s,p.x,p.z,.161f,.345f,.343f,.011f,0x352940,20);
            for(int i=0;i<8;i++){
                var a=p+Across(i*.785398f)*.285f;
                var b=p+Across(i*.785398f+2.35619f)*.285f;
                Span(l,a.x,a.z,b.x,b.z,.175f,.012f,.008f,0xb093cd);
            }
            Bud(l,p+Vector3.up*.226f,.105f,.139f,0x66b8c5,0xabede6,6);
        }
        void Kiln(Vector3 p,bool spirit)
        {
            float x=p.x,z=p.z;
            int ember=spirit?0x66cec8:0xe79642;
            Iron.Box(x,z,.01f,.924f,.93f,.147f,0x30353b);
            Iron.Box(x,z,.154f,.876f,.88f,.123f,0x737977);
            Wheel(Vessel,x,z,.28f,.428f,.399f,.548f,0x504840,12);
            Wheel(Vessel,x,z,.828f,.416f,.46f,.117f,0x956e49,12);
            Wheel(Vessel,x,z,.945f,.466f,.438f,.062f,0xd4aa63,12);
            Wheel(Detail,x,z,1.007f,.389f,.396f,.041f,0x303536,16);
            Wheel(LitParts,x,z,1.05f,.324f,.31f,.054f,ember,16);
            for(int k=-1;k<=1;k+=2){
                for(int j=0;j<4;j++){
                    float u=j*.095f;
                    Iron.Box(x+k*(.046f+u),z,1.109f,.032f,.605f-.063f*j,.027f,0x493c32);
                }
                for(int j=-1;j<=1;j+=2){
                    float u=x+.351f*k,v=z+.355f*j;
                    Wheel(Iron,u,v,.228f,.123f,.089f,.651f,0x555a5c,8);
                    Wheel(Iron,u,v,.859f,.102f,.114f,.097f,0x989c92,8);
                    Wheel(Vessel,u,v,.956f,.065f,.066f,.047f,0x997246,8);
                }
            }
            Iron.Box(x,z-.394f,.32f,.501f,.099f,.411f,0x2f3436);
            LitParts.Box(x,z-.449f,.404f,.392f,.04f,.244f,ember);
            PointLight(scenery,p+Vector3.up*1.38f,spirit?new Color(.26f,1,.82f):new Color(1,.42f,.18f),2.33f);
        }
    }
}
