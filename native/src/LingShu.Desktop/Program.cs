using System.Diagnostics;
namespace LingShu.Desktop;

static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
        if (args is ["--window-check", var folderName])
        {
            try { WindowCheck.Run(folderName); return 0; }
            catch (Exception e) { File.WriteAllText(Path.Combine(folderName, "window-error.txt"), e.ToString()); return 1; }
        }
        if (args is ["--smoke", var folder])
        {
            Directory.CreateDirectory(folder);
            try { Preview(folder); return 0; }
            catch (Exception e) { File.WriteAllText(Path.Combine(folder, "smoke-error.txt"), e.ToString()); return 1; }
        }
        try
        {
            bool study = args is ["--showcase"]; bool yard = args is ["--shipyard"];
            Session.Root = Path.Combine(Session.Root, "Voyages");
            if (yard) Session.Root = Path.Combine(Session.Root, "Shipyard");
            if (study) Session.Root = Path.Combine(Session.Root, "Courtyard");
            using var unique = new Mutex(true, yard ? @"Local\LingShu.GuiDeng_Voyages_Shipyard" : study ? @"Local\LingShu.GuiDeng_Voyages_Study" : @"Local\LingShu.GuiDeng_Voyages_01", out bool owned);
            if (!owned) { MessageBox.Show("归灯谷已在运行，请切回原窗口。"); return 1; }
            using var session = new Session(args is ["--mod", var dll] ? dll : null, study, yard, args is ["--earth"]);
            Application.ThreadException += (_, e) => { session.Log("UI ERROR " + e.Exception); MessageBox.Show("画面异常，已记录日志。"); Application.Exit(); };
            AppDomain.CurrentDomain.UnhandledException += (_, e) => session.Log("CRASH " + e.ExceptionObject);
            Application.Run(new Window(session, study, yard)); return 0;
        }
        catch (Exception e) { MessageBox.Show(e.Message, "灵枢纪元"); return 1; }
    }
    static void Preview(string dir)
    {
        var v = Valley.Start(2728, -1);
        List<string> report = [];
        using var scene = new View(c =>
        {
            if (c.Op == Op.Fresh) v = Valley.Start(c.Arg, c.Tile, c.Who);
            else if (c.Op == Op.Flotilla) v = Valley.Flotilla(c.Arg, c.Tile, c.Who);
            else v.Apply(c);
            report.Add(c.ToString());
        }, _ => false);
        using var frame = new Bitmap(1440, 900, PixelFormat.Format32bppPArgb);
        using var g = Graphics.FromImage(frame);
        int ms = 0;
        void Shot(string? id = null)
        {
            scene.Draw(g, v, ms += 1500);
            if (id != null) frame.Save(Path.Combine(dir, id + ".png"), ImageFormat.Png);
        }
        void Click(int x, int y, bool right = false) { scene.Move(x, y); scene.Click(right); Shot(); }
        void Wait(int n) { for (int i = 0; i < n; i++) v.Advance(); scene.Move(-1, -1); Shot(); Shot(); }
        void Verify(bool ok, string text) { if (!ok) throw new Exception(text + " " + string.Join("; ", report)); report.Add("PASS " + text); }
        var globeAtlas = new Atlas(Atlas.EarthSeed);
        using (var lens = new Globe())
        {
            int tested = 0;
            foreach (int i in new[] { 0, 239, globeAtlas.Cells.Length - 1, globeAtlas.Pick(Biome.River), globeAtlas.Near(Biome.Mountain, 88, 33) })
                foreach (int magnification in new[] { 1, 2, 4 })
                {
                    lens.Look(globeAtlas.Longitude(i), globeAtlas.Latitude(i), magnification);
                    if (lens.Pick(globeAtlas, new(Globe.X, Globe.Y)) != i || lens.Project(globeAtlas, i) != new Point(Globe.X, Globe.Y))
                        throw new Exception("Projection mismatch at " + i);
                    tested++;
                }
            lens.Look(179, 0);
            int edge = 60 * globeAtlas.Columns, opposite = edge + 120;
            Verify(lens.Project(globeAtlas, edge) is Point here && lens.Pick(globeAtlas, here) == edge && lens.Project(globeAtlas, opposite) == null &&
                lens.Pick(globeAtlas, new(0, 0)) == -1, $"{tested} globe center round trips, seam, hidden hemisphere and off-disk hit testing");
        }
        Shot("planet");
        Click(662, 75); scene.Move(-1, -1); Shot("earth");
        int riverSite = scene.LandingSite;
        Verify(riverSite == globeAtlas.Pick(Biome.River), "earth pack opens on the Yangtze");
        scene.BeginTurn(new(510, 427)); scene.Turning(new(715, 487)); scene.EndTurn(new(715, 487)); Shot();
        Verify(scene.LandingSite == riverSite && Math.Abs(scene.CameraEast - 102) > 60, "drag rotates without moving the selected landing");
        Click(122, 501); scene.Move(-1, -1); Shot("amazon");
        Verify(scene.LandingSite == globeAtlas.Near(Biome.River, -60, -3), "Amazon bookmark crosses the globe");
        Click(120, 298); scene.Move(-1, -1); scene.Wheel(1); scene.Wheel(1); Shot("earth-zoom");
        Click(510, 427);
        Verify(scene.LandingSite == riverSite, "2x projected center selects the same tile");
        Click(907, 73); scene.Move(-1, -1); Shot("earth-flat");
        Click(69, 165); Verify(scene.LandingSite == riverSite, "ocean on the flat map cannot replace land");
        Click(68 + (int)((riverSite % globeAtlas.Columns + .5) * 884 / globeAtlas.Columns), 164 + (int)((riverSite / globeAtlas.Columns + .5) * 546 / globeAtlas.Rows));
        Verify(scene.LandingSite == riverSite, "flat map and globe agree on the selected river cell");
        Click(800, 73); Click(662, 75); scene.Move(-1, -1); Shot(); Click(1140, 650); scene.Move(-1, -1); Shot("valley");
        Verify(!scene.IsLanding && v.Ground == Biome.River, "river landing");
        Click(90, 850); scene.Move(349, 260); Shot("hand"); Click(356, 239, true);
        Verify(v.Tiles[Pos(17, 11)].Work > 0 && v.Pack[0] == 16, "left bag -> right barrel");
        Click(158, 798); Click(72, 840); Click(356, 331, true);
        Verify(v.Rate[Pos(17, 11)] == 4, "click wall -> room");
        scene.Key(Keys.Space); Wait(90); scene.Key(Keys.Escape); Click(356, 239, true);
        Verify(v.Pack[5] == 1, "empty hand take wine");
        Click(1138, 30); Shot("diplomacy"); Click(929, 307); Click(1102, 165);
        Verify(v.Pack[6] >= 8, "trade money");
        Click(241, 796); Click(610, 853); Click(356, 377, true); Click(60, 794); Click(82, 860); Click(310, 239, true);
        Verify(v.Bots.Count == 1 && v.Tiles[Pos(16, 11)].Count == 6, "robot and stock");
        Wait(63); scene.Key(Keys.Escape); Shot("workshop");
        Wait(57); Shot("choice"); Click(650, 478); Wait(140); Shot("cargo");
        Verify(v.Tiles[Pos(18, 11)].Count > 0, "robot delivery");
        Click(1145, 39); Click(384, 379); Click(1095, 168); Wait(86); Shot("merchant");
        Verify(v.Trader != null && v.Contract == 0, "contract sends a real caravan");
        Wait(58); Shot("night"); scene.Key(Keys.F1); Shot("help"); scene.Key(Keys.Escape); Shot();
        var timer = Stopwatch.StartNew();
        for (int i = 0; i < 50; i++) scene.Draw(g, v, ms + i * 35);
        report.Add($"50 native GDI frames {timer.Elapsed.TotalMilliseconds:F1}ms (offscreen 1440x900)");
        v = Valley.Start(2728, -1);
        for (int k = 0; k < 9; k++) scene.Wheel(1);
        scene.Pan(-4, -4);
        void CloseUp(string id)
        {
            ms += 4000; v.Fx.Clear(); Shot(id + "-full");
            using var room = frame.Clone(new Rectangle(192, 76, 696, 680), PixelFormat.Format32bppPArgb);
            room.Save(Path.Combine(dir, id + ".png"), ImageFormat.Png);
        }
        scene.Move(-1, -1); Shot(); Shot(); CloseUp("unbuilt");
        Verify(!scene.RoofOverlay && !v.Covered[Pos(17, 11)], "gap leaves no roof");
        v.Apply(new(Op.Place, (int)Block.Wall, Pos(17, 13))); Shot(); Shot(); CloseUp("plan");
        Verify(!scene.RoofOverlay && v.Covered[Pos(17, 11)], "closed room: no opaque shell");
        scene.Move(548, 423); CloseUp("inside");
        Verify(!scene.RoofOverlay && v.Covered[Pos(17, 11)], "mouse does not switch views");
        scene.Move(-1, -1); scene.Key(Keys.R); Shot();
        Verify(scene.RoofOverlay, "R reveals coverage"); CloseUp("roof");
        Click(160, 171); Click(540, 423, true);
        Verify(!v.Covered[Pos(17, 11)] && v.Rate[Pos(17, 11)] == 2, "skylight removes indoor bonus");
        Click(261, 171); Click(540, 423, true);
        Verify(v.Covered[Pos(17, 11)] && v.Rate[Pos(17, 11)] == 4, "auto restores indoor bonus");
        scene.Key(Keys.R); Shot();
        Verify(!scene.RoofOverlay, "R hides overlay");
        string before = v.Serialize();
        scene.Key(Keys.V); Shot("voxel"); Verify(scene.InModel, "voxel study opened"); scene.Key(Keys.Q); scene.Key(Keys.Q); scene.Key(Keys.Q); scene.Key(Keys.Q); Shot("voxel-alt");
        scene.Key(Keys.R); scene.Key(Keys.Up); Shot("voxel-cut"); scene.Key(Keys.V);
        Verify(!scene.InModel && before == v.Serialize(), "3D rotation and cutaway leave simulation unchanged");
        v.Apply(new(Op.Place, (int)Block.Remove, Pos(17, 13))); Shot();
        Verify(!v.Covered[Pos(17, 11)] && v.Rate[Pos(17, 11)] == 2, "demolition restores exposed room");
        v = Valley.Demonstration(); scene.DockView(); scene.Move(-1, -1); Shot(); ms += 4300; Shot("shipyard");
        Verify(v.Hull(Pos(29, 11)).Count > 30 && v.Tiles[Pos(24, 10)].Count == 6, "constructed ship with stocked workshop");
        Wait(45); int work = v.Tiles[Pos(25, 10)].Work;
        scene.Key(Keys.F); scene.Move(890, 623); Shot(); ms += 4000; Shot("berth");
        Click(890, 623, true); Verify(v.Dockings == 1 && work > 0 && v.Tiles[Pos(25, 17)].Work == work, "F moves live brewery and preserves fermentation");
        Wait(130); Shot("moored");
        Verify(v.Tiles[Pos(26, 17)].Count > 0, "robot uses the relocated basket after docking");
        scene.Key(Keys.Escape); Shot(); Click(620, 548); Click(1150, 708);
        Verify(v.Shipyard && v.Mode == 1 && v.Dockings == 0 && v.Clock == 0 && v.Hull(Pos(29, 11)).Count == 45, "landing -> workshop start uses selected difficulty");
        scene.Move(-1, -1); Shot(); ms += 4000; Shot("flotilla");
        scene.Key(Keys.Space); Wait(44);
        int homeSite = v.Site, originalWork = v.Tiles[Pos(25, 10)].Work;
        scene.Key(Keys.G); Shot("routes"); Click(1000, 407);
        Verify(v.Away && v.Site != homeSite && v.Local == 0 && originalWork > 0 && v.Tiles[v.Find(Block.Keg).Single()].Work == originalWork, "G -> river port with in-progress production");
        Wait(100); Shot("port");
        Verify(v.InBaskets == 1, "delivery at the new port");
        Click(770, 607); // At tick 100 the ferrier has stepped off the east mooring.
        Verify(v.Speed == 0, "clicking a harbor resident pauses the visit");
        Shot("ferrier"); scene.Key(Keys.Escape); Wait(0);
        Click(540, 561, true); Verify(v.Unloaded == 1 && v.InBaskets == 0, "right click port market");
        scene.Key(Keys.E); Wait(15); Shot("west-lock");
        Verify(v.WorkStage == 1 && v.Equipped, "crew opens the west lock with workshop tools");
        Wait(135); scene.Key(Keys.E); Wait(22); Shot("towpath"); Wait(50);
        Verify(v.TideLevel == 1 && v.WorkStage == 2 && v.Sales == 1, "east canal uses one produced bottle without paying twice");
        Shot("canal");
        scene.Key(Keys.T); Shot(); scene.Key(Keys.D2); Wait(0);
        Verify(v.Bartered == 2 && v.PilotSeal && v.Sales == 1 && v.InBaskets == 0, "a real third bottle buys a seal instead of a second sale");
        scene.Move(-1, -1); ms += 4200; scene.Key(Keys.G); Shot("receipt");
        Click(990, 563);
        Verify(!v.Away && v.Site == homeSite && v.Clock == 44 && v.Voyages == 1 && v.Pace == 0, "return button restores origin, brew and time");
        int beforeFare = v.Pack[3];
        scene.Key(Keys.G); Shot("pilot"); Click(1000, 584); Wait(34); Shot("stone-port");
        Verify(v.Away && v.Local == 1 && v.Origin == homeSite, "second destination is playable");
        Verify(v.Pack[3] == beforeFare - 1 && !v.PilotSeal, "next voyage redeems the seal exactly once");
        int wood = v.Pack[1]; scene.Key(Keys.T); Shot("smith");
        Click(500, 623); Wait(1);
        Verify(v.Bellows && v.Pack[1] == wood - 4, "clicking a smith offer widens the heat window");
        Shot("refill");
        int rice = v.Pack[0], store = v.Find(Block.Store).Single();
        Click(90, 850); Click(540 + (store % W - 21) * 46, 423 + (store / W - 12) * 46, true);
        scene.Key(Keys.Escape); Wait(132);
        Verify(v.Pack[0] == rice - 6 && v.InBaskets == 1, "left bag -> working hold -> fresh delivery at a second port");
        Click(540, 561, true); scene.Key(Keys.E); Wait(70); Shot("forge");
        Verify(v.WorkStage == 1, "the second port uses a timed forge");
        for (int i = 0; i < 230 && (!v.HotEnough || v.InBaskets < 1); i++) v.Advance();
        Wait(0); Shot("forge-ready");
        Verify(v.Away && v.InBaskets == 1 && v.HotEnough, "a fresh bottle arrives in time for a hot strike");
        scene.Key(Keys.E); Wait(1); Shot("tempered");
        Verify(v.ForgeLevel == 1 && v.InBaskets == 0 && v.Sales == 2, "hot strike pays once and does not count as a sale");
        scene.Key(Keys.G); Shot(); Click(990, 563); Shot("homeworks");
        Verify(!v.Away && v.Clock == 44 && v.TowerDamage == 19 && v.WaterReach == 4 && v.Voyages == 2,
            "harbor work takes effect in the original valley");
        v = Valley.Start(2728, -1, 1);
        v.Day = 7; v.Clock = 505; v.Pace = 1;
        foreach (var p in v.People)
        {
            p.Task = "驻守"; p.At = p.Target = p.Id == 0 ? Home + 2 : Home - 3 + p.Id * W;
        }
        for (int x = 22; x <= 29; x++) v.Tiles[Pos(x, 15)] = default;
        v.Foes.Add(new() { At = Home + 4, Hp = 135, Max = 135, Type = 2 });
        v.Foes.Add(new() { At = Home - 4, Hp = 55, Max = 55, Type = 1 });
        v.Rebuild(); Wait(1); ms += 4200; scene.Key(Keys.Z); Shot("watch-warn");
        Verify(v.Foes.All(e => e.Windup > 0), "two enemy types telegraph different attack zones");
        scene.Key(Keys.J); Shot("watch-cut");
        Verify(v.Foes[0].Windup == 0 && v.People[0].CutWait == CutDelay, "J interrupts the nearby dragon");
        Wait(6); scene.Key(Keys.Left); Wait(4); scene.Key(Keys.K); Shot("watch-guard");
        Verify(v.People[0].At == Home + 1 && v.People[0].Parry > 0, "arrows put the keeper within guard range");
        Wait(5); Shot("watch-riposte");
        Verify(v.Lamp == 100 && v.People[0].CutWait == 0 && v.People[0].Parry == 0, "K protects the lamp and resets J");
        File.WriteAllLines(Path.Combine(dir, "smoke.txt"), report);
    }
}
