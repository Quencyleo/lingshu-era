namespace LingShu.Desktop;

sealed partial class VulkanWorld
{
    const string CameraBlock = """
        #version 450
        layout(set=0,binding=0) uniform Camera {
            vec4 eye;        // focus x/y, distance, focal length
            vec4 axes;       // heading sin/cos, tilt sin/cos
            vec4 frame;      // optical centre x/y, horizon, sky displacement
            vec4 light;      // time, dusk, night, built arcs
            vec4 bounds;     // playable viewport
            vec4 motion;     // seconds since launch, target u/v, clock
        } cam;

        """;
    const string SurfaceVertex = CameraBlock + """
        layout(location=0) in vec3 position;
        layout(location=1) in vec2 uv;
        layout(location=2) in vec4 tint;
        layout(location=3) in vec3 style;
        layout(location=0) out vec2 tc;
        layout(location=1) out vec4 shade;
        layout(location=2) out vec4 wp;
        layout(location=3) flat out int mode;
        void main(){
            tc=uv; shade=tint; mode=int(style.z);
            wp=vec4(position,0);
            if(mode<0){
                gl_Position=vec4(uv*2.-1.,mode == -1 ? 0.:.999999,1.);
                return;
            }
            vec3 p=position;
            if(mode==6){
                p.x+=.058*p.z*sin(cam.light.x*1.64+3.1*p.x+p.y*2.);
            }
            vec2 delta=p.xy-cam.eye.xy;
            float side=dot(delta,cam.axes.yx);
            float away=dot(delta,vec2(cam.axes.x,-cam.axes.y));
            float dep=cam.eye.z+away*cam.axes.z-p.z*cam.axes.w;
            float down=-away*cam.axes.w-p.z*cam.axes.z;
            if(mode==2 || mode==5 || mode==7){
                side+=style.x; down+=style.y;
                dep-=.025+.23*cam.axes.w*max(0.,-style.y);
            }
            wp.w=away;
            vec2 centre=cam.frame.xy/vec2(720.,450.)-1.;
            vec2 clip=vec2(side,down)*cam.eye.w/vec2(720.,450.)+centre*dep;
            // Perspective Z in [0,1]; hardware clipping is used even at ground level.
            gl_Position=vec4(clip,1.002*dep-.18,dep);
        }
        """;
    const string SurfaceFragment = CameraBlock + """
        layout(set=0,binding=1) uniform texture2D groundTex;
        layout(set=0,binding=2) uniform texture2D artwork;
        layout(set=0,binding=3) uniform texture2D skyTex;
        layout(set=0,binding=4) uniform texture2D hudTex;
        layout(set=0,binding=5) uniform sampler pointS;
        layout(set=0,binding=6) uniform sampler smoothS;
        layout(location=0) in vec2 tc;
        layout(location=1) in vec4 shade;
        layout(location=2) in vec4 wp;
        layout(location=3) flat in int mode;
        layout(location=0) out vec4 color;
        float hash(vec2 v){return fract(sin(dot(v,vec2(41.93,121.617)))*14712.383);}
        void main(){
            vec2 p=gl_FragCoord.xy;
            if(mode==-1){
                vec4 overlay=texture(sampler2D(hudTex,pointS),tc);
                if(overlay.a<.002) discard;
                color=vec4(overlay.rgb/max(.001,overlay.a),overlay.a);return;
            }
            if(any(lessThan(p,cam.bounds.xy)) || any(greaterThanEqual(p,cam.bounds.zw)))discard;
            float clock=cam.light.x;
            float sunset=cam.light.y;
            float night=cam.light.z;
            float ground=cam.axes.z;
            vec2 st=p-vec2(cam.frame.x-720.+cam.frame.w,cam.frame.z-646.);
            vec2 sun=st-vec2(823.,318.);
            float glow=exp(-dot(sun,sun)/76000.);
            if(mode==-2){
                // One azimuth for the primary body. The range fades to atmospheric
                // scattering at the opposite bearings; it never repeats a second sun.
                vec2 q=clamp(st/vec2(1440.,900.),vec2(.001),vec2(.999));
                vec3 c=texture(sampler2D(skyTex,smoothS),q).rgb;
                float h=clamp(st.y/650.,0.,1.);
                float ridge=610.+22.*sin(st.x*.0071)+8.*sin(st.x*.023)+2.1*sin(st.x*.11)+hash(floor(st.x*.33)*vec2(1.,.5))*3.;
                vec3 dusk=mix(vec3(.06,.1,.26),vec3(.51,.45,.75),smoothstep(0.,.79,h));
                dusk=mix(dusk,vec3(.99,.64,.49),smoothstep(.57,1.,h));
                dusk=mix(dusk,vec3(.30,.27,.43),smoothstep(ridge-2.,ridge+2.,st.y));
                float edge=smoothstep(-1.,168.,min(st.x,1440.-st.x));
                c=mix(dusk,c,edge);
                vec2 cell=floor(st/3.)*3.;
                if(hash(cell)>.9994 && h<.58 && st.x>784.)c+=.27+.20*sin(clock*3.+cell.x);
                c+=vec3(1.,.63,.27)*glow*(.117+.017*cos(clock*3.));
                c+=vec3(1.,.93,.67)*(1.-smoothstep(19.,22.,length(sun)));
                c+=vec3(.23,.38,.40)*(1.-sunset)*smoothstep(0.,.32,h);
                c*=mix(vec3(1),vec3(.18,.23,.39),night);
                if(cam.light.w>0.){
                    float a=clock*.24;
                    for(int i=0;i<6;i++){
                        a+=1.047198;
                        if(float(i)*2.>=cam.light.w)break;
                        vec2 particle=mat2(.936,-.354,.354,.936)*vec2(cos(a)*356.,sin(a)*55.);
                        vec2 r=sun-particle;
                        c+=vec3(.22,.94,1.)*(.68/(1.+dot(r,r)*.018)+.21/((abs(r.x)*.32+.3)*(abs(r.y)*.32+.3)));
                    }
                }
                c=mix(c,mix(vec3(.20,.28,.31),vec3(.09,.10,.14),night),smoothstep(648.,710.,st.y));
                color=vec4(c,1);return;
            }
            vec4 c=shade;
            if(mode==0 || mode==3){
                c=texture(sampler2D(groundTex,pointS),tc);
                if(mode==3){
                    float ripple=sin(wp.x*14.+wp.y*11.+clock*2.)+sin(wp.y*19.-clock*.94+wp.x*3.);
                    float ref=pow(max(0.,ripple*.5),6.);
                    c.rgb=mix(c.rgb,vec3(.05,.35,.46),.36)+ref*(.085+.63*ground*exp(-abs(sun.x)*.006))*vec3(1.,.84,.62);
                }
            }
            if(mode==2 || mode==7){
                c*=texture(sampler2D(artwork,pointS),tc);
                if(c.a<.42) discard;
                c.rgb/=max(.42,c.a);c.a=1.;
            }
            if(mode==5){
                float r=length(tc*2.-1.);
                if(r>=1.)discard;
                float w=pow(1.-r,2.);
                color=vec4(c.rgb,w*c.a*(.95+.05*sin(clock*3.)));return;
            }
            float warmth=sunset*(.47+.53*ground);
            float variation=sin(wp.x*.72+sin(wp.y*.56)+clock*.053)*.5+.5;
            if(mode==0 || mode==6) c.rgb*=.92+.1*variation;
            c.rgb*=mix(vec3(1.02,1.,1.),vec3(1.07,.80,.81),warmth);
            c.rgb+=vec3(.038,.026,.099)*warmth;
            c.rgb*=mix(vec3(1),vec3(.3,.39,.63),night);
            float lamp=exp(-.33*dot(wp.xy-vec2(21.,15.),wp.xy-vec2(21.,15.)));
            c.rgb+=lamp*vec3(.39,.19,.08)*(.34+night);
            if(mode==4)c=shade*(.93+.045*sin(clock*3.+wp.x));
            if(mode==4)c.a=1.;
            float fog=(1.-exp(-max(0.,wp.w-2.)*.051))*ground*ground;
            c.rgb=mix(c.rgb,mix(vec3(.88,.60,.59),vec3(.10,.16,.29),night),fog);
            c.rgb+=glow*vec3(.30,.139,.05)*ground;
            float vign=dot((p-cam.frame.xy)/vec2(1040.,1080.),(p-cam.frame.xy)/vec2(1040.,1080.));
            c.rgb*=1.-.34*vign;
            color=c;
        }
        """;

    const string BlitVertex = """
        #version 450
        layout(location=0) out vec2 uv;
        void main(){
            uv=vec2((gl_VertexIndex<<1)&2,gl_VertexIndex&2);
            gl_Position=vec4(uv*2.-1.,0.,1.);
        }
        """;
    const string BlitFragment = """
        #version 450
        layout(set=0,binding=0) uniform texture2D screenTex;
        layout(set=0,binding=1) uniform sampler interp;
        layout(location=0) in vec2 uv;
        layout(location=0) out vec4 result;
        void main(){result=texture(sampler2D(screenTex,interp),uv);}
        """;
}
