namespace LingShu.Game;

public sealed partial class Valley
{
    // Optional starts. The normal campaign never calls this. Both clearings are ordinary
    // surface tiles; the furnished start uses exactly the same commands and material budget.
    public static Valley StudioSite(bool furnished)
    {
        Valley v = Start(Atlas.EarthSeed, -1, 0);
        v.Pack = [24, 76, 92, 12, 14, 0, 4];
        for (int x = 14; x <= 28; x++)
        for (int y = 3; y <= 9; y++)
        {
            ref var t = ref v.Tiles[Pos(x,y)];
            if (t.B == Block.None && t.T != Terrain.Water) t.T = Terrain.Grass;
        }
        v.People[0].At = Pos(21,8); v.People[1].At = Pos(18,9); v.People[2].At = Pos(24,9);
        v.Rebuild();
        if (furnished)
        {
            void Set(int x, int y, Block b)
            {
                int i=Pos(x,y);
                if (!v.Buildable(i,b) || !v.Afford(b)) throw new InvalidOperationException($"不能安放 {b} 于 {x},{y}");
                v.Apply(new(Op.Place,(int)b,i));
            }
            foreach (int left in new[] {15,22})
            {
                bool steel=left==22;
                for (int x=left; x<=left+5; x++)
                for (int y=4; y<=8; y++)
                {
                    if (y==8 && x==left+(steel?2:3)) Set(x,y,steel?Block.SteelDoor:Block.Door);
                    else if (x==left || x==left+5 || y==4 || y==8) Set(x,y,steel?Block.SteelWall:Block.Wall);
                    else
                    {
                        Set(x,y,steel?Block.Plate:Block.Paver);
                        Set(x,y,steel?Block.Panel:Block.Roof);
                    }
                }
            }
            Set(16,5,Block.Cabinet); Set(17,5,Block.Cabinet); Set(19,5,Block.Cabinet);
            Set(17,6,Block.Crucible); Set(19,6,Block.Table);
            Set(23,5,Block.ToolRack); Set(25,5,Block.ToolRack); Set(26,5,Block.ToolRack);
            Set(25,6,Block.Assembler);
            v.Apply(new(Op.Touch,-1,Pos(17,6))); v.Apply(new(Op.Touch,-1,Pos(25,6)));
        }
        v.Fx.Clear(); v.History.Clear();
        v.Message(furnished ? "两间工坊已投料。空格开工，试着拆掉一格墙。" : "从墙和门开始，拖铺室内地板、屋顶，再摆工位和家具。");
        return v;
    }
}
