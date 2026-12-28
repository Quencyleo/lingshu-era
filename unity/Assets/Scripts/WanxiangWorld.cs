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
        void RebuildSite()
        {
            if(scenery!=null)Destroy(scenery.gameObject);
            foreach(var mesh in transientMeshes)Destroy(mesh);
            transientMeshes.Clear();surfaces.Clear();patch.Clear();forest.Clear();turning.Clear();seals.Clear();
            scenery=new GameObject("Surface / "+site.ox+", "+site.oy).transform;
            scenery.SetParent(sceneRoot,false);
            for(int i=0;i<site.cells.Length;i++){
                if(string.IsNullOrEmpty(site.cells[i]))continue;
                var info=site.cells[i].Split('|');
                if(info.Length>=16)patch.Add(new Vector2Int(site.ox+i%site.cols,site.oy+i/site.cols),info);
            }
            var solid=Layer("solid");var lit=Layer("lamp");
            var decks=new Surface(); bool raised=false;
            foreach(var item in patch){
                int tx=item.Key.x,ty=item.Key.y;
                var c=item.Value;
                var p=Centre(tx,ty);
                float x=p.x,z=p.z;
                int seed=Atlas.Hash(tx,ty,287),q=seed%grasses.Length;
                string land=c[0],biome=c[1],res=c[2],b=c[3];
                bool water=land=="water",rock=res=="mountain_rock",path=land=="stone_floor"||land=="siege_stone",ground=On(c,2)||c[5]!="";
                int hue=land=="beach_sand"||land=="desert_sand"?0xe4bc74:land=="tundra"?0x91b2ad:land=="courtyard"?0x8f9c7e:land=="glassed_crater"?0x472a53:rock?0x515465:land=="mountain"?0x657165:0;
                void Flat(Surface s,float h,int ink){
                    s.Face(new Vector3(x-.5f,h,z-.5f),new Vector3(x-.5f,h,z+.5f),new Vector3(x+.5f,h,z+.5f),new Vector3(x+.5f,h,z-.5f),Ink(ink));
                }
                if(water)Flat(Layer("water_"+seed%4),-.024f,0xffffff);
                else if(ground)Flat(Layer("tilled_wet"),0,0xffffff);
                else if(path)Flat(Layer("path"),0,0xffffff);
                else if(hue!=0){
                    Flat(solid,0,hue+(seed%6)*0x010101);
                    for(int j=0;j<3;j++){
                        int t=Atlas.Hash(tx,ty,j);
                        solid.Box(x-.41f+(t%78)*.01f,z-.37f+((t/99)%74)*.01f,0,.041f+.017f*j,.041f,.009f,hue+0x0b0b0b);
                    }
                }else Flat(Layer("grass_"+grasses[q]),0,biome=="bamboo"?0xc7eada:0xffffff);
                if(On(c,4))Flat(Layer("bridge"),.024f,0xffffff);
                if(rock)Outcrop(solid,x,z,.61f+.047f*(seed%14),seed,false);
                else if(res=="pine"||res=="tree"||res=="oak"||res=="bamboo"||res.Contains("tree")||res.Contains("blossom")){
                    int kind=res=="pine"?1:res=="bamboo"?3:res=="oak"?0:2;
                    Tree(ty*site.cols+tx,kind,p,c[12]!=""?1.22f:kind==3?2.15f:2.22f+seed%16*.058f,seed);
                }else if(res.Contains("mushroom")||res.Contains("shroom")){
                    float v=res.Contains("giant")?1.35f:.62f;
                    for(int j=0;j<3;j++){
                        float d=j==0?v:v*.6f,u=x+j*.24f-.16f,w=z-(j==1?.23f:0);
                        solid.Box(u,w,0,.109f,.109f,.33f*d,0xfce2ba);
                        solid.Box(u,w,.286f*d,.42f*d,.43f*d,.177f*d,0xad3837);
                        solid.Box(u,w,.46f*d,.28f*d,.28f*d,.064f*d,0xfb7954);
                        lit.Box(u+.075f*d,w,.52f*d,.073f*d,.079f*d,.025f,0xffcf7d);
                    }
                }else if(res.Contains("ore")||res.Contains("stone")||res.Contains("crystal")){
                    Outcrop(solid,x,z,.32f,seed,true);Crystal(p+Vector3.up*.24f,seed);
                }else if(res=="berry_bush"){
                    for(int j=-1;j<=1;j++){
                        solid.Box(x+j*.204f,z,.014f,.361f,.45f,.3f+.12f*(1-j*j),0x325f3b);
                        for(int k=-1;k<=1;k+=2)solid.Box(x+j*.218f,z+.098f*k,.276f+.12f*(1-j*j),.109f,.097f,.105f,0xec5259);
                    }
                }else if(res!="")Sprig(p,seed,.78f);
                if(c[5]!=""){
                    for(int h=-1;h<=1;h++)for(int j=-1;j<=1;j++){
                        float a=x+.234f*h,e=z+.232f*j,v=.145f+(Atlas.Hash(tx+h,ty+j,seed)%14)*.017f;
                        solid.Box(a,e,0,.047f,.046f,v,0x789840);
                        solid.Box(a+.047f,e,v*.57f,.14f,.056f,.076f,0x97b345);
                        solid.Box(a-.05f,e,v,.124f,.072f,.099f,c[5]=="rice"?0xffc454:0xe37058);
                    }
                }
                if(land=="spirit_rift"||c[10]!="")Portal(solid,lit,p);
                if(c[15]!=""&&c[9]!=""&&b!=""&&b!="stone_floor"&&!On(c,1)){
                    // Finished furniture has a plinth; it does not grant a floor speed buff.
                    solid.Box(x,z,.003f,.99f,.99f,.047f,c[15]=="industry"?0x445668:0x755643);
                    solid.Box(x,z,.045f,.914f,.914f,.028f,c[15]=="industry"?0x728792:0xad8562);
                }
                if(c[11]!=""){
                    bool metal=c[11]=="plate";
                    solid.Box(x,z,.003f,1,1,.037f,metal?0x283541:0x51464b);
                    solid.Box(x,z,.04f,.965f,.968f,.027f,metal?0x91a6b4:0xb8aa90);
                    if(metal){
                        solid.Box(x,z,.067f,.854f,.862f,.008f,0x718899);
                        for(int j=-1;j<=1;j+=2)for(int k=-1;k<=1;k+=2)
                            solid.Box(x+.385f*j,z+.385f*k,.076f,.045f,.045f,.012f,0x273e51);
                        bool beside(int ax,int ay)=>CellAt(ax,ay)?[3]=="assembler";
                        if(beside(tx,ty+1)||beside(tx,ty-1)||beside(tx-1,ty)||beside(tx+1,ty)){
                            float ax=beside(tx+1,ty)?.407f:beside(tx-1,ty)?-.407f:0;
                            float az=beside(tx,ty-1)?.407f:beside(tx,ty+1)?-.407f:0;
                            for(int k=0;k<8;k++)solid.Box(x+ax+(ax==0?.12f*(k-3.5f):0),z+az+(az==0?.12f*(k-3.5f):0),.085f,.119f,.119f,.011f,k%2==0?0xecab43:0x283041);
                        }
                    }else{
                        for(int j=-1;j<=1;j+=2){
                            solid.Box(x+.406f*j,z+.41f*j,.066f,.143f,.054f,.008f,0xe8c589);
                            solid.Box(x+.45f*j,z+.356f*j,.066f,.054f,.153f,.008f,0xe8c589);
                        }
                        solid.Box(x,z,.067f,.952f,.019f,.007f,0x7b766d);
                    }
                }
                if(c[12]!=""){
                    raised=true;
                    bool steel=c[12]=="metal";
                    int ridge=Number(c[14]);
                    float h=steel?1.68f:1.68f+ridge*.165f;
                    decks.Box(x,z,1.36f,1,1,h-1.36f,steel?0x25394d:0x173848);
                    if(steel){
                        decks.Box(x,z,h,.968f,.963f,.07f,0x8296a4);
                        decks.Box(x,z,h+.07f,.87f,.86f,.026f,0x526b7f);
                        if(b=="assembler"||b.Contains("furnace")){
                            for(int k=-3;k<=3;k++)decks.Box(x,z+k*.103f,h+.103f,.78f,.063f,.046f,0xbfcacf);
                        }else decks.Box(x,z,h+.09f,.86f,.837f,.024f,0x91a7b4);
                        if(On(c,48)){
                            bool vertical=CellAt(tx,ty+1)?[15]=="industry"&&CellAt(tx,ty+1)?[3]=="brick_wall";
                            decks.Box(x,z,h+.112f,vertical?.11f:.73f,vertical?.73f:.11f,.047f,0x384553);
                            foreach(int k in new[]{-1,1})decks.Box(x+(vertical?0:k*.268f),z+(vertical?k*.268f:0),h+.16f,.073f,.073f,.025f,0xe6c173);
                        }else if(b=="stone_floor"&&ridge==1){
                            decks.Box(x,z,h+.117f,.894f,.568f,.056f,0x273a4e);
                            for(int k=-1;k<=1;k++)decks.Box(x+k*.27f,z,h+.169f,.235f,.46f,.033f,0x477ea0);
                        }
                    }else{
                        decks.Box(x,z,h,1,1,.076f,0x205064);
                        for(int a=-3;a<=3;a++)decks.Box(x+a*.143f,z,h+.071f,.055f,1,.062f,0x3e7681);
                        if(ridge==0){
                            int dir=CellAt(tx,ty+1)?[12]=="tile"?1:-1;
                            decks.Box(x,z+dir*.48f,h-.071f,1,.086f,.091f,0xd09851);
                            decks.Box(x,z+dir*.507f,h+.044f,1,.102f,.061f,0x45808a);
                        }
                        if(ridge>0&&Number(CellAt(tx,ty+1)?[14])<ridge&&Number(CellAt(tx,ty-1)?[14])<=ridge){
                            decks.Box(x,z,h+.125f,1,.231f,.138f,0x183547);
                            decks.Box(x,z,h+.263f,1,.162f,.06f,0x599697);
                            foreach(int k in new[]{-1,1})if(CellAt(tx+k,ty)?[12]!="tile"){
                                for(int j=0;j<4;j++)decks.Box(x+k*(.274f+j*.084f),z,h+.289f+j*j*.021f,.105f,.193f,.104f,0xc28c4c);
                                decks.Box(x+k*.515f,z,h+.584f,.115f,.126f,.084f,0xf4ce80);
                            }
                        }
                    }
                }
                if(b!="")BuildLive(p,c,solid,lit);
            }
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
            foreach(var kv in surfaces){
                var m=kv.Value.Bake();transientMeshes.Add(m);Draw(scenery,kv.Key,m);
            }
            surfaces.Clear();
            ceiling=null;
            if(raised){var roof=decks.Bake();transientMeshes.Add(roof);ceiling=Draw(scenery,"solid",roof).transform;}
            Debug.Log($"[Wanxiang] mapped {patch.Count} live tiles, grove={forest.Count}, pillars={seals.Count}");
        }
        static void Portal(Surface s,Surface l,Vector3 p)
        {
            s.Box(p.x,p.z,.01f,1.42f,1.42f,.145f,0x28213c);
            for(int i=0;i<18;i++){
                float a=i*.349f;
                l.Box(p.x+Mathf.Sin(a)*.68f,p.z+.68f*Mathf.Cos(a),.173f,.18f,.157f,.041f,i%3==0?0xffcc6f:0x854dc4);
            }
            l.Box(p.x,p.z,.18f,.32f,.32f,.076f,0x70ffea);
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
            if(b=="spirit_pillar"){
                seals.Add(p);
                Box(0,0,0,.78f,.78f,.126f,0x4e546a);Box(0,0,.122f,.626f,.621f,.11f,0xb69c68);
                Box(0,0,.232f,.434f,.41f,.648f,0x396671);Box(0,0,.87f,.658f,.664f,.082f,0xd39342);
                Box(0,0,.946f,.521f,.546f,.078f,0x325367);
                for(int i=0;i<4;i++)Box(0,-.222f,.305f+i*.131f,.092f+i*.024f,.031f,.07f,0xf8ca74,true);
                var gem=Model("pillar-jade",r=>r.Box(0,0,-.122f,.242f,.241f,.244f,0x5ce6d7),1.312f,true);
                turning.Add((gem,1));return;
            }
            if(b=="spirit_reactor"||b=="resonance_furnace"||b=="furnace"){
                bool reactor=b=="spirit_reactor";
                Box(0,0,0,.924f,.932f,.173f,0x2c3648);Box(0,0,.17f,.791f,.795f,.143f,0xc0a46a);
                Box(0,0,.3f,.711f,.737f,.59f,0x243945);
                for(int j=0;j<4;j++){
                    float dx=j%2==0?.36f:-.36f,dz=j<2?.363f:-.363f;
                    Box(dx,dz,.18f,.146f,.13f,.906f,0x97acb4);
                    Box(dx,dz,1.05f,.166f,.166f,.079f,0xf8b03e);
                }
                Box(0,0,.942f,.831f,.805f,.101f,0x904931);
                Box(0,-.372f,.435f,.415f,.066f,.25f,reactor?0x4dbfc7:0xec6826,true);
                Box(0,0,1.03f,.595f,.593f,.155f,0x313e51);
                var core=Model("reactor/"+b,r=>{
                    for(int j=0;j<10;j++)r.Box(Mathf.Sin(j*.62832f)*.27f,Mathf.Cos(j*.62832f)*.27f,0,.109f,.108f,.151f,j%2==0?0x4f8091:0xcfa05a);
                    r.Box(0,0,.008f,.331f,.342f,.25f,reactor?0x5dfbe3:0xff9d43);
                },1.18f,true);turning.Add((core,2));
                PointLight(scenery,p+Vector3.up*1.56f,reactor?new Color(.26f,1,.82f):new Color(1,.42f,.18f),2.9f);return;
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
                    s.Box(0,0,.19f,.51f,.713f,.426f,0x3b6f73);s.Box(0,-.383f,.362f,.441f,.392f,.422f,0x6da394);
                    foreach(int d in new[]{-1,1}){
                        foreach(int k in new[]{-1,1})s.Box(.166f*d,.259f*k,0,.114f,.129f,.268f,0x214347);
                        s.Box(.119f*d,-.592f,.56f,.093f,.044f,.073f,0x172c38);
                        s.Box(.158f*d,-.365f,.78f,.085f,.097f,.273f,0xc99a52);
                    }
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
            sun.transform.rotation=Quaternion.Euler(41+sunFactor*20,117+live.time*6,0);
            sun.intensity=.63f+.48f*sunFactor;sun.color=Color.Lerp(new Color(.525f,.667f,1),new Color(1,.93f,.829f),sunFactor);
            RenderSettings.ambientSkyColor=Color.Lerp(new Color(.43f,.51f,.735f),new Color(.65f,.69f,.88f),sunFactor);
            RenderSettings.ambientEquatorColor=Color.Lerp(new Color(.34f,.425f,.521f),new Color(.64f,.59f,.619f),sunFactor);
            RenderSettings.ambientGroundColor=new Color(.26f,.214f,.27f);
            RenderSettings.fogColor=Color.Lerp(new Color(.071f,.136f,.202f),new Color(.688f,.806f,.875f),sunFactor);
            RenderSettings.fogDensity=Mathf.Lerp(.04f,.011f,Mathf.InverseLerp(20,48,pitch));
            heavens.SetFloat("_Night",1-sunFactor);heavens.SetFloat("_Day",sunFactor);heavens.SetFloat("_Hour",live.time/24);
            if(ceiling!=null)ceiling.gameObject.SetActive(!openRoof);
            if(!live.paused)liveTime+=live.speed*delta;
            foreach(var m in turning)m.t.localRotation=Quaternion.Euler(m.style==1?38:0,m.style==3?Mathf.Sin(liveTime*4)*41:liveTime*27,m.style==1?42:0);
            shotFlash=Mathf.Max(0,shotFlash-delta);
            foreach(var a in live.a){
                liveUnits.Add(a.id);
                var at=FromWorld(a.x,a.y,a.fly?1.7f:.055f);
                if(a.kind==2||a.kind==4||a.kind==6){Thing(a,at);continue;}
                if(!figures.TryGetValue(a.id,out var f)){
                    int id=a.kind==0?3:a.kind==3?6:a.kind==5?8:a.look;
                    f=figures[a.id]=MakeFigure(id,at,a.kind==0?.057f:.046f);f.root.name=a.name;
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
            foreach(var row in forest){
                var v=row.renderer.transform.position-avatar;
                var side=Vector3.Dot(v,eye.transform.right);
                float z=Vector3.Dot(v,eye.transform.forward);
                row.renderer.enabled=freeCamera||Mathf.Abs(side)>.84f||z< -3.3f||z>.35f;
            }
            AimOriginal();
        }
    }
}
