using System.Numerics;
namespace LingShu.Desktop;

sealed partial class VulkanWorld
{
    public void Assemble(Valley v,OrbitCamera cameraRig,int ms,float dusk,float night,int flight,PointF destination,
        bool[] canopy,float[] lifts, List<(Rectangle rect,int id)> hit)
    {
        WorldVisible = true; rig = cameraRig; tick = ms/150;
        count = 0; lights.Clear(); hit.Clear();
        camera[0] = new(rig.X,rig.Y,rig.Distance,OrbitCamera.Focal);
        camera[1] = new(rig.Sin,rig.Cos,rig.Rise,rig.Fall);
        camera[2] = new(rig.MidX,rig.MidY,rig.Horizon,-rig.Heading*MathF.PI/180*OrbitCamera.Focal);
        camera[3] = new(ms*.001f,dusk,night,v.ArcPieces);
        camera[4] = new(rig.Area.Left,rig.Area.Top,rig.Area.Right,rig.Area.Bottom);
        camera[5] = new((ms-flight)*.001f,destination.X,destination.Y,v.Clock);
        ScreenQuad(-2);
        for(int i=0;i<W*H;i++) Ground(i,v.Tiles[i].T==Terrain.Water && v.Tiles[i].B!=Block.Bridge && v.Tiles[i].F==Base.Earth);
        for(int i=0;i<W*H;i++)
        {
            int x=i%W,y=i/W;
            var t=v.Tiles[i];
            var p=rig.Project(x,y);
            if(p.Z<-.6f)continue;
            float px=OrbitCamera.Focal/Math.Max(.25f,p.Z);
            if(p.Z>1.5f && (p.X < -3*px || p.X>Width+3*px || p.Y<-px*2 || p.Y>Height+px*4))continue;
            int k=Atlas.Hash(x,y,v.MapSeed);
            if(t.T==Terrain.Tree)
            {
                // Trim the canopy inside the near clipping volume. The world cell
                // and its shadow remain in place and can still be cut or selected.
                float fade=Math.Clamp((p.Z-Math.Min(rig.Distance*.52f,3.7f))/1.7f,0,1);
                float size=((64+k%32)/48f+.78f*rig.Rise)*fade;
                if(size>.12f)Sprite((k%8) switch{0 or 1=>"blossom_tree",2=>"bamboo",3 or 4=>"pine",_=>"oak"},x,y,size);
            }
            if(t.T is Terrain.Rock or Terrain.Ore)
            {
                float h=.24f+.86f*rig.Rise+k%11*.026f;
                Cube(x,y,0,1,1,h*.74f,0x48535d);
                Cube(x-.02f,y-.025f,h*.74f,.96f,.91f,h*.26f,0x647575);
                Cube(x-.10f,y-.11f,h,.65f,.55f,.06f,0x77857d);
                if(t.T==Terrain.Ore)Sprite("spirit_ore",x,y,.84f,h+.07f);
            }
            if(t.T==Terrain.Herb)Sprite("herb",x,y,.92f);
            if(t.T==Terrain.Grass && t.B==Block.None && t.F==Base.Earth && y!=15 && x!=21 && rig.Tilt>14 && p.Z<20)
            {
                // Individual stems sway in the vertex shader and occlude the terrain.
                int clump=p.Z<8?22:5;
                for(int j=0;j<clump;j++)
                {
                    int a=Atlas.Hash(i,j,v.MapSeed);
                    float u=x+(a%100-50)/100f, b=y+(a/111%100-50)/100f;
                    float h=(.066f+(a/71%25)*.007f)*rig.Rise;
                    float lean=(a%17-8)*.009f;
                    Surface(new(u-.012f,b,0),new(u+.013f,b,0),new(u+lean+.006f,b,h),new(u+lean-.006f,b,h),
                        Tint(a%4==0?0xd4a64b:a%3==0?0x89963e:0x596827),6);
                }
            }
            if(rig.Tilt>54 && canopy[i])Cover(i,lifts,canopy);
            if(t.B.Boundary()) { TimberWall(v,i); continue; }
            if(t.B==Block.None || t.B==Block.Bridge)continue;
            if(t.B==Block.Lamp)
            {
                Sprite(v.Away?"market_stall":"spirit_lamp",x,y,1.32f);
                if(!v.Away)
                {
                    Sprite("campfire_"+tick%4,x-.91f,y,.74f);
                    if(v.Lamp>0)lights.Add((new(x,y,.58f),1.88f,0x81ffdf,.73f));
                }
            }
            else if(t.B.Relic())
            {
                var key=t.B switch {Block.Pillar=>"court_frost_monolith_ruin",Block.Sword=>"court_sword_tomb_ruin",_=>"court_jade_pavilion_ruin"};
                Sprite(key,x,y,t.B==Block.Ruin?2.48f:1.89f);
            }
            else if(t.B==Block.Farm)
            {
                string id="rice_"+(t.Count>0?4:Math.Clamp(1+t.Work/160,1,4));
                if(rig.Tilt>38)
                {
                    for(int j=-1;j<=1;j++) for(int a=-1;a<=1;a+=2)
                        Sprite(id,x+j*.315f+.026f*MathF.Sin(i+j+ms*.0021f),y+a*.21f,.58f);
                }
                else Sprite(id,x,y,1);
            }
            else if(t.B==Block.Bed && rig.Tilt>24)
            {
                Cube(x,y,0,.75f,.98f,.19f,0x773f29);
                Cube(x,y,.19f,.67f,.91f,.12f,0xb03539);
                Cube(x,y-.32f,.31f,.59f,.24f,.08f,0xe9dfbc);
                Cube(x,y-.46f,.1f,.78f,.09f,.51f,0x895433);
            }
            else
            {
                string? key=t.B switch{
                    Block.Basket=>"street_prop_baskets",Block.Keg=>"ferment_barrel_"+(t.Work>0?tick/3%2:0),
                    _=>View.Symbol(t.B)};
                if(key!=null)Sprite(key,x,y,t.B==Block.Tower?1.25f:1);
            }
            if(p.Z>1 && rig.Tilt>8)hit.Add((new((int)(p.X-px*.4f),(int)(p.Y-px*.8f),(int)(.8f*px),(int)px),i));
        }
        static Vector2 At(int i,int from,int step,int total)
        {
            var p=new Vector2(i%W,i/W);
            return from>=0 && step>0 && Dist(i,from)==1?Vector2.Lerp(p,new(from%W,from/W),Math.Min(step,total)/(float)total):p;
        }
        foreach(var actor in v.People)
        {
            if(actor.Trip!=0)continue;
            var a=At(actor.At,actor.Prev,actor.Step,4);
            int pose=actor.Step>0?(actor.Step+1)%4:0;
            int dir=(actor.Dir+(int)Math.Round(rig.Heading/90)+4)%4;
            Sprite($"p{actor.Id}_{dir}_{pose}",a.X,a.Y,actor.Hp>0?1-.16f*rig.Rise:.65f,.03f);
            var p=rig.Project(a.X,a.Y);
            int span=(int)(OrbitCamera.Focal/Math.Max(1,p.Z));
            if(p.Z>1 && rig.Tilt>8)hit.Add((new((int)p.X-span/3,(int)p.Y-span,span*2/3,span),actor.At));
        }
        foreach(var bot in v.Bots)
        {
            var p=At(bot.At,bot.Prev,bot.Step,4);
            Cube(p.X,p.Y,.21f,.64f,.44f,.38f,0xc58c35);
            Cube(p.X,p.Y+.22f,.33f,.41f,.04f,.13f,0x82fffa,true);
            if(bot.Cargo!=0)Sprite(bot.Cargo<0?"i_rice":"i_spirit_wine",p.X+.22f,p.Y,.43f,.42f);
        }
        foreach(var foe in v.Foes)
        {
            var p=At(foe.At,foe.Prev,foe.Step,7);
            Sprite(foe.Type switch{2=>"boss_crystal_dragon",1=>"shadow_fiend",_=>"raider"},p.X,p.Y,foe.Type==2?2:1);
        }
        if(v.Trader is Merchant merchant)
        {
            var p=At(merchant.At,merchant.Prev,merchant.Step,5);
            Sprite("market_stall",p.X,p.Y,1.43f);
        }
        foreach(var l in lights)
            Card(l.at,l.size,l.size,l.size/2,default,5,Tint(l.color,1,l.a));
    }
}
