namespace LingShu.Desktop;

sealed partial class View
{
    VulkanWorld? renderer;
    public void Attach(VulkanWorld backend)
    {
        renderer=backend; renderer.Pack(d); baked=-1;
    }
    int floorRevision=int.MinValue, floorSeed;
    void VulkanMap()
    {
        var gpu = renderer!;
        var v=world;
        Bake();
        if (floorRevision!=v.Revision || floorSeed!=v.MapSeed)
        {
            gpu.UpdateFloor(groundSamples);
            floorRevision=v.Revision; floorSeed=v.MapSeed;
        }
        if(vista==null || skySeed!=world.MapSeed || shownParts!=world.ArcPieces)
        {
            if(skySeed==world.MapSeed && shownParts>=0 && world.ArcPieces>shownParts)flightAt=anim;
            skySeed=world.MapSeed; shownParts=world.ArcPieces;
            vista??=new Bitmap(Width,Height,PixelFormat.Format32bppPArgb);
            var old=d.G;
            try
            {
                using var g=Graphics.FromImage(vista);
                d.Begin(g); Firmament(lens,vista); SolarArray(lens,shownParts);
            }
            finally { d.Begin(old); }
            gpu.UpdateSky(vista);
        }
        gpu.Assemble(v,Rig,anim,Amber,Night,flightAt,shownParts>0?hubs[shownParts-1]:default,canopy,roofLift,silhouettes);
        d.G.Clear(Color.Transparent);
        if (panoramic) return;
        d.G.SetClip(Rig.Area);
        int hover=Panning || roofs && roofBox.Contains(mouse)?-1:CellAt(mouse.X,mouse.Y);
        if (hover>=0 && Live)
        {
            int x=hover%W,y=hover/W;
            var a=Rig.Project(x-.5f,y-.5f);var b=Rig.Project(x+.5f,y-.5f);
            var c=Rig.Project(x+.5f,y+.5f);var e=Rig.Project(x-.5f,y+.5f);
            Color tint=tool==Block.None?Gold:v.Buildable(hover,tool)&&v.Afford(tool)?Mint:Red;
            Panel(a,b,c,e,Color.FromArgb(52,tint));
            Beam(a,b,tint.ToArgb(),2); Beam(b,c,tint.ToArgb(),2); Beam(c,e,tint.ToArgb(),2); Beam(e,a,tint.ToArgb(),2);
        }
        if(!AtGround)
        {
            RoofLayer(); Berth(hover);
            foreach(var person in v.People.Where(p=>p.Trip==0))
            {
                var (x,y)=Tween(person.At,person.Prev,person.Step,4);
                if(person.Id==selected)d.G.DrawEllipse(d.Pen(Gold,2),x-tile/3,y+tile/4,tile*2/3,tile/5);
                if(person.At==hover || person.Id==selected || person.Hp<=0)
                    Tag(x,y-tile/2-29,person.Hp>0?person.Name:"待救",person.Hp<=0?Red:Gold,12);
                if(person.Hp<100)d.Bar(x-tile/2,y+tile/2,tile,4,person.Hp,100,person.Hp>40?Mint:Red);
            }
            foreach(var i in v.Find(Block.Keg))
            {
                var t=v.Tiles[i]; int x=X(i),y=Y(i),h=tile/2;
                if(t.Work>0)d.Bar(x-h,y+h-6,tile,5,t.Work,360,Gold);
                if(hand==0||hover==i||t.Count>0||t.Work>0)
                    Tag(x,y-h-23,t.Count>0?"酒熟了":t.Work>0?$"酿造 {t.Work*100/360}%":"酒桶",Gold);
                if(hand==0||v.Produced==0&&t.Work==0&&v.Rooms[i]==0)d.Frame(x-h,y-h,tile,tile,Gold,2);
            }
            foreach(var e in v.Foes) d.Bar(X(e.At)-tile/2,Y(e.At)-tile/2,tile,5,e.Hp,e.Max,Red);
            if(v.Trader is Merchant merchant) Tag(X(merchant.At), Y(merchant.At)-tile, merchant.Task, Mint, 13);
            if(v.Raid)Tag(125,Top+16,v.Clock<Dark?$"来袭倒计时  {(Dark-v.Clock+9)/10} 秒":$"敌人  {v.Foes.Count}",Gold);
        }
        foreach(var f in v.Fx)
        {
            var p=Rig.Project(f.At%W,f.At/W,.84f);
            if (p.Z>.3f)Tag((int)p.X,(int)p.Y-36,f.Label,f.Kind==2?Red:Gold);
        }
        if(hover>=0&&helm<0)TileInfo(hover);
        if(tiltAngle>55)Tag(218,Top+14,world.ArcPieces==ArcLimit?"日冕阵   12 / 12   已合拢":$"日冕阵   {v.ArcPieces} / 12    B 送阵材   2 石料  1 灵石", Gold,14);
        d.G.ResetClip(); RoofControls();
    }
}
