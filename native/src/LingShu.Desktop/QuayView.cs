namespace LingShu.Desktop;

sealed partial class View
{
    void PortLandscape()
    {
        var v = world;
        int z = tile;
        int Px(int x) => X(Pos(x, 12));
        int Py(int y) => Y(Pos(21, y)) + z / 2;
        void Building(string name, int col, int row, int width, int lift = 0)
        {
            int x = Px(col), y = Py(row) + lift, w = z * width / 10;
            if (x + w < 0 || x - w > Edge || y < Top || y - w * 2 > Bottom) return;
            d.Oval(x - w * 2 / 5, y - z / 5, w * 9 / 10, z / 3, C(0x101d25, 155));
            d.Sprite(name, x, y, w);
        }
        bool clear = true;
        for (int y = 6; y <= 8 && clear; y++)
            for (int x = 13; x <= 29; x++)
                if (v.Tiles[Pos(x, y)].F == Base.Deck) { clear = false; break; }
        if (v.Local == 0)
        {
            for (int x = 13; x <= 29; x += 3) d.Sprite("street_seawall", Px(x), Py(17), 3 * z);
            Building("street_front_wharf", 11, 12, 29);
            Building("street_beacon", 31, 12, 18);
            d.Glow(Px(31), Py(12) - z * 2, z, C(0xffd692, 156));
            if (clear) Building("street_fishing", 15, 8, 35, (int)(Math.Sin(anim / 490d) * 2));
            Building("street_prop_cargo", 12, 16, 12);
            Building("street_prop_cargo", 30, 16, 13);
            if (v.TideLevel > 0) Building("siege_quarter_mill", 30, 19, 24);
            if (v.TideLevel > 1) Building("siege_quarter_mill", 12, 19, 24);
            if (v.WorkStage > 0 || v.TideLevel > 0)
            {
                int y = Py(16) - 7, end = v.WorkStage == 1 ? 21 : 28;
                d.Rule(Px(14), y, Px(end), y, C(0x173b4d), 7);
                d.Rule(Px(14), y - 1, Px(end), y - 1, C(0x438e9d), 4);
                for (int x = Px(14) + anim / 45 % z; x < Px(end); x += z) d.Rule(x, y - 2, x + z / 4, y - 2, Mint, 2);
            }
        }
        else
        {
            int y = Py(17) - z / 2;
            for (int x = Px(11); x < Px(31); x += z / 2)
                d.Rule(x, y - 12, x, y + 12, C(0x392f30), 5);
            for (int i = 0; i < 2; i++)
            {
                d.Rule(Px(11), y + i * 14 - 7, Px(31), y + i * 14 - 7, C(0x1e202d), 6);
                d.Rule(Px(11), y + i * 14 - 9, Px(31), y + i * 14 - 9, C(0xc7af8c), 2);
            }
            Building("street_crane", 11, 12, 32);
            Building("street_front_warehouse", 31, 11, 30);
            if (clear)
            {
                Building("street_yard_ironbar", 20, 8, 35);
                Building("siege_quarter_furnace", 15, 8, 13);
                Building("siege_quarter_furnace", 26, 8, 13);
            }
            Building("street_prop_coal", 13, 17, 15);
            Building("street_prop_coal", 29, 17, 15);
            if (v.ForgeLevel > 0) Building("siege_quarter_furnace", 12, 14, 14);
            if (v.ForgeLevel > 1) Building("siege_quarter_furnace", 30, 14, 14);
        }
    }

    void QuaySites()
    {
        var v = world;
        void Station(int at, string id, string label)
        {
            int x = X(at), y = Y(at);
            bool current = !v.FinishedHere && at == v.WorkSite;
            d.Oval(x - tile / 2, y + tile / 4, tile, tile / 3, C(0x15212c, 138));
            d.Sprite(id, x, y + tile / 2, tile * 6 / 5);
            if (current) d.Trim(x - tile / 2, y - tile / 2, tile, tile, Gold);
            Tag(x, y + tile / 2 + 4, current && v.Unloaded > 0 ? "E " + WorkAction() : label, current ? Gold : Mint);
        }
        if (v.Local == 0)
        {
            int frame = anim / 190 % 2 + 1;
            Station(LeftLock, "voyage_sluice_" + (v.WorkStage >= 1 || v.TideLevel > 0 ? frame : 0), "西闸");
            Station(RightLock, "voyage_sluice_" + (v.WorkStage == 2 || v.TideLevel > 0 ? frame : 0), "东渠");
        }
        else
        {
            int active = v.WorkStage > 0 || v.ForgeLevel > 0 ? anim / 180 % 2 + 1 : 0;
            if (active > 0) d.Glow(X(Furnace), Y(Furnace), tile, C(0xf27537, 172));
            Station(Furnace, "voyage_forge_" + active, "军炉");
        }
    }
}
