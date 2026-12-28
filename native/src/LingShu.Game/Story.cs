namespace LingShu.Game;

public sealed partial class Valley
{
    public bool CanTrade(int n) => n switch
    {
        0 => Pack[5] > 0,
        1 => Pack[6] >= 4,
        2 => Pack[5] >= 2 && Clock < Dark && Tribute != Day,
        3 => Pack[6] >= 4,
        4 => Pack[6] >= 6,
        5 => Pack[5] > 0 && TradeDay[2] != Day,
        _ => false
    };
    public int Price => 5 + (Local == 0 ? 1 : 0) + (Rep[0] >= 35 ? 2 : 0);
    void Trade(int n)
    {
        if (!CanTrade(n)) { Hint("交易条件不足"); return; }
        int country = n % 3;
        switch (n)
        {
            case 0:
                Pack[5]--; Pack[6] += Price; Sales++; Message($"岚泽商旅带走一壶酒，付了 {Price} 钱。"); break;
            case 1:
                Pack[6] -= 4; Pack[2] += Local == 1 || Rep[1] >= 25 ? 10 : 7;
                Message("工匠送来了切好的石料。"); break;
            case 2:
                Pack[5] -= 2; Tribute = Day; Rep[2] += 10; Message("两坛酒换一面白旗，今夜停战。"); break;
            case 3:
                Pack[6] -= 4; Pack[0] += 10; Message("岚泽粮船卸下十袋稻米。"); break;
            case 4:
                Pack[6] -= 6; Pack[3] += Rep[1] >= 25 ? 5 : 3; Message("玄铁庭送来灵石。"); break;
            case 5:
                Pack[5]--; TradeDay[2] = Day; Rep[2] += 12;
                Message("与赤旌使者对饮，敌意渐消。"); break;
        }
        Rep[country] = Math.Min(100, Rep[country] + 5);
    }
    void Return(Person p)
    {
        var b = p.Relic; p.Relic = Block.None; Idle(p);
        if (p.Id != 4) p.Hp = Math.Max(5, p.Hp - 15);
        Event = b switch
        {
            Block.Sword => new("断剑尚鸣", $"{p.Name}取回一柄无锋断剑。若以心血接续剑意，往后便能隔空出剑。", p.Id,
                ["传给此人 · 修为 +2，受伤 20", "拆剑入库 · 灵石 +6，石料 +8"], p.Id),
            Block.Pillar => new("碑中客", $"{p.Name}带回一名失去故土的游侠。他身后还跟着两名追兵。", 4,
                ["收留谢无咎 · 下次来袭多两人", "送出山谷 · 得 8 钱盘缠"], p.Id),
            _ => new("炉内有信", $"{p.Name}找到一纸残方。落款是苏清秋苦寻多年的故人。", p.Id,
                ["照方炼丹 · 全员满血与信赖 +10", "交给商队 · 铜钱 +10，草药 +4"], p.Id)
        };
    }
    void Decide(int v)
    {
        if (Event == null) return;
        var a = People.FirstOrDefault(x => x.Id == Event.Actor);
        var su = People.FirstOrDefault(x => x.Id == 1);
        switch (Event.Title)
        {
            case "西桥的铃声":
                if (v == 0)
                {
                    if (Pack[0] < 4 || su == null || !su.Able || People.Count(x => x.Able) < 2)
                    {
                        Hint("需要四份米，清秋在家且有人留守"); return;
                    }
                    Pack[0] -= 4; Rescued = 1; Idle(su); su.Trip = 190; su.Task = "寻亲"; Pledge = 2;
                    Bond(su, 15, "掌门准我出去寻人"); Message("苏清秋冒雨出谷，答应天黑前回来。");
                }
                else if (v == 1)
                {
                    if (Pack[5] < 1) { Hint("行囊中需有一壶酒"); return; }
                    Pack[5]--; Rescued = 2; Pledge = 2; if (su != null) Bond(su, 20, "渡船接回了阿禾");
                    Message("船夫喝完暖酒，转身撑船入雾。");
                }
                else
                {
                    Pack[1] += 9; Refused = 1; if (su != null) Bond(su, -50, "掌门拆了故人求救的木筏");
                    Message("木料够用了，清秋却不再听令。");
                }
                break;
            case "断剑尚鸣":
                if (v == 0 && a != null) { a.Level = Math.Min(5, a.Level + 2); a.Hp = Math.Max(1, a.Hp - 20); Message(a.Name + "悟得离手剑。"); }
                else { Pack[3] += 6; Pack[2] += 8; Message("断剑化为铸材。"); }
                break;
            case "碑中客":
                if (v == 0) { People.Add(new() { At = Home, Id = 4, Memory = "山门收留了我" }); Extra += 2; Message("谢无咎留下了。追兵也找到了这里。"); }
                else { Pack[6] += 8; Message("谢无咎告辞，留下一袋碎银。"); }
                break;
            case "炉内有信":
                if (v == 0) { foreach (var p in People) { p.Hp = 100; p.Down = 0; Bond(p, 10, "雨中分丹"); } Message("丹香满室，旧伤尽愈。"); }
                else { Pack[6] += 10; Pack[4] += 4; Message("商队买走残方。"); }
                break;
            case "迟来的家书":
                if (v == 0)
                {
                    if (Pack[5] < 1) { Hint("需要一壶酒"); return; }
                    Pack[5]--; Rescued = 2; Pledge = 4; if (su != null) Bond(su, 45, "总算接回故人");
                }
                else if (su != null) { Bond(su, 15, "把遗憾留在了西桥"); }
                break;
            case "烽火借道":
                if (v == 0) { Pack[2] += 12; Pack[6] += 4; Extra += 2; Rep[1] += 15; Rep[2] -= 20; Message("接下玄铁车队，追兵尾随而至。"); }
                else { Rep[2] += 15; Message("赤旌军记下了这份人情。"); }
                break;
            case "酒肆之约":
                if (v == 0)
                {
                    if (Pack[5] < 2) { Hint("需要两壶酒"); return; }
                    Pack[5] -= 2; Pack[6] += 18; Rep[0] += 20; Message("商队订下了归灯酒，声望传遍岚泽。");
                }
                else { foreach (var p in People) Bond(p, 8, "同守归灯"); Message("众人围着灯火谈起旧事。"); }
                break;
            case "归舟将行":
                if (v == 0) { Pack[3] -= 4; Sailing = true; Victory = 2; Message("归舟乘风，山河在脚下展开。"); }
                break;
        }
        Event = null;
    }
    void Morning(ModHub? mods)
    {
        int beds = Beds, indoor = Find(Block.Bed).Count(Indoor), food = People.Count, shortage = Math.Max(0, food - Pack[0]);
        bool table = Tiles.Any(t => t.B == Block.Table);
        Pack[0] = Math.Max(0, Pack[0] - food);
        foreach (var a in People)
        {
            if (a.Hp == 0) continue;
            int delta = (shortage > 0 ? -17 : 3) + (beds < food ? -9 : 3) + (table ? 5 : 0);
            Bond(a, delta, shortage > 0 ? "饿着肚子过了一夜" : beds < food ? "昨夜又有人露宿" : "一夜好眠");
            a.Hp = Math.Clamp(a.Hp + (shortage > 0 ? -22 : 10 + indoor * 3), 0, 100);
        }
        if (Pledge == Day)
        {
            bool good = beds >= food && shortage == 0;
            foreach (var a in People.Where(p => p.Id is 1 or 3)) Bond(a, good ? 15 : -25, good ? "新家有我的床位" : "答应的床和饭呢");
            if (good) Pack[5] += 2;
            Message(good ? "阿禾有了安身之处，赠酒两壶。" : "食宿失约，姐妹二人很失望。");
        }
        if (Rep[0] >= 50) { Pack[0] += 4; Message("岚泽盟赠米四份。"); }
        if (Rep[1] >= 50) { Pack[3] += 2; Message("玄铁庭赠灵石两枚。"); }
        if (ArcPieces == ArcLimit)
        {
            int old = Lamp;
            Lamp = Math.Min(100, Lamp + 20);
            if (Lamp > old) Message($"日冕阵回照山谷 · 灯火 +{Lamp - old}");
        }
        mods?.Run(this);
        Message($"晨食 {food - shortage} 米 · 床位 {beds}/{food} · 灯火 {Lamp}");
    }
    void Plot()
    {
        if (Rescued == 2)
        {
            Rescued = 3; People.Add(new() { Id = 3, At = Home, Hp = 55, Memory = "清秋在西桥接住了我" });
            Message("酿师阿禾入谷。明晨前备好每人的床和饭。");
        }
        if (Day == 1 && Clock == 210)
        {
            Event = new("西桥的铃声", "「那是我妹妹的铜铃！」苏清秋跑向渡口。阿禾懂得一桶出双酒的古法，若收留她，明晨要备足全员的床与早饭。", 1,
              ["让清秋去接 · 4 米，离谷 19 秒", "请船夫渡人 · 1 酒，不必离队", "拆筏取木 · 木 +9，清秋信赖 −50"]);
        }
        else if (Day == 3 && Clock == 115 && Refused == 1)
            Event = new("迟来的家书", "被商队救起的阿禾辗转来信。清秋读完后，独自在河边坐了一宿。", 1, ["托人送酒接她回来 · 1 酒", "劝清秋放下 · 信赖 +15"]);
        else if (Day == 4 && Clock == 130)
            Event = new("烽火借道", "玄铁庭的车队求宿，赤旌的探马就在山后。收不收这笔过路钱？", 2,
                ["藏起车队 · 12 石、4 钱，下次增敌 2", "谢绝过境 · 赤旌关系 +15"]);
        else if (Day == 6 && Clock == 165)
            Event = new("酒肆之约", "岚泽掌柜愿出高价带酒进京。坛口的泥封上，还留着当初搭作坊的手印。", People.Any(p => p.Id == 3) ? 3 : 2,
                ["签下酒契 · 2 酒换 18 钱，岚泽 +20", "留下来陪大家 · 全员信赖 +8"]);
    }
}
