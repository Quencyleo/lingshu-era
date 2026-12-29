using System;
using System.Collections;
using System.IO;
using UnityEngine;
namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        void TraceLive(string text)
        {
            Debug.Log("[LiveCheck] "+text);
            File.AppendAllText(Path.Combine(proofDir,"result.txt"),text+"\n");
        }
        IEnumerator AwaitLive(Func<bool> ready,string task,float seconds=9)
        {
            float end=Time.realtimeSinceStartup+seconds;
            while(!stopped&&!ready()&&Time.realtimeSinceStartup<end)yield return null;
            if(stopped||!ready()){
                TraceLive($"FAIL {task}: {hint}, seq={live?.seq} mode={live?.mode} menu={live?.menu} speed={live?.speed} ammo={live?.ammo}");
                Application.Quit(2);
                yield return null;
            }else TraceLive($"PASS {task} seq={live?.seq} x={live?.a[0].x} ammo={live?.ammo}");
        }
        IEnumerator ShotLive(string id)
        {
            hudUntil=0;
            yield return new WaitForSecondsRealtime(.68f);
            yield return new WaitForEndOfFrame();
            var frame=FrameBuffer();
            File.WriteAllBytes(Path.Combine(proofDir,id+".png"),frame.EncodeToPNG());
            Destroy(frame);
        }
        void TapLive(string key){KeyLive(key,true);KeyLive(key,false);}
        IEnumerator EntryCheck()
        {
            yield return AwaitLive(()=>live.hero=="林玄机"&&live.ok&&live.roster==12&&live.day==41,"same day41 avatar");
            yield return AwaitLive(()=>PlayVisible&&firstPause&&BlocksWorld(new Vector2(830,741)),"initial CTA blocks world input");
            yield return ShotLive("start");
            float origin=live.a[0].x;int ammo=live.ammo;
            KeyLive("d",true);
            yield return AwaitLive(()=>live.speed==1&&!firstPause&&!freeCamera&&live.a[0].x>origin+45,"D alone starts, follows and moves");
            KeyLive("d",false);
            yield return new WaitForSecondsRealtime(.26f);
            yield return ShotLive("moving");
            Send(new ActionMsg{op="speed",speed=0});
            yield return AwaitLive(()=>live.speed==0&&PlayVisible,"manual pause");
            float frozen=live.a[0].x;
            KeyLive("a",true);yield return new WaitForSecondsRealtime(.36f);KeyLive("a",false);
            yield return AwaitLive(()=>live.speed==0&&live.a[0].x==frozen&&!firstPause,"movement respects tactical pause");
            TapLive("e");yield return AwaitLive(()=>live.modal&&!PlayVisible,"entry UI yields to inventory");
            TapLive("Escape");yield return AwaitLive(()=>!live.modal&&PlayVisible,"inventory returns to paused game");
            ResumePlay("button-handler");
            yield return AwaitLive(()=>live.speed>0&&live.ammo==ammo&&!PlayVisible,"resume button keeps ammo");
            Send(new ActionMsg{op="focus",on=false});
            yield return AwaitLive(()=>live.speed==0,"focus out pauses");
            Send(new ActionMsg{op="focus",on=true});
            yield return AwaitLive(()=>live.speed==1,"focus restore");
            Send(new ActionMsg{op="speed",speed=0});
            yield return AwaitLive(()=>live.speed==0,"pause before save check");
            TraceLive("PASS DONE");Application.Quit(0);
        }
        IEnumerator BudgetCheck()
        {
            yield return AwaitLive(()=>FieldHUD&&live.bar.hot?.Length==10&&glyphs.Count>=8,"native ribbon and items");
            yield return AwaitLive(()=>BlocksRibbon(new Vector2(485,843))&&!BlocksRibbon(new Vector2(740,425)),"ribbon intercepts only its hit boxes");
            int ammo=live.ammo;
            yield return ShotLive("start");
            TapLive("2");
            yield return AwaitLive(()=>live.slot==1&&live.ammo==ammo,"hotbar selects tool without firing");
            TapLive("1");
            yield return AwaitLive(()=>live.slot==0,"original tool restored");
            int initialPanes=paneVersion;
            KeyLive("d",true);
            float origin=live.a[0].x;
            yield return AwaitLive(()=>live.a[0].x>origin+55&&live.speed==1&&!freeCamera,"D opens loaded game");
            KeyLive("d",false);
            yield return new WaitForSecondsRealtime(1.4f);
            yield return AwaitLive(()=>paneVersion==initialPanes&&FieldHUD,"no page screenshots during play");
            yield return ShotLive("moving");
            double start=NowMS;
            TapLive("e");
            yield return AwaitLive(()=>live.menu=="inventory"&&Frozen&&ShowPane,"bag presents matching page over cached world");
            TraceLive($"entryMs={NowMS-start:F1} uploaded={paneVersion} raw={rawFrames} packed={packedFrames}");
            yield return ShotLive("bag");
            int renders=scenes,snapshots=stillShots;
            BeginMeasure("inventory");
            start=NowMS;
            while(NowMS-start<3500){
                double angle=(NowMS-start)*.003;
                PointLive("move",0,0,new Vector3((float)(720+Math.Sin(angle)*420),(float)(422+Math.Cos(angle)*140),0));
                yield return new WaitForSecondsRealtime(.055f);
            }
            EndMeasure();
            yield return AwaitLive(()=>scenes==renders&&stillShots==snapshots&&Frozen,"held menu did not redraw the 3D map");
            TraceLive($"inventory maxUploadMs={maxUpload:F2} cached={Frozen} mode={rate}");
            TapLive("Escape");yield return AwaitLive(()=>FieldHUD&&!Frozen&&rate==PlayRate,"E close restores scene");
            yield return new WaitForSecondsRealtime(.35f);
            TapLive("u");yield return AwaitLive(()=>live.menu=="profile"&&Frozen&&ShowPane,"profile");
            yield return ShotLive("person");
            TapLive("Escape");yield return AwaitLive(()=>FieldHUD&&!Frozen,"profile close");
            TapLive("e");yield return AwaitLive(()=>live.menu=="inventory"&&Frozen&&ShowPane,"second bag");
            Send(new ActionMsg{op="focus",on=false});testUnfocused=true;
            yield return AwaitLive(()=>live.speed==0&&rate==HiddenRate,"background throttle");
            yield return new WaitForSecondsRealtime(.55f);
            int n=Time.frameCount,prior=paneVersion;
            renders=scenes;snapshots=stillShots;
            start=NowMS;
            yield return new WaitForSecondsRealtime(10);
            double elapsed=(NowMS-start)*.001;
            double hz=(Time.frameCount-n)/elapsed;
            TraceLive($"unfocused elapsed={elapsed:F2} frames={Time.frameCount-n} hz={hz:F2} sceneRefresh={scenes-renders} snapshotDelta={stillShots-snapshots} panels={paneVersion-prior}");
            bool capped=hz<=11.5&&scenes==renders&&stillShots==snapshots&&paneVersion==prior;
            testUnfocused=false;Send(new ActionMsg{op="focus",on=true});
            yield return AwaitLive(()=>capped&&live.speed==1&&rate==MenuRate,"background capped, no new panels, focus restored");
            TapLive("Escape");yield return AwaitLive(()=>FieldHUD&&live.ok&&rate==PlayRate&&eye.cullingMask!=0&&scenes>renders,"restore camera, hero, field after pause");
            Send(new ActionMsg{op="classic"});
            yield return AwaitLive(()=>Classic&&ShowPane&&classicPane,"classic presentation");
            yield return ShotLive("classic");
            Send(new ActionMsg{op="classic"});
            yield return AwaitLive(()=>FieldHUD&&!Classic&&live.ok&&live.ammo==ammo,"return with same hero and ammo");
            TraceLive("PASS DONE");Application.Quit(0);
        }
        IEnumerator WanxiangCheck()
        {
            yield return AwaitLive(()=>!booting&&(FieldHUD||ShowPane)&&site!=null,"received original state and terrain",65);
            if(Array.IndexOf(Environment.GetCommandLineArgs(),"-ls-budgettest")>=0){yield return BudgetCheck();yield break;}
            if(Array.IndexOf(Environment.GetCommandLineArgs(),"-ls-inputtest")>=0){yield return EntryCheck();yield break;}
            if(Array.IndexOf(Environment.GetCommandLineArgs(),"-ls-walktest")>=0){yield return WalkBenchmark();yield break;}
            TraceLive($"{live.hero} {live.sect} day {live.day} roster {live.roster} credits {live.credits} weapon {live.weapon} stove {CellAt(38,40)?[3]}");
            yield return AwaitLive(()=>(live.day==40||live.day>=41&&CellAt(34,40)?[3]=="assembler")&&live.hero=="林玄机"&&live.sect=="太初天工宗"&&live.roster==12&&live.ok&&live.mode=="rpg"&&CellAt(38,40)?[3]=="alchemy_stove","original hero roster and stove");
            if(CellAt(34,40)?[3]=="assembler"){
                yield return AwaitLive(()=>CellAt(38,40)?[9]=="炼丹房"&&CellAt(34,40)?[9]=="工业车间","two real specialties on resume");
                yield return AwaitLive(()=>CellAt(33,40)?[11]=="plate"&&CellAt(39,41)?[11]=="stone"&&CellAt(34,40)?[12]=="metal"&&CellAt(38,40)?[12]=="tile","floor and roof surfaces");
                yield return ShotLive("return");
                pitch=42;distance=9.3f;yaw=151;
                yield return ShotLive("portrait");
                freeCamera=true;
                distance=19.5f;pitch=61;yaw=0;pivot=new Vector3(33f,.39f,-37.3f);
                yield return ShotLive("estate");
                pitch=61;distance=16.8f;yaw=0;pivot=new Vector3(37,.35f,-40.16f);
                yield return ShotLive("play");
                viewHidden=true;
                yield return ShotLive("wide");
                pitch=49;distance=14.7f;yaw=-18;
                yield return ShotLive("angle");
                pivot=new Vector3(37,.35f,-40.56f);pitch=54;distance=10.7f;yaw=-9;
                yield return AwaitLive(()=>CellAt(32,38)?[3]=="brick_wall"&&CellAt(38,39)?[2]==""&&CellAt(39,39)?[2]==""&&CellAt(40,41)?[2]=="","wild mushrooms, herb and bamboo cleared, corner built");
                yield return ShotLive("inside");
                ToggleLiveRoof();yield return ShotLive("roofs");
                pitch=32;distance=11.8f;yaw=11;yield return ShotLive("gate");
                ToggleLiveRoof();pitch=67;distance=9.7f;yaw=0;
                yield return ShotLive("overhead");
                pitch=70;distance=7.95f;
                yield return ShotLive("detail");
                pitch=64;distance=5.9f; pivot=new Vector3(34.52f,.37f,-40.54f);
                yield return ShotLive("machining");
                pivot=new Vector3(39f,.38f,-40.54f);
                yield return ShotLive("alchemy");
                pitch=69;distance=10.7f;pivot=new Vector3(37,.35f,-40.56f);
                viewHidden=false;palette=true;yield return ShotLive("palette");
                palette=false;TapLive("Tab");yield return AwaitLive(()=>live.mode=="colony","management");
                ToolLive("__demolish__");yield return AwaitLive(()=>live.tool=="__demolish__","choose dismantle");
                yield return new WaitForSecondsRealtime(.42f);
                var edge=eye.WorldToScreenPoint(Centre(39,42));
                PointLive("move",0,0,edge);PointLive("down",0,0,edge);PointLive("up",0,0,edge);
                yield return AwaitLive(()=>CellAt(38,40)?[9]==""&&CellAt(38,40)?[12]==""&&CellAt(34,40)?[9]=="工业车间","breach only alchemy removes roof and specialization");
                yield return ShotLive("breach");
                TraceLive("PASS DONE");Application.Quit(0);yield break;
            }
            yield return AwaitLive(()=>live.day==40&&live.credits==50976&&live.weapon=="fire_dragon_nest"&&live.ammo==2,"day 40 original loadout");
            yield return ShotLive("hero");
            distance=8.6f; pitch=40;
            yield return ShotLive("leader");
            distance=14.5f; pitch=55;
            float x=live.a[0].x;
            TapLive("Space");
            yield return AwaitLive(()=>live.speed==1,"Space unpause");
            KeyLive("d",true);
            yield return AwaitLive(()=>live.a[0].x>x+46,"D moves original player");
            KeyLive("d",false);
            int pv=paneVersion;TapLive("e");
            yield return AwaitLive(()=>live.menu=="inventory"&&paneVersion>pv,"E inventory");
            yield return ShotLive("bag");
            TapLive("Escape");
            yield return AwaitLive(()=>!live.modal,"closed");
            foreach(var key in new[]{"u","i","p","m"}){
                TapLive(key);
                yield return AwaitLive(()=>live.modal,"original menu "+key);
                TraceLive("original "+key+" -> "+live.menu);
                TapLive("Escape");yield return AwaitLive(()=>!live.modal,"close "+key);
            }
            TapLive("Tab");
            yield return AwaitLive(()=>live.mode=="colony","Tab colony");
            yield return ShotLive("command");
            TapLive("Tab");
            yield return AwaitLive(()=>live.mode=="rpg"&&live.ok,"same hero world");
            yield return new WaitForSecondsRealtime(.6f);
            var target=eye.WorldToScreenPoint(FromWorld(live.a[0].x+106,live.a[0].y+28));
            PointLive("move",0,0,target);PointLive("down",0,0,target);
            yield return new WaitForSecondsRealtime(.12f);PointLive("up",0,0,target);
            yield return AwaitLive(()=>live.ammo==0&&live.shots>0,"world click fires original weapon consumes ammo");
            Send(new ActionMsg{op="speed",speed=0});
            Send(new ActionMsg{op="classic"});
            yield return AwaitLive(()=>classicPane,"F7 classic");
            yield return ShotLive("classic");
            Send(new ActionMsg{op="classic"});
            yield return AwaitLive(()=>!Classic&&live.ok,"F7 back");
            freeCamera=true;pivot=new Vector3(43,.4f,-39.7f);pitch=52;distance=15.6f;yaw=-9;viewHidden=true;
            yield return ShotLive("base");
            viewHidden=false;TapLive("Tab");
            yield return AwaitLive(()=>live.mode=="colony","original management");
            ToolLive("brick_wall");yield return AwaitLive(()=>live.tool=="brick_wall","choose brick wall");
            freeCamera=true;pivot=new Vector3(38,.4f,-40.7f);pitch=65;distance=11;yaw=0;
            yield return new WaitForSecondsRealtime(.75f);
            var wall=eye.WorldToScreenPoint(Centre(37,41));
            PointLive("move",0,0,wall);PointLive("down",0,0,wall);PointLive("up",0,0,wall);
            yield return AwaitLive(()=>CellAt(37,41)?[3]=="brick_wall","3D tile built through original command");
            TraceLive("blueprint="+On(CellAt(37,41),1));
            yield return ShotLive("build");
            TraceLive("PASS DONE");
            Application.Quit(0);
        }
    }
}
