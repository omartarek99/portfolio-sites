import 'server-only'
import { neon, type NeonQueryFunction } from '@neondatabase/serverless'

/** 'team' is a Vizo team member: a client account the admin promoted. It opens the team dashboard. */
type Role = 'admin' | 'team' | 'client'
export type User = { id: string; email: string; name: string; role: Role }
export const STATUSES = ['todo', 'doing', 'review', 'done'] as const
export type Status = (typeof STATUSES)[number]
/** Columns of the team's own task board (separate from client milestones). */
export const TASK_STATUSES = ['todo', 'doing', 'done'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

/** The admin and the team: the only people who see the team dashboard. */
export const isStaff = (user: Pick<User, 'role'>) => user.role === 'admin' || user.role === 'team'

export async function listClients() {
  const sql = await db()
  return (await sql`select id, name, email from users where role = 'client' order by name`) as {
    id: string
    name: string
    email: string
  }[]
}

/**
 * A schema change that several server processes may make at the same moment (a build prerenders pages in
 * parallel) can lose the race on its first run ("tuple concurrently updated"). Try again once, then
 * accept that another process finished it.
 */
async function settle(change: () => PromiseLike<unknown>) {
  try {
    await change()
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 400))
    await change()
  }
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
    // Also holds every other cap (limits.ts), so it is looked up often.
    await settle(() => sql`create index if not exists login_attempts_key on login_attempts (key, at)`)
    // Enquiries from people without an account.
    await sql`create table if not exists leads (id text primary key, name text not null, contact text not null, details text not null, created timestamptz not null default now())`
    // 'requested' (sent by a client, unanswered), 'active' or 'declined'.
    await sql`alter table projects add column if not exists status text not null default 'active'`
    // The team's task board. A task can point at a client project; deleting the project or the person keeps the task.
    await sql`create table if not exists tasks (id text primary key, title text not null, detail text not null default '', status text not null default 'todo', assignee_id text references users(id) on delete set null, project_id text references projects(id) on delete set null, due date, created_by text references users(id) on delete set null, created timestamptz not null default now(), updated timestamptz not null default now())`
    await sql`create table if not exists showcase (id text primary key, category text not null, title text not null, body text not null default '', url text not null default '', image text not null, created timestamptz not null default now())`
    // Private notes on a customer's request: only the admin and the team ever see them.
    // Every picture and video of a showcase item (JSON array of URLs); `image` stays the cover.
    await sql`alter table showcase add column if not exists files text not null default '[]'`
    // Built-in work (kept in code) the admin hid from Recent work, by its key (see builtin-work.ts).
    await sql`create table if not exists showcase_hidden (key text primary key)`
    await sql`create table if not exists notes (id text primary key, project_id text not null references projects(id) on delete cascade, author_id text references users(id) on delete set null, body text not null, created timestamptz not null default now())`
    // How far along a project is (0-100), set by the admin; milestones show the detail.
    await sql`alter table projects add column if not exists progress int not null default 0`
    // Which service a customer asked for (one of SERVICES); older requests only say it in the blurb.
    await sql`alter table projects add column if not exists service text`
    // How the customer wants to be reached about this request.
    await sql`alter table projects add column if not exists phone text`
    await sql`alter table projects add column if not exists email text`
    // Raised to end every session of an account at once (password change, sign out everywhere).
    await settle(() => sql`alter table users add column if not exists session_version int not null default 0`)
    // One row per file token issued to a visitor, to cap uploads per hour.
    await settle(() => sql`create table if not exists upload_log (at timestamptz not null default now())`)
  })().catch((error) => {
    ready = undefined
    throw error
  })
  await ready
  return sql
}
