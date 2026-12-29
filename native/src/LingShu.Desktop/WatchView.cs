namespace LingShu.Desktop;

sealed partial class View
{
    Hostile? UrgentThreat() => world.Foes.MinBy(e => e.Windup > 0 ? e.Windup : 100 + Dist(e.At, Home));
    void WatchFront()
    {
        if (world.Away) return;
        var e = UrgentThreat();
        int at = e?.At ?? world.Front;
        if (e != null && world.People.Find(p => p.Id == 0 && p.Able) is { } hero && Dist(hero.At, at) < 9)
            at = Pos((at % W + hero.At % W) / 2, (at / W + hero.At / W) / 2);
        cx = at % W; cy = at / W; Pan(0, 0);
    }

    void WatchPanel()
    {
        var v = world;
        var e = UrgentThreat()!;
        bool urgent = e.Windup > 0;
        string clock = urgent ? $"{ThreatName(e.Type)}    {e.Windup / 10d:0.0} 秒" : $"山道守备    {v.Foes.Count} 敌";
        d.Text(clock, 1108, 93, 198, 30, 19, urgent ? Red : Gold, 0, true);
        Button(1314, 95, 98, 28, "Z   定位", WatchFront, urgent, "定位最近出招的敌人", 15);
        if (v.People.Find(a => a.Id == 0 && a.Able) is not { } hero)
        {
            d.Para("顾长风无法参战。守备栏可用回春救人，或用落雷救急。", 1111, 134, 304, 66, 16, White); return;
        }
        bool canHit = hero.CutWait == 0 && v.CutTarget(hero) != null;
        string hint = urgent ? e.Windup > ParryTicks ? "先走出红格，护阵只持续 1.2 秒" : "方向键离开红格，或立即护阵" :
            hero.Task == "驻守" ? "停步驻守，点右侧自主恢复迎敌" : "自动迎敌中，方向键可亲自走位";
        d.Text(hint, 1109, 125, 309, 29, 16, White);
        string slash = hero.CutWait > 0 ? $"J   {hero.CutWait / 10d:0.0} 秒" : $"J 截击 {Reach(hero)} 格";
        string shield = hero.Parry > 0 ? $"护阵 {hero.Parry / 10d:0.0}" : hero.WardWait > 0 ? $"K   {hero.WardWait / 10d:0.0} 秒" : "K  护阵";
        Button(1109, 157, 147, 36, slash, () => Key(Keys.J), canHit, "优先打断蓄力，持续自动迎敌。二境截击可达 4 格", 15);
        Button(1266, 157, 147, 36, shield, () => Key(Keys.K), hero.Parry > 0 || hero.WardWait == 0 && urgent && e.Windup <= ParryTicks,
            "1.2 秒内格挡自身或相邻一格的一次攻击，反击并刷新截击", 15);
        if (hero.CutWait > 0) d.Bar(1109, 194, 147, 4, CutDelay - hero.CutWait, CutDelay, Mint);
        if (hero.WardWait > 0) d.Bar(1266, 194, 147, 4, WardDelay - hero.WardWait, WardDelay, Mint);
    }

    void ThreatGround()
    {
        int h = tile / 2;
        foreach (var e in world.Foes)
        {
            if (e.Windup <= 0) continue;
            int total = WarningTicks(e.Type);
            foreach (int cell in Impact(e))
            {
                int x = X(cell) - h, y = Y(cell) - h;
                d.Fill(x, y, tile, tile, C(0xd8342c, e.Windup <= 5 ? 149 : 95));
                d.Draw("voyage_target", x, y, tile, tile);
                d.Bar(x + 3, y + tile - 4, tile - 6, 4, total - e.Windup, total, Gold);
            }
        }
    }

    void WatchEffect(Vfx f, int x, int y, int life)
    {
        if (f.Kind is 3 or 4 && f.From >= 0 && life > 5)
        {
            int w = tile + (12 - life) * tile / 8;
            d.Sprite("voyage_cut", x, y + tile / 2, w);
        }
        if (f.Kind == 5 && life > 4)
        {
            int r = (13 - life) * tile / 5;
            d.G.DrawEllipse(d.Pen(C(0xff955e, 184), 4), x - r, y - r, 2 * r, 2 * r);
            d.Glow(x, y, r, C(0xff6855, 150));
        }
    }
}
