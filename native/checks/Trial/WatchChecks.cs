using System.Text.Json.Nodes;
using LingShu.Game;
using static LingShu.Game.Valley;

static class WatchChecks
{
    public static void Run(Action<bool, string> check)
    {
        const int at = Home + 3;
        Valley Ready(int kind = 1)
        {
            var v = Start(2728, -1, 0);
            v.Clock = 441;
            for (int x = 22; x <= 31; x++) for (int y = 13; y <= 17; y++) v.Tiles[Pos(x, y)] = default;
            v.People.RemoveAll(p => p.Id > 0);
            v.People[0] = new() { At = at, Target = at, Task = "驻守" };
            v.Foes.Add(new() { At = at + 2, Type = kind, Hp = 100, Max = 100 });
            v.Rebuild(); v.Advance();
            return v;
        }
        static void Wait(Valley v, int n) { for (int i = 0; i < n; i++) v.Advance(); }
        var v = Ready();
        int warn = WarningTicks(1);
        check(v.Foes.Single().Windup == warn && Impact(v.Foes.Single()).SequenceEqual([at + 1, at]),
            "shadow marks only the threatened lane");
        v.Apply(new(Op.Stride, 3)); Wait(v, warn);
        check(v.People[0].Hp == 100 && v.Foes[0].At == at, "one lateral step dodges an aimed charge");
        v = Ready(); v.Apply(new(Op.Place, (int)Block.Wall, at + 1));
        v.Apply(new(Op.Cut)); Wait(v, warn);
        check(v.People[0].Hp == 100 && v.Foes[0].At == at + 2 && v.People[0].CutWait == 0,
            "a wall blocks both a lane and the player's cut");
        v = Ready(); Wait(v, warn - 1); v = Read(v.Serialize());
        check(v.Foes[0].Windup == 1 && v.Foes[0].Aim == at, "loading preserves aim and the final windup tick");
        v.Apply(new(Op.Cut)); v.Apply(new(Op.Cut)); v.Advance();
        check(v.Foes[0].Windup == 0 && v.Foes[0].Hp == 83 && v.People[0].Hp == 100 &&
            v.People[0].CutWait == CutDelay - 1, "a paused cut interrupts once without spending the recovery twice");
        v = Ready(); Wait(v, warn - 3); v.Apply(new(Op.Ward));
        v.People[0].CutWait = CutDelay; v = Read(v.Serialize()); Wait(v, 3);
        check(v.People[0].Hp == 100 && v.Foes[0].Hp == 86 && v.People[0].Parry == 0 &&
            v.People[0].CutWait == 0, "timed parry blocks, counters and refreshes the blade");
        v = Ready(); v.Apply(new(Op.Ward)); Wait(v, warn); v.Apply(new(Op.Ward));
        check(v.People[0].Hp == 85 && v.People[0].Parry == 0 && v.People[0].WardWait > 0,
            "a premature parry expires and cannot be spammed");
        v = Ready(2); warn = WarningTicks(2);
        check(Impact(v.Foes[0]).Count() == 5, "dragon marks a five-cell cross");
        v.Apply(new(Op.Stride, 3)); Wait(v, 4); v.Apply(new(Op.Stride, 3)); Wait(v, warn - 4);
        check(v.People[0].Hp == 100 && v.People[0].At == at + W * 2, "two steps escape the locked dragon impact");
        v = Ready(2); v.Apply(new(Op.Stride, 3)); Wait(v, warn);
        check(v.People[0].Hp == 77, "staying on the edge of a marked cross still takes damage");
        v = Ready(2); v.People[0].At = v.People[0].Target = at + 1;
        v.People.Add(new() { At = at, Target = at, Task = "驻守", Id = 1 });
        Wait(v, warn - 4); v.Apply(new(Op.Ward)); Wait(v, 4);
        check(v.People.All(p => p.Hp == 100) && v.Foes[0].Cool > 0, "guarding a neighbor stops the whole impact");
        v = Ready(2); v.People[0].At = v.People[0].Target = Home - 1;
        v.Foes[0].Aim = Home; v.Foes[0].At = Home + 2; v.Foes[0].Windup = 3;
        v.Apply(new(Op.Ward)); Wait(v, 3);
        check(v.Lamp == 100 && v.People[0].Hp == 100, "guarding next to the lamp protects both light and keeper");
        v = Ready(); v.People[0].Hp = 0; v.Apply(new(Op.Ward)); v.Apply(new(Op.Cut));
        check(v.Foes[0].Hp == 100 && v.People[0].WardWait == 0, "a fallen keeper cannot issue combat actions");

        var old = JsonNode.Parse(Demonstration().Serialize())!;
        foreach (string key in new[] { "Bartered", "PilotSeal", "TideLevel", "ForgeLevel", "WorkStage", "Equipped", "FiredAt" })
            old.AsObject().Remove(key);
        foreach (var p in old["People"]!.AsArray())
            foreach (string key in new[] { "Vigor", "CutWait", "WardWait", "Parry" }) p!.AsObject().Remove(key);
        v = Read(old.ToJsonString());
        check(!v.PilotSeal && v.WorkLevel == 0 && v.People[0].WardWait == 0 && v.Tiles[Pos(24, 10)].Count == 6,
            "earlier valley data defaults to unclaimed ports and preserves onboard stock");
        bool Rejected(Valley data)
        {
            try { Read(data.Serialize()); return false; }
            catch (InvalidDataException) { return true; }
        }
        v = Ready(); v.Foes[0].Aim = W * H;
        check(Rejected(v), "reject out of range strike targets before the simulation restarts");
        v = Ready(); v.People[0].Target = W * H;
        check(Rejected(v), "reject broken crew paths before a backup can rotate");
        v = Ready(); v.Pack[0] = -1;
        check(Rejected(v), "negative inventories cannot replace a valid backup");
    }
}
