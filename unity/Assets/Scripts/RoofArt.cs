using UnityEngine;
namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        // Geometry shown only with the roof. The playable cutaway has no overhead
        // walls, so a closed room never hides the workbench in construction mode.
        void FullWall(Surface m,int tx,int ty,bool metal,bool door)
        {
            float x=tx+.5f,z=-ty-.5f;
            bool Neighbour(int a,int b)=>On(CellAt(a,b),48);
            bool w=Neighbour(tx-1,ty),e=Neighbour(tx+1,ty),n=Neighbour(tx,ty-1),s=Neighbour(tx,ty+1);
            void Run(bool v,bool low,bool high){
                float lo=low?-.5f:-.24f,hi=high?.5f:.24f;
                void Part(float u,float y,float width,float depth,float h,int c,float dv=0){
                    float a=Mathf.Max(lo,u-width*.5f),b=Mathf.Min(hi,u+width*.5f);
                    if(a>=b)return;
                    float mid=(a+b)*.5f;
                    m.Box(x+(v?dv:mid),z+(v?mid:dv),y+(v?.003f:0),v?depth:b-a,v?b-a:depth,h,c);
                }
                int deep=metal?0x344149:0x583021,edge=metal?0x939f9a:0x853f27;
                if(door){
                    for(int j=-1;j<=1;j+=2){
                        Part(j*.192f,.104f,.363f,.178f,1.26f,metal?0x717e83:0x85432b);
                        Part(j*.192f,.313f,.256f,.201f,.93f,metal?0x4c6064:0x9a4f2e);
                        Part(j*.166f,.851f,.22f,.22f,.173f,metal?0x90c3bb:0x572e23);
                        Part(j*.071f,.662f,.045f,.246f,.106f,BronzeEdge);
                    }
                }else{
                    Part(0,.616f,1,.476f,.844f,deep);
                    if(!metal){
                        Part(0,.831f,.78f,.487f,.418f,0xe3ae68);
                        for(int j=-3;j<=3;j++)Part(j*.099f,.821f,.028f,.523f,.441f,0x5b3326);
                        Part(0,1.037f,.83f,.524f,.031f,0x5a3222);
                        Part(0,.773f,.916f,.558f,.076f,0xa35531);
                    }else{
                        Part(0,.723f,.861f,.491f,.661f,0x7b8688);
                        Part(0,.934f,.712f,.498f,.315f,0x38464c);
                        for(int j=-1;j<=1;j++)Part(0,1.067f+j*.089f,.704f,.522f,.04f,0x667578);
                    }
                }
                for(int j=-1;j<=1;j+=2){
                    Part(.444f*j,.609f,.112f,.566f,.811f,edge);
                    Part(.444f*j,1.21f,.178f,.62f,.112f,deep);
                    Part(.444f*j,1.309f,.188f,.647f,.052f,metal?0x79878a:BronzeEdge);
                }
                Part(0,1.337f,1,.591f,.15f,deep);
            }
            if(w||e||!n&&!s)Run(false,w,e);
            if(n||s)Run(true,s,n);
        }

        void MillRoof(Surface m,int tx,int ty,string[] c)
        {
            float x=tx+.5f,z=-ty-.5f;
            string b=c[3];
            m.Box(x,z,1.377f,1,1,.158f,0x3c484e);
            m.Box(x,z,1.535f,.989f,.989f,.057f,0x929da1);
            m.Box(x,z,1.592f,.921f,.92f,.028f,0x78868a);
            if(b=="assembler"||b.Contains("furnace")){
                Wheel(m,x,z,1.619f,.445f,.409f,.071f,0x465158,24);
                Wheel(m,x,z,1.69f,.404f,.388f,.048f,0xafb5af,24);
                Wheel(m,x,z,1.738f,.346f,.365f,.02f,0x283438,24);
                for(int k=0;k<8;k++){
                    var a=Across(k*Mathf.PI/4)*.095f;
                    var d=Across(k*Mathf.PI/4+.38f)*.298f;
                    Span(m,x+a.x,z+a.z,x+d.x,z+d.z,1.759f,.091f,.025f,0x758083);
                }
                Wheel(m,x,z,1.759f,.134f,.113f,.078f,ScaleIron,12);
                Wheel(m,x,z,1.837f,.083f,.061f,.021f,BronzeEdge,12);
            }else if(!On(c,48)&&b=="stone_floor"&&Number(c[14])==1){
                m.Box(x,z,1.62f,.901f,.736f,.06f,0x4b595f);
                for(int j=-1;j<=1;j++){
                    m.Box(x+.28f*j,z,1.68f,.254f,.618f,.026f,0x4f727b);
                    m.Box(x+.28f*j,z+.229f,1.706f,.249f,.112f,.009f,0x6b8d91);
                }
                m.Box(x,z,1.715f,.897f,.035f,.03f,0x434f52);
            }else{
                m.Box(x,z,1.619f,.878f,.877f,.016f,0x8f9c9d);
                for(int j=-1;j<=1;j+=2)for(int k=-1;k<=1;k+=2)
                    Wheel(m,x+j*.397f,z+k*.397f,1.636f,.023f,.019f,.016f,0x465053,6);
                if(On(c,32))for(int j=-3;j<=3;j++)
                    m.Box(x+j*.095f,z,1.636f,.048f,.364f,.029f,0x48565b);
            }
            for(int k=-1;k<=1;k+=2){
                if(CellAt(tx+k,ty)?[12]!="metal")m.Box(x+k*.444f,z,1.53f,.114f,1,.19f,0x59676b);
                if(CellAt(tx,ty-k)?[12]!="metal")m.Box(x,z+k*.444f,1.53f,1,.114f,.185f,0x687579);
            }
        }

        void GlazedRoof(Surface m,int tx,int ty)
        {
            float x=tx+.5f,z=-ty-.5f;
            bool Tiled(int a,int b)=>CellAt(a,b)?[12]=="tile";
            int Rank(int a,int b){
                if(!Tiled(a,b))return -1;
                int r=Number(CellAt(a,b)[14]);
                if(r==0)for(int k=-1;k<=1;k+=2)
                    if(Tiled(a+k,b))r=Mathf.Max(r,Number(CellAt(a+k,b)[14]));
                return r;
            }
            int r0=Rank(tx,ty),rn=Rank(tx,ty-1),rs=Rank(tx,ty+1);
            float H(float r)=>1.573f+.236f*r+.047f*r*r;
            float middle=H(r0),north=H((r0+rn)*.5f),south=H((r0+rs)*.5f);
            float Y(float d)=>Mathf.Lerp(middle,d<0?south:north,Mathf.Abs(d)*2);
            void Slope(float a,float b,float left,float right,float extra,int col){
                var nw=new Vector3(x+left,Y(b)+extra,z+b);
                var sw=new Vector3(x+left,Y(a)+extra,z+a);
                var e=Vector3.right*(right-left);
                m.Face(sw,nw,nw+e,sw+e,Ink(col));
            }
            m.Box(x,z,1.38f,1,1,.072f,0x53372a);
            for(int j=0;j<4;j++){
                float a=-.5f+j*.25f,b=a+.25f;
                int hue=((tx+ty*7+j+40)&3)*0x020303;
                Slope(a,b,-.5f,.5f,.002f,0x29464a+hue);
                for(int k=-3;k<=3;k++){
                    float mid=k/7f;
                    var p0=new Vector3(x+mid,Y(a)+.013f,z+a);
                    var p1=new Vector3(x+mid,Y(b)+.013f,z+b);
                    Twig(m,p0,p1,.033f,.033f,0x476568+hue,6);
                }
                float front=Y(a)<Y(b)?a:b;
                m.Box(x,z+front,Y(front)+.005f,.998f,.023f,.018f,0x182f35);
                for(int k=-1;k<=1;k+=2){
                    if(!Tiled(tx+k,ty)||Rank(tx+k,ty)!=r0){
                        float edge=x+k*.498f;
                        m.Face(new Vector3(edge,1.431f,z+a),new Vector3(edge,Y(a),z+a),
                            new Vector3(edge,Y(b),z+b),new Vector3(edge,1.431f,z+b),Ink(0x4e3226));
                        Twig(m,new Vector3(edge,Y(a)+.038f,z+a),new Vector3(edge,Y(b)+.038f,z+b),.045f,.045f,0x283e43);
                    }
                }
            }
            for(int k=-1;k<=1;k+=2)if(!Tiled(tx,ty-k)){
                float h=Y(k*.5f);
                m.Box(x,z+.47f*k,1.449f,1,.062f,h-1.423f,0x643e29);
                m.Box(x,z+.473f*k,h-.013f,1,.078f,.055f,0xc19252);
                for(int i=-3;i<=3;i++){
                    var at=new Vector3(x+i/7f,h+.01f,z+.5f*k);
                    Twig(m,at-Vector3.forward*(k*.035f),at+Vector3.forward*(k*.037f),.06f,.053f,0x284448,8);
                }
            }
            if(r0>=rn&&r0>rs&&r0>0){
                float h=middle+.02f;
                m.Box(x,z,h,1,.202f,.094f,0x203d40);
                m.Box(x,z,h+.094f,1,.126f,.029f,0xad8050);
                m.Box(x,z,h+.123f,1,.147f,.059f,0x526d6b);
                for(int k=-1;k<=1;k+=2)if(!Tiled(tx+k,ty)){
                    var p=new Vector3(x+.27f*k,h+.16f,z);
                    for(int j=1;j<=5;j++){
                        var q=new Vector3(x+(.27f+.047f*j)*k,h+.16f+.009f*j*j,z);
                        Twig(m,p,q,.073f-j*.005f,.068f-j*.005f,0xc59852,8);
                        p=q;
                    }
                    Bud(m,p,.051f,.066f,BronzeEdge,0xedce90);
                }
            }
        }
    }
}
