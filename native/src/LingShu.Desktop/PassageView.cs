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
                d.Text("每壶换 " + Rewards[k] + "    ·    关系 +3", 836, top + 50, 343, 39, 16, White);
                Button(836, top + 98, 339, 44, "启航   /   往返 " + Fare + " 灵石", () => SailTo(n), k == 0 && problem == "", "船上继续生产，归灯谷暂停");
            }
            d.Text(problem == "" ? "每港收 3 壶，只收船筐内的酒。停靠 45 秒，可提前返航。" : problem, 242, 642, 955, 41, 18, problem == "" ? White : Red, 0, true);
            d.Text("使用最近的船舵。船坊随船运转，原基地暂停。返航后仍停在原处。", 242, 685, 955, 39, 16, Dim);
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
            d.Text("此页暂停计时。按 Esc 继续停靠，或带着剩余货物和酿到一半的酒返航。", 242, 685, 955, 39, 16, Dim);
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
        d.Sprite("market_stall", x, y + z / 2, z * 17 / 10);
        Tag(x, y - z - 35, Ports[world.Local] + " · 右键交酒", Gold, 14);
    }

    void PortBar()
    {
        var v = world;
        d.Text("船上背包", 20, Bottom + 6, 117, 36, 17, Gold, 0, true);
        d.Text($"船筐 {v.InBaskets} 壶    /    已交 {v.Unloaded} 份", 145, Bottom + 7, 238, 34, 15, White);
        Button(388, Bottom + 8, 194, 32, "交 1 壶   ·   " + Rewards[v.Local], () => send(new(Op.Unload)), v.InBaskets > 0 && v.Unloaded < OrderSize, "只取船上成品筐里的酒", 14);
        Button(598, Bottom + 8, 143, 32, "返航  G", OpenPassage, false, "回到原泊位，不再扣灵石", 15);
        d.Text(hand < 0 ? "客港停靠中    ·    暂不能建造" : "手持 " + Book.Items[hand] + "   /   Esc 放下", 752, Bottom + 7, 309, 32, 14, Dim, 2);
    }
}
