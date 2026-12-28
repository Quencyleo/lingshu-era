Shader "LingShu/Heaven"
{
    Properties
    {
        _Range ("Distant peaks",2D)="white"{}
        _Night ("Night",Float)=0
        _Day ("Daylight",Float)=0
        _Arcs ("Solar mirrors",Float)=0
        _Hour ("Valley clock",Float)=0
        _Ward ("Ward",Float)=0
        _Impact ("Impact",Float)=0
    }
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
        Cull Off ZWrite Off
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.0
            #include "UnityCG.cginc"
            struct Varying {float4 pos:SV_POSITION;float3 ray:TEXCOORD0;};
            sampler2D _Range;
            float _Night,_Day,_Arcs,_Hour,_Ward,_Impact;
            Varying vert(float4 v:POSITION)
            {
                Varying o; o.pos=UnityObjectToClipPos(v);o.ray=v.xyz;return o;
            }
            float hash(float2 p){return frac(sin(dot(p,float2(41.3,119.1)))*19242.7);}
            float grain(float2 p)
            {
                float2 k=floor(p),f=frac(p);
                f=f*f*(3.-2.*f);
                return lerp(lerp(hash(k),hash(k+float2(1,0)),f.x),
                            lerp(hash(k+float2(0,1)),hash(k+1.),f.x),f.y);
            }
            float4 frag(Varying i):SV_Target
            {
                float3 ray=normalize(i.ray);
                float h=asin(clamp(ray.y,-1.,1.));
                float az=atan2(ray.x,ray.z);
                float u=1.-abs(frac((az+.15)/6.2831853*2.+.25)*2.-1.);
                float v=saturate((h+.013)*1.34);
                float3 panorama=tex2D(_Range,float2(u,v)).rgb;
                float3 sky=lerp(panorama,float3(.032,.052,.164),smoothstep(.71,.98,h));
                float air=smoothstep(.135,.32,h);
                sky=lerp(sky,lerp(float3(.7,.85,.92),float3(.07,.30,.68),smoothstep(.12,.94,h)),_Day*(.39+.61*air)*.9);
                sky=lerp(sky,sky*float3(.16,.21,.43)+float3(.007,.02,.05),_Night);
                float2 q=floor(float2(az,h)*625.);
                sky+=step(.99926,hash(q))*(.49+.23*sin(_Time.y*2.+q.x))*air*(1.-.87*_Day);
                // One satellite, lit from the direction of the star. Let the mist cross its lower limb.
                float2 moon=float2((az+.706)*.94,h-.32);
                float r=length(moon)/.196;
                if(r<1.23)
                {
                    float3 normal=float3(moon/.196,sqrt(saturate(1.-r*r)));
                    float lit=dot(normal,float3(.96,.19,-.24));
                    float phase=smoothstep(-.12,.48,lit);
                    float2 basin=normal.xy*8.+normal.z*2.3;
                    float dust=grain(basin)+.39*grain(basin*3.7)+.18*grain(basin*11.5);
                    float3 mineral=lerp(float3(.125,.17,.37),float3(.80,.53,.56),phase);
                    mineral*=.77+.3*dust;
                    float horizon=smoothstep(.16,.325,h);
                    float edge=exp(-abs(r-1.)*104.);
                    sky=lerp(sky,mineral,(.65-.32*_Day+.12*_Night)*horizon*(1.-smoothstep(.995,1.005,r)));
                    sky+=(edge+.19*exp(-abs(r-1.)*15.))*float3(1.,.70,.54)*(.12+.8*phase)*horizon;
                }
                float2 a=float2(az+.059-.52*_Hour,h-.315-.125*_Day);
                float d=length(a);
                float sunset=1.-smoothstep(.08,.94,_Night);
                sky+=sunset*(float3(1.,.51,.16)*.00285/(d*d+.0027)
                     +float3(.48,.24,.08)*exp(-abs(a.y)*420.)*exp(-abs(a.x)*6.)
                     +float3(1,.95,.72)*(1.-smoothstep(.018,.024,d)));
                if(_Arcs>.5 && d<.28)
                {
                    // Each shipment seats another set of hexagonal mirrors on the same sphere.
                    // Assign whole panels rather than clipping the sky along a sector angle.
                    float2 coords=a/.114;
                    float depth=sqrt(saturate(1.-dot(coords,coords)));
                    float t=_Time.y;
                    if(d<.114)
                    {
                        float2 lattice=coords*5.85/(.68+depth*.32)+float2(t*.027,0);
                        float2 size=float2(1.,1.732);
                        float2 p1=frac(lattice/size+.5)*size-size*.5;
                        float2 p2=frac(lattice/size)*size-size*.5;
                        float2 delta=dot(p1,p1)<dot(p2,p2)?p1:p2;
                        float2 k=abs(delta);
                        float hex=max(k.x,dot(k,float2(.5,.866)));
                        float2 panel=floor((lattice-delta)*2.+.5);
                        float installed=step(hash(panel),_Arcs/12.);
                        float seam=smoothstep(.425,.495,hex);
                        float fresnel=.45+.55*(1.-depth);
                        float glint=.5+.5*sin(dot(panel,float2(3,2))+t*1.7);
                        sky+=installed*float3(1,.76,.43)*fresnel*(.095+seam*.86+.33*glint*glint);
                    }
                    float2 spin=float2(dot(a,float2(.931,.365)),dot(a,float2(-.365,.931)));
                    float2 idx=spin/float2(.216,.04);
                    float band=length(idx);
                    float track=exp(-abs(1.-band)*69.)+.094*exp(-abs(1.-band)*11.);
                    float theta=atan2(idx.y,idx.x);
                    float front=spin.y<0 || d>.113 ? 1. : .23;
                    sky+=front*float3(.4,.8,1.)*track*(.23+.048*_Arcs);
                    float phase=t*.21;
                    float2 anchor=float2(cos(phase)*.216,sin(phase)*.04);
                    sky+=float3(.4,.78,1.)*.000022/(dot(spin-anchor,spin-anchor)+.000011);
                    sky+=float3(.78,.91,1.)*exp(-abs(1.-band)*27.)*pow(saturate(cos(theta-phase)),24.);
                    sky+=float3(.98,.7,.28)*exp(-abs(d-.114)*745.)*(.14+.031*_Arcs);
                }
                if(_Ward>.5)
                {
                    float2 grid=float2(az*cos(h),h)*6.72;
                    float2 pitch=float2(1.,1.73205);
                    float2 cell=abs(frac(grid/pitch+.5)-.5)*pitch;
                    float2 alt=abs(frac(grid/pitch)-.5)*pitch;
                    cell=dot(cell,cell)<dot(alt,alt)?cell:alt;
                    float edge=smoothstep(.481,.5,max(cell.x,dot(cell,float2(.5,.866))));
                    float scan=pow(frac(h*.64-_Time.y*.084),15.);
                    sky+=float3(.136,.82,.87)*(.027+edge*(.13+.21*scan+.6*_Impact)+scan*.084)*smoothstep(.04,.22,h);
                }
                return float4(lerp(sky,unity_FogColor.rgb,saturate((-h-.025)*7)),1);
            }
            ENDCG
        }
    }
}