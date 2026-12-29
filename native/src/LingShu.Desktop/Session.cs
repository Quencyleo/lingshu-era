using System.Reflection;
using System.Collections.Concurrent;
using LingShu.Engine;
using LingShu.ModKit;
namespace LingShu.Desktop;

sealed class Session : IDisposable
{
    public static string Version => typeof(Session).Assembly.GetName().Version!.ToString(3);
    public static string Root { get; internal set; } = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LingShu", "GuiDeng");
    public static string Slot(int i) => Path.Combine(Root, i == 1 ? "manual.json" : "dawn.json");
    public static bool Exists(int i) => File.Exists(Slot(i)) || File.Exists(Slot(i) + ".bak");
    readonly string logPath;
    readonly object gate = new();
    public readonly Clockwork<Valley, Cmd> Engine;
    readonly ModHub mods = new();
    Valley w;
    bool begun, reviewing;
    int invalidAtTitle;
    public bool TakeInvalidTitleLoad() => Interlocked.Exchange(ref invalidAtTitle, 0) != 0;
    int last;
    public void Log(string s)
    {
        try { lock (gate) File.AppendAllText(logPath, $"{DateTime.Now:O} {s}{Environment.NewLine}"); } catch (IOException) { }
    }
    public Session(string? dll, bool study = false, bool yard = false, bool earth = false)
    {
        Directory.CreateDirectory(Path.Combine(Root, "logs"));
        logPath = Path.Combine(Root, "logs", DateTime.Now.ToString("yyyyMMdd-HHmmss") + ".log");
        w = yard ? Valley.Demonstration() : Valley.Start(earth && Atlas.HasEarth ? Atlas.EarthSeed : study ? 2728 : Random.Shared.Next(100000, 999999), -1);
        if (yard) begun = true;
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
        Log($"START {Version} runtime {Environment.Version} seed={w.Seed} earthPack={Atlas.HasEarth}");
    }
    void Save(int n)
    {
        try
        {
            w.SaveTo(Slot(n));
            Log($"SAVED slot={n} tick={w.Tick} site={w.Site} away={w.Away} voyages={w.Voyages} unloaded={w.Unloaded}");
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
                begun = true; reviewing = false; Save(0); break;
            case Op.Save: if (begun) Save(c.Arg); break;
            case Op.Load:
                foreach (string path in new[] { Slot(c.Arg), Slot(c.Arg) + ".bak" })
                {
                    try
                    {
                        var loaded = Valley.Read(File.ReadAllText(path)); loaded.Pace = 0; w = loaded; begun = true; reviewing = true;
                        w.Hint(path.EndsWith("bak") ? "已从备份恢复" : "已读取，空格继续"); Log($"LOADED {path} tick={w.Tick}"); return;
                    }
                    catch (Exception e) { Log("LOAD ERROR " + e); }
                }
                if (!begun) Interlocked.Exchange(ref invalidAtTitle, 1);
                w.Hint("存档不可读，未覆盖当前游戏"); break;
            default:
                if (!begun) return;
                if (c.Op != Op.Speed) reviewing = false;
                bool away = w.Away;
                int sold = w.Unloaded, stage = w.WorkStage, deal = w.Bartered;
                w.Apply(c);
                if (away != w.Away || sold != w.Unloaded || stage != w.WorkStage || deal != w.Bartered) Save(0);
                break;
        }
    }
    void Tick()
    {
        reviewing = false;
        int before = w.Day, stage = w.WorkStage; bool away = w.Away; w.Advance(mods);
        if (w.Day != before || away != w.Away || stage != w.WorkStage) Save(0);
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
        // Looking at another save and closing without playing must leave the automatic slot intact.
        if (!Engine.Stopped) Log("EXIT SAVE SKIPPED: simulation still busy");
        else if (begun && !reviewing && snap.Victory >= 0 && Engine.Fault == null)
        {
            try { snap.SaveTo(Slot(0)); } catch (Exception e) { Log("EXIT SAVE ERROR " + e); }
        }
        Log("STOP");
    }
}
sealed class Window : Form
{
    readonly Session session;
    readonly View view;
    readonly System.Windows.Forms.Timer timer = new() { Interval = 30 };
    readonly System.Diagnostics.Stopwatch watch = System.Diagnostics.Stopwatch.StartNew();
    Point? pan;
    Rectangle area;
    bool full;
    readonly HashSet<Keys> held = [];
    Rectangle normal;
    public Window(Session s, bool study = false, bool yard = false)
    {
        session = s; view = new(s.Engine.Send, Session.Exists) { Exit = Close };
        if (study) view.Showcase(); if (yard) view.DockView();
        Text = yard ? $"灵枢纪元  ·  飞舟工坊    {Session.Version}    独立试景" :
            study ? $"灵枢纪元  ·  观筑    {Session.Version}    独立试景" : $"灵枢纪元  ·  七夜归灯    {Session.Version}";
        Icon = Icon.ExtractAssociatedIcon(Environment.ProcessPath!);
        StartPosition = FormStartPosition.CenterScreen; MinimumSize = new Size(958, 634);
        var bounds = Screen.PrimaryScreen!.WorkingArea;
        float scale = Math.Min(1.12f, Math.Min((bounds.Width - 40) / 1440f, (bounds.Height - 80) / 900f));
        ClientSize = new Size((int)(1440 * scale), (int)(900 * scale)); DoubleBuffered = true;
        BackColor = Black; KeyPreview = true;
        timer.Tick += (_, _) => { s.Engine.PaintBeat(); timer.Interval = view.IsLanding ? 85 : s.Engine.View.Speed == 0 ? 50 : 25; if (WindowState != FormWindowState.Minimized) Invalidate(); }; timer.Start();
    }
    protected override void OnPaint(PaintEventArgs e)
    {
        double z = Math.Min(ClientSize.Width / 1440d, ClientSize.Height / 900d);
        area = new Rectangle((ClientSize.Width - (int)(1440 * z)) / 2, (ClientSize.Height - (int)(900 * z)) / 2, (int)(1440 * z), (int)(900 * z));
        if (area.Width < 1 || area.Height < 1) return;
        // The form already double-buffers. Draw fonts at the actual display resolution and sample
        // the art once, retaining the same logical coordinates for input and hit testing.
        var state = e.Graphics.Save();
        e.Graphics.TranslateTransform(area.Left, area.Top);
        e.Graphics.ScaleTransform(area.Width / 1440f, area.Height / 900f);
        if (session.TakeInvalidTitleLoad()) view.ReturnToTitle();
        view.Draw(e.Graphics, session.Engine.View, (int)watch.ElapsedMilliseconds, session.Engine.Fault);
        e.Graphics.Restore(state);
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
    internal int LandingSite => view.LandingSite;
    internal bool AtTitle => view.IsLanding;
    internal bool InModel => view.InModel;
    internal void TestKey(Keys key) { OnKeyDown(new KeyEventArgs(key)); OnKeyUp(new KeyEventArgs(key)); }
    protected override void OnMouseMove(MouseEventArgs e)
    {
        var p = Local(e);
        if (view.Turning(p)) { Invalidate(); return; }
        if (pan is Point prev && view.Live)
        {
            int x = (prev.X - p.X) / 42, y = (prev.Y - p.Y) / 42;
            if (x != 0 || y != 0) { view.Pan(x, y); pan = p; }
        }
        view.Move(p.X, p.Y, e.Button == MouseButtons.Right);
    }
    protected override void OnMouseDown(MouseEventArgs e)
    {
        var p = Local(e);
        if (e.Button == MouseButtons.Left && view.BeginTurn(p)) return;
        if (e.Button == MouseButtons.Middle) { pan = p; return; }
        view.Move(p.X, p.Y); view.Click(e.Button == MouseButtons.Right); Invalidate();
    }
    protected override void OnMouseUp(MouseEventArgs e) { pan = null; if (e.Button == MouseButtons.Left) view.EndTurn(Local(e)); Invalidate(); }
    protected override void OnMouseWheel(MouseEventArgs e) { view.Wheel(e.Delta); Invalidate(); }
    protected override bool IsInputKey(Keys keyData) =>
        (keyData & Keys.KeyCode) is Keys.Left or Keys.Right or Keys.Up or Keys.Down || base.IsInputKey(keyData);
    protected override void OnKeyUp(KeyEventArgs e) { held.Remove(e.KeyCode); base.OnKeyUp(e); }
    protected override void OnDeactivate(EventArgs e) { held.Clear(); base.OnDeactivate(e); }
    protected override void OnKeyDown(KeyEventArgs e)
    {
        if (e.KeyCode is Keys.H or Keys.E or Keys.J or Keys.K or Keys.F5 or Keys.F11 or Keys.Space or Keys.T or Keys.D1 or Keys.D2 && !held.Add(e.KeyCode))
        { e.Handled = true; return; }
        if (e.KeyCode == Keys.F11)
        {
            if (!full) { normal = Bounds; WindowState = FormWindowState.Normal; FormBorderStyle = FormBorderStyle.None; Bounds = Screen.FromControl(this).Bounds; }
            else { FormBorderStyle = FormBorderStyle.Sizable; Bounds = normal; }
            full = !full;
        }
        else view.Key(e.KeyCode);
        if (e.KeyCode is Keys.Left or Keys.Right or Keys.Up or Keys.Down) e.Handled = true;
        Invalidate(); base.OnKeyDown(e);
    }
    protected override void Dispose(bool disposing)
    {
        if (disposing) { timer.Dispose(); view.Dispose(); }
        base.Dispose(disposing);
    }
}
