namespace LingShu.Desktop;

sealed partial class View(Action<Cmd> send, Func<int, bool> exists) : IDisposable
{
    readonly Canvas d = new();
    readonly List<(Rectangle rect, Action action)> hits = [];
    Valley world = null!;
    string page = "landing", tip = "", toast = "";
    int mode = 1, chosen = -1, selected = 0, hand = -1, tab, anim, resume, seen = -1, until, drag = -1, bookIndex;
    Atlas? atlas;
    Point mouse = new(-1, -1);
    Block tool;
    public bool IsLanding => page == "landing";
    public void ReturnToTitle() { page = "landing"; Show("存档不可读，未覆盖当前游戏"); }
    public bool Live => page == "" && world?.Event == null && world?.Victory == 0;
    public Action? Exit;
    public void Move(int x, int y, bool pressed = false)
    {
        mouse = new(x, y);
        if (roofs && roofBox.Contains(mouse)) { drag = -1; return; }
        if (pressed && Live && tool is Block.Wall or Block.Floor or Block.Deck or Block.Harvest or Block.Bridge or Block.Remove or Block.AutoRoof or Block.Roof or Block.Skylight)
        {
            int i = CellAt(x, y); if (i >= 0 && i != drag)
            {
                if (drag >= 0 && Dist(drag, i) > 1)
                {
                    int a = drag % W, b = drag / W;
                    while (a != i % W || b != i / W)
                    {
                        if (Math.Abs(a - i % W) > Math.Abs(b - i / W)) a += Math.Sign(i % W - a); else b += Math.Sign(i / W - b);
                        send(new(Op.Place, (int)tool, Pos(a, b)));
                    }
                }
                else send(new(Op.Place, (int)tool, i));
                drag = i;
            }
        }
    }
    public void Click(bool right)
    {
        if (!right)
        {
            for (int i = hits.Count - 1; i >= 0; i--) if (hits[i].rect.Contains(mouse)) { hits[i].action(); return; }
        }
        if (!Live) return;
        if (right && hand < 0 && world.Away && neighborHit.Contains(mouse)) { MeetNeighbor(); return; }
        if (roofs && roofBox.Contains(mouse)) return;
        int u = CellAt(mouse.X, mouse.Y);
        if (u < 0) { if (right) Clear(); return; }
        if (!right)
        {
            var p = world.People.FirstOrDefault(p => p.At == u && p.Trip == 0);
            if (p != null) { selected = p.Id; Clear(); }
            else if (hand >= 0 || tool != Block.None) Show("右键放置或使用 · Esc 取消");
            return;
        }
        if (helm >= 0) { Moor(u); return; }
        drag = u;
        if (tool != Block.None) send(new(Op.Place, (int)tool, u, selected));
        else send(new(Op.Touch, hand, u, selected));
    }
    void Clear() { hand = -1; tool = Block.None; drag = -1; helm = -1; hull = []; }
    void Select(int id)
    {
        selected = id; Clear(); var p = world.People.Find(p => p.Id == id);
        if (p != null && (X(p.At) < 40 || X(p.At) > Edge - 40 || Y(p.At) < Top + 40 || Y(p.At) > Bottom - 40)) { cx = p.At % W; cy = p.At / W; Pan(0, 0); }
    }
    void Open(string key)
    {
        if (page == "") { resume = world.Pace; send(new(Op.Speed, 0)); }
        page = key; bookIndex = 0; Clear();
    }
    void Close() { page = ""; send(new(Op.Speed, resume)); }
    void Show(string message) { toast = message; until = anim + 3100; }
    void ChoosePlace(bool ship = false)
    {
        if (chosen < 0 || atlas == null) return;
        send(new(ship ? Op.Flotilla : Op.Fresh, atlas.Seed, chosen, mode));
        page = ""; roofs = false; Clear(); tab = 0; selected = 0; baked = -1; cx = 21; cy = 15; tile = 46;
        if (ship) DockView();
    }
    void Load(int slot)
    {
        if (!exists(slot)) { Show("还没有该存档"); return; }
        send(new(Op.Load, slot)); page = ""; roofs = false; Clear(); tab = 0; selected = 0; baked = -1;
        cx = 21; cy = 14; tile = 46;
    }
    public void Key(Keys key)
    {
        if (page == "study") { StudyKey(key); return; }
        if (page != "")
        {
            if (page == "neighbor" && key is Keys.D1 or Keys.D2) { PickOffer(key == Keys.D1 ? 1 : 2); return; }
            if (IsLanding && ChartKey(key)) return;
            if (key == Keys.Escape && page != "landing") Close();
            else if (key == Keys.Enter && page == "landing") ChoosePlace();
            else if (key == Keys.F9) Load(1);
            return;
        }
        if (!Live) return;
        if (key == Keys.Escape) { if (tool != Block.None || hand >= 0 || helm >= 0) Clear(); else if (roofs) ToggleRoof(); else Open("menu"); return; }
        switch (key)
        {
            case Keys.Left: case Keys.Right: case Keys.Up: case Keys.Down:
                if (world.People.Find(p => p.Id == 0 && p.Able) is { } lead)
                {
                    Select(lead.Id);
                    if (X(lead.At) < 2 * tile || X(lead.At) > Edge - 2 * tile ||
                        Y(lead.At) < Top + 2 * tile || Y(lead.At) > Bottom - 2 * tile)
                    { cx = lead.At % W; cy = lead.At / W; Pan(0, 0); }
                }
                send(new(Op.Stride, key switch { Keys.Left => 0, Keys.Right => 1, Keys.Up => 2, _ => 3 }));
                break;
            case Keys.H: if (!world.Away) send(new(Op.Drink)); break;
            case Keys.J: if (!world.Away) send(new(Op.Cut)); break;
            case Keys.K: if (!world.Away) send(new(Op.Ward)); break;
            case Keys.Z: WatchFront(); break;
            case Keys.E: if (world.Away) Commission(); break;
            case Keys.T: MeetNeighbor(); break;
            case Keys.G: OpenPassage(); break;
            case Keys.F: if (!world.Away) SelectShip(); else OpenPassage(); break;
            case Keys.V: if (!world.Away) Inspect(); break;
            case Keys.F1: Open("help"); break;
            case Keys.F5: send(new(Op.Save, 1)); break;
            case Keys.F9: Open("read"); break;
            case Keys.Space: send(new(Op.Speed, world.Pace == 0 ? 1 : 0)); break;
            case Keys.D1: send(new(Op.Speed, 1)); break;
            case Keys.D2: send(new(Op.Speed, 2)); break;
            case Keys.D4: send(new(Op.Speed, 4)); break;
            case Keys.W: Pan(0, -1); break;
            case Keys.S: Pan(0, 1); break;
            case Keys.A: Pan(-1, 0); break;
            case Keys.D: Pan(1, 0); break;
            case Keys.B: tab = 0; Clear(); break;
            case Keys.M: if (world.Away) OpenPassage(); else Open("trade"); break;
            case Keys.R: if (!world.Away) ToggleRoof(); break;
            case Keys.Home: cx = 21; cy = 15; break;
        }
    }
    bool Hot(int x, int y, int w, int h, Action run, string hint = "")
    {
        var rect = new Rectangle(x, y, w, h);
        hits.Add((rect, run));
        if (!rect.Contains(mouse)) return false;
        if (hint != "") tip = hint; return true;
    }
    void Button(int x, int y, int w, int h, string label, Action run, bool on = false, string hint = "", int px = 16)
    {
        bool hot = Hot(x, y, w, h, run, hint);
        d.Fill(x, y, w, h, on ? (hot ? C(0xffdf9d) : Gold) : hot ? C(0x375552) : Ledge);
        d.Frame(x, y, w, h, on ? C(0xffedba) : hot ? Gold : Line);
        d.Text(label, x, y - 1, w, h, px, on ? Black : hot ? Gold : White, 1, true);
    }
    public void Draw(Graphics g, Valley v, int time, string? error = null)
    {
        world = v; anim = time;
        if (wasAway != v.Away)
        {
            wasAway = v.Away; Clear(); roofs = false; tab = 0; baked = -1;
            if (!v.Away && page is "neighbor" or "passage") page = "";
            cx = 21; cy = v.Away ? 12 : 14; tile = 46;
        }
        d.Begin(g); g.Clear(Black); hits.Clear(); tip = "";
        if (hand >= 0 && v.Pack[hand] <= 0) hand = -1;
        if (!v.People.Any(p => p.Id == selected) && v.People.Count > 0) selected = v.People[0].Id;
        if (seen != v.Notice) { if (seen != -1) Show(v.Note); seen = v.Notice; }
        if (page == "study") { Study(); return; }
        if (page == "landing") { Landing(); }
        else
        {
            CheckBrew(); Map(); Header(); Side(); Bar();
            if (v.Event != null || v.Victory != 0 || page != "")
            {
                hits.Clear(); tip = ""; d.Fill(0, 0, Width, Height, C(0x071218, 165));
                if (page != "") Modal();
                else if (v.Victory != 0) End(); else Story(v.Event!);
            }
        }
        if (error != null) { d.Fill(0, 0, Width, 60, Black); d.Text("模拟中断 · 详见诊断日志  " + error, 20, 0, 1400, 60, 16, Red); }
        else if (tip != "")
        {
            int w = Math.Clamp(tip.Length * 16 + 24, 120, 900);
            int x = Math.Clamp(mouse.X - w / 2, 6, Width - w - 6), y = mouse.Y > 170 ? mouse.Y - 56 : mouse.Y + 45;
            d.Fill(x, y, w, 37, Black); d.Frame(x, y, w, 37, Gold); d.Text(tip, x, y, w, 37, 15, White, 1);
        }
        else if (anim < until && toast.Length > 0)
        {
            int w = Math.Clamp(toast.Length * 16 + 45, 150, 820);
            d.Fill(Edge / 2 - w / 2, Top + 12, w, 34, C(0x0c1e26, 235)); d.Text(toast, Edge / 2 - w / 2, Top + 12, w, 34, 15, Gold, 1);
        }
        if (Live && hand >= 0 && CellAt(mouse.X, mouse.Y) >= 0)
        {
            int x = mouse.X + (mouse.X > Edge - 59 ? -42 : 42);
            int y = mouse.Y + (mouse.Y > Bottom - 55 ? -35 : 35);
            d.Oval(x - 17, y - 17, 34, 34, C(0x10171a, 220));
            ItemPic(hand, x, y + 14, 28);
        }
    }
    public void Dispose() { InvalidateStudy(); d.Dispose(); terrain?.Dispose(); planet?.Dispose(); globe.Dispose(); }
}
