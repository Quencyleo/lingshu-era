namespace LingShu.Game;

public sealed record Merchant
{
    public int Country, At, Prev = -1, Step, Goal = -1, Load;
    public string Task = "进谷";
}
public sealed partial class Valley
{
    public int Contract = -1, VisitDay;
    public Merchant? Trader;
    public int Gate(int country) => country == 2 ? Pos(W - 1, 15) : Pos(0, 15);
    public string ContractHint(int n) => n switch
    {
        0 => "每壶按行价付钱，最多收 3 壶",
        1 => "每壶换 1 灵石与 2 石料，最多 3 壶",
        _ => "交 2 壶换当夜和平，已入夜则换明夜"
    };
    void Sign(int country)
    {
        if (Trader != null) { Hint("这趟商队已经在路上，等它离谷再换约"); return; }
        if (country < 0 || country >= 3) return;
        Contract = country == Contract ? -1 : country;
        Message(Contract < 0 ? "已暂停上门收酒。" : Atlas.States[country] + "接下酒契，日间会来成品筐取酒。");
    }
    void Caravan()
    {
        if (Trader == null)
        {
            if (Contract < 0 || Day == VisitDay || Clock > Dark - 60 || Clock % 10 != 0) return;
            if (!Tiles.Any(c => c.B == Block.Basket && c.Count >= (Contract == 2 ? 2 : 1))) return;
            Trader = new() { Country = Contract, At = Gate(Contract) };
            Message(Atlas.States[Contract] + "商队从" + (Contract == 2 ? "东" : "西") + "道入谷。");
        }
        Merchant m = Trader;
        if (m.Step > 0) { m.Step--; return; }
        int gate = Gate(m.Country);
        if (m.Load == 0 && Clock < DayTicks - 50)
        {
            int min = m.Country == 2 ? 2 : 1;
            m.Goal = Find(Block.Basket).Where(i => Tiles[i].Count >= min && grid.Next(m.At, i, Pass) >= 0)
                .OrderBy(i => Dist(i, m.At)).FirstOrDefault(-1);
            if (m.Goal < 0) { m.Task = "等货 / 查路"; m.Step = 9; m.Prev = m.At; return; }
            m.Task = "上门收酒";
            if (m.At == m.Goal)
            {
                ref var basket = ref Tiles[m.At];
                m.Load = Math.Min(m.Country == 2 ? 2 : 3, basket.Count); basket.Count -= m.Load;
                switch (m.Country)
                {
                    case 0:
                        int pay = Price * m.Load; Pack[6] += pay; Message($"商队在筐里取走 {m.Load} 酒，付 {pay} 钱。"); break;
                    case 1:
                        Pack[3] += m.Load; Pack[2] += m.Load * 2; Message($"商队换走 {m.Load} 酒，留下灵石与石料。"); break;
                    case 2:
                        Tribute = Clock < Dark && Tribute != Day ? Day : Day + 1;
                        Message($"使者带走两壶酒，第 {Tribute} 夜停战。"); break;
                }
                Sales += m.Load; VisitDay = Day; Rep[m.Country] = Math.Min(100, Rep[m.Country] + 5 * m.Load);
                Effect(m.At, "交货 " + m.Load); m.Task = "返程"; m.Step = 9; m.Prev = m.At; return;
            }
        }
        else
        {
            m.Goal = gate; m.Task = "返程";
            if (m.At == gate) { Trader = null; return; }
        }
        int next = grid.Next(m.At, m.Goal, Pass);
        if (next < 0) { m.Task = "道路不通"; m.Step = 9; return; }
        m.Prev = m.At; m.At = next; m.Step = 4;
    }
}
