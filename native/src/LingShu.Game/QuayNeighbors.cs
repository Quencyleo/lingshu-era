using System.Text.Json.Serialization;
namespace LingShu.Game;

public sealed partial class Valley
{
    public int Bartered;
    public bool PilotSeal;
    [JsonIgnore] public int NextFare => Fare - (PilotSeal ? 1 : 0);
    [JsonIgnore] public bool Bellows => Away && Local == 1 && Bartered == 1;
    [JsonIgnore] public int LowHeat => Bellows ? 22 : 38;
    [JsonIgnore] public int HighHeat => Bellows ? 72 : 62;
    [JsonIgnore] public string Neighbor => Local == 0 ? "汀兰" : "纪衡";

    // The market path advances on the simulation clock. Pausing, loading and changing the
    // display refresh rate must leave both the vendor and the interactive area in sync.
    public (int at, int from, int left, string facing) NeighborRoute()
    {
        int begin = 23, end = Local == 0 ? 27 : 25;
        int walk = (end - begin) * 6, half = walk + 35;
        int phase = Clock % (half * 2);
        bool east = phase < half;
        int t = phase % half, rest = Pos(east ? begin : end, 16);
        if (t < 35) return (rest, rest, 0, "south");
        int inc = east ? 1 : -1, from = rest + (t - 35) / 6 * inc;
        return (from + inc, from, 6 - (t - 35) % 6, east ? "east" : "west");
    }

    public string BarterProblem(int choice)
    {
        if (!Away || choice is not (1 or 2)) return "请在码头交涉";
        if (Bartered > 0) return "本趟已经换过，下次靠港再来";
        return (Local, choice) switch
        {
            (0, 1) when Qty(Item.Herb) < 2 => "需 2 份草药",
            (0, 2) when PilotSeal => "先用掉手上的引航牌",
            (0, 2) when InBaskets < 1 => "船筐需 1 壶酒",
            (1, 1) when FinishedHere => "这趟军炉已经交工",
            (1, 1) when Qty(Item.Wood) < 4 => "需 4 份木材",
            (1, 2) when Qty(Item.Stone) < 6 => "需 6 份石料",
            _ => ""
        };
    }

    void Barter(int choice)
    {
        string reason = BarterProblem(choice);
        if (reason.Length != 0) { Hint(reason); return; }
        string result;
        if (Local == 0 && choice == 1)
        {
            Pack[(int)Item.Herb] -= 2;
            int store = Array.FindIndex(Tiles, c => c.F == Base.Deck && c.B == Block.Store);
            if (store >= 0)
            {
                Tiles[store].Count += 6; Effect(store, "入仓 +6", 1);
                result = "收下草药，把 6 份稻米装进了船仓";
            }
            else { Pack[(int)Item.Rice] += 6; result = "收下草药，交给你 6 份稻米"; }
        }
        else if (Local == 0)
        {
            if (!TakeShipWine(1)) return;
            PilotSeal = true;
            result = "收下 1 壶船酒，送了引航牌。下趟船资省 1 灵石";
        }
        else if (choice == 1)
        {
            Pack[(int)Item.Wood] -= 4;
            result = "拿 4 木搭起风箱，青色锤炼区已拓宽";
        }
        else
        {
            Pack[(int)Item.Stone] -= 6; Pack[(int)Item.Jade]++;
            result = "从 6 份石料里精炼出了 1 灵石";
        }
        Bartered = choice;
        Rep[Local] = Math.Min(100, Rep[Local] + 2);
        Message(Neighbor + result + "。");
    }
}
