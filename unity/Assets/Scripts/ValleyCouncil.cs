using System;
using System.Linq;
using UnityEngine;
using LingShu.Game;
using static LingShu.Game.Valley;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        int council=-1,helmIndex,moorFrom=-1,landing=-1,mode=1;
        bool shipStart,confirmLanding;
        Atlas atlas;
        Texture2D landMap;
        static readonly string[] chapters={"门人","膳房","工造","邦交","归舟","太阳系","选落点"};
        static readonly Block[] craft={Block.Altar,Block.Table,Block.Roof,Block.Skylight,Block.AutoRoof,Block.Fix,
            Block.Heal,Block.Lightning,Block.Wind,Block.Dome,Block.Deck,Block.Motor,Block.Helm,Block.Remove};
        void Chapter(int n)
        {
            council=n;photo=false;confirmLanding=false;stroke=-1;dragging=false;
            if(n==6 && atlas==null)Rechart(game.Seed);
        }
        void CouncilKeys()
        {
            if(game.Event!=null||game.Victory!=0){council=-1;return;}
            if(guide)return;
            if(Input.GetKeyDown(KeyCode.Tab))Chapter(council<0?0:-1);
            if(Input.GetKeyDown(KeyCode.G))Chapter(council==4?-1:4);
            if(Input.GetKeyDown(KeyCode.J))Chapter(council==5?-1:5);
            if(Input.GetKeyDown(KeyCode.M))Chapter(council==6?-1:6);
            if(Input.GetKeyDown(KeyCode.C))Chapter(council==2?-1:2);
        }
        void FastButtons()
        {
            float left=LogicalWidth-310;
            int p=!game.Away&&(game.Pack[5]>0||game.EmergencyWine)?280:172;
            Panel(new Rect(left,p,286,91));
            if(Tap(new Rect(left+10,p+10,128,32),"宗务  Tab",false,15))Chapter(0);
            if(Tap(new Rect(left+146,p+10,130,32),"工造  C",false,15))Chapter(2);
            if(Tap(new Rect(left+10,p+49,128,32),game.Away?"交货返航  G":"归舟  G",false,15))Chapter(4);
            if(Tap(new Rect(left+146,p+49,130,32),"太阳系  J",false,15))Chapter(5);
        }
        void Council()
        {
            float w=LogicalWidth,h=LogicalHeight;
            Fill(new Rect(0,0,w,h),new Color(.018f,.053f,.073f,.64f));
            GUI.BeginGroup(new Rect((w-1096)/2,(h-666)/2,1096,666));
            Panel(new Rect(1,1,1087,656));
            Fill(new Rect(3,3,1082,650),new Color(.038f,.086f,.108f,.83f));
            Type(new Rect(34,15,600,50),"归 灯 宗 务     /     "+chapters[council],24,Gold);
            Type(new Rect(495,15,450,50),$"第 {game.Day} 日     灯火 {game.Lamp}     时间已停     选落点 M",16,Jade,false);
            if(Tap(new Rect(957,20,102,37),"返回  Esc")){Chapter(-1);GUI.EndGroup();return;}
            for(int i=0;i<chapters.Length;i++)
                if(Tap(new Rect(34+i*147,76,141,42),chapters[i],council==i,18))Chapter(i);
            Type(new Rect(36,127,1026,35),string.Join("       ",Book.Items.Select((item,i)=>item+"  "+game.Pack[i])),16,Quiet);
            Fill(new Rect(35,167,1022,1),Slate);
            switch(council)
            {
                case 0: Disciples();break;
                case 1: Kitchen();break;
                case 2: Workshop();break;
                case 3: Treaties();break;
                case 4: Ferry();break;
                case 5: SystemRoutes();break;
                case 6: Landings();break;
            }
            if(council>=0)Type(new Rect(36,595,1019,46),Time.unscaledTime<messageUntil?note:game.Note,16,Gold);
            GUI.EndGroup();
        }
        void Disciples()
        {
            for(int j=0;j<game.People.Count;j++)
            {
                var p=game.People[j];float y=182+j*75;
                Fill(new Rect(34,y,539,69),selected==p.Id?Ink(0x264c50):Coal);
                GUI.DrawTexture(new Rect(40,y+4,61,61),Picture("face"+p.Id),ScaleMode.ScaleToFit);
                Type(new Rect(112,y,300,32),p.Name+"   "+p.Task+"   "+p.Level+" 境",17,Jade);
                Type(new Rect(112,y+30,308,32),$"血 {p.Hp}   信 {p.Trust}   {Book.Lore[p.Id].Split('·')[0]}",15,Paper);
                if(Tap(new Rect(400,y+15,73,38),"近看",false,15,p.Trip==0))
                {selected=p.Id;FrameUnit();Chapter(-1);}
                if(Tap(new Rect(480,y+15,80,38),"自主",false,15,p.Able&&!game.Away))
                {selected=p.Id;Act(new Cmd(Op.Focus,0,-1,p.Id));}
                if(Event.current.type==EventType.MouseDown && new Rect(34,y,350,69).Contains(Event.current.mousePosition))selected=p.Id;
            }
            Type(new Rect(608,183,440,35),"谷 中 纪 事",19,Gold);
            for(int i=0;i<Math.Min(7,game.History.Count);i++)
                Type(new Rect(608,225+i*49,430,46),game.History[i],15,Quiet);
            Type(new Rect(37,555,556,46),"左键选人，右键派工、探秘或驻守。F 拉近，Home 回家。",15,Jade);
        }
        void Kitchen()
        {
            Type(new Rect(35,184,990,36),$"窖藏仙酿  {game.Vintage}     灵谷仙膳  {game.Banquets}     全队护命酒  "+(game.EmergencyWine?"已留":"未留"),19,Gold);
            Type(new Rect(35,227,990,50),"拿米酒右键空桶窖藏，熟后空手取。饮用后 90 秒内挡一次致命伤，保留 25 血并护身 2 秒，触发后 120 秒才能再喝。",16,Paper);
            Type(new Rect(35,278,710,52),"饭桌制膳：3 米、1 草药。平常 +22 血；30 血以内 +60，护身 2 秒，急救冷却 45 秒。",16,Quiet);
            if(Tap(new Rect(809,282,234,40),"制一份仙膳",false,16,!game.Away))Act(new Cmd(Op.Cook));
            for(int i=0;i<game.People.Count;i++)
            {
                var p=game.People[i];float y=341+48*i;
                string buff=p.SafeUntil>game.Tick?"护身":p.VintageUntil>game.Tick?$"续命 {(p.VintageUntil-game.Tick+9)/10} 秒":p.SoberAt>game.Tick?$"酒力 {(p.SoberAt-game.Tick+9)/10} 秒":"可饮";
                Type(new Rect(37,y,600,40),$"{p.Name}      气血 {p.Hp}       {buff}        "+(p.MealReady>game.Tick?"急救冷却":"急救就绪"),16,p.Hp<=30?Gold:Jade);
                if(Tap(new Rect(680,y,166,38),"饮窖藏仙酿",false,16,game.Vintage>0&&!game.Away&&p.Able))Act(new Cmd(Op.Toast,0,-1,p.Id));
                if(Tap(new Rect(856,y,187,38),"吃灵谷仙膳",false,16,game.Banquets>0&&!game.Away&&p.Able))Act(new Cmd(Op.Eat,0,-1,p.Id));
            }
        }
        void Workshop()
        {
            var n=game.PoweredTowers();
            Type(new Rect(35,181,1022,41),$"风力供能  {game.WindPower()}     运转护盾塔  {n}     盾能  {game.Charge}     已拦截  {game.Intercepts}      "+(n>=3?"行星护盾已合拢":game.UnderShield(Home)?"归灯有局部防护":"归灯未覆盖"),17,Jade);
            for(int j=0;j<craft.Length;j++)
            {
                var b=craft[j];var plan=Book.Plans[b];float y=235+j/7*99,x=34+j%7*147;
                var btn=new Rect(x,y,139,83);
                if(Tap(btn,"",tool==b,16,!game.Away))
                {ClearHand();tool=b;showBook=false;Chapter(-1);Show(plan.Name+" · 右键选格，Esc 取消");}
                Type(new Rect(x,y+7,139,32),plan.Name,17,tool==b?Coal:Paper,true);
                string cost=(plan.Wood>0?plan.Wood+"木 ":"")+(plan.Stone>0?plan.Stone+"石 ":"")+(plan.Jade>0?plan.Jade+"灵":"");
                Type(new Rect(x,y+42,139,32),cost==""?"选格":cost,14,tool==b?Coal:game.Afford(b)?Gold:Quiet,true);
                if(btn.Contains(Event.current.mousePosition))Type(new Rect(35,435,998,43),plan.Hint,18,Gold);
            }
            Type(new Rect(35,489,995,87),"右键落地。建聚灵阵后右键派门人修行；手拼归舟需要 8 格相连舟板、一舵两机。\n每台风力机供两座护盾塔。单塔防五格，三塔全境防护。开建日冕阵后，有敌袭的夜晚会有陨火。",16,Quiet);
        }
        void Treaties()
        {
            string[] goods={"售酒 +"+game.Price+" 钱","4 钱买石料","2 壶换今夜停战","4 钱买 10 米","6 钱买灵石","赠酒缓和关系"};
            for(int i=0;i<3;i++)
            {
                float x=34+i*344;
                Panel(new Rect(x,193,333,345));
                Type(new Rect(x+18,208,300,40),Atlas.States[i]+"   /   声望 "+game.Rep[i],19,Gold);
                for(int n=i;n<6;n+=3)
                    if(Tap(new Rect(x+15,264+(n/3)*49,300,42),goods[n],false,16,!game.Away&&game.CanTrade(n)))Act(new Cmd(Op.Trade,n));
                Type(new Rect(x+17,368,296,91),"上门收购 · "+game.ContractHint(i),16,Quiet);
                if(Tap(new Rect(x+15,474,300,43),game.Contract==i?"暂停这份酒契":"签订酒契",game.Contract==i,16,!game.Away))Act(new Cmd(Op.Trade,i+6));
            }
            Type(new Rect(34,552,1000,38),game.Trader==null?"有酒契后留酒在成品筐，白天商旅会沿路来取。":Atlas.States[game.Trader.Country]+"商旅   "+game.Trader.Task+"   携酒 "+game.Trader.Load,16,Jade);
        }
        void Ferry()
        {
            if(game.Away)
            {
                Type(new Rect(37,211,1009,44),$"{Ports[game.Local]}    /    船筐 {game.InBaskets} 壶    已交付 {game.Unloaded}/3     还有 {game.InPortSeconds} 秒返航",21,Gold);
                Type(new Rect(37,285,985,78),"停泊期间生产继续。手持米酒右键船上的成品筐装货，再到这里交货。每壶换得 "+Rewards[game.Local]+"。",18,Paper);
                if(Tap(new Rect(37,383,320,52),"交一壶酒"))Act(new Cmd(Op.Unload));
                if(Tap(new Rect(379,383,320,52),"带船返航")){Act(new Cmd(Op.GoHome));Chapter(-1);HomeView();}
                return;
            }
            var helms=game.Find(Block.Helm);
            if(helms.Length==0)
            {
                Type(new Rect(37,223,984,60),"还没有船舵。去工造铺 8 格连通的舟板，放一座船舵和两座灵机。",20,Gold);
                Type(new Rect(37,297,974,92),"想先试船上生产？选落点时选择「船坊起家」，会有一条能移动、能酿酒的归舟。这会新开一局，先按 F5 保存。",17,Quiet);
                if(Tap(new Rect(37,420,233,47),"去工造"))Chapter(2);
                if(Tap(new Rect(290,420,233,47),"选落点"))Chapter(6);
                return;
            }
            helmIndex%=helms.Length;int helm=helms[helmIndex];
            var hull=game.Hull(helm);
            string issue=game.SailingProblem(hull);
            Type(new Rect(35,191,790,40),$"归舟 {helmIndex+1} / {helms.Length}     舟板 {hull.Count}     灵机 {hull.Count(i=>game.Tiles[i].B==Block.Motor)}     船筐 {game.InBaskets} 壶    往返航次 {game.Voyages}",18,Gold);
            if(Tap(new Rect(867,188,185,42),"下一艘",false,16,helms.Length>1))helmIndex++;
            Type(new Rect(35,244,987,56),issue==""?"客港停留 45 秒，订单 3 壶，出发时付往返灵石 2 枚。":issue,16,Jade);
            for(int i=0;i<2;i++)
                if(Tap(new Rect(35+i*511,319,498,66),Ports[i]+"    /    每壶换 "+Rewards[i],false,18,issue==""))
                {Act(new Cmd(Op.Sail,i,helm));Chapter(-1);HomeView();break;}
            if(Tap(new Rect(35,417,315,47),"定位船舵"))
            {pivot=Pos3(helm,.32f);pitch=61;pitching=false;distance=13;Chapter(-1);}
            if(Tap(new Rect(374,417,315,47),"移泊 · 1 灵石"))
            {ClearHand();moorFrom=helm;Chapter(-1);Show("右键选择船舵的新位置，Esc 取消");}
            if(Tap(new Rect(710,417,330,47),"远航结局 · 确认后启程"))
            {Act(new Cmd(Op.Touch,-1,helm));Chapter(-1);}
            Type(new Rect(35,486,990,82),"移泊按实际甲板形状检查落点，船舱、工作台和船上机关人一起移动。首航前给船上的原料仓放些米。",16,Quiet);
        }
        void SystemRoutes()
        {
            var net=game.Network;
            string hazard=net.Threat>0?"下期袭扰 "+SolarNetwork.Nodes[net.Threat].Name:"航道平静";
            Type(new Rect(35,176,1030,41),$"母港 · 地球    补给 {net.Supply}    连通 {net.Active}/8    日冕 {game.ArcPieces}/12    稳定 {net.Streak}/3 期    {hazard}    {net.Due} 秒结算",17,Gold);
            for(int i=1;i<9;i++)
            {
                float y=222+(i-1)*39;
                var node=SolarNetwork.Nodes[i];string issue=game.FlightIssue(i,false);string barter=game.FlightIssue(i,true);
                Fill(new Rect(35,y,1018,37),i%2==1?Slate:Coal);
                Type(new Rect(49,y,224,37),node.Name+" · "+node.Work,15,Paper);
                Type(new Rect(276,y,130,37),net.Status(i)+(net.Target==i?" "+((net.Remaining+9)/10)+" 秒":""),15,net.Linked(i)?Jade:Gold);
                Type(new Rect(397,y,270,37),net.Linked(i)?node.Yield:issue==""||barter==""?node.Cost+" 石 + 1 灵 或 酒钱":issue,14,Quiet);
                if(Tap(new Rect(676,y+3,127,31),net.Cut(i)?"修复":"建站",false,15,issue==""))Act(new Cmd(Op.Outpost,i));
                if(Tap(new Rect(810,y+3,121,31),"1 酒 4 钱",false,14,barter==""&&!net.Cut(i)))Act(new Cmd(Op.Outpost,i,1));
                if(Tap(new Rect(937,y+3,112,31),net.Guard==i?"护航中":"护航",net.Guard==i,15,!game.Away&&net.Linked(i)))Act(new Cmd(Op.Escort,i));
            }
            if(Tap(new Rect(35,547,235,40),"3 米换 9 补给",false,16,game.Solar&&!game.Away))Act(new Cmd(Op.Provision));
            if(Tap(new Rect(282,547,228,40),"建一段日冕阵",false,16,!game.Away))Act(new Cmd(Op.RaiseArc));
            Type(new Rect(524,546,527,42),game.Solar?"保持八条线路与完整日冕三期。退出宗务后时间继续。":"需在地球落地，其他星图仍可行商。",15,Jade);
        }
        void Rechart(int seed)
        {
            atlas=new Atlas(seed);landing=seed==game.Seed?game.Origin:atlas.Pick(Biome.River);
            confirmLanding=false;
            int cols=atlas.Columns,rows=atlas.Rows;
            if(landMap!=null)Destroy(landMap);
            landMap=new Texture2D(cols,rows,TextureFormat.RGBA32,false){filterMode=FilterMode.Point};
            var colors=new Color32[atlas.Cells.Length];
            int[] rgb={0x1e475b,0x9bb469,0x396949,0x8c8474,0x5aacca};
            for(int i=0;i<atlas.Cells.Length;i++)
            {
                var c=atlas.Cells[i];
                bool border=c.Kind!=Biome.Sea&&i%cols>0&&atlas.Cells[i-1].Kind!=Biome.Sea&&atlas.Cells[i-1].Nation!=c.Nation;
                Color shade=Ink(rgb[(int)c.Kind]);shade*=.82f+.26f*(float)c.Height;shade.a=1;
                colors[(rows-1-i/cols)*cols+i%cols]=border?Gold:shade;
            }
            landMap.SetPixels32(colors);landMap.Apply(false,true);
        }
        void Landings()
        {
            Rect map=new Rect(36,183,680,339);
            GUI.DrawTexture(map,landMap);
            var mu=Event.current.mousePosition;
            if(map.Contains(mu)&&Event.current.type==EventType.MouseDown)
            {
                int pick=(int)((mu.x-map.x)*atlas.Columns/map.width)+(int)((mu.y-map.y)*atlas.Rows/map.height)*atlas.Columns;
                if(pick>=0&&pick<atlas.Cells.Length&&atlas.Cells[pick].Kind!=Biome.Sea){landing=pick;confirmLanding=false;}
            }
            float px=map.x+(landing%atlas.Columns+.5f)*map.width/atlas.Columns;
            float py=map.y+(landing/atlas.Columns+.5f)*map.height/atlas.Rows;
            Fill(new Rect(px-9,py-1,18,2),Gold);Fill(new Rect(px-1,py-9,2,18),Gold);
            var land=atlas.Cells[landing];
            Type(new Rect(739,183,319,38),atlas.IsEarth?"地球   /   选择落点":"星图 "+atlas.Seed,20,Gold);
            Type(new Rect(739,230,320,60),Atlas.States[land.Nation]+" · "+Atlas.Regions[(int)land.Kind]+"\n"+Atlas.Features[(int)land.Kind],16,Paper);
            for(int i=0;i<4;i++)
            {
                var b=(Biome)(i+1);
                if(Tap(new Rect(738+i%2*158,302+i/2*45,150,39),Atlas.Regions[i+1],land.Kind==b))
                {landing=atlas.Pick(b);confirmLanding=false;}
            }
            if(Tap(new Rect(738,407,308,39),shipStart?"船坊起家":"山门起家",shipStart)){shipStart=!shipStart;confirmLanding=false;}
            if(Tap(new Rect(738,458,308,39),"守夜 · "+(mode==0?"安居":mode==1?"隔夜来袭":"每夜来袭"))){mode=(mode+1)%3;confirmLanding=false;}
            if(Tap(new Rect(36,538,166,43),"地球"))Rechart(Atlas.EarthSeed);
            if(Tap(new Rect(212,538,151,43),"换一颗星球"))Rechart(UnityEngine.Random.Range(1000,990000));
            Type(new Rect(374,531,348,61),"新局替换当前进度。先 F5 存档。",15,Quiet);
            if(Tap(new Rect(738,531,308,53),confirmLanding?"确认替换当前局":"在此开局",true))
            {
                if(!confirmLanding){confirmLanding=true;return;}
                var next=shipStart?Valley.Flotilla(atlas.Seed,landing,mode):Valley.Start(atlas.Seed,landing,mode);
                Enter(next);HomeView();Chapter(-1);Show(next.Note);
            }
        }
    }
}
