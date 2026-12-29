namespace LingShu.Desktop;

sealed partial class View
{
    void Tag(int x, int y, string s, Color tint, int px = 13)
    {
        int w = px * s.Length + 16;
        d.Fill(x - w / 2, y, w, px + 9, C(0x0b1d21, 219)); d.Fill(x - w / 2, y + px + 8, w, 1, tint);
        d.Text(s, x - w / 2, y, w, px + 7, px, tint, 1, true);
    }
    void Map()
    {
        var v = world; Bake();
        int z = tile, h = z / 2, hover = CellAt(mouse.X, mouse.Y);
        d.G.SetClip(new Rectangle(0, Top, Edge, Bottom - Top));
        d.Fill(0, Top, Edge, Bottom - Top, Black);
        d.G.DrawImage(terrain!, X(0) - h, Y(0) - h, W * z, H * z);
        int night = Math.Clamp(Math.Min(v.Clock - 343, DayTicks - v.Clock) * 2, 0, 124);
        if (v.Clock >= DayTicks && v.Foes.Count > 0) night = 115;
        if (roofs && roofBox.Contains(mouse)) hover = -1;
        if (night > 0) d.Fill(0, Top, Edge, Bottom - Top, C(0x131b48, night));
        else { d.Glow(200, 170, 480, C(0xffdb84, 48)); d.Glow(840, 690, 420, C(0x64cfb9, 30)); }
        int s = anim / 150;
        if (v.Away) PortLandscape();
        bool build = !tool.IsRoofOrder() && tool is not (Block.None or Block.Lightning or Block.Heal or Block.Fix);
        for (int i = 0; i < W * H; i++)
        {
            var t = v.Tiles[i]; int x = X(i), y = Y(i);

            if (x < -z || x > Edge + z || y < Top - z || y > Bottom + z * 2) continue;
            if (t.T == Terrain.Water && t.B == Block.None && (!v.Away || i / W >= 12 || i % W is > 15 and < 27))
            {
                int a = Atlas.Hash(i, s / 7, 3);
                d.Fill(x - h + a % z, y + a % 13, 5 + a % 8, 2, C(0x87f1ec, 126));
            }
            if (t.F == Base.Deck) Rim(i, x, y);
            if (t.B == Block.Door) DoorInUse(i, x, y);
            if (build && v.Indoor(i)) d.Fill(x - h, y - h, z, z, C(0x82ffbe, 38));
            if (build) d.Frame(x - h, y - h, z + 1, z + 1, C(0xe8ead9, 46));
            if (t.Mark) { d.Frame(x - h + 1, y - h + 1, z - 2, z - 2, Gold, 2); d.Sprite("i_tool_pick", x, y + 8, 22); }
            if (t.B == Block.None || t.B is Block.Bridge or Block.Wall or Block.Door) continue;
            int foot = y + h - 1;
            if (t.B == Block.Lamp)
            {
                if (v.Away) { Market(x, y); continue; }
                if (v.LampArmor > 0) d.G.DrawEllipse(d.Pen(C(0x97e9db, 195), 3), x - z, y - z - h, 2 * z, 2 * z);
                d.Glow(x, y - 10, night > 0 ? 155 : 100, C(0xffc35d, 156)); d.Oval(x - h, y + 7, z, 13, C(0x031614, 100));
                d.Sprite("spirit_lamp", x, foot, z * 4 / 3); d.Sprite("campfire_" + s % 4, x - z + 6, foot, z * 3 / 4);
                if (night > 0) { d.Sprite("spirit_lamp_lit", x, foot, z * 4 / 3); d.Sprite("campfire_" + s % 4 + "_lit", x - z + 6, foot, z * 3 / 4); }
                d.Glow(x, y - 18, 24, C(0x7cfbf6, 174)); continue;
            }
            if (t.B.Relic()) continue;
            if (t.B != Block.Farm) d.Oval(x - h + 3, y + 7, z - 6, 11, C(0x12131d, 104));
            if (t.B == Block.Farm)
            {
                if (v.TideLevel > 0 && v.Wet(i))
                {
                    d.Fill(x - h, foot - 3, z, 4, C(0x368fa0));
                    d.Fill(x - h + (s + i) % Math.Max(1, z - 9), foot - 2, 9, 1, Mint);
                }
                d.Sprite("rice_" + (t.Count > 0 ? 4 : 1 + t.Work / 160), x, foot, z);
            }
            else if (t.B == Block.Keg && t.Work > 0) d.Sprite("ferment_barrel_" + (s / 3 % 2), x, foot, z);
            else Icon(t.B, x, foot, t.B == Block.Tower ? z * 5 / 4 : z);
            if (t.B == Block.Tower && v.ForgeLevel > 0) d.Sprite("i_horn_longbow", x + h / 2, foot, z / 2);
            if (t.B == Block.Keg && t.Work > 0) { d.Glow(x, y - 10, z, C(0xffce70, 98)); d.Bar(x - h + 2, y + h - 5, z - 4, 5, t.Work, 360, Gold); }
            if (t.Count > 0 && t.B != Block.Farm) { d.Fill(x + 3, y - 7, 19, 18, Black); d.Text(t.Count.ToString(), x + 2, y - 8, 21, 19, 13, Gold, 1, true); }
        }
        RoofLayer();
        if (v.Away) QuaySites();
        if (hover >= 0 && page == "" && v.Event == null && v.Victory == 0)
        {
            int x = X(hover), y = Y(hover);
            Color tint = tool == Block.None ? Gold : v.Buildable(hover, tool) && v.Afford(tool) ? Mint : Red;
            d.Fill(x - h, y - h, z, z, Color.FromArgb(67, tint)); d.Frame(x - h, y - h, z, z, tint, 2);
            int r = tool == Block.Tower || tool == Block.None && v.Tiles[hover].B == Block.Tower ? 5 : tool == Block.Lightning || tool == Block.Heal ? 2 : 0;
            if (r > 0) d.G.DrawEllipse(d.Pen(Color.FromArgb(180, tint), 2), x - z * r, y - z * r, z * r * 2, z * r * 2);
        }
        for (int i = 0; i < W * H; i++)
        {
            ref var c = ref v.Tiles[i]; int x = X(i), y = Y(i);

            if (x < 0 || x >= Edge || y < Top || y >= Bottom + 40) continue;
            if (c.B == Block.Helm) Tag(x, y - h - 25, v.Away ? "返航 · G" : helm == i ? "移泊中" : "走商 · G", Gold);
            if (c.B.Relic() && c.Count == 0) Tag(x, y + h - 8, Book.Plans[c.B].Name, Gold);
            if (c.B == Block.Lamp && !v.Away && !v.People.Any(p => p.Trip == 0 && p.At == i)) Tag(x, y - h - 44, "归灯 " + v.Lamp, Mint);
            if (c.B == Block.Keg)
            {
                string label = c.Count > 0 ? "酒熟了" : c.Work > 0 ? $"{(360 - c.Work + v.Rate[i] * 10 - 1) / (v.Rate[i] * 10)} 秒" : "酒桶";
                if (i != lessonTile || lesson is not (Lesson.Rice or Lesson.Keg))
                    if (hand == 0 || hover == i || c.Work > 0 || c.Count > 0) Tag(x, y - h - 23, label, hand == 0 || c.Count > 0 ? Gold : White);
                if (hand == 0 && c.Work == 0 && c.Count == 0) d.Frame(x - h, y - h, z, z, Gold, 2);
            }
            if (c.B is Block.Store or Block.Basket && z >= 42 && (hand == 0 || hover == i)) Tag(x, y - h - 23, c.B == Block.Store ? "仓" : "筐", Mint, 12);
        }
        if (v.Trader is Merchant m)
        {
            var (x, y) = Tween(m.At, m.Prev, m.Step, 5);
            d.Oval(x - h, y + 6, z, 13, C(0x182521, 151));
            d.Sprite("market_stall", x, y + h, z * 3 / 2); d.Sprite("town_banner", x - z / 3, y + 6, z * 2 / 3);
            Tag(Math.Clamp(x, 85, Edge - 85), y - h - 26, Atlas.States[m.Country] + " · " + m.Task, Polity[m.Country], 12);
        }
        foreach (var bot in v.Bots)
        {

            var (x, y) = Tween(bot.At, bot.Prev, bot.Step, 4);
            d.Oval(x - 16, y + 10, 32, 9, C(0x11221d, 135)); Bot(x, y - 9, z, s % 2 * 2);
            if (bot.Cargo != 0) d.Sprite(bot.Cargo < 0 ? "i_rice" : "i_spirit_wine", x + 14, y + 15, 21);
        }
        if (v.Foes.Count > 0) ThreatGround();
        foreach (var e in v.Foes)
        {
            var (x, y) = Tween(e.At, e.Prev, e.Step, 7);
            d.Oval(x - h, y + 4, z, 15, C(0x561c26, 182)); int w = e.Type == 2 ? z * 2 : z;
            d.Sprite(e.Type switch { 2 => "boss_crystal_dragon", 1 => "shadow_fiend", _ => "raider" }, x, y + h, w);
            d.Bar(x - h, y + h - w - 6, z, 5, e.Hp, e.Max, Red);
            if (e.Windup > 0)
                Tag(Math.Clamp(x, 66, Edge - 66), Math.Max(Top + 2, y + h - w - 34),
                    $"{ThreatName(e.Type)} {e.Windup / 10d:0.0}", Red, 14);
        }
        foreach (var p in v.People.Where(a => a.Trip == 0).OrderBy(a => a.At / W))
        {

            var (x, y) = Tween(p.At, p.Prev, p.Step, 4);
            d.Oval(x - z / 3, y + 8, z * 2 / 3, 10, C(0x0b1318, 145));
            if (p.Id == selected) d.G.DrawEllipse(d.Pen(Gold, 2), x - h + 1, y + 6, z - 2, 14);
            int frame = p.Step > 0 ? (p.Step + 1) % 4 : 0;
            d.Sprite($"p{p.Id}_{p.Dir}_{frame}", x, y + h - 1, p.Hp > 0 ? z : z * 2 / 3);
            if (p.Parry > 0 && p.Able)
            {
                d.G.DrawEllipse(d.Pen(Mint, 3), x - h - 6, y - h - 6, z + 12, z + 12);
                d.Sprite("voyage_guard", x + z / 3, y + h, z * 2 / 3);
            }
            if (p.Vigor > 0)
            {
                d.G.DrawEllipse(d.Pen(Gold, 2), x - h - 2, y - h - 6, z + 4, z + 6);
                d.Bar(x - h, y + h + 4, z, 4, p.Vigor, WineTicks, Gold);
            }
            bool nearHull = v.Away || p.At >= W && v.Tiles[p.At - W].B.Boundary();
            if ((!nearHull && z >= 34 || p.Id == selected) && v.Foes.Count == 0 || p.At == hover || p.Hp <= 0)
                Tag(Math.Clamp(x, 37, Edge - 37), !nearHull || v.Away && p.At / W != 15 ? y - h - 29 : y + h + 4,
                    p.Hp > 0 ? p.Name : "待救", p.Hp <= 0 ? Red : p.Id == selected ? Gold : White, 12);
            if (p.Hp < 100) d.Bar(x - h, y + h - 1, z, 4, p.Hp, 100, p.Hp > 40 ? Mint : Red);
        }
        if (v.Away) DrawNeighbor();
        BrewMarker();
        long stamp = Environment.TickCount64;
        foreach (var f in v.Fx)
        {
            int life = (int)Math.Min(f.Life, 12 - (stamp - f.Born) / 100);
            if (life <= 0 || f.Kind == 0 && (hover == f.At || f.At == lessonTile || v.Speed == 0 ||
                v.Tiles[f.At].B == Block.Keg)) continue;
            int x = X(f.At), y = Y(f.At);
            Color color = f.Kind is 1 or 4 ? Mint : f.Kind is 2 or 5 ? Red : Gold;
            WatchEffect(f, x, y, life);
            if (f.From >= 0 && life > 8)
            {
                d.Rule(X(f.From), Y(f.From), x, y, color, 2);
                d.Glow(x, y, 36, Color.FromArgb(165, color));
            }
            if (v.Foes.Count != 0 && life <= 8 && v.Fx.Any(later => later.Life > f.Life && later.At == f.At)) continue;
            int a = y - 24 - (12 - life) * 3;
            d.Text(f.Label, x - 69, a + 2, 140, 26, 16, Black, 1, true); d.Text(f.Label, x - 70, a, 140, 26, 16, color, 1, true);
        }
        for (int n = 0; n < 30; n++)
        {
            int x = (n * 193 + anim / 70) % Edge, y = Top + (n * 109 + (int)(Math.Sin(n + anim * .001) * 18) + 60) % (Bottom - Top);
            d.Fill(x, y, 3, 2, C(night > 0 ? 0xffe496 : 0xffd2bf, 155));
        }
        Berth(hover);
        d.G.ResetClip();
        if (v.Raid)
        {
            string warning = (v.Front % W == 0 ? "西道" : "东道") + (v.Clock < Dark ? $" · {(Dark - v.Clock + 9) / 10} 秒后来袭" : v.Foes.Count == 0 ? " · 已肃清" : $" · {v.Foes.Count} 敌");
            Tag(v.Front % W == 0 ? 100 : Edge - 100, Top + 17, warning, v.Clock > Dark - 90 ? Red : Gold, 15);
        }
        RoofControls();
        if (Live && hover >= 0 && helm < 0 && !(v.Away && neighborHit.Contains(mouse))) TileInfo(hover);
        else if (Live && v.Pace == 0 && helm < 0) Tag(v.Shipyard ? 198 : Edge / 2, Bottom - 43, v.Away ? "已暂停   空格继续   ·   G 返航" : v.Shipyard ? "已暂停   空格开工   ·   G 走商" : "已暂停   空格开始   ·   可先安排建造和投料", Gold, 15);
    }
    (int, int) Tween(int i, int prev, int n, int t)
    {
        if (prev < 0 || n <= 0 || Dist(i, prev) != 1) return (X(i), Y(i));
        n = Math.Min(n, t);
        return (X(i) + (X(prev) - X(i)) * n / t, Y(i) + (Y(prev) - Y(i)) * n / t);
    }
    void TileInfo(int i)
    {
        var v = world; var t = v.Tiles[i];
        string room = v.Indoor(i) ? $"室内 ×{v.Rate[i] * .5:0.0}" : v.Covered[i] ? "棚下 ×1" : v.Rooms[i] < 0 ? "承重" : v.Tiles[i].Roof == Ceiling.Covered ? "缺支撑" : "露天";
        string obj = v.Away && i == Home ? Ports[v.Local] : t.B != Block.None ? Book.Plans[t.B].Name : t.F == Base.Deck ? "舟板" : t.F == Base.Floor ? "地板" : Book.Land[(int)t.T];
        string action = t.B switch
        {
            Block.Keg => t.Count > 0 ? "空手右键收酒" : t.Work > 0 ? "发酵中  " + t.Work * 100 / 360 + "%" : "左键举米  →  右键入桶",
            Block.Store => $"存米 {t.Count} · 持米右键存，空手取回",
            Block.Basket => $"成酒 {t.Count} · 空手右键收回",
            Block.Farm => v.Covered[i] ? "缺少日照 · 按 R 留空" : (v.Wet(i) ? $"灌溉 +{3 + v.WaterBonus} 米  " : "") + (t.Count > 0 ? "右键收稻" : "生长 " + t.Work * 100 / 480 + "%"),
            Block.Tower => $"弩伤 {v.TowerDamage} · 射程 5 格",
            Block.Altar => "右键派人修行 · 自动凝灵",
            Block.Bed => "右键派人休息",
            Block.Lamp when v.Away => "市集 · 空手右键交酒，G 返航",
            Block.Helm => v.Away ? "G 返航" : "G 走商 · F 移泊 · 右键远航结局",
            _ when t.B.Relic() => t.Count > 0 ? "遗迹已探尽" : "右键派人离谷 26 秒",
            _ when t.B.Boundary() => "墙与门可封闭房间",
            _ when t.T == Terrain.Water => "建栈桥连通两岸",
            _ when t.T != Terrain.Grass => "右键派人开采",
            _ => "右键驻守 · 点自主可召回"
        };
        var bot = v.Bots.Find(a => a.At == i);
        if (v.Away && i == v.WorkSite && !v.FinishedHere)
            action = $"空手右键或 E {WorkAction()} · 先交一壶";
        if (bot != null) action = "机关人 · " + bot.Task;
        if (hand >= 0) action = "手持" + Book.Items[hand] + " · 右键使用    Esc 放下";
        if (tool != Block.None) action = "右键 " + Book.Plans[tool].Name + "   ·   Esc 收起";
        string info = $"{obj}    {room}    |    {action}";
        d.Fill(15, Bottom - 45, Math.Min(670, info.Length * 15 + 27), 33, C(0x081a20, 229));
        d.Text(info, 26, Bottom - 46, 640, 34, 15, White);
    }
}
