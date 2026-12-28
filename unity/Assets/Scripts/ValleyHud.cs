using UnityEngine;
using LingShu.Game;
using static LingShu.Game.Valley;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        Font font;
        GUIStyle label;
        static readonly Color Paper=Ink(0xffefd2), Gold=Ink(0xffcd7d), Jade=Ink(0x89e3bb), Slate=Ink(0x203942),
            Quiet=Ink(0xb0c9c9), Shadow=new Color(.037f,.092f,.105f,.91f), Coal=Ink(0x11232c);
        static readonly string[] icons={"i_rice","i_wood","stone","i_spirit_stone","i_bloodginseng","i_spirit_wine","i_relic_dynasty_coin"};
        static readonly Block[] builds={Block.Wall,Block.Door,Block.Floor,Block.Bed,Block.Farm,Block.Keg,Block.Bot,Block.Store,
            Block.Basket,Block.Tower,Block.Spike,Block.Harvest,Block.Bridge,Block.Remove};
        void InitText()
        {
            font=Font.CreateDynamicFontFromOSFont(new[]{"Microsoft YaHei UI","Microsoft YaHei","SimHei","Noto Sans CJK SC"},20);
        }
        void Fill(Rect rect,Color c)
        {
            GUI.color=c;GUI.DrawTexture(rect,Texture2D.whiteTexture);GUI.color=Color.white;
        }
        void Type(Rect rect,string text,int px,Color c,bool middle=false)
        {
            label.fontSize=px;label.normal.textColor=c;
            label.alignment=middle?TextAnchor.MiddleCenter:TextAnchor.MiddleLeft;
            GUI.Label(rect,text,label);
        }
        void Panel(Rect r)
        {
            Fill(new Rect(r.x+3,r.y+5,r.width,r.height),new Color(0,.02f,.06f,.24f));
            Fill(r,Shadow);Fill(new Rect(r.x,r.y,r.width,1),new Color(1,.89f,.63f,.51f));
            Fill(new Rect(r.x,r.y,24,2),Gold);
        }
        bool Tap(Rect r,string s,bool on=false,int px=16,bool enabled=true)
        {
            bool hot=r.Contains(Event.current.mousePosition);
            Fill(r,on?Gold:hot&&enabled?Ink(0x375763):Slate);
            if(hot&&enabled)Fill(new Rect(r.x,r.yMax-2,r.width,2),on?Ink(0xbd7241):Gold);
            Type(r,s,px,!enabled?Ink(0x819297):on?Coal:hot?Gold:Paper,true);
            return enabled&&GUI.Button(r,GUIContent.none,GUIStyle.none);
        }
        string Objective()
        {
            if(studioMenu&&!game.Away)return StudioObjective();
            if(game.Away)return $"停靠{Ports[game.Local]}，还有 {game.InPortSeconds} 秒。把酒装入船筐，按 G 交货或返航。";
            if(moorFrom>=0)return "右键新船舵位置移泊，Esc 取消。";
            if(game.Shipyard)return "归舟已就位。空格开工，G 走商，J 派船去月球，Tab 看宗务。";
            if(hand==5)return "右键空桶窖藏，或右键门人赠酒。仙酿在宗务膳房饮用。";
            if(game.EmergencyWine)return "已留护命酒。下次致命一击自动保住一人，恢复到 35 血。";
            if(game.Bots.Count>0)return "给仓里存米。机关人会从仓库搬米、投桶、把成酒送入筐。";
            if(game.Pack[5]>0)return "卖一壶凑机关人，留作护命酒，或送同伴换信赖？";
            if(game.Pack[6]>=8)return "在营造栏选机关人，右键放到地上。再给仓库放米。";
            if(game.Tiles[firstCask].B!=Block.Keg)return "从营造栏建酒桶。左键选米，右键投进桶里。";
            var c=game.Tiles[firstCask];
            if(c.Count>0)return "酒熟了。空手右键酒桶，收下这一壶。";
            if(c.Work==0)return "左键拿起稻米，右键点酒桶。每次用两份米。";
            if(!game.Indoor(firstCask))return "酒坊南墙缺了一格。补上木墙，再按空格开工。";
            return game.Speed==0?"屋子封好了，酿酒速度翻倍。按空格开始。":"留意酒桶上方的进度。也可以先去田边采收或修防线。";
        }
        Vector2 ProjectLabel(int i,float h=1.18f)
        {
            var p=eye.WorldToScreenPoint(Pos3(i,h));
            return p.z<.5f?new Vector2(-500,-500):new Vector2(p.x/Scale,(Screen.height-p.y)/Scale);
        }
        void Mark(int id,string name,Color tint,float lift=1.18f)
        {
            var p=ProjectLabel(id,lift);
            if(p.x<0||p.x>LogicalWidth||p.y<100||p.y>LogicalHeight-112)return;
            float w=name.Length*15+20;var r=new Rect(p.x-w/2,p.y-26,w,26);
            Fill(r,Shadow);Type(r,name,14,tint,true);
        }
        void OnGUI()
        {
            if(wanxiang){WanxiangHud();return;}
            if(game==null || (photo&&!Blocked))return;
            if(label==null)label=new GUIStyle(GUI.skin.label){font=font,wordWrap=true,richText=false,padding=new RectOffset(1,1,0,0)};
            GUI.matrix=Matrix4x4.Scale(new Vector3(Scale,Scale,1));
            if(council>=0){Council();return;}
            float w=LogicalWidth,h=LogicalHeight,cx=w/2;
            GUI.enabled=!Blocked;
            Panel(new Rect(24,20,448,64));
            Type(new Rect(43,24,155,56),"归 灯 谷",25,Gold);
            Type(new Rect(184,26,185,25),$"第 {game.Day} 日  /  七夜",16,Paper);
            Type(new Rect(184,51,181,22),game.Clock>=Dark?"入夜":$"距夜幕 {(Dark-game.Clock+9)/10} 秒",14,Quiet);
            Type(new Rect(327,30,135,44),$"灯火   {game.Lamp}",18,Jade,true);
            Panel(new Rect(cx-145,20,290,56));
            if(Tap(new Rect(cx-135,30,83,36),game.Pace==0?"开始":"暂停",game.Pace==0))Act(new Cmd(Op.Speed,game.Pace==0?1:0));
            for(int n=0;n<3;n++)if(Tap(new Rect(cx-45+n*61,30,55,36),(1<<n)+"×",game.Pace==(1<<n)))Act(new Cmd(Op.Speed,1<<n));
            float r=w-310;
            Panel(new Rect(r,20,286,144));
            Type(new Rect(r+17,28,205,36),game.Away?Ports[game.Local]:studioMenu?"营造工坊":game.Shipyard?"归舟与母港":game.Produced==0?"第一壶米酒":"酒坊与守夜",20,Gold);
            if(Tap(new Rect(r+218,31,53,29),"F1",false,14))guide=true;
            Type(new Rect(r+16,66,252,62),Objective(),16,Paper);
            Type(new Rect(r+16,127,253,27),$"门人  {game.People.Count}        日冕阵  {game.ArcPieces} / {ArcLimit}",14,Jade);
            FastButtons();
            if(studioMenu&&!game.Away)StudioInfo();
            if(!game.Away&&(game.Pack[5]>0||game.EmergencyWine))
            {
                Panel(new Rect(r,172,286,99));
                if(Tap(new Rect(r+10,183,125,35),$"卖酒  +{game.Price} 钱",false,15,game.CanTrade(0)))Act(new Cmd(Op.Trade,0));
                if(Tap(new Rect(r+143,183,133,35),game.EmergencyWine?"取回护命酒":"留一壶护命",game.EmergencyWine,15))Act(new Cmd(Op.ReserveWine));
                if(Tap(new Rect(r+10,225,266,35),"用两壶换今夜停战",false,15,game.CanTrade(2)))Act(new Cmd(Op.Trade,2));
            }
            if(pitch>=31 && !RoofShown)
            {
                foreach(var prop in props)
                {
                    int i=prop.tile;
                    var c=game.Tiles[i];
                    if(c.B.Station())StationTag(i);
                    if(!studioMenu && c.B==Block.Keg && (c.Count>0||c.Work>0||hand==0||game.Produced==0))
                        Mark(i,c.Aging?(c.Count>0?"仙酿已成":$"窖藏 {c.Work*100/AgingCost}%"):c.Count>0?"酒熟了":c.Work>0?$"酿造  {c.Work*100/360}%":"酒桶",Gold,1.08f);
                    if(c.B==Block.Store && (game.Bots.Count>0 || hand==0))Mark(i,"仓 "+c.Count,Jade,.95f);
                    if(c.B==Block.Basket && (game.Bots.Count>0 || c.Count>0))Mark(i,"酒 "+c.Count,Gold,.95f);
                }
                if(!studioMenu && game.Tiles[gap].B==Block.None && game.Produced==0)Mark(gap,"缺墙",Gold,.26f);
                foreach(var p in game.People)if(p.Trip==0 && (p.Hp<100||p.At==target||hand==5))Mark(p.At,p.Name+"  "+p.Hp, p.Hp<40?Ink(0xff8865):Jade);
                foreach(var f in game.Fx)
                {
                    if(f.At>=0&&game.Tiles[f.At].B.Station())continue; // station tag already shows the batch
                    Mark(f.At,f.Label,Gold,1.19f+(12-f.Life)*.065f);
                }
                foreach(var e in game.Foes)Mark(e.At,"来敌 "+e.Hp,Ink(0xff916b));
            }
            if(studioMenu && tool.IsRoofOrder())RoofMarks();
            float y=h-114;
            Panel(new Rect(24,y,w-48,94));
            if(Tap(new Rect(34,y+10,88,34),"行囊",!showBook&&!studioMenu)){RoomsMenu(false);showBook=false;}
            if(Tap(new Rect(34,y+50,88,34),"营造",showBook&&!studioMenu)){RoomsMenu(false);showBook=true;}
            float meter=(w-376)/7f;
            if(studioMenu)StudioTools(y,meter);
            else if(!showBook)for(int i=0;i<7;i++)
            {
                Rect box=new Rect(134+i*meter,y+11,meter-6,72);
                if(Tap(box,"",hand==i))
                {
                    tool=Block.None;hand=hand==i||game.Pack[i]==0?-1:i;
                    if(i==5)Show("右键空桶窖藏；右键赠给同伴，增加 14 点信赖。");
                }
                GUI.DrawTexture(new Rect(box.x+8,y+24,44,44),Picture(icons[i]),ScaleMode.ScaleToFit);
                Type(new Rect(box.x+56,y+16,meter-58,29),Book.Items[i],15,hand==i?Coal:Quiet);
                Type(new Rect(box.x+56,y+41,meter-58,34),game.Pack[i].ToString(),21,hand==i?Coal:Paper);
            }
            else for(int i=0;i<builds.Length;i++)
            {
                var b=builds[i];var plan=Book.Plans[b];Rect box=new Rect(134+i%7*meter,y+10+i/7*39,meter-6,35);
                if(Tap(box,plan.Name,tool==b,16)){hand=-1;tool=tool==b?Block.None:b;}
                if(box.Contains(Event.current.mousePosition))
                {
                    string cost=b==Block.Bot&&game.Cores>0?"消耗 1 机匣":$"{plan.Wood} 木  {plan.Stone} 石  {plan.Jade} 灵石  {plan.Coin} 钱";
                    Fill(new Rect(cx-355,y-43,710,36),Shadow);Type(new Rect(cx-355,y-43,710,36),plan.Hint+"    /    "+cost,15,game.Afford(b)?Gold:Ink(0xff9074),true);
                }
            }
            if(Tap(new Rect(w-230,y+10,91,34),pitch>22?"抬头 T":"俯视 T"))ToggleAngle();
            if(Tap(new Rect(w-133,y+10,96,34),"屋顶 R",RoofShown))ToggleRoof();
            if(Tap(new Rect(w-230,y+50,91,34),"房间 L",studioMenu,16,!game.Away))RoomsMenu(!studioMenu);
            if(Tap(new Rect(w-133,y+50,96,34),"隐藏 H"))photo=true;
            if(target>=0)
            {
                var cell=game.Tiles[target];string name=cell.B!=Block.None?Book.Plans[cell.B].Name:Book.Land[(int)cell.T];
                string text=tool!=Block.None?"右键建造 · "+Book.Plans[tool].Name:hand>=0?"手持 "+Book.Items[hand]+"   /   右键使用":name+"   /   "+(game.Indoor(target)?"室内 ×"+(game.Rate[target]*.5f):"露天");
                if(studioMenu && hand<0)
                {
                    if(cell.B==Block.None)name=cell.F==Base.Plate?"钢地板":cell.F==Base.Paver?"青石砖":cell.F==Base.Floor?"木地板":name;
                    if(tool!=Block.None)text=Book.Plans[tool].Name+"   /   "+(!game.Buildable(target,tool)?"此处不可操作":!game.Afford(tool)?"材料不足":
                        tool==Block.Remove?"右键拆除 "+name:tool.IsRoofOrder()&&!game.Supported[target]&&tool!=Block.Skylight?"缺支撑，四格内建墙":"右键落位");
                    else text=name+"   /   "+(cell.B.Station()?"效率 "+Factor(target):
                        cell.B.Boundary()?"围护":game.Covered[target]?(game.Indoor(target)?"室内有顶":"棚下"):"未盖顶");
                }
                Fill(new Rect(24,y-41,336,34),Shadow);Type(new Rect(34,y-41,320,34),text,15,Paper);
            }
            if(hand>=0)GUI.DrawTexture(new Rect(Event.current.mousePosition+new Vector2(11,-40),new Vector2(44,44)),Picture(icons[hand]));
            if(Time.unscaledTime<messageUntil && !Blocked)
            {
                Fill(new Rect(cx-310,94,620,37),Shadow);
                Type(new Rect(cx-306,94,612,37),note,16,Gold,true);
            }
            GUI.enabled=true;
            if(Blocked)
            {
                Fill(new Rect(0,0,w,h),new Color(.016f,.049f,.07f,.62f));
                Panel(new Rect(cx-323,h*.5f-181,646,362));
                if(game.Event!=null)
                {
                    var ev=game.Event;Type(new Rect(cx-282,h/2-158,554,44),ev.Title,26,Gold);
                    Type(new Rect(cx-282,h/2-110,554,78),ev.Body,18,Paper);
                    for(int i=0;i<ev.Options.Length;i++)if(Tap(new Rect(cx-282,h/2-23+i*57,564,48),ev.Options[i])){Act(new Cmd(Op.Decide,i));break;}
                }
                else if(game.Victory!=0)
                {
                    Type(new Rect(cx-285,h/2-115,570,60),game.Victory==3?"日冕合拢 · 太阳系称雄":game.Victory==2?"归舟乘风":game.Victory>0?"七夜灯明":"归灯熄灭",30,Gold,true);
                    Type(new Rect(cx-285,h/2-38,570,48),$"酿酒 {game.Produced} 壶   /   售出 {game.Sales} 壶   /   击退 {game.Slain} 敌",18,Paper,true);
                    if(game.Victory>0 && Tap(new Rect(cx-180,h/2+25,360,45),"继续经营"))Act(new Cmd(Op.Continue));
                    if(Tap(new Rect(cx-180,h/2+83,360,45),"再试一局")){Enter(Valley.Start(game.Seed,game.Site,game.Mode));HomeView();}
                }
                else
                {
                    Type(new Rect(cx-274,h/2-156,548,48),"归灯谷   /   操作",25,Gold);
                    Type(new Rect(cx-274,h/2-103,548,190),
                        "L 逐格建房，右键施工、投料或收取。Esc 空手。\n左键拖动地面，中键拖动旋转、俯仰，滚轮缩放。\n空格启停，1 / 2 / 4 倍速。B 送日冕阵材。\nT 抬头，H 隐藏界面，Home 回家，F8 截图。\nTab 宗务，F 近看，C 工造，G 走商，J 星路，M 选址。\nF5 保存，F9 读档；试建与常规开局分槽保存。",17,Paper);
                    if(Tap(new Rect(cx-180,h/2+97,360,50),"回到山谷",true))guide=false;
                }
            }
        }
    }
}
