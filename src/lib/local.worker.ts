import { PGlite } from '@electric-sql/pglite';
import { worker } from '@electric-sql/pglite/worker';
import bankWeek from '../../scripts/install-bank-week.sql?raw';
import { LOCAL_ID } from './localId';

// The worker elects a single database owner across tabs using Web Locks.
// These migrations are build assets. User-supplied SQL is never executed.
const scripts = import.meta.glob('../../supabase/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
void worker({
  init: async () => {
    const db = await PGlite.create('idb://bankprep-local-v3');
    await db.transaction(async (tx) => {
      await tx.exec('create table if not exists local_migrations(name text primary key)');
      const applied = new Set(
        (await tx.query<{ name: string }>('select name from local_migrations')).rows.map((r) => r.name),
      );
      if (!applied.size)
        await tx.exec(`
      create role anon nologin;
      create role authenticated nologin;
      create schema auth;
      create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);
      create function auth.uid() returns uuid language sql stable as $$ select '${LOCAL_ID}'::uuid $$;
    `);
      for (const path of Object.keys(scripts).sort()) {
        if (applied.has(path)) continue;
        await tx.exec(scripts[path]);
        await tx.query('insert into local_migrations values ($1)', [path]);
      }
      if (!applied.size) {
        await tx.query('insert into auth.users(id,raw_user_meta_data) values($1,$2)', [
          LOCAL_ID,
          { display_name: 'Aspirant' },
        ]);
        await tx.exec(bankWeek);
      }
    });
    return db;
  },
});
