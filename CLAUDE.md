# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Family task manager for 5 people (Mama, Daddy, Sasha, James, William). No authentication — on first visit the user picks their name; the choice is stored in `localStorage`. All task data lives in Supabase with real-time sync across all open tabs/devices.

## Roles

| Role | Members | Capabilities |
|---|---|---|
| Assigner | Mama, Daddy, Sasha | Assign tasks to anyone, toggle any task complete, delete tasks, see all views |
| Viewer | James, William | View all tasks, toggle only tasks assigned to themselves; no assign/delete |

The role is derived from `ASSIGNERS` (a `Set`) in `app.js`. The "New Task" button, "Assigned By Me" filter, and delete buttons are hidden for viewers. Viewer checkboxes are `disabled` on tasks not assigned to them. The form submit handler also guards with `isAssigner()` as a backstop.

## Deployment

- **Hosting**: Cloudflare Pages (static site, no build step)
- **Backend**: Supabase at `https://vuytmtdofkexkqiagtng.supabase.co`

To deploy: push to `main` — Cloudflare Pages deploys automatically.  
To preview locally: `npx serve .` or open `index.html` directly in a browser.

## Architecture

Single-page static app: `index.html` + `style.css` + `app.js`. No framework, no bundler, no build step. Supabase JS client loaded from CDN.

On load, `app.js` checks `localStorage` for the current user. If not set, it shows the picker screen. Once a name is chosen it is saved to `localStorage` and the app screen is shown — the Supabase client is initialized at that point.

## Database Setup

Run this SQL once in the Supabase SQL editor:

```sql
create table tasks (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  description text,
  due_date    date,
  assigned_to text not null,
  created_by  text not null,
  completed   boolean not null default false,
  created_at  timestamptz not null default now()
);

-- Allow the anon key full access (no login required)
alter table tasks enable row level security;
create policy "public access" on tasks for all using (true) with check (true);
```

Also enable **Realtime** on the `tasks` table in the Supabase dashboard (Database → Replication → tasks).

## Code Conventions

- Vanilla JS only — no frameworks, no bundler
- Family members list is `FAMILY_MEMBERS` constant in `app.js`; update it there if membership changes
- `app.js` is organized in sections: Init → DB helpers → Real-time → UI rendering → Event handlers
- Always use `esc()` when interpolating user data into HTML to prevent XSS
- Parse `due_date` as `task.due_date + 'T00:00:00'` (local midnight) to avoid UTC off-by-one on date display
