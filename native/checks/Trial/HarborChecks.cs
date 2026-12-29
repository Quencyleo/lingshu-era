using LingShu.Game;
using static LingShu.Game.Valley;

static class HarborChecks
{
    public static void Run(Action<bool, string> check)
    {
        int helm = Pos(29, 11), hold = Pos(26, 10);
        void Wait(Valley g, int n) { for (int i = 0; i < n; i++) g.Advance(); }
        Valley Boat(int stock = 3)
        {
            var g = Demonstration();
            g.Bots.Clear();
            g.Tiles[hold].Count = stock;
            return g;
        }
        void StartJob(Valley g)
        {
            g.Apply(new(Op.Unload)); g.Apply(new(Op.Quay, 0, g.WorkSite)); Wait(g, 70);
        }
        var v = Boat(); var p = v.People[0];
        p.At = Home + 1;
        v.Apply(new(Op.Stride, 1)); v.Apply(new(Op.Stride, 1));
        check(p.At == Home + 2 && p.Step > 0 && p.Target == p.At && v.Pace == 1, "direct step resumes once, obeys motion cooldown and holds position");
        Wait(v, 5); v.Tiles[p.At + 1].B = Block.Wall;
        v.Apply(new(Op.Stride, 1));
        check(p.At == Home + 2, "direct control cannot pass through a wall");
        v.Pack[5] = 2; v.Apply(new(Op.Drink));
        check(v.Pack[5] == 2, "no accidental drink on a quiet day at full health");
        p.Hp = 25; v.Apply(new(Op.Drink)); v.Apply(new(Op.Drink));
        check(v.Pack[5] == 1 && p.Hp == 55 && p.Vigor == WineTicks, "wine is spent once, heals and cannot stack");
        v.Foes.Add(new() { At = p.At + 1, Hp = 80, Max = 80 });
        v.Advance();
        check(p.Hp == 50 && v.Foes.Single().Hp == 64, "guarded sword and incoming damage both apply the wine effect");
        v.Foes.Clear(); v = Read(v.Serialize()); Wait(v, WineTicks);
        check(v.People[0].Vigor == 0, "reload does not refresh the wine effect");

        v = Boat(); v.Apply(new(Op.Place, (int)Block.Remove, Pos(17, 13)));
        check(v.HasWorkshop(v.Hull(helm)), "the selected workshop ship can supply the voyage on its own");
        v.Apply(new(Op.Place, (int)Block.Skylight, hold));
        check(!v.HasWorkshop(v.Hull(helm)), "a skylight breaks the workshop supply bonus");
        v.Apply(new(Op.Place, (int)Block.Wall, Pos(17, 13)));
        check(v.HasWorkshop(v.Hull(helm)), "sealing the starter brewery equips an open-deck voyage");
        v.Apply(new(Op.Place, (int)Block.Remove, Pos(17, 13))); v.Apply(new(Op.Sail, 0, helm));
        v.Apply(new(Op.Touch, -1, LeftLock)); Wait(v, 20);
        check(v.WorkStage == 0 && v.WorkCost == 2 && v.InBaskets == 3, "a sale is required before public works");
        v.Apply(new(Op.Unload)); v.Apply(new(Op.Touch, -1, RightLock)); Wait(v, 12);
        check(v.WorkStage == 0, "the east canal cannot open before the west lock");
        v.Apply(new(Op.Touch, -1, LeftLock)); Wait(v, 20); v = Read(v.Serialize());
        check(v.WorkStage == 1 && v.TideLevel == 0 && v.InBaskets == 2, "first lock persists and charges nothing");
        v.Apply(new(Op.Touch, -1, RightLock)); Wait(v, 20);
        check(v.Foreman!.At % W > 15 && v.TideLevel == 0 && v.InBaskets == 2, "foreman must physically cross the dock");
        v = Read(v.Serialize()); Wait(v, 55);
        v.Apply(new(Op.Quay, 0, RightLock)); Wait(v, 10);
        check(v.TideLevel == 1 && v.WaterReach == 4 && v.InBaskets == 0 && v.Unloaded == 1 && v.Sales == 1,
            "two bottles build one canal, with no duplicate market payout");
        v.Apply(new(Op.GoHome)); v = Read(v.Serialize());
        check(v.WorkStage == 0 && v.TideLevel == 1 && v.Tiles[hold].Count == 0, "canal and actual stock survive returning home");
        v.Apply(new(Op.Place, (int)Block.AutoRoof, hold)); v.Tiles[hold].Count = 2;
        v.Apply(new(Op.Sail, 0, helm)); StartJob(v);
        v.Apply(new(Op.Quay, 0, RightLock)); Wait(v, 80); v.Apply(new(Op.GoHome));
        check(v.TideLevel == 2 && v.Tiles[hold].Count == 0, "restored room saves one bottle on a second trip");
        int field = Pos(9, 10);
        v.Tiles[field] = new() { B = Block.Farm, Work = 479 };
        v.Tiles[field + 4] = new() { T = Terrain.Water }; v.Rebuild(); v.Advance();
        check(v.Tiles[field].Count == 8 + (v.Ground == Biome.Plain ? 2 : 0), "new water reach and grain bonus apply to real harvest");

        v = Boat(1); v.Apply(new(Op.Sail, 0, helm)); StartJob(v);
        v.Apply(new(Op.Quay, 0, RightLock)); Wait(v, 75);
        check(v.WorkStage == 1 && v.TideLevel == 0 && v.InBaskets == 0, "empty basket cannot fund a worksite");
        Wait(v, PortTicks);
        check(!v.Away && v.WorkStage == 0 && v.TideLevel == 0, "unfinished project expires without a fee");
        v = Boat(5);
        for (int i = 0; i < 2; i++)
        {
            v.Apply(new(Op.Sail, 1, helm)); StartJob(v);
            check(v.WorkStage == 1 && v.Foreman!.At % W >= 26 && v.WorkCost == 1, "foreman lights furnace after arrival");
            while (v.HotEnough) v.Advance();
            int count = v.InBaskets;
            v.Apply(new(Op.Quay, 0, Furnace));
            check(v.WorkStage == 1 && v.InBaskets == count, "a cold strike spends no wine");
            while (!v.HotEnough) v.Advance();
            v = Read(v.Serialize()); v.Apply(new(Op.Quay, 0, Furnace)); v.Apply(new(Op.Quay, 0, Furnace));
            check(v.ForgeLevel == i + 1 && v.InBaskets == count - 1, "one timed strike per visit survives reload");
            v.Apply(new(Op.GoHome));
        }
        v = Read(v.Serialize()); v.People.ForEach(x => x.At = Home + 12);
        v.Tiles[Home - W] = new() { B = Block.Tower };
        v.Foes.Add(new() { At = Home - 1, Hp = 80, Max = 80 }); v.Clock = 9; v.Advance();
        check(v.Foes.Single().Hp == 61 && v.Lamp == 94, "both forge tiers affect actual home defense");

        v = Boat(1);
        int herbs = v.Qty(Item.Herb);
        v.Apply(new(Op.Barter, 1));
        check(v.Bartered == 0 && v.Qty(Item.Herb) == herbs, "harbor offers cannot be called from the valley");
        v.Apply(new(Op.Sail, 0, helm));
        int store = v.Find(Block.Store).Single(), stored = v.Tiles[store].Count;
        v.Apply(new(Op.Barter, 9)); v.Apply(new(Op.Barter, 1));
        v = Read(v.Serialize()); v.Apply(new(Op.Barter, 1)); v.Apply(new(Op.Barter, 2));
        check(v.Tiles[store].Count == stored + 6 && v.Qty(Item.Herb) == herbs - 2 &&
            v.Bartered == 1 && !v.PilotSeal && v.InBaskets == 1, "ferrier delivers to ship once per call, even after saving");
        var route = v.NeighborRoute(); Wait(v, 42);
        check(route.at != v.NeighborRoute().at && v.NeighborRoute() == Read(v.Serialize()).NeighborRoute(),
            "market movement follows the saved port clock");
        v.Apply(new(Op.GoHome));
        check(v.Tiles[Pos(24, 10)].Count == stored + 6 && v.Bartered == 0, "bartered rice returns inside the original hold");
        v.Apply(new(Op.Sail, 0, helm));
        v.Apply(new(Op.Barter, 2)); v.Apply(new(Op.Unload)); v = Read(v.Serialize());
        check(v.PilotSeal && v.Unloaded == 0 && v.Sales == 0 && v.InBaskets == 0, "barter and orders cannot spend the same bottle");
        v.Apply(new(Op.GoHome)); v = Read(v.Serialize());
        v.Pack[3] = 1;
        v.Apply(new(Op.Sail, 1, -1));
        check(!v.Away && v.PilotSeal && v.Pack[3] == 1, "failed departures retain the pilot seal");
        v.Apply(new(Op.Sail, 1, helm));
        check(v.Away && !v.PilotSeal && v.Pack[3] == 0 && v.NextFare == 2, "a valid next voyage spends the seal once");
        v.Pack[2] = 5; v.Apply(new(Op.Barter, 2));
        check(v.Bartered == 0 && v.Pack[2] == 5 && v.Pack[3] == 0, "missing ore does not consume a barter choice");
        v.Pack[2] = 6; v.Apply(new(Op.Barter, 2)); v.Apply(new(Op.Barter, 1));
        check(v.Bartered == 2 && !v.Bellows && v.Pack[2] == 0 && v.Pack[3] == 1, "ore keeps its exact exchange rate and excludes bellows");
        v = Boat(2); v.Apply(new(Op.Sail, 1, helm)); StartJob(v);
        int logs = v.Pack[1];
        while (v.Heat != 26) v.Advance();
        check(!v.HotEnough, "bare forge rejects early hammering");
        v.Apply(new(Op.Barter, 1)); v = Read(v.Serialize()); v.Apply(new(Op.Barter, 1));
        v.Apply(new(Op.Quay, 0, Furnace));
        check(v.Pack[1] == logs - 4 && v.Bellows && v.ForgeLevel == 1 && v.InBaskets == 0,
            "assisted strike uses the widened band and actual wood, once");
        v.Apply(new(Op.GoHome));
        check(!v.Bellows && v.LowHeat == 38 && v.HighHeat == 62, "bellows are a single-visit benefit");
    }
}
