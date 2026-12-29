namespace LingShu.Desktop;

sealed partial class View
{
    public bool InModel => page == "study";
    public void Showcase()
    {
        page = "study"; center = Pos(17, 11); tile = 82; cx = 17; cy = 11;
    }
    Bitmap? study;
    int viewAngle = 33, tilt = 28, center;
    bool section;
    void Inspect()
    {
        int under = CellAt(mouse.X, mouse.Y);
        center = world.Shipyard && world.Tiles[Pos(17, 11)].B == Block.Keg ? Pos(17, 11) : under >= 0 && world.Tiles[under].B == Block.Keg ? under : Array.FindIndex(world.Tiles, t => t.B == Block.Keg);
        if (center < 0) center = Pos(cx, cy);
        Level(); section = false; Open("study"); InvalidateStudy();
    }
    void InvalidateStudy() { study?.Dispose(); study = null; }
    void StudyKey(Keys key)
    {
        switch (key)
        {
            case Keys.Left: case Keys.Q: viewAngle = (viewAngle + 345) % 360; break;
            case Keys.Right: case Keys.E: viewAngle = (viewAngle + 15) % 360; break;
            case Keys.Up: tilt = Math.Min(64, tilt + 9); break;
            case Keys.Down: tilt = Math.Max(19, tilt - 9); break;
            case Keys.T: InvalidateStudy(); Close(); SkyOpen(); return;
            case Keys.R: section = !section; break;
            case Keys.Escape: case Keys.V: Close(); break;
            default: return;
        }
        InvalidateStudy();
    }
    void Study()
    {
        if (study == null) study = new Volume(world, center, section, viewAngle).Render(viewAngle, tilt);
        d.Fill(0, 0, Width, Height, C(0x0d2028));
        d.Glow(680, 460, 725, C(0x416557, 177));
        d.Glow(716, 577, 354, C(0x010613, 180));
        d.G.DrawImage(study, 0, 0, Width, Height);
        d.Text("观 筑", 55, 30, 173, 63, 44, Gold, 0, true, true);
        d.Text("体素试景   /   归灯谷", 205, 42, 390, 45, 22, White, 0, true);
        d.Text("独立视角  ·  暂停模拟  ·  不改存档", 61, 95, 525, 32, 16, Dim);
        d.Text($"方位 {viewAngle}°     俯角 {tilt}°", 1020, 56, 355, 37, 17, Dim, 2);
        d.Text(world.Rooms[center] > 0 ? "本局酒坊    /    R  切换剖面" : "未封闭    /    回平面补齐墙体", 740, 96, 635, 35, 16, Mint, 2);
        Button(20, 816, 135, 46, "T  望天", () => StudyKey(Keys.T));
        Button(165, 816, 176, 46, "Q   左转", () => StudyKey(Keys.Q));
        Button(351, 816, 176, 46, "E   右转", () => StudyKey(Keys.E));
        Button(537, 816, 214, 46, section ? "R   盖回屋顶" : "R   切开屋顶", () => StudyKey(Keys.R), true);
        Button(761, 816, 265, 46, "俯角    " + tilt + "°   /   上下键", () => { tilt = tilt >= 55 ? 28 : tilt + 9; InvalidateStudy(); });
        Button(1036, 816, 215, 46, "V   回到山谷", () => StudyKey(Keys.V));
    }
}
