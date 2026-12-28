using System.Linq;
using UnityEngine;
using LingShu.Game;
using static LingShu.Game.Valley;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        bool studioMenu,roomStart,plots;
        static readonly Block[] studioTools={
            Block.Wall,Block.Door,Block.Paver,Block.Roof,Block.Crucible,Block.Cabinet,Block.Skylight,
            Block.SteelWall,Block.SteelDoor,Block.Plate,Block.Panel,Block.Assembler,Block.ToolRack,Block.Remove
        };
        static readonly string[] toolNames={"花格墙","木门","青石砖","青瓦顶","丹炉","百子柜","揭一格",
            "钢墙","气密门","钢地板","金属顶","装配台","工具架","拆除"};
        void RoomsMenu(bool open)
        {
            studioMenu=open;ClearHand();showBook=false;
            if(open){roofOverride=false;pitching=false;pitch=Mathf.Max(pitch,47);}
        }
        void StudioView()
        {
            pivot=new Vector3(21,.27f,-6.65f);pitching=false;roofOverride=null;
            pitch=56;distance=16.95f;yaw=-8;PositionCamera();
        }
        string StudioObjective()
        {
            if(tool==Block.Bot)return "右键在空地部署一台机关人，优先使用机匣。";
            if(tool==Block.Remove)return "右键逐格拆除。先拆家具，再拆地面；未用完的原料会退回。";
            if(tool.IsRoofOrder())return "橙色＋缺顶，绿色－已盖。右键拖铺，R 只切换显示。";
            if(tool!=Block.None)return Book.Plans[tool].Hint+"。右键施工，Esc 放下。";
            if(target>=0&&game.Tiles[target].B.Station())
            {
                var b=game.Tiles[target];
                return b.Count>0?"空手右键收取成品。":b.Work>0?"拆墙、开天井或移走配套家具，计时将实时改变。":
                    b.B==Block.Crucible?"右键投 2 草药炼回元丹。服用可救起门人并护身 4 秒。":"右键投入 2 石 1 木造机匣，可直接部署机关人。";
            }
            return "右键施工，Esc 放下工具。空手右键投料或收取。空格开工。";
        }
        string Factor(int at)=>game.Rate[at]==5?"2.5×":game.Rate[at]==4?"2×":"1×";
        void StationTag(int i)
        {
            var c=game.Tiles[i];bool pot=c.B==Block.Crucible;
            if(!studioMenu&&c.Work==0&&c.Count==0&&i!=target)return;
            string line=c.Count>0?(pot?"回元丹 · 收取":"机匣 · 收取"):
                (game.Rate[i]>2?(pot?"炼丹房":"工业车间"):(pot?"丹炉":"装配台"))+"  "+Factor(i)+
                (c.Work>0?"   "+game.SecondsLeft(i)+" 秒":"");
            float lift=pot?1.52f:1.78f;
            Mark(i,line,game.Rate[i]==2?Ink(0xffad73):pot?Gold:Ink(0x91ecff),lift);
            if(c.Work<=0)return;
            var p=ProjectLabel(i,lift);
            if(p.x<0||p.x>LogicalWidth||p.y<100||p.y>LogicalHeight-112)return;
            float width=line.Length*15+20;
            Fill(new Rect(p.x-width*.5f,p.y-2,width,3),Slate);
            Fill(new Rect(p.x-width*.5f,p.y-2,width*(c.Work-1)/c.B.CostTick(),3),pot?Gold:Jade);
        }
        void StudioInfo()
        {
            Panel(new Rect(24,99,286,223));
            Studio room=game.RoomAt(target);
            bool station=target>=0&&game.Tiles[target].B.Station();
            Type(new Rect(40,109,252,26),room!=null?room.Name+"   /   "+room.Size+" 格":station?"露天工位   /   1×":"双坊营造   /   逐格施工",18,Gold);
            string line=room==null?(station?"四面尚未合拢，补墙并留一扇门":"围墙留门，再铺满地板和屋顶"):
                room.Ready?"门、地板、屋顶和家具齐备":room.Missing();
            Type(new Rect(40,138,256,40),line,14,room?.Ready==true?Jade:Paper);
            Type(new Rect(40,180,257,24),"丹炉  ＋  百子柜       炼丹  2×",15,Gold);
            Type(new Rect(40,205,257,24),"装配台  ＋  工具架    组装  2.5×",15,Ink(0x99e6ff));
            var ally=game.People.FirstOrDefault(a=>a.Id==selected);
            string who=ally!=null?ally.Name:"未选门人";
            if(Tap(new Rect(37,237,261,34),$"回元丹 {game.Pills}   /   给{who}服用",false,14,game.Pills>0&&ally!=null))
                Act(new Cmd(Op.Dose,0,-1,selected));
            if(Tap(new Rect(37,277,261,34),$"机匣 {game.Cores}   /   部署机关人",tool==Block.Bot,14,game.Cores>0))
            {ClearHand();tool=Block.Bot;}
        }
        void StudioTools(float y,float meter)
        {
            for(int i=0;i<studioTools.Length;i++)
            {
                Block block=studioTools[i]; var plan=Book.Plans[block];
                var r=new Rect(134+i%7*meter,y+10+i/7*39,meter-6,35);
                if(Tap(r,toolNames[i],tool==block,16))
                {
                    bool same=tool==block;ClearHand();
                    if(!same){tool=block;roofOverride=false;}
                }
                Fill(new Rect(r.x,r.y,3,r.height),i%7==6?Quiet:i<7?Ink(0xe69c5d):Ink(0x65cdda));
                if(!r.Contains(Event.current.mousePosition))continue;
                string cost=(plan.Wood>0?plan.Wood+"木 ":"")+(plan.Stone>0?plan.Stone+"石 ":"")+(plan.Jade>0?plan.Jade+"灵石":"");
                var hint=new Rect(LogicalWidth/2-315,y-45,630,36);
                Fill(hint,Shadow);Type(hint,plan.Hint+"    "+cost,15,game.Afford(block)?Paper:Ink(0xff9975),true);
            }
            var stock=new Rect(LogicalWidth-401,y-41,375,34);
            Fill(stock,Shadow);
            Type(stock,$"木 {game.Pack[1]}      石 {game.Pack[2]}      灵石 {game.Pack[3]}      草药 {game.Pack[4]}",15,Quiet,true);
        }
        void RoofMarks()
        {
            if(RoofShown)return;
            foreach(var cell in roofGuides)
            {
                var p=ProjectLabel(cell.tile,.12f);
                if(p.x<0||p.x>LogicalWidth||p.y<100||p.y>LogicalHeight-130)continue;
                var col=cell.missing?Ink(0xffbe63):Ink(0x77dfc0);
                Fill(new Rect(p.x-6,p.y-6,12,12),Shadow);
                Fill(new Rect(p.x-4,p.y-1,8,2),col);
                if(cell.missing)Fill(new Rect(p.x-1,p.y-4,2,8),col);
            }
        }
    }
}
