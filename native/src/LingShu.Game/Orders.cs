namespace LingShu.Game;

public sealed partial class Valley
{
    public bool Afford(Block b)
    {
        if (b == Block.Bot && Cores > 0) return true;
        Plan p = Book.Plans[b];
        return Pack[1] >= p.Wood && Pack[2] >= p.Stone && Pack[3] >= p.Jade && Pack[6] >= p.Coin && (b != Block.Heal || Pack[4] >= 1);
    }
    void Pay(Block b)
    {
        if (b == Block.Bot && Cores > 0) { Cores--; return; }
        Plan p = Book.Plans[b]; Pack[1] -= p.Wood; Pack[2] -= p.Stone; Pack[3] -= p.Jade; Pack[6] -= p.Coin;
    }
    public void Apply(Cmd c)
    {
        if (c.Op == Op.Speed) { Pace = c.Arg is 1 or 2 or 4 ? c.Arg : 0; return; }
        if (Victory != 0) { if (c.Op == Op.Continue && Victory > 0) { Endless = true; Victory = 0; Pace = 1; } return; }
        if (Event != null)
        {
            if (c.Op == Op.Decide && c.Arg >= 0 && c.Arg < Event.Options.Length) Decide(c.Arg);
            return;
        }
        if (Away) { PortCommand(c); return; }
        if (c.Op is Op.Cook or Op.Eat or Op.Toast) { Supper(c); return; }
        if (c.Op == Op.Dose) { Dose(c.Who); return; }
        if (c.Op == Op.ReserveWine)
        {
            if (EmergencyWine)
            {
                EmergencyWine = false; Pack[(int)Item.Wine]++;
                Hint("取回护命酒。"); return;
            }
            if (Pack[(int)Item.Wine] < 1) { Hint("先收一壶米酒。"); return; }
            Pack[(int)Item.Wine]--; EmergencyWine = true;
            Message("留下一壶护命酒。下一位遭遇致命一击的门人会被救下。");
            return;
        }
        if (c.Op == Op.Sail) { Sail(c.Tile, c.Arg); return; }
        if (c.Op is Op.Outpost or Op.Escort or Op.Provision) { SolarOrder(c); return; }
        if (c.Op == Op.RaiseArc) { RaiseArc(); return; }
        var p = People.FirstOrDefault(x => x.Id == c.Who);
        if (c.Op == Op.Trade) { if (c.Arg >= 6) Sign(c.Arg - 6); else Trade(c.Arg); return; }
        if (c.Op == Op.Cancel) { Focus = -1; return; }
        if (c.Op == Op.Focus && p != null && p.Able)
        {
            p.Task = "待命"; p.Guard = 0; p.Target = -1; p.Work = 0; Hint(p.Name + "恢复自主行动"); return;
        }
        if (!grid.Has(c.Tile)) return;
        if (c.Op == Op.Moor) { Moor(c.Arg, c.Tile); return; }
        if (c.Op == Op.Place && Enum.IsDefined((Block)c.Arg)) Place((Block)c.Arg, c.Tile);
        if (c.Op == Op.Touch) Touch(c.Tile, c.Arg, p);
    }
    public bool Buildable(int i, Block b)
    {
        if (Away || !grid.Has(i)) return false;
        Cell t = Tiles[i];
        if (b.IsRoofOrder()) return Rooms[i] >= 0 && t.T is not (Terrain.Water or Terrain.Tree) && !t.B.Relic();
        if (b == Block.Harvest) return t.T is Terrain.Tree or Terrain.Herb or Terrain.Ore or Terrain.Rock;
        if (b == Block.Remove) return (t.B != Block.None && t.B != Block.Lamp && !t.B.Relic()) || t.F != Base.Earth;
        if (b is Block.Lightning or Block.Heal or Block.Fix) return true;
        if (b == Block.Bridge) return t.T == Terrain.Water && t.B == Block.None;
        if (t.T != Terrain.Grass || t.B == Block.Lamp || t.B.Relic()) return false;
        if (b == Block.Bot) return Pass(i) && Bots.Count < 16;
        if (b.Paving() || b == Block.Deck) return t.F == Base.Earth && !t.B.Boundary() && (b.Paving() || t.B == Block.None);
        if (b.IsDoor() && t.B.IsWall()) return true;
        if (b.IsWall() && (People.Any(x => x.At == i) || Bots.Any(x => x.At == i) || Foes.Any(x => x.At == i) || Trader?.At == i || i == Gate(0) || i == Gate(2))) return false;
        if (b is Block.Motor or Block.Helm) return t.F == Base.Deck && t.B == Block.None;
        if (t.F == Base.Deck) return t.B == Block.None && b is Block.Wall or Block.Door or Block.Bed or Block.Table or Block.Keg or Block.Basket or Block.Store or Block.Tower or Block.Altar;
        return t.B == Block.None && b != Block.None && !b.Relic() && b != Block.Lamp && t.F != Base.Deck;
    }
    void Place(Block b, int i)
    {
        ref Cell c = ref Tiles[i];
        if (!Buildable(i, b)) { Hint(b is Block.Helm or Block.Motor ? "先在空地铺舟板" : "这里不能放置，请检查地形和占用"); return; }
        if (!Afford(b)) { Hint("材料不够 · " + Book.Plans[b].Name); return; }
        if (b.IsRoofOrder())
        {
            var wish = b switch { Block.Roof => Ceiling.Covered, Block.Panel => Ceiling.Panel, Block.Skylight => Ceiling.Open, _ => Ceiling.Auto };
            if (c.Roof == wish) return;
            c.Roof = wish; Rebuild();
            Hint((wish is Ceiling.Covered or Ceiling.Panel) && !Supported[i] ? "已标记，四格内需要墙、门或山岩支撑" : Covered[i] ? "此格有顶" : "此格露天"); return;
        }
        if (b == Block.Harvest) { c.Mark = true; Hint("已标记开采 · 门人将自行前往"); return; }
        if (b == Block.Heal)
        {
            var p = People.Where(x => x.Trip == 0 && Dist(x.At, i) <= 2 && x.Hp < 100).MinBy(x => x.Hp);
            if (p == null) { Hint("两格内没有伤员"); return; }
            Pack[4]--; p.Hp = Math.Min(100, p.Hp + 50); p.Down = 0; p.Task = "待命"; Effect(p.At, "回春", 1);
            Message(p.Name + "获救，恢复了行动。"); return;
        }
        if (b == Block.Lightning)
        {
            var list = Foes.Where(x => Radius2(x.At, i) <= 5).ToList();
            if (list.Count == 0) { Hint("落点附近没有敌军"); return; }
            Pay(b); foreach (var e in list) { e.Hp -= 46; Effect(e.At, "−46", 2, i); }
            Reap(); return;
        }
        if (b == Block.Fix)
        {
            if (Lamp == 100) { Hint("灯火完好"); return; }
            Pay(b); Lamp = Math.Min(100, Lamp + 30); Effect(Home, "修复"); return;
        }
        if (b == Block.Remove)
        {
            if (c.B == Block.Bridge && (People.Any(p => p.At == i) || Bots.Any(p => p.At == i) || Foes.Any(p => p.At == i) || Trader?.At == i))
            {
                Hint("桥上有人"); return;
            }
            if (c.B == Block.None) { Pack[c.F is Base.Paver or Base.Plate ? 2 : 1]++; c.F = Base.Earth; }
            else
            {
                if (c.B.Station()) EmptyStation(ref c);
                if (c.B == Block.Store) Pack[0] += c.Count;
                if (c.B == Block.Keg && c.Aging)
                {
                    if (c.Work > 0) Pack[5]++; else Vintage += c.Count;
                    c.Aging = false;
                }
                else
                {
                    if (c.B is Block.Keg or Block.Basket) Pack[5] += c.Count;
                    if (c.B == Block.Keg && c.Work > 0) Pack[0] += 2;
                }
                if (c.B == Block.Farm) Pack[0] += c.Count;
                var plan = Book.Plans[c.B]; Pack[1] += (plan.Wood + 1) / 2; Pack[2] += (plan.Stone + (c.B == Block.SteelWall ? 1 : 0)) / 2;
                c.B = Block.None; c.Count = c.Work = c.Damage = 0;
            }
        }
        else
        {
            Pay(b);
            switch (b)
            {
                case Block.Bot: Bots.Add(new() { At = i }); Message("机关人已启动，给原料仓放些米。"); return;
                case Block.Floor: c.F = Base.Floor; break;
                case Block.Paver:
                case Block.Plate:
                    c.F = b == Block.Paver ? Base.Paver : Base.Plate;
                    if (c.Roof == Ceiling.Auto) c.Roof = Ceiling.Open;
                    break;
                case Block.Deck: c.F = Base.Deck; break;
                default: c.B = b; break;
            }
        }
        var old = Rooms;
        Rebuild();
        if (old[i] == 0 && b.Boundary() && Rooms.Count(r => r > 0) > old.Count(r => r > 0)) Message("房间已合拢 · 按 R 检查屋顶覆盖。");
        Effect(i, b == Block.Remove ? "拆" : Book.Plans[b].Name);
    }
    void Touch(int i, int item, Person? p)
    {
        ref Cell c = ref Tiles[i];
        if (c.B.Station()) { UseStation(i, item); return; }
        if (item >= 0)
        {
            if (item > 6 || Pack[item] < 1) { Hint("背包中已无此物"); return; }
            if (c.B == Block.Keg && item == (int)Item.Wine)
            {
                if (c.Work != 0 || c.Count != 0) { Hint("空桶才能窖藏"); return; }
                Pack[5]--; c.Aging = true; c.Work = 1;
                Effect(i, "封坛"); Hint("窖藏仙酿 · 室内满铺地板需 55 秒，熟后空手自取"); return;
            }
            if (c.B == Block.Keg && item == 0)
            {
                if (c.Work != 0 || c.Count != 0) { Hint("桶未空，等酒熟后空手取酒"); return; }
                if (Pack[0] < 2) { Hint("一桶需要 2 份稻米"); return; }
                Pack[0] -= 2; c.Work = 1; Effect(i, "投米 −2"); Hint("发酵开始 · 酒熟后空手右键取酒"); return;
            }
            if (c.B == Block.Basket && item == (int)Item.Wine)
            {
                Pack[item]--; c.Count++; Effect(i, "装酒 +1"); Hint("成品筐内有 " + c.Count + " 壶米酒"); return;
            }
            if (c.B == Block.Store && item == 0)
            {
                int n = Math.Min(Pack[0], 6); c.Count += n; Pack[0] -= n; Effect(i, "存米 +" + n); Hint("原料仓现存 " + c.Count + " 份米"); return;
            }
            if (item == 4) { Place(Block.Heal, i); return; }
            if (item == 1 && i == Home) { Place(Block.Fix, i); return; }
            var friend = People.FirstOrDefault(a => a.At == i && a.Able);
            if (item == 5 && friend != null)
            {
                Pack[5]--; Bond(friend, 14, "掌门与我同饮"); Effect(i, "信赖 +14"); return;
            }
            Hint("稻米可入酒桶或原料仓 · 右键空手操作请先按 Esc"); return;
        }
        if (c.B == Block.Store) { Pack[0] += c.Count; Effect(i, "米 +" + c.Count); c.Count = 0; return; }
        if (c.B == Block.Keg && c.Aging)
        {
            if (c.Count == 0) { Hint("尚在窖藏"); return; }
            Vintage++; c.Count = 0; c.Aging = false; Message("收得窖藏仙酿，去宗务里的膳房给门人饮用。"); return;
        }
        if (c.B is Block.Keg or Block.Basket)
        {
            if (c.Count > 0) { Pack[5] += c.Count; Message("收下米酒 ×" + c.Count + "，可向邻国出售。"); Effect(i, "酒 +" + c.Count); c.Count = 0; }
            else Hint(c.B == Block.Basket ? "成品筐尚空 · 机关人会送酒来" : c.Work > 0 ? "酒还在发酵" : "左键选背包稻米，再右键点酒桶");
            return;
        }
        if (c.B == Block.Helm) { Launch(i); return; }
        if (c.T == Terrain.Water && c.B != Block.Bridge) { Hint("河上可以铺栈桥"); return; }
        if (c.B == Block.Farm) { if (c.Count > 0) Collect(i); else Hint(Covered[i] ? "稻田上方有顶，按 R 留空" : "稻米还没成熟"); return; }
        if (Foes.Any(e => e.At == i)) { Focus = i; Hint("全员集火此处"); return; }
        if (p == null || !p.Able) { Hint("请选可行动的门人"); return; }
        if (p.Trust < 25) { p.Task = "散心"; Hint(p.Name + "信赖太低，拒绝听令。试着赠酒。"); return; }
        if (c.B.Relic() && c.Count > 0) { Hint("此地已探尽"); return; }
        if (c.B.Relic() && People.Count(a => a.Able) < 2) { Hint("至少留一人守灯"); return; }
        int range = Pass(i) ? 0 : 1;
        if (grid.Next(p.At, i, Pass, range) < 0) { Hint("无法到达 · 留出门或架桥"); return; }
        p.Target = i; p.Work = 0; p.Guard = 0;
        if (c.B.Relic()) p.Task = "探秘";
        else if (c.B == Block.Altar) p.Task = "修行";
        else if (Buildable(i, Block.Harvest)) p.Task = "开采";
        else if (c.B == Block.Bed) p.Task = "休养";
        else if (Pass(i)) p.Task = "驻守";
        else { p.Target = -1; Hint("无法驻守"); return; }
        Hint(p.Name + " · " + p.Task + "，点「自主」可取消"); Effect(i, p.Task);
    }
    void Launch(int from)
    {
        var deck = Hull(from);
        int motors = deck.Count(i => Tiles[i].B == Block.Motor);
        if (deck.Count < 8 || motors < 2 || Pack[3] < 4) { Hint($"归舟还需：连通舟板 {deck.Count}/8 · 灵机 {motors}/2 · 灵石 {Pack[3]}/4"); return; }
        Event = new("归舟将行", "风满舟帆。消耗四枚灵石，带所有门人飞离这片山谷，达成远航结局？", 0, ["启航，带上所有人", "尚有未了之事"]);
    }
}
