using System;
using System.Collections.Generic;
using UnityEngine;
using LingShu.Game;
using UnityEngine.Rendering;
namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        readonly Dictionary<Vector2Int,string[]> patch=new Dictionary<Vector2Int,string[]>();
        readonly List<(Transform t,int style)> turning=new List<(Transform,int)>();
        readonly Dictionary<string,Transform> things=new Dictionary<string,Transform>();
        readonly List<Vector3> seals=new List<Vector3>();
        Light lantern;
        Transform weapon,attackTrace;
        float shotFlash;
        string equipment="";
        static int Number(string x)=>int.TryParse(x,out int v)?v:0;
        static Vector3 Centre(int x,int y)=>new Vector3(x+.5f,0,-y-.5f);
        static Vector2Int TilePos(Vector3 p)=>new Vector2Int(Mathf.FloorToInt(p.x),Mathf.FloorToInt(-p.z));
        string[] CellAt(int x,int y)=>patch.TryGetValue(new Vector2Int(x,y),out var info)?info:null;
        static bool On(string[] info,int mask)=>info!=null&&(Number(info[4])&mask)!=0;
        // The 52x44 window is a transport snapshot, not a request to rebuild the world.
        // Keep immutable meshes in world-aligned sectors and track a one-cell halo for
        // connected walls, roof slopes, soil colour and machine/floor neighbours.
        const int SectorSide=6;
        sealed class LiveSector
        {
            public Transform root,roof;
            public readonly List<Mesh> meshes=new List<Mesh>();
            public readonly List<(int cell,MeshRenderer renderer)> grove=new List<(int,MeshRenderer)>();
            public readonly List<(Transform t,int style)> movers=new List<(Transform,int)>();
            public readonly string[] cells=new string[SectorSide*SectorSide];
            public bool dirty;
            public void Release(){
                if(root!=null){root.gameObject.SetActive(false);UnityEngine.Object.Destroy(root.gameObject);}
                foreach(var mesh in meshes)UnityEngine.Object.Destroy(mesh);
                meshes.Clear();grove.Clear();movers.Clear();root=roof=null;
            }
        }
        readonly Dictionary<Vector2Int,LiveSector> sectors=new Dictionary<Vector2Int,LiveSector>();
        readonly List<Vector2Int> workQueue=new List<Vector2Int>(),evicted=new List<Vector2Int>();
        readonly Surface roofBuffer=new Surface(),wireBuffer=new Surface();
        Mesh wireMesh;
        MeshRenderer wires;
        int lastLeft=int.MinValue,lastTop;
        int builtSectors,sitePackets,lastEdits,sectorPeak;
        double worstSector;
        static int StartOf(int i)=>i-((i%SectorSide+SectorSide)%SectorSide);
        void Taint(int x,int y)
        {
            for(int j=StartOf(y-1);j<=y+1;j+=SectorSide)
            for(int i=StartOf(x-1);i<=x+1;i+=SectorSide)
                if(sectors.TryGetValue(new Vector2Int(i,j),out var block))block.dirty=true;
        }
        void RebuildSite()
        {
            int x0=site.ox,y0=site.oy,x1=x0+site.cols,y1=y0+site.rows;
            // Discard sectors outside the new window plus one sector for short reversals.
            if(x0!=lastLeft||y0!=lastTop){
                lastLeft=x0;lastTop=y0;evicted.Clear();
                foreach(var key in sectors.Keys)
                    if(key.x+SectorSide<=x0-SectorSide||key.x>=x1+SectorSide||
                       key.y+SectorSide<=y0-SectorSide||key.y>=y1+SectorSide)evicted.Add(key);
                foreach(var key in evicted){
                    sectors[key].Release();sectors.Remove(key);
                    for(int j=0;j<SectorSide;j++)for(int i=0;i<SectorSide;i++)
                        patch.Remove(new Vector2Int(key.x+i,key.y+j));
                }
            }
            seals.Clear();lastEdits=0;sitePackets++;
            for(int by=StartOf(y0);by<y1;by+=SectorSide)
            for(int bx=StartOf(x0);bx<x1;bx+=SectorSide){
                var key=new Vector2Int(bx,by);
                if(!sectors.TryGetValue(key,out var block))sectors.Add(key,block=new LiveSector());
                for(int ty=Math.Max(by,y0);ty<Math.Min(by+SectorSide,y1);ty++)
                for(int tx=Math.Max(bx,x0);tx<Math.Min(bx+SectorSide,x1);tx++){
                    string raw=site.cells[(ty-y0)*site.cols+tx-x0];
                    int slot=(ty-by)*SectorSide+tx-bx;
                    if(string.IsNullOrEmpty(raw))raw=null;
                    if(!string.Equals(block.cells[slot],raw,StringComparison.Ordinal)){
                        block.cells[slot]=raw;
                        var pos=new Vector2Int(tx,ty);
                        var info=raw?.Split('|');
                        if(info!=null&&info.Length>=16)patch[pos]=info;else patch.Remove(pos);
                        lastEdits++;
                        if(!block.dirty||tx==bx||ty==by||tx==bx+SectorSide-1||ty==by+SectorSide-1)
                            Taint(tx,ty);
                    }
                    if(raw!=null&&raw.Contains("|spirit_pillar|")){
                        var t=CellAt(tx,ty);
                        if(t!=null&&t[3]=="spirit_pillar"&&!On(t,1))seals.Add(Centre(tx,ty));
                    }
                }
            }
            workQueue.Clear();
            foreach(var block in sectors)if(block.Value.dirty)workQueue.Add(block.Key);
            // Pop nearest first. Keep the old renderer alive until its replacement is complete.
            int Cost(Vector2Int k){
                int a=k.x*2+SectorSide-x0-x1,b=k.y*2+SectorSide-y0-y1;
                return a*a+b*b;
            }
            workQueue.Sort((a,b)=>Cost(b).CompareTo(Cost(a)));
            RebuildLinks();
            sectorPeak=Math.Max(sectorPeak,sectors.Count);
        }
        void DrainSectors(bool initial=false)
        {
            if(workQueue.Count==0)return;
            double at=NowMS;
            do{
                int i=workQueue.Count-1;
                var key=workQueue[i];workQueue.RemoveAt(i);
                var block=sectors[key];
                BuildSector(key,block);
                block.dirty=false;
                builtSectors++;
            }while(workQueue.Count>0&&NowMS-at<(initial?6.0:2.0));
            if(!initial){
                double ms=NowMS-at;worstSector=Math.Max(worstSector,ms);
                if(sampling)sectorMS.Add(ms);
            }
        }
        void BuildSector(Vector2Int key,LiveSector block)
        {
            block.Release();
            foreach(var layer in surfaces.Values)layer.Clear();
            forest.Clear();turning.Clear();roofBuffer.Clear();
            scenery=new GameObject("Tiles "+key.x+", "+key.y).transform;
            scenery.SetParent(sceneRoot,false);block.root=scenery;
            var solid=Layer("solid");var lit=Layer("lamp");
            var turf=Layer("meadow");var decks=roofBuffer;bool raised=false;
            for(int ty=key.y;ty<key.y+SectorSide;ty++)
            for(int tx=key.x;tx<key.x+SectorSide;tx++){
                var c=CellAt(tx,ty);
                if(c==null)continue;
                var p=Centre(tx,ty);
                float x=p.x,z=p.z;
                int seed=Atlas.Hash(tx,ty,287);
                string land=c[0],res=c[2],b=c[3];
                bool water=land=="water",rock=res=="mountain_rock",path=land=="stone_floor"||land=="siege_stone",ground=On(c,2)||c[5]!="";
                int hue=land=="tundra"?0x91b2ad:land=="courtyard"?0x8f9c7e:land=="glassed_crater"?0x472a53:rock?0x515465:0;
                void Flat(Surface s,float h,int ink){
                    s.Face(new Vector3(x-.5f,h,z-.5f),new Vector3(x-.5f,h,z+.5f),new Vector3(x+.5f,h,z+.5f),new Vector3(x+.5f,h,z-.5f),Ink(ink));
                }
                if(water)Flat(Layer("water_"+seed%4),0,0xffffff);
                else if(ground)Flat(Layer("tilled_wet"),0,0xffffff);
                else if(path)Flat(Layer("path"),0,0xffffff);
                else if(hue!=0){
                    Flat(solid,0,hue+(seed%6)*0x010101);
                    for(int j=0;j<3;j++){
                        int t=Atlas.Hash(tx,ty,j);
                        solid.Box(x-.41f+(t%78)*.01f,z-.37f+((t/99)%74)*.01f,0,.041f+.017f*j,.041f,.009f,hue+0x0b0b0b);
                    }
                }else Glade(turf,tx,ty,seed,b==""&&res==""&&!On(c,4),IsDune(land));
                if(On(c,4))Flat(Layer("bridge"),.024f,0xffffff);
                if(rock)Outcrop(solid,x,z,.61f+.047f*(seed%14),seed,false);
                else if(res.Contains("pine")||res=="tree"||res=="oak"||res=="bamboo"||res.Contains("tree")||res.Contains("blossom")){
                    int kind=res.Contains("pine")?1:res=="bamboo"?3:res=="oak"?0:2;
                    Orchard(ty*site.cols+tx,kind,p,c[12]!=""?1.22f:kind==3?2.09f+seed%7*.088f:2.26f+seed%16*.057f,seed);
                }else if(res.Contains("ore")||res.Contains("stone")||res.Contains("crystal")){
                    Outcrop(solid,x,z,.32f,seed,true);Crystal(p+Vector3.up*.24f,seed);
                }else if(res!="")Herbs(p,res,seed);
                if(c[5]!="")Planting(p,c[5],seed);
                if(land=="spirit_rift"||c[10]!="")RuneStone(solid,lit,p);
                bool atelier=c[9]!=""&&(c[15]=="alchemy"||c[15]=="industry");
                if(!On(c,1)&&(b=="stone_floor"||atelier&&b!=""))
                    ShopFloor(tx,ty,c[15]=="industry",b!="stone_floor",seed);
                if(c[12]!=""){
                    raised=true;
                    bool steel=c[12]=="metal";
                    if(On(c,48))FullWall(decks,tx,ty,steel,On(c,32));
                    if(steel)MillRoof(decks,tx,ty,c);
                    else GlazedRoof(decks,tx,ty);
                }
                if(b!="")BuildLive(p,c,solid,lit);
            }
            foreach(var kv in surfaces){
                if(kv.Value.Empty)continue;
                var mesh=kv.Value.Bake();block.meshes.Add(mesh);Draw(scenery,kv.Key,mesh);
            }
            if(raised){
                var roof=decks.Bake();block.meshes.Add(roof);
                block.roof=Draw(scenery,"slate",roof).transform;
                block.roof.gameObject.SetActive(!openRoof);
            }
            block.grove.AddRange(forest);block.movers.AddRange(turning);
            forest.Clear();turning.Clear();
        }
        void RebuildLinks()
        {
            wireBuffer.Clear();var lit=wireBuffer;
            if(seals.Count>=3){
                var center=Vector3.zero;foreach(var s in seals)center+=s;center/=seals.Count;
                seals.Sort((l,r)=>Mathf.Atan2(l.z-center.z,l.x-center.x).CompareTo(Mathf.Atan2(r.z-center.z,r.x-center.x)));
                for(int j=0;j<seals.Count;j++){
                    var a=seals[j]+Vector3.up*.041f;var b=seals[(j+1)%seals.Count]+Vector3.up*.041f;
                    if((a-b).sqrMagnitude>94)continue;
                    var d=Vector3.Cross((a-b).normalized,Vector3.up)*.014f;
                    lit.Face(a+d,b+d,b-d,a-d,Ink(0x438980));
                }
            }
            if(wires!=null)Destroy(wires.gameObject);
            if(wireMesh!=null)Destroy(wireMesh);
            if(!lit.Empty){
                wireMesh=lit.Bake();
                wires=Draw(sceneRoot,"lamp",wireMesh);
            }
        }
        void BuildLive(Vector3 p,string[] tile,Surface s,Surface l)
        {
            string b=tile[3];
            int tx=Mathf.FloorToInt(p.x),ty=Mathf.FloorToInt(-p.z);
            float x=p.x,z=p.z;
            bool draft=On(tile,1);
            void Box(float dx,float dz,float y,float w,float d,float h,int c,bool emit=false)=>(emit?l:s).Box(x+dx,z+dz,y,w,d,h,c);
            Transform Model(string key,Action<Surface> make,float h=.05f,bool glow=false){
                var t=Draw(scenery,glow?"lamp":"solid",Carve("world."+key,make)).transform;
                t.position=p+Vector3.up*h;t.name=tile[6];return t;
            }
            if(draft){
                Box(0,0,.008f,.968f,.968f,.064f,0x415873);
                foreach(int k in new[]{-1,1}){
                    Box(.444f*k,0,.072f,.041f,.94f,.033f,0x73e8ff,true);
                    Box(0,k*.439f,.072f,.94f,.041f,.033f,0xa6f2fe,true);
                }
                return;
            }
            if(WorkshopPiece(tx,ty,b,tile))return;
            bool fence=b.Contains("fence");
            if(fence||On(tile,16|32)||b.EndsWith("_wall")||b=="auto_door"){
                bool edge(int xx,int yy){
                    var n=CellAt(xx,yy);return n!=null&&(On(n,48)||n[3].EndsWith("_wall")||n[3].Contains("fence")||n[3]=="auto_door");
                }
                bool ns=edge(tx,ty+1)||edge(tx,ty-1),ew=edge(tx-1,ty)||edge(tx+1,ty);
                bool door=b=="auto_door"||On(tile,32);
                bool steel=tile[15]=="industry";
                float h=fence?.51f:1.06f;
                void Side(bool vert){
                    bool lo=vert?edge(tx,ty+1):edge(tx-1,ty),hi=vert?edge(tx,ty-1):edge(tx+1,ty);
                    void B(float d,float y,float span,float depth,float a,int ink,bool bright=false){
                        if(ns&&ew&&!fence&&!door&&lo!=hi){
                            float start=Mathf.Max(d-span*.5f,lo?-.5f:-.188f);
                            float end=Mathf.Min(d+span*.5f,hi?.5f:.188f);
                            if(end<=start)return;
                            d=(start+end)*.5f;span=end-start;
                            if(vert)y+=.003f;
                        }
                        Box(vert?0:d,vert?d:0,y,vert?depth:span,vert?span:depth,a,ink,bright);
                    }
                    if(fence){
                        B(0,.173f,1,.096f,.113f,0x805034);B(0,.38f,1,.115f,.123f,0xa46b43);
                        B(-.39f,0,.158f,.158f,.576f,0x835035);return;
                    }
                    if(steel){
                        if(!door){
                            B(0,.004f,1,.512f,1.11f,0x384457);
                            B(0,.178f,.938f,.558f,.838f,0x8295a7);
                            B(0,.673f,.931f,.574f,.068f,0x4a6677);
                        }else{
                            B(0,.005f,1,.815f,.075f,0x8295a7);
                            for(int k=0;k<8;k++)B(.12f*(k-3.5f),.082f,.121f,.179f,.084f,k%2==0?0xf1b441:0x242b3b);
                        }
                        foreach(int k in new[]{-1,1})B(k*.43f,.016f,.137f,.609f,1.245f,0x475463);
                        B(0,1.09f,1,.614f,.178f,0xadbcc3);
                        B(0,1.259f,.939f,.363f,.061f,0x344959);
                        B(0,1.327f,door?.56f:.81f,.135f,.018f,door?0x7ff4eb:0x82979e,door);
                        return;
                    }
                    if(!door){
                        B(0,.005f,1,.418f,h,0x454052);
                        for(int k=0;k<4;k++)B(0,.04f+k*.238f,.976f,.457f,.208f,b=="stone_wall"?0x717a84:0x795243);
                    }else{
                        B(0,0,.95f,.68f,.072f,0x8e7355);
                        B(0,1.154f,.68f,.232f,.09f,0x4adfb7,true);
                    }
                    if(door){
                        foreach(int k in new[]{-1,1}){
                            B(k*.446f,.744f,.164f,.702f,.28f,0xfb8037,true);
                            B(k*.446f,1.023f,.18f,.723f,.055f,0x9e4e22);
                        }
                    }
                    B(0,h+.02f,1,.5f,.084f,0xb77f49);B(0,h+.093f,1,.546f,.139f,0x284355);
                    B(0,h+.226f,1,.167f,.077f,0x4a767b);
                    if(door||!ns||!ew)foreach(int k in new[]{-1,1})B(.427f*k,0,.129f,.531f,1.14f,door?0x994327:0x394752);
                }
                if(ew||!ns)Side(false);if(ns)Side(true);return;
            }
            if(b=="stone_floor")return;
            if(b=="med_bed"||b=="prison_bed"||b=="bed"){
                Box(0,0,0,.73f,.96f,.215f,0x794733);
                Box(0,0,.212f,.652f,.89f,.113f,b=="med_bed"?0x419c85:0xba6742);
                Box(0,.262f,.325f,.53f,.244f,.097f,0xffedbf);
                Box(0,.455f,.228f,.77f,.073f,.286f,0x7f442b);return;
            }
            if(b=="artisan_press"){PressAt(p);return;}
            if(b=="spirit_sluice"||b=="sprinkler_quality"){Millstone(p);return;}
            if(b=="spirit_pillar"){Pillar(p);return;}
            if(b=="spirit_reactor"||b=="resonance_furnace"||b=="furnace"){
                Kiln(p,b=="spirit_reactor");return;
            }
            if(b=="memorial_stele"){
                Box(0,0,0,.831f,.661f,.136f,0x454150);Box(0,0,.126f,.51f,.302f,.882f,0x69747e);
                Box(0,0,.97f,.452f,.284f,.119f,0x848684);for(int j=0;j<4;j++)Box(0,-.158f,.37f+.12f*j,.075f,.02f,.071f,0xeac674);return;
            }
            Block model=b switch{
                "alchemy_stove" or "alchemy_hall"=>Block.Crucible,"artisan_keg" or "ferment_barrel"=>Block.Keg,
                "shipping_bin" or "tomb_chest" or "storage_chest"=>Block.Store,"feed_trough"=>Block.Basket,
                "assembler"=>Block.Assembler,"artisan_press" or "seed_extractor" or "drying_rack"=>Block.ToolRack,
                "wind_gen"=>Block.Wind,"campfire" or "spirit_lamp"=>Block.Lamp,"tesla_turret" or "arrow_turret"=>Block.Tower,
                "sprinkler_quality" or "spirit_sluice"=>Block.Motor,"bee_house"=>Block.Cabinet,
                "farm"=>Block.Farm,"array_pillar" or "spirit_arena"=>Block.Altar,_=>Block.Table
            };
            int w=Math.Max(1,Number(tile[7])),d=Math.Max(1,Number(tile[8]));
            var furniture=Model("equipment."+model,r=>Fitting(r,model),.068f);
            furniture.position+=new Vector3((w-1)*.5f,0,(1-d)*.5f);
            furniture.localScale=new Vector3(w,Mathf.Min(1.38f,(d+w)*.5f),d);
            if(model==Block.Assembler){
                var arm=Model("arm",r=>{r.Box(0,0,0,.194f,.183f,.475f,Safety);r.Box(.15f,0,.439f,.443f,.157f,.15f,Enamel);r.Box(.312f,0,.17f,.132f,.162f,.311f,Steel);},.652f);
                arm.position+=new Vector3(-.278f,0,.21f);
                if(On(tile,64))turning.Add((arm,3));
            }
            if(model==Block.Crucible||model==Block.Lamp){
                var pos=furniture.position+Vector3.up*.763f;
                PointLight(scenery,pos,new Color(1,.45f,.16f),2.66f);
                if(model==Block.Crucible&&On(tile,64))Box(0,0,.174f,.42f,.381f,.168f,0xff9140,true);
            }
        }
        void HeroArms(Miniature f)
        {
            if(weapon!=null&&equipment==live.weapon)return;
            if(weapon!=null)Destroy(weapon.gameObject);
            equipment=live.weapon;
            var mesh=Carve("weapon."+(equipment=="fire_dragon_nest"?"dragon":"blade"),s=>{
                if(equipment=="fire_dragon_nest"){
                    s.Box(0,-3,-2,5,7,4,0x852f29);
                    for(int i=-1;i<=1;i+=2)s.Box(0,-3+2.74f*i,-2.4f,5.4f,.71f,4.8f,0xe8ad4d);
                    for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){
                        s.Box(j*1.48f,-6.81f,k*1.37f-.482f,1.3f,1.42f,1.23f,0xb4793e);
                        s.Box(j*1.48f,-7.54f,k*1.37f-.342f,.81f,.13f,.78f,0x382d3b);
                    }
                }else{
                    s.Box(0,-1,-.66f,1.21f,5,1.35f,0x62282f);s.Box(0,-3,-.941f,4.1f,.944f,2.14f,0xe6bf5d);
                    s.Box(0,-8.63f,-.476f,1.32f,11,.945f,0xb6e2ec);
                }
            });
            weapon=Draw(f.body,"solid",mesh).transform;
            weapon.localPosition=new Vector3(4,7,-3);
            lantern=lantern??PointLight(sceneRoot,f.root.position, new Color(1,.85f,.515f),4.95f);
            if(attackTrace==null)attackTrace=Draw(sceneRoot,"lamp",Carve("fireTrace",s=>{
                for(int n=-1;n<=1;n++)for(int j=0;j<5;j++)s.Box(n*j*.063f,-.16f*j,0,.064f,.126f,.042f,j%2==0?0xffdf82:0xf55d2f);
            })).transform;
        }
        void Thing(Wanderer a,Vector3 pt)
        {
            if(!things.TryGetValue(a.id,out var tr)){
                string name=a.kind==6?"shot":a.kind==4?"ram":"beast";
                var mesh=Carve("roam."+name,s=>{
                    if(name=="shot"){s.Box(0,0,0,.103f,.144f,.086f,0xffad56);return;}
                    if(name=="ram"){
                        s.Box(0,0,.163f,1.013f,1.24f,.272f,0x82462c);s.Box(0,-.202f,.45f,.398f,1.732f,.323f,0x603624);
                        s.Box(0,-1,.413f,.484f,.384f,.427f,0x858f9b);
                        foreach(int d in new[]{-1,1})foreach(int k in new[]{-1,1})s.Box(.49f*d,.412f*k,.024f,.173f,.456f,.466f,0x39363b);
                        return;
                    }
                    Horned(s);
                });
                things[a.id]=tr=Draw(sceneRoot,a.kind==6?"lamp":"solid",mesh).transform;tr.position=pt;
            }
            tr.position=Vector3.Lerp(tr.position,pt+Vector3.up*(a.kind==6?.76f:0),a.kind==6?1:Mathf.Clamp01(Time.unscaledDeltaTime*15));
            tr.rotation=Quaternion.Euler(0,-90-a.dir*Mathf.Rad2Deg,0);
        }
        void RefreshOriginal()
        {
            liveUnits.Clear();
            float delta=Time.unscaledDeltaTime;
            float sunFactor=Mathf.SmoothStep(0,1,Mathf.Clamp01(.51f+.75f*Mathf.Cos((live.time-12)*.262f)));
            sun.transform.rotation=Quaternion.Euler(42+sunFactor*17,139,0);
            sun.intensity=.57f+.188f*sunFactor;sun.shadowStrength=.62f;sun.color=Color.Lerp(new Color(.525f,.667f,1),new Color(1,.93f,.829f),sunFactor);
            RenderSettings.ambientSkyColor=Color.Lerp(new Color(.43f,.51f,.735f),new Color(.49f,.54f,.63f),sunFactor);
            RenderSettings.ambientEquatorColor=Color.Lerp(new Color(.34f,.425f,.521f),new Color(.48f,.445f,.426f),sunFactor);
            RenderSettings.ambientGroundColor=new Color(.26f,.214f,.27f);
            RenderSettings.fogColor=Color.Lerp(new Color(.071f,.136f,.202f),new Color(.688f,.806f,.875f),sunFactor);
            RenderSettings.fogDensity=Mathf.Lerp(.032f,.005f,Mathf.InverseLerp(20,48,pitch));
            heavens.SetFloat("_Night",1-sunFactor);heavens.SetFloat("_Day",sunFactor);heavens.SetFloat("_Hour",live.time/24);
            foreach(var block in sectors.Values)if(block.roof!=null&&block.roof.gameObject.activeSelf==openRoof)block.roof.gameObject.SetActive(!openRoof);
            if(!live.paused)liveTime+=live.speed*delta;
            foreach(var group in sectors.Values)foreach(var m in group.movers)m.t.localRotation=Quaternion.Euler(m.style==1?38:0,m.style==3?Mathf.Sin(liveTime*4)*41:liveTime*27,m.style==1?42:0);
            shotFlash=Mathf.Max(0,shotFlash-delta);
            foreach(var a in live.a){
                liveUnits.Add(a.id);
                var at=FromWorld(a.x,a.y,a.fly?1.7f:.055f);
                if(a.kind==2||a.kind==4||a.kind==6){Thing(a,at);continue;}
                if(!figures.TryGetValue(a.id,out var f)){
                    int id=a.kind==0?3:a.kind==3?6:a.kind==5?8:a.look;
                    f=figures[a.id]=a.kind==0?SectLeader(at):MakeFigure(id,at,.046f);f.root.name=a.name;
                }
                var diff=at-f.root.position;
                bool moving=diff.sqrMagnitude>.008f;
                f.root.position=diff.sqrMagnitude>12?at:Vector3.Lerp(f.root.position,at,1-Mathf.Exp(-delta*23));
                float angle=moving?Mathf.Atan2(-diff.x,-diff.z)*Mathf.Rad2Deg:-90-a.dir*Mathf.Rad2Deg;
                f.facing=Mathf.MoveTowardsAngle(f.facing,angle,delta*770);
                f.root.rotation=Quaternion.Euler(0,f.facing,a.dead?85:0);
                float t=liveTime*14+a.look;
                float swing=moving?Mathf.Sin(t):0;
                f.body.localPosition=Vector3.up*(Mathf.Abs(swing)*.71f+Mathf.Sin(t*.26f)*.133f);
                f.bootL.localRotation=Quaternion.Euler(32*swing,0,0);f.bootR.localRotation=Quaternion.Euler(-32*swing,0,0);
                f.left.localRotation=Quaternion.Euler(23*swing,0,-6);f.right.localRotation=Quaternion.Euler(a.busy?51:-22*swing,0,6);
                if(a.kind==0){
                    HeroArms(f);
                    weapon.localRotation=Quaternion.Euler(shotFlash>0?4:16,shotFlash>0?0:30,12);
                    lantern.transform.position=f.root.position+Vector3.up*1.45f;
                    lantern.intensity=shotFlash>0?4.6f:2.48f-sunFactor*1.85f;
                    attackTrace.gameObject.SetActive(shotFlash>0);
                    if(shotFlash>0){
                        Vector3 line=FromWorld(live.aimX,live.aimY,.56f)-at;line.y=0;
                        attackTrace.position=at+line.normalized*(.57f+(.35f-shotFlash)*4)+Vector3.up*.46f;
                        if(line.sqrMagnitude>.002f)attackTrace.rotation=Quaternion.LookRotation(-line);
                    }
                }
            }
            vanished.Clear();
            foreach(var f in figures)if(!liveUnits.Contains(f.Key))vanished.Add(f.Key);
            foreach(string key in vanished){Destroy(figures[key].root.gameObject);figures.Remove(key);}
            vanished.Clear();
            foreach(var f in things)if(!liveUnits.Contains(f.Key))vanished.Add(f.Key);
            foreach(string key in vanished){Destroy(things[key].gameObject);things.Remove(key);}
            var avatar=FromWorld(live.a[0].x,live.a[0].y,.69f);
            foreach(var group in sectors.Values)foreach(var row in group.grove){
                var v=row.renderer.transform.position-avatar;
                var side=Vector3.Dot(v,eye.transform.right);
                float z=Vector3.Dot(v,eye.transform.forward);
                row.renderer.enabled=freeCamera||Mathf.Abs(side)>.84f||z< -3.3f||z>.35f;
            }
            AimOriginal();
        }
    }
}
