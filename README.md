# Database Operations Center

A Dynatrace app that gives DBAs a single command center for SQL Server estates
monitored via the Dynatrace `microsoft-sql` extension.

It rebuilds the extension's classic dashboards as a native Strato app, plus a
DPA-style wait-analysis tab and a database-host inventory tab, all backed by
Smartscape entities (`sql:*`) and `sql-server.*` metrics / logs.

## What it does

The app is a single page with three tabs:

### 1. SQL Server Overview (`/`)
Estate-level inventory and headline metrics:
- Inventory KPI tiles: hosts, instances, databases, agents, availability
  groups, replicas, availability databases.
- User-connections trend (top 20 instances).
- Transactions per database (top 20).
- Oldest backups table (highest `backup.age` across databases).
- Per-instance roll-up of CPU user time and memory.
- Largest database files, sourced from the `largest_files` log event group.

### 2. Wait Analysis (`/wait-analysis`)
Native rebuild of the "Microsoft SQL Wait Dashboard" plus DPA-style extras.
Sourced from `event.group == "query_wait_stats"` logs ingested by the
extension's `query_wait_stats` subgroup:
- Total / average / max wait-time KPIs.
- Wait-category donut and bar charts.
- Top SQL by total wait time, with a per-row **Detail** action that opens a
  modal showing the full statement text and wait-category breakdown.

### 3. DB Hosts (`/db-hosts`)
Hosts running a database engine detected by OneAgent, discovered by scanning
each `dt.entity.process_group_instance.softwareTechnologies` array for known
DB tokens (`MICROSOFT_SQL_SERVER`, `ORACLE_DB`, `POSTGRES`, `MYSQL`, `MARIADB`,
`MONGO_DB`, `DB2`). Per host:
- CPU, memory, disk, and network metrics from the host entity.
- Process-level context from the matching process group instances.

A global **FilterBar** in the page header drives the time range and the
server / instance / database filters used on the Wait Analysis and Overview
log queries.

## Architecture at a glance

- React 18 + Strato (`@dynatrace/strato-components`, `strato-components-preview`).
- Routing via `react-router-dom`.
- Data fetched through `@dynatrace-sdk/react-hooks` `useDql`.
- Global state (timeframe + filters) lives in `ui/app/state/AppContext.tsx`.
- DQL helpers in `ui/app/lib/dql.ts`; cell renderers in `ui/app/lib/cells.tsx`.

Required app scopes (declared in `app.config.json`):
`storage:logs:read`, `storage:metrics:read`, `storage:entities:read`,
`storage:buckets:read`, `storage:events:read`.

## Prerequisites

- Node.js >= 18.
- A Dynatrace tenant with the `microsoft-sql` extension (custom SQL Server
  extension this app is built against) installed and ingesting.
- Dynatrace App Toolkit (`dt-app`) — installed automatically as a dev
  dependency.
- Permissions on the tenant to develop / deploy apps:
  - `app-engine:apps:run`
  - `app-engine:apps:install`
  - plus the data-read scopes listed above.

## Install

```bash
npm install
```

## Configure the target tenant

Edit `app.config.json` and set `environmentUrl` to your tenant:

```json
{
    "environmentUrl": "https://<your-tenant>.apps.dynatrace.com",
    "app": {
        "name": "Database Operations Center",
        "id": "my.dba.command.center",
        "version": "0.1.45",
        ...
    }
}
```

The `app.id` (`my.dba.command.center`) must be unique per tenant. Change it
if you intend to deploy alongside another copy.

## Run locally

```bash
npm start
```

`dt-app dev` opens a browser tab against your configured tenant and serves
the app with hot reload. You'll be prompted to sign in on first run.

## Build

```bash
npm run build
```

Produces a deployable bundle under `dist/`.

## Upload / deploy to a tenant

The Dynatrace App Toolkit handles upload and version management.

1. **Sign in to the target tenant** (browser window opens):
   ```bash
   npx dt-app login
   ```
   Or rely on `dt-app dev` / `dt-app deploy` to prompt on first use.

2. **Confirm the target tenant** is set in `app.config.json`
   (`environmentUrl`).

3. **Bump the version** in `app.config.json` (`app.version`) before each
   deploy — tenants reject re-uploads of an existing version.

4. **Deploy:**
   ```bash
   npm run deploy
   ```
   This runs `dt-app deploy`, which builds and uploads the bundle, then
   installs / updates the app on the tenant.

5. **Open the app** from the tenant launcher (search for
   _"Database Operations Center"_) or directly at
   `https://<tenant>/ui/apps/my.dba.command.center`.

### Updating an existing install

```bash
npm run update
```

### Uninstalling

```bash
npm run uninstall
```

### Useful info

```bash
npm run info   # shows the configured tenant + app metadata
npm run help   # full dt-app CLI help
```

## Notes

- The app assumes the `microsoft-sql` extension's metric and log schema
  (event groups: `query_wait_stats`, `largest_files`, etc., and metrics
  named `sql-server.*`). If you point it at a tenant without that extension
  installed, tiles will render empty.
- Filters in the FilterBar apply only to log-sourced queries (Wait Analysis,
  largest files). Entity / metric queries on the Overview tab are estate-wide
  by design.
