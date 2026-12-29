using System;
using UnityEngine;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        // A loaded save starts deliberately frozen. Movement can release that first
        // pause, not a later tactical pause, a dialogue, or a construction command.
        bool firstPause=true;
        bool startPending;
        double startSent;
        int selectedPace=1;
        readonly Rect startStrip=new Rect(484,711,472,79);
        bool CanOfferPlay=>live!=null && live.a!=null && live.a.Length>0 &&
            live.layer=="surface" && live.speed==0 && !live.modal && !help &&
            !palette && string.IsNullOrEmpty(live.tool) && string.IsNullOrEmpty(live.held) &&
            live.mode=="rpg";
        bool PlayVisible=>CanOfferPlay&&!viewHidden;
        bool BlocksWorld(Vector2 mouse)=>PlayVisible&&startStrip.Contains(mouse);
        static bool MotionKey(string k)=>k=="w"||k=="a"||k=="s"||k=="d"||
            k=="ArrowUp"||k=="ArrowDown"||k=="ArrowLeft"||k=="ArrowRight";
        void ResumePlay(string cause)
        {
            if(!CanOfferPlay||startPending&&NowMS-startSent<1200)return;
            startPending=true;startSent=NowMS;
            if(firstPause)freeCamera=false;
            Debug.Log($"[Play] request={cause} mode={live.mode} speed={live.speed}->{selectedPace} seq={live.seq}");
            Send(new ActionMsg{op="speed",speed=selectedPace});
        }
        void TrackPace(Live state)
        {
            if(state.speed>0){
                selectedPace=Math.Max(1,Mathf.RoundToInt(state.speed));
                if(firstPause&&state.mode=="rpg"&&!palette&&string.IsNullOrEmpty(state.tool)){
                    freeCamera=false;
                    if(!inspection)ToastHere("已开始  ·  WASD 移动    E 行囊    Pause 暂停");
                }
                firstPause=false;startPending=false;
            }else if(startPending&&NowMS-startSent>1200)startPending=false;
            if(live==null||state.speed!=live.speed||state.modal!=live.modal||state.view!=live.view||state.mode!=live.mode){
                Debug.Log($"[Play] seq={state.seq} pace={state.speed} paused={state.paused} modal={state.modal} menu={state.menu} mode={state.mode} screen={state.view} initial={firstPause}");
            }
        }
        void PlayBar()
        {
            if(!PlayVisible)return;
            Panel(startStrip);
            Type(new Rect(504,718,232,30),firstPause?"已暂停  ·  等你出发":"时间已暂停",19,Gold);
            Type(new Rect(504,749,250,27),firstPause?"按 WASD 直接移动掌门":"空格继续，保留当前视角",15,Paper);
            string action=startPending?"正在继续…":firstPause?"开始游戏   空格":"继续游戏   空格";
            if(Tap(new Rect(753,724,187,52),action,true,18,!startPending))ResumePlay("button");
        }
    }
}
