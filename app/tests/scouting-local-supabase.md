# Local authentication/PostgREST evidence (synthetic only)

The runner uses PostgreSQL 17 in a fresh temporary cluster, the official GoTrue and PostgREST binaries, and a loopback proxy exposing `/auth/v1` and `/rest/v1`. Every JWT signing secret, service/anon key, account password and user ID is freshly generated for this disposable run. SMTP is deliberately unreachable on local loopback; no messages leave the computer. Do NOT supply production credentials or a production database.

Verified pinned binary releases (Linux AMD64):

- PostgreSQL native `@embedded-postgres/linux-x64@17.12.0-beta.19`: published npm integrity SHA512 `8N6O9R9fadbb8Fnab2DUwhjVr4zKck8+Z1kTuEKiMdPvlzySv1vVNZLCttsv3ErkIkDwvHq0eWBNi9kAmfrPcw==`. Extract into disposable folder and run package's `scripts/hydrate-symlinks.js`; use its `native/` as `GIFT_PG_NATIVE_ROOT`.
- GoTrue [v2.201.0](https://github.com/supabase/auth/releases/tag/v2.201.0) Linux amd64 tar.xz: SHA256 `6a2110cdb80b5931993e9def0c01c0e844d4aa5eef70753343d336c1dd87e63c`.
- PostgREST [v18.0](https://github.com/PostgREST/postgrest/releases/tag/v18.0) Linux static x86-64 tar.xz: SHA256 `28729c0247706677e65ceeeea73f39601eddcd86006721593c888dc031e93776`.

Place GoTrue `auth` and its bundled `migrations/` directory, plus `postgrest`, in the same disposable folder. Verify tarball checksums before extraction. No system install is needed. The Python script itself does not download any packages or access third-party endpoints.

Run from repository root:

```bash
GIFT_PG_NATIVE_ROOT=/tmp/scouting-native-pg/package/native \
GIFT_AUTH_REST_ROOT=/tmp/scouting-auth-rest \
LD_LIBRARY_PATH=/tmp/scouting-native-pg/package/native/lib \
python app/tests/scouting-local-supabase.py
```

Append a command (e.g. `node tests/scouting-gift-real-auth-evidence.test.mjs`) to run it in the same sandbox after smoke tests. Child starts in `app/`, with only synthetic Auth keys, loopback URL and a path to the optional local Stripe test evidence. Smoke purchases are cleared before launching child. Services stop and temporary cluster is removed in a finally block.

Validated on binaries above: three confirmed synthetic accounts, real password grants and verified getUser, rejection of wrong password, service-role-only gift RPC, wrong-account digest rejection, idempotent recipient claim, RLS visibility to recipient only, production-equivalent `tiene_acceso` grant for recipient only, one recipient enrollment outbox. This is real official GoTrue/PostgREST and PostgreSQL over loopback using a **minimal schema fixture**, not Supabase production/staging, and does not by itself prove deployment or Stripe live/Hub external delivery.
