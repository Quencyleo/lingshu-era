using System.Reflection;
using System.Collections.Concurrent;
using LingShu.Engine;
using LingShu.ModKit;
namespace LingShu.Desktop;

sealed class Session : IDisposable
{
    public static string Root { get; internal set; } = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LingShu", "GuiDeng");
    public static string Slot(int i) => Path.Combine(Root, i == 1 ? "manual.json" : "dawn.json");
    public static bool Exists(int i) => File.Exists(Slot(i)) || File.Exists(Slot(i) + ".bak");
    readonly string logPath;
    readonly object gate = new();
    public readonly Clockwork<Valley, Cmd> Engine;
    readonly ModHub mods = new();
    Valley w;
    bool begun;
    int last;
    public void Log(string s)
    {
        try { lock (gate) File.AppendAllText(logPath, $"{DateTime.Now:O} {s}{Environment.NewLine}"); } catch (IOException) { }
    }
    public Session(string? dll, bool study = false, bool yard = false, bool earth = false, bool sky = false)
    {
        Directory.CreateDirectory(Path.Combine(Root, "logs"));
        logPath = Path.Combine(Root, "logs", DateTime.Now.ToString("yyyyMMdd-HHmmss") + ".log");
        w = sky ? Valley.SkyStudy() : yard ? Valley.Demonstration() : Valley.Start(earth && Atlas.HasEarth ? Atlas.EarthSeed : study ? 2728 : Random.Shared.Next(100000, 999999), -1);
        if (yard || sky) begun = true;
        if (study)
        {
            w.Apply(new(Op.Place, (int)Block.Wall, Pos(17, 13))); w.Fx.Clear();
            w.Message("观筑试景：酒坊已合拢。按 V 换视角。"); begun = true;
        }
        if (dll != null)
        {
            var a = Assembly.LoadFrom(Path.GetFullPath(dll));
            foreach (Type t in a.GetTypes().Where(t => !t.IsAbstract && typeof(ISectMod).IsAssignableFrom(t)))
            {
                var plugin = (ISectMod)Activator.CreateInstance(t)!; plugin.Install(mods); Log("MOD " + plugin.Id);
            }
        }
        Engine = new(Execute, () => w.Freeze(), Tick, () => w.Speed, Log);
        Log($"START 0.1.5 runtime {Environment.Version} seed={w.Seed} earthPack={Atlas.HasEarth}");
    }
    void Save(int n)
    {
        try
        {
            Disk.Commit(Slot(n), w.Serialize());
            Log($"SAVED slot={n} tick={w.Tick} site={w.Site} away={w.Away} voyages={w.Voyages} unloaded={w.Unloaded} arcs={w.ArcPieces} active={w.Network.Active} streak={w.Network.Streak}");
            if (n == 1) w.Hint("已保存手动档");
        }
        catch (Exception e) { Log("SAVE ERROR " + e); w.Hint("保存失败，请查看日志"); }
    }
    void Execute(Cmd c)
    {
        Log($"INPUT {w.Tick} {c}");
        switch (c.Op)
        {
            case Op.Flotilla:
            case Op.Fresh:
                w = c.Op == Op.Flotilla ? Valley.Flotilla(c.Arg, c.Tile, c.Who) : Valley.Start(c.Arg, c.Tile, c.Who);
                begun = true; Save(0); break;
            case Op.Save: if (begun) Save(c.Arg); break;
            case Op.Load:
                foreach (string path in new[] { Slot(c.Arg), Slot(c.Arg) + ".bak" })
                {
                    try
                    {
                        var loaded = Valley.Read(File.ReadAllText(path)); loaded.Pace = 0; w = loaded; begun = true;
                        w.Hint(path.EndsWith("bak") ? "已从备份恢复" : "已读取，空格继续"); Log($"LOADED {path} tick={w.Tick}"); return;
                    }
                    catch (Exception e) { Log("LOAD ERROR " + e); }
                }
                w.Hint("存档不可读，未覆盖当前游戏"); break;
            default:
                bool away = w.Away;
                int sold = w.Unloaded;
                w.Apply(c);
                if (begun && (away != w.Away || sold != w.Unloaded || c.Op is Op.RaiseArc or Op.Outpost or Op.Provision or Op.Escort)) Save(0);
                break;
        }
    }
    void Tick()
    {
        int before = w.Day; bool away = w.Away; w.Advance(mods);
        if (w.Day != before || away != w.Away || w.Victory == 3) Save(0);
        if (w.Notice != last || w.Tick % 100 == 0)
        {
            Log($"TICK {w.Tick} site={w.Site} away={w.Away} day={w.Day} people={w.People.Count} foes={w.Foes.Count} lamp={w.Lamp} bots={w.Bots.Count} event={w.Event?.Title} note={w.Note}");
            last = w.Notice;
        }
    }
    public void Dispose()
    {
        Engine.Dispose();
        var snap = Engine.View;
        if (begun && snap.Victory >= 0 && Engine.Fault == null)
        {
            try { Disk.Commit(Slot(0), snap.Serialize()); } catch (Exception e) { Log("EXIT SAVE ERROR " + e); }
        }
        Log("STOP");
    }
}
sealed class Window : Form
{
    readonly Session session;
    readonly View view;
    readonly Bitmap screen = new(1440, 900, PixelFormat.Format32bppPArgb);
    readonly System.Windows.Forms.Timer timer = new() { Interval = 30 };
    readonly System.Diagnostics.Stopwatch watch = System.Diagnostics.Stopwatch.StartNew();
    Rectangle area;
    bool full, takeScreenshot;
    VulkanWorld? vk;
    Rectangle normal;
    public Window(Session s, bool study = false, bool yard = false, bool sky = false, bool camera = false)
    {
        session = s; view = new(s.Engine.Send, Session.Exists) { Exit = Close };
        if (study) view.Showcase(); if (yard) view.DockView(); if (camera) view.CameraStart(); else if (sky) view.SkyPreset();
        Text = camera ? "灵枢纪元  ·  归灯谷    自由镜头    开发预览" : sky ? "灵枢纪元  ·  星落    0.1.5    望天试景" : yard ? "灵枢纪元  ·  飞舟工坊    0.1.5    独立试景" : study ? "灵枢纪元  ·  观筑    0.1.5    独立试景" : "灵枢纪元  ·  七夜归灯    0.1.5"; Icon = Icon.ExtractAssociatedIcon(Environment.ProcessPath!);
        StartPosition = FormStartPosition.CenterScreen; MinimumSize = new Size(958, 634);
        var bounds = Screen.PrimaryScreen!.WorkingArea;
        float scale = Math.Min(1.12f, Math.Min((bounds.Width - 40) / 1440f, (bounds.Height - 80) / 900f));
        ClientSize = new Size((int)(1440 * scale), (int)(900 * scale)); DoubleBuffered = false; SetStyle(ControlStyles.Opaque | ControlStyles.AllPaintingInWmPaint, true);
        BackColor = Black; KeyPreview = true;
        timer.Tick += (_, _) => { s.Engine.PaintBeat(); timer.Interval = view.Panning ? 16 : view.AtGround ? 24 : view.IsLanding ? 85 : s.Engine.View.Speed == 0 ? 50 : 25; if (WindowState != FormWindowState.Minimized) Invalidate(); }; timer.Start();
    }
    protected override void OnPaint(PaintEventArgs e)
    {
        if (ClientSize.Width <= 0 || ClientSize.Height <= 0 || WindowState == FormWindowState.Minimized) return;
        if (vk == null)
        {
            vk = new VulkanWorld(Handle,ClientSize);
            view.Attach(vk);
            Text += "   ·   Vulkan   " + vk.Device.Split('|')[1].Trim();
            session.Log("RENDERER " + vk.Device);
        }
        double z = Math.Min(ClientSize.Width / 1440d, ClientSize.Height / 900d);
        area = new Rectangle((ClientSize.Width - (int)(1440 * z)) / 2, (ClientSize.Height - (int)(900 * z)) / 2, (int)(1440 * z), (int)(900 * z));
        using (var g = Graphics.FromImage(screen))
            view.Draw(g, session.Engine.View, (int)watch.ElapsedMilliseconds, session.Engine.Fault);
        using var grab = takeScreenshot ? new Bitmap(1440, 900, PixelFormat.Format32bppPArgb) : null;
        vk.Submit(screen,area,ClientSize,grab);
        if (grab != null)
        {
            takeScreenshot=false;
            try
            {
                var path=Directory.CreateDirectory(Path.Combine(Session.Root,"shots")).FullName;
                string file=Path.Combine(path,DateTime.Now.ToString("yyyyMMdd-HHmmss-fff")+".png");
                grab.Save(file,ImageFormat.Png); session.Log("SCREENSHOT "+file);
            }
            catch (Exception ex) { session.Log("SCREENSHOT ERROR "+ex.Message); }
        }
        if (vk.Presented==1 || vk.Presented==60 || vk.Presented%600==0)
            session.Log($"PRESENT {vk.Presented} geometry={vk.Triangles} size={ClientSize}");
    }
    Point Local(MouseEventArgs e) => new((e.X - area.X) * 1440 / Math.Max(1, area.Width), (e.Y - area.Y) * 900 / Math.Max(1, area.Height));
    internal void TestClick(int x, int y, bool right = false)
    {
        var e = new MouseEventArgs(right ? MouseButtons.Right : MouseButtons.Left, 1,
            area.Left + x * area.Width / 1440, area.Top + y * area.Height / 900, 0);
        OnMouseDown(e); OnMouseUp(e);
    }
    internal void TestTurn(Point begin, Point end)
    {
        MouseEventArgs At(Point p) => new(MouseButtons.Left, 1, area.Left + p.X * area.Width / 1440, area.Top + p.Y * area.Height / 900, 0);
        OnMouseDown(At(begin)); OnMouseMove(At(end)); OnMouseUp(At(end));
    }
    internal Point MapPoint(int i) => view.MapPoint(i);
    internal int CameraPick(Point p) => view.CellAt(p.X, p.Y);
    internal int LandingSite => view.LandingSite;
    internal bool InModel => view.InModel;
    internal void TestKey(Keys key) => OnKeyDown(new KeyEventArgs(key));
    protected override void OnMouseMove(MouseEventArgs e)
    {
        var p = Local(e);
        if (view.Turning(p)) { Invalidate(); return; }
        if (view.MapDrag(p)) { Cursor = view.Panning ? Cursors.SizeAll : Cursors.Default; Invalidate(); return; }
        view.Move(p.X, p.Y, e.Button == MouseButtons.Right);
    }
    protected override void OnMouseDown(MouseEventArgs e)
    {
        var p = Local(e);
        if (e.Button == MouseButtons.Left && view.BeginTurn(p)) return;
        if (view.BeginMapDrag(p, e.Button)) { Capture = true; return; }
        if (e.Button is not (MouseButtons.Left or MouseButtons.Right)) return;
        view.Move(p.X, p.Y); view.Click(e.Button == MouseButtons.Right); Invalidate();
    }
    protected override void OnMouseUp(MouseEventArgs e)
    {
        view.EndMapDrag(Local(e), e.Button);
        if (e.Button == MouseButtons.Left) view.EndTurn(Local(e));
        Cursor = Cursors.Default; Invalidate();
    }
    protected override void OnMouseCaptureChanged(EventArgs e)
    {
        if (!Capture) { view.CancelMapDrag(); Cursor = Cursors.Default; }
        base.OnMouseCaptureChanged(e);
    }
    protected override void OnMouseWheel(MouseEventArgs e) { view.Wheel(e.Delta, Local(e)); Invalidate(); }
    protected override void OnKeyDown(KeyEventArgs e)
    {
        if (e.KeyCode == Keys.F11)
        {
            if (!full) { normal = Bounds; WindowState = FormWindowState.Normal; FormBorderStyle = FormBorderStyle.None; Bounds = Screen.FromControl(this).Bounds; }
            else { FormBorderStyle = FormBorderStyle.Sizable; Bounds = normal; }
            full = !full;
        }
        else if (e.KeyCode == Keys.F8) takeScreenshot=true;
        else view.Key(e.KeyCode);
        Invalidate(); base.OnKeyDown(e);
    }
    protected override void Dispose(bool disposing)
    {
        if (disposing) { timer.Dispose(); vk?.Dispose(); vk=null; view.Dispose(); screen.Dispose(); }
        base.Dispose(disposing);
    }
}
