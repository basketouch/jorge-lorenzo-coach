import {registerHooks} from "node:module";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
registerHooks({resolve(s,c,n){return s==="./demo-html"?{url:pathToFileURL(resolve(import.meta.dirname,"../src/app/regalo-reyes/demo-html.ts")).href,shortCircuit:true}:n(s,c)}});
const {GET}=await import("../src/app/regalo-reyes/route.ts");
const server=createServer(async(req,res)=>{
 if(req.url==="/regalo-reyes"){
  const r=GET();res.writeHead(r.status,Object.fromEntries(r.headers));res.end(await r.text());return;
 }
 if(req.url?.startsWith("/scouting/regalo-reyes-demo-")){
  const p=req.url.endsWith(".png")?"regalo-reyes-demo-art.png":"regalo-reyes-demo-social.jpg";
  res.writeHead(200,{"content-type":p.endsWith(".png")?"image/png":"image/jpeg"});res.end(await readFile(resolve(import.meta.dirname,"../public/scouting",p)));return;
 }
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const base="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:["--no-sandbox","--disable-dev-shm-usage","--autoplay-policy=no-user-gesture-required"],headless:true});
try{
 for(const [width,height] of [[390,844],[375,667],[1280,720],[1440,900]]){
  const page=await browser.newPage({viewport:{width,height},acceptDownloads:true});
  await page.addInitScript(()=>{
    window.__music={created:0,closed:0,tones:0};
    const Original=window.AudioContext||window.webkitAudioContext;
    if(Original){class Traced extends Original{constructor(...a){super(...a);window.__music.created++;}close(){window.__music.closed++;return super.close();}createOscillator(){window.__music.tones++;return super.createOscillator();}}window.AudioContext=Traced;}
  });
  const errors=[], external=[];
  page.on("pageerror",e=>errors.push(String(e)));
  page.on("request",r=>{if(!r.url().startsWith(base)&&!r.url().startsWith("blob:"))external.push(r.url())});
  const response=await page.goto(base+"/regalo-reyes");
  assert.equal(response.status(),200);
  assert(response.headers()["content-security-policy"].includes("connect-src 'none'"));
  assert.equal(await page.evaluate(()=>window.__music.created),0,"no autoplay");
  assert(await page.getByText("Vista previa · sin compra ni canje real",{exact:true}).isVisible());
  const checkFit=async(selectors,phase)=>{
    const metrics=await page.evaluate(selectors=>({h:window.innerHeight,scroll:document.documentElement.scrollHeight,body:document.body.scrollHeight,boxes:selectors.map(s=>{const el=document.querySelector(s),b=el.getBoundingClientRect();return {selector:s,top:b.top,bottom:b.bottom,width:b.width,height:b.height};})}),selectors);
    console.log("FIT",width,height,phase,JSON.stringify(metrics));
    assert(metrics.scroll<=metrics.h,"document scrolls: "+JSON.stringify(metrics));
    assert(metrics.body<=metrics.h,"body scrolls: "+JSON.stringify(metrics));
    for(const box of metrics.boxes)assert(box.top>=-1&&box.bottom<=metrics.h+1&&box.height>0&&box.width>0,"not fully visible: "+JSON.stringify(box));
  };
  await checkFit(["header","#soundToggle","#openingPanel h1","#stage","#openGift","#editor","footer"],"opening");
  await page.getByText("Personalizar la dedicatoria (demo)").click();
  await page.locator("#coachName").fill("Entrenador demo");
  await page.locator("#coachMessage").fill("Feliz año, coach");
  await page.getByRole("button",{name:"Guardar dedicatoria"}).click();
  await page.locator("#openGift").click();
  await page.locator("#reveal").waitFor({state:"visible"});
  assert.equal(await page.locator("#recipient").textContent(),"Entrenador demo");
  assert.equal(await page.locator("#dedication").textContent(),"Feliz año, coach");
  await page.waitForTimeout(900);
  await checkFit(["header","#soundToggle","#giftTitle","#giftArt","#recipient","#dedication","#saveCard","#replay","#editor","footer"],"revealed");
  assert.equal(await page.evaluate(()=>window.__music.created),1);
  assert((await page.evaluate(()=>window.__music.tones))>=10);
  assert(await page.locator("#soundToggle").isVisible(),"mute accessible during reveal");
  await page.locator("#soundToggle").click();
  assert.equal(await page.locator("#soundToggle").getAttribute("aria-pressed"),"false");
  assert((await page.evaluate(()=>window.__music.closed))>=1);
  const download=page.waitForEvent("download");
  await page.locator("#saveCard").click();
  const file=await download;assert(file.suggestedFilename().endsWith(".png"));assert((await readFile(await file.path())).length>10000);
  await page.locator("#replay").click();
  await page.locator("#openGift").click();
  await page.locator("#reveal").waitFor({state:"visible"});
  assert.equal(await page.evaluate(()=>window.__music.created),1,"mute persists during replay");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log("PASS",width,"preview, no autoplay, sound, mute, 3D, personalization, PNG download, no external traffic");
  await page.close();
 }
 const reduced=await browser.newPage({viewport:{width:375,height:667},reducedMotion:"reduce"});
 await reduced.goto(base+"/regalo-reyes");
 assert.equal(await reduced.locator("#soundToggle").getAttribute("aria-pressed"),"false");
 await reduced.locator("#openGift").click();
 await reduced.locator("#reveal").waitFor({state:"visible"});
 assert.equal(await reduced.locator("#recipient").textContent(),"Coach");
 assert.equal(await reduced.locator("#dedication").textContent(),"Que sigas disfrutando y enseñando este juego.");
 assert.equal(await reduced.evaluate(()=>document.documentElement.scrollHeight<=window.innerHeight),true);
 assert.equal(await reduced.evaluate(()=>document.querySelector("#editor").getBoundingClientRect().bottom<=window.innerHeight),true);
 console.log("PASS 375×667 default dedication, reduced motion and muted by default; no scroll");
 await reduced.close();
}finally{await browser.close();await new Promise(r=>server.close(r))}
