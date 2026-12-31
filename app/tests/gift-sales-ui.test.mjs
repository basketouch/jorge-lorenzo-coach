import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { chromium } from 'playwright';
import { demoHtml } from '../src/app/regalo-reyes/demo-html.ts';
const root=new URL('../src/',import.meta.url);
registerHooks({resolve(specifier,ctx,next){
  if(specifier==='next/server') return {url:'data:text/javascript,export class NextRequest {}',shortCircuit:true};
  if(specifier.startsWith('@/'))return {url:new URL(specifier.slice(2)+'.ts',root).href,shortCircuit:true};
  if(specifier.startsWith('./')&&!specifier.endsWith('.ts'))return {url:new URL(specifier+'.ts',ctx.parentURL).href,shortCircuit:true};
  return next(specifier,ctx);
}});
const {GET}=await import('../src/app/regalo-reyes/route.ts');
// Isolated fake date, flag and test-only HMAC key. Never call checkout implementation.
const dateNow=Date.now;Date.now=()=>Date.parse('2027-01-01T10:00:00+01:00');
process.env.SCOUTING_GIFT_EMAIL_HMAC_V1=Buffer.alloc(32,7).toString('base64url');
process.env.SCOUTING_GIFT_HUB_READY='1';
process.env.HUB_CONTACT_EVENTS_URL='https://hub.example.invalid/contact-events';
process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET='fixture-never-sent';
const flag=(enabled)=>process.env.SCOUTING_GIFT_ENABLED=enabled?'1':'0';
const query='?utm_source=x&utm_medium=social&utm_campaign=scouting-2027-01-e01&utm_content=01-01-regalo-reyes';
const request=(search='')=>({nextUrl:new URL('http://127.0.0.1/regalo-reyes'+search)});
flag(false);const demo=GET(request(query));assert.equal(await demo.text(),demoHtml);assert.match(demo.headers.get('content-security-policy'),/form-action 'none'/);
flag(true);assert.equal(await GET(request('?demo=1')).text(),demoHtml);
process.env.SCOUTING_GIFT_HUB_READY='0';assert.equal(await GET(request(query)).text(),demoHtml);process.env.SCOUTING_GIFT_HUB_READY='1';
const hostile=await GET(request('?utm_source=bad&utm_campaign=bad%22%20onclick%3D%22evil')).text();assert.ok(!hostile.includes('onclick'));assert.ok(!hostile.includes('&amp;ref='));
const early=Date.now;Date.now=()=>Date.parse('2026-12-31T12:00:00+01:00');assert.equal(await GET(request(query)).text(),demoHtml);Date.now=early;
let origin, checkoutPath, checkoutMethod, checkoutOrigin;
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,origin);
 if(url.pathname==='/regalo-reyes'){const r=GET({nextUrl:url});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(await r.text());return;}
 if(url.pathname==='/scouting/regalo-reyes-demo-art.png'){res.writeHead(200,{'Content-Type':'image/png'});res.end(readFileSync(new URL('../public/scouting/regalo-reyes-demo-art.png',import.meta.url)));return;}
 if(url.pathname==='/api/checkout/scouting-gift'){checkoutPath=req.url;checkoutMethod=req.method;checkoutOrigin=req.headers.origin;res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end('<h1>Mock checkout · no payment</h1>');return;}
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));origin=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM}:{}),headless:true,args:['--no-sandbox']});
try{
 for(const viewport of [{width:375,height:667},{width:390,height:844},{width:1512,height:600},{width:1280,height:800}]){
  const context=await browser.newContext({viewport,reducedMotion:'reduce'});const page=await context.newPage();const errors=[];const requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});context.on('request',r=>requests.push(r.url()));
  flag(false);await page.goto(origin+'/regalo-reyes'+query);assert.equal(await page.getByRole('button',{name:/COMPRAR PARA REGALAR/}).count(),0);assert.equal(await page.getByRole('button',{name:'ABRIR MI REGALO'}).isVisible(),true);
  flag(true);await page.goto(origin+'/regalo-reyes'+query);const cta=page.getByRole('button',{name:/COMPRAR PARA REGALAR/});assert.equal(await cta.isVisible(),true);assert.equal(await page.locator('#stage').isVisible(),true);assert.equal(await page.locator('form').getAttribute('method'),'post');assert.equal(await page.locator('form').getAttribute('action'),'/api/checkout/scouting-gift?price=12000&ref=jl1_x_scouting-2027-01-e01');
  assert.ok(await cta.boundingBox().then(b=>b.y+b.height<=viewport.height));const dimensions=await page.evaluate(()=>({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight,vw:innerWidth,vh:innerHeight,rects:[...document.querySelector('.sale').children].map(e=>[e.className,e.getBoundingClientRect().height,e.getBoundingClientRect().bottom])}));assert.ok(dimensions.w<=dimensions.vw&&dimensions.h<=dimensions.vh+1,'sale fits viewport '+JSON.stringify(dimensions));
  await page.getByRole('link',{name:/Ver la experiencia/}).click();assert.equal(await page.getByRole('button',{name:'ABRIR MI REGALO'}).isVisible(),true);assert.equal(await page.getByRole('button',{name:/COMPRAR PARA REGALAR/}).count(),0);
  await page.goto(origin+'/regalo-reyes'+query);await cta.click();assert.equal(checkoutMethod,'POST');assert.equal(checkoutOrigin,origin,'checkout must see same-origin Origin header');assert.equal(checkoutPath,'/api/checkout/scouting-gift?price=12000&ref=jl1_x_scouting-2027-01-e01');await page.getByRole('heading',{name:'Mock checkout · no payment'}).waitFor({state:'visible'});assert.ok(requests.every(u=>u.startsWith(origin)));assert.deepEqual(errors,[]);
  await context.close();console.log(`PASS sale, disabled demo, explicit demo, trusted UTM, mocked POST, no external traffic, fits ${viewport.width}x${viewport.height}`);
 }
}finally{Date.now=dateNow;await browser.close();await new Promise(r=>server.close(()=>r()));}
