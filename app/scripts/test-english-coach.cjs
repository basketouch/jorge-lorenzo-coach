const fs=require("node:fs"),vm=require("node:vm"),test=require("node:test"),assert=require("node:assert/strict");
process.chdir(__dirname+'/..');
const modules=require("node:module").createRequire(process.cwd()+"/package.json");
const ts=modules('typescript'), React=modules('react'), render=modules('react-dom/server').renderToStaticMarkup;
function load(file,deps={},suffix=''){
 const e={};const js=ts.transpileModule(fs.readFileSync('src/app/english/'+file,'utf8')+suffix,
 {fileName:file, compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('require','exports',js)(n=>deps[n]||modules(n),e);return e;
}
process.env.ENGLISH_TEACHER_OWNER_ID='alice';
const teacher=load('../../lib/english-teacher.ts');
const id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
const phrase=(n,owner='alice')=>({type:'phrase',id:id(n),en:'EN'+n,es:'ES'+n,category:'Coaching',status:'approved',user_id:owner});
const personal=Array.from({length:104},(_,i)=>phrase(i));
personal[0].en='A'.repeat(166); personal[0].es='B'.repeat(189);
const {PhrasesScreen,PracticeScreen,PracticeDeck,ListenMode}=load('EnglishClient.tsx',{'./english.css':{},'./actions':{}},'\nexport {PhrasesScreen,PracticeScreen,PracticeDeck,ListenMode};');
const props={personal,mine:true,onMine(){},practice(){},terms:[],concepts:[phrase(900,null)],progressMap:new Map(),speak(){},isMember:true};
const html=(component,extra={})=>render(React.createElement(component,{...props,...extra}));
test('Frases privadas y del curso separadas, 104 frases, 166/189 caracteres',()=>{
 const mine=html(PhrasesScreen);
 assert.equal((mine.match(/class="bb-prow"/g)||[]).length,104);
 assert(mine.includes(personal[0].en) && mine.includes(personal[0].es));
 assert(!mine.includes('EN900')); assert(mine.includes('Repasar 3'));
 const base=html(PhrasesScreen,{mine:false});assert(base.includes('EN900')&&!base.includes('EN2'));
 assert(!html(PhrasesScreen,{personal:undefined,mine:false}).includes('Mis frases'));
 assert(html(PhrasesScreen,{personal:null,mine:false}).includes('role="alert"'));
});
test('Tarjetas personales, prioridad por fecha, dos distractores y bloqueo de invitados',()=>{
 const progressMap=new Map(personal.map((p,i)=>[p.id,{next_review:i?'2026-12-19':'2026-10-10',level:2,streak:3}]));
 const cards=html(PracticeScreen,{progressMap});
 assert(cards.includes(personal[0].es)&&cards.includes(personal[0].en)&&cards.includes('bb-long')&&cards.includes('Nivel 2/4'));
 const listen=html(PracticeDeck,{terms:personal,mode:'listen',progressMap});
 assert.equal((listen.match(/class="bb-opt"/g)||[]).length,3);assert(listen.includes(personal[0].es));
 assert(!html(PracticeScreen,{personal:[personal[0]]}).includes('>Escucha<'));
 const lock=html(PracticeScreen,{isMember:false});assert(lock.includes('Acceso para miembros')&&!lock.includes(personal[0].en));
});
function fake(user='alice',member=true) {
 const db={ec_concepts:[...personal,phrase(900,null),phrase(901,'bob'),{...phrase(902),status:'pending'},{...phrase(903,null),type:'term'}],ec_drills:[],
 bdl_user_access:[{user_id:user,access_level:member?'member':'free'}],ec_progress:[{user_id:'alice',concept_id:id(1),attempts:3,correct_count:2,level:2,streak:2}]};
 const client={auth:{getUser:async()=>({data:{user:user?{id:user}:null}})},from(table){
   let rows=db[table],add,change;
   const q={eq(k,v){rows=rows.filter(r=>r[k]===v);return q},is(k,v){return q.eq(k,v)},or(exp){assert.equal(exp,'user_id.is.null,user_id.eq.'+user);rows=rows.filter(r=>!r.user_id||r.user_id===user);return q},select(){return q},
     order(){return q},insert(v){add=v;return q},update(v){change=v;return q},single(){if(add){db[table].push(add);rows=[add]}if(change)for(const r of rows)Object.assign(r,change);return {data:rows[0]}},maybeSingle(){return q.single()},then(fn){return fn({data:rows})}
   };return q;
 }};
 const deps={'@/lib/english-teacher':teacher,'@/lib/supabase-admin':{createAdminClient:()=>client},'@/lib/supabase-server':{createClient:()=>client},
 '@/components/SiteNav':{default:'nav'},'./EnglishClient':{default:'english-client'},'./PwaRegister':{default:'pwa-register'},'./fonts':{spaceGrotesk:{variable:'a'},hankenGrotesk:{variable:'b'}}};
 return {db,add:load('actions.ts',deps).addEnglishPhrase,save:load('actions.ts',deps).saveEcProgress,page:load('page.tsx',deps).default};
}
test('Dos cuentas no comparten fichas. Sin sesión solo se muestra el inicio de sesión',async()=>{
 for(const user of ['alice','bob']){
  const page=await fake(user).page();
  const data=page.props.children.find(c=>c.type==='english-client').props;
  if(user==='alice'){assert.equal(data.personal.length,104);assert(data.personal.every(c=>c.user_id===user&&c.status==='approved'));}else assert.equal(data.personal,undefined);
  assert(data.initialProgress.every(p=>p.user_id===user));
 }
 const guest=render(await fake(null).page());assert(guest.includes('Iniciar sesión')&&!guest.includes('EN901'));
});
test('Actualiza por usuario sin sobrescribir avances, rechaza accesos indebidos',async()=>{
 const {db,save}=fake();
 const old=await save(id(1),true);assert.equal(old.attempts,4);assert.equal(old.correct_count,3);assert.equal(old.level,3);
 const added=await save(id(2),false);assert.equal(added.attempts,1);assert.equal(Date.parse(added.next_review)-Date.parse(added.last_seen),300000);
 assert.equal((await save(id(903),true)).user_id,'alice');
 for(const n of [900,901,902])await assert.rejects(save(id(n),true));
 await assert.rejects(save(id(2),{user_id:'bob'}));await assert.rejects(fake('alice',false).save(id(1),true));await assert.rejects(fake(null).save(id(1),true));
 assert.equal(db.ec_progress.length,3);
});
test('La PWA retira la caché vieja del curso, sin tocar otros sitios ni interceptar datos privados',async()=>{
 const events={},removed=[];
 vm.runInNewContext(fs.readFileSync('public/sw-english.js','utf8'),{URL,caches:{delete:async k=>removed.push(k)},self:{addEventListener:(name,fn)=>events[name]=fn,location:{origin:'https://test.invalid'},clients:{claim(){}}}});
 let pending;events.activate({waitUntil:p=>pending=p});await pending;
 assert.deepEqual(removed,['english-coach-v1']);
 for(const path of ['/english','/english?_rsc=abc','/api/profile','/login']){
  events.fetch({request:{method:'GET',url:'https://test.invalid'+path},respondWith:()=>assert.fail('Private cached')});
 }
});
test('Solo el titular añade frases. Se rechazan duplicados, sin modificar el progreso', async()=>{
 const {db,add}=fake();
 const input=new FormData();
 input.set('en','  EN4!  '); input.set('es','Cambio'); input.set('user_id','bob');
 const before=JSON.stringify(db.ec_progress);
 const n=db.ec_concepts.length;
 assert.equal((await add(input)).status,'duplicate');
 assert.equal(db.ec_concepts.length,n);
 input.set('en','a'.repeat(301));
 assert.equal((await add(input)).status,'invalid');
 input.set('en','Call   the screen!');
 await assert.rejects(fake('bob').add(input));
 await assert.rejects(fake(null).add(input));
 const saved=await add(input);
 assert.equal(saved.status,'saved');
 assert.equal(saved.phrase.user_id,'alice');
 assert.equal(saved.phrase.en,'Call the screen!');
 input.set('en','call the screen.');
 assert.equal((await add(input)).status,'duplicate');
 assert.equal(db.ec_concepts.length,n+1);
 assert.equal(JSON.stringify(db.ec_progress),before);
});
test('La práctica filtrada utiliza únicamente la expresión seleccionada',()=>{
 const card=html(PracticeScreen,{selection:[personal[5]]});
 assert(card.includes("ES5") && card.includes("Quitar filtro") && card.includes("1 / 1"));
 assert(!card.includes("ES10") && !card.includes(">Escucha<"));
});
