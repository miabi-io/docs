---
sidebar_position: 3
title: Creating a Template
description: Author a versioned marketplace template with user inputs and managed databases, and contribute it to the official catalog.
---

# Creating a Template

A marketplace template packages an app (and the databases it needs) into a **versioned, one-click
install** with **user inputs**. Templates use the same `miabi.io/v1` engine as
[GitOps manifests](/cicd/gitops) — the difference is the `Template` wrapper, which adds an
`inputs` form and template variables so a user can install without editing YAML.

## Anatomy of a template

A template is a single `template.yaml`. Besides `apiVersion: miabi.io/v1` and `kind: Template`, it
has these top-level sections, all optional except `metadata`:

- **`metadata`** — catalog identity: `name` (the lowercase handle, `^[a-z0-9][a-z0-9-]*$`),
  `displayName`, `version`, description, category, icon, homepage, author, tags, minMiabi. Unknown
  fields are rejected — there is no `slug` key.
- **`inputs`** — the fields the installer prompts for (with validation, defaults, and secret
  generation). Types are `string`, `password`, `bool`, `select` (with `options`), `number`, and
  `secret` (see [Workspace secrets](#workspace-secrets)).
- **`databases`** — managed databases provisioned alongside the app (see
  [below](#databases)).
- **`volumes`** — managed volumes created before the applications start, each just a `name`. An app
  mounts one with `mounts: [{ volume: <name>, path: /data }]`.
- **`configs`** — configuration files created and mounted into the app (see
  [below](#shipping-configuration-files)).
- **`stack`** — shared `env`, `secretEnv`, `description` and `annotations` for a
  [stack](/applications/stacks). A template with more than one application is always installed
  as a stack; declaring `stack` makes a single-app template one too.
- **`applications`** — the app(s) to deploy, with their image, tag, `command`, `entrypoint`, env,
  secretEnv, ports, mounts, resources, healthcheck, `restartPolicy` (`no`, `always`,
  `unless-stopped` or `on-failure`), `strategy`, and `when` to make the app
  [optional](#optional-applications).
  `command` replaces the image's `CMD`; `entrypoint` replaces its `ENTRYPOINT`, and `[""]` clears it
  (requires Miabi 1.10.36). Both are lists, as in Compose.
  `strategy: recreate` stops the running container before starting the new one, for an app that
  can't share its data volume with a second copy (Git forges, single-node databases); the default,
  `rolling`, starts the new one first. Canary is set per install in the console. Requires Miabi
  1.10.37.
- **`jobs`** — migrations, follow-ups and scheduled tasks that run in an app's context (see
  [below](#jobs)). Requires Miabi 1.10.40.
- **`routes`** — public routes created at install, each pointing an app's port at a hostname the
  installer typed in (see [below](#routes)).

A template must declare at least one application or database. Resources a template creates are named
after the **install**, not the template: installing it as `shop` creates a volume `shop-data` and a
config `shop-provisioning` (with a numeric suffix if the name is taken).

## Databases

Each entry names a database the apps reference, its `engine` (`postgres`, `mysql`, `mariadb`,
`redis`, `mongodb`, or `libsql`), an optional `version` (image tag), and a `placement`:

| Placement | Behaviour |
|---|---|
| `auto` (default) | Reuses a running instance of that engine — and of the template's `version`, when it sets one — in the workspace (creating a logical database with its own user on it), otherwise provisions a new one. |
| `dedicated` | Always provisions a new instance for this install. |
| `shared` | Requires an existing instance of that engine (and `version`, when set). Not allowed for `redis` or `libsql`, which host no logical databases. |

Redis and libSQL are always given an instance of their own. The installer shows each database's
placement and lets the user override it, or pick a specific instance.

A database may also set `resources` (`memory` such as `256Mi` or `1Gi`, `cpu` in cores such as
`0.5`) to size its instance. A sized database always gets an instance of its own: `auto` provisions a
new one instead of reusing, and `shared` with `resources` is rejected. When the workspace's plan caps
[database resources](/databases/provisioning#plan-limits), an unsized database gets the engine's
default size.

:::caution Not yet in the public catalog
Miabi accepts `databases[].resources`, but the [marketplace repository](#contributing-to-the-catalog)'s
validator and JSON Schema don't yet. A template that uses it installs fine as a custom import, but
fails `lint` if you contribute it to the catalog. Leave it out of catalog templates for now.
:::

## Template variables

Templates can interpolate three sources into application `env` (and other string fields):

| Reference | Resolves to |
|---|---|
| `{{ .inputs.<key> }}` | A value the user entered (or a generated secret) |
| `{{ .databases.<name>.host \| port \| user \| password \| name \| uri }}` | A provisioned database's live connection details (`url` is an alias of `uri`) |
| `{{ .applications.<name>.alias }}` | A sibling application's network alias (empty when the app is [left out](#optional-applications)) |
| `{{ .applications.<name>.enabled }}` | `"true"`, or `"false"` when the app is left out |

An input with `generate: true` is **auto-generated** if the user leaves it blank (use `length` to
size it) — ideal for JWT secrets and encryption keys.

### References resolved at deploy

`{{ … }}` is rendered once, at install. A **reference** is not: `${{ secrets.NAME }}` and
`${{ env.NAME }}` are kept exactly as written and resolved each time the app deploys, the same way
as in [GitOps manifests](/cicd/gitops).

| Reference | Where | Resolves to |
|---|---|---|
| `${{ secrets.NAME }}` | `env`, `stack.env`, config files | The workspace [secret](/secrets/overview) `NAME` |
| `${{ env.NAME }}` | Config files | The app's own variable `NAME`, including its secret env |

Use `${{ env.NAME }}` to keep credentials out of config files: put the value in `secretEnv`, where it
is stored encrypted, and reference it from the file. The file then holds no secret, and a later
version of the template can update it on upgrade:

```yaml
stack:
  env:
    JWT_SECRET: "{{ .inputs.jwt_secret }}"
  secretEnv: [JWT_SECRET]
configs:
  - name: app
    files:
      config.yaml: |
        jwt_secret: ${{ env.JWT_SECRET }}
```

Every app that mounts the file must define the variable, in its own `env` or the stack's; the
validator rejects a template where one doesn't. `${{ env.NAME }}` is not allowed in `env` itself —
reference the value directly there.

### Workspace secrets

An input with `type: secret` asks the user for one of the workspace's secrets, or to create one. It
renders as a reference, `${{ secrets.<chosen name> }}`, so the value never passes through the template,
and rotating the secret reaches the app on its next deploy:

```yaml
inputs:
  - key: smtp_password
    label: SMTP password
    type: secret
    required: true
    default: SMTP_PASSWORD   # suggested name: preselected when it exists, offered for a new one
applications:
  - name: app
    env:
      SMTP_PASSWORD: "{{ .inputs.smtp_password }}"
```

A secret input takes no `generate`, `pattern` or `options`, and can't be used in a route host. The
install checks that every secret it references exists before it creates anything. Prefer a secret
input over writing `${{ secrets.NAME }}` into a catalog template: each workspace names its secrets
differently, and the catalog linter warns about a fixed name.

## Optional applications

`when` installs an application only for some answers, so users can leave out a part they don't need:

```yaml
inputs:
  - key: worker_mode
    label: Background worker
    type: select
    options: [dedicated, embedded]
    default: dedicated
applications:
  - name: server
    env:
      EMBEDDED_WORKER: '{{ if eq .inputs.worker_mode "embedded" }}true{{ else }}false{{ end }}'
  - name: worker
    when: { input: worker_mode, equals: dedicated }
```

| Form | Installs the app when |
|---|---|
| `when: { input: x }` | The `bool` input `x` is checked |
| `when: { input: x, equals: v }` | `x` is `v` (for a `select`, one of its `options`) |
| `when: { input: x, in: [a, b] }` | `x` is one of the values |

When an app is left out, so are the volumes, configs and databases that only it uses, and the routes
that point at it. The primary application is always installed, and the input can't be a `password` or
`secret`. To reference an optional sibling, guard it:
`{{ if eq .applications.worker.enabled "true" }}{{ .applications.worker.alias }}{{ end }}`.

The answer is stored with the install, so an upgrade keeps the same choice. A new version that makes
an existing app optional leaves it running on installs that have it.

:::note Requires Miabi 1.10.37
Older servers skip a template version that uses `when` or `type: secret`, and keep offering the
previous version. A `${{ … }}` reference doesn't change the schema, so an older server lists the
version but fails to install it. Set `minMiabi: "1.10.37"` on a version that uses any of them.
:::

## Jobs

`jobs` runs commands in an application's context: a database migration before each release, a
follow-up after it, or a task on a schedule. They install as ordinary [Miabi jobs](/applications/jobs),
with run history and logs, so a template doesn't need a one-shot app or a container running `crond`.

```yaml
applications:
  - name: web
    image: ghcr.io/acme/web
    tag: 2.4.0
    env:
      DATABASE_URL: "{{ .databases.db.uri }}"
    secretEnv: [DATABASE_URL]
jobs:
  - name: migrate
    app: web
    runPolicy: beforeRelease
    command: ["bin/migrate"]
    timeoutSeconds: 600
    backoffLimit: 3
  - name: cleanup
    app: web
    schedule: "0 3 * * *"
    command: ["bin/cleanup", "--older-than", "30d"]
    concurrencyPolicy: forbid
```

| Field | Rule |
|---|---|
| `name` | Required; unique in the template. The job is created as `<install>-<name>` |
| `app` | Required; an application of this template |
| `command` | Required list. It isn't interpolated: pass install values through `env` |
| `schedule` or `runPolicy` | Exactly one. `schedule` is a 5-field cron expression in UTC; `runPolicy` is `beforeRelease` or `onRelease` |
| `image`, `tag` | Optional; the job runs the app's own image without them |
| `entrypoint` | Replaces the image's `ENTRYPOINT`; `[""]` clears it |
| `env`, `secretEnv` | The job's own variables. `env` is interpolated like an app's |
| `inheritEnv` | `false` leaves out the app's and stack's variables; the default is `true` |
| `timeoutSeconds` | Required with `beforeRelease`, because the deploy waits for the job |
| `backoffLimit` | Retries, 0 to 10; only with `runPolicy` |
| `concurrencyPolicy` | `allow`, `forbid` or `replace`; only with `schedule` |
| `historyLimit` | How many finished runs to keep |
| `when` | Same conditions as an [optional application](#optional-applications). A job is also left out when its app is |

How the policies behave:

- **`beforeRelease`** runs in the new image before the app's release starts. If it fails, that app's
  deploy fails and the current release keeps serving. `timeoutSeconds` × (`backoffLimit` + 1) can't
  exceed 30 minutes. Rollbacks skip it, so a migration is never reversed.
- **`onRelease`** runs after each successful release and doesn't hold anything back.
- **`schedule`** counts toward the workspace's cronjob [quota](/workspaces/plans-and-quotas). An install
  that would exceed it is refused before anything is created.

When you write a migration job:

- **Make it safe to run again.** It runs on every deploy, and retries repeat it.
- **Set `backoffLimit`.** On a first install the database may still be starting.
- **Let it inherit database variables from the app.** An upgrade can't resolve `{{ .databases.* }}`
  again, so a database variable that a later version adds or changes in the job's own `env` stops the upgrade.
- **It holds back only its own app.** A worker that shares the database can start before the web app's
  migration finishes, so it must tolerate the old schema or restart until the new one is ready.

:::note Requires Miabi 1.10.40
Older servers skip a template version that declares `jobs` and keep offering the previous one. Set
`minMiabi: "1.10.40"` on a version that uses them.
:::

If a new version replaces an existing app with a job, say so in its release notes. An upgrade leaves the
old app running, so users must delete it, or a scheduled task runs twice.

## Full example

This template deploys [Posta](https://github.com/goposta/posta) — a self-hosted transactional-email
platform — with a managed PostgreSQL database, a dedicated Redis, and five user inputs (two of them
auto-generated secrets):

```yaml
apiVersion: miabi.io/v1
kind: Template
metadata:
  name: posta
  displayName: Posta
  version: 1.0.0
  description: Self-hosted transactional email & SMTP platform — send, receive, and verify email.
  category: Email
  icon: https://github.com/goposta.png
  homepage: https://github.com/goposta/posta
  author:
    name: Jonas Kaninda
    email: me@jkaninda.dev
    website: https://goposta.dev
  tags: [email, smtp, transactional, mail, self-hosted]
  minMiabi: "0.5.0"

inputs:
  - key: web_url
    label: Public URL
    help: The public base URL Posta is served on.
    type: string
    required: true
    pattern: "^https?://"
    placeholder: https://posta.example.com
  - key: admin_email
    label: Admin email
    type: string
    required: true
    default: admin@example.com
    pattern: '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  - key: admin_password
    label: Admin password
    type: password
    required: true
  - key: jwt_secret
    label: JWT secret
    help: Signing key for auth tokens. Leave blank to auto-generate.
    type: password
    generate: true
  - key: encryption_key
    label: Encryption key
    help: AES-256-GCM key. Leave blank to auto-generate.
    type: password
    generate: true
    length: 32

databases:
  - name: db
    engine: postgres
    version: "17-alpine"
    placement: auto
  - name: redis
    engine: redis
    version: "8-alpine"
    placement: dedicated
    resources:
      memory: 256Mi

applications:
  - name: posta
    primary: true
    image: jkaninda/posta
    tag: "0.11.0"
    ports:
      - container: 9000
        scheme: http
    env:
      POSTA_ENV: production
      POSTA_WEB_URL: "{{ .inputs.web_url }}"

      # Database (managed PostgreSQL, resolved by placement).
      POSTA_DB_HOST: "{{ .databases.db.host }}"
      POSTA_DB_PORT: "{{ .databases.db.port }}"
      POSTA_DB_USER: "{{ .databases.db.user }}"
      POSTA_DB_PASSWORD: "{{ .databases.db.password }}"
      POSTA_DB_NAME: "{{ .databases.db.name }}"

      # Redis (dedicated managed instance — Miabi sets a password on it).
      POSTA_REDIS_ADDR: "{{ .databases.redis.host }}:{{ .databases.redis.port }}"
      POSTA_REDIS_PASSWORD: "{{ .databases.redis.password }}"

      # Security — from inputs (jwt/encryption auto-generated when blank).
      POSTA_JWT_SECRET: "{{ .inputs.jwt_secret }}"
      POSTA_ENCRYPTION_KEY: "{{ .inputs.encryption_key }}"
      POSTA_ADMIN_EMAIL: "{{ .inputs.admin_email }}"
      POSTA_ADMIN_PASSWORD: "{{ .inputs.admin_password }}"
    secretEnv:            # stored encrypted at rest
      - POSTA_DB_PASSWORD
      - POSTA_REDIS_PASSWORD
      - POSTA_JWT_SECRET
      - POSTA_ENCRYPTION_KEY
      - POSTA_ADMIN_PASSWORD
    healthcheck:
      type: http
      path: /healthz
      port: 9000
      intervalSeconds: 30
      timeoutSeconds: 5
      retries: 3
      startPeriodSeconds: 10
```

Mark at most one application `primary: true` — that's the app the catalog links to and the install
surfaces first. A single-application template's app is primary automatically.

An application with several ports can mark one of them `primary: true` too. That port sets the
app's `MIABI_PORT` and `MIABI_INTERNAL_URL` and is the default for its routes; without it the first
port is primary. A template that marks a port needs `metadata.minMiabi: "1.10.31"` or later.

:::tip
A template is a packaged version of a [GitOps project](/cicd/gitops). If you already have a
working `Project` manifest, turning it into a template is mostly a matter of replacing hardcoded
values with `{{ .inputs.* }}` fields and adding the `metadata` block.
:::

## Routes

A template can expose its app at install time instead of leaving the user to add a route afterwards.
The hostname must come from an input, so a template can never claim a name the installer didn't
choose:

```yaml
inputs:
  - key: public_url
    label: Public URL
    placeholder: https://blog.example.com
routes:
  - app: web
    host: "{{ .inputs.public_url }}"   # a URL or a bare hostname; only the hostname is kept
    port: 2368                         # optional; the app's first declared port when omitted
```

The app must declare at least one port, and `port`, when set, must be one of them. A literal
hostname, an unknown app, or the same app, host and path twice is refused when the template is
validated.

To serve several apps on one hostname, give each route a `path`. The gateway picks the longest
matching path, and passes it to the app unchanged:

```yaml
metadata:
  minMiabi: "1.10.42"
routes:
  - app: api
    host: "{{ .inputs.public_url }}"
    path: /api
  - app: web
    host: "{{ .inputs.public_url }}"   # everything else: path defaults to /
```

A path is literal: it starts with `/` and can't use `{{ }}`. `path` needs
`metadata.minMiabi: "1.10.42"` or later.

A route never blocks an install. When it can't be created, the install finishes and the report says
why: no public URL was given, the value isn't a public hostname (`localhost`, an IP address, a
single label), its domain isn't registered in the workspace, or another route already uses the
host and path. A route whose domain is still unverified is created and goes live once the domain is verified.
Routes are named after the install, the app and the path (`shop-web`, `shop-web-api`), with a numeric
suffix if taken.

## Shipping configuration files

Plenty of apps can't be configured through environment variables alone — nginx wants an `nginx.conf`,
Prometheus a `prometheus.yml`, Grafana a provisioning directory. Declare those under `configs` and
mount them from an application, instead of telling users to build a custom image:

```yaml
configs:
  - name: provisioning
    mode: "0644"                 # default octal mode (0644 when omitted)
    sensitive: true              # content carries credentials: keep it out of plans
    delimiters: ["<<", ">>"]     # render on these, so the file's own {{ }} survives
    files:
      datasources/ds.yml: |
        apiVersion: 1
        datasources:
          - name: Postgres
            type: postgres
            url: << .databases.db.host >>:<< .databases.db.port >>
            user: << .databases.db.user >>
            secureJsonData: { password: "${{ env.DB_PASSWORD }}" }

applications:
  - name: grafana
    primary: true
    image: grafana/grafana
    tag: "11.5.0"
    env:
      DB_PASSWORD: "{{ .databases.db.password }}"   # env always uses {{ }}
    secretEnv: [DB_PASSWORD]
    mounts:
      - config: provisioning                     # the whole set under a directory
        path: /etc/grafana/provisioning
      - config: provisioning                     # or one file, at an exact path
        key: datasources/ds.yml
        path: /etc/grafana/provisioning/datasources/ds.yml
        mode: "0444"
```

| Field | Notes |
|---|---|
| `name` | Unique within the template, lowercase `[a-z0-9-]`. The workspace config is created as `<install>-<name>`, owned by the install. |
| `files` | **Required**, at least one entry. Keys are relative paths (`ds.yml`, `datasources/ds.yml`) — never absolute, never containing `..`. |
| `mode` / `sensitive` / `delimiters` | As in a [`Config` resource](/cicd/manifest-reference#config). `delimiters` takes exactly two distinct, non-empty markers. |

File contents are interpolated with the **same context as `env`** — `{{ .inputs.* }}`,
`{{ .databases.* }}`, `{{ .applications.*.alias }}` — and keep
[`${{ env.NAME }}` and `${{ secrets.NAME }}` references](#references-resolved-at-deploy) for deploy
time, so a config can carry a database password without a bootstrap script or storing it in the file. (Templates address a sibling by its container alias; the richer
`.host` / `.port` / `.url` form is
[manifest-only](/cicd/manifest-reference#addressing-another-application), because a template's
apps are named by the install rather than by the author.) Configs are created and mounted **before** the applications are
deployed, so the files are in place on first boot, and each mount is read-only. Limits are 256 KB per file and 512 KB total; a mount's `key`/`mode` are valid only
with a `config`, never with a `volume`.

See [Configuration files](/secrets/configs) for how they behave once installed — versioning,
redeploy-on-change, and who can read the content.

## Testing your template

Before contributing, install it into a workspace to confirm the inputs, provisioning, and
healthcheck all work:

- In the console, open **Marketplace → Import**, paste the `template.yaml`, and install it from the
  **Custom** tab, walking through the inputs form.
- Or drive the same resources through a one-shot [apply](/cicd/gitops#one-shot-apply) to verify
  the app boots and connects to its databases.

Fix any validation errors the installer reports, and confirm secrets are generated and stored
encrypted.

## Contributing to the catalog

Official and community templates live in the marketplace repository on GitHub:

**[github.com/miabi-io/marketplace](https://github.com/miabi-io/marketplace)**

If your project's README points people at its template, a [Deploy on Miabi badge](/development/badges)
makes the link easy to spot.

Templates are submitted through an issue, not a pull request: there is no repository to clone and
no index to regenerate.

1. Test the template in Miabi: open **Marketplace → Import**, paste your `template.yaml` and install
   it into a workspace ([previous section](#testing-your-template)).
2. Open a [**Submit a template**](https://github.com/miabi-io/marketplace/issues/new?template=submit-template.yml)
   issue. In Miabi, **Submit to marketplace** on a custom template's page opens it prefilled. Paste
   the manifest, describe the application and link its upstream repository.
3. A bot validates the manifest, checks that every image resolves, pins the image digests and opens
   a pull request, then posts the result on the issue. If something fails, edit the issue and the
   bot runs again.
4. A maintainer reviews and merges it. Merging closes the issue.

Pull requests from forks that change templates directly fail CI and point to the issue form.

### Official or community

| Tier | When |
|---|---|
| **Official** | An adopted upstream project: 500+ GitHub stars, first release more than a year ago, a release in the last 12 months, not archived. |
| **Community** | Anything else, including upstreams that are not on GitHub. |

The bot reads these signals from GitHub and explains its choice on the issue; a maintainer can
override it. A new version of an existing template keeps its tier.

### Verified publisher

If you maintain the upstream project, submit from the GitHub account that owns its repository, or
from one that is a **public** member of the owning organisation. The template is then marked
**Verified**, a badge in the storefront and in Miabi that says the template comes from the project
itself. Verified is about who published it; it is independent of the tier.

### Updating image tags

When the upstream project releases, open an
[**Update a template**](https://github.com/miabi-io/marketplace/issues/new?template=update-template.yml)
issue: name the template, list the new tags as `app=tag` (or leave them empty for the newest tag
within each image's major version), and describe what changed. A bot creates the new version, pins
the image digests and opens a pull request. A template keeps its newest 5 versions; installs on an
older one still upgrade. Tick **Breaking change** when installs need manual steps.

A template that fails to install or run can be reported with
[**Report a broken template**](https://github.com/miabi-io/marketplace/issues/new?template=report-template-bug.yml).

### Publishing a new version

For any change other than image tags, submit the full manifest again with a higher
`metadata.version`. Versions are immutable, so a version
that is already published, or older than the latest, is rejected. The issue's **Release notes**
field becomes the version's release notes.

The schema is in the repository's `schema/template.schema.json`; point your editor's YAML language
server at it for inline validation.

### Release notes and upgrade rules

Each version can ship a `release.yaml` next to its `template.yaml`. Miabi shows it in the upgrade
preview:

```yaml
released: "2026-11-08"
notes: |
  Moves to Nextcloud 35. Back up the data volume first.
breaking: true          # flags the upgrade for review
requiresFrom: 1.4.0     # older installs must upgrade to 1.4.0 first
images:                 # app name -> digest the tag resolved to; written by `marketplace lock`
  nextcloud: sha256:…
jobImages:              # job name -> digest, for jobs that set their own image
  migrate: sha256:…
```

It lives outside `template.yaml` so that older Miabi versions, which reject unknown manifest fields,
keep syncing the catalog.

Merging to `main` redeploys the hosted catalog, so the template is live immediately and Miabi
instances pick it up on their next sync, within 15 minutes, under the **Official** or **Community**
tab. The validator rejects host binds, privileged flags, unknown fields and malformed values,
so keep templates minimal and pin image tags. See the repository's `CONTRIBUTING.md` for details.

:::note
Templates are **versioned and immutable** — publish a new version rather than editing a released one,
so existing installs keep a reproducible definition and users upgrade
[deliberately](/marketplace/using-templates#upgrading-to-a-newer-template-version).
:::
