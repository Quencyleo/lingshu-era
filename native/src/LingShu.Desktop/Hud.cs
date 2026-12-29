namespace LingShu.Desktop;

sealed partial class View
{
    void ItemPic(int i, int x, int y, int w)
    {
        d.Sprite(Icons[i], x, y, w);
    }
    void Header()
    {
        var v = world;
        d.Fill(0, 0, Width, Top, Black); d.Rule(0, Top - 1, Width, Top - 1, C(0xb18d54));
        d.Sprite("i_jade_pendant", 40, 59, 46);
        d.Text("灵枢纪元", 71, 4, 160, 43, 32, Gold, 0, true, true);
        d.Text((v.Away ? Ports[v.Local] : "归 灯 谷") + "   /   " + Atlas.Regions[(int)v.Ground], 74, 40, 180, 24, 14, Dim);
        d.Rule(237, 16, 237, 55, Line);
        if (v.Away)
        {
            d.Text($"停靠 {v.InPortSeconds} 秒", 255, 8, 230, 32, 20, White, 0, true);
            d.Text("返航", 257, 40, 75, 21, 14, Gold);
            d.Bar(311, 47, 207, 6, PortTicks - v.Clock, PortTicks, Mint);
        }
        else
        {
            d.Text($"第 {v.Day} 日", 257, 9, 130, 32, 22, White, 0, true);
            d.Text(v.Clock >= Dark ? "入夜" : v.Clock >= 330 ? "薄暮" : v.Clock >= 180 ? "日中" : "清晨", 258, 39, 74, 21, 14, v.Clock >= Dark ? Blue : Mint);
            d.Text(v.Endless ? "长居" : v.Mode == 0 ? "安居  /  七夜" : v.Mode == 1 ? "守灯  /  七夜" : "烽火  /  七夜", 363, 10, 162, 30, 16, Dim);
            d.Bar(341, 47, 180, 6, Math.Min(DayTicks, v.Clock), DayTicks, v.Clock >= Dark ? Blue : Gold);
            d.Fill(341 + 180 * Dark / DayTicks, 43, 2, 14, Red);
        }
        d.Sprite("spirit_lamp", 570, 60, 40);
        d.Text("灯火 " + v.Lamp, 601, 10, 126, 29, 17, Mint, 0, true); d.Bar(604, 46, 102, 6, v.Lamp, 100, Mint);
        Button(746, 15, 112, 42, v.Pace == 0 ? "开始  ▸" : "暂 停", () => Key(Keys.Space), v.Pace == 0, "空格 · 暂停时仍可建造、投料");
        for (int k = 0; k < 3; k++)
        {
            int speed = 1 << k;
            Button(867 + k * 60, 15, 53, 42, speed + "×", () => send(new(Op.Speed, speed)), v.Pace == speed);
        }
        Button(1080, 15, 128, 42, v.Away ? "交货 · 返航" : "山河 · 交涉", () => Key(Keys.M), v.Away, v.Away ? "G   船筐交货或提前返航" : "M   出售米酒、采购、议和");
        Button(1217, 15, 94, 42, "指引", () => Open("help"), false, "F1   操作与玩法");
        Button(1320, 15, 101, 42, "宗务", () => Open("menu"), false, "Esc   存读档、新局、退出");
    }
    (string, string) Objective()
    {
        var v = world; int keg = Array.FindIndex(v.Tiles, c => c.B == Block.Keg);
        if (v.Away) return ($"{Ports[v.Local]}   ·   交酒 {v.Unloaded}/{OrderSize}",
            v.Unloaded >= OrderSize ? "订单已满。按 G 返航，余货和正在酿的酒都会随船回去。" :
            $"空手右键市集交酒，每壶换 {Rewards[v.Local]}。只收船筐里的酒，按 G 可提前返航。");
        if (helm >= 0) return ("选新泊位", "按船舵定位。移到南边的空地，整片变青后右键确认。红格有障碍。");
        if (v.People.Any(p => p.Hp <= 0)) return ("有人倒下了", "切到守备，右键用回春救人。也可以等门人带药来救。");
        if (v.Foes.Count > 0) return ("山道来袭", "守备栏选落雷，右键轰击敌群。受伤时用回春，灯火不足就修灯。");
        if (v.Shipyard && v.Voyages == 0) return ("带着酒坊走商", "空格开工，按 G 选客港。船上已备好米，机关人会边酿边装筐。F 只在本地图移泊。");
        if (v.Pledge == v.Day + 1 && v.Beds < v.People.Count) return ("留宿的承诺", $"床位 {v.Beds} / {v.People.Count}。明早前在营造栏选卧榻，右键放在空地。");
        if (v.Produced == 0 && keg >= 0)
        {
            if (v.Tiles[keg].Work > 0 && v.Rate[keg] == 4) return ("酒坊有屋顶了", "满铺地板，酿酒效率翻倍。按空格开始计时，酒熟后空手右键取酒。");
            if (v.Tiles[keg].Work > 0) return ("把酒坊围起来", "营造 → 木墙，补上门左边的缺口。按 R 检查顶棚，室内满铺地板效率翻倍。");
            return ("第一壶米酒", "左键点下方背包的稻米，举在手上，再右键点金框酒桶。空格开工。");
        }
        if (v.Sales == 0 && v.Pack[5] > 0) return ("这壶酒留给谁", "打开山河卖酒可赚第一笔钱。也能留给渡口来客，或右键送给门人。");
        if (v.Tiles.Any(c => c.B is Block.Keg or Block.Basket && c.Count > 0) && v.Bots.Count == 0) return ("酒香满谷", "按 Esc 放下物品，空手右键点熟酒桶。米酒会进背包。");
        if (v.Sales > 0 && v.Bots.Count == 0) return ("让机关人接手", "工坊 → 机关人，右键放在路上。把米放进原料仓，留出门，等它送酒入筐。");
        if (v.Bots.Count > 0 && v.Contract == -1) return ("谁来收酒", "山河 → 签上门酒契。筐里有货，商队就会进谷。若把酒坊封死，客人也进不来。");
        if (v.Bots.Count > 0) return ("从山谷到天外", "机关人只搬仓、桶、筐。想远航？在归舟栏连铺 8 块舟板，加 1 舵 2 灵机。");
        return ("在此扎根", "标记开采获取木石，围墙建房。空手右键派人前往遗迹，离谷时无法守家。");
    }
    void Side()
    {
        var v = world;
        d.Fill(Edge, Top, 360, Height - Top, JadePanel); d.Rule(Edge, Top, Edge, Height, Line);
        var (title, help) = Objective();
        d.Fill(1095, 88, 330, 117, C(0x213a3b)); d.Fill(1095, 88, 4, 117, Gold);
        d.Text(title, 1112, 97, 292, 31, 21, Gold, 0, true);
        d.Para(help, 1113, 135, 299, 64, 16, White);
        d.Text($"山门  /  {v.People.Count} 人", 1098, 213, 190, 34, 17, White, 0, true);
        d.Text($"床 {v.Beds}    米 {v.Pack[0]}    钱 {v.Pack[6]}", 1240, 213, 182, 34, 14, Dim, 2);
        int y = 253;
        foreach (var p in v.People)
        {
            bool on = p.Id == selected;
            bool hover = Hot(1095, y, 330, 61, () => Select(p.Id), p.Memory + "   ·   点击选中，再右键指派");
            d.Fill(1095, y, 330, 61, on ? C(0x324b47) : hover ? Ledge : C(0x10252a));
            if (on) d.Frame(1095, y, 330, 61, C(0xb6985b));
            d.Draw("face" + p.Id, 1100, y + 4, 53, 53); d.Frame(1100, y + 4, 53, 53, Line);
            d.Text(p.Name, 1163, y + 4, 88, 26, 17, on ? Gold : White, 0, true);
            d.Text(Book.Jobs[p.Id] + "  " + p.Level + " 境", 1241, y + 5, 91, 23, 13, Dim);
            d.Bar(1166, y + 40, 88, 6, p.Hp, 100, p.Hp < 45 ? Red : Mint);
            d.Text("信 " + p.Trust, 1261, y + 30, 68, 23, 13, p.Trust < 30 ? Red : Dim);
            d.Text(p.Trip > 0 ? $"{p.Task} {(p.Trip + 9) / 10}" : p.Hp <= 0 ? $"救 {20 - p.Down / 10}s" : p.Task, 1320, y + 13, 95, 32, 15, p.Hp <= 0 ? Red : Mint, 2);
            y += 65;
        }
        var member = v.People.Find(p => p.Id == selected);
        if (member != null)
        {
            d.Text(Book.Lore[member.Id], 1097, y + 2, 332, 27, 15, White);
            d.Text(member.Memory, 1098, y + 35, 225, 30, 14, Dim);
            if (!v.Away) Button(1335, y + 32, 90, 33, "自主", () => send(new(Op.Focus, 0, -1, selected)), false, "取消驻守或指派，恢复自主行动", 14);
        }
        y += 80; d.Rule(1097, y, 1424, y, Line);
        d.Text("谷 中 纪 事", 1096, y + 5, 185, 34, 16, Gold, 0, true);
        Button(1343, y + 6, 80, 30, "展开", () => Open("log"), false, "查看完整纪事", 14);
        y += 44;
        foreach (string note in v.History.Take(Math.Max(0, (836 - y) / 28)))
        {
            d.Text(note, 1097, y, 328, 25, 14, Dim); y += 28;
        }
        d.Fill(1096, 839, 328, 45, Black);
        d.Text(v.Raid && v.Clock < Dark ? $"今夜防线：{(v.Front % W == 0 ? "西道" : "东道")}    ·    备好弩台" : AtGround ? "左拖平移   中键转动   H 隐藏   T 俯视" : "左拖平移   中键下拖抬头   滚轮缩放", 1096, 840, 328, 41, 15, Mint, 1);
    }
    static readonly Block[][] groups = [[],[Block.Wall,Block.Door,Block.Floor,Block.Bed,Block.Table,Block.Bridge,Block.Harvest,Block.Remove],
        [Block.Farm,Block.Keg,Block.Store,Block.Basket,Block.Bot,Block.Altar,Block.Harvest,Block.Remove],
        [Block.Tower,Block.Spike,Block.Lightning,Block.Heal,Block.Fix,Block.Remove],[Block.Deck,Block.Helm,Block.Motor,Block.Remove]];
    static readonly string[] tabs = ["背包", "营造", "工坊", "守备", "归舟"];
    static readonly string[] itemHints = ["右键投 2 米入桶，或存 6 米进仓", "持木右键归灯：耗 3 木修灯", "用于弩台、聚灵阵和归舟", "修建灵机、落雷、远航", "右键治疗附近伤员", "赠门人、右键存筐，或卖给邻国", "交涉采购、造机关人"];
    static string Cost(Block b)
    {
        var p = Book.Plans[b]; var parts = new List<string>();
        if (p.Wood > 0) parts.Add(p.Wood + "木"); if (p.Stone > 0) parts.Add(p.Stone + "石");
        if (p.Jade > 0) parts.Add(p.Jade + "灵"); if (p.Coin > 0) parts.Add(p.Coin + "钱");
        if (b == Block.Heal) parts.Add("1药"); return string.Join(" ", parts);
    }
    void Bar()
    {
        var v = world;
        d.Fill(0, Bottom, Edge, Height - Bottom, Black); d.Rule(0, Bottom, Edge, Bottom, Line);
        if (v.Away) { tab = 0; PortBar(); }
        else
        {
            for (int k = 0; k < tabs.Length; k++)
            {
                int j = k; Button(14 + k * 96, Bottom + 8, 89, 32, tabs[k], () => { tab = j; Clear(); }, tab == k, "", 15);
            }
            Button(498, Bottom + 8, 99, 32, "屋顶  R", ToggleRoof, roofs, "检查与规划每一格屋顶，不遮挡门人和家具", 15);
            Button(604, Bottom + 8, 90, 32, "走商  G", OpenPassage, v.Shipyard && v.Voyages == 0, "查看航线，把整座船坊开到客港", 15);
            Button(702, Bottom + 8, 90, 32, "移泊  F", SelectShip, helm >= 0, "选最近的船舵，右键指定新落点", 15);
            if (helm < 0 && hand < 0 && tool == Block.None)
            {
                Button(800, Bottom + 8, 84, 32, "观筑 V", Inspect, false, "转动三维剖面查看酒坊", 14);
                Button(891, Bottom + 8, 83, 32, tiltAngle > 10 ? "俯视 T" : "望天 T", SkyOpen, AtGround, "原地俯仰 · 中键拖动可自由转向，H 隐藏界面", 14);
                Button(981, Bottom + 8, 86, 32, "星图 J", SolarOpen, false, "地球开局 · 经营太阳系航线", 14);
            }
            else
            {
                string info = helm >= 0 ? "右键移泊 · Esc 取消" : hand >= 0 ? "手持 " + Book.Items[hand] + "   /   右键使用   ·   Esc 放下" : tool != Block.None ? "右键放置 " + Book.Plans[tool].Name + "   /   Esc 收起" : "左选右用    ·    空格暂停";
                d.Text(info, 798, Bottom + 7, 268, 32, 14, hand >= 0 || tool != Block.None ? Gold : Dim, 2);
            }
        }
        int n = tab == 0 ? 7 : groups[tab].Length, w = (Edge - 22) / n;
        for (int k = 0; k < n; k++)
        {
            int i = k, x = 14 + k * w, y = Bottom + 47;
            var b = tab == 0 ? Block.None : groups[tab][k];
            bool on = tab == 0 ? hand == k : tool == b;
            bool hover = Hot(x, y, w - 6, 65, () =>
            {
                if (helm >= 0) Clear();
                if (tab == 0)
                {
                    if (v.Pack[i] == 0) { Show("背包中暂时没有" + Book.Items[i]); return; }
                    hand = hand == i ? -1 : i;
                }
                else { tool = tool == b ? Block.None : b; }
            }, tab == 0 ? itemHints[k] : Book.Plans[b].Hint + "   " + Cost(b));
            d.Fill(x, y, w - 6, 65, on ? C(0x495140) : hover ? C(0x2c4645) : JadePanel);
            if (on) d.Trim(x, y, w - 6, 65, Gold); else d.Frame(x, y, w - 6, 65, hover ? Mint : Line);
            if (tab == 0)
            {
                ItemPic(k, x + 32, y + 54, 43);
                d.Text(Book.Items[k], x + 62, y + 6, 78, 25, 15, on ? Gold : Dim);
                d.Text(v.Pack[k].ToString(), x + 61, y + 27, 77, 32, 21, White, 0, true);
            }
            else
            {
                Icon(b, x + 26, y + 53, 36);
                d.Text(Book.Plans[b].Name, x + 47, y + 4, w - 53, 28, 16, on ? Gold : White, 0, true);
                d.Text(Cost(b), x + 4, y + 35, w - 17, 23, 12, v.Afford(b) ? Dim : Red, 2);
            }
        }
    }
}
