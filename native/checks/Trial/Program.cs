using System.Diagnostics;
using System.Reflection;
using LingShu.Game;
using LingShu.Engine;
using LingShu.ModKit;
using static LingShu.Game.Valley;
int count = 0;
void Ok(bool condition, string name)
{
    if (!condition) throw new Exception(name);
    Console.WriteLine($"PASS {++count:00} {name}");
}
int keg = Pos(17, 11), warehouse = keg - 1, basket = keg + 1, gap = Pos(17, 13), seed = 2728;
Valley New(int mode = 0) => Start(seed, -1, mode);
void Run(Valley w, int n, int decision = 2)
{
    for (int i = 0; i < n && w.Victory == 0; i++)
    {
        if (w.Event != null)
        {
            int pick = w.Event.Title == "西桥的铃声" ? decision : w.Event.Options.Length - 1;
            w.Apply(new(Op.Decide, pick));
            if (w.Event != null) throw new Exception("stuck " + w.Event.Title);
        }
        w.Advance();
    }
}
Ok(Atlas.HasEarth, "optional Earth geography pack installed and validated");
var earth = new Atlas(Atlas.EarthSeed);
Ok(earth.Moons.SequenceEqual(new[] { "月球" }) && new Atlas(seed).Moons.Count == 0, "Earth has one natural satellite, independent of procedural maps");
int yangtze = earth.Pick(Biome.River), tibet = earth.Near(Biome.Mountain, 88, 33);
Ok(earth.Cells.Length == 28800 && earth.Cells[yangtze].Kind == Biome.River && Math.Abs(earth.Longitude(yangtze) - 114) < 1.5 &&
    Math.Abs(earth.Latitude(yangtze) - 30.5) < 1.5 && earth.Cells[tibet].Kind == Biome.Mountain && Math.Abs(earth.Latitude(tibet) - 33) < 2 &&
    earth.Cells[60 * earth.Columns + 26].Kind == Biome.Sea, "Earth land, Pacific, highland and river geography");
var earthStart = Start(Atlas.EarthSeed, yangtze);
var highland = Start(Atlas.EarthSeed, tibet);
Ok(earthStart.Tiles.Count(t => t.T == Terrain.Water) > 25 && highland.Tiles.Count(t => t.T == Terrain.Rock) > earthStart.Tiles.Count(t => t.T == Terrain.Rock) &&
    Read(earthStart.Serialize()).Site == yangtze, "Earth choice drives local terrain, large grid site survives save");
var eastShip = Flotilla(Atlas.EarthSeed, yangtze, 0);
eastShip.Apply(new(Op.Sail, 1, Pos(29, 11))); eastShip = Read(eastShip.Serialize());
Ok(eastShip.Away && eastShip.Origin == yangtze && eastShip.Site == earth.Port(yangtze, 1) && eastShip.Ground == Biome.Mountain, "Earth voyage resolves against the loaded grid");
eastShip.Apply(new(Op.GoHome));
Ok(eastShip.Site == yangtze && eastShip.Seed == Atlas.EarthSeed && !eastShip.Away, "Earth return preserves origin and world identity");
var a = new Atlas(seed);
var b = Start(seed, a.Pick(Biome.Mountain));
var c = New();
Ok(c.Ground == Biome.River && c.Tiles.Count(t => t.T == Terrain.Water) > 24
   && b.Tiles.Count(t => t.T == Terrain.Rock) > c.Tiles.Count(t => t.T == Terrain.Rock), "river/mountain landing changes local topology");
Console.WriteLine($"River: {c.Tiles.Count(t => t.T == Terrain.Water)} wet; mountain: {b.Tiles.Count(t => t.T == Terrain.Rock)} rocks");
var rivers = new Grid(W, H);
Ok(rivers.Next(Array.FindIndex(c.Tiles, t => t.T == Terrain.Water), Array.FindLastIndex(c.Tiles, t => t.T == Terrain.Water), i => c.Tiles[i].T == Terrain.Water) >= 0, "continuous river north to south");
Ok(c.Serialize() == New().Serialize(), "reproducible seed");
var v = New();
v.Apply(new(Op.Touch, 1, keg));
Ok(v.Pack[1] == 32 && v.Tiles[keg].Work == 0, "wrong item rejected");
v.Apply(new(Op.Touch, 0, keg)); v.Apply(new(Op.Touch, 0, keg)); Run(v, 90);
Ok(v.Pack[0] == 16 && v.Tiles[keg].Count == 0 && v.Tiles[keg].Work == 181, "manual load, duplicate blocked; outdoor 1x");
Run(v, 90); v.Apply(new(Op.Touch, -1, keg)); v.Apply(new(Op.Trade, 0));
Ok(v.Pack[5] == 0 && v.Pack[6] >= 9 && v.Sales == 1, "take first wine, sell abroad");
v = New();
v.Apply(new(Op.Place, (int)Block.Wall, gap)); v.Apply(new(Op.Touch, 0, keg)); Run(v, 90);
Ok(v.Rate[keg] == 4 && v.Tiles[keg].Count == 1, "sealed and paved 2x");
v.Apply(new(Op.Place, (int)Block.Remove, keg + W));
Ok(v.Rate[keg] == 3, "bare tile room 1.5x");
v.Apply(new(Op.Place, (int)Block.Remove, gap));
Ok(v.Rate[keg] == 2, "breach returns outdoors");
v = New(); v.Apply(new(Op.Touch, 0, keg)); Run(v, 180); v.Apply(new(Op.Touch, -1, keg));
Run(v, 31, 1);
Ok(v.People.Count == 4 && v.Pack[5] == 0, "wine saves visitor; becomes brewer");
var x = New(); Run(x, 211, 2);
Ok(x.People.Count == 3 && x.People[1].Trust < 25, "alternative costs trust");
x = New(); Run(x, 211, 0); Ok(!x.People[1].Able && x.People.Count == 3, "rescue removes farmer from duties"); Run(x, 200);
Ok(x.People.Count == 4 && x.People[1].Able, "returns with sister");
v = New(); v.Apply(new(Op.Place, (int)Block.Wall, gap)); v.Apply(new(Op.Touch, 0, keg)); Run(v, 90);
v.Apply(new(Op.Touch, -1, keg)); v.Apply(new(Op.Trade, 0)); v.Apply(new(Op.Touch, 0, warehouse));
v.Apply(new(Op.Place, (int)Block.Bot, Pos(17, 14)));
Ok(v.Bots.Count == 1 && v.Tiles[warehouse].Count == 6, "build carrier from sale");
Run(v, 60); string mid = v.Serialize(); var restored = Read(mid); Ok(mid == restored.Serialize(), "save roundtrip during production");
Run(v, 500); Run(restored, 500);
Ok(v.Serialize() == restored.Serialize(), "deterministic continuation");
Ok(v.Tiles[basket].Count == 3 && v.Tiles[warehouse].Count == 0, "carrier delivered three real batches");
v = New(); v.Tiles[basket].Count = 3; v.Apply(new(Op.Trade, 6)); Run(v, 15);
Ok(v.Trader != null && v.Tiles[basket].Count == 3, "merchant walks from border, no instant sale");
Run(v, 148); Ok(v.Tiles[basket].Count == 0 && v.Sales == 3 && v.Pack[6] >= 19, "contract collects basket and pays");
v = New(); v.Tiles[basket].Count = 2; v.Apply(new(Op.Trade, 8));
v.Apply(new(Op.Place, (int)Block.Wall, gap)); v.Apply(new(Op.Place, (int)Block.Remove, gap + 1)); v.Apply(new(Op.Place, (int)Block.Wall, gap + 1));
Run(v, 150); Ok(v.Sales == 0 && v.Tiles[basket].Count == 2, "blocked room prevents foreign pickup");
v.Apply(new(Op.Place, (int)Block.Door, gap)); Run(v, 210);
Ok(v.Tiles[basket].Count == 0 && v.Tribute == 1, "open road lets truce delegation take two wines");
v = New(); v.Pack[6] = 8; v.Apply(new(Op.Place, (int)Block.Wall, gap));
v.Apply(new(Op.Place, (int)Block.Remove, gap + 1)); v.Apply(new(Op.Place, (int)Block.Wall, gap + 1));
v.Apply(new(Op.Place, (int)Block.Bot, Pos(17, 14))); v.Apply(new(Op.Touch, 0, warehouse)); Run(v, 200);
Ok(v.Tiles[warehouse].Count == 6 && v.Tiles[basket].Count == 0, "sealed route blocks robot");
v.Apply(new(Op.Place, (int)Block.Door, gap)); Run(v, 180);
Ok(v.Tiles[basket].Count > 0, "door restores logistics");
v = New(); int rock = Pos(25, 17); v.Apply(new(Op.Place, (int)Block.Harvest, rock)); Run(v, 100);
Ok(v.Tiles[rock].T == Terrain.Grass && v.Pack[2] >= 16, "dig rock and reclaim land");
v = New(); v.Apply(new(Op.Touch, -1, Pos(27, 9), 2)); Run(v, 110);
Ok(v.People[2].Trip > 0, "expedition departure"); Run(v, 230);
Ok(v.Event?.Title == "断剑尚鸣" || v.People[2].Trip == 0, "expedition returns");
v = New(); v.Apply(new(Op.Place, (int)Block.Altar, Pos(22, 15))); v.Apply(new(Op.Touch, -1, Pos(22, 15), 0)); Run(v, 300);
Ok(v.People[0].Level >= 1, "cultivation changes power");
v = New(); v.Apply(new(Op.Trade, 0)); Ok(v.Pack[6] == 4, "no sale without goods");
v = New(2); v.Pack[5] = 2; v.Apply(new(Op.Trade, 2)); Run(v, 440);
Ok(!v.Raid && v.Foes.Count == 0, "diplomatic truce cancels attack");
v = New(2); Run(v, 431); Ok(v.Foes.Count >= 2, "unpaid first raid");
v.Lamp = 1; foreach (var p in v.People) p.Trip = 500; v.Foes[0].At = Home + 1; Run(v, 50);
Ok(v.Victory < 0, "breached lamp ends game");
v = New(2); v.Apply(new(Op.Place, (int)Block.Tower, Home - 4)); v.Apply(new(Op.Place, (int)Block.Tower, Home + 4));
v.Apply(new(Op.Place, (int)Block.Altar, Home + 1)); Run(v, 6000, 0);
Console.WriteLine($"seven-night result {v.Victory}, day {v.Day}, killed {v.Slain}, members {v.People.Count}, lamp {v.Lamp}");
Ok(v.Victory == 1 && v.Slain > 0, "playable seven-night victory");
v = New(); v.Pack[2] = 30; v.Pack[3] = 20;
for (int i = 0; i < 8; i++) v.Apply(new(Op.Place, (int)Block.Deck, Pos(15 + i, 16)));
v.Apply(new(Op.Place, (int)Block.Helm, Pos(15, 16))); v.Apply(new(Op.Place, (int)Block.Motor, Pos(16, 16)));
v.Apply(new(Op.Touch, -1, Pos(15, 16))); Ok(v.Event == null, "unfinished ship stays grounded");
v.Apply(new(Op.Place, (int)Block.Motor, Pos(20, 16))); v.Apply(new(Op.Touch, -1, Pos(15, 16))); v.Apply(new(Op.Decide, 0));
Ok(v.Victory == 2, "connected ship launches");
v = New();
v.Apply(new(Op.Place, (int)Block.Roof, keg));
Ok(v.Covered[keg] && !v.Indoor(keg) && v.Rate[keg] == 2, "supported awning alone does not make an indoor room");
v.Apply(new(Op.Place, (int)Block.Wall, gap));
var roofView = v.Freeze();
v.Apply(new(Op.Place, (int)Block.Skylight, keg));
Ok(!v.Covered[keg] && v.Rate[keg] == 2 && roofView.Covered[keg] && roofView.Rate[keg] == 4, "roof override is per tile and prior snapshot remains stable");
v = Read(v.Serialize());
Ok(!v.Covered[keg] && v.Covered[basket], "roof rules survive save and load");
v.Apply(new(Op.Place, (int)Block.AutoRoof, keg)); Ok(v.Rate[keg] == 4, "auto-roof restores 2x");
int crop = Pos(17, 12); v.Apply(new(Op.Place, (int)Block.Farm, crop)); Run(v, 30);
Ok(v.Tiles[crop].Work == 0, "covered farm needs sunlight");
v.Apply(new(Op.Place, (int)Block.Skylight, crop)); Run(v, 30);
Ok(v.Tiles[crop].Work > 0 && v.Rate[keg] == 4, "skylight starts crop without uncovering neighbor");
v = Demonstration(); int helm = Pos(29, 11), landing = Pos(29, 18), delta = landing - helm, barrel = Pos(25, 10);
var shape = v.Hull(helm);
Ok(shape.Count == 45 && v.Rate[barrel] == 4, "assembled 45 connected cells with enclosed work cabin");
int fuel = v.Pack[3]; v.Apply(new(Op.Moor, helm, Home)); v.Apply(new(Op.Moor, helm, Pos(0, 0)));
Ok(v.Pack[3] == fuel && v.Dockings == 0 && v.Tiles[Home].B == Block.Lamp, "occupied/off-map destinations rejected atomically");
v.People[0].At = landing; v.Apply(new(Op.Moor, helm, landing));
Ok(v.Dockings == 0, "cannot crush a bystander");
v.People[0].At = Pos(28, 11); v.People[0].Task = "驻守"; v.People[0].Target = v.People[0].At;
for (int n = 0; n < 40 && v.Bots[0].Cargo == 0; n++) v.Advance();
int botAt = v.Bots[0].At; int cargo = v.Bots[0].Cargo; int passenger = v.People[0].At;
v.Apply(new(Op.Moor, helm, landing));
Ok(v.Dockings == 1 && v.Pack[3] == fuel - 1 && v.Hull(landing).SetEquals(shape.Select(j => j + delta)), "translation preserves hull topology, costs one jade");
Ok(cargo == -2 && v.Bots[0].At == botAt + delta && v.Bots[0].Cargo == cargo && v.People[0].At == passenger + delta && v.People[0].Target == passenger + delta, "crew, carried grain and assigned positions travel together");
Run(v, 45); int fermenting = v.Tiles[barrel + delta].Work;
v = Read(v.Serialize()); v.Apply(new(Op.Moor, landing, helm));
Ok(v.Dockings == 2 && fermenting > 0 && v.Tiles[barrel].Work == fermenting && v.Tiles[barrel + delta].B == Block.None, "reverse move keeps in-progress recipe after reload");
Run(v, 130); Ok(v.Tiles[barrel + 1].Count == 1 && v.Tiles[keg].Work == 0, "ship and shore logistics stay independent after moving");
// Launch from a selected region while one carrier is in transit and a shore brewery is running.
v = Flotilla(seed, a.Pick(Biome.Mountain), 2);
v.Apply(new(Op.Touch, 0, keg));
v.Apply(new(Op.Place, (int)Block.Bot, Pos(17, 12)));
v.People[0].At = Pos(28, 11); v.People[0].Task = "驻守"; v.People[0].Target = v.People[0].At;
for (int n = 0; n < 35 && v.Bots[0].Cargo == 0; n++) v.Advance();
var origin = v.Freeze(); int startSite = v.Site; var boat = v.Hull(helm);
Ok(v.Mode == 2 && v.Ground == Biome.Mountain && v.Bots.Count == 2 && v.Bots[0].Cargo == -2, "selected terrain and mode, independent carriers");
v.Apply(new(Op.Sail, 7, helm)); v.Apply(new(Op.Sail, 0, basket));
v.Foes.Add(new() { At = Home - 1 }); v.Apply(new(Op.Sail, 0, helm)); v.Foes.Clear();
Ok(!v.Away && v.Pack[3] == origin.Pack[3] && v.Tiles.SequenceEqual(origin.Tiles), "invalid port, bad helm and raid cost nothing");
v.Apply(new(Op.Sail, 0, helm));
int moved = v.Find(Block.Helm).Single() - helm;
Ok(v.Away && v.Site == a.Port(startSite, 0) && v.Site != startSite && v.Local == 0 && v.Pack[3] == origin.Pack[3] - Fare &&
   v.Hull(helm + moved).SetEquals(boat.Select(i => i + moved)) && v.Rate[barrel + moved] == 4,
   "foreign harbor uses a different atlas site and the original 45-tile workshop");
Ok(v.People[0].At == origin.People[0].At + moved && v.Bots.Single().Cargo == -2 && v.Bots[0].Reserved == barrel + moved, "crew and loaded carrier keep relative coordinates and reservation");
v.Apply(new(Op.Place, (int)Block.Remove, helm + moved)); v.Apply(new(Op.Moor, helm + moved, landing));
v.Apply(new(Op.Touch, -1, helm + moved)); v.Apply(new(Op.Trade, 3)); v.Apply(new(Op.Sail, 1, helm + moved)); v.Apply(new(Op.Unload));
Ok(v.Victory == 0 && v.Tiles[helm + moved].B == Block.Helm && v.Pack[6] == origin.Pack[6] && v.Unloaded == 0 && v.Local == 0, "port blocks reconstruction, duplicate sailing, launch, remote purchases and empty orders");
Run(v, 45); v = Read(v.Serialize());
Ok(v.Away && v.Clock == 45 && v.Tiles[barrel + moved].Work > 0, "in-port save restores the running barrel and suspended home");
Run(v, 104);
Ok(v.InBaskets == 1 && v.Produced == 1, "real carrier finishes a batch abroad");
v.Apply(new(Op.Touch, -1, Home)); v.Apply(new(Op.Unload));
Ok(v.InBaskets == 0 && v.Unloaded == 1 && v.Pack[6] == origin.Pack[6] + 9 && v.Sales == 1, "market right click consumes exactly one physical bottle");
v = Read(v.Serialize()); var snapshot = v.Freeze(); string checkpoint = snapshot.Serialize();
v.Apply(new(Op.GoHome)); v.Apply(new(Op.GoHome));
Ok(!v.Away && v.Voyages == 1 && v.Site == startSite && v.Clock == origin.Clock && v.People.SequenceEqual(origin.People) &&
    v.Bots.Contains(origin.Bots[1]) && Enumerable.Range(0, W * H).Where(i => !boat.Contains(i)).All(i => v.Tiles[i].Equals(origin.Tiles[i])),
    "return restores all non-ship cells, shore robot, assignments and clock with no second fare");
Ok(boat.All(i => v.Tiles[i].Equals(snapshot.Tiles[i + moved])) && v.Bots.Single(bot => boat.Contains(bot.At)).Cargo == snapshot.Bots[0].Cargo,
    "return preserves the latest in-flight work without copying old ship stock");
Run(v, 15); Ok(checkpoint == snapshot.Serialize(), "resuming homeland does not mutate the renderer's port snapshot");
v = Flotilla(seed, a.Port(startSite, 1), 2); v.Tiles[barrel + 1].Count = 5;
int mineral = v.Pack[2], jade = v.Pack[3]; v.Clock = 209; v.Apply(new(Op.Sail, 1, helm));
Ok(v.Away && v.Site != v.Origin && v.Local == 1, "a colony on the preferred harbor is routed to a distinct site");
for (int i = 0; i < 5; i++) v.Apply(new(Op.Unload));
Ok(v.Unloaded == 3 && v.InBaskets == 2 && v.Pack[2] == mineral + 12 && v.Pack[3] == jade - Fare + 3, "stone port order limit, no excess payout");
Run(v, PortTicks);
Ok(!v.Away && v.Clock == 209 && v.Pace == 0 && v.Voyages == 1 && v.Event == null && v.Foes.Count == 0, "timed return pauses without a phantom raid");
v.Advance(); Ok(v.Event?.Title == "西桥的铃声", "home event not skipped by a voyage");
v = Demonstration(); v.Pack[3] = 1; v.Apply(new(Op.Sail, 1, helm));
Ok(!v.Away && v.Pack[3] == 1, "no stranding when fuel runs short");
var sky = SkyStudy();
int stoneBefore = sky.Pack[2], jadeBefore = sky.Pack[3];
for (int i = 0; i < 8; i++) sky.Apply(new(Op.RaiseArc));
Ok(sky.ArcPieces == 12 && sky.Pack[2] == stoneBefore - 8 && sky.Pack[3] == jadeBefore - 4, "completed ring spends exactly four more segments and ignores extra orders");
sky = Read(sky.Serialize()); sky.Clock = 599; sky.Advance();
Ok(sky.Lamp == 94 && sky.ArcPieces == 12, "completed orbital array repairs the real lamp at dawn after reload");
var expedition = Flotilla(Atlas.EarthSeed, -1, 0);
var storeBefore = expedition.Pack.ToArray();
expedition.Apply(new(Op.Outpost, 8)); expedition.Apply(new(Op.Outpost, 1, 1));
Ok(expedition.Pack.SequenceEqual(storeBefore) && expedition.Network.Target == 0, "no skipping relays or signing an unfunded charter");
expedition.Apply(new(Op.Outpost, 1)); expedition.Apply(new(Op.Outpost, 1));
Run(expedition, 12);
var midflight = expedition.Freeze();
expedition = Read(expedition.Serialize()); Run(expedition, 18);
Ok(midflight.Network.Remaining == 18 && expedition.Network.Linked(1) && expedition.Pack[2] == storeBefore[2] - 2 &&
    expedition.Network.Supply == 9, "one flight, one deduction, snapshot isolation and in-flight save");
expedition.Apply(new(Op.RaiseArc)); expedition.Pack[5] = 1; var cash = expedition.Pack[6]; expedition.Apply(new(Op.Outpost, 2, 1));
Run(expedition, 42);
Ok(expedition.Network.Linked(2) && expedition.Pack[5] == 0 && expedition.Pack[6] == cash - 4, "wine charter opens the Venus trade route");
expedition.Network.Threat = 1; expedition.Network.PeriodTick = 199; expedition.Advance();
Ok(expedition.Network.Cut(1) && !expedition.Network.Linked(2) && expedition.Network.Own(2), "unescorted lunar loss suspends downstream production but preserves stations");
expedition.Network.Supply = 0; expedition.Apply(new(Op.Outpost, 1)); Run(expedition, 20);
Ok(expedition.Network.Linked(2), "repair from Earth reconnects the chain even at zero supply");
expedition.Apply(new(Op.Escort, 1)); expedition.Network.Threat = 1; expedition.Network.PeriodTick = 199; expedition.Advance();
Ok(expedition.Network.Linked(1) && expedition.Network.Supply == 1, "assigned escort prevents raid and supply is settled");
var independent = Demonstration(); independent.Apply(new(Op.Outpost, 1));
Ok(independent.Network.Bases == 1 && independent.Network.Target == 0, "procedural star has no accidental Earth network");
var campaign = Flotilla(Atlas.EarthSeed, -1, 0);
campaign.Apply(new(Op.Trade, 1)); campaign.Apply(new(Op.Trade, 4));
void AdvanceNetwork(Valley game, int ticks)
{
    for (int i = 0; i < ticks && game.Victory == 0; i++)
    {
        var n = game.Network;
        if (game.Event != null) game.Apply(new(Op.Decide, 2));
        if (n.Threat > 0 && n.Guard != n.Threat) game.Apply(new(Op.Escort, n.Threat));
        if (n.Supply < 6) game.Apply(new(Op.Provision));
        game.Advance();
    }
}
// No injected currency or privileged progression. Every station is bought through the order path.
for (int i = 1; i <= 8; i++)
{
    for (int j = campaign.ArcPieces; j < SolarNetwork.Nodes[i].Mirrors; j++) campaign.Apply(new(Op.RaiseArc));
    campaign.Apply(new(Op.Outpost, i));
    if (campaign.Network.Target != i) throw new Exception("Blocked at " + i + ": " + campaign.Note + " " + string.Join(",", campaign.Pack));
    // Story decisions pause the network for one tick; wait for the real arrival, not the estimate.
    for (int wait = 0; campaign.Network.Target != 0 && wait < 110; wait++) AdvanceNetwork(campaign, 1);
    if (campaign.Network.Target != 0) throw new Exception("Flight failed to arrive at " + i);
}
Ok(campaign.Network.Active == 8 && campaign.Victory == 0 && campaign.Network.Streak == 0, "all eight links from starting stock, no instant victory");
AdvanceNetwork(campaign, SolarNetwork.Period - campaign.Network.PeriodTick);
campaign.Apply(new(Op.RaiseArc)); campaign.Apply(new(Op.RaiseArc));
Ok(campaign.ArcPieces == 12, "final two mirrors funded through the live supply loop");
var shortage = Read(campaign.Serialize());
shortage.Network.Threat = 0; shortage.Network.Supply = 0; shortage.Network.PeriodTick = 199; shortage.Network.Streak = 2;
shortage.Advance();
Ok(shortage.Victory == 0 && shortage.Network.Streak == 0 && shortage.Network.Cut(8), "supply deficit breaks the outer route and resets the victory streak");
AdvanceNetwork(campaign, 400);
Ok(campaign.Network.Streak == 2 && campaign.Victory == 0, "two protected periods do not win");
campaign = Read(campaign.Serialize()); AdvanceNetwork(campaign, 200);
Ok(campaign.Network.Crowned && campaign.Victory == 3 && campaign.Network.Streak == 3, "solar victory: eight stable links and three continuous supplied periods across reload");
campaign.Apply(new(Op.Continue)); AdvanceNetwork(campaign, 205);
Ok(campaign.Victory == 0 && campaign.Network.Crowned, "solar victory is not re-awarded after continuing");
if (args.Length > 0)
{
    var mods = new ModHub(); var assembly = Assembly.LoadFrom(Path.GetFullPath(args[0]));
    ((ISectMod)Activator.CreateInstance(assembly.GetType("Spring")!)!).Install(mods);
    v = New(); Run(v, 599); v.Advance(mods); Ok(v.Pack[4] == 5, "sample DLL receives dawn callback");
}
string file = Path.GetFullPath("qa/check-save.json"); Disk.Commit(file, "one"); Disk.Commit(file, "two");
Ok(File.ReadAllText(file + ".bak") == "one" && File.ReadAllText(file) == "two", "atomic replace + backup");
var sw = Stopwatch.StartNew(); int ticks = 0;
for (int i = 0; i < 12; i++)
{
    v = Start(2820 + i, -1, 1); Run(v, 5200); ticks += v.Tick;
    if (v.Victory == 0) throw new Exception("simulation stalled");
}
Console.WriteLine($"HEADLESS {ticks} ticks / {sw.Elapsed.TotalMilliseconds:F1}ms (no renderer, no I/O; not a comparative benchmark)");
var logs = new System.Collections.Concurrent.ConcurrentBag<string>();
using (var runner = new Clockwork<object, int>(ms => Thread.Sleep(ms), () => new object(), () => { }, () => 0, logs.Add))
{
    runner.Send(4050); for (int i = 0; i < 52; i++) { runner.PaintBeat(); Thread.Sleep(100); }
}
foreach (string s in logs) Console.WriteLine(s);
Ok(logs.Any(s => s.Contains("STALL")) && logs.Any(s => s.Contains("RECOVERED")), "injected sim stall and recovery");
Console.WriteLine("ALL CHECKS PASSED");
