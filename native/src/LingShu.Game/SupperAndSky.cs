namespace LingShu.Game;

// Counters outside the seven ordinary backpack slots keep older valley saves readable.
public sealed partial class Valley
{
    public const int AgingCost = 2200, MaxCharge = 120;
    public int Vintage, Banquets, Charge, Intercepts, LastImpact, LastImpactAt = -1;
    public int WindPower() => Away ? 0 : Tiles.Count(t => t.B == Block.Wind) * 2;
    public int PoweredTowers() => Math.Min(WindPower(), Tiles.Count(t => t.B == Block.Dome));
    public bool UnderShield(int cell)
    {
        if (!grid.Has(cell) || Away) return false;
        int count = PoweredTowers();
        if (count >= 3) return true;
        return count > 0 && Find(Block.Dome).Take(count).Any(core => Radius2(cell, core) <= 25);
    }
    public bool Intercept(int cell, int cost)
    {
        if (cost <= 0 || cost > Charge || !UnderShield(cell)) return false;
        Charge -= cost; Intercepts++; LastImpact = Tick; LastImpactAt = cell;
        Effect(cell, "屏障拦截"); return true;
    }
    void DefenseTick()
    {
        if (Tick % 10 == 0)
        {
            int n = PoweredTowers();
            int capacity = Math.Min(MaxCharge, n*40);
            Charge = Math.Min(capacity, Charge + n*3);
        }
        // Once the first mirror is deployed, raids include one orbital strike at dusk.
        if (ArcPieces == 0 || !Raid) return;
        if (Clock == Dark - 60) Message("六秒后归灯上空有陨火。五格内的护盾塔或三塔联网可拦截。");
        if (Clock != Dark) return;
        if (Intercept(Home, 20)) Message("护盾拦下陨火，消耗 20 盾能。");
        else { Lamp = Math.Max(0, Lamp - 8); Effect(Home, "陨火 −8"); Message("陨火击中归灯，灯火损失 8。"); }
    }
    void Supper(Cmd cmd)
    {
        if (cmd.Op == Op.Cook)
        {
            if (!Tiles.Any(t=>t.B==Block.Table)) { Hint("先在地上安放饭桌"); return; }
            if (Pack[0]<3 || Pack[4]<1) { Hint("一份仙膳要三份米、一株草药"); return; }
            Pack[0]-=3; Pack[4]--; Banquets++; Message("米香入药，制成一份灵谷仙膳。"); return;
        }
        var p=People.FirstOrDefault(a=>a.Id==cmd.Who && a.Able);
        if (p==null) { Hint("选择还在谷中且未倒下的门人"); return; }
        if (cmd.Op==Op.Toast)
        {
            if(p.VintageUntil>Tick || p.SoberAt>Tick){Hint("酒力未退，没有消耗第二壶");return;}
            if(Vintage<=0){Hint("手持米酒右键空桶，窖藏后取出");return;}
            Vintage--;p.VintageUntil=Tick+900;p.Hp=Math.Min(100,p.Hp+15);
            Message(p.Name+"饮下窖藏仙酿，90 秒内可挡一次致命伤。");return;
        }
        if(Banquets<=0 || p.Hp>=100){Hint(Banquets<=0?"仙膳已用完":"气血已满，不必浪费");return;}
        Banquets--;
        bool rescue=p.Hp<=30 && p.MealReady<=Tick;
        if(rescue){p.MealReady=Tick+450;p.SafeUntil=Tick+20;}
        p.Hp=Math.Min(100,p.Hp+(rescue?60:22));
        Message(p.Name+(rescue?"仙膳急救 · 额外护身两秒":"吃下仙膳，补充气血"));
    }
}
