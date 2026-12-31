import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { giftBuyerHtml } from '../src/lib/gift-buyer-html.ts';
import { giftRecipientHtml } from '../src/lib/gift-recipient-html.ts';
import { privateGiftDocument } from '../src/lib/gift-private-document.ts';

// Real standalone HTML and security headers, mock authenticated API. No Supabase, Stripe,
// external network, or real account data. Production integration tested separately.
const token = 'A'.repeat(43);
const courseUrl = '/ver/scouting-del-analisis-al-plan-de-partido';
let signedIn = false;
let recipientRequest;
let issueRequest;
let origin;
const server = createServer(async (req, res) => {
  const path = req.url;
  if (path === '/regalo' || path === '/cuenta/regalos') {
    const response = privateGiftDocument(path === '/regalo' ? giftRecipientHtml : giftBuyerHtml);
    res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(await response.text()); return;
  }
  if (path === '/scouting/regalo-reyes-card.png') { res.writeHead(200, {'Content-Type':'image/png'});res.end(readFileSync(new URL('../public/scouting/regalo-reyes-card.png', import.meta.url)));return; }
  let body = '';
  for await (const chunk of req) body+=chunk;
  const json = (code, data) => { res.writeHead(code, {'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data)); };
  if(path === '/api/regalos') return json(200, {gifts:[{id:'mock-paid-gift',state:'pending'}]});
  if(path === '/api/regalos/emitir') { assert.equal(req.headers.origin,origin);issueRequest=JSON.parse(body);return json(200,{url:`${origin}/regalo#g=${token}`}); }
  if(path === '/api/regalos/canjear') { assert.equal(req.headers.origin,origin);recipientRequest=JSON.parse(body);return signedIn ? json(200,{name:'Coach de prueba',dedication:'<b>Texto, no HTML</b>',courseUrl}) : json(401,{}); }
  if(path === '/login?redirect=%2Fcuenta') { signedIn=true;res.writeHead(200,{'Content-Type':'text/html'});res.end('<h1>Mock login</h1>');return; }
  if(path === courseUrl){res.writeHead(200,{'Content-Type':'text/html'});res.end('<h1>Mock aula</h1>');return;}
  res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
origin=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM}: {}),headless:true,args:['--no-sandbox']});
try {
 const viewport=process.env.GIFT_UI_VIEWPORT ? {width:Number(process.env.GIFT_UI_VIEWPORT.split('x')[0]),height:Number(process.env.GIFT_UI_VIEWPORT.split('x')[1])} : process.env.GIFT_UI_DESKTOP==='1'?{width:1280,height:800}:{width:390,height:844};
 const context=await browser.newContext({viewport,reducedMotion:'reduce'});
 const buyer=await context.newPage();const errors=[];const urls=[];
 context.on('request',req=>urls.push(req.url()));
 buyer.on('pageerror',e=>errors.push(e.message));buyer.on('console',m=>{ if(m.type()==='error')errors.push(m.text()); });
 await buyer.goto(origin+'/cuenta/regalos');
 await buyer.getByLabel('Nombre del destinatario').fill('Coach de prueba');
 await buyer.getByLabel('Correo del destinatario').fill('recipient@example.invalid');
 await buyer.getByLabel('Tu dedicatoria (opcional)').fill('<b>Texto, no HTML</b>');
 await buyer.getByRole('button',{name:'Generar enlace del regalo'}).click();
 const link=buyer.getByLabel('Enlace del regalo');await link.waitFor({state:'visible'});
 const giftUrl=await link.inputValue();assert.equal(giftUrl,origin+'/regalo#g='+token);
 assert.deepEqual(issueRequest,{giftId:'mock-paid-gift',name:'Coach de prueba',dedication:'<b>Texto, no HTML</b>',email:'recipient@example.invalid'});
 assert.equal(await buyer.locator('header').isVisible(),true);
 assert.equal(await buyer.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
 const recipient=await context.newPage();
 await recipient.addInitScript(()=>{window.__giftAudio={starts:0,closes:0};const Native=window.AudioContext;class Instrumented extends Native{createOscillator(){const n=super.createOscillator(),start=n.start.bind(n);n.start=(...args)=>{window.__giftAudio.starts++;return start(...args)};return n}close(){window.__giftAudio.closes++;return super.close()}}window.AudioContext=Instrumented;});
 recipient.on('pageerror',e=>errors.push(e.message));recipient.on('console',m=>{if(m.type()==='error'&&!m.text().includes('401'))errors.push(m.text());});
 const response=await recipient.goto(giftUrl);assert.equal(recipient.url(),origin+'/regalo');assert.equal(response?.headers()['referrer-policy'],'no-referrer');assert.match(response?.headers()['content-security-policy']||'',/script-src 'sha256-/);
 assert.equal(await recipient.getByRole('link',{name:'EMPEZAR MI CURSO'}).isVisible(),false);
 assert.equal(await recipient.locator('meta[property="og:title"]').getAttribute('content'),'Un regalo de baloncesto');
 assert.equal(await recipient.locator('meta[property="og:url"]').getAttribute('content'),'https://www.jorgelorenzo.coach/regalo');
 assert.equal(await recipient.locator('link[rel="canonical"]').getAttribute('href'),'https://www.jorgelorenzo.coach/regalo');
 await recipient.getByRole('button',{name:'ABRIR MI REGALO'}).click();
 const log=recipient.getByRole('link',{name:'Iniciar sesión o crear cuenta'});await log.waitFor({state:'visible'});
 assert.equal(await log.getAttribute('href'),'/login?redirect=%2Fcuenta');
 assert.equal(await recipient.evaluate(()=>window.__giftAudio.starts),0,'no music before auth');
 const sound=recipient.getByRole('button',{name:'Sonido del regalo'});assert.equal(await sound.getAttribute('aria-pressed'),'false');await sound.click();assert.equal(await sound.getAttribute('aria-pressed'),'true');
 const [login]=await Promise.all([context.waitForEvent('page'),log.click()]);await login.waitForLoadState();assert.equal(login.url(),origin+'/login?redirect=%2Fcuenta');await login.close();
 await recipient.getByRole('button',{name:'ABRIR MI REGALO'}).click();
 const access=recipient.getByRole('link',{name:'EMPEZAR MI CURSO'});await access.waitFor({state:'visible'});
 assert.equal(await recipient.locator('#recipient').textContent(),'Coach de prueba');assert.equal(await recipient.locator('#dedication').textContent(),'<b>Texto, no HTML</b>');assert.equal(await recipient.locator('#dedication b').count(),0);
 assert.deepEqual(recipientRequest,{token});
 assert.equal(await recipient.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
 assert.equal(await recipient.evaluate(()=>localStorage.length+sessionStorage.length),0);assert.equal(await recipient.evaluate(()=>document.documentElement.scrollHeight<=window.innerHeight+1),true,'recipient reveal should fit representative viewport');
 assert.ok(await recipient.evaluate(()=>window.__giftAudio.starts>0),'local jingle started only after claim');await sound.click();assert.equal(await sound.getAttribute('aria-pressed'),'false');assert.ok(await recipient.evaluate(()=>window.__giftAudio.closes>0),'mute closed the audio context');
 const [download]=await Promise.all([recipient.waitForEvent('download'),recipient.getByRole('button',{name:'GUARDAR MI TARJETA'}).click()]);assert.equal(download.suggestedFilename(),'Mi-tarjeta-regalo-Scouting.png');
 await recipient.getByRole('button',{name:'Ver de nuevo'}).click();await recipient.getByRole('button',{name:'ABRIR MI REGALO'}).click();await access.waitFor({state:'visible'});
 await access.click();assert.equal(recipient.url(),origin+courseUrl);
 assert.ok(urls.every(u=>u.startsWith(origin)&&!u.includes(token)),'no token in request URLs, no cross-origin requests');
 assert.ok(!errors.length,errors.join('\n'));
 console.log(`PASS: buyer personalization/link, logged-out recipient login retry, authenticated 3D reveal, safe text, PNG download, replay, aula navigation, no token in network URLs, no offsite requests, no browser storage, CSP active (${viewport.width}px viewport).`);
} finally { await browser.close();await new Promise(r=>server.close(()=>r())); }
