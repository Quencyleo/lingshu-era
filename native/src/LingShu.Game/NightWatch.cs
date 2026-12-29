namespace LingShu.Game;

public sealed partial class Valley
{
    public const int CutDelay = 24, WardDelay = 36, ParryTicks = 12;
    public static int Reach(Person p) => p.Level >= 2 ? 4 : 2;
    public static int WarningTicks(int type) => type == 1 ? 15 : 21;
    public static string ThreatName(int type) => type == 1 ? "影袭" : "震地";

    // Auto-defense keeps running. Intercept can be used while paused, but delays,
    // guard windows and telegraphs only advance with the simulation.
    void Intercept(Op action)
    {
        if (People.Find(a => a.Id == 0 && a.Able) is not { } p) { Hint("顾长风不在场或已倒下"); return; }
        if (Foes.Count == 0) { Hint("山道平静，来敌时再出招"); return; }
        if (action == Op.Ward)
        {
            if (p.WardWait > 0) { Hint("还未缓过气"); return; }
            p.Parry = ParryTicks; p.WardWait = WardDelay;
            return;
        }
        if (p.CutWait > 0) { Hint("正在收剑"); return; }
        var e = CutTarget(p);
        if (e == null) { Hint($"截击范围 {Reach(p)} 格。靠近敌人，避开墙体"); return; }
        bool stop = e.Windup > 0;
        int damage = 17 + p.Level * 3 + (p.Vigor > 0 ? 6 : 0);
        e.Hp -= damage;
        if (stop) Interrupt(e);
        p.CutWait = CutDelay;
        p.Dir = Math.Abs(e.At % W - p.At % W) >= Math.Abs(e.At / W - p.At / W)
            ? e.At > p.At ? 1 : 3 : e.At > p.At ? 0 : 2;
        Effect(e.At, (stop ? "破招 " : "截击 ") + "−" + damage, 3, p.At);
        Reap();
    }

    public Hostile? CutTarget(Person p) => Foes.Where(e => e.Hp > 0 && Dist(e.At, p.At) <= Reach(p) &&
        ClearLine(p.At, e.At)).OrderBy(e => e.Windup <= 0 ? int.MaxValue : e.Windup)
        .ThenBy(e => e.At == Focus ? 0 : 1).ThenBy(e => Dist(e.At, p.At)).FirstOrDefault();

    bool ClearLine(int from, int to)
    {
        int x = from % W, y = from / W, dx = to % W - x, dy = to / W - y;
        int n = Math.Max(Math.Abs(dx), Math.Abs(dy));
        for (int j = 1; j < n; j++)
            if (!Pass(Pos(x + (int)Math.Round(dx * j / (double)n), y + (int)Math.Round(dy * j / (double)n)))) return false;
        return true;
    }

    void Hurt(Person target, int damage, int from)
    {
        if (target.Vigor > 0) damage = Math.Max(1, damage - 6);
        target.Hp = Math.Max(0, target.Hp - damage);
        Effect(target.At, "−" + damage, 2, from);
        if (target.Hp == 0)
        {
            target.Parry = 0; Idle(target);
            Message(target.Name + "倒下！20 秒内救治。");
        }
    }

    void HitLamp(int damage, int from)
    {
        damage = Math.Max(1, damage - LampArmor);
        Lamp = Math.Max(0, Lamp - damage);
        Effect(Home, "−" + damage, 2, from);
    }

    static void Interrupt(Hostile e)
    {
        e.Windup = 0; e.Aim = -1;
        e.Cool = 12; e.Recover = 48;
    }

    bool Deflect(Hostile e, int at)
    {
        var p = People.Find(a => a.Id == 0 && a.Able && a.Parry > 0 && Dist(at, a.At) <= 1);
        if (p == null) return false;
        int counter = 14 + 3 * p.Level;
        p.Parry = p.CutWait = 0;
        e.Hp -= counter; Interrupt(e);
        Effect(e.At, "反击 −" + counter, 4, p.At);
        Hint("挡下这一击，截击已可再用");
        return true;
    }

    bool Warn(Hostile e)
    {
        // A shadow commits to a straight lane. The dragon locks one patch of ground,
        // never a character reference, so stepping away can actually avoid its strike.
        bool CanMark(int i)
        {
            int distance = Dist(e.At, i);
            if (e.Type == 2) return distance <= 3;
            return distance is >= 2 and <= 4 && (e.At / W == i / W || e.At % W == i % W) && ClearLine(e.At, i);
        }
        int aim = People.Where(p => p.Able && CanMark(p.At)).MinBy(p => Dist(e.At, p.At))?.At ?? Home;
        if (!CanMark(aim)) return false;
        e.Aim = aim; e.Windup = WarningTicks(e.Type);
        return true;
    }

    public static IEnumerable<int> Impact(Hostile e)
    {
        if ((uint)e.Aim >= W * H) yield break;
        if (e.Type == 1)
        {
            int step = Math.Sign(e.Aim - e.At) * (e.Aim / W == e.At / W ? 1 : W);
            int length = Math.Min(4, Dist(e.Aim, e.At));
            for (int k = 1; k <= length; k++) yield return e.At + step * k;
        }
        else
        {
            yield return e.Aim;
            if (e.Aim % W > 0) yield return e.Aim - 1;
            if (e.Aim % W < W - 1) yield return e.Aim + 1;
            if (e.Aim >= W) yield return e.Aim - W;
            if (e.Aim + W < H * W) yield return e.Aim + W;
        }
    }

    void ResolveThreat(Hostile e)
    {
        int[] cells = Impact(e).ToArray();
        int aim = e.Aim;
        e.Aim = -1; e.Recover = 50; e.Cool = 14;
        if (e.Type == 1)
        {
            int start = e.At;
            bool blocked = false;
            foreach (int i in cells)
            {
                if (!Pass(i)) { Effect(i, "受阻", 4, start); break; }
                var p = People.Find(a => a.Able && a.At == i);
                if (p != null || i == Home)
                {
                    blocked = Deflect(e, i);
                    if (!blocked)
                    {
                        if (p != null) Hurt(p, 15, start); else HitLamp(15, start);
                    }
                    break;
                }
                e.At = i;
                if (Tiles[i].B == Block.Spike)
                {
                    e.Hp -= 55; Tiles[i].B = Block.None; Revision++; Effect(i, "−55", 2); break;
                }
            }
            if (e.At != start)
            {
                if (Focus == start) Focus = e.At;
                e.Prev = start; e.Step = 3;
                if (!blocked) Effect(e.At, "影袭", 2, start);
            }
            return;
        }
        if (Deflect(e, aim)) return;
        Effect(aim, "震地", 5, e.At);
        foreach (var p in People.Where(p => p.Able && cells.Contains(p.At))) Hurt(p, 23, e.At);
        if (cells.Contains(Home)) HitLamp(23, e.At);
    }
}
