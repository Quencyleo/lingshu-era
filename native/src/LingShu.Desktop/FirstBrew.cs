namespace LingShu.Desktop;

sealed partial class View
{
    enum Lesson { None, Rice, Keg, Wall, Start, Brew, Take }
    Lesson lesson;
    int lessonTile;

    // Derive the next action from the playable world. A reload, teardown or a different
    // construction order must not leave a permanent tutorial flag behind.
    void CheckBrew()
    {
        var v = world;
        lesson = Lesson.None; lessonTile = -1;
        if (!Live || v.Away || v.Shipyard || v.Sales != 0 || v.Pack[5] > 0 || v.Bots.Count > 0 ||
            v.Foes.Count > 0 || v.People.Any(p => p.Hp <= 0) || helm >= 0 || roofs || v.Day > 1) return;
        int i = Array.FindIndex(v.Tiles, c => c.B == Block.Keg && c.Count > 0);
        if (i >= 0) { lesson = Lesson.Take; lessonTile = i; return; }
        if (v.Produced > 0) return;
        int gap = Pos(17, 13);
        i = Array.FindIndex(v.Tiles, c => c.B == Block.Keg && c.Work > 0);
        if (i < 0)
        {
            i = Array.FindIndex(v.Tiles, c => c.B == Block.Keg);
            if (i < 0 || v.Pack[0] < 2) return;
            lesson = hand == 0 ? Lesson.Keg : Lesson.Rice;
        }
        else if (i == Pos(17, 11) && v.Rooms[i] == 0 && v.Buildable(gap, Block.Wall) && v.Afford(Block.Wall) && v.Tiles[gap].B == Block.None)
        {
            lesson = Lesson.Wall; i = gap;
        }
        else lesson = v.Pace == 0 ? Lesson.Start : Lesson.Brew;
        lessonTile = i;
    }

    void BrewGuide()
    {
        var v = world;
        var c = v.Tiles[lessonTile];
        int seconds = (360 - c.Work + v.Rate[lessonTile] * 10 - 1) / (v.Rate[lessonTile] * 10);
        string hint = lesson switch
        {
            Lesson.Rice => "左键选米，再右键点酒桶。",
            Lesson.Keg => "右键点酒桶，投 2 份稻米。",
            Lesson.Wall when tool == Block.Wall => "右键补上门左的空格，再按空格。",
            Lesson.Wall => "点木墙补缺口，酿酒 18 秒变 9 秒。",
            Lesson.Start => $"空格开工，{seconds} 秒后取酒。",
            Lesson.Brew => $"还需 {seconds} 秒。到时空手右键取酒。",
            _ => hand >= 0 || tool != Block.None ? "按 Esc 收起，再右键点熟酒桶。" : "空手右键点酒桶，取出米酒。"
        };
        int current = lesson is Lesson.Start or Lesson.Brew ? 3 : lesson == Lesson.Take ? 4 : (int)lesson - 1;
        string[] steps = ["选米", "投桶", "木墙", v.Pace == 0 ? "开工" : "酿酒", "取酒"];
        d.Text("第一壶米酒", 1110, 92, 197, 31, 19, Gold, 0, true);
        d.Text(v.Pace == 0 ? "已暂停" : "酿制中", 1310, 93, 100, 29, 15, v.Pace == 0 ? Gold : Mint, 2);
        for (int i = 0; i < steps.Length; i++)
        {
            int x = 1112 + i * 61;
            bool now = i == current;
            if (now) Button(x, 126, 53, 34, steps[i], FocusBrew, true, "点击定位并准备此步操作", 15);
            else
            {
                d.Text(steps[i], x, 126, 53, 34, 15, i < current ? Mint : Dim, 1);
                d.Fill(x + 5, 158, 43, 2, i < current ? Mint : Line);
            }
        }
        d.Text(hint, 1109, 164, 308, 36, 16, White, 1);
    }

    void FocusBrew()
    {
        if (!Live || lessonTile < 0) return;
        if (X(lessonTile) < tile || X(lessonTile) > Edge - tile || Y(lessonTile) < Top + tile * 2 || Y(lessonTile) > Bottom - tile)
        {
            cx = lessonTile % W; cy = lessonTile / W; Pan(0, 0);
        }
        Clear();
        if (lesson == Lesson.Wall) { tab = 1; tool = Block.Wall; }
        else if (lesson is Lesson.Rice or Lesson.Keg) { tab = 0; hand = 0; }
        else if (lesson == Lesson.Start) Key(Keys.Space);
    }

    void BrewMarker()
    {
        if (lessonTile < 0) return;
        int x = X(lessonTile), y = Y(lessonTile), h = tile / 2;
        if (x < 0 || x >= Edge || y < Top || y >= Bottom) return;
        if (lesson == Lesson.Wall) d.Fill(x - h, y - h, tile, tile, C(0x77eca7, 84));
        if (lesson is Lesson.Brew or Lesson.Start) return;
        var shade = lesson == Lesson.Wall ? Mint : Gold;
        d.Frame(x - h - 1, y - h - 1, tile + 2, tile + 2, Black, 3);
        d.Frame(x - h, y - h, tile, tile, shade, 2);
        if (lesson == Lesson.Wall) Tag(x, y - h - 26, "补木墙", Mint, 15);
        if (lesson is Lesson.Rice or Lesson.Keg) Tag(x, y - h - 26, "酒桶", Gold, 15);
        int a = y + h + 5 + (int)(2 * Math.Sin(anim / 210d));
        for (int j = 0; j < 7; j++) d.Rule(x - j, a + j, x + j, a + j, shade);
    }
}
