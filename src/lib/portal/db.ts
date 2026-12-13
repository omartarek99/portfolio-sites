import 'server-only'
import { neon, type NeonQueryFunction } from '@neondatabase/serverless'

type Role = 'admin' | 'client'
export type User = { id: string; email: string; name: string; role: Role }
export const STATUSES = ['todo', 'doing', 'review', 'done'] as const
export type Status = (typeof STATUSES)[number]

export async function listClients() {
  const sql = await db()
  return (await sql`select id, name, email from users where role = 'client' order by name`) as {
    id: string
    name: string
    email: string
  }[]
}

let client: NeonQueryFunction<false, false> | undefined
let ready: Promise<void> | undefined

/** Postgres (DATABASE_URL). Tables are created on first use, so there is nothing to migrate. */
export async function db() {
  client ??= neon(process.env.DATABASE_URL!)
  const sql = client
  ready ??= (async () => {
    await sql`create table if not exists users (id text primary key, email text unique not null, name text not null, pass text not null, role text not null, created timestamptz not null default now())`
    await sql`create table if not exists projects (id text primary key, name text not null, blurb text not null default '', client_id text references users(id), created timestamptz not null default now())`
    await sql`create table if not exists milestones (id text primary key, project_id text not null references projects(id) on delete cascade, title text not null, detail text not null default '', status text not null default 'todo', due date, created timestamptz not null default now(), updated timestamptz not null default now())`
    await sql`create table if not exists messages (id text primary key, project_id text not null references projects(id) on delete cascade, milestone_id text references milestones(id) on delete set null, author_id text not null references users(id), body text not null, created timestamptz not null default now())`
    await sql`alter table messages add column if not exists event text`
    await sql`create table if not exists login_attempts (key text not null, at timestamptz not null default now())`
    // Enquiries from people without an account.
    await sql`create table if not exists leads (id text primary key, name text not null, contact text not null, details text not null, created timestamptz not null default now())`
    // 'requested' (sent by a client, unanswered), 'active' or 'declined'.
    await sql`alter table projects add column if not exists status text not null default 'active'`
  })().catch((error) => {
    ready = undefined
    throw error
  })
  await ready
  return sql
}
