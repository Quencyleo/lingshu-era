'use strict';
// A private, disposable instance of the original single-player simulation. Only the
// parent process can issue input, via stdin. No public command or debugging port.
const fs=require('node:fs'), path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events');
const readline=require('node:readline');
const root=path.resolve(__dirname,'../..');
const home=path.resolve(process.argv[2]||path.join(root,'Local'));
const test=process.argv.includes('--proof'), fresh=process.argv.includes('--new');
const file=path.join(home,fresh?'new-game.json':'continue.json');
const seed=path.join(home,'original.json');
const source=fs.existsSync(file)?file:!fresh?seed:null;
let browser,server,closing=false,ready=false,busy=false,paused=false,forced=false,failures=0;
const lines=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
let queue=[];
const send=(kind,obj)=>{
 if(closing)return;
 const buf=Buffer.isBuffer(obj)?obj:Buffer.from(JSON.stringify(obj),'utf8');
 const header=Buffer.alloc(5);header[0]=kind;header.writeInt32LE(buf.length,1);
 process.stdout.write(Buffer.concat([header,buf]));
};
function log(s){console.error(new Date().toISOString(),s)}
function notify(s){log(s);send(2,{message:s})}
async function stop(rc){
 if(closing)return;closing=true;lines.close();
 const timer=setTimeout(()=>process.exit(rc),3000);timer.unref();
 try{await browser?.close()}catch{}
 try{if(server&&!server.exitCode){server.stdin.end('stop\n');await Promise.race([once(server,'exit'),new Promise(r=>setTimeout(r,1100))]);}}catch{}
 process.exit(rc);
}
function fail(e){if(closing)return;log(e.stack||String(e));send(3,{message:String(e.message||e).slice(0,270)});setTimeout(()=>stop(1),300)}
process.on('uncaughtException',fail);process.on('unhandledRejection',fail);
process.stdout.on('error',()=>stop(1));
lines.on('close',()=>stop(0));
lines.on('line',line=>{
 line=line.replace(/^\uFEFF/,'');
 if(line==='quit'){stop(0);return}
 if(!ready||line.length>8192)return;
 const m=JSON.parse(line);
 if(m.op==='pointer'&&m.what==='move'&&queue.at(-1)?.what==='move')queue.pop();
 queue.push(m);
});
function backup(data,target=file){
 const g=JSON.parse(data);
 if(g.schemaVersion!==5||!g.player?.name||!g.worlds?.surface||!g.worlds?.cavern||!g.ext||!Array.isArray(g.disciples))throw Error('存档结构未通过完整性检查');
 if(test)return;
 const tmp=target+'.part';
 fs.writeFileSync(tmp,data,'utf8');
 if(fs.readFileSync(tmp,'utf8')!==data)throw Error('存档写入校验失败');
 if(fs.existsSync(target))fs.copyFileSync(target,target+'.bak');
 fs.renameSync(tmp,target);
}
async function main(){
 fs.mkdirSync(home,{recursive:true});
 if(source&&!fs.existsSync(source))throw Error('未找到独立副本 original.json；不会重置或覆盖原存档');
 const locations=['playwright',path.join(process.env.USERPROFILE||'','.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')];
 let driver;for(const loc of locations){try{driver=require(loc);break}catch{}}
 if(!driver)throw Error('缺少本地浏览器运行依赖，请先安装 playwright');
 const chrome=[process.env.PROGRAMFILES,process.env.LOCALAPPDATA].filter(Boolean).map(s=>path.join(s,'Google/Chrome/Application/chrome.exe')).find(x=>fs.existsSync(x));
 notify('正在打开本地原版规则与独立存档…');
 const py='import server,tempfile; td=tempfile.TemporaryDirectory(); server.SAVES_DIR=server.Path(td.name);server.PLAYER_SAVES_DIR=server.SAVES_DIR/"players";server.PLAYER_SAVES_DIR.mkdir();s=server.ThreadingHTTPServer(("127.0.0.1",0),server.LingShuHandler);print(s.server_address[1],flush=True);t=server.threading.Thread(target=s.serve_forever,daemon=True);t.start();input();s.shutdown();s.server_close();td.cleanup()';
 const python=process.env.LINGSHU_PYTHON||'python';
 server=spawn(python,['-B','-X','utf8','-u','-c',py],{cwd:root,windowsHide:true});
 server.stderr.on('data',b=>{if(/Traceback|Error:/.test(b))log(String(b).slice(0,400))});
 server.once('exit',()=>{if(!closing)fail(Error('本地游戏服务已退出'))});
 const port=Number(String((await once(server.stdout,'data'))[0]).trim()), origin='http://127.0.0.1:'+port;
 if(!port)throw Error('本地游戏服务未就绪');
 browser=await driver.chromium.launch({executablePath:chrome,headless:true,args:['--no-first-run','--disable-background-networking','--disable-renderer-backgrounding','--disable-background-timer-throttling'],ignoreDefaultArgs:['--mute-audio']});
 const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block',acceptDownloads:false});
 await page.context().route('**/*',r=>{
   const req=r.request(),url=new URL(req.url());
   if(url.origin!==origin)return r.abort();
   if(ready&&!closing&&!test&&req.method()==='POST'&&url.pathname==='/api/save'){
     // Mirror in-game single-player saves into the private play directory.
     try{
       const {slot,data}=req.postDataJSON();
       const serialized=JSON.stringify(data);
       if(/^slot[1-9]$/.test(slot))backup(serialized,file+'.'+slot);
       backup(serialized);
       log('saved independent '+slot);
     }catch(e){notify('独立存档失败：'+e.message.slice(0,90));return r.abort()}
   }
   if(req.method()==='GET'||['/api/save','/api/runtime-log'].includes(url.pathname))return r.continue();
   return r.abort();
 });
 page.on('pageerror',e=>log('pageerror '+String(e).slice(0,345)));
 page.on('crash',()=>fail(Error('原版运行进程意外退出')));
 page.setDefaultTimeout(25000);
 await page.goto(origin+'/');await page.waitForFunction(()=>window.game?.loadGame);
 if(source){
   const meta=JSON.parse(fs.readFileSync(source,'utf8'));
   notify('读取 '+meta.sectName+' · '+meta.player.name+' · 第 '+meta.day+' 天');
   await page.getByRole('button',{name:'读取存档'}).click();
   const im=page.locator('[data-save-action=import]');await im.first().waitFor({state:'visible'});
   const pick=page.waitForEvent('filechooser');await im.nth(1).click();await(await pick).setFiles(source);
   const open=page.locator('[data-save-action=load]').first();await open.waitFor({state:'visible'});await open.click();
   await page.waitForFunction(([name,day])=>game.running&&game.day===day&&game.player?.name===name,[meta.player.name,meta.day]);
 }else{
   await page.locator('#btnRevealSetup').click();await page.locator('#btnOpenQuickSetup').click();await page.locator('#btnStartNew').click();
   await page.waitForFunction(()=>game.running&&game.player?.name);
 }
 await page.evaluate(()=>game.setSpeed(0));
 await page.addStyleTag({content:'html.wanxiang, html.wanxiang body {background:none!important;background-color:transparent!important} html.wanxiang #gameCanvas,html.wanxiang #gpuCanvas{opacity:0!important;}'});
 await page.evaluate(require('./surface.cjs'),test);
 let status='start',nextGrab=0,requested=0;
 async function capture(){
   if(busy||closing||!status||status==='start')return;
   busy=true;const token=status;
   try{
     let buf=await page.screenshot(token==='canvas'?{type:'jpeg',quality:88,timeout:6000}:{type:'png',omitBackground:true,timeout:6000});
     if(token===status&&!closing&&process.stdout.writableLength<1400000)send(token==='canvas'?5:4,buf);

   }catch(e){if(!closing)log('view: '+e.message.slice(0,180))}finally{busy=false}
 }
 ready=true;
 async function loop(){
  if(closing)return;
  const start=Date.now(),commands=queue.splice(0,96);
  try{
   const pack=[];
   for(const c of commands){
    if(c.op==='save'){
     if(!test){
      try{
       if(pack.length)await page.evaluate(o=>window.wanxiang(o),{pack:pack.splice(0),forced});
       const data=await page.evaluate(()=>{const g=game; if(!g.running||g.multiplayer?.connected||g._coopSaveIsolated)throw Error('仅可在独立单机游戏中保存');return JSON.stringify(g.buildSavePayload())});
       backup(data);notify('已存入独立续玩档 · 原档未改');
      }catch(e){notify('存档失败，旧档未覆盖：'+e.message.slice(0,88))}
     }else notify('验证模式不写个人档');
    }else if(c.op==='key'){
     const act=c.on?'down':'up';await page.keyboard[act](c.key);requested++;
    }else if(c.op==='text'){await page.keyboard.insertText(c.text.slice(0,100));}
    else if(c.op==='focus'){paused=!c.on;pack.push(c)}
    else if(c.op==='classic'){forced=!forced;requested++}
    else if(c.op==='pointer'){
     const {x,y,what,button}=c;
     const ui=status==='canvas'||!c.worldOnly&&await page.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y);return !!(e&&e!==game.canvas&&e!==document.body&&e!==document.documentElement)},[x,y]);
     if(what==='down')c.hit=ui;
     if(what==='down')pressed[button]=ui;
     const screen=what==='up'&&pressed[button]!=null?pressed[button]:what==='move'&&(pressed[0]!=null||pressed[2]!=null)?pressed[0]??pressed[2]:ui;
     if(what==='up')pressed[button]=null;
     if(screen){
       await page.mouse.move(x,y);
       if(what==='wheel')await page.mouse.wheel(0,c.delta);
       if(what==='down'||what==='up')await page.mouse[what]({button:button===2?'right':'left'});
     } else pack.push(c);
     if(what!=='move')requested++;
    }else pack.push(c);
   }
   const frame=await page.evaluate(o=>window.wanxiang(o),{pack,forced});
   if(status!==frame.view){status=frame.view;requested++}
   if(frame.terrain){send(1,frame.terrain);delete frame.terrain}
   if(frame.report){log('proof: '+frame.report);requested++}
   if(process.stdout.writableLength<1500000)send(0,frame);
   if(!busy&&(requested||Date.now()>=nextGrab)){
     requested=0;nextGrab=Date.now()+(status==='canvas'?50:frame.modal?100:360);capture();
   }
   failures=0;
  }catch(e){if(closing)return;log(String(e));if(++failures>4)return fail(e)}
  setTimeout(loop,Math.max(1,(paused?170:30)-(Date.now()-start)));
 }
 const pressed={};
 await loop();
}
main().catch(fail);
