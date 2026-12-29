using UnityEngine;
using System;
namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        bool help,palette,openRoof=true;
        void ToggleLiveRoof(){
            openRoof=!openRoof;
            ToastHere(openRoof?"屋顶已隐藏 · 仍保留室内加成":"显示围合空间的屋顶 · End 再次剖开");
        }
        readonly Rect bar=new Rect(299,618,842,186);
        Vector2Int aimed;
        static readonly string[] plansLive={"brick_wall","auto_door","stone_floor","alchemy_stove","assembler","furnace","__demolish__","","storage_chest","spirit_lamp","med_bed","dining_table","artisan_keg","chop","harvest"};
        static readonly string[] namesLive={"青砖阵法墙","自动灵阵门","青石神行砖","太极炼丹灶","自动装配机","符篆熔炉","拆除","放下","原木储物箱","霓虹聚灵灯","灵疗玉床","宗门餐桌","酿酒桶","指定砍伐","指定采收"};
        void ToolLive(string id)=>Send(new ActionMsg{op="tool",key=id});
        void AimOriginal()
        {
            var m=Input.mousePosition;
            outline.enabled=false;
            if(viewHidden||live.modal||Classic||!Ground(m,out var p))return;
            p=PickWorkpoint(m,p);
            aimed=TilePos(p);
            var a=Centre(aimed.x,aimed.y)+Vector3.up*.137f;
            if(!patch.ContainsKey(aimed))return;
            outline.enabled=!string.IsNullOrEmpty(live.tool)||palette||live.mode=="colony";
            outline.startColor=outline.endColor=live.tool=="__demolish__"?new Color(1,.265f,.13f):Gold;
            outline.SetPosition(0,a+new Vector3(-.49f,0,-.49f));outline.SetPosition(1,a+new Vector3(-.49f,0,.49f));
            outline.SetPosition(2,a+new Vector3(.49f,0,.49f));outline.SetPosition(3,a+new Vector3(.49f,0,-.49f));
        }
        void LabelAt(Vector3 p,string name,Color color,int fontSize=14)
        {
            var pt=eye.WorldToViewportPoint(p);
            if(pt.z<=.5f||pt.x<.03f||pt.x>.97f||pt.y<.134f||pt.y>.886f||name=="")return;
            float width=Mathf.Min(270,name.Length*fontSize+19);
            var area=new Rect(pt.x*1440-width/2,(1-pt.y)*900-22,width,24);
            Fill(area,new Color(.025f,.055f,.082f,.78f));Type(area,name,fontSize,color,true);
        }
        void WanxiangHud()
        {
            if(label==null)label=new GUIStyle(GUI.skin.label){font=font,wordWrap=true,richText=false,padding=new RectOffset(1,1,0,0)};
            var rect=ScreenArea;
            GUI.matrix=Matrix4x4.TRS(new Vector3(rect.x,rect.y,0),Quaternion.identity,new Vector3(Scale,Scale,1));
            var full=new Rect(0,0,1440,900);
            if(stopped||booting){
                Fill(full,Coal);Fill(new Rect(529,380,382,1),Gold);
                Type(new Rect(220,275,1000,92),"灵 枢 纪 元    /    万 象 宗 门",37,Gold,true);
                Type(new Rect(202,406,1036,89),!stopped&&site!=null&&booting?$"正在铺设地表   {builtSectors} / {builtSectors+workQueue.Count}":hint,21,Paper,true);
                Type(new Rect(244,745,952,48),stopped?"未载入其他世界，原档未改":"山 河 如 故    ·    掌 门 归 宗",17,Quiet,true);
                return;
            }
            if(Frozen&&!Classic)GUI.DrawTexture(full,frozen,ScaleMode.StretchToFill,false);
            if(!viewHidden&&!Classic&&live.a!=null&&!live.modal&&!help){
                foreach(var a in live.a){
                    if(a.kind==2||a.kind==6||!figures.TryGetValue(a.id,out var f))continue;
                    bool hero=a.id=="hero";
                    if(!hero&&a.kind!=3&&live.mode!="colony"&&!a.selected)continue;
                    LabelAt(f.root.position+Vector3.up*(hero?1.61f:1.29f),hero?"掌门  "+a.name:a.name,hero?Gold:a.kind==3?Ink(0xff8d76):Jade,hero?16:13);
                }
                if(patch.TryGetValue(aimed,out var tile)){
                    string id=tile[6],room=tile[9];
                    if(room!=""){
                        id+=(id!=""?"  ·  ":"")+room;
                        if(tile[13]!=""&&tile[15]!="")id+=" +30%";
                    }
                    if(On(tile,1))id+="  ·  待施工";
                    if(id!="")LabelAt(Centre(aimed.x,aimed.y)+Vector3.up*1.47f,id,Paper);
                }
            }
            if(!ShowPane&&live.modal&&!Classic){
                var wait=new Rect(587,422,266,53);Panel(wait);
                Type(wait,live.menu=="inventory"?"正在打开行囊…":"正在打开…",16,Paper,true);
            }
            if(ShowPane&&(!viewHidden||live.modal||Classic))GUI.DrawTexture(full,pane,ScaleMode.StretchToFill,true);
            if(!viewHidden&&!live.modal&&!Classic&&!help&&(!FieldHUD||palette)){
                var r=new Rect(506,808,428,29);
                Fill(r,Shadow);
                Type(r,palette?"逐格营造　·　Tab 统筹派工　·　Ins 收起":live.speed==0&&!PlayVisible?"已暂停　·　空格继续　·　Ins 营造":"F1 操作　·　Ins 营造　·　Home 归位　·　F7 原画",14,Gold,true);
                if(palette){
                    Panel(bar);
                    for(int n=0;n<plansLive.Length;n++)
                        if(Tap(new Rect(310+n%8*103,628+n/8*43,98,38),namesLive[n],live.tool==plansLive[n],15))ToolLive(plansLive[n]);
                    if(Tap(new Rect(1031,671,98,38),openRoof?"查看屋顶":"剖开屋顶",!openRoof,15))ToggleLiveRoof();
                    Type(new Rect(351,711,736,25),$"木材 {live.wood}     石料 {live.stone}     精铁 {live.iron}       选中：{(live.toolName==""?"空手":live.toolName)}      地格 {aimed.x} / {aimed.y}",15,Paper,true);
                    Type(new Rect(348,739,743,24),"围出至少 2×2 空间，给门和工位留通路。完工后自动封顶，End 可查看。",15,Jade,true);
                    Type(new Rect(348,765,743,26),"炼丹房：丹灶 · 丹药工单 +30%　　　工业车间：装配机 / 熔炉 · 生产 +30%",15,Gold,true);
                }
            }
            if(FieldHUD&&!help&&!viewHidden)GroundRibbon();
            PlayBar();
            if(!viewHidden&&Time.unscaledTime<hudUntil){
                Fill(new Rect(359,114,722,37),Shadow);
                Type(new Rect(361,114,718,37),hint,16,Gold,true);
            }
            if(help){
                Fill(full,new Color(.02f,.04f,.065f,.55f));Panel(new Rect(334,174,772,557));
                Type(new Rect(369,194,690,52),"万象宗门   /   立体地表",25,Gold);
                Type(new Rect(369,252,695,388),
                    "行走　WASD 控制掌门，左键使用当前物品或攻击，F 交互。\n"+
                    "行囊　E 原背包，数字键选快捷栏，I 制作，P 宗门，M 地图。\n"+
                    "统筹　Tab 切换，框选门人、下蓝图；再按 Tab 回到同一位掌门。\n"+
                    "建造　Insert 快捷施工，B 原营造，End 显隐屋顶。Esc 放下工具。\n"+
                    "时间　首次可按 WASD 出发，或空格开始。行走时空格翻滚，Pause 暂停。\n"+
                    "镜头　中键拖动旋转俯仰，滚轮缩放，Shift + 中键移动。Home 看基地或归位。\n"+
                    "画面　F6 隐藏界面，F7 切回同一局原版画面，F8 截图。\n"+
                    "存档　F5 存入独立进度，重启时读取。原来的第 40 天档保持不变。\n"+
                    "未立体化的地图使用原画与原操作。F1 关闭说明。",17,Paper);
                if(Tap(new Rect(553,656,334,46),"回到宗门",true,18))help=false;
            }
        }
    }
}
