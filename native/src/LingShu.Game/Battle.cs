namespace LingShu.Game;

public sealed partial class Valley
{
    void Spawn()
    {
        int count = Math.Max(1, 1 + Day / 2 + (Mode == 2 ? 1 : 0) + Extra - (Rep[2] >= 20 ? 1 : 0));
        Extra = 0;
        for (int n = 0; n < Math.Min(15, count); n++)
        {
            int kind = n == 0 && Day % 7 == 0 ? 2 : (n + Day) % 3 == 0 ? 1 : 0;
            int hp = (kind == 2 ? 114 : kind == 1 ? 32 : 23) + Day * 3;
            Foes.Add(new() { At = Front, Hp = hp, Max = hp, Type = kind, Step = 5 * n });
        }
        Message((Front % W == 0 ? "西" : "东") + "道告急！来敌 " + Foes.Count + " 名。");
    }
    void Shoot(Person p, Hostile e)
    {
        if (p.Cool > 0 || Dist(p.At, e.At) > (p.Id == 4 ? 5 : p.Level >= 2 ? 4 : p.Id == 0 ? 1 : 3)) return;
        int d = (p.Id is 0 or 4 ? 10 : 5) + p.Level * 4;
        e.Hp -= d; p.Cool = p.Id == 0 ? 8 : 12;
        Effect(e.At, "−" + d, 1, p.At);
    }
    void Fight(Person p)
    {
        p.Task = "迎敌"; p.Target = -1; p.Work = 0;
        var e = Foes.Where(x => x.Hp > 0).MinBy(x => Focus == x.At ? -1 : Dist(x.At, p.At));
        if (e == null) return;
        if (Focus < 0 && Dist(e.At, Home) > 9) { Walk(p, Home, 2); return; }
        if (p.Trust < 25) { p.Task = "躲避"; Walk(p, Home, 1); return; }
        int r = p.Id == 0 && p.Level < 2 ? 1 : p.Id == 4 ? 5 : 3;
        if (Walk(p, e.At, r)) Shoot(p, e);
    }
    void Assault()
    {
        if (Clock % 10 == 0) foreach (int i in Find(Block.Tower))
        {
            var e = Foes.Where(x => x.Hp > 0 && Radius2(x.At, i) <= 25).MinBy(x => Dist(x.At, i));
            if (e != null) { e.Hp -= 14; Effect(e.At, "−14", 1, i); }
        }
        foreach (var e in Foes)
        {
            if (e.Hp <= 0) continue;
            if (e.Step > 0) { e.Step--; continue; }
            if (e.Cool > 0) { e.Cool--; continue; }
            int attack = e.Type == 2 ? 23 : e.Type == 1 ? 15 : 11;
            var target = People.Where(p => p.Able && Dist(e.At, p.At) <= 1).OrderBy(p => p.Id == 0 ? 0 : 1).FirstOrDefault();
            if (target != null)
            {
                if (target.SafeUntil > Tick) { Effect(target.At, "护身"); e.Cool = 10; continue; }
                if (target.Hp <= attack && target.VintageUntil > Tick)
                {
                    target.VintageUntil = 0; target.SoberAt = Tick + 1200;
                    target.Hp = 25; target.SafeUntil = Tick + 20;
                    Message("窖藏仙酿救下了" + target.Name + " · 余 25 血，护身两秒");
                    Effect(target.At, "仙酿续命"); e.Cool = 10; continue;
                }
                target.Hp = Math.Max(0, target.Hp - attack); Effect(target.At, "−" + attack, 2, e.At);
                if (target.Hp == 0 && EmergencyWine)
                {
                    EmergencyWine = false; target.Hp = 35;
                    Effect(target.At, "护命酒 +35", 1);
                    Message("护命酒救下了" + target.Name + "！还剩 35 点生命。");
                }
                else if (target.Hp == 0) { Idle(target); Message(target.Name + "倒下！20 秒内救治。"); }
                e.Cool = 10; continue;
            }
            if (Dist(Home, e.At) <= 1)
            {
                Lamp = Math.Max(0, Lamp - attack); Effect(Home, "−" + attack, 2, e.At); e.Cool = 10; continue;
            }
            int next = grid.Next(e.At, Home, Pass);
            if (next < 0) next = grid.Next(e.At, Home, i => Pass(i) || Tiles[i].B == Block.Wall || Tiles[i].T == Terrain.Tree);
            if (next < 0)
            { // A broken bridge blocks the ground route; the force must ford the river.
                next = grid.Next(e.At, Home, _ => true); e.Step = 14;
            }
            if (next < 0) continue;
            ref Cell cell = ref Tiles[next];
            if (cell.B is Block.Wall or Block.Tower or Block.Door or Block.Wind or Block.Dome)
            {
                cell.Damage += attack; Effect(next, "破", 2, e.At); e.Cool = 9;
                if (cell.Damage >= 38) { cell.B = Block.None; cell.Damage = 0; Rebuild(); }
                continue;
            }
            if (cell.B == Block.Spike) { e.Hp -= 55; cell.B = Block.None; Effect(next, "−55", 2); Revision++; }
            if (Focus == e.At) Focus = next;
            e.Prev = e.At; e.At = next; e.Step += e.Type == 1 ? 4 : 6;
        }
        Reap();
    }
    void Reap()
    {
        int k = Foes.RemoveAll(x => x.Hp <= 0); Slain += k; Pack[6] += k;
        if (k > 0 && Foes.Count == 0) { Focus = -1; Pack[3]++; Message("守住了！缴得灵石一枚。"); }
    }
    public void Advance(ModHub? mods = null)
    {
        if (Event != null || Victory != 0) return;
        Tick++; Clock++;
        for (int i = Fx.Count - 1; i >= 0; i--)
        {
            var f = Fx[i]; if (f.Life <= 1) Fx.RemoveAt(i); else Fx[i] = f with { Life = f.Life - 1 };
        }
        Produce();
        foreach (var b in Bots) Deliver(b);
        if (Away)
        {
            if (Clock >= PortTicks) GoHome();
            return;
        }
        DefenseTick();
        Caravan();
        if (Clock == Dark && Raid) Spawn();
        foreach (var p in People) { PersonTick(p); if (Event != null) break; }
        if (Foes.Count > 0) Assault();
        foreach (var p in People.Where(p => p.Down >= 200).ToArray())
        {
            People.Remove(p); foreach (var friend in People) Bond(friend, -12, "没能救下" + p.Name);
            Message(p.Name + "长眠于归灯谷。");
        }
        if (Lamp <= 0 || People.Count == 0)
        {
            Victory = -1; Message(Lamp <= 0 ? "归灯熄灭，山谷失守。" : "谷中再无守灯人。"); return;
        }
        if (Event == null) Plot();
        if (Event == null) NetworkTick();
        if (Victory != 0) return;
        if (Clock >= DayTicks && Foes.Count == 0 && Event == null)
        {
            if (Day >= 7 && !Endless) { Victory = 1; Message("第七夜尽，灯火未熄。"); return; }
            Day++; Clock = 0; Morning(mods);
        }
    }
}
