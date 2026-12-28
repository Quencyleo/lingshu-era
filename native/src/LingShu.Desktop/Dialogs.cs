namespace LingShu.Desktop;

sealed partial class View
{
    Bitmap? planet;
    int planetSeed = -1;
    void PaintPlanet(Atlas map)
    {
        if (planet != null && planetSeed == map.Seed) return;
        planetSeed = map.Seed;
        planet ??= new Bitmap(Atlas.W * 13, Atlas.H * 13, PixelFormat.Format32bppPArgb);
        var old = d.G; using var g = Graphics.FromImage(planet); d.Begin(g);
        g.Clear(C(0x103144));
        for (int i = 0; i < map.Cells.Length; i++)
        {
            int x = i % Atlas.W * 13, y = i / Atlas.W * 13;
            var c = map.Cells[i];
            int k = Atlas.Hash(x, y, map.Seed);
            int rgb = c.Kind switch
            {
                Biome.Sea => c.Height > .14 ? 0x215367 : 0x123747,
                Biome.Forest => 0x396746,
                Biome.Plain => c.Rain > .3 ? 0x8aab68 : 0xb7ac68,
                Biome.River => 0x469fba,
                _ => 0x837f6b
            };
            d.Fill(x, y, 13, 13, C(rgb));
            d.Fill(x, y, 13, 13, C(k % 2 == 0 ? 0x12251d : 0xffedc3, k % 26));
            if (c.Kind == Biome.Mountain)
            {
                g.FillPolygon(d.Brush(C(0x454e4d)), [new Point(x, y + 12), new Point(x + 7, y), new Point(x + 13, y + 12)]);
                g.FillPolygon(d.Brush(C(0xebe2cb)), [new Point(x + 4, y + 6), new Point(x + 7, y), new Point(x + 10, y + 6)]);
            }
            else if (c.Kind == Biome.Forest)
            {
                d.Fill(x + 6, y + 7, 2, 5, C(0x464531)); d.Oval(x + 2, y + 1, 9, 9, C(0x274837)); d.Oval(x + 3, y + 1, 6, 6, C(0x60854a));
            }
            else if (c.Kind == Biome.River || c.Kind == Biome.Sea && k % 7 == 0) d.Fill(x + 3, y + 6, 7, 2, C(0xb2edda, 112));
            if (c.Kind != Biome.Sea)
            {
                if (i % Atlas.W > 0 && map.Cells[i - 1].Nation != c.Nation) d.Fill(x, y, 2, 13, Gold);
                if (i >= Atlas.W && map.Cells[i - Atlas.W].Nation != c.Nation) d.Fill(x, y, 13, 2, Gold);
            }
        }
        for (int k = 0; k < 3; k++)
        {
            int p = map.Pick(Biome.Plain, k);
            int x = p % Atlas.W * 13 + 6, y = p / Atlas.W * 13;
            d.Sprite("town_banner", x, y, 38); Tag(x, y - 6, Atlas.States[k], Polity[k], 15);
        }
        d.Begin(old);
    }
    void Landing()
    {
        atlas ??= new Atlas(world.Seed);
        if (chosen < 0) chosen = atlas.Pick(Biome.River);
        var a = atlas; var cell = a.Cells[chosen];
        d.Glow(570, 230, 850, C(0x346056, 120));
        d.Sprite("i_jade_pendant", 87, 103, 61);
        d.Text("灵枢纪元", 133, 31, 255, 75, 48, White, 0, true, true);
        d.Text("七 夜 归 灯", 383, 48, 222, 47, 22, Gold);
        d.Text("选择落点   /   在山河图上点一格陆地，或从下方挑一种地貌", 67, 103, 851, 44, 18, Dim);
        d.Fill(60, 156, 900, 562, JadePanel); d.Trim(60, 156, 900, 562, Line); PaintPlanet(a); d.G.DrawImageUnscaled(planet!, 68, 164);
        bool h = Hot(68, 164, 884, 546, () =>
        {
            int i = (mouse.X - 68) / 13 + Atlas.W * ((mouse.Y - 164) / 13);
            if (a.Cells[i].Kind != Biome.Sea) chosen = i; else Show("请选择陆地，蓝色河谷也可以落脚");
        });
        if (h)
        {
            int i = (mouse.X - 68) / 13 + Atlas.W * ((mouse.Y - 164) / 13);
            var t = a.Cells[i]; d.Frame(68 + i % Atlas.W * 13, 164 + i / Atlas.W * 13, 13, 13, White, 2);
            tip = t.Kind == Biome.Sea ? "海域" : Atlas.States[t.Nation] + "  ·  " + Atlas.Regions[(int)t.Kind] + "  /  " + Atlas.Features[(int)t.Kind];
        }
        int x = 74 + chosen % Atlas.W * 13, y = 170 + chosen / Atlas.W * 13;
        d.G.DrawEllipse(d.Pen(Black, 5), x - 16, y - 16, 32, 32); d.G.DrawEllipse(d.Pen(Gold, 3), x - 16, y - 16, 32, 32);
        d.Fill(x - 3, y - 3, 7, 7, White);
        Biome[] types = [Biome.River, Biome.Mountain, Biome.Forest, Biome.Plain];
        for (int i = 0; i < 4; i++)
        {
            var t = types[i]; Button(60 + 156 * i, 743, 144, 47, Atlas.Regions[(int)t], () => chosen = a.Pick(t), cell.Kind == t, Atlas.Features[(int)t]);
        }
        Button(698, 743, 262, 47, "换一颗星球", () => { atlas = new Atlas(Random.Shared.Next(100000, 999999)); chosen = -1; planetSeed = -1; });
        d.Text($"星图 {a.Seed}      坐标 {chosen % Atlas.W}，{chosen / Atlas.W}     /     金线为国境", 62, 802, 896, 46, 16, Dim);
        d.Fill(986, 62, 395, 785, JadePanel); d.Trim(986, 62, 395, 785, Line);
        d.Text("在这里落脚", 1012, 83, 335, 56, 29, Gold, 0, true, true);
        d.Text(Atlas.States[cell.Nation] + "   /   " + Atlas.Regions[(int)cell.Kind], 1014, 141, 322, 37, 23, White, 0, true);
        d.Text(Atlas.Features[(int)cell.Kind], 1014, 182, 342, 37, 17, Mint);
        d.Para(new[] { "本地酒价高 1 钱，行商愿意收你的第一壶酒。", "本地石料交易更划算，适合修筑工事。", "与赤旌初始关系较好，更容易减少来敌。" }[cell.Nation], 1014, 229, 330, 63, 16, Dim);
        d.Rule(1014, 298, 1354, 298, Line);
        for (int i = 0; i < 3; i++) { d.Draw("face" + i, 1016 + i * 96, 320, 80, 80); d.Frame(1016 + i * 96, 320, 80, 80, Line); }
        d.Text("三人、一盏灯、一间没盖完的酒坊。", 1012, 408, 352, 38, 16, White);
        for (int i = 0; i < 3; i++) { int j = i; Button(1014 + 115 * i, 469, 104, 42, new[] { "安居", "守灯", "烽火" }[i], () => mode = j, mode == i); }
        d.Para(new[] { "没有袭击，专心营造、酿酒、交涉。", "奇数夜有来敌。守过七夜，或亲手造一艘归舟远航。", "每晚来袭。试试提前修筑防线、换取停战。" }[mode], 1014, 534, 332, 71, 17, Dim);
        Button(1014, 621, 339, 61, "落 地 建 宗    ▸", ChoosePlace, true, "回车进入 · 初始暂停", 21);
        Button(1014, 700, 162, 45, "继续自动档", () => Load(0), false, exists(0) ? "继续上次进度" : "暂无自动档");
        Button(1190, 700, 162, 45, "读取手动档", () => Load(1), false, exists(1) ? "读取 F5 存档" : "暂无手动档");
        d.Text("新局自动存档独立于网页版", 1013, 766, 340, 42, 15, Dim, 1);
    }
    void Card(int x, int y, int w, int h, string title)
    {
        d.Fill(x, y, w, h, JadePanel); d.Trim(x, y, w, h, Line);
        d.Text(title, x + 32, y + 17, w - 64, 58, 32, Gold, 0, true, true);
        d.Rule(x + 32, y + 78, x + w - 32, y + 78, Line);
    }
    void Story(Decision e)
    {
        Card(355, 192, 730, 516, e.Title);
        d.Draw("face" + e.Portrait, 390, 297, 116, 116); d.Frame(390, 297, 116, 116, Gold);
        d.Para(e.Body, 530, 303, 523, 132, 19, White);
        for (int k = 0; k < e.Options.Length; k++)
        {
            int i = k; Button(390, 448 + k * 67, 660, 55, e.Options[i], () => send(new(Op.Decide, i)), false, "", 18);
        }
        d.Text($"世界已暂停   ·   现有 {world.Pack[0]} 米    {world.Pack[5]} 酒", 389, 656, 660, 32, 15, Dim, 1);
    }
    void End()
    {
        var v = world;
        Card(371, 230, 698, 423, v.Victory == 2 ? "归舟万里" : v.Victory > 0 ? "七夜归灯" : "灯火将息");
        d.Text(v.History.FirstOrDefault() ?? "", 404, 327, 600, 56, 22, White);
        d.Text($"第 {v.Day} 日   ·   {v.People.Count} 人    /    酿酒 {v.Produced} 壶    /    击退 {v.Slain} 人", 405, 399, 626, 48, 18, Mint);
        Button(405, 490, 296, 57, "重新择址", () => { page = "landing"; atlas = null; chosen = -1; });
        if (v.Victory > 0) Button(720, 490, 308, 57, "继续长居", () => send(new(Op.Continue)), true);
        else Button(720, 490, 308, 57, "回到清晨", () => Load(0), true);
        Button(405, 565, 623, 48, "读取手动存档", () => Load(1));
    }
    void Modal()
    {
        var v = world;
        if (page is "menu" or "read")
        {
            Card(461, 166, 518, 568, page == "read" ? "读取进度" : "宗务");
            Button(496, 274, 448, 50, "返回山谷", Close, true);
            Button(496, 336, 448, 50, "保存到手动档    F5", () => { send(new(Op.Save, 1)); Close(); });
            Button(496, 398, 219, 50, "读手动档", () => Load(1));
            Button(725, 398, 219, 50, "读自动档", () => Load(0));
            Button(496, 460, 448, 50, "操作指引", () => page = "help");
            Button(496, 522, 448, 50, "保存手动档并重新择址", () => { send(new(Op.Save, 1)); page = "landing"; atlas = null; chosen = -1; });
            Button(496, 584, 448, 50, "保存自动档并退出", () => Exit?.Invoke());
            d.Text("手动档、自动档各保留一份旧备份", 486, 653, 466, 41, 15, Dim, 1); return;
        }
        Card(256, 125, 928, 650, page == "trade" ? "山河交涉" : page == "log" ? "谷中纪事" : "行走山谷");
        Button(1048, 148, 102, 39, "返回", Close);
        if (page == "trade")
        {
            string[] labels = [$"售酒 1 → {v.Price} 钱","4 钱购石料 "+(v.Local==1||v.Rep[1]>=25?10:7),
                "酒 2 换今夜停战","4 钱购米 10","6 钱购灵石 "+(v.Rep[1]>=25?5:3),"赠酒 1 · 关系 +17"];
            string[] notes = ["关系 35 提升酒价，50 起每日赠米。", "关系 25 解锁优惠，50 起每日赠灵石。", "关系 20 来敌减一。可在入夜前议和。"];
            d.Text($"行囊    米酒 {v.Pack[5]}      铜钱 {v.Pack[6]}      稻米 {v.Pack[0]}      石料 {v.Pack[2]}      灵石 {v.Pack[3]}", 290, 216, 855, 45, 18, White);
            for (int i = 0; i < 3; i++)
            {
                int j = i, y = 274 + i * 146;
                d.Fill(290, y, 855, 127, Black); d.Fill(290, y, 5, 127, Polity[i]);
                d.Text(Atlas.States[i] + (v.Local == i ? "   ·   属地" : ""), 315, y + 12, 205, 43, 22, Polity[i], 0, true);
                d.Text("关系 " + v.Rep[i], 530, y + 17, 128, 35, 16, Dim);
                d.Text(notes[i], 315, y + 52, 480, 32, 15, White);
                Button(315, y + 88, 154, 31, v.Contract == i ? "已签上门酒契" : "签上门酒契", () => send(new(Op.Trade, j + 6)), v.Contract == i, "每日一趟，点击取消或改签", 14);
                d.Text(v.ContractHint(i), 481, y + 87, 322, 34, 13, Dim);
                Button(813, y + 14, 309, 44, labels[j], () => send(new(Op.Trade, j)), v.CanTrade(j));
                Button(813, y + 68, 309, 44, labels[j + 3], () => send(new(Op.Trade, j + 3)), v.CanTrade(j + 3));
            }
            d.Text(v.Trader != null ? $"当前商队：{Atlas.States[v.Trader.Country]} · {v.Trader.Task}" : "每日一队：成品筐有酒，商旅才会沿路入谷。交涉时暂停计时。", 293, 711, 845, 45, 15, Dim);
        }
        else if (page == "log")
        {
            for (int k = 0; k < 13 && bookIndex + k < v.History.Count; k++)
                d.Text(v.History[bookIndex + k], 294, 228 + 35 * k, 840, 34, 17, k == 0 ? Gold : White);
            Button(300, 704, 208, 42, "较新", () => bookIndex = Math.Max(0, bookIndex - 13));
            Button(522, 704, 208, 42, "较早", () => { if (bookIndex + 13 < v.History.Count) bookIndex += 13; });
        }
        else
        {
            string[] lines = [
                "左键选稻米，右键投酒桶。空手右键取酒。Esc 放下物品或收起工具。",
                "左键选门人，空手右键指定目标：空地驻守、树石开采、遗迹出谷、灵阵修行。",
                "营造与工坊：选工具后右键放置。墙、地板、桥、舟板、开采和拆除可以拖绘。",
                "R 检查屋顶，右键补顶或留空。封闭有顶生产 ×1.5，满铺 ×2。稻田需要露天。",
                "机关人：先卖酒换钱。仓存稻米，留可通行的门，它会搬米投桶、取酒入筐。",
                "每晨每人一份米，床位不足会失去信赖。赠酒能和好；信赖低于 25 会拒令。",
                "守备：弩台自动射击，点落雷再右键敌群。倒地后 20 秒内用回春救人。",
                "船：连铺 8 格舟板、1 舵 2 灵机。F 移泊 1 灵石，右键船舵远航结局 4 灵石。",
                "空格暂停   1 / 2 / 4 倍速   M 交涉   B 背包   F5 保存   F9 读档   Esc 宗务",
                "WASD 或中键平移   滚轮缩放   R 查看屋顶   Home 回家   F11 全屏"];
            for (int i = 0; i < lines.Length; i++) d.Text(lines[i], 291, 223 + i * 51, 858, 49, 17, i % 2 == 0 ? White : Mint);
        }
    }
}
