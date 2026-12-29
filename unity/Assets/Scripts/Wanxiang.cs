using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using UnityEngine;
using Process=System.Diagnostics.Process;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        // The transport is private to this instance. No second C# world is running.
        // Fields are read by JsonUtility; the world, save and commands belong to the RPG.
#pragma warning disable 0649
        [Serializable] sealed class Wanderer
        {
            public string id,name,state;
            public int kind,look;
            public float x,y,dir,hp,max;
            public bool selected,busy,dead,fly;
        }
        [Serializable] sealed class Live
        {
            public string view,mode,sect,hero,realm,weapon,menu,layer,tool,toolName,report,held,selected;
            public int seq,day,roster,credits,ammo,shots,iron,wood,stone,sx,sy,slot;
            public bool ok,modal,paused;
            public float aimX,aimY,cx,cy,time,speed;
            public Wanderer[] a;
            public int panelId;
            public GroundInfo bar;
        }
        [Serializable] sealed class Field
        {
            public int ox,oy,cols,rows;
            public string[] cells;
        }
        [Serializable] sealed class Mail {public string message;}
#pragma warning restore 0649
        [Serializable] sealed class ActionMsg
        {
            public string op,key,what;
            public int x,y,button,buttons,delta,speed;
            public float wx,wy;
            public bool on,shift,ctrl,worldOnly;
        }
        Process original;
        Live live;
        Field site;
        Texture2D pane;
        bool wanxiang,inspection,classicPane,booting=true,stopped,freeCamera,viewHidden,preview;
        FileStream saveLease;
        Vector3 viewedAt;
        bool viewDetached;
        string homeDir,proofDir;
        float lastPulse,hudUntil,liveTime,lastMove;
        string hint="正在唤醒宗门…";
        byte[] reportData,siteData,imageData;
        bool photoLayer;
        readonly object gate=new object();
        readonly Queue<(int type,string message)> notes=new Queue<(int,string)>();
        readonly HashSet<string> pressedKeys=new HashSet<string>();
        int[] downButtons=new int[2];
        void BeginWanxiang(string[] args)
        {
            wanxiang=true;
            inspection=args.Contains("-ls-wanxiang-check");
            Application.runInBackground=true;
            PaceWindow();
            string Arg(string key,string alt){
                int k=Array.IndexOf(args,key);return k>=0&&k+1<args.Length?Path.GetFullPath(args[k+1]):alt;
            }
            var exe=Path.GetFullPath(Path.Combine(Application.dataPath,".."));
            var bundle=Path.Combine(exe,"Runtime");
            if(!File.Exists(Path.Combine(bundle,"native","wanxiang","host.cjs")))
                bundle=Path.GetFullPath(Path.Combine(exe,Application.isEditor?"..":"../../.."));
            var room=Arg("-ls-rules",Path.Combine(bundle,"native","wanxiang"));
            preview=args.Contains("-ls-workshops");
            var slot=Path.GetFullPath(Path.Combine(exe,"..","万象宗门-独立进度"));
            homeDir=Arg("-ls-data",preview?Path.Combine(slot,"Rooms"):slot);
            if(inspection){proofDir=Arg("-ls-wanxiang-check",null);Directory.CreateDirectory(proofDir);}
            sceneRoot=new GameObject("万象宗门 / Live").transform;
            lampLight.enabled=false;
            pane=new Texture2D(2,2,TextureFormat.RGBA32,false);
            pitch=55;yaw=0;distance=14.5f;lastPulse=Time.realtimeSinceStartup;
            try{
                Directory.CreateDirectory(homeDir);
                if(!inspection){
                    var lockFile=Path.Combine(homeDir,args.Contains("-ls-new")?"new-game.lock":"continue.lock");
                    try{saveLease=File.Open(lockFile,FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None);}
                    catch(IOException){throw new IOException("独立进度已打开或不可写，请先检查另一个游戏窗口。");}
                }
                if(!File.Exists(Path.Combine(room,"host.cjs")))throw new IOException("找不到原版运行目录："+room);
                var config=new System.Diagnostics.ProcessStartInfo{
                    WorkingDirectory=room,FileName="node.exe",Arguments="host.cjs \""+homeDir+"\""+(inspection?" --proof":"")+(args.Contains("-ls-new")?" --new":""),
                    UseShellExecute=false,RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
                    StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8,CreateNoWindow=true
                };
                // A staged adapter can point at the installed game instead of copying the game.
                config.EnvironmentVariables["LINGSHU_WANXIANG_SOURCE"]=Arg("-ls-source",Path.GetFullPath(Path.Combine(room,"../..")));
                config.EnvironmentVariables["LINGSHU_FIELD_BAR"]="1";
                config.EnvironmentVariables["LINGSHU_PANEL_WRITER"]="2";
                if(inspection&&args.Contains("-ls-packed"))config.EnvironmentVariables["LINGSHU_PACKED_ONLY"]="1";
                var node=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs","node.exe");
                if(File.Exists(node))config.FileName=node;
                // The desktop launcher may have a different PATH from the terminal.
                string python=Path.Combine(exe,"python-path.txt");
                if(File.Exists(python)){
                    var location=File.ReadAllText(python).Trim();
                    if(File.Exists(location))config.EnvironmentVariables["LINGSHU_PYTHON"]=location;
                }
                original=Process.Start(config);
                original.StandardInput.AutoFlush=true;
                original.ErrorDataReceived+=(_,e)=>{if(!string.IsNullOrEmpty(e.Data))lock(gate)notes.Enqueue((9,e.Data));};
                original.BeginErrorReadLine();
                var stream=original.StandardOutput.BaseStream;
                new Thread(()=>ReadOriginal(stream)){IsBackground=true,Name="World pipe"}.Start();
                if(inspection)StartCoroutine(WanxiangCheck());
            }catch(Exception e){StopAt(e.Message);if(inspection)Application.Quit(2);}
        }
        void ReadOriginal(Stream stream)
        {
            try{
                using(var r=new BinaryReader(stream)){
                    for(;;){
                        int type=r.ReadByte(),size=r.ReadInt32();
                        if(size<=0||size>16777216)throw new IOException("数据大小异常");
                        if(type==4||type==5||type==6||type==7||type==11||type==12){ReceivePanel(r,type,size);continue;}
                        var data=r.ReadBytes(size);
                        if(data.Length!=size)throw new EndOfStreamException();
                        lock(gate){
                            if(type==0)reportData=data;
                            else if(type==1)siteData=data;
                            else notes.Enqueue((type,Encoding.UTF8.GetString(data)));
                        }
                    }
                }
            }catch(Exception ex){lock(gate)notes.Enqueue((8,ex.Message));}
        }
        void ToastHere(string s){hint=s;hudUntil=Time.unscaledTime+3.8f;}
        void StopAt(string s){if(stopped)return;stopped=true;hint="已停止 · "+s;Debug.LogError(hint);}
        void Send(ActionMsg m)
        {
            if(stopped||original==null)return;
            try{original.StandardInput.WriteLine(JsonUtility.ToJson(m));}
            catch(Exception e){StopAt(e.Message);}
        }
        void OnApplicationQuit()
        {
            DropStill();
            if(original==null){saveLease?.Dispose();return;}
            try{original.StandardInput.WriteLine("quit");original.StandardInput.Close();
                if(!original.WaitForExit(3500))Debug.LogWarning("Waiting for local simulation to stop");}
            catch(Exception e){Debug.LogWarning(e.Message);}
            finally{saveLease?.Dispose();}
        }
        void OnApplicationFocus(bool focused)
        {
            if(!wanxiang||booting||inspection)return;
            if(!focused){
                foreach(var key in pressedKeys)KeyLive(key,false);
                pressedKeys.Clear();
                for(int k=0;k<2;k++)if(downButtons[k]!=0){PointLive("up",k==0?0:2);downButtons[k]=0;}
            }
            Send(new ActionMsg{op="focus",on=focused});
        }
        void ReadFrame()
        {
            byte[] packet,terrain,image;
            bool full,raw;int stamp;
            lock(gate){
                packet=reportData;terrain=siteData;image=imageData;full=photoLayer;raw=rawPanel;stamp=panelStamp;
                reportData=siteData=imageData=null;
                while(notes.Count>0){
                    var n=notes.Dequeue();
                    if(n.type==10)KeepGlyph(n.message);
                    else if(n.type==9)Debug.Log("[RPG] "+n.message);
                    else if(n.type==8)StopAt("模拟进程中断："+n.message);
                    else {
                        var msg=JsonUtility.FromJson<Mail>(n.message).message;
                        if(n.type==3)StopAt(msg);else ToastHere(msg);
                    }
                }
            }
            if(packet!=null){
                MeasureFeed();
                var l=JsonUtility.FromJson<Live>(Encoding.UTF8.GetString(packet));
                if(l!=null){
                    lastPulse=Time.realtimeSinceStartup;
                    if(l.a!=null&&l.a.Length>0){
                        if(booting&&live==null){
                            pivot=FromWorld(l.cx,l.cy,.34f);
                            Debug.Log($"[Wanxiang] {l.hero}/{l.sect} day={l.day} roster={l.roster} weapon={l.weapon} inventory={l.credits} scene={l.layer}");
                            if(preview){
                                freeCamera=true;pivot=new Vector3(l.sx-1,.35f,-l.sy-.16f);
                                pitch=61;distance=16.8f;yaw=0;
                                ToastHere("双坊  ·  End 查看屋顶    Home 回到掌门    F7 原界面");
                            }else ToastHere("空格开始　·　WASD 掌门　E 行囊　Tab 统筹　F7 原画　F1 操作");
                        }
                        if(l.mode=="rpg"&&live?.mode=="colony")freeCamera=false;
                        if(l.report?.Length>0)Debug.Log("[Action] "+l.report);
                        if(l.shots>(live?.shots??0))shotFlash=.35f;
                        TrackPace(l);
                        live=l;
                    }else if(!booting)live=l;
                }
            }
            if(terrain!=null){
                double at=NowMS;site=JsonUtility.FromJson<Field>(Encoding.UTF8.GetString(terrain));RebuildSite();
                if(sampling){received++;tilesMS.Add(NowMS-at);}
            }
            if(!Classic&&(booting||image==null&&terrain==null))DrainSectors(booting);
            if(image!=null)UploadPanel(image,raw,full,stamp);
            if(FieldHUD)classicPane=false;
            if(booting&&live?.a!=null&&site!=null&&workQueue.Count==0){
                booting=false;
                if(Background&&!inspection)Send(new ActionMsg{op="focus",on=false});
                frameAt=lastUpdate=0;
                Debug.Log($"[Ready] day={live.day} terrain={builtSectors} ui={live.view} icons={glyphs.Count}");
            }
            if(Time.realtimeSinceStartup-lastPulse>(booting?64:18))StopAt("未收到模拟心跳，请查看日志，进度未重置");
        }
        int paneVersion;
        bool Classic=>live?.view=="canvas"||classicPane;
        static Vector3 FromWorld(float x,float y,float h=0)=>new Vector3(x/32f,h,-y/32f);
        Rect ScreenArea=>new Rect((Screen.width-1440*Scale)*.5f,(Screen.height-900*Scale)*.5f,1440*Scale,900*Scale);
        void PositionLive()
        {
            var rect=ScreenArea;
            eye.pixelRect=rect;
            eye.orthographic=true;
            eye.orthographicSize=distance*.425f;
            float delta=Time.unscaledDeltaTime;
            if(!freeCamera)pivot=Vector3.Lerp(pivot,FromWorld(live.cx,live.cy,.38f),1-Mathf.Exp(-delta*15));
            if(viewDetached!=freeCamera||freeCamera&&(pivot-viewedAt).sqrMagnitude>9){
                viewDetached=freeCamera;viewedAt=pivot;
                Send(new ActionMsg{op="view",on=freeCamera,wx=pivot.x*32,wy=-pivot.z*32});
            }
            var turn=Quaternion.Euler(pitch,yaw,0);
            eye.transform.SetPositionAndRotation(pivot-turn*Vector3.forward*distance,turn);
        }
        static readonly string[] keyList=("abcdefghijklmnopqrstuvwxyz0123456789").Select(q=>q.ToString()).ToArray();
        static readonly (KeyCode id,string name)[] specials={
            (KeyCode.Tab,"Tab"),(KeyCode.Escape,"Escape"),(KeyCode.Space,"Space"),(KeyCode.LeftShift,"Shift"),(KeyCode.LeftControl,"Control"),
            (KeyCode.Return,"Enter"),(KeyCode.Backspace,"Backspace"),(KeyCode.Delete,"Delete"),(KeyCode.UpArrow,"ArrowUp"),(KeyCode.DownArrow,"ArrowDown"),
            (KeyCode.LeftArrow,"ArrowLeft"),(KeyCode.RightArrow,"ArrowRight"),(KeyCode.F2,"F2"),(KeyCode.F3,"F3"),(KeyCode.F4,"F4"),(KeyCode.Minus,"-"),(KeyCode.Equals,"=")};
        void KeyLive(string key,bool down)
        {
            if(down&&MotionKey(key)&&CanOfferPlay){
                if(firstPause)ResumePlay("move");
                else ToastHere("游戏已暂停  ·  空格继续");
            }
            if(down&&key=="Space"&&CanOfferPlay)
                Debug.Log($"[Play] request=space seq={live.seq} initial={firstPause}");
            Send(new ActionMsg{op="key",key=key,on=down});
        }
        void PointLive(string what,int button=0,int wheel=0,Vector3? pointer=null)
        {
            var rect=ScreenArea;
            var xy=pointer??Input.mousePosition;
            if(!Ground(xy,out var point))point=pivot;
            if(!Classic&&!live.modal)point=PickWorkpoint(xy,point);
            var msg=new ActionMsg{op="pointer",what=what,button=button,buttons=(Input.GetMouseButton(0)?1:0)+(Input.GetMouseButton(1)?2:0),
                x=Mathf.Clamp((int)((xy.x-rect.x)/Scale),0,1439),y=Mathf.Clamp(899-(int)((xy.y-rect.y)/Scale),0,899),
                wx=point.x*32,wy=-point.z*32,worldOnly=FieldHUD||viewHidden&&!live.modal&&!Classic,ctrl=Input.GetKey(KeyCode.LeftControl),shift=Input.GetKey(KeyCode.LeftShift),delta=wheel};
            Send(msg);
        }
        // A tall stove covers part of the ground tile behind it. Aim at its
        // solid volume for interactions; use the exact floor ray when building.
        Vector3 PickWorkpoint(Vector3 cursor,Vector3 ground)
        {
            if(!string.IsNullOrEmpty(live.tool)&&live.tool!="__demolish__")return ground;
            var ray=eye.ScreenPointToRay(cursor);
            var key=TilePos(ground);
            float nearest=Vector3.Distance(ray.origin,ground);
            Vector3 target=ground;
            for(int ty=key.y-3;ty<=key.y+3;ty++)for(int tx=key.x-3;tx<=key.x+3;tx++){
                var c=CellAt(tx,ty);
                if(c==null||c[3]==""||c[3]=="stone_floor"||On(c,1))continue;
                float h=On(c,48)?1.28f:c[3].Contains("fence")?.48f:.88f;
                var p=Centre(tx,ty);
                var bounds=new Bounds(p+Vector3.up*h*.5f,new Vector3(.85f,h,.85f));
                if(bounds.IntersectRay(ray,out float hit)&&hit<nearest){nearest=hit;target=p;}
            }
            return target;
        }
        void LiveInput()
        {
            if(!Application.isFocused)return;
            if(Input.GetKeyDown(KeyCode.F1))help=!help;
            if(Input.GetKeyDown(KeyCode.F6)){viewHidden=!viewHidden;palette=false;}
            if(Input.GetKeyDown(KeyCode.End)&&!Classic)ToggleLiveRoof();
            if(Input.GetKeyDown(KeyCode.F7)){Send(new ActionMsg{op="classic"});viewHidden=false;help=palette=false;}
            if(Input.GetKeyDown(KeyCode.F5))SaveLive();
            if(Input.GetKeyDown(KeyCode.F8))StartCoroutine(SaveFrame(Path.Combine(homeDir,"山河-"+DateTime.Now.ToString("yyyyMMdd-HHmmssfff")+".png")));
            if(!live.modal&&!help&&(Input.GetKeyDown(KeyCode.Pause)||Input.GetKeyDown(KeyCode.BackQuote)))Send(new ActionMsg{op="speed",speed=live.speed>0?0:selectedPace});
            if(Input.GetKeyDown(KeyCode.Home)&&!Classic){
                if(!freeCamera){freeCamera=true;pivot=new Vector3(live.sx+.5f,.38f,-live.sy-.5f);distance=13.8f;}
                else{freeCamera=false;distance=14.5f;}
                yaw=0;pitch=55;
            }
            if(Input.GetKeyDown(KeyCode.Insert)&&!Classic&&!live.modal){palette=!palette;viewHidden=false;}
            void ReadKey(KeyCode key,string name)
            {
                if(Input.GetKeyDown(key)){
                    if(help&&key!=KeyCode.Escape)return;
                    if(key==KeyCode.Escape&&help){help=false;return;}
                    if(key==KeyCode.Escape&&palette){palette=false;ToolLive("");return;}
                    if(!live.modal&&(key==KeyCode.Tab||MotionKey(name)))freeCamera=false;
                    if(pressedKeys.Add(name))KeyLive(name,true);
                }
                if(Input.GetKeyUp(key)&&pressedKeys.Remove(name))KeyLive(name,false);
            }
            for(int k=0;k<keyList.Length;k++)ReadKey(k<26?(KeyCode)((int)KeyCode.A+k):(KeyCode)((int)KeyCode.Alpha0+k-26),keyList[k]);
            foreach(var pair in specials)ReadKey(pair.id,pair.name);
            var mouse=Input.mousePosition;
            var screen=ScreenArea;
            var gui=new Vector2((mouse.x-screen.x)/Scale,900-(mouse.y-screen.y)/Scale);
            bool inside=screen.Contains((Vector2)mouse)&&(!live.modal||ShowPane)&&!help&&!BlocksWorld(gui)&&!BlocksRibbon(gui)&&!(palette&&!Classic&&!live.modal&&bar.Contains(gui));
            bool orbit=!live.modal&&!Classic;
            if(orbit&&Input.GetMouseButton(2)&&!Input.GetMouseButtonDown(2)){
                if(Input.GetKey(KeyCode.LeftShift)){
                    freeCamera=true;
                    pivot+=Quaternion.Euler(0,yaw,0)*new Vector3(last.x-mouse.x,0,last.y-mouse.y)*(distance/Screen.height);
                    if(site!=null){pivot.x=Mathf.Clamp(pivot.x,site.ox+4,site.ox+site.cols-4);pivot.z=Mathf.Clamp(pivot.z,-site.oy-site.rows+4,-site.oy-4);}
                }else{yaw+=(mouse.x-last.x)*.24f;pitch=Mathf.Clamp(pitch+(mouse.y-last.y)*.22f,22,82);}
            }
            if(inside&&Mathf.Abs(Input.mouseScrollDelta.y)>.01f){
                if(!orbit||Input.GetKey(KeyCode.LeftControl))PointLive("wheel",0,(int)(-Input.mouseScrollDelta.y*105));
                else distance=Mathf.Clamp(distance*Mathf.Pow(.88f,Input.mouseScrollDelta.y),4.8f,20);
            }
            if(inside&&(!orbit||!Input.GetMouseButton(2))&&Time.unscaledTime-lastMove>.032f&&
                ((mouse-lastSent).sqrMagnitude>1||orbit&&pressedKeys.Count>0)){
                PointLive("move");lastSent=mouse;lastMove=Time.unscaledTime;
            }
            for(int k=0;k<2;k++){
                if(inside&&Input.GetMouseButtonDown(k)){PointLive("down",k==0?0:2);downButtons[k]=1;}
                if(Input.GetMouseButtonUp(k)&&downButtons[k]!=0){PointLive("up",k==0?0:2);downButtons[k]=0;}
            }
            last=mouse;
        }
        Vector3 lastSent;
        void UpdateWanxiang()
        {
            PaceWindow();MeasureFrame();ReadFrame();
            if(stopped||booting)return;
            if(!inspection)LiveInput();
            if(live.a==null)return;
            PresentScene();
            if(Time.realtimeSinceStartup>=traceTime){
                Debug.Log($"[Wanxiang] frame={Time.frameCount} seq={live.seq} screen={live.view} hero={live.hero} pos={live.a[0].x:F1},{live.a[0].y:F1} day={live.day} pace={live.speed} mode={live.mode} menu={live.menu} actors={live.a.Length} shots={live.shots} focus={!Background} windowFocus={Application.isFocused} paused={live.paused} modal={live.modal} sectors={sectors.Count} pending={workQueue.Count} built={builtSectors} packets={sitePackets} edits={lastEdits} batchMaxMs={worstSector:F1} frameMaxMs={peakFrame:F1} over50={over50} slowVisible={visibleSlow} target={rate} sceneDraws={scenes} snapshots={stillShots} uiSwaps={swaps} uploadMaxMs={maxUpload:F2} raw={rawFrames} packed={packedFrames}");
                worstSector=peakFrame=maxUpload=0;over50=visibleSlow=scenes=stillShots=swaps=0;
                traceTime=Time.realtimeSinceStartup+10;
            }
        }
    }
}
