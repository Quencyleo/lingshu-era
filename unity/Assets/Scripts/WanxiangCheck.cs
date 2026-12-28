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
        IEnumerator WanxiangCheck()
        {
            yield return AwaitLive(()=>!booting&&paneVersion>0&&site!=null,"received original HUD and terrain",65);
            TraceLive($"{live.hero} {live.sect} day {live.day} roster {live.roster} credits {live.credits} weapon {live.weapon} stove {CellAt(38,40)?[3]}");
            yield return AwaitLive(()=>(live.day==40||live.day>=41&&CellAt(34,40)?[3]=="assembler")&&live.hero=="林玄机"&&live.sect=="太初天工宗"&&live.roster==12&&live.ok&&live.mode=="rpg"&&CellAt(38,40)?[3]=="alchemy_stove","original hero roster and stove");
            if(CellAt(34,40)?[3]=="assembler"){
                yield return AwaitLive(()=>CellAt(38,40)?[9]=="炼丹房"&&CellAt(34,40)?[9]=="工业车间","two real specialties on resume");
                yield return AwaitLive(()=>CellAt(33,40)?[11]=="plate"&&CellAt(39,41)?[11]=="stone"&&CellAt(34,40)?[12]=="metal"&&CellAt(38,40)?[12]=="tile","floor and roof surfaces");
                freeCamera=true;viewHidden=true;
                pivot=new Vector3(37,.35f,-40.56f);pitch=54;distance=10.7f;yaw=-9;
                yield return AwaitLive(()=>CellAt(32,38)?[3]=="brick_wall"&&CellAt(38,39)?[2]==""&&CellAt(39,39)?[2]==""&&CellAt(40,41)?[2]=="","wild mushrooms, herb and bamboo cleared, corner built");
                yield return ShotLive("inside");
                ToggleLiveRoof();yield return ShotLive("roofs");
                ToggleLiveRoof();pitch=67;distance=9.7f;yaw=0;
                yield return ShotLive("overhead");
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
