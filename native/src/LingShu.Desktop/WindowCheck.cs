using System.Diagnostics;
namespace LingShu.Desktop;

// End-to-end QA: a real message pump and window, isolated saves and logs, no input injection into other apps.
static class WindowCheck
{
    public static void Run(string folder)
    {
        CheckSession(folder);
        var home = Valley.Read(File.ReadAllText(Session.Slot(0)));
        var port = Valley.Read(File.ReadAllText(Session.Slot(0) + ".bak"));
        if (home.Away || !port.Away || home.Voyages != 1 || home.Site != port.Origin || port.Unloaded != 1)
            throw new Exception("window exit overwrote the last distinct backup");
        File.AppendAllLines(Path.Combine(folder, "window-check.txt"), ["PASS closed window keeps both home and last harbor saves"]);
        ArchiveSafety(folder, home, port);
    }
    static void ArchiveSafety(string folder, Valley home, Valley port)
    {
        Session.Root = Path.Combine(Session.Root, "archive-check");
        string automatic = Session.Slot(0), manual = Session.Slot(1), log = Path.Combine(folder, "window-check.txt");
        home.SaveTo(automatic);
        string original = File.ReadAllText(automatic);
        File.WriteAllText(manual, "{"); File.WriteAllText(manual + ".bak", "[");
        using (var session = new Session(null))
        using (var win = new Window(session) { Opacity = 0, ShowInTaskbar = false })
        using (var image = new Bitmap(win.Width, win.Height))
        {
            var rect = new Rectangle(Point.Empty, win.Size);
            win.DrawToBitmap(image, rect);
            int previous = session.Engine.View.Notice;
            win.TestKey(Keys.F9);
            if (!SpinWait.SpinUntil(() => session.Engine.View.Notice != previous, 2500)) throw new Exception("failed title load stalled");
            win.DrawToBitmap(image, rect);
            if (!win.AtTitle) throw new Exception("invalid save exposed an unsavable preview");
            win.TestKey(Keys.F5);
        }
        if (File.ReadAllText(automatic) != original || File.ReadAllText(manual) != "{") throw new Exception("failed import replaced a save");
        File.AppendAllLines(log, ["PASS malformed primary and backup return to title without saving the preview"]);
        port.SaveTo(manual + ".bak");
        using (var session = new Session(null))
        {
            session.Engine.Send(new(Op.Load, 1));
            if (!SpinWait.SpinUntil(() => session.Engine.View.Away, 2500)) throw new Exception("backup not restored");
            session.Engine.Send(new(Op.Speed, 0));
        }
        if (File.ReadAllText(automatic) != original || File.ReadAllText(manual) != "{") throw new Exception("inspecting a save changed another slot");
        File.AppendAllLines(log, ["PASS inspect recovered manual save then close preserves automatic save byte for byte"]);
        using (var session = new Session(null))
        {
            session.Engine.Send(new(Op.Load, 1));
            session.Engine.Send(new(Op.GoHome));
            session.Engine.Send(new(Op.Save, 1));
        }
        var last = Valley.Read(File.ReadAllText(manual));
        if (last.Away || last.Voyages != 1 || !Valley.Read(File.ReadAllText(manual + ".bak")).Away)
            throw new Exception("rapid close discarded queued F5 or replaced valid backup");
        File.AppendAllLines(log, ["PASS queue load, return home and F5 immediately before exit with valid prior harbor backup"]);
    }
    static void CheckSession(string folder)
    {
        Directory.CreateDirectory(folder);
        Session.Root = Path.Combine(Path.GetFullPath(folder), "session-" + DateTime.UtcNow.Ticks);
        using var session = new Session(null);
        using var win = new Window(session) { Opacity = 0, ShowInTaskbar = false };
        using var timer = new System.Windows.Forms.Timer() { Interval = 120 };
        var clock = Stopwatch.StartNew();
        var report = new List<string> { Session.Root };
        int step = 0, selectedSite = -1, steppedTo = -1;
        bool meeting = false, exchanged = false;
        Exception? failure = null;
        Application.ThreadException += (_, e) => { failure = e.Exception; win.Close(); };
        timer.Tick += (_, _) =>
        {
            try
            {
                if (clock.ElapsedMilliseconds > 32000) throw new TimeoutException("phase " + step + " " + session.Engine.Fault);
                // Synchronous paint keeps the same hit map even in a non-composited test desktop.
                using var image = new Bitmap(win.Width, win.Height);
                win.DrawToBitmap(image, new Rectangle(Point.Empty, win.Size));
                Valley v = session.Engine.View;
                switch (step)
                {
                    case 0: win.TestClick(1130, 650); break;
                    case 1: if (!Session.Exists(0)) return; win.TestClick(86, 857); break;
                    case 2: win.TestClick(356, 239, true); break;
                    case 3: if (v.Tiles[Pos(17, 11)].Work == 0) return; win.TestClick(158, 798); break;
                    case 4: win.TestClick(72, 840); break;
                    case 5: win.TestClick(356, 331, true); break;
                    case 6: if (v.Rate[Pos(17, 11)] != 4) return; win.TestKey(Keys.D4); break;
                    case 7: if (v.Tiles[Pos(17, 11)].Count < 1) return; win.TestKey(Keys.Space); break;
                    case 8: if (v.Pace != 0) return; win.TestKey(Keys.Escape); break;
                    case 9: win.TestClick(356, 239, true); break;
                    case 10: if (v.Pack[5] != 1) return; win.TestKey(Keys.F5); break;
                    case 11:
                        if (!File.Exists(Session.Slot(1))) return;
                        session.Engine.Send(new(Op.Trade, 0)); break;
                    case 12: if (v.Sales != 1) return; session.Engine.Send(new(Op.Load, 1)); break;
                    case 13:
                        if (v.Pack[5] != 1 || v.Sales != 0 || v.Speed != 0) return;
                        report.Add($"PASS real window {win.ClientSize} input -> 4x clock -> brew -> F5 -> sell -> reload; elapsed {clock.ElapsedMilliseconds}ms");
                        win.TestKey(Keys.V); break;
                    case 14: if (!win.InModel) throw new Exception("study not opened"); win.TestKey(Keys.Q); break;
                    case 15: win.TestKey(Keys.R); break;
                    case 16: win.TestKey(Keys.V); break;
                    case 17:
                        if (win.InModel || v.Pack[5] != 1 || v.Pace != 0) throw new Exception("study altered state");
                        report.Add("PASS real window V / Q / R / V returned to paused game with 1 wine");
                        win.TestKey(Keys.R); break;
                    case 18: win.TestClick(160, 171); break;
                    case 19: win.TestClick(356, 239, true); break;
                    case 20: if (v.Covered[Pos(17, 11)]) return; win.TestClick(261, 171); break;
                    case 21: win.TestClick(356, 239, true); break;
                    case 22: if (!v.Covered[Pos(17, 11)]) return; win.TestKey(Keys.R); break;
                    case 23:
                        if (steppedTo < 0)
                        {
                            var hero = v.People.Single(p => p.Id == 0);
                            bool east = v.Pass(hero.At + 1); steppedTo = hero.At + (east ? 1 : -1);
                            win.TestKey(Keys.H); win.TestKey(east ? Keys.Right : Keys.Left);
                            return;
                        }
                        if (v.People.Single(p => p.Id == 0).At != steppedTo) return;
                        if (v.Pack[5] != 1) throw new Exception("full-health drink was charged");
                        report.Add("PASS real window arrow walks the hero, H saves the last bottle at full health");
                        report.Add("PASS real window R / skylight / auto-roof / R");
                        win.TestKey(Keys.Escape); break;
                    case 24: win.TestClick(618, 548); break;
                    case 25: win.TestClick(657, 73); break;
                    case 26:
                        selectedSite = win.LandingSite;
                        win.TestTurn(new Point(510, 427), new Point(650, 320));
                        if (selectedSite != win.LandingSite) throw new Exception("drag changed selection");
                        win.TestClick(115, 402); break;
                    case 27:
                        if (selectedSite == win.LandingSite) throw new Exception("plateau marker not active");
                        win.TestClick(118, 298); break;
                    case 28:
                        win.TestClick(510, 427); break;
                    case 29:
                        if (selectedSite != win.LandingSite) throw new Exception("globe center mismatch");
                        win.TestClick(1150, 708); break;
                    case 30:
                        if (!v.Shipyard) return;
                        if (v.Seed != Atlas.EarthSeed || v.Site != selectedSite || v.Ground != Biome.River) throw new Exception("wrong planet or region");
                        report.Add("PASS real window Earth pack / drag / plateau / Yangtze / globe click -> site " + v.Site);
                        win.TestKey(Keys.G); break;
                    case 31: win.TestClick(1000, 407); break;
                    case 32:
                        if (!v.Away) return;
                        if (!meeting)
                        {
                            win.ClientSize = new Size(1024, 640);
                            win.TestKey(Keys.T); meeting = true; return;
                        }
                        if (!exchanged)
                        {
                            if (v.Speed != 0) return;
                            win.TestKey(Keys.D1); exchanged = true; return;
                        }
                        if (v.Bartered != 1) return;
                        if (v.Pack[4] != 6 || v.Sales != 0 || v.Tiles[v.Find(Block.Store).Single()].Count < 8)
                            throw new Exception("dock exchange did not reach the real ship");
                        report.Add($"PASS real window {win.ClientSize} T pauses visit and 1 exchanges herbs for rice in the hold");
                        win.TestKey(Keys.D4); break;
                    case 33: if (v.InBaskets == 0) return; win.TestClick(540, 561, true); break;
                    case 34: if (v.Unloaded != 1) return; win.TestKey(Keys.E); break;
                    case 35: if (v.WorkStage != 1 || v.InBaskets == 0) return; win.TestKey(Keys.E); break;
                    case 36:
                        if (v.TideLevel == 0) return;
                        if (v.TideLevel != 1 || v.WorkStage != 2 || v.Sales != 1) throw new Exception("canal state drift");
                        report.Add("PASS real window E opens west lock and connects east canal with fresh onboard wine");
                        win.TestKey(Keys.G); break;
                    case 37: win.TestClick(990, 563); break;
                    case 38:
                        if (v.Voyages != 1 || v.Away || v.Pace != 0) return;
                        if (v.Sales != 1 || v.Unloaded != 1 || v.Clock != 0) throw new Exception("voyage state drift");
                        var saved = Valley.Read(File.ReadAllText(Session.Slot(0)));
                        var harbor = Valley.Read(File.ReadAllText(Session.Slot(0) + ".bak"));
                        if (saved.Away || !harbor.Away || saved.Site != harbor.Origin || harbor.Unloaded != 1) throw new Exception("travel saves");
                        report.Add("PASS real window landing -> G -> 4x dockside brewing -> market click -> return & two recoverable saves");
                        timer.Stop(); win.Close(); return;
                }
                report.Add($"phase={step++} tick={v.Tick} rice={v.Pack[0]} wine={v.Pack[5]} rate={v.Rate[Pos(17, 11)]}");
            }
            catch (Exception e) { failure = e; timer.Stop(); win.Close(); }
        };
        timer.Start(); Application.Run(win);
        File.WriteAllLines(Path.Combine(folder, "window-check.txt"), report);
        if (failure != null) throw failure;
        if (step != 38) throw new Exception("Window exited prematurely");
    }
}
