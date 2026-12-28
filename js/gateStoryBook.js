// 渡云关来信。旧页只取当时记录的选择。库存、可选行动和角色位置留在当前页。
import { ITEMS } from './config.js';
import { dispatchNetCommand, hasSimulationAuthority as host } from './coreRegistry.js';
import { accessibleUnits } from './coreOverhaul.js';
import { kitchenView } from './kitchen.js';
import { frontierLocations, operatingSite } from './frontierSites.js';
import { encodeAppearancePortraitKey } from './portraits.js';
import {
  HIRE_COST, LAST_LEAF, RATIONS, VOLUMES, gateVolume, lodging, near, destination,
  enlistIssue, watchReady, canReadPlans, suiAppearance,
} from './gateStory.js';

const letters=[
  '',
  '别把我的鞋也收进去。','明早，谁来叫我？','我小时候在这儿量身高。',
  '你数碗，我数人。','有个人，年年都不在。','饭还热着。',
  '别出声。雾里有脚步。','灯再低一点。','他把碗翻过来了。',
  '风是从纸背吹来的。','从有墨的那一头读。','是我划掉了那一行。',
  '活人得吃饭。','开门的人也回来了。',
];
function letter(g,i) {
  const s=g.gateStory, sect=g.sectName||'山门';
  const meal=ITEMS[s.food]?.name||'饭';
  const hearth=g.lanternStory.route==='hearth', hired=s.welcome==='join';
  const cook=s.duty==='cook', forWatch=s.road==='beacon', keep=s.vow==='names';
  const sui=['余穗','青石驿手记',encodeAppearancePortraitKey(suiAppearance())];
  const qin=['秦镇山','渡云关来信','pass_veteran'];
  const cloud=['云渺','旧纪元录音','taixu_fairy'];
  const page=([speaker,seal,face],title,scene,line,tail)=>({speaker,seal,face,title,scene,line,tail});
  switch (i) {
    case 1:return page(sui,'第八双鞋',
      (hearth?'阿满是追着饭香跑进来的。':'阿满循着三声碗响跑进了山门。')+'门口七双泥鞋一字排开。最末的姑娘蹲着，膝上还搁了一双。',
      '“这双是你的。方才看你往回走，一只脚抬得高，鞋底开了吧？我拿缝米袋的线给你绞了两道。”',
      '她把鞋搁在最干的地方。“我叫余穗，二十六，原在青石驿掌勺。你这儿缺个长工吗？”');
    case 2:return page(sui,'靠窗那一铺',
      hired?'她把那卷铺盖抱到门边，没急着解绳。':'众人说挤一挤就好。余穗把自己的铺盖铺在了廊下。',
      '“我睡得轻。你告诉我明早谁先起来，我跟着他做事。管灶也行，看田也行。”',
      '阿满把一双小鞋放在她的鞋旁边，又悄悄把两个鞋尖都转向了屋里。');
    case 3:return page(sui,cook?'灶台边的矮印':'田埂上的记号',
      (hired?'新名册上，余穗用小楷写下了自己的名字。':'天还没亮，廊下那卷铺盖已经扎好了。')+
        (cook?'她借走了最长的一柄勺。':'她拎着空种袋出门，回来时带着满鞋的泥。'),
      cook?'“老驿站的灶台只到这儿。我小时候矮，得踩着装盐的小木箱，才能瞧见锅里还有多少米。”':
        '“驿田那根木桩上，一道刀印是一场水。旁边那排浅浅的指甲印，是我和弟弟比个头留下的。”',
      '她把一册油渍斑斑的账簿塞给你。夹页里掉出一枚竹筹，正面刻了个「九」。');
    case 4:return page(sui,'八个人，九根筹',
      (s.borrowed?'借着青石驿的旧桌板，你摊开了账簿。':'你在'+(cook?'灶边':'田头')+'展开了她留下的账簿。')+'第一页画着七只碗。掌勺的那一只，阿满用炭笔补上了。',
      '“那天算上你，该是八份。可我弟弟每回出门送饭，总要多抓一根筹。后来他没回来，那一份我也一直留着。”',
      '你往后翻，每一页都多出一个小小的圆圈。旁边没有名字。');
    case 5:return page(qin,'一份给谁',
      '你把备好的'+meal+'包紧。秦镇山从腰间解下两块路牌，放在桌上。',
      '“雁回烽堡的守夜人到现在还没交班。青石驿那边，昨晚也有人来摸过空锅。要不，你挑一处，我去另一处。”',
      '阿满往包袱里塞进那根九号筹。“万一人家想回话呢？”');
    case 6:return page(qin,forWatch?'空着的岗哨':'锅底的余灰',
      forWatch?'秦镇山在碗那头叫住你。“到了烽堡，把'+meal+'挂在岗楼的木钩上。帮我看一眼，那根送饭绳还在不在？”':
        '“到了驿站，把'+meal+'放到锅边。”碗里传来扫灰的沙沙声。有人用灰画了条通往雁回烽堡的小路。',
      forWatch?'“守夜人去接一个跑不动了的人。要是绳子还在，替我瞧瞧活扣打在哪边。余家人惯用左手。”':
        '“我在北边捡到了半只草鞋。鞋底用缝米袋的线绞过两道。路上看见了另一只，记得喊我。”',
      '你把竹筹翻了个面。背后刻着一长两短，恰好与山门应声的顺序相反。');
    case 7:return page(qin,'雾里还有一个人',
      (forWatch?'送饭绳还在，左边的活扣上沾着血。':'锅底的灰还温着。雾从桥洞里涌出来。')+'秦镇山的声音压得很低，碗里能听见远处磨爪子的响动。',
      '“有人背着伤员，腾不出手举灯。你若能看住北路，我下去接。要是带着绷带，就来烽堡替我按一会儿。”',
      '旧渠的水声能盖过脚步。绕到东南的石渡泉渠，也能把两个人引出雾。');
    case 8:return page(qin,{guard:'守住北路',aid:'灯下包扎',guide:'借一段水声'}[s.help],
      {guard:'你在路口找到一面锈透的铜锣。旧烽火若还管用，就能把山道照亮。',aid:'一只手从雾里伸出来，掌心攥着一团浸透的布。',guide:'渠边的青苔上留下两排脚印。一排很深，一排一直拖着走。'}[s.help],
      {guard:'“等你把路清出来，我就背他过桥。守不住别硬撑，渠边还有路。”',aid:'“灯再低一点。绕过伤处，绳头给我，别叫他看见腿上的血。”',guide:'“沿水走。你在渠口敲一下石沿，我就知道该往哪儿拐。”'}[s.help],
      '雾里传来一声长响。稍稍停了一会儿，又是两声短的。');
    case 9:return page(qin,'这是谁的回音',
      {guard:s.fought?'妖影退了，老秦背着人踏上了石阶。':'烽堡传来哨音。借着这点空当，老秦把人背了出来。',aid:'你扎紧最后一圈绷带，伤员终于松开了攥紧的手。',guide:'那两排脚印沿着水声，一步一步，终于走到了你身边。'}[s.help],
      '“这小子一直不肯跟我回山。他说，门里有人，门外也得有人。你听听，他敲的是哪一头？”',
      '伤员用碗沿碰了碰石头。长，短，短。你想起了九号筹背面的刻痕。');
    case 10:return page(qin,'送饭的人',
      '他听懂了，终于把碗递给你。“劳驾告诉我姐，九号筹没丢。”他叫余川，已经在山外送了三年饭。',
      '“余川说，以前夜里关了门，没上名册的人就领不到饭。他一直在找那本册子。最后收过它的地方，是北麓风庄。”',
      '余川把风车的旧摇柄交给你。握柄上缠着一角纸，迎着亮处看，字全是反的。');
    case 11:return page(cloud,'倒装的纸卷',
      '风车轴里卡着一卷复写纸。三片残页从外到内，依次印着「门」「开」「请」。只有最里面一片沾着墨。',
      '“小穗，等风停了再拆。复写纸要从有墨的那头读。别照我从前教你的顺序念。”',
      '这是很年轻的云渺的声音。她身后有人一下一下地拍门。');
    case 12:return page(cloud,'空白的第九行',
      {mill:'重开的风车带动纸轴，一排字在窗前舒展开来。',research:'你依着研习图纸时用过的镜读法，复原了底稿。',paper:'你把三页纸倒过来排好。纸缝之间，还夹着一张值夜人的自白。'}[s.reading],
      '“那一年，我守门。额定八人，锅里也只够八人。我把第九行划了。天亮后才知道，来人是送米的。”',
      '“我在碗里留这段话，是怕有一天，又有人把我写过的数目当成天意。”录音到这里，才接上你最初听见的那句话。');
    case 13:return page(qin,'第一条门规',
      '你把空册带回'+sect+'。老秦要留姓名，免得走散的人寻不到亲人。余川却说，有人逃了很远，才摆脱原来的名字。',
      '“这两样，咱们替人家做不了主。你想想，摆在门口给所有人看的那一本，究竟写什么？”',
      '阿满已经磨好了墨。无论你怎么写，她都坚持在扉页添上一句。“掌勺的人也得吃。”');
    case 14:return page(qin,keep?'名字之间':'第九只碗',
      keep?'门簿第一行，余川。第二行，秦镇山。第三行只有一只沾了墨的小手印。往后整整一页，没人舍得写满。':
        '有人带来一只缺口的碗。阿满拿它盛了饭，然后在册页上添了一道短短的竖线。来人等了半晌，也没人问他的名字。',
      keep?'“过了些日子，有人循着簿上的名找到了走散的妹妹。俩人在门槛上坐到天亮，一句正经话也没说。”':
        '“那人第二天又来了，背上扛着一袋米。他说，昨天的碗搁哪儿了？我还没洗呢。”',
      (hired?'余穗落笔的那一页名册里，夹着两截缝米袋的线。':'廊下那卷铺盖早已带走了，席缝里还留着两截缝米袋的线。')+
        '阿满拿它绞紧了鞋底。今天，她头一回替大家送饭。'+
        (s.road==='beacon'?'她走的是你走过的那条北路。':'她第一站选了青石驿。'));
  }
}

const issues={
  guided:'启蒙第三章完成后可招募。也可先借宿，继续故事。',
  credits:'安家还需凑足 60 灵石币。可去灵市售货，或先借宿。',
  full:'住处已满。营造青瓦弟子居，完工后增加三铺。也可先借宿。',
  blocked:'营地周围没有通路。先清理一块能从山门走到的空地。',
  already:'余穗已有入宗记录，不能重复招募。',
  distance:'走近金色路标再试一次。',unavailable:'回到地表、恢复行动后再读信。',
  stock:'可取用的物资不足。远离仓库时，物资要装进行囊。',
  watch:'请先击退地表妖物或修好烽堡。也可以换一条路。',
  echo:'两短一长是山门传出的应声。想想竹筹背面的刻痕。',
  front:'复写纸上，最靠近墨的一页才是开头。再试一次。',
  host_only:'入宗由房主安排。你可以陪她借宿，独立完成来信。',
};
const open=(label,name,tab)=>({label,type:'menu',name,tab});
const read=label=>({label,type:'book'});
const capacity=g=>{
  const v=lodging(g);
  return v?'常住 '+v.people+' / '+v.beds+' 人':'正在等山门回报住处';
};
const available=(g,name)=>g.isUnlocked?.(name)!==false;

export function gateGoal(g) {
  const s=g.gateStory, point=destination(g), v=gateVolume(s.step);
  const far=point && !near(g,point);
  const row=(title,hint,button=read('回话'))=>({
    title,hint,button,point,quote:'“'+letters[s.step]+'”',
    heading:'卷'+v.n+' · '+v.name+' '+(s.step-v.start+1)+'/'+v.leaves.length,
  });
  const walk=(title,hint)=>row(title,hint,{label:'指路',type:'point'});
  if (s.step===8 && s.help==='guard' && !watchReady(g)) {
    const site=frontierLocations(g,point).find(t=>t.id==='beacon' && !t.done);
    const repair=site?'也可带'+site.price+'到烽堡按 ['+(g.getKeyLabelForAction?.('interact')||'F')+'] 复建。':'看信可改走水渠。';
    const hint='亲手击退一只地表妖物，到烽堡接应。'+repair;
    return far?walk('前往雁回烽堡',hint):row('清出一条路',hint,read('看守备'));
  }
  if (far) {
    if (s.step===3 && point.name==='青石驿') return s.duty==='cook'
      ? walk('找一处灶火','在营地七格内营造聚灵篝火，或去西南青石驿借灶。')
      : walk('找一块田','在营地附近选灵锄，左键翻一格地。也可去西南青石驿借田。');
    return walk('前往'+point.name,'沿金标走近'+point.name+'，再打开来信。'+(s.step===8 && s.help==='aid'?'记得随身带一份绷带。':''));
  }
  switch (s.step) {
    case 1:return row('门外来了七个人','有人想留下来做工。先听听她的打算。',read('开门'));
    case 2: {
      const reason=s.welcome==='join'?enlistIssue(g):'';
      if (reason==='full') return row(capacity(g),issues.full,open('营造','build','basic'));
      if (reason==='credits') return row('安家费 '+(g.inv?.credits||0)+' / '+HIRE_COST,issues.credits,open('去灵市','market'));
      return row('落脚与分工',issues[reason]||capacity(g)+'。'+(s.welcome==='join'?'确认差事时收取安家费。':'借宿不占常住名额。'),read('看铺位'));
    }
    case 3:return row('认一认'+point.name,'靠近后，翻开余穗交给你的旧账簿。',read('翻账簿'));
    case 4:return row('给第九个人留饭','回营选一份存粮，或进伙房安排烹饪。带走的那份会从你的库存扣除。',read('量口粮'));
    case 5:return row('一份饭，两条路','选一个去处。老秦会走另一条路。',read('接路牌'));
    case 6:return row('把饭留在'+point.name,'饭已经包好。把九号筹也放进去。',read('送饭'));
    case 7:return row('有人困在雾里','守路、包扎、绕渠接应，任选其一。',read('听雾哨'));
    case 8:
      if (s.help==='aid' && accessibleUnits(g,'bandage')<1)
        return row('缺一份绷带','回营取绷带放进行囊。也可改走东南水渠。',open('看行囊','inventory','grid'));
      return row('接应送饭人',s.help==='aid'?'用一份随身绷带替他止血。':'你已经抵达接应地点。',read('接应'));
    case 9:return row('辨认碗声','长、短、短。想想竹筹背面的刻痕。',read('听回音'));
    case 10:return row('查风车的旧纸轴','读摇柄上的倒字，不必先复建。',read('拆纸卷'));
    case 11:return row('复原底稿','找出有墨的那一头，或借助风车、已研习的技术。',read('读底稿'));
    case 12:return row('听完那段留音','最后一行为什么是空的？',read('听留音'));
    case 13:return row('把第一条门规写下来','门外的那本册子，记下谁的事？',read('落笔'));
    default:return row('渡云关 · 卷终','翻阅旧信，或看看今日山门的住处与口粮。',read('翻旧信'));
  }
}

const panels={
  build:['build','basic','去营造'], roster:['colony','work','分工统筹'], kitchen:['colony','kitchen','看伙房'],
  market:['market',null,'去灵市'], pack:['inventory','warehouse','看总仓'], craft:['craft','weapons','看武器'],
  researchTree:['tech','tree','研习科技'],
};

function tally(g) {
  const k=kitchenView(g);
  const field=k?.field;
  if (!field) return '等候房主传来伙房近况。';
  const meals=field.people?'常备粮约 '+(field.days/10).toFixed(1)+' 日':'今日无人轮餐';
  return '在家用饭 '+field.people+' 人　'+meals+'　灶火 '+k.fires+' 处';
}

function options(g,button,row) {
  const s=g.gateStory;
  const panel=id=>available(g,panels[id][0])?button(id,panels[id][2]):'';
  const step=()=>button('step',row.button.label);
  const line=text=>'<div class="gate-tally">'+text+'</div>';
  const back=s.step===8?button('rethink','换个办法'):'';
  const borrow=s.step===2 && s.welcome==='join'?button('stay','先借宿一晚'):'';
  const stationTools=s.step===3 ? (s.duty==='cook'?panel('build'):panel('pack'))+
    (host(g)?panel('roster'):'') : '';
  if (row.point && !near(g,row.point)) return step()+back+borrow+stationTools+(s.step===8 && s.help==='aid'?panel('pack'):'');
  switch (s.step) {
    case 1:return (host(g) && !g.gateKeeperId?button('join','“看看哪儿能安家。”','先看铺位，确认后付 '+HIRE_COST+' 币'):'')+
      button('stay','“先在廊下歇一夜。”','借宿，无需招募');
    case 2: {
      if (s.welcome==='join') {
        const why=enlistIssue(g);
        if (why) return (why==='full'?panel('build'):why==='credits'?panel('market'):why==='guided'?button('tutorial','看启蒙'):'')+borrow;
        return button('cook','请余穗掌勺','入宗 · 扣 '+HIRE_COST+' 币 · 烹饪 1')+
          button('grow','请余穗照看田地','入宗 · 扣 '+HIRE_COST+' 币 · 种植 1')+borrow;
      }
      return button('cook','“陪我去看灶火。”')+button('grow','“一起去田边走走。”');
    }
    case 3:return button('visit','翻开账簿')+stationTools;
    case 4: {
      const items=Object.entries(RATIONS).map(([id,n])=>{
        const have=accessibleUnits(g,id);
        return have>=n?button(id,ITEMS[id].name,'交出 '+n+' 份 · 现有 '+have):'';
      }).join('');
      return line(tally(g))+(items||line('可备两份灵稻、野韭菜或榛子。罐头、锦鲤、灵米仙膳、金丝鸡子粥或乳香薯泥只需一份。'))+
        panel('kitchen')+panel('pack')+panel('market');
    }
    case 5:return button('beacon','“我去给守夜人送。”','东北 · 雁回烽堡')+button('ferry','“我把饭留在桥下。”','西南 · 青石驿');
    case 6:return button('deliver','放下饭包和竹筹');
    case 7:return button('guard','守北路','退敌或复建烽堡')+button('aid','帮忙包扎','到烽堡交一份绷带')+button('guide','循水引路','去东南石渡泉渠');
    case 8:
      if (s.help==='guard' && !watchReady(g)) return panel('craft')+back;
      if (s.help==='aid' && accessibleUnits(g,'bandage')<1) return panel('pack')+back;
      return button('rescue',{guard:'护送过桥',aid:'消耗一份绷带',guide:'敲响石沿'}[s.help])+back;
    case 9:return button('echo','“门里有人，请进。”')+button('reverse','“门外有人，来接。”');
    case 10:return button('inspect','沿着纸缝拆开');
    case 11:return (operatingSite(g,'mill')?button('mill','借风车倒转纸轴'):'')+
      (canReadPlans(g)?button('research','照研习图纸的办法读'):panel('researchTree'))+
      button('paper','「请 · 开 · 门」')+button('front','「门 · 开 · 请」');
    case 12:return button('return','带空册回山门');
    case 13:return button('names','留一本寻亲簿','由本人署名，便于寻亲')+button('bowls','只在门口记碗数','不留姓名，来者有饭');
    default:return line(capacity(g)+'　'+tally(g))+button('finish','收信归卷')+panel('kitchen')+panel('roster');
  }
}

export function turnGatePage(g,action) {
  const s=g.gateStory;
  const hire=s.step===2 && s.welcome==='join' && (action==='cook'||action==='grow');
  return dispatchNetCommand(g,hire?'gate:enlist':'gate:turn',{step:s.step,action});
}

export function renderGateBook(ui,root,portrait,follow,takeStep) {
  const g=ui.game, s=g.gateStory;
  const selected=typeof ui.currentTab==='string' && /^gate\d+$/.test(ui.currentTab)?Number(ui.currentTab.slice(4)):0;
  const i=selected>0 && selected<=s.step?selected:s.step;
  const current=i===s.step, volume=gateVolume(i), page=letter(g,i);
  const row=gateGoal(g), track=g.lanternStory.tracking && !g.lanternStory.first && g.trailJournal?.page==='main';
  const esc=x=>ui._esc(x);
  const button=(id,label,hint='')=>'<button type="button" data-gate="'+id+'">'+esc(label)+
    (hint?'<small>'+esc(hint)+'</small>':'')+'</button>';
  const leaves=volume.leaves.map((name,n)=>{
    const leaf=volume.start+n;
    return leaf>s.step?'':'<button type="button" data-gate-page="'+leaf+'" aria-current="'+
      (i===leaf?'step':'false')+'"><span>0'+(n+1)+'</span>'+name+'</button>';
  }).join('');
  const volumes='<button type="button" data-gate-page="0">留灯人</button>'+
    VOLUMES.filter(v=>v.start<=s.step).map(v=>'<button type="button" data-gate-page="'+v.start+
      '" aria-current="'+(v===volume?'step':'false')+'">'+v.name+'</button>').join('');
  const controls=current?options(g,button,row):button('latest','回到当前来信');
  root.innerHTML='<article class="lantern-book gate-book"><nav class="gate-volumes" aria-label="已开启的卷册">'+volumes+'</nav>'+
    '<header><span>渡云关来信　/　卷'+volume.n+'　'+volume.name+'</span><nav aria-label="本卷书页">'+leaves+'</nav></header>'+
    '<section><figure><img alt="" src="'+esc(portrait(page.face))+'"><figcaption>'+page.speaker+'<small>'+page.seal+'</small></figcaption></figure>'+
    '<div class="lantern-lines"><h3>'+esc(page.title)+'</h3><p>'+esc(page.scene)+'</p><blockquote>'+esc(page.line)+'</blockquote><p>'+esc(page.tail)+'</p></div></section>'+
    '<footer>'+(current?'<div class="lantern-next"><b>'+esc(row.title)+'</b><span>'+esc(row.hint)+'</span></div>':'')+
    '<div class="gate-notice" role="status"></div><div class="lantern-buttons">'+controls+'</div></footer>'+
    '<div class="lantern-foot"><span>'+(current && s.step===13?(host(g)?'落笔后记入宗门编年':'落笔后记入个人来信'):
      '来信随个人存档保留')+'</span>'+(s.step<LAST_LEAF?button('track',track?'暂不跟随':'跟随故事'):'')+'</div></article>';
  const redraw=(tab=null)=>{
    ui.currentTab=tab;
    ui._renderQuestBox();
    ui.renderModal();
    root.scrollTop=0;
  };
  root.querySelector('.gate-book').onclick=e=>{
    const b=e.target.closest('button');
    if (!b || ui.currentModal!=='lantern' || !root.contains(b)) return;
    if (g.gateStory!==s || !g.lanternStory.sent) { redraw();return; }
    if (b.hasAttribute('data-gate-page')) {
      const n=Number(b.dataset.gatePage);
      redraw(n===0?'first':'gate'+n);
      return;
    }
    const a=b.dataset.gate;
    if (a==='latest') {redraw();return;}
    if (!current && a!=='track') return;
    if (a==='step') {takeStep();return;}
    if (a==='finish' || a==='track' || a==='tutorial') {
      if (follow(a==='track' && !track).ok) ui.closeModal();
      ui._renderQuestBox();
      return;
    }
    if (Object.hasOwn(panels,a)) {
      const [menu,tab]=panels[a];
      if (s.step<LAST_LEAF && !track && !follow(true).ok) return;
      ui.openModal(menu,tab);
      if (a==='build') g.colonyHud?.dispatch({type:'SET_ARCHITECT_SEARCH',value:s.step===2?'青瓦弟子居':'聚灵篝火'});
      ui._renderQuestBox();
      return;
    }
    const result=turnGatePage(g,a);
    if (!result.ok) {
      root.querySelector('.gate-notice').textContent=issues[result.reason]||'情况变了。重新打开这封信，看看山门的近况。';
      return;
    }
    g.audio?.play?.(s.step===13?'gong':'click');
    redraw();
  };
}
