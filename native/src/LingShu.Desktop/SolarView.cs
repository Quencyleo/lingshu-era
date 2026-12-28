namespace LingShu.Desktop;

sealed partial class View
{
    int starPick = 1;
    public bool OnChart => page == "solar";
    static readonly (int orbit, int degrees, int r, int rgb)[] orbits = [
        (187,-17,22,0x339bd1),(0,0,9,0xdfdfcd),(130,-121,19,0xe5ab67),(73,138,12,0xa1977d),
        (237,70,18,0xd3653e),(289,164,41,0xd89e77),(341,-143,33,0xe4bf85),(396,-59,24,0x75cfcc),(449,30,22,0x4d7fda)
    ];
    const int SunX = 488, SunY = 417;
    static Point StarPosition(int k)
    {
        if (k == 1) { var p = StarPosition(0); return new(p.X + 47, p.Y - 74); }
        var (radius, angle, _, _) = orbits[k]; double t = angle * Math.PI / 180;
        return new(SunX + (int)(radius * Math.Cos(t)), SunY + (int)(radius * .733 * Math.Sin(t)));
    }
    void SolarOpen()
    {
        if (!world.Solar || world.Away) { Show(world.Away ? "回谷后再调度星际船队" : "太阳系战役请在地球地图包开局"); return; }
        Clear(); roofs = false; page = "solar"; var n = world.Network;
        starPick = n.Target != 0 ? n.Target : Enumerable.Range(1, 8).FirstOrDefault(i => !n.Linked(i), 1);
    }
    void SolarKey(Keys k)
    {
        switch (k)
        {
            case Keys.Escape: case Keys.J: page = ""; return;
            case Keys.B: send(new(Op.RaiseArc)); return;
            case Keys.F5: send(new(Op.Save, 1)); return;
            case Keys.Space: send(new(Op.Speed, world.Pace == 0 ? 1 : 0)); return;
            case Keys.D1: send(new(Op.Speed, 1)); return;
            case Keys.D2: send(new(Op.Speed, 2)); return;
            case Keys.D4: send(new(Op.Speed, 4)); return;
            case Keys.Left: starPick = (starPick + 8) % 9; return;
            case Keys.Right: starPick = (starPick + 1) % 9; return;
        }
    }

    void PlanetPin(int i)
    {
        var n = world.Network; var pos = StarPosition(i);
        int x = pos.X, y = pos.Y;
        var (_, _, r, rgb) = orbits[i];
        bool active = starPick == i;
        var light = n.Threat == i && i != 0 ? Red : n.Linked(i) ? Mint : n.Cut(i) ? Red : Dim;
        int w = Math.Max(37, r + 9);
        bool over = Hot(x - w, y - r - 7, 2 * w, 2 * r + 44, () => starPick = i);
        if (i == 6) d.G.DrawEllipse(d.Pen(C(0xb79168), 6), x - 55, y - 15, 110, 30);
        d.Glow(x, y, r * 2, C(rgb, active ? 129 : 64));
        for (int j = -r; j <= r; j += 2)
        {
            int reach = (int)Math.Sqrt(r * r - j * j);
            for (int k = -reach; k <= reach; k += 2)
            {
                double u = k / (double)r, v = j / (double)r;
                double z = Math.Sqrt(Math.Max(0, 1 - u * u - v * v));
                double shade = Math.Clamp(.64 * z - .51 * u - .43 * v, 0, 1);
                int tint = rgb;
                int f = Atlas.Hash(k, j, i);
                if (i == 0 && Atlas.Noise(u * 3, v * 3, 903) > .49) tint = 0x8bb05a;
                if (i == 0 && Math.Abs(v) > .83) tint = 0xe7ece2;
                if (i == 5 || i == 6)
                {
                    int band = (int)((j + 65 + Math.Sin(k * .07) * 3) / 5);
                    if (band % 3 == 0) tint = 0xf1dac0; else if (band % 5 == 0) tint = 0x995337;
                }
                double l = Math.Round((shade * .82 + f % 8 * .027) * 10) * .1;
                d.Fill(x + k, y + j, 2, 2, Mix(C(0x182238), C(tint), l));
            }
        }
        if (i == 6) d.G.DrawArc(d.Pen(C(0xf1d198), 6), x - 55, y - 15, 110, 30, 0, 180);
        if (active || over || n.Threat == i && i != 0) d.G.DrawEllipse(d.Pen(active ? Gold : light, 2), x - r - 6, y - r - 6, 2 * r + 12, 2 * r + 12);
        Tag(x, y + r + 11, SolarNetwork.Nodes[i].Name + (n.Guard == i && i > 0 ? " · 护" : ""), active ? Gold : light, 15);
    }

    void Dispatch(int id, bool treaty)
    {
        var issue = world.FlightIssue(id, treaty);
        if (issue != "") { Show(issue); return; }
        send(new(Op.Outpost, id, treaty ? 1 : 0));
        if (world.Pace == 0) send(new(Op.Speed, 1));
    }

    void SolarDraw()
    {
        var v = world; var n = v.Network;
        int target = starPick;
        var node = SolarNetwork.Nodes[target];
        d.Fill(0, 0, Width, Height, C(0x091422));
        d.Glow(444, 435, 570, C(0x1b6270, 94));
        for (int i = 0; i < 890; i++)
        {
            int r = Atlas.Hash(91, i, 2026);
            d.Fill(r % Width, 93 + r / 3361 % 700, i % 5 == 0 ? 2 : 1, 1, C(0xbedaf4, 35 + r % 126));
        }
        d.Text("太阳系", 41, 16, 203, 58, 38, Gold, 0, true, true);
        d.Text($"地球   /   第 {v.Day} 日      ·      航线 {n.Active}/8      ·      补给 {n.Supply}/50      ·      日冕阵 {v.ArcPieces}/12", 209, 24, 617, 46, 17, White);
        Button(889, 25, 109, 40, v.Pace == 0 ? "开始 ▸" : "暂停", () => SolarKey(Keys.Space), v.Pace == 0);
        for (int k = 0; k < 3; k++) { int s = 1 << k; Button(1008 + 62 * k, 25, 55, 40, s + "×", () => send(new(Op.Speed, s)), v.Pace == s); }
        Button(1216, 25, 188, 40, "J   回到地面", () => SolarKey(Keys.J));
        d.Rule(40, 83, 1400, 83, Line);
        d.G.SmoothingMode = SmoothingMode.AntiAlias;
        foreach (var (r, _, _, _) in orbits) if (r > 0) d.G.DrawEllipse(d.Pen(C(0x638e98, 105)), SunX - r, SunY - r * .733f, r * 2, r * 1.466f);
        var earth = StarPosition(0); d.G.DrawEllipse(d.Pen(C(0x8aa9ac, 106)), earth.X - 88, earth.Y - 88, 176, 176);
        for (int i = 1; i < 9; i++)
        {
            int parent = SolarNetwork.Nodes[i].Parent;
            var p = StarPosition(parent); var q = StarPosition(i);
            d.G.DrawLine(d.Pen(n.Linked(i) ? Mint : n.Cut(i) ? Red : n.Target == i ? Gold : C(0x6f8e95, 84), n.Linked(i) ? 2 : 1), p, q);
            if (n.Target == i)
            {
                float t = 1 - n.Remaining / (n.Cut(i) ? 20f : n.Duration(i));
                int x = (int)(p.X + t * (q.X - p.X)), y = (int)(p.Y + t * (q.Y - p.Y));
                d.Glow(x, y, 24, Gold); d.Oval(x - 5, y - 5, 10, 10, White);
            }
        }
        d.Glow(SunX, SunY, 136, C(0xff894c, 198));
        d.Oval(SunX - 36, SunY - 36, 72, 72, C(0xf8a846)); d.Glow(SunX - 7, SunY - 6, 44, C(0xffffcb));
        for (int i = 0; i < 12; i++) d.G.DrawArc(d.Pen(i < v.ArcPieces ? Mint : Line, 4), SunX - 45, SunY - 45, 90, 90, i * 30 - 90, 25);
        d.G.SmoothingMode = SmoothingMode.None;
        for (int i = 0; i < 9; i++) PlanetPin(i);
        d.Text("太阳", SunX - 37, SunY + 48, 74, 24, 14, Gold, 1);
        d.Text("航路示意   ·   非等比例    /    选择星体调度，时间与地面同步", 48, 745, 772, 30, 15, Dim);
        d.Fill(962, 111, 444, 666, JadePanel); d.Trim(962, 111, 444, 666, Line);
        d.Text(node.Name, 988, 130, 244, 54, 32, Gold, 0, true, true);
        d.Text(n.Status(target), 1223, 137, 151, 38, 18, n.Linked(target) ? Mint : White, 2, true);
        d.Text(node.Work, 988, 189, 387, 36, 19, White, 0, true);
        d.Text(node.Yield, 988, 227, 388, 33, 17, Mint);
        string route = target == 0 ? "地球为全部航线的起点" : $"上游 {SolarNetwork.Nodes[node.Parent].Name}    /    日冕 {node.Mirrors} 段    /    航行 {n.Duration(target) / 10d:0.0} 秒";
        d.Text(route, 988, 275, 392, 38, 16, Dim);
        d.Rule(990, 321, 1375, 321, Line);
        d.Text($"米 {v.Pack[0]}    石 {v.Pack[2]}    灵石 {v.Pack[3]}    酒 {v.Pack[5]}    钱 {v.Pack[6]}", 987, 333, 388, 40, 16, White);
        if (target != 0 && (!n.Own(target) || n.Cut(target)))
        {
            bool repair = n.Cut(target);
            string problem = v.FlightIssue(target, false);
            string alt = v.FlightIssue(target, true);
            Button(987, 386, 391, 44, repair ? "抢修航线 · 1 石料" : $"工程船   /   {node.Cost} 石料、1 灵石、1 补给", () => Dispatch(target, false), problem == "", problem);
            if (!repair) Button(987, 438, 391, 44, "商队签约   /   1 酒、4 钱、1 补给", () => Dispatch(target, true), false, alt);
            d.Text(n.Target != 0 ? $"{SolarNetwork.Nodes[n.Target].Name}船队   ·   还需 {(n.Remaining + 9) / 10} 秒" : problem != "" && alt != "" ? problem : "用母港飞舟作船坞，派出一支船队", 989, 488, 390, 36, 15, problem != "" ? Gold : Dim);
        }
        else
        {
            d.Para(target == 0 ? "月球先供水，再接通金星与火星。绿线为已通航，红线需要派船抢修。" :
                n.Linked(target) ? "护航队只能守住一条航线。上游停航时，下游也会停产。看下一期袭扰目标再派人。" : "请先抢修上游红色断点。", 989, 385, 389, 79, 17, White);
            if (target != 0) Button(988, 468, 389, 47, n.Guard == target ? "正在护航" : "派驻护航队", () => send(new(Op.Escort, target)), n.Guard == target);
        }
        Button(987, 542, 391, 44, v.ArcPieces < 12 ? "B   建造一段日冕阵    /    2 石料、1 灵石" : "日冕阵已合拢   ·   每晨修灯", () => SolarKey(Keys.B), false, v.ArcIssue());
        Button(987, 595, 391, 44, "装船    /    3 份稻米换 9 补给", () => send(new(Op.Provision)));
        string danger = n.Threat > 0 ? "袭扰 " + SolarNetwork.Nodes[n.Threat].Name : "暂无袭扰";
        d.Text($"每期 产 {n.Income} 耗 {n.Active}    ·    {(n.Bases == 1 && n.Target == 0 ? "等待启航" : n.Due + " 秒   " + danger)}", 987, 648, 394, 40, 16, n.Threat != 0 && n.Guard != n.Threat ? Red : Mint);
        Button(987, 696, 391, 46, n.Threat == 0 ? "护航队待命" : n.Guard == n.Threat ? "已部署到受威胁航线" : "派护航队前往" + SolarNetwork.Nodes[n.Threat].Name, () => { if (n.Threat != 0) send(new(Op.Escort, n.Threat)); }, n.Threat != 0 && n.Guard != n.Threat);
        d.Fill(37, 797, 1369, 74, C(0x172e37)); d.Text("称霸太阳系", 58, 810, 196, 48, 24, Gold, 0, true, true);
        d.Text(n.Crowned ? "已完成 · 可继续经营" : $"合拢日冕阵，保持八条航线畅通，守住地球    /    连续 {n.Streak} 期，共需 3 期", 239, 813, 900, 43, 18, White);
        d.Text(v.Foes.Count > 0 ? "地球遇袭，按 J 回防" : !v.HasDock() ? "需造船：8 舟板、1 舵、2 灵机" : n.Bases == 1 && n.Target == 0 ? "从月球出发" : "每期 20 秒", 1071, 811, 305, 48, 16, v.Foes.Count > 0 ? Red : Mint, 2, true);
    }
}
