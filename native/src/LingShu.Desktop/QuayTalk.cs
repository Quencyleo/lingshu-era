namespace LingShu.Desktop;

sealed partial class View
{
    Rectangle neighborHit;
    void DrawNeighbor()
    {
        var v = world;
        var r = v.NeighborRoute();
        var (x, y) = Tween(r.at, r.from, r.left, 6);
        neighborHit = Rectangle.Empty;
        if (x < 0 || x >= Edge || y < Top || y >= Bottom) return;
        int foot = y + tile * 2 / 5, frame = r.left == 0 ? 0 : v.Clock / 2 % 4;
        int label = foot + 2;
        d.Oval(x - tile / 3, foot - 9, tile * 2 / 3, 10, C(0x131d29, 183));
        d.Sprite($"voyage_resident{v.Local}_{r.facing}_{frame}", x, foot, tile);
        if (v.Bellows) d.Sprite("i_wood", x + tile / 4, foot, tile / 2);
        bool showName = v.Bartered == 0 || Math.Abs(mouse.X - x) < tile && Math.Abs(mouse.Y - y) < tile;
        if (showName) Tag(x, label, v.Neighbor + " T", Mint, 13);
        var rect = Rectangle.Intersect(new(0, Top, Edge, Bottom - Top),
            new(x - Math.Max(30, tile / 2), y - tile / 2, Math.Max(60, tile), tile + (showName ? 22 : 0)));
        neighborHit = rect;
        Hot(rect.Left, rect.Top, rect.Width, rect.Height, MeetNeighbor, "与" + v.Neighbor + "交谈，停靠计时暂停");
    }

    void MeetNeighbor()
    {
        if (world.Away && Live) Open("neighbor");
    }

    void PickOffer(int i)
    {
        if (page != "neighbor" || !world.Away) return;
        string reason = world.BarterProblem(i);
        if (reason != "") { Show(reason); return; }
        send(new(Op.Barter, i)); Close();
    }

    void NeighborTalk()
    {
        var v = world;
        bool river = v.Local == 0;
        bool store = v.Tiles.Any(c => c.B == Block.Store && c.F == Base.Deck);
        string who = river ? "渡娘 · 汀兰" : "炉师 · 纪衡";
        Card(264, 189, 912, 515, Ports[v.Local] + "    /    " + who);
        Button(1009, 212, 130, 37, "告辞   Esc", Close);
        d.Draw($"voyage_resident{v.Local}_face", 303, 296, 172, 172);
        d.Trim(303, 296, 172, 172, Polity[v.Local]);
        d.Text(Atlas.States[v.Local] + "   交情 " + v.Rep[v.Local], 302, 470, 175, 39, 16, Polity[v.Local], 1);
        string speech = (v.Local, v.Bartered) switch
        {
            (0, 1) => "有这几味药，船工的伤就好办了。米我给你了，可别让酒桶空着。",
            (0, 2) => "这酒我替他们收下了。下趟出港，把牌子递给掌舵的，他认得。",
            (1, 1) => "风箱交给我。盯住青色那一段，等炉火正旺再落锤。",
            (1, 2) => "一炉石料熬得这么一颗，够你抵半趟船资。",
            (0, _) when v.TideLevel > 0 => "你通的水渠已经流到了下游。我带了新米，还能给你留一张引航牌。",
            (0, _) => "西闸常年淤着，船工清泥伤了手。你有外伤药吗？要走远路，我也能帮你引航。",
            _ when v.ForgeLevel > 0 => "上回铸的弩臂可还合用？我守着炉子，要帮忙就招呼一声。",
            _ => "这炉脾气急。给我木头，我替你压稳炉火。缺船资，也能拿石料来炼灵石。"
        };
        d.Para(speech, 505, 298, 620, 82, 20, White);
        d.Text(v.Bartered == 0 ? "每趟可选一项    ·    交情 +2" : "本趟已结清，下次靠港再来",
            505, 382, 623, 36, 17, Mint);
        void Offer(int i, Item cost, int due, string benefit, string gain, string art)
        {
            int x = i == 1 ? 304 : 729;
            int have = cost == Item.Wine ? v.InBaskets : v.Qty(cost);
            string reason = v.BarterProblem(i);
            d.Fill(x, 514, 407, 142, Black);
            ItemPic((int)cost, x + 38, 577, 46);
            d.Text((cost == Item.Wine ? "船筐酒" : Book.Items[(int)cost]) + " " + due, x + 69, 526, 105, 35, 17, White, 0, true);
            d.Text($"现有 {have}", x + 69, 560, 105, 28, 15, have < due ? Red : Dim);
            d.Text("换", x + 161, 534, 45, 35, 18, Gold, 1);
            d.Sprite(art, x + 231, 579, 47);
            d.Text(benefit, x + 261, 527, 143, 35, 17, Mint, 0, true);
            d.Text(gain, x + 260, 557, 145, 32, 15, Dim);
            Button(x + 12, 603, 382, 41, v.Bartered > 0 ? v.Bartered == i ? "已换取" : "本趟未选" :
                reason == "" ? i + "    确认换取" : reason, () => PickOffer(i), reason == "", reason);
        }
        if (river)
        {
            Offer(1, Item.Herb, 2, "稻米 6", store ? "直接装进船仓" : "装入背包", "i_rice");
            Offer(2, Item.Wine, 1, "引航牌", "下趟省 1 灵石", "i_jade_pendant");
        }
        else
        {
            Offer(1, Item.Wood, 4, "风箱助锻", "本趟火候变宽", "voyage_forge_2");
            Offer(2, Item.Stone, 6, "灵石 1", "装入背包", "i_spirit_stone");
        }
        d.Text("交谈时暂停停靠计时    ·    交换不计入市集交货", 503, 437, 623, 37, 16, Dim);
    }
}
