namespace LingShu.Game;

public sealed partial class Valley
{
    public const int WineTicks = 80;

    void Stride(int direction)
    {
        if (direction is < 0 or > 3) return;
        var p = People.Find(p => p.Id == 0);
        if (p == null || !p.Able) { Hint("顾长风不在场，先指派其他门人"); return; }
        if (p.Step > 0) { if (Pace == 0) Pace = 1; return; }
        int i = grid.Near(p.At, direction);
        if (!Pass(i) || Away && Tiles[i].F is not (Base.Deck or Base.Floor))
        {
            Hint(Away ? "留在船上或码头，沿跳板走" : "前路不通，试试木门、栈桥或开采");
            return;
        }
        if (Foes.Any(e => e.At == i))
        {
            Focus = i; Hint("前方有敌，驻守时可迎击"); return;
        }
        // A step is a normal guarded assignment. The same terrain, interpolation and
        // simulation cooldown apply to keyboard input and autonomous movement.
        Idle(p);
        Walk(p, i, 0);
        p.Task = Away ? "亲行" : "驻守"; p.Target = p.At;
        if (Pace == 0) Pace = 1;
    }

    void Drink()
    {
        var p = People.Find(p => p.Id == 0);
        if (p == null || !p.Able) { Hint("顾长风需先归队并恢复行动"); return; }
        if (p.Vigor > 0) { Hint("酒劲尚在"); return; }
        if (Pack[(int)Item.Wine] == 0) { Hint("先从酒桶或成品筐取一壶酒"); return; }
        if (p.Hp >= 100 && Foes.Count == 0) { Hint("满血且无来敌，先留着这壶酒"); return; }
        Pack[(int)Item.Wine]--; p.Hp = Math.Min(100, p.Hp + 30); p.Vigor = WineTicks;
        Effect(p.At, "酒意护身", 1);
        Message("顾长风饮下米酒，回血 30，八秒内出剑与护身更强。");
    }
}
