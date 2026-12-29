namespace LingShu.Desktop;

sealed partial class View
{
    bool wasAway;
    int routeHelm = -1;
    HashSet<int> vessel = [];
    readonly int[] stops = [-1, -1];

    void OpenPassage()
    {
        if (atlas?.Seed != world.Seed) atlas = new Atlas(world.Seed);
        int here = CellAt(mouse.X, mouse.Y);
        if (here < 0) here = Pos(cx, cy);
        routeHelm = helm >= 0 ? helm : world.Find(Block.Helm).OrderBy(i => Dist(i, here)).FirstOrDefault(-1);
        vessel = world.Hull(routeHelm);
        for (int k = 0; k < stops.Length; k++) stops[k] = atlas.Port(world.Origin, k);
        Open("passage");
    }

    void SailTo(int country)
    {
        string problem = world.SailingProblem(vessel);
        if (problem != "") { Show(problem); return; }
        if (stops[country] < 0) { Show("这颗星球上没有合适的泊位"); return; }
        send(new(Op.Sail, country, routeHelm));
        resume = Math.Max(resume, 1);
        Close();
    }

    void Passage()
    {
        var v = world;
        Card(206, 131, 1028, 635, v.Away ? Ports[v.Local] + "   /   交货回程" : "飞舟航线");
        Button(1095, 154, 103, 38, "返回", Close);
        d.Text(v.Away ? $"归灯谷暂停中      /      {v.InPortSeconds} 秒后自动返航" :
             $"舟板 {vessel.Count} 格       灵机 {vessel.Count(i => v.Tiles[i].B == Block.Motor)} 座       船筐 {vessel.Where(i => v.Tiles[i].B == Block.Basket).Sum(i => v.Tiles[i].Count)} 壶",
            242, 222, 575, 44, 18, White, 0, true);
        d.Text($"灵石 {v.Pack[3]}      铜钱 {v.Pack[6]}      石料 {v.Pack[2]}", 810, 222, 385, 44, 16, Gold, 2);
        PaintPlanet(atlas!);
        const int x = 243, y = 286, unit = 8;
        d.G.DrawImage(planet!, x, y, Atlas.W * unit, Atlas.H * unit);
        d.Frame(x, y, Atlas.W * unit, Atlas.H * unit, Line);
        int MapX(int i) => x + (int)((i % atlas!.Columns + .5) * Atlas.W * unit / atlas.Columns);
        int MapY(int i) => y + (int)((i / atlas!.Columns + .5) * Atlas.H * unit / atlas.Rows);
        int sx = MapX(v.Origin), sy = MapY(v.Origin);
        for (int k = 0; k < stops.Length; k++)
        {
            if (stops[k] < 0 || v.Away && k != v.Local) continue;
            int dx = MapX(stops[k]), dy = MapY(stops[k]);
            var tint = Polity[k];
            int distance = (int)Math.Sqrt((sx - dx) * (sx - dx) + (sy - dy) * (sy - dy));
            for (int i = 5; i < distance; i += 10)
            {
                int a = sx + (dx - sx) * i / distance, b = sy + (dy - sy) * i / distance;
                d.Oval(a - 3, b - 3, 7, 7, Black); d.Oval(a - 2, b - 2, 5, 5, tint);
            }
            d.Oval(dx - 8, dy - 8, 17, 17, Black); d.Oval(dx - 5, dy - 5, 11, 11, tint);
            int labelY = dy < sy + 42 ? dy - 41 : dy + 14;
            int labelX = Math.Abs(dx - sx) < 58 && Math.Abs(dy - sy) < 58 ? dx + (k == 0 ? -48 : 48) : dx;
            Tag(Math.Clamp(labelX, x + 42, x + 500), labelY, Ports[k], tint, 15);
        }
        d.Oval(sx - 9, sy - 9, 19, 19, Black); d.Oval(sx - 6, sy - 6, 13, 13, Gold);
        Tag(Math.Clamp(sx, x + 42, x + 500), sy + 14, "归灯谷", Gold, 15);
        if (!v.Away)
        {
            string problem = v.SailingProblem(vessel);
            for (int k = 0; k < stops.Length; k++)
            {
                int n = k, top = 286 + k * 176;
                d.Fill(813, top, 384, 160, Black); d.Fill(813, top, 4, 160, Polity[k]);
                d.Text(Ports[k], 835, top + 10, 145, 38, 23, Polity[k], 0, true);
                d.Text(Atlas.States[k] + (stops[k] < 0 ? "" : "  /  " + Atlas.Regions[(int)atlas!.Cells[stops[k]].Kind]), 974, top + 12, 201, 33, 16, Dim, 2);
                d.Text("每壶换 " + Rewards[k] + "    ·    关系 +3", 836, top + 42, 343, 26, 16, White);
                d.Text($"{WorksName(k)} {v.LevelAt(k)}/2   {v.NextBenefit(k)}", 836, top + 67, 347, 26, 15, Polity[k]);
                Button(836, top + 98, 339, 44, (v.PilotSeal ? "凭引航牌" : "启航") + "   /   往返 " + v.NextFare + " 灵石", () => SailTo(n), k == 0 && problem == "", "船上继续生产，归灯谷暂停");
            }
            d.Text(problem == "" ? "每港收 3 壶，只收船筐内的酒。停靠 45 秒，可提前返航。" : problem, 242, 642, 955, 41, 18, problem == "" ? White : Red, 0, true);
            d.Text(v.HasWorkshop(vessel)
                ? "酒坊备齐了工料。先交一壶，再备一壶船酒，即可在港口施工。每趟限一期。"
                : "施工需交货后另备 2 壶酒。岸上或本船有门、有顶、满铺地板且仓桶筐同室，可省 1 壶。",
                242, 685, 955, 39, 16, v.HasWorkshop(vessel) ? Mint : Dim);
        }
        else
        {
            d.Fill(813, 286, 384, 336, Black);
            d.Sprite("market_stall", 884, 393, 95);
            d.Text("收酒 " + v.Unloaded + " / " + OrderSize, 953, 307, 226, 45, 24, Gold, 0, true);
            d.Text("船筐余酒  " + v.InBaskets + " 壶", 954, 352, 222, 35, 17, White);
            d.Text("每壶换 " + Rewards[v.Local] + "    ·    关系 +3", 837, 400, 338, 42, 16, Polity[v.Local]);
            Button(836, 459, 339, 54, v.Unloaded == OrderSize ? "订单已交齐" : "从船筐交 1 壶", () => send(new(Op.Unload)), v.Unloaded < OrderSize && v.InBaskets > 0);
            Button(836, 536, 339, 54, "返航归谷   /   已付船资", () => { send(new(Op.GoHome)); page = ""; }, v.Unloaded == OrderSize);
            d.Text("订单只收船上成品筐里的米酒。也可以举起背包里的酒，右键放入筐中。", 242, 642, 955, 41, 18, White);
            d.Text(v.WorkStage == 1 ? "工事尚未交付。提前走不会扣施工用酒，下趟需重新开工。Esc 回码头。" :
                "此页暂停计时。按 Esc 继续停靠，或带着剩余货物和酿到一半的酒返航。", 242, 685, 955, 39, 16, Dim);
        }
    }

    void Market(int x, int y)
    {
        int z = tile;
        foreach (int k in new[] { -1, 1 })
        {
            d.Sprite("town_banner", x + k * z, y + z / 3, z);
            d.Sprite("spirit_lamp", x + k * z * 8, y + z / 3, z);
            d.Glow(x + k * z * 8, y - z / 4, z, C(0x8cf7df, 90));
        }
        d.Sprite(world.Local == 0 ? "street_stall_catch" : "street_stall_parts", x, y + z / 2, z * 19 / 10);
        Tag(x, y + z / 2 + 4, "右键交酒", Gold, 14);
    }

    void PortBar()
    {
        var v = world;
        d.Text("船上背包", 20, Bottom + 6, 117, 36, 17, Gold, 0, true);
        d.Text($"船筐 {v.InBaskets} 壶    /    已交 {v.Unloaded} 份", 145, Bottom + 7, 238, 34, 15, White);
        Button(388, Bottom + 8, 194, 32, "交 1 壶   ·   " + Rewards[v.Local], () => send(new(Op.Unload)), v.InBaskets > 0 && v.Unloaded < OrderSize, "只取船上成品筐里的酒", 14);
        Button(598, Bottom + 8, 143, 32, "返航  G", OpenPassage, false, "回到原泊位，不再扣灵石", 15);
        if (hand < 0 && !v.FinishedHere) Button(751, Bottom + 8, 313, 32, $"E    {WorkAction()}    ·    留酒 {v.WorkCost} 壶",
            Commission, v.Unloaded > 0 && v.InBaskets >= v.WorkCost, "现场施工只消耗船筐里的酒", 15);
        else d.Text(hand < 0 ? "工事已交付    ·    G 可返航" : "手持 " + Book.Items[hand] + "   /   Esc 放下", 752, Bottom + 7, 309, 32, 14, Dim, 2);
    }

    string WorkAction() => (world.Local, world.WorkStage) switch
    {
        (0, 0) => "开西闸", (0, 1) => "接东渠", (1, 0) => "点军炉", _ => "落锤"
    };
    void Commission()
    {
        if (!world.Away || !Live) return;
        Clear();
        int at = world.WorkSite;
        if (X(at) < tile || X(at) > Edge - tile || Y(at) < Top + 2 * tile || Y(at) > Bottom - tile)
        { cx = at % W; cy = at / W; Pan(0, 0); }
        send(new(Op.Quay, 0, at));
    }
    void QuayPanel(int y)
    {
        var v = world;
        d.Fill(1096, y, 328, 121, Black);
        d.Text($"{WorksName(v.Local)}   {v.WorkLevel}/2", 1106, y + 5, 195, 29, 17, Gold, 0, true);
        d.Text(v.FinishedHere ? "已交工" : v.Equipped ? "酒坊省 1 壶" : "未备工料", 1290, y + 6, 122, 27, 15, Mint, 2);
        string effect = v.FinishedHere && v.WorkLevel == 1 ? v.Local == 0 ? "已接通 · 灌溉距离 4 格" : "已交付 · 弩台伤害 19" : v.NextBenefit(v.Local);
        d.Text(effect, 1107, y + 35, 300, 26, 16, White);
        if (v.FinishedHere)
        {
            d.Text(v.WorkLevel == MaxWorks ? "工事完备，返航后常驻生效" : "本趟已交工，下趟再修第二期", 1108, y + 70, 300, 33, 16, Mint);
            return;
        }
        if (v.Local == 1 && v.WorkStage == 1)
        {
            d.Fill(1109, y + 65, 298, 8, Line);
            d.Fill(1109 + 298 * v.LowHeat / 80, y + 65, 298 * (v.HighHeat - v.LowHeat) / 80, 8, Mint);
            d.Fill(1107 + 298 * v.Heat / 80, y + 61, 5, 16, Gold);
        }
        string action = v.Unloaded == 0 ? "先在市集交 1 壶酒" :
            v.Foreman?.Task == "赴工" ? v.Foreman.Name + "前往工位" :
            v.WorkStage == 1 && v.InBaskets < v.WorkCost ? $"等船筐装满 {v.WorkCost} 壶再按 E" :
            v.Local == 1 && v.WorkStage == 1 ? v.HotEnough ? "火候正好，按 E 落锤" : "游标进入青色区时按 E" :
            $"按 E {WorkAction()}，完工用酒 {v.WorkCost} 壶";
        Button(1108, y + 80, 303, 33, action, () => { if (v.Unloaded == 0) send(new(Op.Unload)); else Commission(); },
            v.Unloaded == 0 ? v.InBaskets > 0 : v.InBaskets >= v.WorkCost && (v.Local == 0 || v.WorkStage == 0 || v.HotEnough),
            v.Unloaded == 0 ? "从船筐交 1 壶给市集" : "按 E 赴工。酒不够或提前离港均不收费", 15);
    }
}
