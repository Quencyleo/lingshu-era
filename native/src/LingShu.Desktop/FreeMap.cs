using System.Numerics;
namespace LingShu.Desktop;

sealed partial class View
{
    // Sort walls, world props and animated actors along the camera vector.
    // No coordinate or occupant in this pass is supplied by the preview.
    readonly List<(float depth, int cell, int kind, int actor, Vector3 point)> objects = [];
    void FreeMap()
    {
        var v = world;
        Bake();
        var camera = Rig;
        var area = camera.Area;
        d.G.SetClip(area);
        SkyBehind(camera);
        DrawFloor(camera);
        objects.Clear(); silhouettes.Clear();
        int frame = anim / 150;
        int Px(Vector3 p) => Math.Clamp((int)Math.Round(OrbitCamera.Focal / p.Z), 6, 480);
        void Collect(int i, int kind, int actor = 0, int prev = -1, int step = 0, int duration = 4)
        {
            float x = i % W, y = i / W;
            if (prev >= 0 && step > 0 && Dist(i, prev) == 1)
            {
                float t = Math.Min(1, step / (float)duration);
                x += (prev % W - x) * t; y += (prev / W - y) * t;
            }
            var p = camera.Project(x, y);
            if (p.Z < .65f) return;
            int pad = Px(p) * 2;
            if (p.X < -pad || p.X > area.Right + pad || p.Y < area.Top - pad || p.Y > area.Bottom + 2 * pad) return;
            float depth = camera.Forward(x, y) - (kind == 6 ? .49f : kind > 0 ? .22f : 0);
            objects.Add((depth, i, kind, actor, p));
        }
        for (int i = 0; i < W * H; i++)
        {
            var t = v.Tiles[i];
            if (t.B != Block.None || t.T != Terrain.Grass || t.Mark) Collect(i, 0);
            if (camera.Tilt > 47 && canopy[i]) Collect(i, 6);
        }
        for (int k = 0; k < v.People.Count; k++)
        {
            var p = v.People[k];
            if (p.Trip == 0) Collect(p.At, 1, k, p.Prev, p.Step);
        }
        for (int k = 0; k < v.Bots.Count; k++)
        {
            var p = v.Bots[k]; Collect(p.At, 2, k, p.Prev, p.Step);
        }
        for (int k = 0; k < v.Foes.Count; k++)
        {
            var p = v.Foes[k]; Collect(p.At, 3, k, p.Prev, p.Step, 7);
        }
        if (v.Trader is Merchant m) Collect(m.At, 4, 0, m.Prev, m.Step, 5);
        objects.Sort(static (a,b) => b.depth.CompareTo(a.depth));
        foreach (var (depth, i, kind, actor, p) in objects)
        {
            int z = Px(p), x = (int)p.X, y = (int)p.Y;
            int foot = y + (int)(z * (.12f + .33f * camera.Fall));
            var t = v.Tiles[i];
            int k = Atlas.Hash(i % W, i / W, v.MapSeed);
            if (kind == 6) { Shingles(camera, i, z); continue; }
            void Shadow(int width)
            {
                int h = Math.Max(3, (int)(width * (.04f + .18f * camera.Fall)));
                d.Oval(x - width/2, foot - h, width, h + 1, C(0x19152c, 137));
            }
            void Target(int w, int h)
            {
                silhouettes.Add((new(x - w / 2, foot - h, w, h), i));
            }
            if (kind > 0)
            {
                int w = Math.Max(9,(int)(z * (1 - .21f * camera.Rise)));
                Shadow(w);
                if (kind == 1)
                {
                    var person = v.People[actor];
                    int step = person.Step > 0 ? (person.Step + 1) % 4 : 0;
                    int dir = (person.Dir + (int)Math.Round(camera.Heading / 90) + 4) % 4;
                    d.Sprite($"p{person.Id}_{dir}_{step}",x,foot,person.Hp > 0 ? w : w * 2 / 3);
                    Target(w * 2/3, w);
                    if (!panoramic && person.Hp < 100) d.Bar(x-w/2,foot,w,4,person.Hp,100,person.Hp>40?Mint:Red);
                }
                else if (kind == 2)
                {
                    var bot = v.Bots[actor];
                    Bot(x, foot-w/2, w, frame%2*2);
                    if (bot.Cargo != 0) d.Sprite(bot.Cargo < 0 ? "i_rice" : "i_spirit_wine", x+w/3, foot, w/2);
                }
                else if (kind == 3)
                {
                    var foe = v.Foes[actor];
                    d.Sprite(foe.Type switch {2=>"boss_crystal_dragon",1=>"shadow_fiend",_=>"raider"},x,foot,foe.Type==2?w*2:w);
                    if (!panoramic) d.Bar(x-w/2,foot-w-3,w,5,foe.Hp,foe.Max,Red);
                }
                else { d.Sprite("market_stall",x,foot,z*3/2); d.Sprite("town_banner",x,foot,z*2/3); }
                continue;
            }
            if (t.T == Terrain.Water && t.B == Block.None)
            {
                int a = Atlas.Hash(i, frame/5, 3);
                d.Fill(x-z/3+a % Math.Max(1,z*2/3),y,z/4,2,C(0xffeabe,127));
            }
            if (t.T is Terrain.Rock or Terrain.Ore || t.B.Boundary())
            {
                BuildingTile(camera,i,z);
                if (t.T == Terrain.Ore)
                {
                    var ore = camera.Project(i%W, i/W, .73f * camera.Rise);
                    d.Sprite("spirit_ore",(int)ore.X,(int)ore.Y+z/5,z*3/4);
                }
                continue;
            }
            if (t.T == Terrain.Tree)
            {
                int w = (int)(z * ((64+k%32)/48f + .93f * camera.Rise));
                string tree = (k % 8) switch {0 or 1=>"blossom_tree", 2=>"bamboo",3 or 4=>"pine",_=>"oak"};
                Shadow(z*6/5);
                d.Sprite(tree,x,foot,w);
            }
            if (t.T == Terrain.Herb) d.Sprite("herb",x,foot,z*9/10);
            if (t.Mark && !panoramic) d.Sprite("i_tool_pick",x,foot,z/2);
            if (t.B is Block.None or Block.Bridge) continue;
            Shadow(z);
            if (t.B.Relic())
            {
                string id = t.B switch {Block.Pillar=>"court_frost_monolith_ruin",Block.Sword=>"court_sword_tomb_ruin",_=>"court_jade_pavilion_ruin"};
                d.Sprite(id,x,foot,t.B==Block.Ruin?z*5/2:z*2);
            }
            else if (t.B == Block.Lamp)
            {
                d.Sprite("spirit_lamp",x,foot,z*4/3);
                if (v.Lamp > 0) d.Sprite("spirit_lamp_lit",x,foot,z*4/3);
                d.Sprite("campfire_"+frame%4,x-z*4/5,foot,z*3/4);
            }
            else if (t.B == Block.Farm)
            {
                int stage = t.Count > 0 ? 4 : Math.Clamp(1+t.Work/160,1,4);
                string id = "rice_"+stage;
                if (camera.Tilt > 50)
                {
                    int lean = (int)(z * .035 * Math.Sin(anim*.0022+i));
                    for (int j = -1; j <= 1; j++) d.Sprite(id,x+j*z/3+lean,foot,z*3/5);
                }
                else d.Sprite(id,x,foot,z);
            }
            else if (t.B == Block.Keg && t.Work > 0) d.Sprite("ferment_barrel_"+frame/3%2,x,foot,z);
            else Icon(t.B,x,foot,t.B==Block.Tower?z*5/4:z);
            Target(z*4/5,z);
        }
        FieldAir(camera);
        LightPath(camera);
        int hover = panoramic || Panning ? -1 : CellAt(mouse.X,mouse.Y);
        if (hover >= 0)
        {
            int x = hover % W, y = hover / W;
            var a = camera.Project(x-.5f,y-.5f); var b = camera.Project(x+.5f,y-.5f);
            var c = camera.Project(x+.5f,y+.5f); var e = camera.Project(x-.5f,y+.5f);
            Color tint = tool == Block.None ? Gold : v.Buildable(hover,tool) && v.Afford(tool) ? Mint : Red;
            Panel(a,b,c,e,Color.FromArgb(69,tint));
            Beam(a,b,tint.ToArgb(),2); Beam(b,c,tint.ToArgb(),2); Beam(c,e,tint.ToArgb(),2); Beam(e,a,tint.ToArgb(),2);
        }
        if (!panoramic)
        {
            foreach (var fx in v.Fx)
            {
                var q = camera.Project(fx.At%W, fx.At/W, .94f);
                if (q.Z > 1) Tag((int)q.X,(int)q.Y-32,fx.Label,fx.Kind==2?Red:Gold);
            }
            if (hover >= 0) TileInfo(hover);
            if (tiltAngle > 55)
            {
                string label = v.ArcPieces == ArcLimit ? "日冕阵  12 / 12    已合拢" : $"日冕阵   {v.ArcPieces} / 12     B 送阵材   2 石料  1 灵石";
                Tag(204,Top+14,label,Gold,14);
            }
        }
        d.G.ResetClip();
    }
}
