// Only in-memory PostgreSQL WASM; never accesses Stripe/Supabase.
// PGLITE_MODULE may point to a pinned local @electric-sql/pglite v0.6.4 dist/index.js.
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const parts = (await read('./scouting-course-gifts.sql')).split('\n-- ASSERTIONS\n');
if (parts.length !== 2) throw new Error('Gift fixture separator missing');
const db = new PGlite();
try {
  for (const [label, sql] of [
    ['base fixture', await read('./course-purchase-outbox.sql')],
    ['gift fixture', parts[0]],
    ['legacy purchase migration', await read('../supabase/migrations/20261223111258_course_purchase_outbox.sql')],
    ['gift migration', await read('../supabase/migrations/20270101090000_scouting_course_gifts.sql')],
    ['gift regression tests', parts[1]]
  ]) {
    await db.exec(sql);
    console.log('PASS', label);
  }
} finally {
  await db.close();
}
