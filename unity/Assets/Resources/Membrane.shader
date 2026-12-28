Shader "LingShu/Membrane"
{
    SubShader
    {
        Tags { "Queue"="Transparent" "RenderType"="Transparent" }
        Cull Off ZWrite Off Blend SrcAlpha OneMinusSrcAlpha
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            struct OutData {float4 position:SV_POSITION;float3 p:TEXCOORD0;float3 dir:TEXCOORD1;};
            OutData vert(float4 v:POSITION)
            {
                OutData o;o.position=UnityObjectToClipPos(v);o.p=v.xyz;
                o.dir=WorldSpaceViewDir(v);return o;
            }
            fixed4 frag(OutData i):SV_Target
            {
                float rim=pow(1.-abs(dot(normalize(i.p),normalize(i.dir))),3.);
                float beam=pow(frac(i.p.y/4.3-_Time.y*.17),45.);
                float baseRing=1.-smoothstep(.02,.10,abs(i.p.y-.085));
                return float4(.23,.94,.93,saturate(.022+rim*.35+beam*.145+baseRing*.7));
            }
            ENDCG
        }
    }
}