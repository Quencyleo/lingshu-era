using System;
using System.Threading;
using UnityEngine;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        // The game clock is authoritative on the other side of the bridge.
        // Throttling presentation never advances or unpauses that clock.
        const int PlayRate=60, MenuRate=30, HiddenRate=10;
        bool testUnfocused;
        int rate,scenes,stillShots,swaps;
        int visibleSlow;
        double lastUpdate;
        RenderTexture frozen;
        bool Background=>inspection?testUnfocused:!Application.isFocused;
        bool HoldScene=>live!=null && live.modal && live.paused && !Classic;
        bool Frozen=>frozen!=null&&frozen.IsCreated();
        void PaceWindow()
        {
            // With presentation sync enabled, a covered swapchain can stop waiting
            // for the display altogether. Enforce a clock cap even in that case.
            int next=Background?HiddenRate:HoldScene?MenuRate:PlayRate;
            if(rate!=next){
                rate=next;
                QualitySettings.vSyncCount=0;
                Application.targetFrameRate=next;
                lastUpdate=0;frameAt=0;
                if(!booting)Debug.Log($"[Budget] target={rate} focus={!Background} hold={HoldScene}");
            }
            double now=NowMS;
            if(lastUpdate!=0){
                double dt=now-lastUpdate;
                // Backstop only for an ignored cap, not steady frame pacing.
                if(dt<700.0/rate){
                    int sleep=(int)(1000.0/rate-dt);
                    if(sleep>0)Thread.Sleep(sleep);
                    now=NowMS;
                }
                if(!Background&&!booting&&now-lastUpdate>=50)visibleSlow++;
            }
            lastUpdate=now;
        }
        void DropStill()
        {
            if(frozen==null)return;
            frozen.Release();Destroy(frozen);frozen=null;
        }
        void WorldVisible(bool show)
        {
            if(show==(eye.cullingMask!=0))return;
            eye.cullingMask=show?~0:0;
            eye.clearFlags=show?CameraClearFlags.Skybox:CameraClearFlags.SolidColor;
        }
        void HoldBackdrop()
        {
            var rect=ScreenArea;
            int width=Math.Max(1,Mathf.RoundToInt(rect.width));
            int height=Math.Max(1,Mathf.RoundToInt(rect.height));
            if(Frozen&&frozen.width==width&&frozen.height==height)return;
            DropStill();
            WorldVisible(true);
            eye.pixelRect=rect;
            var prev=eye.targetTexture;
            var old=RenderTexture.active;
            try{
                frozen=new RenderTexture(width,height,24,RenderTextureFormat.ARGB32);
                frozen.name="Paused terrain";
                frozen.antiAliasing=Math.Max(1,QualitySettings.antiAliasing);
                if(!frozen.Create()){DropStill();return;}
                eye.targetTexture=frozen;eye.rect=new Rect(0,0,1,1);
                eye.Render();
                stillShots++;
            }finally{
                eye.targetTexture=prev;eye.pixelRect=rect;RenderTexture.active=old;
            }
        }
        void PresentScene()
        {
            if(Classic){
                WorldVisible(false);DropStill();
                return;
            }
            if(HoldScene||Background&&!Frozen)HoldBackdrop();
            if(Background||HoldScene&&Frozen){
                WorldVisible(false);
                return;
            }
            DropStill();WorldVisible(true);
            PositionLive();RefreshOriginal();
            scenes++;
        }
    }
}
