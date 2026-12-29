namespace LingShu.Desktop;

sealed partial class View
{
    // Evening light is tied to the same tick as the raid clock.
    float Night => Math.Clamp(Math.Min(world.Clock - 357, DayTicks - world.Clock) / 68f, 0, 1);
    float Amber => Math.Clamp(1 - Math.Min(world.Clock, Math.Abs(world.Clock - 375)) / 128f, 0, 1);
    int skyOffsetX, skyOffsetY;
    void LightPath(OrbitCamera camera)
    {
        if (shownParts < 1 || camera.Horizon < camera.Area.Top - 40 || world.Away) return;
        var lamp = camera.Project(Home % W, Home / W, .64f);
        if (lamp.Z < .7) return;
        var g = d.G;
        var old = g.Save();
        g.TranslateTransform(skyOffsetX, skyOffsetY);
        int x = (int)lamp.X - skyOffsetX, y = (int)lamp.Y - skyOffsetY;
        var s = lens.Sun;
        // A streak originates at the actual lamp, ending on the newly supplied hub.
        if(shownParts>0)
        {
            int age=anim-flightAt;
            var target=hubs[shownParts-1];
            PointF start=new(x,y);
            void Launch(double phase,PointF to,int curve, bool delivery)
            {
                for(int n=0;n<(delivery?58:25);n++)
                {
                    double t=phase-n*.0035;
                    if(t<0||t>1) continue;
                    int px=(int)(start.X+(to.X-start.X)*t+Math.Sin(t*Math.PI)*curve);
                    int py=(int)(start.Y+(to.Y-start.Y)*t-61*Math.Sin(t*Math.PI));
                    if(n==0) Spark(px,py,delivery?44:19,delivery?0xffba58:0x79efff);
                    else d.Fill(px,py,delivery?5:2,3,C(delivery?0xffdb89:0x83f7ff,207-n*(delivery?3:8)));
                }
            }
            for(int k=0;k<2;k++) Launch((anim+4050*k)%8200/6000d,Transit(s,.75+k*.6),154+k*50,false);
            if(age>=0 && age<1200) Launch(age/950d,target,135,true);
            if(age>=940&&age<3240)
            {
                bool final=shownParts==ArcLimit;
                double t=(age-940)/2300d;
                int radius=(int)((1-Math.Pow(1-t,2))*(final?920:155));
                int a=(int)(204*(1-t)*(1-t));
                int cx=(int)target.X,cy=(int)target.Y;
                d.Glow(cx,cy,final?390:160,C(0xffe4b3,a));
                g.DrawEllipse(d.Pen(C(0xffdd96,a),2),cx-radius,cy-radius,2*radius,2*radius);
                for(int j=0;j<62;j++)
                {
                    int r=radius*(50+j*31%50)/100;
                    d.Fill(cx+(int)(r*Math.Cos(j)),cy+(int)(r*Math.Sin(j)),3,3,C(0xffedbb,a));
                }
            }
        }


        g.Restore(old);
    }
    void FieldAir(OrbitCamera c)
    {
        var area = c.Area;
        int gold = (int)(Amber * (18 + c.Rise * 23));
        if (gold > 0)
        {
            using var light = new LinearGradientBrush(new Rectangle(0, -1, Width, Height + 2), C(0xffbd73, gold), C(0xff805c, 0), 66f);
            d.G.FillRectangle(light, area);
        }
        if (Night > 0) d.Fill(area.X, area.Y, area.Width, area.Height, C(0x091037, (int)(149 * Night)));
        if (!world.Away && world.Lamp > 0)
        {
            var lamp = c.Project(Home % W, Home / W, .55f * c.Rise);
            if (lamp.Z > .6 && lamp.X > -200 && lamp.X < Width + 200 && lamp.Y > -200 && lamp.Y < Height + 200)
            {
                int x = (int)lamp.X, y = (int)lamp.Y;
                int r = Math.Clamp((int)(OrbitCamera.Focal / lamp.Z), 22, 156);
                d.Glow(x, y, r, C(0xffb452, (int)(96 + Night * 73)));
                d.Glow(x, y, r * 2 / 5, C(0x6dfffa, 151));
                Spark(x, y, r / 4, 0xadfff4);
            }
        }
        for (int n = 0; n < 83; n++)
        {
            int seed = Atlas.Hash(n, 9, world.MapSeed);
            float u = (seed % 1801) / 44f + .3f * MathF.Sin(n + anim * .00044f);
            float v = (seed / 243 % 1253) / 44f;
            var pt = c.Project(u, v, .5f + .33f * MathF.Sin(n + anim * .00077f));
            if (pt.Z < 1 || !area.Contains((int)pt.X, (int)pt.Y)) continue;
            int intensity = (int)(120 + 93 * MathF.Sin(n + anim * .0028f));
            d.Glow((int)pt.X, (int)pt.Y, 8, C(0xffa548, intensity));
            d.Fill((int)pt.X, (int)pt.Y, 3, 2, C(0xffefa1, intensity + 39));
        }
    }
}
