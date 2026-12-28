using System;
using System.Collections;
using System.IO;
using UnityEngine;
using LingShu.Game;
using static LingShu.Game.Valley;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        // Explicit opt-in player integration test. No reads or writes of player saves.
        IEnumerator RunChecks()
        {
            Application.runInBackground=true;
            var args=Environment.GetCommandLineArgs();
            var root=args[Array.IndexOf(args,"-ls-check")+1];
            Directory.CreateDirectory(root);
            string log=Path.Combine(root,"unity-play.txt");
            File.WriteAllText(log,Application.unityVersion+" / "+SystemInfo.graphicsDeviceType+" / "+SystemInfo.graphicsDeviceName+"\n");
            bool failed=false;
            void Check(bool ok,string message)
            {
                File.AppendAllText(log,(ok?"PASS ":"FAIL ")+message+"\n");failed|=!ok;
            }
            IEnumerator Capture(string name)
            {
                yield return null;
                yield return new WaitForEndOfFrame();
                var tex=ScreenCapture.CaptureScreenshotAsTexture();
                if(tex==null){Check(false,"empty framebuffer "+name);yield break;}
                int lo=765,hi=0;
                for(int y=15;y<tex.height;y+=23)for(int x=12;x<tex.width;x+=23)
                {
                    Color32 pixel=tex.GetPixel(x,y);
                    int value=pixel.r+pixel.g+pixel.b;
                    lo=Math.Min(lo,value);hi=Math.Max(hi,value);
                }
                Check(hi-lo>90,name+" framebuffer contrast "+(hi-lo));
                File.WriteAllBytes(Path.Combine(root,name+".png"),tex.EncodeToPNG());
                File.AppendAllText(log,name+" site="+game.Site+" tick="+game.Tick+" terrain revision="+game.Revision+"\n");
                Destroy(tex);
            }
            float entrance=Time.realtimeSinceStartup+8;
            while(!UnityEngine.Rendering.SplashScreen.isFinished && Time.realtimeSinceStartup<entrance)yield return null;
            yield return new WaitForSecondsRealtime(1.45f);
            Check(SystemInfo.graphicsDeviceType==UnityEngine.Rendering.GraphicsDeviceType.Vulkan,"Vulkan graphics device");
            Check(jade.isSupported && heavens.shader.isSupported && game.Seed==Atlas.EarthSeed,"shaders and Earth data");
            yield return Capture("start");
            var firstWorld=game;
            var barrel=props.Find(p=>p.tile==firstCask).transform.TransformPoint(Vector3.up*.65f);
            Check(Pick(eye.WorldToScreenPoint(barrel))==firstCask,"cursor maps onto real cask");
            hand=0;
            Act(new Cmd(Op.Touch,hand,Pick(eye.WorldToScreenPoint(barrel))));
            Check(game.Pack[0]==16 && game.Tiles[firstCask].Work==1,"hand deposit");
            Act(new Cmd(Op.Place,(int)Block.Wall,gap));
            Check(game.Indoor(firstCask)&&game.Rate[firstCask]==4,"closed room");
            photo=true; pitch=34; distance=12; yaw=-31;
            yield return Capture("roof");
            int stone=game.Pack[2],jadeCount=game.Pack[3];
            Act(new Cmd(Op.RaiseArc));
            Check(game.ArcPieces==1 && game.Pack[2]==stone-2 && game.Pack[3]==jadeCount-1,"orbital construction paid with real resources");
            yaw=-16;distance=15.2f;ToggleAngle();
            float until=Time.realtimeSinceStartup+4;
            while(pitching && Time.realtimeSinceStartup<until)yield return null;
            Check(pitch<4,"camera reaches ground angle");
            yield return Capture("dawn");
            Act(new Cmd(Op.Speed,2));
            float timeout=Time.realtimeSinceStartup+20;
            while(game.Tiles[firstCask].Count==0 && Time.realtimeSinceStartup<timeout)yield return null;
            Act(new Cmd(Op.Speed,0));
            Check(ReferenceEquals(firstWorld,game)&&game.Tiles[firstCask].Count==1&&game.Tick>=90,"live camera while brewing in the same world");
            yield return Capture("sky");
            Act(new Cmd(Op.Touch,-1,firstCask));
            Act(new Cmd(Op.Trade,0));
            Check(game.Pack[6]==10 && game.Pack[5]==0,"sold first brew");
            Act(new Cmd(Op.Place,(int)Block.Bot,Pos(17,14)));
            Act(new Cmd(Op.Touch,0,Pos(16,11)));
            pitch=52;distance=11;photo=false; pitching=false;
            for(int i=0;i<190;i++){if(game.Event!=null)Act(new Cmd(Op.Decide,0));game.Advance();}
            Check(game.Bots.Count==1 && game.Tiles[Pos(18,11)].Count>0,"bot delivery to basket");
            yield return Capture("courier");
            Act(new Cmd(Op.Touch,-1,Pos(18,11)));Act(new Cmd(Op.ReserveWine));
            Check(game.EmergencyWine && Valley.Read(game.Serialize()).EmergencyWine,"rescue wine survives serialization");
            Act(new Cmd(Op.Place,(int)Block.Remove,gap));
            Check(!game.Indoor(firstCask),"removing one wall reopens the same room");
            photo=true;pitch=34;distance=12;yaw=-31;
            yield return Capture("opened");
            File.AppendAllText(log,failed?"FAILED\n":"DONE\n");
            Application.Quit(failed?1:0);
        }
    }
}
