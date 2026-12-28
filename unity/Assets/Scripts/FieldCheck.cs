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
        // Preserve the colour buffer without the swap chain's undefined alpha channel.
        static Texture2D FrameBuffer()
        {
            var tex=new Texture2D(Screen.width,Screen.height,TextureFormat.RGB24,false);
            tex.ReadPixels(new Rect(0,0,Screen.width,Screen.height),0,0,false);
            tex.Apply(false,false);
            return tex;
        }
        IEnumerator SaveFrame(string path)
        {
            yield return new WaitForEndOfFrame();
            var tex=FrameBuffer();
            try {File.WriteAllBytes(path,tex.EncodeToPNG());Debug.Log("Screenshot "+path);}
            catch(Exception ex){Show("截图失败");Debug.LogException(ex);}
            finally {Destroy(tex);}
        }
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
                var tex=FrameBuffer();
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
            var figure=figures["ally0"];
            var crown=figure.head.GetComponent<MeshFilter>().sharedMesh.bounds.size;
            var top=forest.Find(t=>t.cell>=0).renderer;
            var foliage=top.GetComponent<MeshFilter>().sharedMesh.bounds.size;
            Check(crown.z>6 && foliage.z>5 && figures.Count==3,"volumetric people and trees");
            var bodyAngle=figure.root.rotation;var treeAngle=top.transform.rotation;
            var origin=pivot;
            photo=true;FrameUnit();
            yield return Capture("portrait");
            yaw=78;yield return Capture("side");
            yaw=149;yield return Capture("back");
            var toUnit=figure.root.position+Vector3.up*.72f-eye.transform.position;
            var sightLine=new Ray(eye.transform.position,toUnit);
            Check(!obstructions.Exists(b=>b.IntersectRay(sightLine,out var t) && t<toUnit.magnitude),"unobstructed camera behind selected unit");
            Check(Quaternion.Angle(bodyAngle,figure.root.rotation)<.01f && Quaternion.Angle(treeAngle,top.transform.rotation)<.01f,"fixed world orientations under orbit");
            pivot=origin;pitch=53;yaw=-16;distance=15.2f;photo=false;roofOverride=null;PositionCamera();
            yield return null;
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
            string beforeTrade=game.Serialize();
            Act(new Cmd(Op.Touch,-1,Pos(18,11)));Act(new Cmd(Op.ReserveWine));
            Check(game.EmergencyWine && Valley.Read(game.Serialize()).EmergencyWine,"rescue wine survives serialization");
            Act(new Cmd(Op.Place,(int)Block.Remove,gap));
            Check(!game.Indoor(firstCask),"removing one wall reopens the same room");
            photo=true;pitch=34;distance=12;yaw=-31;
            yield return Capture("opened");
            photo=false;
            Chapter(0);yield return Capture("roster");
            Chapter(2);yield return Capture("craft");
            Chapter(6);yield return Capture("earth");
            Check(atlas.Cells[landing].Kind!=Biome.Sea,"landfall view resolves an actual Earth location");
            Chapter(-1);HomeView();
            Enter(Valley.Read(beforeTrade));
            int sales=game.Sales;
            Act(new Cmd(Op.Trade,7));
            for(int j=0;j<160 && game.Sales==sales;j++){if(game.Event!=null)Act(new Cmd(Op.Decide,0));game.Advance();}
            Check(game.Sales>sales && game.Trader!=null && game.Trader.Country==1 && game.Trader.Load>0,"caravan collected wine from the automated basket under contract");
            yield return null;
            Chapter(3);yield return Capture("treaty");Chapter(-1);
            Enter(Valley.Start(Atlas.EarthSeed,-1));Act(new Cmd(Op.Place,(int)Block.Table,Pos(20,14)));
            Act(new Cmd(Op.Cook));
            Check(game.Banquets==1 && game.Pack[0]==15 && game.Pack[4]==2,"table meal consumes rice and herb");
            Act(new Cmd(Op.Place,(int)Block.Wall,gap));
            Act(new Cmd(Op.Touch,0,firstCask));
            for(int n=0;n<90;n++)game.Advance();
            Act(new Cmd(Op.Touch,-1,firstCask));Act(new Cmd(Op.Touch,5,firstCask));
            for(int n=0;n<550;n++){if(game.Event!=null)Act(new Cmd(Op.Decide,0)); game.Advance();}
            Act(new Cmd(Op.Touch,-1,firstCask));Act(new Cmd(Op.Toast,0,-1,0));
            Check(game.People[0].VintageUntil==game.Tick+900 && game.Vintage==0,"rice to second fermentation to timed life protection");
            Chapter(1);yield return Capture("banquet");
            Chapter(-1);HomeView();
            Enter(Valley.Start(Atlas.EarthSeed,-1));
            for(int n=0;n<5;n++)Act(new Cmd(Op.Place,(int)(n<2?Block.Wind:Block.Dome),Pos(20+n,13)));
            Act(new Cmd(Op.RaiseArc));
            for(int j=0;j<430;j++){if(game.Event!=null)Act(new Cmd(Op.Decide,0));game.Advance();}
            Check(game.PoweredTowers()==3 && game.Intercepts==1 && game.Charge==100,"live dusk strike blocked once after real power and construction");
            photo=true;pitch=2.2f;distance=12.2f;yaw=-13;
            yield return Capture("ward");
            Check(shields.Count==3 && membrane.shader.isSupported && heavens.GetFloat("_Ward")>.5f,"planetary field tracks real powered towers");
            photo=false;HomeView();
            Enter(Valley.Flotilla(Atlas.EarthSeed,-1,0));
            Act(new Cmd(Op.Outpost,1));
            for(int n=0;n<31;n++)game.Advance();
            pivot=Pos3(Pos(24,12),.33f);photo=true;pitch=42;distance=16;
            yield return Capture("ship");
            photo=false;Chapter(5);yield return Capture("lunar");
            Check(game.Network.Linked(1),"solar network opens the lunar supply route");
            Chapter(-1);Act(new Cmd(Op.Sail,0,Pos(29,11)));
            Check(game.Away && Valley.Read(game.Serialize()).Away,"take ship and portable save to port");
            for(int j=0;j<195;j++)game.Advance();
            Act(new Cmd(Op.Unload));Check(game.Unloaded==1,"automatic ship workshop produces a real delivery at the market");
            yield return Capture("port");Act(new Cmd(Op.GoHome));
            Check(!game.Away && game.HasDock() && game.Network.Linked(1),"ship and route persist after returning");
            yield return StudioChecks(Check,Capture);
            File.AppendAllText(log,failed?"FAILED\n":"DONE\n");
            Application.Quit(failed?1:0);
        }
    }
}
