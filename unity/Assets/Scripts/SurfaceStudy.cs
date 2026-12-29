using System;
using UnityEngine;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        // Low relief cutaway walls. All offsets are in tile units.
        const int ScaleIron=0x3c474b, Ash=0x777f7c, Pewter=0xb5b9b3, BronzeEdge=0xc19a61, Cinnabar=0x864330, DarkTeal=0x244544;
        Surface Iron=>Layer("alloy");
        Surface Timber=>Layer("timber");
        Surface Vessel=>Layer("brass");
        Surface Masons=>Layer("masonry");
        Surface Detail=>Layer("lacquer");
        Surface LitParts=>Layer("lamp");

        // Turning, pressing and barrel hoops use an actual circular section.
        static void Wheel(Surface m,float x,float z,float y,float r,float r2,float h,int color,int sides=28,int top=-1)
        {
            Vector3 c=new Vector3(x,y+h,z);
            Vector3 unit=Vector3.right;
            for(int i=1;i<=sides;i++){
                float a=2*Mathf.PI*i/sides;
                var next=new Vector3(Mathf.Cos(a),0,Mathf.Sin(a));
                var lo=c-Vector3.up*h;
                m.Face(lo+unit*r,c+unit*r2,c+next*r2,lo+next*r,Ink(color));
                if(r2>0)m.Face(c,c+next*r2,c+unit*r2,c,Ink(top<0?color:top));
                unit=next;
            }
        }
        static void Span(Surface m,float x0,float z0,float x1,float z1,float y,float width,float height,int col)
        {
            Vector3 p=new Vector3(x0,y,z0),q=new Vector3(x1,y,z1);
            var v=(q-p).normalized;var w=new Vector3(-v.z,0,v.x)*(width*.5f);
            var a=p-w;var b=p+w;var c=q+w;var d=q-w;var t=Vector3.up*height;
            var color=Ink(col);
            m.Face(a+t,b+t,c+t,d+t,color);m.Face(b,b+t,a+t,a,color);m.Face(a,a+t,d+t,d,color);
            m.Face(d,d+t,c+t,c,color);m.Face(c,c+t,b+t,b,color);
        }
        void ShopFloor(int tx,int ty,bool metal,bool occupied,int seed)
        {
            float x=tx+.5f,z=-ty-.5f;
            var f=metal?Iron:Masons;
            f.Box(x,z,.001f,1,1,.033f,metal?0x4b5759:0x584f43);
            int c=(metal?0x849196:0xada083)+(seed%10)*0x010101;
            f.Box(x,z,.034f,.989f,.989f,.022f,c);
            if(metal){
                f.Box(x,z,.057f,.883f,.883f,.006f,c-0x040404);
                for(int j=-1;j<=1;j+=2)for(int k=-1;k<=1;k+=2)
                    Wheel(Detail,x+.452f*j,z+.452f*k,.057f,.017f,.013f,.009f,0x364448,8);
                if(!occupied&&CellAt(tx,ty-1)?[3]=="assembler"){
                    f.Box(x,z+.306f,.065f,.806f,.174f,.014f,ScaleIron);
                    for(int k=-8;k<=8;k++)f.Box(x+.045f*k,z+.306f,.079f,.022f,.146f,.017f,Ash);
                }
            }else{
                for(int j=0;j<3;j++){
                    float v=z+(j-1)*.33f;float dx=(j%2==0?.176f:-.17f);
                    f.Box(x-.247f+dx*.5f,v,.056f,.484f+dx,.325f,.008f,c+((seed+j)%4)*0x020202);
                    f.Box(x+.247f+dx*.5f,v,.056f,.484f-dx,.325f,.008f,c+((seed+5-j)%4)*0x020202);
                }
            }
            if(occupied){
                f.Box(x,z,.062f,.95f,.91f,.009f,metal?0x596165:0x7f7560);
                f.Box(x,z,.071f,.879f,.841f,.009f,metal?0x3e4c50:0x60554b);
            }
        }

        void RevealedWall(int tx,int ty,bool metal,bool door)
        {
            float x=tx+.5f,z=-ty-.5f;
            bool Has(int u,int v){
                var t=CellAt(u,v);return t!=null&&On(t,48)&&!On(t,1);
            }
            bool left=Has(tx-1,ty),right=Has(tx+1,ty),north=Has(tx,ty-1),south=Has(tx,ty+1);
            var m=metal?Iron:Timber;
            int foot=metal?0x475154:0x474240,body=metal?0x838d8e:0x805340;
            int cap=metal?0xb0b4af:0x45585a;
            void Edge(bool vert,bool a,bool b)
            {
                float lo=a?-.5f:-.199f,hi=b?.5f:.199f;
                float yOffset=vert?.003f:0;
                void Board(Surface s,float u,float v,float y,float w,float d,float h,int ink){
                    float start=Mathf.Max(u-w*.5f,lo),end=Mathf.Min(u+w*.5f,hi);
                    if(end<=start)return;
                    float mid=(start+end)*.5f,size=end-start;
                    s.Box(x+(vert?v:mid),z+(vert?mid:v),y+yOffset,vert?d:size,vert?size:d,h,ink);
                }
                // Interior side of the foot has a continuous stone apron, not a strip of turf.
                foreach(int k in new[]{-1,1}){
                    int nx=vert?tx+k:tx,ny=vert?ty:ty-k;
                    var room=CellAt(nx,ny);
                    if(room==null||room[9]==""&&room[11]=="")continue;
                    bool steel=room[15]=="industry";
                    Board(steel?Iron:Masons,0,k*.328f,.012f,1,.351f,.046f,steel?0x6d7777:0x8c7e66);
                    Board(m,0,k*.271f,.06f,1,.086f,.034f,foot);
                }
                if(door){
                    Board(m,0,0,.02f,1,.92f,.054f,metal?0x58676b:0x957459);
                    for(int k=-1;k<=1;k+=2){
                        Board(m,k*.414f,0,.077f,.172f,.52f,.69f,metal?ScaleIron:Cinnabar);
                        Board(m,k*.414f,0,.766f,.172f,.53f,.069f,cap);
                        Board(Detail,k*.414f,0,.835f,.077f,.388f,.021f,metal?0x273b41:0x443a31);
                        Board(LitParts,k*.414f,0,.856f,.036f,.197f,.013f,metal?0x66c8c5:0xf3bf77);
                        Board(m,0,k*.3f,.074f,.72f,.06f,.024f,metal?0xc3bba8:0x56392e);
                    }
                    if(metal)for(int k=-3;k<=3;k++){
                        Board(Detail,k*.093f,-.199f,.077f,.085f,.087f,.012f,(k&1)==0?0xd59e4e:0x414343);
                    }
                    return;
                }
                Board(m,0,0,.015f,1,.475f,.112f,foot);
                Board(m,0,0,.122f,1,.384f,.48f,body);
                if(metal){
                    Board(m,0,0,.163f,.948f,.40f,.30f,0x98a3a1);
                    Board(m,0,0,.50f,1,.422f,.05f,0x535f60);
                    Board(m,0,0,.598f,1,.418f,.043f,ScaleIron);
                    Board(m,0,0,.644f,.989f,.36f,.042f,cap);
                    Board(m,0,0,.687f,.958f,.305f,.016f,0x929d9d);
                    if((vert?ty:tx)%3==0){
                        Board(Detail,.147f,0,.704f,.383f,.182f,.016f,0x4b585e);
                        for(int i=0;i<6;i++)
                            Board(m,.001f+i*.058f,0,.722f,.028f,.172f,.015f,0xa4aeaa);
                    }
                }else{
                    Board(Timber,0,0,.152f,.955f,.398f,.362f,0x734935);
                    Board(Timber,0,0,.365f,1,.416f,.037f,0x502d23);
                    Board(Timber,0,0,.522f,1,.441f,.061f,0x935131);
                    Board(Detail,0,0,.583f,1,.451f,.019f,BronzeEdge);
                    Board(Masons,0,0,.604f,1,.51f,.063f,DarkTeal);
                    Board(Masons,0,0,.669f,1,.335f,.024f,cap);
                    for(int k=-4;k<=4;k++)Board(Masons,k*.111f,0,.693f,.034f,.482f,.021f,0x566c69);
                    Board(Detail,0,0,.716f,1,.061f,.034f,0x263d40);
                }
            }
            if(left||right||!north&&!south)Edge(false,left,right);
            if(north||south)Edge(true,south,north);
            if(!door&&(left||right)&&(north||south)){
                for(int a=-1;a<=1;a+=2)for(int b=-1;b<=1;b+=2){
                    var diag=CellAt(tx+a,ty-b);
                    if(diag==null||diag[9]==""&&diag[11]=="")continue;
                    bool steel=diag[15]=="industry";
                    (steel?Iron:Masons).Box(x+a*.351f,z+b*.351f,.012f,.3f,.3f,.044f,steel?0x697377:0x8c7e66);
                }
                m.Box(x,z,0,.445f,.445f,.746f,foot);
                m.Box(x,z,.748f,.43f,.43f,.054f,cap);
                m.Box(x,z,.803f,.322f,.322f,.022f,metal?0x69777a:0x283f40);
                if(metal)for(int k=-1;k<=1;k+=2)for(int j=-1;j<=1;j+=2)
                    Wheel(Detail,x+k*.108f,z+j*.108f,.826f,.032f,.028f,.022f,0xb1b2a5,8);
                else Wheel(Vessel,x,z,.826f,.118f,.053f,.088f,BronzeEdge,8);
            }
        }

        bool WorkshopPiece(int tx,int ty,string b,string[] t)
        {
            bool metal=t[15]=="industry";
            if(On(t,48)&&(metal||t[15]=="alchemy"||b=="brick_wall"||b=="auto_door")){
                RevealedWall(tx,ty,metal,On(t,32));return true;
            }
            float x=tx+.5f,z=-ty-.5f;
            if(b=="alchemy_stove"){MakeDing(x,z,On(t,64));return true;}
            if(b=="assembler"){Bench(x,z,On(t,64));return true;}
            if(b=="spirit_lamp"){
                if(metal){
                    Iron.Box(x,z,.082f,.717f,.553f,.185f,ScaleIron);
                    for(int k=-1;k<=1;k+=2){
                        Iron.Box(x+k*.3f,z+.096f,.252f,.064f,.094f,.608f,0x637175);
                        Iron.Box(x+k*.3f,z+.096f,.823f,.128f,.172f,.094f,Pewter);
                    }
                    Iron.Box(x,z,.842f,.863f,.365f,.201f,ScaleIron);
                    Iron.Box(x,z,.953f,.891f,.352f,.127f,Pewter);
                    for(int k=-1;k<=1;k++){
                        LitParts.Box(x,z-.189f,.862f+k*.047f,.708f,.038f,.038f,0x9bd4cf);
                        Iron.Box(x,z+k*.084f,1.08f,.713f,.032f,.027f,ScaleIron);
                    }
                    PointLight(scenery,new Vector3(x,.88f,z-.271f),new Color(.42f,.79f,.85f),1.59f);
                }else{
                    Wheel(Masons,x,z,.076f,.321f,.257f,.124f,0x4d5755,8);
                    Wheel(Vessel,x,z,.203f,.224f,.122f,.09f,0x976645,8);
                    Wheel(Timber,x,z,.287f,.084f,.073f,.476f,0x654435,8);
                    Wheel(Timber,x,z,.671f,.138f,.274f,.082f,0x4c3228,8);
                    Wheel(LitParts,x,z,.752f,.205f,.179f,.327f,0xe1a961,8);
                    for(int j=0;j<8;j++){
                        float a=j*Mathf.PI/4;
                        Timber.Box(x+Mathf.Cos(a)*.19f,z+Mathf.Sin(a)*.19f,.741f,.035f,.038f,.36f,0x4f352c);
                    }
                    Wheel(Vessel,x,z,1.08f,.307f,.328f,.041f,0xa77e47,8);
                    Wheel(Vessel,x,z,1.117f,.338f,.109f,.131f,0x3b5351,8);
                    Wheel(Vessel,x,z,1.251f,.081f,.017f,.106f,0xe1b66b,8);
                    PointLight(scenery,new Vector3(x,.894f,z),new Color(1,.59f,.261f),1.96f);
                }
                return true;
            }
            if(b=="storage_chest"&&metal){
                Iron.Box(x,z,.092f,.89f,.723f,.538f,0x364345);
                Iron.Box(x,z,.139f,.919f,.751f,.386f,0x64705f);
                Iron.Box(x,z,.624f,.931f,.782f,.099f,0x819184);
                Iron.Box(x,z,.717f,.813f,.667f,.048f,0x6d796a);
                foreach(int sign in new[]{-1,1}){
                    Iron.Box(x+sign*.31f,z,.114f,.079f,.829f,.684f,0x444c4a);
                    Iron.Box(x+sign*.31f,z-.422f,.434f,.093f,.036f,.132f,0xb0aa91);
                }
                Detail.Box(x,z,.765f,.332f,.154f,.011f,0xcbbd96);
                for(int k=-2;k<=2;k++)Detail.Box(x+.051f*k,z,.778f,.027f,.091f,.009f,0x746c51);
                return true;
            }
            if(b=="artisan_keg"){
                Wheel(Timber,x,z,.082f,.332f,.389f,.39f,0x78513c,16);
                Wheel(Timber,x,z,.472f,.389f,.338f,.367f,0x845838,16);
                Wheel(Vessel,x,z,.136f,.361f,.366f,.065f,0x514b40,16);
                Wheel(Vessel,x,z,.441f,.395f,.397f,.052f,0x554638,16);
                Wheel(Vessel,x,z,.744f,.359f,.353f,.065f,0x514b40,16);
                Wheel(Vessel,x,z,.828f,.35f,.35f,.05f,0x574135,16);
                Wheel(Vessel,x,z,.88f,.312f,.312f,.012f,0xae8558,16);
                for(int k=-2;k<=2;k++){
                    float len=Mathf.Sqrt(.093f-k*k*.0144f);
                    Span(Detail,x-len,z+k*.12f,x+len,z+k*.12f,.896f,.012f,.006f,0x815f45);
                }
                Wheel(Vessel,x-.15f,z+.079f,.894f,.053f,.05f,.043f,0x594230,12);
                Vessel.Box(x,z-.386f,.312f,.092f,.166f,.072f,0xc1964b);
                return true;
            }
            if(b=="drying_rack"){
                foreach(int k in new[]{-1,1})foreach(int j in new[]{-1,1})
                    Timber.Box(x+k*.382f,z+j*.269f,.093f,.054f,.065f,.716f,0x563727);
                for(int k=0;k<3;k++){
                    float h=.271f+k*.231f;
                    Timber.Box(x,z,h,.872f,.66f,.078f,0x764d34);
                    for(int j=-8;j<=8;j++)Timber.Box(x+j*.046f,z,h+.08f,.031f,.572f,.023f,0xb28e59);
                    foreach(int j in new[]{-1,1})Timber.Box(x,z+j*.304f,h+.084f,.916f,.047f,.075f,0x593927);
                }
                return true;
            }
            return false;
        }
        void MakeDing(float x,float z,bool active)
        {
            const int dark=0x493924,gold=0xc1934d,rim=0xe1c58a,teal=0x356660;
            void Ring(float y,float r,float r2,float h,int c,int n=32)=>Wheel(Vessel,x,z,y,r,r2,h,c,n);
            Ring(.084f,.49f,.481f,.08f,0x393c3c,8);Ring(.167f,.46f,.434f,.034f,0x757168,8);
            Ring(.201f,.403f,.381f,.031f,0x484440,8);
            Ring(.232f,.237f,.278f,.094f,0x372821);
            Wheel(active?LitParts:Vessel,x,z,.314f,.284f,.25f,.042f,active?0xe47538:0x8b4730);
            for(int j=0;j<3;j++){
                float a=(j+.25f)*Mathf.PI*2/3;
                float px=x+Mathf.Cos(a)*.299f,pz=z+Mathf.Sin(a)*.299f;
                Wheel(Vessel,px,pz,.218f,.079f,.06f,.21f,0x9d7037,8);
                Wheel(Vessel,px,pz,.4f,.068f,.105f,.078f,0xc79951,8);
            }
            Ring(.364f,.202f,.353f,.125f,0x6a4c2d);
            Ring(.489f,.359f,.392f,.119f,teal);
            Ring(.608f,.399f,.399f,.038f,gold);
            Ring(.646f,.397f,.351f,.126f,0x32534e);
            Ring(.77f,.364f,.405f,.057f,dark);
            Ring(.827f,.406f,.404f,.038f,gold);
            Ring(.865f,.392f,.377f,.012f,rim);
            Ring(.877f,.348f,.336f,.043f,0x212e2d);
            Ring(.92f,.321f,.24f,.081f,teal);Ring(1.001f,.248f,.214f,.023f,gold);
            Ring(1.024f,.213f,.149f,.059f,0x254944);
            Ring(1.083f,.126f,.124f,.029f,0xb38846,12);
            Ring(1.112f,.072f,.094f,.063f,0x347a74,8);Ring(1.175f,.094f,.018f,.079f,0x83b8a5,8);
            for(int j=0;j<16;j++){
                float a=j*Mathf.PI/8,c=Mathf.Cos(a),s=Mathf.Sin(a);
                Wheel(Vessel,x+c*.37f,z+s*.37f,.868f,.014f,.012f,.021f,dark,8);
                if(j%2==0)Wheel(Vessel,x+c*.263f,z+s*.263f,.976f,.026f,.022f,.021f,0x232c28,10);
            }
            foreach(int k in new[]{-1,1}){
                Vessel.Box(x+.42f*k,z,.548f,.155f,.095f,.072f,gold);
                Vessel.Box(x+.483f*k,z,.571f,.055f,.074f,.343f,0x9a713c);
                Vessel.Box(x+.431f*k,z,.899f,.164f,.102f,.056f,gold);
                Wheel(Vessel,x+.478f*k,z,.951f,.044f,.019f,.068f,rim,8);
            }
            PointLight(scenery,new Vector3(x,.763f,z-.324f),new Color(.98f,.46f,.18f),active?2.23f:1.37f);
        }

        void Bench(float x,float z,bool active)
        {
            const int amber=0xe7a748;
            void B(float dx,float dz,float y,float w,float d,float h,int c)=>Iron.Box(x+dx,z+dz,y,w,d,h,c);
            B(0,0,.083f,.977f,.989f,.157f,0x2a333a);
            B(0,0,.24f,.933f,.955f,.135f,0x899691);
            B(0,.011f,.371f,.871f,.90f,.046f,0x303c42);
            for(int i=-5;i<=5;i++)B(.053f*i,-.087f,.417f,.048f,.569f,.028f,0x717f80);
            foreach(int k in new[]{-1,1}){
                B(k*.373f,0,.419f,.159f,.824f,.143f,0xa6b3af);
                B(k*.371f,-.09f,.565f,.114f,.558f,.017f,ScaleIron);
                for(int j=-2;j<=2;j++){
                    float u=x+k*.371f,w=z+j*.109f-.09f;
                    Span(Detail,u-.055f,w-.026f,u+.055f,w+.026f,.584f,.061f,.016f,amber);
                }
                B(k*.147f,-.129f,.445f,.076f,.278f,.056f,0x32393b);
                B(k*.146f,-.129f,.501f,.073f,.182f,.048f,0xb5b7a6);
            }
            B(.014f,.345f,.419f,.938f,.257f,.224f,0x526165);
            B(.071f,.343f,.642f,.785f,.235f,.115f,0xbac2b9);
            for(int k=0;k<6;k++)B(.15f+.044f*k,.341f,.764f,.022f,.146f,.012f,0x384547);
            B(0,-.414f,.417f,.578f,.111f,.128f,0x2d393e);
            LitParts.Box(x-.076f,z-.415f,.551f,.303f,.054f,.018f,active?0x8addbe:0x56847e);
            for(int k=0;k<3;k++)Wheel(Detail,x+.129f+k*.048f,z-.416f,.549f,.017f,.017f,.025f,k==2?0xba4735:0xe6d7ae,8);
            Wheel(Vessel,x,z-.129f,.45f,.123f,.115f,.088f,0x3b5053,20);
            Wheel(Vessel,x,z-.129f,.54f,.088f,.083f,.023f,0x9eb5b7,20);
            Wheel(Vessel,x,z-.129f,.564f,.052f,.043f,.019f,0x273437,20);
            float px=x-.279f,pz=z+.284f;
            Wheel(Vessel,px,pz,.631f,.169f,.145f,.158f,ScaleIron);
            Wheel(Vessel,px,pz,.789f,.133f,.123f,.053f,0xc3ccc6);
            var arm=Draw(scenery,"alloy",Carve("factory.wrist.v2",m=>{
                Wheel(m,0,0,0,.106f,.094f,.163f,0x9d793f,12);
                Span(m,0,0,.262f,-.126f,.079f,.145f,.154f,0xd18d33);
                Span(m,0,0,.262f,-.126f,.228f,.059f,.021f,0x525750);
                Span(m,.262f,-.126f,.309f,-.397f,.021f,.112f,.125f,0xd4a046);
                Wheel(m,.262f,-.126f,.002f,.106f,.097f,.266f,0x434d4c,16,0xb8b9aa);
                Wheel(m,.262f,-.126f,.269f,.05f,.05f,.017f,0x455153,12);
                Wheel(m,.309f,-.397f,-.167f,.076f,.072f,.344f,0x525963,12,0xa4afb1);
                Wheel(m,.309f,-.397f,-.214f,.029f,.045f,.083f,0xd4c8a3,12);
            })).transform;
            arm.position=new Vector3(px,.845f,pz);
            if(active)turning.Add((arm,3));
        }
    }
}
