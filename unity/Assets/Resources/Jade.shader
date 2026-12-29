Shader "LingShu/Jade"
{
    Properties
    {
        _MainTex ("Pigment",2D)="white"{}
        _Glow ("Emission",Float)=0
        _Water ("Stream",Float)=0
        _Finish ("Surface family",Float)=0
        _Cutoff ("Edge",Range(0,1))=.45
    }
    SubShader
    {
        Tags {"Queue"="AlphaTest" "RenderType"="TransparentCutout"}
        LOD 200
        Cull Off
        CGPROGRAM
        #pragma surface surf Lambert alphatest:_Cutoff addshadow fullforwardshadows
        #pragma target 3.5
        sampler2D _MainTex;
        half _Glow, _Water, _Finish;
        float dust(float2 id)
        {
            // Both sides of a cell boundary must compute exactly the same corner.
            // Keep the mix in integers; float contraction produces visible seams here.
            uint2 v=(uint2)(int2)id;
            uint h=v.x*15823u+v.y*134053u+7937u;
            h=(h^(h>>16))*0x7feb352du;
            h=(h^(h>>15))*0x846ca68bu;
            return ((h^(h>>16))&65535u)*(1./65535.);
        }
        float fiber(float2 p)
        {
            float2 i=floor(p),f=frac(p);
            f=f*f*(3.-2.*f);
            return lerp(lerp(dust(i),dust(i+float2(1,0)),f.x),
                        lerp(dust(i+float2(0,1)),dust(i+1.),f.x),f.y);
        }
        struct Input {float2 uv_MainTex;float3 worldPos;fixed4 color:COLOR;};
        void surf(Input IN,inout SurfaceOutput o)
        {
            fixed4 c=tex2D(_MainTex,IN.uv_MainTex)*IN.color;
            float2 q=IN.worldPos.xz;
            float n=.5+.5*sin(q.x*1.94+sin(q.y*.84));
            float luma=dot(c.rgb,float3(.215,.692,.093));
            float2 p=q+IN.worldPos.y*float2(.728,1.273);
            float2 u=IN.uv_MainTex;
            float2 border=min(u,1.-u)/max(fwidth(u),.001);
            float nearEdge=1.-smoothstep(.18,1.02,min(border.x,border.y));
            float grain=dust(floor(p*128.))-.5;
            float3 paint=c.rgb;
            if(_Finish < -1.5)
            {
                // Shared vertices carry biome weights. Break up the border in world space
                // (no texture repetition or moving noise when the view is dragged).
                float big=fiber(q*.41);
                float hue=fiber(q*1.72+big*.46);
                float turf=fiber(q*6.5+2.*hue);
                float moss=fiber(q*22.7);
                float lichen=fiber(q*41.+2.*turf);
                float granules=fiber(q*68.7);
                float spread=IN.color.r + .35*(hue-.5)+.30*(turf-.5)+.22*(moss-.5)+.071*grain;
                float dirt=smoothstep(.38,.68,spread);
                float dry=smoothstep(.06,.46,spread);
                float patch=smoothstep(.04,.96,big*.73+hue*.29+.124*(turf-.5));
                float3 pasture=lerp(float3(.211,.298,.214),float3(.437,.471,.293),patch);
                pasture=lerp(pasture,float3(.479,.434,.264),.79*dry);
                float3 dune=lerp(float3(.566,.459,.327),float3(.74,.647,.487),.59*hue+.41*turf);
                float clump=step(.57,turf)*smoothstep(.51,.88,lichen);
                float wash=.976+.104*(turf-.42)+.108*(moss-.4)+.089*(granules-.41)+.107*grain;
                paint=lerp(pasture*(1.+.16*clump),dune,dirt)*wash;
                paint=lerp(paint,paint*float3(.74,.84,.82),IN.color.b);
                paint=lerp(paint,float3(.356,.373,.335)*wash,smoothstep(.48,.98,IN.color.b));
                paint*=1.-.49*IN.color.g;
            }
            else if(_Finish<-.5)
            {
                float organic=saturate((c.g-max(c.r,c.b)) * 6.);
                paint=lerp(luma.xxx,c.rgb,.60)*float3(.83,.80,.73);
                paint*=lerp(1.,.86,organic);
                paint*=.92+.10*fiber(q*1.75)+grain*.085;
            }
            else if(_Finish<.5)
            {
                paint=lerp(luma.xxx,c.rgb,.69);
                paint*=float3(.9,.885,.855)*(.987+.075*grain);
            }
            else if(_Finish<1.5)
            {
                float brush=fiber(p*float2(5.,123.))-.5;
                float wear=fiber(p*float2(11.,17.));
                float shine=.5+.5*cos(dot(p,float2(3.2,-1.64)));
                paint*=.936+.093*brush+.066*grain+.093*wear;
                paint+=float3(.038,.05,.056)*shine*luma;
                paint=lerp(paint,paint*.64,nearEdge);
                paint+=float3(.1,.103,.09)*(.23+.77*wear)*(1.-smoothstep(.22,1.4,abs(min(border.x,border.y)-1.32)));
            }
            else if(_Finish<2.5)
            {
                float2 t=float2(p.x,p.y+.012*sin(p.x*5.+p.y*14.));
                float knot=fiber(t*float2(3.,53.));
                float fine=sin(291.*t.y+17.*knot+3.*sin(t.x*1.84));
                paint*=.89+.17*knot+.056*fine+.075*grain;
                paint*=1.-nearEdge*.19;
            }
            else if(_Finish<3.5)
            {
                float patina=fiber(p*17.);
                paint*=.923+.137*patina+.118*grain;
                paint+=float3(.11,.083,.047)*smoothstep(.78,.97,sin(p.x*22.-p.y*18.))*luma;
            }
            else if(_Finish<4.5)
            {
                float stone=fiber(p*7.);
                float cloud=fiber(p*float2(3.,13.))-.5;
                float vein=1.-smoothstep(.015,.054,abs(.47-stone+.36*cloud));
                paint*=.95+stone*.093+grain*.103+.10*cloud-.035*vein;
                paint*=1.-nearEdge*.30;
            }
            else if(_Finish>6.5)
            {
                paint*=.9+.09*fiber(p*12.)+.09*fiber(p*float2(3.,92.))+.101*grain;
                paint*=1.-.21*nearEdge;
            }
            else if(_Finish<5.5) paint*=.977+grain*.043;
            else
            {
                paint*=.984+.065*grain+.117*(fiber(p*27.)-.5);
                paint+=.022*smoothstep(.902,1.,u.y);
            }
            o.Albedo=paint*(.977+.023*n);
            o.Alpha=c.a;
            o.Emission=paint*_Glow;
            if(_Water>.5)
            {
                float w=fiber(q*float2(1.9,14.)+float2(_Time.y*.21,.71*sin(2.*q.x+q.y+_Time.y)));
                float wave=fiber(q*float2(.88,3.7)+2.*w+_Time.y*.13);
                float shine=smoothstep(.73,.89,w)*smoothstep(.32,.93,wave);
                o.Albedo=lerp(float3(.075,.238,.237),float3(.265,.479,.442),.56*wave+.44*w);
                o.Emission+=float3(.24,.35,.316)*(.072+shine);
            }
        }
        ENDCG
    }
    Fallback "Diffuse"
}
