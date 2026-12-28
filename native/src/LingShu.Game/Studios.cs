#if NETSTANDARD2_1
using Newtonsoft.Json;
#else
using System.Text.Json.Serialization;
#endif
namespace LingShu.Game;

// Derived from the same four-connected regions that drive shelter and brewing.
// Never store IDs, flags or rate multipliers in a save or infer them from camera visibility.
public sealed class Studio
{
    public int Size, Bare, Holes, Doors, Furnaces, Benches, Cabinets, Racks;
    public bool Mixed => Furnaces > 0 && Benches > 0;
    public bool Ready => Size > 0 && Doors > 0 && Bare == 0 && Holes == 0 && !Mixed &&
        (Furnaces > 0 && Cabinets > 0 || Benches > 0 && Racks > 0);
    public string Name => Mixed ? "混用房间" : Furnaces > 0 || Benches == 0 && Cabinets > 0 ? "炼丹房" :
        Benches > 0 || Racks > 0 ? "工业车间" : "普通房间";
    public string Missing()
    {
        var hints = new List<string>();
        if (Doors == 0) hints.Add("缺门");
        if (Bare > 0) hints.Add("缺地板 " + Bare);
        if (Holes > 0) hints.Add("缺屋顶 " + Holes);
        if (Mixed) hints.Add("用隔墙分开两种工位");
        else if (Furnaces > 0 && Cabinets == 0) hints.Add("缺百子柜");
        else if (Benches > 0 && Racks == 0) hints.Add("缺工具架");
        else if (Furnaces + Benches == 0) hints.Add(Cabinets > 0 ? "缺丹炉" : Racks > 0 ? "缺装配台" : "放置工位与配套家具");
        return string.Join(" · ", hints);
    }
}
public sealed partial class Valley
{
    public int Pills, Cores;
    [JsonIgnore] public Studio[] Studios = [];
    public Studio? RoomAt(int i) => grid.Has(i) && Rooms[i] > 0 ? Studios[Rooms[i]] : null;
    void AssessStudios()
    {
        Studios = new Studio[Rooms.Max() + 1];
        for (int r = 0; r < Studios.Length; r++) Studios[r] = new Studio();
        for (int i = 0; i < Rooms.Length; i++)
        {
            var room = RoomAt(i);
            if (room == null) continue;
            room.Size++;
            if (Tiles[i].F == Base.Earth) room.Bare++;
            if (!Covered[i]) room.Holes++;
            for (int d = 0; d < 4; d++)
            {
                int j = grid.Near(i, d);
                if (grid.Has(j) && Tiles[j].B.IsDoor()) room.Doors++;
            }
            switch (Tiles[i].B)
            {
                case Block.Crucible: room.Furnaces++; break;
                case Block.Assembler: room.Benches++; break;
                case Block.Cabinet: room.Cabinets++; break;
                case Block.ToolRack: room.Racks++; break;
            }
        }
        for (int i = 0; i < Rooms.Length; i++)
        {
            var b = Tiles[i].B;
            // 10 simulation ticks per second. Only the matching workstation receives this rate,
            // instead of multiplying the existing shelter bonuses for beds, barrels and altars.
            if (b.Station()) Rate[i] = RoomAt(i)?.Ready == true ? b == Block.Crucible ? 4 : 5 : 2;
        }
    }
    public int SecondsLeft(int i)
    {
        int units = Tiles[i].B.CostTick() - Math.Max(0, Tiles[i].Work - 1);
        int step = Rate[i] * 10;
        return Tiles[i].Count > 0 ? 0 : (units + step - 1) / step;
    }
    static bool ValidBatch(Cell c) => !c.B.Station() || !c.Aging && c.Count is 0 or 1 &&
        c.Work >= 0 && c.Work <= c.B.CostTick() && (c.Count == 0 || c.Work == 0);
    void EmptyStation(ref Cell c)
    {
        bool alchemy = c.B == Block.Crucible;
        if (c.Count > 0) { if (alchemy) Pills++; else Cores++; }
        else if (c.Work > 0)
        {
            if (alchemy) Pack[4] += 2;
            else { Pack[2] += 2; Pack[1]++; }
        }
        c.Work = c.Count = 0;
    }
    void UseStation(int i, int hand)
    {
        ref var c = ref Tiles[i];
        bool alchemy = c.B == Block.Crucible;
        var cost = alchemy ? "草药 2" : "石料 2、木材 1";
        if (c.Count > 0)
        {
            if (hand != -1) { Hint("成品未取，Esc 后空手右键收取"); return; }
            EmptyStation(ref c);
            Message(alchemy ? "收下回元丹。在「房间」中给受伤或倒地门人服用。" : "收下机匣。在「房间」中选机关人，右键空地部署。");
            return;
        }
        if (c.Work > 0) { Hint($"正在加工 · 还需 {SecondsLeft(i)} 秒"); return; }
        if (hand != -1 && hand != (alchemy ? 4 : 2) && !(!alchemy && hand == 1)) { Hint("本工位需要 " + cost); return; }
        if (alchemy ? Pack[4] < 2 : Pack[2] < 2 || Pack[1] == 0) { Hint("材料不足 · " + cost); return; }
        if (alchemy) Pack[4] -= 2;
        else { Pack[2] -= 2; Pack[1]--; }
        c.Work = 1;
        Effect(i, alchemy ? "起炉" : "开机");
        Hint($"{Book.Plans[c.B].Name} · 消耗{cost} · {SecondsLeft(i)} 秒后空手收取");
    }
    void Dose(int who)
    {
        Person? p = People.FirstOrDefault(a => a.Id == who && a.Trip == 0);
        if (p == null || p.Hp >= 100 || Pills == 0) { Hint(Pills == 0 ? "先在丹炉炼制回元丹" : "选择谷中受伤或倒地的门人"); return; }
        Pills--; p.Hp = Math.Min(100, Math.Max(0, p.Hp) + 80); p.Down = 0;
        p.SafeUntil = Math.Max(p.SafeUntil, Tick + 40);
        Effect(p.At, "回元", 1); Message($"{p.Name}服下回元丹 · 恢复至 {p.Hp} 气血 · 护身 4 秒");
    }
}
