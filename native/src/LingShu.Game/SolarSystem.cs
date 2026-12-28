#if NETSTANDARD2_1
using Newtonsoft.Json;
using JsonInclude = Newtonsoft.Json.JsonPropertyAttribute;
#else
using System.Text.Json.Serialization;
#endif

namespace LingShu.Game;

public sealed record Station(string Name, int Parent, int Mirrors, int Cost, int Travel, string Work, string Yield, int Supplies = 0);

// Ordered by construction dependency. Slot 0 is Earth. The Sun is an energy source, not a settlement.
public sealed record SolarNetwork
{
    public const int Period = 200, Hold = 3, All = (1 << 9) - 1;
    public static readonly Station[] Nodes = [
        new("地球",0,0,0,0,"归灯谷 · 母港","稻米可制成远航补给"),
        new("月球",0,0,2,30,"极区采冰站","每期 +2 补给",2),
        new("金星",1,1,3,42,"云层浮空农场","每期 +1 补给、2 稻米",1),
        new("水星",2,2,3,51,"晨昏线冶炼场","每期 +3 石料"),
        new("火星",1,1,3,45,"峡谷船坞","外圈船队航时缩短三成"),
        new("木星",4,4,4,64,"辐射带外侧燃料站","每期 +2 灵石"),
        new("土星",5,6,4,74,"环带采冰站","每期 +2 补给",2),
        new("天王星",6,8,5,86,"磁层中继站","每期 +1 补给、1 石料",1),
        new("海王星",7,10,5,96,"外缘哨站","稳定太阳系最远端航线")
    ];
    public int Bases = 1, Broken, Supply = 10, PeriodTick, Cycles, Guard, Threat, Target, Remaining, Streak;
    public bool Crowned;
    public bool Own(int i) => (Bases & (1 << i)) != 0;
    public bool Cut(int i) => (Broken & (1 << i)) != 0;
    public bool Linked(int i) => i == 0 || Own(i) && !Cut(i) && Linked(Nodes[i].Parent);
    [JsonIgnore] public int Active => Enumerable.Range(1, 8).Count(Linked);
    [JsonIgnore] public int Income => Enumerable.Range(1, 8).Where(Linked).Sum(i => Nodes[i].Supplies);
    [JsonIgnore] public int Due => (Period - PeriodTick + 9) / 10;
    public int Duration(int i) => i >= 5 && Linked(4) ? Nodes[i].Travel * 7 / 10 : Nodes[i].Travel;
    public string Status(int i) => i == 0 ? "母港" : Target == i ? "航行中" : Cut(i) ? "待修复" : Linked(i) ? "运转中" : Own(i) ? "上游中断" : "未接入";
    public bool Valid() => Bases is >= 1 and <= All && Own(0) && (Broken & ~Bases) == 0 && !Cut(0) &&
        Threat is >= 0 and < 9 && Guard is >= 0 and < 9 && Target is >= 0 and < 9 &&
        Remaining is >= 0 and <= 100 && (Target == 0) == (Remaining == 0) && Supply is >= 0 and <= 50 &&
        Streak is >= 0 and <= Hold && PeriodTick is >= 0 and < Period && Cycles >= 0;
}

public sealed partial class Valley
{
    public SolarNetwork Network = new();
    [JsonIgnore] public bool Solar => Seed == Atlas.EarthSeed;
    public bool HasDock()
    {
        foreach (int i in Find(Block.Helm))
        {
            var deck = Hull(i);
            if (deck.Count >= 8 && deck.Count(t => Tiles[t].B == Block.Motor) >= 2) return true;
        }
        return false;
    }

    public string FlightIssue(int i, bool treaty)
    {
        var n = Network;
        if (!Solar || Away || i is < 1 or > 8) return "仅可从地球母港派遣";
        var node = SolarNetwork.Nodes[i];
        if (n.Target != 0) return "请等当前船队抵达";
        if (n.Own(i) && !n.Cut(i)) return n.Linked(i) ? "已接入母港" : "请先修复上游中继";
        if (!n.Linked(node.Parent)) return "需先接通" + SolarNetwork.Nodes[node.Parent].Name;
        if (Foes.Count > 0) return "请先守住母港";
        if (ArcPieces < node.Mirrors) return $"需建成 {node.Mirrors} 段日冕阵";
        if (!HasDock()) return "需飞舟作船坞：8 舟板、1 舵、2 灵机";
        if (n.Cut(i)) return Pack[2] < 1 ? "修复需要 1 石料" : "";
        if (n.Supply < 1) return "补给不足，请在母港装粮";
        if (treaty) return Pack[5] >= 1 && Pack[6] >= 4 ? "" : "背包需要 1 壶米酒和 4 铜钱";
        return Pack[2] >= node.Cost && Pack[3] > 0 ? "" : "石料或灵石不足";
    }

    void SolarOrder(Cmd c)
    {
        if (!Solar || Away) return;
        int i = c.Arg;
        var n = Network;
        if (c.Op == Op.Provision)
        {
            if (Pack[0] < 3 || n.Supply > 41) { Hint("需 3 米和 9 份空余舱容"); return; }
            Pack[0] -= 3; n.Supply += 9; Hint("地球装船 · 3 米换 9 补给"); return;
        }
        if (i is < 1 or > 8) return;
        string body = SolarNetwork.Nodes[i].Name;
        if (c.Op == Op.Escort)
        {
            if (!n.Linked(i)) { Hint("只能护航已接通的据点"); return; }
            n.Guard = i; Hint("护航队驻守" + body); return;
        }
        bool treaty = c.Tile == 1;
        string problem = FlightIssue(i, treaty);
        if (problem != "") { Hint(problem); return; }
        bool repair = n.Cut(i);
        if (repair) Pack[2]--;
        else
        {
            if (treaty) { Pack[5]--; Pack[6] -= 4; }
            else { Pack[2] -= SolarNetwork.Nodes[i].Cost; Pack[3]--; }
            n.Supply--;
        }
        n.Target = i; n.Remaining = repair ? 20 : n.Duration(i);
        Message($"{(repair ? "抢修队" : treaty ? "签约商队" : "建港船队")}前往{body}。");
    }

    void NetworkTick()
    {
        var n = Network;
        if (!Solar || n.Target == 0 && n.Bases == 1) return;
        if (n.Target > 0 && --n.Remaining == 0)
        {
            int i = n.Target;
            n.Target = 0; n.Bases |= 1 << i; n.Broken &= ~(1 << i);
            Message(SolarNetwork.Nodes[i].Name + "据点建成，" + (n.Linked(i) ? "航线畅通。" : "仍需修复上游。"));
        }
        if (++n.PeriodTick < SolarNetwork.Period) return;
        n.PeriodTick = 0; n.Cycles++;
        if (n.Threat > 0 && n.Threat != n.Guard && n.Linked(n.Threat))
        {
            n.Broken |= 1 << n.Threat;
            Message("劫掠使" + SolarNetwork.Nodes[n.Threat].Name + "断航，请派抢修队。");
        }
        int balance = n.Supply + n.Income - n.Active;
        if (balance < 0)
        {
            int stop = Enumerable.Range(1, 8).LastOrDefault(n.Linked);
            if (stop != 0) { n.Broken |= 1 << stop; Message("补给不足，" + SolarNetwork.Nodes[stop].Name + "停航。"); }
        }
        n.Supply = Math.Clamp(balance, 0, 50);
        if (n.Linked(2)) Pack[0] += 2;
        if (n.Linked(3)) Pack[2] += 3;
        if (n.Linked(5)) Pack[3] += 2;
        if (n.Linked(7)) Pack[2]++;
        var open = Enumerable.Range(1, 8).Where(n.Linked).ToArray();
        n.Threat = open.Length < 2 ? 0 : open[(n.Cycles * 5 + 1) % open.Length];
        if (n.Threat != 0) Hint($"下期有袭扰 · {SolarNetwork.Nodes[n.Threat].Name}需要护航");
        if (n.Crowned) return;
        n.Streak = n.Active == 8 && ArcPieces == ArcLimit && Lamp > 0 && Foes.Count == 0 ? n.Streak + 1 : 0;
        if (n.Streak >= SolarNetwork.Hold)
        {
            n.Crowned = true; Victory = 3;
            Message("日冕合拢，八条航线已连续运转三期。");
        }
    }
}
