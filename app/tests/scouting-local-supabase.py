#!/usr/bin/env python3
# Synthetic local Supabase-compatible stack only; no Docker, cloud, or external mail.
import re,pathlib,os,ctypes as C,sys,subprocess,tempfile,shutil,secrets,socket,time,threading,hashlib,hmac,base64,json,http.client,urllib.request,urllib.error,contextlib
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import urllib.parse
ROOT=pathlib.Path(__file__).resolve().parents[1]
PGROOT=pathlib.Path(os.environ['GIFT_PG_NATIVE_ROOT']).resolve()
AUTHROOT=pathlib.Path(os.environ['GIFT_AUTH_REST_ROOT']).resolve()
lib=C.CDLL(str(PGROOT/'lib'/'libpq.so.5'))
def bind(name,restype,*args):
 f=getattr(lib,name); f.restype=restype; f.argtypes=args; return f
ptr=C.c_void_p; cp=C.c_char_p; i=C.c_int
connect=bind('PQconnectdb',ptr,cp); status=bind('PQstatus',i,ptr); error=bind('PQerrorMessage',cp,ptr); query=bind('PQexec',ptr,ptr,cp); result_status=bind('PQresultStatus',i,ptr); result_error=bind('PQresultErrorMessage',cp,ptr); clear=bind('PQclear',None,ptr); finish=bind('PQfinish',None,ptr); tuples=bind('PQntuples',i,ptr); fields=bind('PQnfields',i,ptr); value=bind('PQgetvalue',cp,ptr,i,i); null=bind('PQgetisnull',i,ptr,i,i)
class Db:
 def __init__(self):
  self.c=connect(CONNINFO.encode())
  if status(self.c)!=0: raise RuntimeError(error(self.c).decode())
 def q(self,sql):
  r=query(self.c,sql.encode())
  try:
   if not r or result_status(r) not in [1,2]: raise RuntimeError(result_error(r).decode() if r else error(self.c).decode())
   rows=[[None if null(r,j,k) else value(r,j,k).decode() for k in range(fields(r))] for j in range(tuples(r))]
   return rows
  finally:
   if r:clear(r)
 def one(self,sql): return self.q(sql)[0][0]
 def close(self):finish(self.c)

def port():
 with socket.socket() as s:
  s.bind(('127.0.0.1',0))
  return s.getsockname()[1]
def b64(x):
 return base64.urlsafe_b64encode(x).rstrip(b'=').decode()
def jwt(secret,role):
 hdr=b64(b'{"alg":"HS256","typ":"JWT"}')
 payload=b64(json.dumps({'role':role,'iss':'supabase','aud':'authenticated','iat':int(time.time()),'exp':int(time.time())+3600},separators=(',',':')).encode())
 return hdr+'.'+payload+'.'+b64(hmac.new(secret.encode(),(hdr+'.'+payload).encode(),hashlib.sha256).digest())
def request_json(url, method='GET', token=None, body=None, headers=None, expect=200):
 h={'Content-Type':'application/json'}
 if token: h['Authorization']='Bearer '+token;h['apikey']=token
 if headers:h.update(headers)
 r=urllib.request.Request(url,method=method,headers=h,data=json.dumps(body).encode() if body is not None else None)
 try:
  with urllib.request.urlopen(r,timeout=10) as res:status=res.status;raw=res.read()
 except urllib.error.HTTPError as e:status=e.code;raw=e.read()
 if status not in ([expect] if isinstance(expect,int) else expect):
  # All responses are synthetic; show diagnostic status only except JSON error text.
  raise AssertionError(f'Unexpected HTTP {status} expected {expect} at {urllib.parse.urlsplit(url).path}: {raw[:500]!r}')
 return json.loads(raw) if raw else None

def ready(url, proc, logs):
 for _ in range(120):
  if proc.poll() is not None:break
  try:
   with urllib.request.urlopen(url,timeout=.3) as r:
    if r.status in (200,204):return
  except Exception:time.sleep(.15)
 raise RuntimeError(f'Service not ready {url}; log:\n'+pathlib.Path(logs).read_text()[-3000:])

def proxy(auth_port,rest_port):
 class Handler(BaseHTTPRequestHandler):
  def log_message(self,*_):pass
  def forward(self):
   dest=None
   for prefix,target in [('/auth/v1',auth_port),('/rest/v1',rest_port)]:
    if self.path.startswith(prefix+'/') or self.path.split('?')[0]==prefix:
     dest=(target,self.path[len(prefix):] or '/');break
   if not dest:self.send_error(404);return
   c=http.client.HTTPConnection('127.0.0.1',dest[0],timeout=30)
   try:
    headers={k:v for k,v in self.headers.items() if k.lower() not in ('host','connection','content-length','transfer-encoding')}
    raw=self.rfile.read(int(self.headers.get('Content-Length',0))) or None
    c.request(self.command,dest[1],body=raw,headers=headers)
    r=c.getresponse();data=r.read()
    self.send_response(r.status)
    for k,v in r.getheaders():
     if k.lower() not in ('connection','content-length','transfer-encoding','date','server'):self.send_header(k,v)
    self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
   finally:c.close()
  do_GET=do_POST=do_PATCH=do_PUT=do_DELETE=do_OPTIONS=do_HEAD=forward
 srv=ThreadingHTTPServer(('127.0.0.1',0),Handler)
 threading.Thread(target=srv.serve_forever,daemon=True).start()
 return srv

fixture="\ncreate role postgres;\ncreate role anon;\ncreate role authenticated;\ncreate role service_role bypassrls;\ncreate role authenticator noinherit login;\ngrant anon,authenticated,service_role to authenticator;\ncreate schema auth;\ncreate table public.cursos(id integer primary key,slug text not null unique,titulo text,stripe_price_id text,activo boolean default true,precio numeric default 120);\ncreate table public.compras(id serial primary key,user_id uuid references auth.users(id) on delete cascade,curso_id integer references public.cursos(id),stripe_session_id text unique,created_at timestamptz default now());\ncreate table public.usuarios(id uuid primary key references auth.users(id),email text,nombre text,apellido text,updated_at timestamptz not null default now());\ncreate table public.newsletter_subscribers(email text,status text);\ninsert into public.cursos(id,slug,titulo) values(6,'scouting-del-analisis-al-plan-de-partido','Scouting');\ngrant usage on schema public to anon,authenticated,service_role;\ngrant select on public.cursos to anon,authenticated,service_role;\ngrant select,insert,update on public.compras,public.usuarios to service_role;\ngrant usage,select on sequence compras_id_seq to service_role;\nalter table public.compras enable row level security;\ncreate policy self_purchase on public.compras for select to authenticated using(user_id=auth.uid());\ngrant select on public.compras to authenticated;\ngrant usage on schema auth to authenticated;\ngrant execute on function auth.uid() to authenticated;\n"
# Auth migration must precede references to auth.users; roles/schema created first.

def main():
 global CONNINFO
 pg_port,auth_port,rest_port,admin_port=port(),port(),port(),port()
 role='gift_test_'+secrets.token_hex(12)
 secret=secrets.token_hex(48)
 key=secrets.token_bytes(32)
 password='LocalSynthetic1!'+secrets.token_hex(8)
 env={'PATH':os.environ.get('PATH','/usr/bin:/bin'),'LD_LIBRARY_PATH':str(PGROOT/'lib'),'HOME':os.environ.get('HOME','/tmp'),'LANG':'C.UTF-8'}
 with tempfile.TemporaryDirectory(prefix='gift-local-supabase-') as tmp:
  work=pathlib.Path(tmp);proc=[];server=None;pg_started=False
  state=work/'data'
  def pg(*args,**kw):
   return subprocess.run([str(PGROOT/'bin'/args[0]),*map(str,args[1:])],env=env,check=True,**kw)
  def spawn(label,cmd,e):
   path=work/(label+'.log')
   f=path.open('wb')
   p=subprocess.Popen(cmd,env=e,stdout=f,stderr=subprocess.STDOUT);proc.append((p,f))
   return p,path
  try:
   pg('initdb','-D',state,'-U',role,'--auth=trust','--no-locale','--encoding=UTF8',stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
   pg('pg_ctl','-D',state,'-l',work/'pg.log','-o',f"-c unix_socket_directories='' -h 127.0.0.1 -p {pg_port} -c fsync=off -c synchronous_commit=off -c full_page_writes=off",'-w','start',stdout=subprocess.DEVNULL)
   pg_started=True
   CONNINFO=f'host=127.0.0.1 port={pg_port} dbname=postgres user={role} connect_timeout=3'
   d=Db()
   assert d.one('select current_user')==role
   # Only in newly initialized cluster.
   roles,rest_fixture=fixture.split('create table public.cursos',1)
   d.q(roles)
   admin_uri=f'postgresql://{role}@127.0.0.1:{pg_port}/postgres?sslmode=disable&search_path=auth'
   server=proxy(auth_port,rest_port); base=f'http://127.0.0.1:{server.server_port}'
   auth_env=env|{'GOTRUE_DB_DRIVER':'postgres','GOTRUE_DB_DATABASE_URL':admin_uri,'GOTRUE_DB_NAMESPACE':'auth',
      'GOTRUE_DB_MIGRATIONS_PATH':str(AUTHROOT/'migrations'),'GOTRUE_API_HOST':'127.0.0.1','PORT':str(auth_port),
      'API_EXTERNAL_URL':base+'/auth/v1','GOTRUE_SITE_URL':base,'GOTRUE_JWT_SECRET':secret,
      'GOTRUE_JWT_EXP':'3600','GOTRUE_JWT_AUD':'authenticated','GOTRUE_JWT_DEFAULT_GROUP_NAME':'authenticated',
      'GOTRUE_JWT_ADMIN_ROLES':'service_role','GOTRUE_EXTERNAL_EMAIL_ENABLED':'true','GOTRUE_MAILER_AUTOCONFIRM':'true',
      'GOTRUE_EXTERNAL_PHONE_ENABLED':'false','GOTRUE_SMTP_HOST':'127.0.0.1','GOTRUE_SMTP_PORT':'1'}
   migration=subprocess.run([str(AUTHROOT/'auth'),'migrate'],env=auth_env,capture_output=True,text=True,cwd=AUTHROOT)
   if migration.returncode:raise RuntimeError('Auth migrate failed:'+migration.stderr[-3000:]+migration.stdout[-3000:])
   auth,auth_log=spawn('auth',[str(AUTHROOT/'auth'),'serve'],auth_env)
   ready(f'http://127.0.0.1:{auth_port}/health',auth,auth_log)
   d.q('create table public.cursos'+rest_fixture)
   d.q('''create function public.tiene_acceso(p_curso_id integer) returns boolean language sql stable security definer set search_path = '' as $$
     select exists(select 1 from public.compras where user_id=auth.uid() and curso_id=p_curso_id)
   $$;
   revoke all on function public.tiene_acceso(integer) from public,anon;
   grant execute on function public.tiene_acceso(integer) to authenticated;''')
   d.q((ROOT/'supabase/migrations/20261223111258_course_purchase_outbox.sql').read_text())
   d.q((ROOT/'supabase/migrations/20270101090000_scouting_course_gifts.sql').read_text())
   evidence=pathlib.Path(os.environ.get('STRIPE_TEST_EVIDENCE_FILE',str(ROOT.parents[1]/'scouting-stripe-test-evidence-selected.json'))).resolve()
   if evidence.exists():
    item=json.loads(evidence.read_text())['gift']['lineItems'][0]['price']
    price=item['id']
    if item.get('livemode') is not False or not re.fullmatch(r'price_[A-Za-z0-9_]+',price):
     raise RuntimeError('Refusing non-test price fixture')
    d.q("update public.cursos set stripe_price_id='"+price+"' where id=6")
   rest_env=env|{'PGRST_DB_URI':f'postgresql://authenticator@127.0.0.1:{pg_port}/postgres?sslmode=disable',
     'PGRST_DB_ANON_ROLE':'anon','PGRST_DB_SCHEMAS':'public','PGRST_JWT_SECRET':secret,
     'PGRST_SERVER_HOST':'127.0.0.1','PGRST_SERVER_PORT':str(rest_port),'PGRST_ADMIN_SERVER_PORT':str(admin_port)}
   rest,rest_log=spawn('rest',[str(AUTHROOT/'postgrest')],rest_env)
   ready(f'http://127.0.0.1:{admin_port}/ready',rest,rest_log)
   service=jwt(secret,'service_role');anon=jwt(secret,'anon')
   auth_base=base+'/auth/v1';rest_base=base+'/rest/v1'
   profiles={}
   for label in ('buyer','recipient','wrong'):
    email='smoke-'+label+'@example.invalid'
    user=request_json(auth_base+'/admin/users','POST',service,{'email':email,'password':password,'email_confirm':True},expect=[200,201])
    profile=request_json(auth_base+'/token?grant_type=password','POST',anon,{'email':email,'password':password})
    u=request_json(auth_base+'/user','GET',profile['access_token'])
    assert u['id']==user['id'] and u['email']==email and u['email_confirmed_at']
    profiles[label]=(user['id'],profile['access_token'])
   print('PASS official GoTrue create confirmed synthetic accounts, sign in, and verified getUser x3',flush=True)
   request_json(auth_base+'/token?grant_type=password','POST',anon,{'email':'smoke-wrong@example.invalid','password':'deliberately-incorrect'},expect=[400,401])
   print('PASS real GoTrue wrong password rejected',flush=True)
   intent=hashlib.sha256(secrets.token_bytes(32)).hexdigest(); token=hashlib.sha256(secrets.token_bytes(32)).hexdigest()
   sess='cs_test_local_'+secrets.token_hex(12)
   request_json(rest_base+'/gift_checkout_intents','POST',service,{'token_hash':intent},expect=201)
   rpc=lambda n,args,t=service,expect=200:request_json(rest_base+'/rpc/'+n,'POST',t,args,expect=expect)
   gift=rpc('register_paid_gift',{'p_session_id':sess,'p_buyer_id':profiles['buyer'][0],'p_course_id':6,'p_intent_hash':intent})
   emailhash=lambda label:hmac.new(key,('scouting-gift:'+gift+':smoke-'+label+'@example.invalid').encode(),hashlib.sha256).hexdigest()
   rpc('issue_course_gift',{'p_gift_id':gift,'p_buyer_id':profiles['buyer'][0],'p_token_hash':token,
       'p_email_hash':emailhash('recipient'),'p_email_key_version':1,'p_recipient_name':'Coach','p_dedication':'Synthetic'})
   args={'p_token_hash':token,'p_email_hash':emailhash('recipient'),'p_email_key_version':1,'p_recipient_id':profiles['recipient'][0]}
   rpc('claim_course_gift',args,profiles['recipient'][1],expect=[401,403,404])
   assert rpc('claim_course_gift',args|{'p_recipient_id':profiles['wrong'][0],'p_email_hash':emailhash('wrong')}) is None
   result=rpc('claim_course_gift',args); assert result['gift_id']==gift and result['course_id']==6
   assert rpc('claim_course_gift',args)==result
   assert request_json(rest_base+'/compras?select=id',token=profiles['buyer'][1])==[]
   assert len(request_json(rest_base+'/compras?select=id',token=profiles['recipient'][1]))==1
   assert request_json(rest_base+'/compras?select=id',token=profiles['wrong'][1])==[]
   assert len(request_json(rest_base+'/gift_recipient_events?select=gift_id',token=service))==1
   assert rpc('tiene_acceso',{'p_curso_id':6},profiles['recipient'][1]) is True
   assert rpc('tiene_acceso',{'p_curso_id':6},profiles['buyer'][1]) is False
   assert rpc('tiene_acceso',{'p_curso_id':6},profiles['wrong'][1]) is False
   print('PASS official PostgREST service-only RPC, verified-account HMAC denial, one grant, RLS recipient only and one outbox event',flush=True)
   # Optional child command runs inside same private loopback sandbox with only temporary credentials.
   if len(sys.argv)>1:
    child_env=os.environ.copy()
    # Do not expose production tokens to a child process; only explicit synthetic values and standard runtime path.
    child_env={k:v for k,v in child_env.items() if k in ('PATH','HOME','LANG','TMPDIR','NODE_OPTIONS','DISPLAY','XDG_RUNTIME_DIR')}
    child_env.update({'GIFT_AUTH_TEST_URL':base,'GIFT_AUTH_TEST_ANON_KEY':anon,'GIFT_AUTH_TEST_SERVICE_KEY':service,
      'STRIPE_TEST_EVIDENCE_FILE':str(evidence),
      'NEXT_PUBLIC_SUPABASE_URL':base,'NEXT_PUBLIC_SUPABASE_ANON_KEY':anon,'SUPABASE_SERVICE_ROLE_KEY':service,
      'SCOUTING_GIFT_EMAIL_HMAC_V1':b64(key),'GIFT_TEST_PASSWORD':password,
      'GIFT_TEST_BUYER_EMAIL':'buyer@example.invalid','GIFT_TEST_RECIPIENT_EMAIL':'recipient@example.invalid',
      'GIFT_TEST_WRONG_EMAIL':'wrong@example.invalid','GIFT_TEST_DB_PORT':str(pg_port),'GIFT_TEST_DB_ROLE':role})
    # Remove synthetic smoke purchase so the child can exercise an entirely fresh gift path.
    d.q("truncate public.gift_recipient_events,public.course_gifts,public.gift_checkout_intents,public.compras,public.course_purchase_events,public.gift_revoked_sessions,public.gift_erased_sessions")
    subprocess.run(sys.argv[1:],env=child_env,check=True,cwd=ROOT)
   d.close()
  except Exception:
   # Only local synthetic test errors. Avoid response tokens or request headers.
   if (work/'auth.log').exists():print((work/'auth.log').read_text()[-1800:],file=sys.stderr)
   raise
  finally:
   if server:server.shutdown();server.server_close()
   for p,f in reversed(proc):
    p.terminate()
    with contextlib.suppress(subprocess.TimeoutExpired):p.wait(timeout=3)
    if p.poll() is None:p.kill();p.wait()
    f.close()
   if pg_started:
    with contextlib.suppress(Exception):pg('pg_ctl','-D',state,'-m','immediate','-w','stop',stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
if __name__=='__main__':main()
