using System.Numerics;
using System.Runtime.InteropServices;
namespace LingShu.Desktop;

sealed partial class View
{
    static Color Mix(Color a, Color b, double t)
    {
        t = Math.Clamp(t, 0, 1);
        return Color.FromArgb((int)(a.R + (b.R - a.R) * t), (int)(a.G + (b.G - a.G) * t), (int)(a.B + (b.B - a.B) * t));
    }
    static float LunarRadius(Vector3 moon) => 47000 / Math.Max(45, moon.Z);

    // The illustrated range is only the far parallax plane. The atmospheric rim,
    // lunar relief, solar glare, silhouettes and all buildings are separate layers.
    void Firmament(SkyLens cam,Bitmap layer)
    {
        int top=(int)cam.Horizon-653;
        var g=d.G;
        g.Clear(C(0x0a123b));
        g.DrawImage(d.Image("starfall_range"),-184,top,1808,704);
        if(top>0)
        {
            for(int n=0;n<top+90;n++)
                d.Fill(0,n,Width,1,C(0x080f32, n<=top?255:255-(n-top)*255/90));
        }
        bool satellite = world.Seed == Atlas.EarthSeed;
        var sun=cam.Sun;var moon=cam.Luna;
        float radius=LunarRadius(moon);
        var bits=layer.LockBits(new(0,0,Width,Height),ImageLockMode.ReadWrite,PixelFormat.Format32bppPArgb);
        int[] image=new int[Width*Height];
        try
        {
            Marshal.Copy(bits.Scan0,image,0,image.Length);
            Parallel.For(0, Math.Min(Height,(int)cam.Horizon+42),y=>
            {
                float dy=y-sun.Y, v=(y-moon.Y)/radius;
                for(int x=0;x<Width;x++)
                {
                    int pixel=image[y*Width+x];
                    float cr=pixel>>16&255,cg=pixel>>8&255,cb=pixel&255;
                    float dx=x-sun.X,u=(x-moon.X)/radius;
                    float dist=dx*dx+dy*dy;
                    float falloff=1/(1+dist/55000);
                    float glow=falloff*76+171/(1+dist/4800)+378/(1+dist/1310);
                    if (dist<64000)
                    {
                        float rays=(float)Atlas.Noise(Math.Atan2(dx,dy)*54,4.6,153);
                        glow+=Math.Max(0,rays-.56f)*118*MathF.Pow(1-dist/64000,2);
                    }
                    if(satellite)
                    {
                        float distance=MathF.Sqrt(u*u+v*v);
                        float rim=(1-distance)*radius;
                        float light=Math.Max(0, .9f*u - .32f*v);
                        float sunlit=1/(1+Math.Abs(rim)*.18f);
                        if(rim>0)
                        {
                            float z=MathF.Sqrt(1-distance*distance);
                            // Curved, mineral-streaked plains on the single local satellite.
                            float a=(u+.13f*z)*12,b=(v+.25f*z)*12;
                            float rock=(float)(Atlas.Noise(a/3,b/3,82)*.44+Atlas.Noise(a,b,428)*.26+
                               Atlas.Noise(a*3,b*3,308)*.2+Atlas.Noise(a*10,b*10,752)*.1);
                            float dust=Math.Clamp((rock-.49f)*3.3f,-.37f,.51f);
                            float phase=Math.Clamp((light-z*1.88f)*1.45f,0,1);
                            float haze=Math.Clamp(.19f+(v+1)*.49f,0,.92f);
                            float lunar=22+dust*28+light*18+phase*(110+dust*124);
                            cr=cr*haze+(lunar*.95f+4)*(1-haze);
                            cg=cg*haze+(lunar*.83f+20)*(1-haze);
                            cb=cb*haze+(lunar*.81f+64)*(1-haze);
                        }
                        glow+=sunlit*(33+light*132)+Math.Max(0,2-Math.Abs(rim))*light*85;
                    }
                    float streak=115/(1+Math.Abs(dy)*.51f)/(1+Math.Abs(dx)/252);
                    glow+=streak;
                    float value=1-.19f*((x-720f)*(x-720f)/518400+Math.Abs(y-400)/600f);
                    int r=(int)Math.Min(255,cr*value+glow*1.22f);
                    int h=(int)Math.Min(255,cg*value+glow*.67f);
                    int b1=(int)Math.Min(255,cb*value+glow*.28f);
                    image[y*Width+x]=unchecked((int)0xff000000)|(r<<16)|(h<<8)|b1;
                }
            });
            Marshal.Copy(image,0,bits.Scan0,image.Length);
        }finally{layer.UnlockBits(bits);}
    }

    void StarDust()
    {
        for(int i=0;i<98;i++)
        {
            int seed=Atlas.Hash(i,97,world.Seed);
            int x=seed%2420-490, y=(int)lens.Horizon-798+seed%526;
            if(x<0||x>=Width||y<0)continue;
            var lunar=lens.Luna;
            if(world.Seed==Atlas.EarthSeed && MathF.Pow(x-lunar.X,2)+MathF.Pow(y-lunar.Y,2)<MathF.Pow(LunarRadius(lunar),2))continue;
            float glint=.5f+.5f*MathF.Cos(seed%73+anim*.0019f);
            int alpha=60+(int)(188*glint);
            if(i%8==0) Spark(x,y,9+seed%12,0xa7e5ff,alpha);
            else d.Fill(x,y,2,2,C(0xb7dcff,alpha));
        }
        for(int i=0;i<3;i++)
        {
            double f=((anim+7623*i)%23000)/1370d;
            if(f>1)continue;
            int x=1256-i*350-(int)(f*345);
            int y=(int)lens.Horizon-607+(int)(f*218);
            int a=(int)(Math.Sin(f*Math.PI)*218);
            for(int j=0;j<19;j++)d.Rule(x+j*6,y-j*4,x+j*6+6,y-j*4-4,C(0xa4ebff,a*(19-j)/19),j<5?2:1);
            Spark(x,y,22,0xb4f5ff,a);
        }
    }
}
