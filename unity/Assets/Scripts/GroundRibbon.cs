using System;
using UnityEngine;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        // Ground view is painted and hit-tested in one logical 1440x900 space.
        // Items, counts and portraits are the ones from the loaded save.
        static readonly Rect cardBox=new Rect(20,18,330,114),clockBox=new Rect(1080,18,340,114),
            mailBox=new Rect(20,141,330,34), beltBox=new Rect(407,806,626,76),
            leftBox=new Rect(20,819,374,63),rightBox=new Rect(1046,819,374,63);
        static readonly Color InkGlass=new Color(.039f,.099f,.108f,.925f),
            RibbonBrass=new Color(.83f,.68f,.43f,.52f),Salmon=new Color(.93f,.46f,.38f),
            River=new Color(.38f,.8f,.83f),DimJade=new Color(.45f,.72f,.64f,.29f);
        static string CutLine(string label,int cap)=>string.IsNullOrWhiteSpace(label)?"":label.Length<=cap?label:label.Substring(0,cap-1)+"…";
        bool BlocksRibbon(Vector2 m)
        {
            if(viewHidden||help||!FieldHUD)return false;
            return cardBox.Contains(m)||clockBox.Contains(m)||(live.bar.openLetters>0&&mailBox.Contains(m))||
                !palette&&(beltBox.Contains(m)||leftBox.Contains(m)||rightBox.Contains(m));
        }
        void EdgeBox(Rect box)
        {
            float x=box.x,y=box.y,w=box.width,h=box.height;
            Fill(new Rect(x+3,y+4,w,h),new Color(.01f,.03f,.03f,.22f));
            Fill(box,InkGlass);Fill(new Rect(x,y,w,1),RibbonBrass);Fill(new Rect(x,y+h-1,w,1),DimJade);
            Fill(new Rect(x,y,22,2),Gold);Fill(new Rect(x,y,2,9),Gold);
            Fill(new Rect(x+w-18,y+h-2,18,2),RibbonBrass);
        }
        bool RibbonKey(Rect rect,string caption,bool active=false,int size=15)
        {
            bool hot=rect.Contains(Event.current.mousePosition);
            if(active||hot)Fill(rect,active?Gold:DimJade);
            Type(rect,caption,size,active?Coal:hot?Gold:Paper,true);
            return GUI.Button(rect,GUIContent.none,GUIStyle.none);
        }
        void Meter(float y,string caption,float amount,float maximum,Color tint)
        {
            Type(new Rect(109,y,46,23),caption,13,Quiet);
            Fill(new Rect(147,y+8,90,6),Ink(0x304546));
            Fill(new Rect(147,y+8,90*Mathf.Clamp01(amount/Mathf.Max(1,maximum)),6),tint);
            Type(new Rect(239,y,101,22),$"{Mathf.CeilToInt(amount)} / {Mathf.CeilToInt(maximum)}",13,Paper,true);
        }
        void GroundRibbon()
        {
            var info=live.bar;var lead=live.a[0];
            EdgeBox(cardBox);
            var portrait=new Rect(33,34,64,64);
            Fill(portrait,Ink(0x294043));
            if(glyphs.TryGetValue("@hero",out var portraitArt))GUI.DrawTexture(portrait,portraitArt,ScaleMode.ScaleToFit,true);
            else Type(portrait,"掌门",17,Gold,true);
            Type(new Rect(33,101,64,24),"角色  U",13,Quiet,true);
            if(GUI.Button(new Rect(31,28,68,98),GUIContent.none,GUIStyle.none))TapLive("u");
            Type(new Rect(109,26,94,28),CutLine(live.hero,4),21,Paper);
            Type(new Rect(199,28,143,24),CutLine(info.realm,10),14,Gold,true);
            Meter(54,"气血",lead.hp,lead.max,Salmon);Meter(77,"灵气",info.qi,info.limit,River);
            Type(new Rect(109,100,230,24),$"饱食 {Mathf.CeilToInt(info.hunger)}     道心 {Mathf.CeilToInt(info.sanity)}     门人 {live.roster}",13,Quiet);
            if(info.openLetters>0){
                EdgeBox(mailBox);
                if(RibbonKey(new Rect(24,143,322,30),$"来信 {info.openLetters}    {CutLine(info.letter,15)}",false,14))
                    Send(new ActionMsg{op="letter"});
            }
            EdgeBox(clockBox);
            int minute=Mathf.FloorToInt(live.time*60+.001f);
            Type(new Rect(1096,25,96,36),$"{minute/60:00}:{minute%60:00}",25,Gold);
            Type(new Rect(1177,29,230,27),CutLine(info.calendar+"  "+info.weather,23),14,Paper,true);
            Type(new Rect(1097,61,315,23),CutLine(live.sect,8)+"     "+CutLine(info.zone,6)+"     灵币 "+live.credits,14,Quiet);
            Fill(new Rect(1095,87,310,1),DimJade);
            if(RibbonKey(new Rect(1095,94,63,30),"暂停",live.speed==0))Send(new ActionMsg{op="speed",speed=0});
            if(RibbonKey(new Rect(1162,94,41,30),"1×",live.speed==1))Send(new ActionMsg{op="speed",speed=1});
            if(RibbonKey(new Rect(1206,94,41,30),"2×",live.speed==2))Send(new ActionMsg{op="speed",speed=2});
            if(RibbonKey(new Rect(1252,94,79,30),"存档 F5"))SaveLive();
            if(RibbonKey(new Rect(1333,94,76,30),"操作 F1"))help=true;
            if(Time.unscaledTime>=hudUntil&&!string.IsNullOrWhiteSpace(info.notice)){
                var msg=new Rect(474,22,492,35);EdgeBox(msg);
                Type(msg,CutLine(info.notice,28),15,Gold,true);
            }
            if(palette)return;
            EdgeBox(beltBox);
            string hover="";
            for(int i=0;i<10;i++){
                var slot=info.hot!=null&&i<info.hot.Length?info.hot[i]:null;
                var area=new Rect(418+60.5f*i,816,57,56);
                bool chosen=live.slot==i,hot=area.Contains(Event.current.mousePosition);
                Fill(area,chosen?Ink(0x4a4230):hot?Ink(0x30504d):Ink(0x1c3132));
                if(chosen||hot){
                    Fill(new Rect(area.x,area.yMax-3,57,3),chosen?Gold:Jade);
                    Fill(new Rect(area.x,area.y,57,1),chosen?Gold:Jade);
                }
                string key=((i+1)%10).ToString();
                Type(new Rect(area.x+4,area.y+1,17,19),key,12,chosen?Gold:Quiet);
                if(slot!=null&&!string.IsNullOrEmpty(slot.key)){
                    Rect pic=new Rect(area.x+13,area.y+9,32,32);
                    if(glyphs.TryGetValue(slot.key,out var sprite))GUI.DrawTexture(pic,sprite,ScaleMode.ScaleToFit,true);
                    else Type(new Rect(area.x,area.y+13,57,27),CutLine(slot.label,3),13,Paper,true);
                    if(!string.IsNullOrEmpty(slot.count))Type(new Rect(area.x+22,area.y+33,34,20),slot.count,13,Paper,true);
                }
                if(hot)hover=string.IsNullOrEmpty(slot?.label)?"空位   ·   在行囊中放入物品":slot.label;
                if(GUI.Button(area,GUIContent.none,GUIStyle.none))TapLive(key);
            }
            if(!PlayVisible){
                string hint=hover!=""?hover:!string.IsNullOrEmpty(live.toolName)?"正在使用  "+live.toolName+"    Esc 放下":info.prompt;
                if(!string.IsNullOrWhiteSpace(hint)){
                    var r=new Rect(489,762,462,32);Fill(r,InkGlass);
                    Type(r,CutLine(hint,32),15,Paper,true);
                }
            }
            EdgeBox(leftBox);EdgeBox(rightBox);
            void Dock(Rect rect,int i,string name,string key,Action fire){
                var r=new Rect(rect.x+7+120*i,rect.y+7,120,49);
                if(i>0)Fill(new Rect(r.x,r.y+10,1,29),DimJade);
                if(r.Contains(Event.current.mousePosition))Fill(r,DimJade);
                Type(new Rect(r.x,r.y+1,120,25),name,17,Paper,true);
                Type(new Rect(r.x,r.y+25,120,20),key,12,Gold,true);
                if(GUI.Button(r,GUIContent.none,GUIStyle.none))fire();
            }
            Dock(leftBox,0,"行囊","E",()=>TapLive("e"));
            Dock(leftBox,1,"制作","I",()=>TapLive("i"));
            Dock(leftBox,2,"门人","P",()=>TapLive("p"));
            Dock(rightBox,0,"营造","Insert",()=>palette=true);
            Dock(rightBox,1,"统筹","Tab",()=>TapLive("Tab"));
            Dock(rightBox,2,"星图","M",()=>TapLive("m"));
        }
        void SaveLive(){
            ToastHere("正在保存到本局…");
            Send(new ActionMsg{op="save"});
        }
    }
}
