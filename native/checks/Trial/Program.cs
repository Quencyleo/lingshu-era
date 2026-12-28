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
