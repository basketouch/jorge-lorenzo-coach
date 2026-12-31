import os, ctypes as C, time, threading, pathlib, concurrent.futures, re
# The wrapper launches a private synthetic cluster and creates a unique test role.
# Do not point this harness at any existing database.
ROOT=pathlib.Path(__file__).resolve().parents[1]
role=os.environ.get('GIFT_PG_TEST_ROLE','')
port=os.environ.get('GIFT_PG_TEST_PORT','')
if not re.fullmatch(r'gift_test_[0-9a-f]{24}',role) or not re.fullmatch(r'[0-9]{4,5}',port):
 raise RuntimeError('Run tests/scouting-course-gifts-native.sh to create an isolated cluster')
LIB=pathlib.Path(os.environ['GIFT_PG_NATIVE_ROOT'])/'lib'/'libpq.so.5'
lib=C.CDLL(str(LIB))
conninfo=f'host=127.0.0.1 port={port} dbname=postgres user={role} connect_timeout=3'.encode()
def bind(name,restype,*args):
 f=getattr(lib,name); f.restype=restype; f.argtypes=args; return f
ptr=C.c_void_p; cp=C.c_char_p; i=C.c_int
connect=bind('PQconnectdb',ptr,cp); status=bind('PQstatus',i,ptr); error=bind('PQerrorMessage',cp,ptr); query=bind('PQexec',ptr,ptr,cp); result_status=bind('PQresultStatus',i,ptr); result_error=bind('PQresultErrorMessage',cp,ptr); clear=bind('PQclear',None,ptr); finish=bind('PQfinish',None,ptr); tuples=bind('PQntuples',i,ptr); fields=bind('PQnfields',i,ptr); value=bind('PQgetvalue',cp,ptr,i,i); null=bind('PQgetisnull',i,ptr,i,i)
class Db:
 def __init__(self):
  self.c=connect(conninfo)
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
d=Db()
if d.one("select current_user")!=role or d.one("select to_regclass('public.compras')") is not None:
 raise RuntimeError('Refusing to run against existing database')
parts=(ROOT/'tests/scouting-course-gifts.sql').read_text().split('\n-- ASSERTIONS\n')
for label,sql in [
 ('base fixture',(ROOT/'tests/course-purchase-outbox.sql').read_text()),
 ('gift fixture',parts[0]),
 ('legacy migration',(ROOT/'supabase/migrations/20261223111258_course_purchase_outbox.sql').read_text()),
 ('gift migration',(ROOT/'supabase/migrations/20270101090000_scouting_course_gifts.sql').read_text()),
 ('serial regression',parts[1])]:
 d.q(sql);print('PASS',label,flush=True)
d.q("truncate public.gift_recipient_events,public.course_gifts, public.gift_checkout_intents, public.compras,public.course_purchase_events,public.gift_revoked_sessions,public.gift_erased_sessions")
buyer='11111111-1111-1111-1111-111111111111'; recipient='22222222-2222-2222-2222-222222222222'; wrong='33333333-3333-3333-3333-333333333333'
intent='a'*64; digest='b'*64
d.q(f"insert into public.gift_checkout_intents(token_hash) values('{intent}')")
def register(s):return f"select public.register_paid_gift('{s}','{buyer}',6,'{intent}')"
def issue(s,t):
 gid=d.one(register(s)); assert d.one(f"select public.issue_course_gift('{gid}','{buyer}','{t}','{digest}',1,'Coach','Hola')")==gid
 return gid
def claim(t,r=recipient):return f"select public.claim_course_gift('{t}','{digest}',1,'{r}')"
def state(s):return d.q(f"select g.state,p.user_id::text from public.course_gifts g join public.compras p on p.id=g.compra_id where stripe_session_id='{s}'")[0]
def reset():d.q("truncate public.gift_recipient_events,public.course_gifts,public.compras,public.course_purchase_events,public.gift_revoked_sessions,public.gift_erased_sessions")
def simultaneous(first,second,expected_first,expected_second,label,first_admin=False,second_admin=False):
 a=Db(); b=Db()
 try:
  if not first_admin:a.q('set role service_role')
  if not second_admin:b.q('set role service_role')
  a.q('begin'); first_result=a.one(first)
  started=threading.Event()
  def do_second():
   started.set();return b.one(second)
  with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
   future=pool.submit(do_second);assert started.wait(1)
   # Check a real lock wait in a distinct PostgreSQL backend, not just Python scheduling.
   for _ in range(50):
    if d.one("select count(*)::text from pg_stat_activity where datname='postgres' and wait_event_type='Lock'")!='0':break
    time.sleep(.025)
   else:raise AssertionError(label+' second backend did not enter Lock wait')
   a.q('commit'); second_result=future.result(timeout=3)
  assert expected_first(first_result), (label,first_result)
  assert expected_second(second_result), (label,second_result)
  print('PASS', label, 'separate PostgreSQL backend observed Lock wait',flush=True)
 finally:
  a.close();b.close()
non_null=lambda x:x is not None
is_null=lambda x:x is None
is_true=lambda x:x=='t'
reset(); t='1'*64;gid=issue('compete',t)
simultaneous(claim(t,recipient),claim(t,wrong),non_null,is_null,'competing claim, different users')
assert state('compete')==['redeemed',recipient]
reset();gid=issue('retry',t)
simultaneous(claim(t),claim(t),non_null,non_null,'same-recipient simultaneous replay')
assert d.one("select count(*)::text from public.compras where user_id='"+recipient+"'")=='1'
assert d.one("select count(*)::text from public.gift_recipient_events")=='1'
reset()
simultaneous(register('payment'),"select public.revoke_course_gift('payment')",non_null,is_true,'payment vs revoke (payment first)')
assert state('payment')==['revoked',None]
reset()
simultaneous("select public.revoke_course_gift('payment')",register('payment'),is_true,non_null,'revoke vs payment (revoke first)')
assert state('payment')==['revoked',None]
reset();t2='2'*64;issue('gift-a',t);issue('gift-b',t2)
simultaneous(claim(t),claim(t2),non_null,is_null,'distinct gifts, same recipient')
assert state('gift-a')==['redeemed',recipient] and state('gift-b')==['issued',None]
assert d.one("select count(*)::text from public.gift_recipient_events")=='1'
reset();issue('gift',t)
normal=f"select public.register_paid_course('ordinary','{recipient}',6,null,false)"
simultaneous(normal,claim(t),lambda x:x=='f',is_null,'ordinary purchase wins, gift remains unconsumed')
assert state('gift')==['issued',None]
assert d.one("select count(*)::text from public.gift_recipient_events")=='0'
reset();issue('gift',t)
simultaneous(claim(t),normal,non_null,lambda x:x=='f','gift wins, later separately-paid ordinary purchase still records')
assert state('gift')==['redeemed',recipient]
assert d.one("select count(*)::text from public.compras where curso_id=6 and user_id='"+recipient+"'")=='2'
reset()
simultaneous(register('same-payment'),register('same-payment'),non_null,non_null,'duplicate payment events, one row')
assert d.one("select count(*)::text from public.compras where stripe_session_id='same-payment'")=='1'
assert d.one("select count(*)::text from public.course_gifts")=='1'
reset();issue('claim-revoke',t)
simultaneous(claim(t),"select public.revoke_course_gift('claim-revoke')",non_null,is_true,'claim vs revoke suppresses enrollment outbox')
assert state('claim-revoke')==['revoked',None]
assert d.one("select count(*)::text from public.gift_recipient_events where completed_at is not null and last_error='gift_revoked'")=='1'
reset();issue('revoke-claim',t)
simultaneous("select public.revoke_course_gift('revoke-claim')",claim(t),is_true,is_null,'revoke vs claim no enrollment event')
assert state('revoke-claim')==['revoked',None]
assert d.one("select count(*)::text from public.gift_recipient_events")=='0'
reset();issue('delete-first',t);assert d.one(claim(t)) is not None
delete_recipient=f"delete from auth.users where id='{recipient}' returning id::text"
simultaneous(delete_recipient,register('delete-first'),non_null,is_null,'recipient delete wins, paid replay blocked',first_admin=True)
assert d.one("select count(*)::text from public.gift_erased_sessions where session_id='delete-first'")=='1'
assert d.one("select count(*)::text from public.compras where stripe_session_id='delete-first'")=='0'
assert d.one("select public.revoke_course_gift('delete-first')")=='t'
d.q(f"insert into auth.users(id,email) values('{recipient}','recipient@example.invalid')")
reset();issue('register-first',t);assert d.one(claim(t)) is not None
simultaneous(register('register-first'),delete_recipient,non_null,non_null,'paid replay wins lock, recipient delete still tombstones',second_admin=True)
assert d.one(register('register-first')) is None
assert d.one("select count(*)::text from public.gift_erased_sessions where session_id='register-first'")=='1'
assert d.one("select count(*)::text from public.compras where stripe_session_id='register-first'")=='0'
reset()
d.q("truncate public.gift_checkout_rate_limits")
limiter=lambda x:f"select public.reserve_gift_checkout_attempt('{x}')"
client='a'*64
for _ in range(5):assert d.one(limiter(client))=='t'
simultaneous(limiter(client),limiter(client),is_true,lambda x:x=='f','concurrent sixth/seventh attempt per client')
assert d.one("select count::text from public.gift_checkout_rate_limits where scope='global'")=='6'
assert d.one("select count::text from public.gift_checkout_rate_limits where scope='client:"+client+"'")=='6'
d.q("truncate public.gift_checkout_rate_limits")
for j in range(39):assert d.one(limiter(f'{j:064x}'))=='t'
simultaneous(limiter('a'*64),limiter('b'*64),is_true,lambda x:x=='f','concurrent 40th/41st attempts distributed global')
assert d.one("select count::text from public.gift_checkout_rate_limits where scope='global'")=='40'
assert d.one("select sum(count)::text from public.gift_checkout_rate_limits where scope like 'client:%'")=='40'
print('PASS all native PostgreSQL concurrency assertions')
d.close()
