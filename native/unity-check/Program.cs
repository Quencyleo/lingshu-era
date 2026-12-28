using LingShu.Game;
using static LingShu.Game.Valley;
static void Check(bool b,string s)
{
    if(!b)throw new Exception(s);
    Console.WriteLine("PASS "+s);
}
Console.WriteLine(typeof(Valley).Assembly.FullName);
Check(Atlas.HasEarth && typeof(Valley).Assembly.GetManifestResourceNames().Count(n=>n.StartsWith("art/"))>150,"world map and sprite bank embedded");
int keg=Pos(17,11), gap=Pos(17,13);
var plain=Start(Atlas.EarthSeed,-1);
plain.Apply(new(Op.Touch,(int)Item.Rice,keg));
Check(plain.Tiles[keg].Work==1 && plain.Pack[0]==16 && plain.Rate[keg]==2,"deposit 2 rice with open wall");
var room=Read(plain.Serialize());
room.Apply(new(Op.Place,(int)Block.Wall,gap));
Check(room.Rate[keg]==4 && room.Indoor(keg),"close room for 2x");
for (int n=0;n<90;n++){plain.Advance();room.Advance();}
Check(room.Tiles[keg].Count==1 && plain.Tiles[keg].Count==0,"90 ticks: finished indoors, still brewing outside");
room.Apply(new(Op.Touch,-1,keg));
Check(room.Pack[5]==1,"collect one bottle");
var shop=Read(room.Serialize());
int coins=shop.Pack[6],price=shop.Price;
shop.Apply(new(Op.Trade,0));
Check(shop.Sales==1 && shop.Pack[5]==0 && shop.Pack[6]==coins+price,"trade bottle for "+price+" coins");
shop.Apply(new(Op.ReserveWine));
Check(!shop.EmergencyWine,"sold bottle cannot also save a life");
var ally=Read(room.Serialize());
int trust=ally.People[1].Trust;
ally.Apply(new(Op.Touch,5,ally.People[1].At));
Check(ally.People[1].Trust==trust+14 && ally.Pack[5]==0,"share with companion for 14 trust");
room.Apply(new(Op.ReserveWine));
var reserved=Read(room.Serialize());
Check(reserved.EmergencyWine && reserved.Pack[5]==0,"reserve persists through portable save round trip");
reserved.Apply(new(Op.ReserveWine));
Check(!reserved.EmergencyWine && reserved.Pack[5]==1,"release stock safely");
void Strike(Valley v)
{
    v.People[0].Hp=7;
    v.People[0].At=Home;
    v.Foes.Clear();
    v.Foes.Add(new Hostile{At=Home+1,Hp=160,Max=160,Type=2});
    v.Advance();
}
Strike(room);
Check(room.People[0].Hp==35 && !room.EmergencyWine,"lethal boss hit consumes exactly one reserved bottle; 35 HP");
Strike(room);
Check(room.People[0].Hp==0,"second lethal hit is not prevented");
Strike(shop);
Check(shop.People[0].Hp==0,"same hit after selling wine downs defender");
var colony=Read(ally.Serialize());
colony.Apply(new(Op.Place,(int)Block.Bot,Pos(17,14)));
Check(colony.Bots.Count==0 && colony.Pack[6]==4,"4 starting coins cannot buy an 8 coin courier");
colony=Start(Atlas.EarthSeed,-1);
colony.Apply(new(Op.Place,(int)Block.Wall,gap));
colony.Apply(new(Op.Touch,0,keg));
for(int n=0;n<90;n++) colony.Advance();
colony.Apply(new(Op.Touch,-1,keg));
colony.Apply(new(Op.Trade,0));
Check(colony.Pack[6]==10,"first sale funds the courier without free resources");
colony.Apply(new(Op.Place,(int)Block.Bot,Pos(17,14)));
colony.Apply(new(Op.Touch,0,Pos(16,11)));
for(int n=0;n<190;n++){ if(colony.Event!=null)colony.Apply(new(Op.Decide,0)); colony.Advance(); }
Check(colony.Bots.Count==1 && colony.Tiles[Pos(18,11)].Count>=1,"warehouse -> bot -> barrel -> basket");
var voyage=Read(Flotilla(Atlas.EarthSeed,-1,0).Serialize());
Check(voyage.Shipyard && voyage.Hull(Pos(29,11)).Count>30,"original shipyard still loads");
Console.WriteLine("PASS "+typeof(Valley).Assembly.Location);
