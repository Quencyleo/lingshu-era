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
            if (yard) Session.Root = Path.Combine(Session.Root, "Shipyard");
            if (study) Session.Root = Path.Combine(Session.Root, "Courtyard");
            using var unique = new Mutex(true, yard ? @"Local\LingShu.GuiDeng_Shipyard" : study ? @"Local\LingShu.GuiDeng_Study" : @"Local\LingShu.GuiDeng_01", out bool owned);
            if (!owned) { MessageBox.Show("归灯谷已在运行，请切回原窗口。"); return 1; }
            using var session = new Session(args is ["--mod", var dll] ? dll : null, study, yard);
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
        Shot("planet"); Click(1140, 650); scene.Move(-1, -1); Shot("valley");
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
        File.WriteAllLines(Path.Combine(dir, "smoke.txt"), report);
    }
}
