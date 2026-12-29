using System.Diagnostics;
namespace LingShu.Desktop;

static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        if (args.Contains("--rtx"))
        {
            Environment.SetEnvironmentVariable("VK_LOADER_DRIVERS_SELECT","*nv-vk64*");
            args = args.Where(a=>a!="--rtx").ToArray();
        }
        ApplicationConfiguration.Initialize();
        if (args is ["--vk-check", var info])
        {
            try
            {
                using var gpu = Veldrid.GraphicsDevice.CreateVulkan(new Veldrid.GraphicsDeviceOptions(false));
                File.WriteAllText(info, $"{gpu.BackendType} | {gpu.DeviceName} | {gpu.ApiVersion} | standardY={gpu.IsClipSpaceYInverted}");
                return 0;
            }
            catch (Exception ex) { File.WriteAllText(info, ex.ToString()); return 1; }
        }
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
            bool camera = args is ["--camera"];
            bool sky = camera || args is ["--sky"];
            bool study = args is ["--showcase"]; bool yard = args is ["--shipyard"];
            Session.Root = Path.Combine(Session.Root, camera ? "CameraStudy" : sky ? "StarfallStudy" : "Starfall");
            if (yard) Session.Root = Path.Combine(Session.Root, "Shipyard");
            if (study) Session.Root = Path.Combine(Session.Root, "Courtyard");
            using var unique = new Mutex(true, camera ? @"Local\LingShu.GuiDeng_CameraStudy" : sky ? @"Local\LingShu.GuiDeng_Starfall_Sky" : yard ? @"Local\LingShu.GuiDeng_Starfall_Shipyard" : study ? @"Local\LingShu.GuiDeng_Starfall_Study" : @"Local\LingShu.GuiDeng_Starfall_01", out bool owned);
            if (!owned) { MessageBox.Show("归灯谷已在运行，请切回原窗口。"); return 1; }
            using var session = new Session(args is ["--mod", var dll] ? dll : null, study, yard, args is ["--earth"] || args.Length == 0, sky);
            Application.ThreadException += (_, e) => { session.Log("UI ERROR " + e.Exception); MessageBox.Show("画面异常，已记录日志。"); Application.Exit(); };
            AppDomain.CurrentDomain.UnhandledException += (_, e) => session.Log("CRASH " + e.ExceptionObject);
            Application.Run(new Window(session, study, yard, sky, camera)); return 0;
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
        using var graphics = new VulkanWorld(IntPtr.Zero,Size.Empty);
        scene.Attach(graphics);
        report.Add("RENDERER "+graphics.Device);
        using var capture = new Bitmap(1440,900,PixelFormat.Format32bppPArgb);
        using var frame = new Bitmap(1440, 900, PixelFormat.Format32bppPArgb);
        using var g = Graphics.FromImage(frame);
        int ms = 0;
        void Shot(string? id = null)
        {
            scene.Draw(g, v, ms += 1500);
            g.Flush();
            graphics.Submit(frame,Rectangle.Empty,Size.Empty,id==null?null:capture);
            if (id != null)
            {
                capture.Save(Path.Combine(dir, id + ".png"), ImageFormat.Png);
                report.Add($"VK {id} {graphics.Triangles} triangles, site={v.Site}, tick={v.Tick}, arcs={v.ArcPieces}");
            }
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
        {
            scene.Key(Keys.Escape); scene.Move(-1,-1);
            var original = v.Serialize();
            scene.Key(Keys.H); Shot("real-top");
            var start = new Point(620,370);
            Verify(scene.BeginMapDrag(start, MouseButtons.Middle),"middle drag starts on world");
            var end = new Point(555,518);
            scene.MapDrag(end); scene.EndMapDrag(end,MouseButtons.Middle); Shot("real-angle");
            Verify(scene.Live && scene.AtGround && original==v.Serialize(),"orbit does not alter world or open a panel");
            scene.Orbit(0,40); Shot("real-low");
            scene.Key(Keys.Space); Wait(17);
            Verify(v.Tick>0 && v.Tiles[Pos(17,11)].Work>0 && v.Speed==1, "low angle simulation still brewing");
            Shot("real-running");
            scene.Key(Keys.Space);
            scene.Key(Keys.H); scene.Key(Keys.T); Shot();
            Verify(!scene.AtGround && scene.Live, "T returns to overhead without replacing map");
            scene.Move(-1,-1);
            // Rejoin the original smoke timeline, not a player save.
            v=Valley.Read(original);
            Shot();
            Click(158,798); Click(72,840);
        }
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
        for (int i = 0; i < 50; i++) { scene.Draw(g, v, ms + i * 35); g.Flush(); graphics.Submit(frame,Rectangle.Empty,Size.Empty,i==49?capture:null); }
        report.Add($"50 Vulkan frames incl. HUD, last readback {timer.Elapsed.TotalMilliseconds:F1}ms (offscreen 1440x900)");
        v = Valley.Start(2728, -1);
        for (int k = 0; k < 9; k++) scene.Wheel(1);
        scene.Pan(-4, -4);
        void CloseUp(string id)
        {
            ms += 4000; v.Fx.Clear(); Shot(id + "-full");
            using var room = capture.Clone(new Rectangle(192, 76, 696, 680), PixelFormat.Format32bppPArgb);
            room.Save(Path.Combine(dir, id + ".png"), ImageFormat.Png);
        }
        scene.Move(-1, -1); Shot(); Shot(); CloseUp("unbuilt");
        Verify(!scene.RoofOverlay && !v.Covered[Pos(17, 11)], "gap leaves no roof");
        scene.Key(Keys.H);scene.Orbit(-24,52);Shot("open-corner");scene.Orbit(24,-52);scene.Key(Keys.H);
        v.Apply(new(Op.Place, (int)Block.Wall, Pos(17, 13))); Shot(); Shot(); CloseUp("plan");
        Verify(!scene.RoofOverlay && v.Covered[Pos(17, 11)], "closed room: no opaque shell");
        scene.Key(Keys.H);scene.Orbit(-24,52);Shot("closed-corner");scene.Orbit(24,-52);scene.Key(Keys.H);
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
        Click(540, 561, true); Verify(v.Unloaded == 1 && v.InBaskets == 0, "right click port market");
        scene.Move(-1, -1); ms += 4200; scene.Key(Keys.G); Shot("receipt");
        Click(990, 563);
        Verify(!v.Away && v.Site == homeSite && v.Clock == 44 && v.Voyages == 1 && v.Pace == 0, "return button restores origin, brew and time");
        scene.Key(Keys.G); Shot(); Click(1000, 584); Wait(34); Shot("stone-port");
        Verify(v.Away && v.Local == 1 && v.Origin == homeSite, "second destination is playable");
        v = Valley.SkyStudy(); scene.DockView(); scene.Move(-1, -1); Shot();
        var keg = Valley.Pos(17, 11);
        var pt = scene.MapPoint(keg);
        var shift = new Point(pt.X + 17, pt.Y - 9);
        var unaltered = v.Serialize();
        Verify(scene.BeginMapDrag(pt, MouseButtons.Left), "left pointer starts on the live map");
        scene.MapDrag(shift); scene.EndMapDrag(shift, MouseButtons.Left);
        Verify(scene.MapPoint(keg) == shift && scene.CellAt(shift.X, shift.Y) == keg, "subtile 17,-9 drag moves and picks the same keg");
        for (int k = 0; k < 5; k++) scene.Wheel(120, shift);
        Verify(scene.MapPoint(keg) == shift && scene.CellAt(shift.X, shift.Y) == keg, "mouse zoom keeps keg fixed");
        Verify(!scene.BeginMapDrag(new(1120, 230), MouseButtons.Left) && !scene.BeginMapDrag(shift, MouseButtons.Right), "HUD and right click never pan");
        Verify(unaltered == v.Serialize(), "camera gestures issue no simulation command");
        scene.Move(-1,-1); Shot("camera-pan"); scene.DockView(); Shot();
        scene.Key(Keys.T); Shot("sky-controls");
        scene.Key(Keys.H); Shot("sky"); scene.Key(Keys.Q); scene.Key(Keys.W); Shot("sky-shift");
        int count = v.ArcPieces; int stone = v.Pack[2]; scene.Key(Keys.Home); scene.Key(Keys.H);
        scene.Key(Keys.B); Shot(); Verify(v.ArcPieces == count + 1 && v.Pack[2] == stone - 2, "perspective view submits a funded mirror");
        int jade = v.Pack[(int)Item.Jade];
        scene.Key(Keys.H);
        for (int n = count + 1; n < Valley.ArcLimit; n++) { scene.Key(Keys.B); Shot(); }
        Shot("convergence"); ms += 4200; Shot("sky-full");
        scene.Key(Keys.B); Shot();
        Verify(v.ArcPieces == Valley.ArcLimit && v.Pack[2] == stone - 2 * (Valley.ArcLimit - count)
            && v.Pack[(int)Item.Jade] == jade - (Valley.ArcLimit - count - 1), "full array, extra launch blocked without cost");
        for (int n = 0; n < 10; n++) { scene.Key(Keys.Right); scene.Key(Keys.Up); scene.Key(Keys.S); }
        Shot("sky-east");
        for (int n = 0; n < 16; n++) { scene.Key(Keys.Left); scene.Key(Keys.Down); scene.Key(Keys.W); }
        Shot("sky-west"); scene.Key(Keys.Home); scene.Key(Keys.H);
        if (scene.AtGround) { scene.Key(Keys.T); Shot(); }
        Verify(!scene.AtGround && v.Speed == 0, "camera reset preserves original paused speed");
        ms += 4500; Shot("sun-yard"); v.Clock = 464; Shot("night-yard");
        v = Valley.Flotilla(Atlas.EarthSeed, -1, 0); scene.DockView(); Shot(); ms += 4600; Shot("solar-home");
        scene.Key(Keys.T); Shot("sky-yard"); scene.Key(Keys.V); Shot(); Verify(scene.InModel, "T -> V switches to the same room");
        scene.Key(Keys.T); Shot(); scene.Key(Keys.T); Shot(); Verify(scene.Live && v.Speed == 0, "V -> T -> overhead returns to the same valley");
        scene.Move(-1, -1); scene.Key(Keys.J); Shot("solar"); Click(1150, 406);
        Verify(v.Network.Target == 1 && v.Speed == 1, "launch a real Moon mission from the Earth shipyard"); Wait(31);
        Verify(v.Network.Linked(1), "Moon online after flight");
        scene.Key(Keys.B); Shot(); scene.Key(Keys.Right); Shot(); Click(1150, 406); Wait(45);
        scene.Move(-1, -1); Shot("solar-linked");
        Verify(v.Network.Linked(2) && v.ArcPieces == 1, "Venus uses lunar link and constructed solar array");
        scene.Key(Keys.J); Shot();
        File.WriteAllLines(Path.Combine(dir, "smoke.txt"), report);
    }
}
