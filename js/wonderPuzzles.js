// 三个工位由西到东编号。所有输入都是离散动作，不依赖客户端帧率和计时器。
// 题面、终态与提示走同一个状态转换，断线/读档后也能按当前局面重新求出可行下一步。
const same = (a,b) => a.length === b.length && a.every((v,i) => v === b[i]);
const mod = (n,m) => (n % m + m) % m;
const labels = (a,b,c) => [a,b,c];
const waterTargets = [2,4,1];
const marks = ['山','川','月'];
const wagons = ['矿','粮','药','客'];
const goods = a => a.map(n => wagons[n]).join('');
const tones = ['沉','平','清'];

function shuffle(a,n) {
  for (let i = a.length-1; i > 0; i--) {
    const k = mod(n,i+1);
    [a[i],a[k]] = [a[k],a[i]];
    n = Math.floor(n/(i+1));
  }
  return a;
}

export const INSTRUMENTS = Object.freeze({
  peach_tree: {
    title: '接穗引春', tools: labels('西枝','中枝','东枝'),
    help: '接一枝长两节，顺时针的下一枝短一节。每枝至多四节。',
    initial: () => [0,0,0],
    target: (r,k) => [[2,1,0],[1,2,2],[2,3,2]][r-1].map((_,i,a) => a[(i+k)%3]),
    move(a,i) {
      a[i] = Math.min(4, a[i]+2);
      const j=(i+1)%3;
      a[j] = Math.max(0, a[j]-1);
    },
    read: (a,t) => '枝高  '+a.join(' · ')+'    育至  '+t.join(' · '),
    level: (a,i) => a[i]/4,
  },
  sword_tomb: {
    title: '三磬和鸣', tools: labels('敲西磬','敲中磬','敲东磬'),
    help: '敲响一磬，它与紧邻的磬一同升调。沉、平、清三音循环。',
    initial: (r,k) => [k%3,k%3,(k+1)%3],
    target: (r,k) => [[2,1,2],[1,2,1],[2,0,2]][r-1].map(v => (v+k)%3),
    move(a,i) {
      for (let j=0; j<3; j++) if (Math.abs(j-i)<=1) a[j]=(a[j]+1)%3;
    },
    read: (a,t) => '磬音  '+a.map(i=>tones[i]).join('')+'    合奏  '+t.map(i=>tones[i]).join(''),
    level: (a,i) => a[i]/2,
  },
  jade_pavilion: {
    title: '分泉量水', tools: labels('注满大池','大倒小','排空小池'),
    help: '大池五斗，小池三斗。引流到一边满或空为止。只量大池。',
    initial: () => [0,0],
    target: r => [waterTargets[r-1]],
    move(a,i) {
      const flow = Math.min(a[0],3-a[1]);
      if (i===0) a[0]=5;
      if (i===1) { a[0]-=flow; a[1]+=flow; }
      if (i===2) a[1]=0;
    },
    done: (a,t) => a[0]===t[0],
    read: (a,t) => '大池 '+a[0]+'/5    小池 '+a[1]+'/3    大池留 '+t[0]+' 斗',
    level: (a,i) => i===0 ? a[0]/5 : i===2 ? a[1]/3 : Math.min(a[0],3-a[1])/3,
  },
  rail_overpass: {
    title: '调车编组', tools: labels('换前两节','首节转尾','换后两节'),
    help: '两端道岔交换车厢，中间回车道把第一节转到队尾。按站序重新编组。',
    initial: (r,k) => shuffle([0,1,2,3],k),
    target: (r,k) => {
      const a = shuffle([0,1,2,3],k);
      return [[1,0,3,2],[3,2,0,1],[2,1,0,3]][r-1].map(i=>a[i]);
    },
    move(a,i) {
      if (i===1) a.push(a.shift());
      else [a[i],a[i+1]] = [a[i+1],a[i]];
    },
    read: (a,t) => '车列  '+goods(a)+'    站序  '+goods(t),
    level: (a,i) => a[i]/3,
  },
  frost_monolith: {
    title: '导霜解封', tools: labels('西镜','中镜','东镜'),
    help: '镜上至少两层霜才可导热。选中镜消两层，下一面镜添一层。每镜余至多一层。',
    initial: (r,k) => [[3,1,1],[3,3,1],[4,2,3]][r-1].map((_,i,a)=>a[(i+k)%3]),
    target: () => [1,1,1],
    move(a,i) {
      if (a[i] < 2) return;
      a[i]-=2;
      a[(i+1)%3]++;
    },
    done: a => a.every(n=>n<=1),
    read: a => '霜层  '+a.join(' · ')+'    各留至多一层',
    level: (a,i) => a[i]/6,
  },
  volcano_forge: {
    title: '回火叠锻', tools: labels('鼓风 +4','落锤 −3','淬冷减半'),
    help: '火候五至八才可锻打，过热或余火太旺用水冷。锻足后降到一成火以下。',
    initial: (r,k) => [k%3,0],
    target: r => [1,r+1],
    move(a,i,t) {
      if (i===0) a[0]=Math.min(12,a[0]+4);
      if (i===1 && a[0]>=5 && a[0]<=8 && a[1]<t[1]) { a[0]-=3; a[1]++; }
      if (i===2) a[0]=Math.floor(a[0]/2);
    },
    done: (a,t) => a[0]<=1 && a[1]>=t[1],
    read: (a,t) => '火候 '+a[0]+'    锻 '+a[1]+'/'+t[1]+'    五至八锻 · 收火至一',
    level: (a,i,t) => i===0 ? a[0]/12 : i===1 ? a[1]/t[1] : 1-a[0]/12,
  },
  abyss_stele: {
    title: '逆拓残碑', tools: labels('山','川','月'),
    help: '碑字从右往左拓印。敲错会震落最近一字，照原碑从断处接回。',
    initial: () => [],
    target(r,k) {
      return Array.from({length:r+2},(_,i) => (k + i + (k >> i & 1) + r*i*i)%3);
    },
    move(a,i,t) {
      if (i===t[a.length]) a.push(i);
      else a.pop();
    },
    read: (a,t) => '原碑 '+t.slice().reverse().map(i=>marks[i]).join('')+'    逆拓 '+a.map(i=>marks[i]).join('')+'◇'.repeat(Math.max(0,t.length-a.length)),
    level: (a,i) => a.length && a[a.length-1]===i ? 1 : 0,
  },
});

export const SITE_IDS = Object.freeze(Object.keys(INSTRUMENTS));
export function newRound(id,rank,seed) {
  if (!SITE_IDS.includes(id) || ![1,2,3].includes(rank) || !Number.isSafeInteger(seed)) return null;
  const d=INSTRUMENTS[id], key=mod(seed,24);
  return { rank, key, values:d.initial(rank,key), moves:0 };
}

export function turn(id,round,index) {
  const d=INSTRUMENTS[id], values=round.values.slice(), t=d.target(round.rank,round.key);
  d.move(values,index,t);
  return { changed:!same(round.values,values), done:(d.done||same)(values,t), values };
}

export function validRound(id,raw) {
  const q = raw && newRound(id,raw.rank,raw.key);
  if (!q || !Array.isArray(raw.values) || raw.values.length>5 ||
      !raw.values.every(n=>Number.isInteger(n) && n>=0 && n<=12)) return null;
  // Replay a bounded search before accepting foreign state. Corrupt boards restart in place.
  const route=search(id,q,raw.values);
  if (route) {
    q.values=raw.values.slice();
    q.moves=Math.max(route.length, Math.min(999, Math.floor(Number(raw.moves)||0)));
  }
  return q;
}

// Shortest route from a board. At most 125 distinct states for any mechanism.
export function search(id,round,until=null) {
  const seen=new Set([round.values.join(',')]), queue=[[round.values,[]]];
  for (let n=0; n<queue.length && n<125; n++) {
    const [values,path]=queue[n];
    if (until && same(values,until)) return path;
    for (let i=0; i<3; i++) {
      const next=turn(id,{...round,values},i);
      if (!next.changed) continue;
      if (next.done) {
        if (!until) return path.concat(i);
        continue;
      }
      const key=next.values.join(',');
      if (seen.has(key)) continue;
      queue.push([next.values,path.concat(i)]);
      seen.add(key);
    }
  }
  return null;
}

export function readBoard(id,round) {
  const d=INSTRUMENTS[id], t=d.target(round.rank,round.key);
  return {
    line:d.read(round.values,t),
    gauges:d.tools.map((_,i)=>Math.min(1,d.level(round.values,i,t))),
  };
}
