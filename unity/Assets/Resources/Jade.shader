Shader "LingShu/Jade"
{
    Properties
    {
        _MainTex ("Pigment",2D)="white"{}
        _Glow ("Emission",Float)=0
        _Water ("Stream",Float)=0
        _Cutoff ("Edge",Range(0,1))=.45
    }
    SubShader
    {
        Tags {"Queue"="AlphaTest" "RenderType"="TransparentCutout"}
        LOD 200
        Cull Off
        CGPROGRAM
        #pragma surface surf Lambert alphatest:_Cutoff addshadow fullforwardshadows
        #pragma target 3.0
        sampler2D _MainTex;
        half _Glow, _Water;
        struct Input {float2 uv_MainTex;float3 worldPos;fixed4 color:COLOR;};
        void surf(Input IN,inout SurfaceOutput o)
        {
            fixed4 c=tex2D(_MainTex,IN.uv_MainTex)*IN.color;
            float2 q=IN.worldPos.xz;
            float n=.5+.5*sin(q.x*1.94+sin(q.y*.84));
            o.Albedo=c.rgb*(.94+.06*n);
            o.Alpha=c.a;
            o.Emission=c.rgb*_Glow;
            if(_Water>.5)
            {
                float w=.49*sin(q.x*11+q.y*16-_Time.y*1.74)+.51*sin(q.y*27-q.x*7+_Time.y*1.3);
                float shine=smoothstep(.81,.94,w);
                o.Albedo=lerp(c.rgb,float3(.07,.43,.48),.45);
                o.Emission+=float3(.13,.22,.23)*(.32+1.8*shine);
            }
        }
        ENDCG
    }
    Fallback "Diffuse"
}
