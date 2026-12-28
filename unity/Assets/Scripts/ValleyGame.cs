using System;
using System.IO;
using System.Linq;
using UnityEngine;
using LingShu.Game;
using static LingShu.Game.Valley;

namespace LingShu.Field
{
    public sealed partial class ValleyGame : MonoBehaviour
    {
        Valley game;
        Camera eye;
        Light sun;
        Material heavens;
        Transform sceneRoot;
        Vector3 pivot = new Vector3(19.8f, .33f, -13.85f);
        Vector3 grab, last;
        bool dragging, photo, guide, pitching, showBook;
        bool? roofOverride;
        bool RoofShown => roofOverride ?? pitch<39;
        void ToggleRoof(){roofOverride=!RoofShown;}
        float distance=15.2f, yaw=-16, pitch=53, elapsed, toPitch, lastAngle=53;
        float messageUntil,traceTime;
        int lastTick;
        int lastNotice=-1, selected, target=-1, hand=-1, drawn=-1;
        Block tool;
        string note="";
        readonly int gap=Pos(17,13);
        readonly int firstCask=Pos(17,11);
        string SaveFile => Path.Combine(Application.persistentDataPath,roomStart?"gui-deng-studios-"+(plots?"plots":"tour")+".json":"gui-deng-voxel-v2.json");
        float Scale => Mathf.Min(Screen.width/1440f,Screen.height/900f);
        float LogicalWidth => Screen.width/Scale;
        float LogicalHeight => Screen.height/Scale;
        bool Blocked => game.Event!=null || game.Victory!=0 || guide || council>=0;
        bool InHud => !photo && (Input.mousePosition.y<126*Scale || Input.mousePosition.y>Screen.height-95*Scale
            || (Input.mousePosition.x>Screen.width-325*Scale && Input.mousePosition.y>Screen.height-380*Scale)
            || (studioMenu && Input.mousePosition.x<322*Scale && Input.mousePosition.y>Screen.height-332*Scale));
        void Start()
        {
            QualitySettings.vSyncCount=1;
            QualitySettings.shadows=ShadowQuality.All;
            QualitySettings.shadowDistance=62;
            QualitySettings.shadowResolution=ShadowResolution.High;
            QualitySettings.antiAliasing=4;
            Application.targetFrameRate=90;
            Debug.Log("LingShu field / "+SystemInfo.graphicsDeviceType+" / "+SystemInfo.graphicsDeviceName+" / "+typeof(Valley).Assembly.FullName);
            eye=new GameObject("Valley camera").AddComponent<Camera>();
            eye.tag="MainCamera"; eye.nearClipPlane=.12f; eye.farClipPlane=165;
            eye.fieldOfView=50; eye.allowMSAA=true;
            eye.clearFlags=CameraClearFlags.Skybox;
            sun=new GameObject("Sun").AddComponent<Light>();sun.type=LightType.Directional;
            sun.shadows=LightShadows.Soft; sun.shadowBias=.026f; sun.shadowNormalBias=.17f;
            sun.shadowStrength=.72f; RenderSettings.sun=sun;
            RenderSettings.ambientMode=UnityEngine.Rendering.AmbientMode.Trilight;
            RenderSettings.fog=true;RenderSettings.fogMode=FogMode.ExponentialSquared;
            heavens=new Material(Resources.Load<Shader>("Heaven"));
            heavens.SetTexture("_Range",Resources.Load<Texture2D>("Range"));RenderSettings.skybox=heavens;
            InitArt(); InitText();
            var args=Environment.GetCommandLineArgs();
            if(args.Contains("-ls-wanxiang")||args.Contains("-ls-wanxiang-check")||
               (!args.Contains("-ls-check")&&!args.Contains("-ls-valley")&&!args.Contains("-ls-rooms")&&!args.Contains("-ls-plots"))){
                BeginWanxiang(args);
                return;
            }
            plots=args.Contains("-ls-plots");
            roomStart=!args.Contains("-ls-check") && (plots||args.Contains("-ls-rooms"));
            Enter(roomStart?Valley.StudioSite(!plots):Valley.Start(Atlas.EarthSeed,-1));
            if(roomStart) {RoomsMenu(true);StudioView();}
            PositionCamera();
            if (Environment.GetCommandLineArgs().Contains("-ls-check")) StartCoroutine(RunChecks());
        }
        void Enter(Valley next)
        {
            if(landMap!=null)Destroy(landMap);
            atlas=null;landMap=null;confirmLanding=false;
            studioMenu=false;showBook=false;
            game=next; council=-1;helmIndex=0; elapsed=0; drawn=-1; selected=0; lastNotice=-1; lastTick=game.Tick; traceTime=0; target=-1; ClearHand();
            game.Apply(new Cmd(Op.Speed,0));
            if(sceneRoot!=null)Destroy(sceneRoot.gameObject);
            sceneRoot=new GameObject("Live settlement").transform;
            actors.Clear(); figures.Clear(); animated.Clear();
            BuildMap(); RefreshArt(); LightTime();
        }
        int stroke=-1;
        void ClearHand(){ tool=Block.None;hand=-1;stroke=-1;moorFrom=-1; }
        void PointOrder()
        {
            if(target<0 || !Input.GetMouseButton(1)){stroke=-1;return;}
            if(Input.GetMouseButtonDown(1))
            {
                if(moorFrom>=0)
                {
                    int dockings=game.Dockings;
                    Act(new Cmd(Op.Moor,moorFrom,target));
                    if(dockings!=game.Dockings)ClearHand();
                    return;
                }
                Act(tool!=Block.None?new Cmd(Op.Place,(int)tool,target,selected):new Cmd(Op.Touch,hand,target,selected));
                stroke=tool.IsWall() || tool.Paving() || tool.IsRoofOrder() || tool is Block.Bridge or Block.Harvest?target:-1;
                return;
            }
            ContinueStroke(target);
        }
        void ContinueStroke(int end)
        {
            if(stroke<0 || stroke==end)return;
            // Fill skipped cells during fast drags. A wall must stay edge-connected.
            int x=stroke%W,y=stroke/W,ex=end%W,ey=end/W;
            int dx=Math.Abs(ex-x),dy=Math.Abs(ey-y),sx=Math.Sign(ex-x),sy=Math.Sign(ey-y);
            int ix=0,iy=0;
            while((x!=ex || y!=ey) && stroke>=0)
            {
                if((1+2*ix)*dy<(1+2*iy)*dx){x+=sx;ix++;}
                else{y+=sy;iy++;}
                stroke=Pos(x,y);
                if(!game.Buildable(stroke,tool))continue;
                if(!game.Afford(tool)){Show("材料不够 · "+Book.Plans[tool].Name);stroke=-1;break;}
                Act(new Cmd(Op.Place,(int)tool,stroke,selected));
            }
        }
        void Act(Cmd cmd)
        {
            int consumed=cmd.Op==Op.Touch && cmd.Arg>=0 ? game.Pack[cmd.Arg] : 0;
            int oldEffects=game.Fx.Count;
            game.Apply(cmd);
            if(game.Speed==0 && cmd.Op==Op.Place && game.Fx.Count>oldEffects)
                game.Fx.RemoveRange(oldEffects,game.Fx.Count-oldEffects);
            if(tool==Block.Bot&&cmd.Op==Op.Place&&cmd.Arg==(int)Block.Bot&&studioMenu&&game.Cores==0)ClearHand();
            Debug.Log($"[valley] tick={game.Tick} command={cmd.Op} arg={cmd.Arg} cell={cmd.Tile} selected={cmd.Who} revision={game.Revision} rice={game.Pack[0]} wine={game.Pack[5]} reserved={game.EmergencyWine} coins={game.Pack[6]}");
            if(hand>=0 && game.Pack[hand]<=0)hand=-1;
            if(cmd.Op==Op.Touch && cmd.Tile>=0 && cmd.Arg>=0 && consumed>game.Pack[cmd.Arg])ClearHand();
            if(!studioMenu && cmd.Op==Op.Place && cmd.Tile==gap && cmd.Arg==(int)Block.Wall && game.Indoor(firstCask))ClearHand();
            if(game.Notice!=lastNotice){Show(game.Note);lastNotice=game.Notice;}
        }
        void Show(string message){note=message;messageUntil=Time.unscaledTime+3.4f;}
        void Save()
        {
            try
            {
                var temp=SaveFile+".part";
                File.WriteAllText(temp,game.Serialize());
                Valley.Read(File.ReadAllText(temp));
                if(File.Exists(SaveFile))File.Replace(temp,SaveFile,SaveFile+".bak");else File.Move(temp,SaveFile);
                Show("进度已保存"); Debug.Log("Saved "+SaveFile);
            }catch(Exception ex){Show("保存失败，原存档未动");Debug.LogException(ex);}
        }
        void Load(bool earlier=false)
        {
            try
            {
                var path=earlier?Path.Combine(Application.persistentDataPath,"gui-deng-field-v1.json"):SaveFile;
                if(!File.Exists(path)&&!earlier&&!roomStart)path=Path.Combine(Application.persistentDataPath,"gui-deng-voxel-v1.json");
                if(!File.Exists(path)){Show("还没有相应的存档");return;}
                var v=Valley.Read(File.ReadAllText(path));
                Enter(v);guide=photo=false;if(roomStart&&!game.Away)RoomsMenu(true);Show("已回到第 "+game.Day+" 日");
            }catch(Exception ex){Show("读取失败，保留当前进度");Debug.LogException(ex);}
        }
        void PositionCamera()
        {
            pivot.x=Mathf.Clamp(pivot.x,0,W-1);pivot.z=Mathf.Clamp(pivot.z,1-H,0);
            float low=1-Mathf.SmoothStep(0,1,Mathf.InverseLerp(2,37,pitch));
            var rotation=Quaternion.Euler(pitch,yaw,0);
            var focus=pivot+Vector3.up*low*Mathf.Lerp(.45f,.63f,Mathf.InverseLerp(7,12,distance));
            var pos=focus-rotation*Vector3.forward*Mathf.Lerp(distance,Mathf.Clamp(distance*.46f,3f,12f),low);
            // Keep a close orbit on the subject's side of the wall. Clip the boom,
            // not the camera's near plane or the actual building in the simulation.
            if(pitch<32 && distance<12)
            {
                Ray segment=new Ray(focus,pos-focus);
                float reach=Vector3.Distance(pos,focus);
                foreach(var bounds in obstructions)
                    if(bounds.IntersectRay(segment,out float hit) && hit>.85f && hit<reach+.28f)
                        reach=Mathf.Max(.76f,hit-.28f);
                pos=segment.GetPoint(reach);
            }
            eye.transform.SetPositionAndRotation(pos,Quaternion.Euler(pitch-low*9.5f,yaw,0));
        }
        bool Ground(Vector3 cursor,out Vector3 point)
        {
            var ray=eye.ScreenPointToRay(cursor);
            if(new Plane(Vector3.up,Vector3.zero).Raycast(ray,out float d) && d<70)
            {point=ray.GetPoint(d);return true;}
            point=default;return false;
        }
        int Pick(Vector3 cursor)
        {
            // Work with the visible part of the object, not only the tile at its feet.
            // Buildings are placed against the ground so a tall prop cannot steal a build.
            if(tool==Block.None)
            {
                int hit=-1;
                float closest=eye.farClipPlane;
                var ray=eye.ScreenPointToRay(cursor);
                void Test(int tile,Transform tr)
                {
                    var bounds=tr.GetComponent<MeshRenderer>().bounds;
                    if(!bounds.IntersectRay(ray,out float t)||t>=closest)return;
                    hit=tile;closest=t;
                }
                if(hand<0 || hand==4 || hand==5)
                    foreach(var person in game.People)
                        if(figures.TryGetValue("ally"+person.Id,out var unit))
                        {
                            var bounds=new Bounds(unit.root.position+Vector3.up*.6f,new Vector3(.63f,1.24f,.61f));
                            if(bounds.IntersectRay(ray,out var d) && d<closest){hit=person.At;closest=d;}
                        }
                foreach(var item in props)
                    if(!RoofShown || !game.Covered[item.tile])Test(item.tile,item.transform);
                foreach(var m in motors)
                    if(game.Tiles[m.cell].B==Block.Assembler && (!RoofShown || !game.Covered[m.cell]))Test(m.cell,m.head);
                if(hit>=0)return hit;
            }
            if(tool==Block.Harvest)
            {
                int tree=-1;float depth=eye.farClipPlane;
                var aim=eye.ScreenPointToRay(cursor);
                foreach(var row in forest)
                    if(row.cell>=0 && row.renderer.enabled && row.renderer.bounds.IntersectRay(aim,out var near) && near<depth)
                    {tree=row.cell;depth=near;}
                if(tree>=0)return tree;
            }
            if (!Ground(cursor,out var p)) return -1;
            int x=Mathf.RoundToInt(p.x),y=Mathf.RoundToInt(-p.z);
            return x>=0&&x<W&&y>=0&&y<H?Pos(x,y):-1;
        }
        void ToggleAngle()
        {
            if(pitch>22){lastAngle=pitch;toPitch=2.2f;}
            else toPitch=lastAngle;
            pitching=true;
        }
        void HomeView()
        {
            if(roomStart&&!game.Away){StudioView();return;}
            pitching=false;roofOverride=null;pivot=new Vector3(19.8f,.33f,-13.85f);pitch=53;yaw=-16;distance=15.2f;
            PositionCamera();
        }
        void FrameUnit()
        {
            var person=game.People.FirstOrDefault(p=>p.Id==selected&&p.Trip==0)??game.People.FirstOrDefault(p=>p.Trip==0);
            if(person==null)return;
            selected=person.Id;
            pivot=Pos3(person.At,.33f);pitching=false;pitch=12.5f;distance=6.6f;
            yaw=-person.Dir*90-28;roofOverride=game.Indoor(person.At)?false:(bool?)null;PositionCamera();
        }
        void MoveCamera()
        {
            var cursor=Input.mousePosition;
            if(Input.GetKeyDown(KeyCode.T))ToggleAngle();
            if(Input.GetKeyDown(KeyCode.F))FrameUnit();
            if(Input.GetKeyDown(KeyCode.Home))HomeView();
            if(pitching){pitch=Mathf.MoveTowards(pitch,toPitch,Time.unscaledDeltaTime*64);if(Mathf.Abs(pitch-toPitch)<.001f)pitching=false;}
            if(Input.GetMouseButton(2) || (Input.GetMouseButton(0)&&Input.GetKey(KeyCode.LeftAlt)))
            {
                if(!Input.GetMouseButtonDown(2))
                {
                    pitching=false; yaw+=(cursor.x-last.x)*.25f;
                    pitch=Mathf.Clamp(pitch+(cursor.y-last.y)*.22f,1.8f,85);
                }
            }
            float Dir(KeyCode a,KeyCode b)=>(Input.GetKey(a)?1:0)-(Input.GetKey(b)?1:0);
            yaw+=Dir(KeyCode.E,KeyCode.Q)*72*Time.unscaledDeltaTime;
            var move=new Vector3(Dir(KeyCode.D,KeyCode.A),0,Dir(KeyCode.W,KeyCode.S));
            pivot+=Quaternion.Euler(0,yaw,0)*move*(Time.unscaledDeltaTime*distance*.59f);
            PositionCamera();
            float turn=Input.mouseScrollDelta.y;
            if(!InHud && Mathf.Abs(turn)>.001f)
            {
                bool anchor=Ground(cursor,out Vector3 origin)&&pitch>18;
                distance=Mathf.Clamp(distance*Mathf.Pow(.88f,turn),4f,31f); PositionCamera();
                if(anchor&&Ground(cursor,out var after))pivot+=origin-after;
            }
            if(Input.GetMouseButtonDown(0)&&!InHud&&!Input.GetKey(KeyCode.LeftAlt)){grab=cursor;dragging=true;}
            if(Input.GetMouseButton(0)&&dragging&&(cursor-grab).sqrMagnitude>9)
            {
                if(pitch>22 && Ground(last,out var a) && Ground(cursor,out var b))pivot+=a-b;
                else pivot+=Quaternion.Euler(0,yaw,0)*new Vector3(last.x-cursor.x,0,last.y-cursor.y)*distance/Screen.height;
            }
            if(Input.GetMouseButtonUp(0))
            {
                if(!photo&&dragging&&!InHud&&(cursor-grab).sqrMagnitude<=9)
                {
                    int cell=Pick(cursor);
                    var who=game.People.FirstOrDefault(p=>p.Trip==0&&p.At==cell);
                    if(who!=null){selected=who.Id;Show("选中 "+who.Name);}
                }
                dragging=false;
            }
            last=cursor; PositionCamera();
        }
        void Update()
        {
            if(wanxiang){UpdateWanxiang();return;}
            if(game==null)return;
            if(Time.realtimeSinceStartup>=traceTime)
            {
                Debug.Log($"[valley] heartbeat tick={game.Tick} advance={game.Tick-lastTick} speed={game.Speed} event={game.Event!=null} guide={guide} council={council} end={game.Victory} focus={Application.isFocused} frame={Time.frameCount} camera={pitch:F1}/{yaw:F1} lamp={game.Lamp} enemies={game.Foes.Count} bots={game.Bots.Count}");
                traceTime=Time.realtimeSinceStartup+10;lastTick=game.Tick;
            }
            if(Input.GetKeyDown(KeyCode.H))photo=!photo;
            if(Input.GetKeyDown(KeyCode.F8))
            {
                string name=Path.Combine(Application.persistentDataPath,"Valley-"+DateTime.Now.ToString("yyyyMMdd-HHmmss-fff")+".png");
                StartCoroutine(SaveFrame(name));
            }
            if(Input.GetKeyDown(KeyCode.F1)){council=-1;guide=!guide;}
            CouncilKeys();
            if(Input.GetKeyDown(KeyCode.F6))Load(true);
            if(Input.GetKeyDown(KeyCode.Escape)){ClearHand();photo=guide=false;council=-1;}
            if(Input.GetKeyDown(KeyCode.F9))Load();
            if(Input.GetKeyDown(KeyCode.F5))Save();
            if(Blocked){photo=false;dragging=false;stroke=-1;return;}
            if(Input.GetKeyDown(KeyCode.L)&&!game.Away&&!photo)RoomsMenu(!studioMenu);
            MoveCamera();
            if(Input.GetKeyDown(KeyCode.Space))Act(new Cmd(Op.Speed,game.Pace==0?1:0));
            if(Input.GetKeyDown(KeyCode.R))ToggleRoof();
            if(Input.GetKeyDown(KeyCode.B))Act(new Cmd(Op.RaiseArc));
            if(Input.GetKeyDown(KeyCode.Alpha1))Act(new Cmd(Op.Speed,1));
            if(Input.GetKeyDown(KeyCode.Alpha2))Act(new Cmd(Op.Speed,2));
            if(Input.GetKeyDown(KeyCode.Alpha4))Act(new Cmd(Op.Speed,4));
            target=photo||InHud?-1:Pick(Input.mousePosition);
            if(checkAim>=0)target=Pick(eye.WorldToScreenPoint(Pos3(checkAim)));
            else PointOrder();
            elapsed+=Mathf.Min(.25f,Time.unscaledDeltaTime)*game.Speed;
            while(elapsed>=.1f&&game.Speed>0){game.Advance();elapsed-=.1f;}
            if(game.Notice!=lastNotice){Show(game.Note);lastNotice=game.Notice;}
            if(drawn!=game.Revision)BuildMap();
            RefreshArt(); LightTime();
            if(game.Event!=null || game.Victory!=0)photo=false;
        }
        void LightTime()
        {
            var clock=game.Clock;
            float night=Mathf.Clamp01(Mathf.Min(clock-360,DayTicks-clock)/65f);
            float day=Mathf.Clamp01(Mathf.Min(clock,385-clock)/133f);
            sun.transform.rotation=Quaternion.Euler(29+day*32,118+clock*.19f,0);
            sun.intensity=Mathf.Lerp(1.03f+day*.075f,.48f,night);
            var amber=new Color(1,.73f,.46f);
            sun.color=Color.Lerp(Color.Lerp(amber,new Color(1,.94f,.86f),day),new Color(.52f,.69f,1),night);
            RenderSettings.ambientSkyColor=Color.Lerp(new Color(.64f,.69f,.83f),new Color(.24f,.30f,.48f),night);
            RenderSettings.ambientEquatorColor=Color.Lerp(new Color(.63f,.59f,.64f),new Color(.19f,.22f,.34f),night);
            RenderSettings.ambientGroundColor=new Color(.24f,.18f,.24f);
            RenderSettings.fogColor=Color.Lerp(Color.Lerp(new Color(.98f,.66f,.52f),new Color(.63f,.82f,.91f),day),new Color(.11f,.15f,.30f),night);
            RenderSettings.fogDensity=Mathf.Lerp(.039f,.014f,Mathf.InverseLerp(6,36,pitch));
            heavens.SetFloat("_Arcs",game.ArcPieces); heavens.SetFloat("_Day",day);heavens.SetFloat("_Night",night);
            heavens.SetFloat("_Hour",clock/600f);
            lampLight.intensity=(game.Lamp<=0?0:1)*(.7f+1.5f*night+.19f*Mathf.Sin(Time.time*3));
        }
    }
}
