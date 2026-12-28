namespace LingShu.Game;

public sealed partial class Valley
{
    public const int ArcLimit = 12;
    public string ArcIssue()
    {
        if (Away) return "请先回到山谷";
        if (ArcPieces >= ArcLimit) return "日冕阵已合拢，清晨为归灯补充 20 灯火";
        if (Foes.Count > 0 || Lamp <= 0) return "请先守住归灯";
        return Pack[(int)Item.Stone] >= 2 && Pack[(int)Item.Jade] >= 1 ? "" : "还需要 2 石料和 1 灵石";
    }
    void RaiseArc()
    {
        var issue = ArcIssue();
        if (issue != "") { Hint(issue); return; }
        Pack[(int)Item.Stone] -= 2; Pack[(int)Item.Jade]--;
        ArcPieces++;
        Message(ArcPieces == ArcLimit ? ArcIssue() : $"归灯送出阵材 · 日冕阵 {ArcPieces}/{ArcLimit} 段");
    }
    public static Valley SkyStudy()
    {
        var v = Start(Atlas.HasEarth ? Atlas.EarthSeed : 2728, -1, 0);
        v.Pack[(int)Item.Stone] += 24; v.Pack[(int)Item.Jade] += 12;
        v.Apply(new(Op.Place, (int)Block.Wall, Pos(17, 13)));
        foreach (var i in new[] { Pos(22, 16), Pos(23, 16), Pos(23, 17), Pos(24, 17), Pos(19, 17), Pos(19, 18) })
        {
            if (v.Tiles[i].B != Block.None) continue;
            v.Tiles[i].T = Terrain.Grass;
            v.Apply(new(Op.Place, (int)Block.Farm, i));
            if (v.Tiles[i].B == Block.Farm) v.Tiles[i].Count = 3;
        }
        v.People[0].At = Pos(20, 15); v.People[1].At = Pos(24, 14); v.People[2].At = Pos(16, 14);
        for (int i = 0; i < 8; i++) v.Apply(new(Op.RaiseArc));
        v.Lamp = 74; v.Fx.Clear(); v.History.Clear(); v.Rebuild();
        v.Message("望天试景 · T 切换地面，按 B 将阵材送上天。");
        return v;
    }
}
