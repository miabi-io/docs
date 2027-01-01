---
sidebar_position: 2
title: Installation
description: Install Miabi on any Linux host — with Docker Compose, or let Miabi manage its own stack
---

# Installation

Miabi runs as four containers: the control plane (API + embedded web console), PostgreSQL, Redis,
and [Goma Gateway](/networking/routing-and-middlewares) (routing + TLS). You can have Docker
Compose create them, or let Miabi create them itself — see [the two modes](#how-miabi-runs).

## Requirements

- A Linux host with a public IP and a domain pointing at it.
- **Docker Engine 25+** (the installer adds Docker if missing). 25.0 is the minimum Miabi
  supports — see [Supported Docker Engine versions](#supported-docker-engine-versions).
  The Compose v2 plugin is needed *only* if you take the
  [manual Compose path](#manual-install-with-docker-compose); the installer script drives the
  Docker API directly and never shells out to `docker compose`.
- Ports **80** and **443** open — Goma terminates TLS and serves ACME challenges.

:::tip
Miabi itself runs on 1 vCPU and 1 GB of RAM; a small VPS with 2 vCPUs and 2 GB of RAM is
recommended to leave room for your first applications and databases. Size up as you add more.
:::

:::note No fresh server required
Miabi does **not** need a clean, dedicated host. It runs alongside whatever Docker workloads are
already on the machine — the control plane only manages the containers, volumes, and networks it
creates (plus any you explicitly adopt). If you already have containers running, you can
[import them](/nodes/docker-import) into Miabi and take over their lifecycle **without
downtime** — they keep running and simply start showing up in the console. And you don't have to use
the installer script: the [manual Docker Compose path](#manual-install-with-docker-compose) gives you
the exact same stack. Moving off an existing reverse proxy? See
[Installing on an existing server](/getting-started/existing-server).
:::

## Supported Docker Engine versions

Miabi requires **Docker Engine 25.0 or newer** on the control-plane host and on every node.
25.0 is the floor of the versions Miabi tests — its CI runs the engine integration suite on
Docker **25, 26, 27, 28 and 29**.

**Podman 6 or newer** can replace Docker Engine on a single server, as an experiment. See
[Running on Podman](/getting-started/podman).


## How Miabi runs

Miabi is four containers: the control plane (API + embedded web console), PostgreSQL, Redis, and
[Goma Gateway](/networking/routing-and-middlewares) (routing + TLS).

**The installer builds them itself**, straight against the Docker API — it does not use Docker
Compose. Every container is labelled `io.miabi.managed-by=miabi`, which is what lets Miabi update
its own components, including its own container, and roll back a bad image.

Compose is still fully supported if you want to drive it yourself: see
[Manual install with Docker Compose](#manual-install-with-docker-compose). The installer simply no
longer does it for you.

## One-line install (recommended)

To see it done on a fresh server, watch
[Install Miabi on a VPS in 5 minutes](https://www.youtube.com/watch?v=gE_jfcBJ1kQ) on YouTube.

```bash
curl -fsSL https://get.miabi.io | sudo bash -s -- \
  --domain miabi.example.com --admin-email you@example.com
```

It installs Docker if missing, installs the `miabi` CLI to `/usr/local/bin`, then runs
`miabi system setup` — which creates the two networks, the volumes and the four containers, writes
`/etc/miabi/miabi.yaml`, and prints the admin password.

That one address becomes both your admin login *and* your Let's Encrypt contact — see [One email is
enough](#install-options).

Answering prompts over a pipe is unreliable, so pass `--domain` and `--admin-email` as above rather
than letting it ask. The environment variables still work: `sudo MIABI_DOMAIN=… bash` is the same
as `--domain …`, and a flag wins when you give both.

The installer needs root. To install into your own home instead (`~/.local/bin` and `~/.miabi`),
pass `--non-root`; a regular Docker daemon must then already be installed and usable by your user:

```bash
curl -fsSL https://get.miabi.io | bash -s -- --non-root --domain miabi.example.com
```

A rootless Docker daemon is not supported, with or without `--non-root`: the control plane gives the
containers it starts the host's `/var/run/docker.sock`, which a rootless daemon does not serve. The
installer and `miabi system setup` stop with a message when they detect one.

### Automated installs

Provisioning tools such as Ansible, cloud-init or a cloud provider's image can choose the admin
password instead of reading a generated one from the output. Write it to a file and point
`MIABI_ADMIN_PASSWORD_FILE` at it, so it stays out of the process list and shell history:

```bash
curl -fsSL https://get.miabi.io | sudo MIABI_ADMIN_PASSWORD_FILE=/root/miabi-admin-password \
  bash -s -- --domain miabi.example.com --admin-email you@example.com --yes
```

The password must be 12 characters to 72 bytes. A shorter or longer one stops the install before
anything is created. A password you supply is never printed, and it only seeds the first admin:
re-running the installer later does not change it.

The script installs the newest stable release, which it reads from
[versions.miabi.io](https://versions.miabi.io) along with the gateway and CI runner versions that
release was tested with, and the newest stable `miabi` CLI (which manages any stack version). To pin a release, set `MIABI_VERSION=v%MIABI_VERSION%` (and `GOMA_VERSION` with
it, for the gateway that release was tested with). A `GOMA_VERSION`, `RUNNER_VERSION` or
`MIABI_CLI_VERSION` you set yourself always wins, and with all four set the script makes no lookup.
If versions.miabi.io can't be reached, the install stops rather than falling back to `:latest`
images.

#### Configuring the control plane at install time

Any [control-plane variable](/getting-started/configuration) can be set from the install
command, so an automated install needs no edit to `/etc/miabi/miabi.yaml` afterwards:

```bash
curl -fsSL https://get.miabi.io | sudo bash -s -- \
  --domain miabi.example.com --admin-email you@example.com \
  --env MIABI_PLAN_ENFORCEMENT=true \
  --env MIABI_QUOTA_CPU_OVERCOMMIT=2 \
  --env-file /root/miabi.env \
  --license-file /root/miabi.license --yes
```

- `--env KEY=VALUE` sets one variable; repeat it. `--gateway-env KEY=VALUE` does the same for the
  gateway.
- `--env-file PATH` reads `KEY=VALUE` lines (comments, `export`, and single- or double-quoted values
  are accepted; nothing is expanded). Keep secrets here rather than on the command line, where they
  land in shell history and the process list. Repeat it to layer files: a later file wins, and `--env` wins over any file.
- `--license-file PATH` installs an [Enterprise license](/editions/licensing). `MIABI_LICENSE`
  with the token itself does the same.
- Names are checked against the variables Miabi reads, and a typo stops the install with a
  suggestion (`MIABI_PLAN_ENFORCMENT — did you mean MIABI_PLAN_ENFORCEMENT?`). For a variable this
  installer does not know yet, add `--allow-env NAME`.
- Variables the installer manages itself (the database and Redis URLs, the encryption keys, the
  registry wiring) are refused: use the matching flag, such as `--registry-host`.

The values land in the manifest's `spec.server.env` (and `spec.gateway.env`), so they survive
upgrades. The plan the installer prints masks every secret.

A small set of variables is also forwarded when it is simply exported in the environment, because
provisioning tools often set them that way: `MIABI_BILLING_*`, `MIABI_PLAN_ENFORCEMENT`,
`MIABI_QUOTA_CPU_OVERCOMMIT`, `MIABI_MIGRATION_ENABLED`, `MIABI_WORKSPACE_CREATION`,
`MIABI_REGISTRY_STORAGE*`, `MIABI_REGISTRY_S3_*`, `MIABI_REGISTRY_PLATFORM_TOKEN` and
`MIABI_LICENSE`. Nothing else in your environment is read. With a `miabi` CLI older than these options
(pinned through `MIABI_CLI_VERSION`), those variables are skipped with a warning, and `--env`, `--env-file`,
`--license-file` and `--bootstrap` stop the install.

#### Connecting to a billing console

An install sold through a billing console connects itself at first boot when it gets an enrolment
code:

```bash
--env MIABI_BILLING_API_ENABLED=true --env-file /root/billing.env   # holds MIABI_BILLING_ENROLMENT_CODE=mce1....
```

The server enrols in the background once it is up and retries while the console is unreachable. A
code that was already used is ignored, so it can stay in the manifest. If enrolment fails for good, the
platform admins get a notification that links to **Admin → Billing**.

A billing console can also hand the whole configuration over in one step: `--bootstrap URL` fetches
the env file from a one-time URL the console generates (https only). The console decides how long
the URL lives; it works once.

```bash
curl -fsSL https://get.miabi.io | sudo bash -s -- --bootstrap https://<one-time-url> --yes
```

#### Exit codes and result line

For automation, the script ends with one machine-readable line and a meaningful exit code:

```text
MIABI_RESULT {"status":"installed","url":"https://miabi.example.com","version":"v%MIABI_VERSION%"}
```

`status` is `installed` or `upgraded`. On failure the line is `MIABI_RESULT {"status":"failed","exit_code":N}`.

| Exit code | Meaning |
|---|---|
| `0` | Installed or upgraded |
| `2` | Bad input: an unknown flag, a missing domain, an unreadable file, an unknown variable |
| `3` | Docker could not be installed or used |
| `4` | `miabi system setup` failed |
| `6` | The upgrade failed (it rolls back to the running version) |

Pass `--yes` so the script never waits for an answer.

#### Example: cloud-init

Pass this as the server's user data to have Miabi installed on first boot. cloud-init runs it as
root, so there is no `sudo`:

```yaml
#cloud-config
write_files:
  - path: /root/miabi-admin-password
    permissions: "0600"
    content: |
      change-me-to-a-long-password
  - path: /root/miabi.env
    permissions: "0600"
    content: |
      MIABI_PLAN_ENFORCEMENT=true
      MIABI_QUOTA_CPU_OVERCOMMIT=2

runcmd:
  - >-
    curl -fsSL https://get.miabi.io |
    MIABI_ADMIN_PASSWORD_FILE=/root/miabi-admin-password
    bash -s -- --domain miabi.example.com --admin-email you@example.com
    --env-file /root/miabi.env --yes
  - rm -f /root/miabi-admin-password /root/miabi.env
```

The script's output, including the `MIABI_RESULT` line, ends up in
`/var/log/cloud-init-output.log`. Removing the files afterwards is safe: the password only seeds the
first admin, and the variables are already in the manifest.

:::caution
User data is readable from the instance metadata service and, on most providers, from the cloud
console. Change the admin password after the first sign-in, or generate a per-server password in
your provisioning tool instead of keeping one in a shared template.
:::

To add more servers as nodes the same way, put the agent's join command in their user data; see
[Adding a node](/nodes/adding-a-node).

:::caution An existing Compose install
The installer **refuses** to run on a host that already runs Miabi under Compose, because the two do
not share volumes (`miabi_pgdata` vs `mb-platform-pgdata`) — installing the stack there would create
an *empty* database beside your real one.

To stay on Compose: `cd /opt/miabi && docker compose pull && docker compose up -d`.
To migrate: back up, `docker compose down`, re-run with `MIABI_FORCE_STACK=1`, restore the backup.
:::

## What the installer leaves behind

`/usr/local/bin/miabi` — the [Miabi CLI](/cicd/cli). It is one tool for two jobs: the panel's
API client you already knew, and the manager of the stack on this host.

```bash
sudo miabi system status               # what is running, and its health
sudo miabi system restart              # restart the stack, or one component
sudo miabi system upgrade              # roll forward to a newer release (rolls back on failure)
sudo miabi system uninstall            # keeps your data; add --volumes to destroy it
```

`setup` and `upgrade` sit at the top level because they are the host's lifecycle; everything else
is namespaced under `system`. All of them need root — they write `/etc/miabi` and talk to the Docker
socket — and they only work on the machine they run on.

:::note Upgrading from an earlier install
The `miabi-stack` wrapper earlier releases installed is **gone**. Replace it in any runbook or cron
job: `miabi-stack install` → `miabi system setup`, `miabi-stack update` → `miabi system upgrade`, everything else
→ `miabi system <verb>`. Re-running the installer removes it.

Your manifest also moves. Miabi reads `/etc/miabi/miabi.yaml` now; if yours is still at
`/etc/miabi/stack.yaml` the CLI detects it and tells you to run `sudo miabi system config migrate`,
which renames it.
:::

### Install options

The script takes `--domain`, `--admin-email`, `--acme-email`, `--registry-host`, `--control-url`,
`--version`, `--env`, `--env-file`, `--gateway-env`, `--allow-env`, `--license-file`,
`--bootstrap`, `--upgrade`, `--non-root`, `--podman` and `--yes` (`--help` lists them). The rest of the table
are environment variables for the script, or flags of `miabi system setup` when you run it yourself.

| Env var | `setup` flag | Meaning |
|---|---|---|
| `MIABI_DOMAIN` | `--domain` | Panel hostname. Required. |
| `MIABI_ACME_EMAIL` | `--acme-email` | Let's Encrypt contact. |
| `MIABI_ADMIN_EMAIL` | `--admin-email` | First admin's login. |
| `MIABI_ADMIN_PASSWORD` | — | First admin's password, 12 characters to 72 bytes (default: generated). Read from the environment by `miabi system setup`, never a flag. |
| `MIABI_ADMIN_PASSWORD_FILE` | — | Installer only: read `MIABI_ADMIN_PASSWORD` from this file. |
| `MIABI_NETWORK_IPV6` | `--ipv6` | Dual-stack IPv6 for the shared app network and every workspace network. Each network's IPv6 `/64` is derived from [the install's IPv6 prefix](/networking/networks-and-subnets#the-installs-ipv6-prefix), which setup generates. On an existing install, `miabi system setup --ipv6` recreates the app network; see [Turning IPv6 on for an existing install](/networking/networks-and-subnets#turning-ipv6-on-for-an-existing-install). |
| `MIABI_NON_ROOT` | — | Installer only: same as `--non-root`. |
| `MIABI_PODMAN` | — | Installer only: `1` is the same as `--podman`: [run on Podman](/getting-started/podman) instead of Docker (experimental). |
| `GOMA_VERSION` | `--gateway-image` | Goma Gateway version (default: tested with the Miabi release). |
| `RUNNER_VERSION` | `--runner-image` | Runner version shown in the CI runner enrollment command (default: tested with the Miabi release). |
| `MIABI_CONTROL_URL` | `--control-url` | URL remote nodes and agents dial back on. Defaults to the panel's own URL. |
| `MIABI_REGISTRY_HOST` | `--registry-host` | Enables the [built-in registry](/registry/overview) on this hostname. Needs its own DNS record — it gets its own certificate. |
| — | `--goma-config` | Gateway config file, relative to the manifest's directory (default `goma.yml`). |
| `MIABI_SUBNET` | `--subnet` | CIDR for the shared app network (default `10.63.0.0/16`). |
| `MIABI_INTERNAL_SUBNET` | `--internal-subnet` | CIDR for [the platform's private network](/networking/networks-and-subnets#the-platforms-private-network) — control plane, database, cache (default `10.62.0.0/16`). |
| `MIABI_NO_HOST_PROC` | `--no-host-proc` | Do **not** bind the host's `/proc`. See below. |
| `MIABI_LICENSE` | `--license-file` | Enterprise license token, stored in the manifest as `spec.license.token`. |
| `MIABI_BILLING_ENROLMENT_CODE` | `--env` | One-time code that connects the install to a billing console at first boot. Needs `MIABI_BILLING_API_ENABLED=true`. |
| `MIABI_ETC` | — | Installer only: the directory the manifest is written to (default `/etc/miabi`, or `~/.miabi` with `--non-root`). |
| `MIABI_CONFIG_FILE` | `--file` | Where `miabi system setup` reads the manifest (default `/etc/miabi/miabi.yaml`). The install script ignores it and always uses `$MIABI_ETC/miabi.yaml`. |
| `MIABI_BIN_DIR` | — | Installer only: where the `miabi` CLI is installed (default `/usr/local/bin`, or `~/.local/bin` with `--non-root`). |
| `MIABI_SKIP_DOCKER_INSTALL` | — | Installer only: `1` never installs Docker; the preflight fails if it is missing. |
| `MIABI_FORCE_STACK` | — | Install even though a Compose stack is present. See the caution above. |
| `MIABI_CLI_VERSION` | — | Which `miabi` CLI release to install (default: the newest stable). |
| `MIABI_CLI_BASE_URL` | — | Fetch the CLI from a mirror instead of the GitHub release — an internal artifact store for an air-gapped install. Must serve the same archive and `checksums.txt` names. |
| `MIABI_RELEASE_API` | — | A mirror for the latest-version lookup `miabi system setup`/`upgrade` make when neither `--version` nor `--image` is given (by default [versions.miabi.io](https://versions.miabi.io)). It must serve GitHub's releases JSON; or pass `--version` to skip the lookup. |

:::tip One email is enough
`acme_email` (the Let's Encrypt contact) and `admin_email` (the platform admin's login) **fall back
to each other**. Give either one and it is used for both. Only if you give neither does Miabi guess
`admin@<domain>`.
:::

### The manifest

Stack mode keeps its desired state in `/etc/miabi/miabi.yaml`, mode `0600`. It has to be a file on
the host and not a database table, because PostgreSQL is *itself* part of the stack — the installer
cannot read the database to learn how to start the database.

```yaml
apiVersion: install.miabi.io/v1
kind: ControlPlane
metadata:
  name: miabi
spec:
  domain: miabi.example.com
  endpoints:
    web: https://miabi.example.com
    control: https://miabi.example.com   # where nodes and agents dial back
  acme:
    email: you@example.com               # Let's Encrypt contact

  server:
    image: miabi/miabi:%MIABI_VERSION%
    hostProc: true
    env:
      TZ: UTC
      MIABI_LOG_LEVEL: info
  database:
    image: postgres:17-alpine
  cache:
    image: redis:7-alpine
  gateway:
    image: jkaninda/goma-gateway:%GATEWAY_VERSION%
    config: goma.yml                     # bind-mounted into Goma, read-only
    env:
      GOMA_LOG_LEVEL: info               # debug | trace | info | warn | error | off
      GOMA_ANALYTICS_ENABLED: "true"     # emit the Workspace Analytics event stream

  registry:
    enabled: true
    host: registry.miabi.example.com

  admin:
    email: you@example.com               # your panel login

  secrets:                               # generated on first install; this is the only copy
    adminPassword: …                     # printed once, at the end of the install
    dbPassword: …
    redisPassword: …
    jwtSecret: …
    encryptionKey: …
    gomaConfigEncryptionKey: …           # encrypts gateway config; safe to rotate

  networking:
    proxy:    { name: miabi-proxy,    subnet: 10.63.0.0/16 }   # add ipv6: true for dual-stack
    internal: { name: miabi-internal, subnet: 10.62.0.0/16 }
```

Fields marked **written by Miabi** — `spec.gateway.configSha` and `spec.server.dockerGid` — are
derived state. `configSha` records the digest of the default gateway config Miabi last wrote, which
is what keeps a `goma.yml` you have customised from being overwritten; editing it by hand is how that
protection is lost.

Edit it and re-run `sudo miabi system setup` — the converge is idempotent, so only what actually changed
is recreated. For environment variables there is no need to edit by hand:
`sudo miabi system env set MIABI_SMTP_HOST=smtp.example.com` writes the value and shows what changes;
`sudo miabi system apply` then recreates only the components that changed.

:::note Installs from before this release
The manifest used to be a flat file starting `version: 1`. Both shapes load, and `miabi system setup` writes
back whichever it read — it never converts a file underneath you. **`miabi system upgrade` does the
conversion**, keeping the original as `/etc/miabi/miabi.yaml.bak`. Keep that copy: a converted file
cannot be read by an older CLI, so rolling the CLI back means restoring it.
:::

:::note It used to be `stack.yaml`
The manifest was `/etc/miabi/stack.yaml` before this release, which collided with the `stack.yaml`
name used for [declarative manifests](/cicd/manifest-reference). The old path is **no longer
read**, but it is detected: point a command at a host that still has one and it says so, and
`sudo miabi system config migrate` renames it.
:::

:::caution Pin your images
Every tag above is a fixed version, and that is the point: `miabi system setup` on two hosts a month apart
should build the same stack. A floating tag (`latest`, `edge`, `main`, …) **warns**, because it
breaks the rollout in two ways — a failed upgrade cannot roll back (there is no distinct previous
image to return to), and drift against it cannot be detected, so the next upgrade reports "already
at" and does nothing. Use `miabi system upgrade --version %MIABI_VERSION%` instead.
:::

:::danger Back up this file
It holds the database password, the JWT secret and the encryption key, and it is the **only copy**.
Without it you cannot decrypt the secrets Miabi has stored, and a fresh install onto the existing
data volume will refuse to run: PostgreSQL keeps the password its data directory was created with,
so a newly generated one can never open it.
:::

### The gateway config

`goma.yml` sits beside `miabi.yaml` and is **bind-mounted read-only** into the gateway — the same
shape as the Compose install, so you edit one file on the host and restart.

Miabi writes the default on first install and records its digest. After that:

- **you never touched it** → a newer release's default replaces it, so you keep getting upstream fixes;
- **you edited it** → Miabi never overwrites it, and says so on every converge.

It is validated with `goma config check` *before* the gateway is ever started — and before a
`restart` — so a typo fails in seconds with Goma's own line number rather than taking the gateway
down. That matters because the **panel's own route lives in this file**: break it and you would lock
yourself out of the UI you'd use to fix it.

After editing it, restart the gateway to apply it (Goma watches the providers directory, not its
base config):

```bash
sudo miabi system restart miabi-gateway
```

`spec.gateway.env` is the gateway's environment: `GOMA_LOG_LEVEL` and `GOMA_ANALYTICS_ENABLED`
(both seeded), plus anything your config interpolates. `TZ` is **not** here — it lives in
`spec.server.env`, applies to the whole stack and already reaches the gateway, so the whole stack's
log timestamps agree.

`GOMA_ANALYTICS_ENABLED` is seeded to `true` because Miabi's analytics consumer runs by default;
without the gateway emitting its event stream, every [Workspace
Analytics](/operations/analytics) dashboard would sit empty. Set it to `"false"` to turn the
stream off — it is a seeded default, not a managed variable, so your value stands.

```yaml
spec:
  gateway:
    config: goma.yml
    env:
      MY_UPSTREAM: https://internal.example.com
    trustedProxies: [173.245.48.0/20]   # a CDN or load balancer in front of the gateway
    countryHeader: true                 # send X-Goma-Country to every app
  secrets:
    gomaConfigEncryptionKey: …
```

`trustedProxies` lists the IPs or CIDRs of proxies in front of the gateway — a CDN such as Cloudflare,
or a TLS-terminating load balancer. Only connections from these may set the client IP through
forwarded headers; leave it unset when the gateway faces the internet directly. `countryHeader` sends
each client's country to your apps in [`X-Goma-Country`](/operations/analytics#country-header-for-your-apps);
it needs a [GeoIP database](/operations/analytics#geoip-database).

The gateway config key has exactly one home: `spec.secrets.gomaConfigEncryptionKey` (`gateway.env`
in the older flat manifest). Miabi encrypts the config that Goma decrypts, so it forwards the key to
**both** containers. `spec.server.env` refuses `GOMA_CONFIG_ENCRYPTION_KEY` — set on one side only,
routing would break with no obvious cause.

:::tip Extra routes don't belong in `goma.yml`
Goma watches `/etc/goma/providers`, where Miabi writes your apps' routes. Additional routes and
middlewares belong there — hot-reloaded, and untouched by upgrades — rather than in a forked base
config you then have to maintain.
:::

`endpoints.control` is separate from `endpoints.web` because it does not have to equal it. A node on
a private network may reach the control plane at an internal address the public panel URL never
resolves to — welding the two together would force that traffic out over the internet and back.
Leave it unset and it follows `endpoints.web`, which is right for a single public hostname.

`spec.server.env` takes anything Miabi reads that the manifest does not already model — SMTP, OAuth,
`HTTP_PROXY`, and so on. Variables Miabi sets itself (the database password, the domain, the
encryption key, the registry) are **refused** there rather than merged, so a setting can never have
two disagreeing sources of truth. `TZ` applies to the *whole* stack, so every container's log
timestamps agree.

The document models more than the example above shows — the managed-network pool, the host-port
range, the default cluster's external domain, platform backup, the license file and the ACME
directory. Where the console also edits such a setting, stating it here locks the console's field.
See
[Install Manifest](/administration/install-manifest) for every field.

### `--no-host-proc`

By default Miabi binds the host's `/proc` read-only, so the Nodes page can report real host CPU and
memory. Some hosts refuse that bind — a hardened host, a socket proxy that forbids host binds. Pass `--no-host-proc` (or `MIABI_NO_HOST_PROC=1`) and Miabi reads its own
`/proc` instead, which inside a container already reflects host CPU and memory. **Host metrics keep
working** — this is a graceful fallback, not a feature you lose.

## Install without the script

Don't want to pipe a script into `bash`? You don't have to. The script's only unique job is
installing Docker — everything after that is the `miabi` CLI, which you can install yourself.

Grab the binary for your platform from the
[CLI releases](https://github.com/miabi-io/cli/releases) (or `brew install miabi-io/tap/miabi`
on macOS), then:

```bash
sudo miabi system setup --domain miabi.example.com --admin-email you@example.com
```

That's the whole install. It creates the two networks, the volumes, PostgreSQL, Redis, the gateway
and the control plane, writes `/etc/miabi/miabi.yaml`, and prints the admin password.

Two networks, because the platform does not sit on the same one your apps do: PostgreSQL, Redis and
the control plane live on a private `miabi-internal` bridge that only the gateway also joins. See
[The platform's private network](/networking/networks-and-subnets#the-platforms-private-network).

Drop `--admin-email` and Miabi falls back to `admin@miabi.example.com`.

**Docker must already be installed** — this path skips the installer script, and the script is what
installs Docker for you.

### `setup` is idempotent

Running it again is a **converge**, not a reinstall: it keeps the stored secrets (a regenerated
database password would lock the control plane out of its own data) and recreates only what actually
differs from the manifest. That is what makes "edit the manifest, re-run setup" the supported way to
change anything.

Add `--yes` to skip the confirmation when scripting it. Without a terminal there is nobody to
answer, so `--yes` is not optional there.

### Which image it installs

`setup` installs `miabi/miabi` at the **latest published Miabi release**, looked up when it runs —
the version is not baked into the CLI. That decoupling is deliberate: the CLI releases on its own
cadence, so a CLI built months ago still installs today's Miabi, and `miabi system status` shows both.
The lookup reads the stable release from [versions.miabi.io](https://versions.miabi.io), falling back
to GitHub's releases API (or a `MIABI_RELEASE_API` mirror instead of both). A security release is
called out when it is picked. If neither can be reached, `setup` warns and falls back to
`miabi/miabi:latest`, which costs you automatic rollback and drift detection.

To pin a release, pass `--version %MIABI_VERSION%`. To install something else, including from a private
registry, pass the image verbatim:

```bash
sudo miabi system setup --domain miabi.example.com --image registry.example.com/miabi:%MIABI_VERSION%
```

### Everything else is the same binary

```bash
sudo miabi system status
sudo miabi system upgrade         # rolls the control plane forward, rolling back if it fails
sudo miabi system uninstall       # keeps your data; add --volumes to destroy it
```

### Install with `docker run` — no binary at all

The Miabi image is also an installer, and that path is fully supported. It is the right one when
you'd rather not put a binary in `/usr/local/bin` — notably when **you don't have root**:

```bash
docker run --rm -it \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v /etc/miabi:/etc/miabi \
  miabi/miabi:%MIABI_VERSION% install --domain miabi.example.com --admin-email you@example.com
```

`install`, `upgrade`, `restart`, `status` and `uninstall` all run this way. They are the same
commands as `miabi system …` — one implementation, two front-ends —
so neither path can drift from the other. Two differences: the image's `install` takes no
`--version` (the image tag *is* the version), and its local database dumps are `db-backup`,
`db-backups` and `db-restore` rather than `system backup …`:

```bash
# alias it once and the day-two commands are short
alias miabi-host='docker run --rm -it \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v /etc/miabi:/etc/miabi miabi/miabi:%MIABI_VERSION%'

miabi-host status
miabi-host upgrade --version %MIABI_VERSION%    # or --image <ref> for a private registry
miabi-host restart miabi-gateway
miabi-host uninstall                  # keeps your data; add --volumes to destroy it
```

:::note `update` is now `upgrade`
The image's verb was renamed to match the CLI. `update` still works and does the same thing, after
printing a deprecation notice; it will be removed in a future release.
:::

Two things this path does *better*:

- **The tag you invoke is the tag you get.** The image asks Docker for its own reference, so
  `miabi/miabi:%MIABI_VERSION% install` lands exactly %MIABI_VERSION%, private registry included, with no inference.
  The CLI has no container to inspect and looks up the latest release instead.
- **No root required.** See [Running the installer container as non-root](#running-the-installer-container-as-non-root)
  below — uid 10001 plus the host's docker group is enough.

`-v /etc/miabi:/etc/miabi` is not optional: without it the manifest and the gateway config are
written *inside the throwaway container* and lost when it exits, so Miabi refuses to install rather
than let that happen.

### Running the installer container as non-root

The command above runs the installer container as **root** — the simplest thing that works, and the
same privilege level as the `sudo` on the one-line script. If you'd rather not, the image ships a
non-root `miabi` account (uid/gid **10001**); run as it by adding two flags:

```bash
docker run --rm -it \
  --user 10001:10001 \
  --group-add "$(stat -c '%g' /var/run/docker.sock)" \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v /etc/miabi:/etc/miabi \
  miabi/miabi:%MIABI_VERSION% install --domain miabi.example.com --admin-email you@example.com
```

- `--user 10001:10001` runs as the image's non-root account instead of root.
- `--group-add "$(stat -c '%g' /var/run/docker.sock)"` adds the **host's** docker group — the group
  that owns `/var/run/docker.sock`. Without it a non-root user cannot read the socket and the install
  fails at once with a permission error. It is the same reason the Compose path keeps `group_add`.

:::caution The host `/etc/miabi` must be writable by uid 10001
Unlike the Compose path — where a fresh **named volume** inherits `10001:10001` from the image — a
`docker run` bind-mounts a **host directory**, whose ownership Docker does not change. Create it
owned by the non-root account first, or the installer cannot write the manifest:

```bash
sudo install -d -o 10001 -g 10001 /etc/miabi
```
:::

This is the `docker run` equivalent of the Compose [Running unprivileged](#running-unprivileged)
section: both run as uid/gid 10001 and grant the host's Docker GID.

## Manual install with Docker Compose

Prefer to skip the installer script? You can bring up the identical stack by hand with plain Docker
Compose — nothing about Miabi requires the one-line installer, and this path runs equally well on a
host that already has other containers on it.

```bash
git clone https://github.com/miabi-io/miabi && cd miabi/examples/compose
cp .env.example .env
# Optional but recommended: pre-create the shared app network with a roomy CIDR so
# it isn't capped by Docker's small default pool. Compose creates it for you
# otherwise. See Networks overview.
docker network create --driver bridge --subnet 10.63.0.0/16 miabi-proxy || true
docker compose up -d
docker compose logs -f miabi
```

The stack comes up on **two** networks: `miabi-proxy`, shared with every app you expose with a route, and
`miabi-internal`, private to PostgreSQL, Redis and the control plane. Only the gateway is on both.
Compose creates the private one for you, and `.env.example` already sets the matching
`MIABI_INTERNAL_NETWORK`. See
[The platform's private network](/networking/networks-and-subnets#the-platforms-private-network).

Fill these in `.env` before the first `docker compose up`:

| Variable | How to produce it | If it is missing |
|----------|-------------------|------------------|
| `MIABI_DB_PASSWORD` | `openssl rand -hex 32` | Compose aborts with `set MIABI_DB_PASSWORD` |
| `MIABI_REDIS_PASSWORD` | `openssl rand -hex 32` | Compose aborts |
| `MIABI_DOMAIN` | Your panel host, e.g. `miabi.example.com` | Compose aborts |
| `MIABI_JWT_SECRET` | `openssl rand -hex 32` | Miabi **refuses to boot** outside dev |
| `MIABI_ENCRYPTION_KEY` | `openssl rand -hex 32` | Miabi **refuses to boot** outside dev |
| `MIABI_ADMIN_PASSWORD` | The platform admin's password, at least 12 characters | Read only on first boot, to seed the admin: outside dev, Miabi **refuses to start** on an empty or default value while no admin exists |
| `MIABI_WEB_URL` | `https://<MIABI_DOMAIN>` | It is also the default CORS allowlist: unset (and no `MIABI_CORS_ORIGINS`), the allowlist becomes `*` and Miabi **refuses to boot** outside dev |

Also set `DOCKER_GID` to the host's docker group id (`stat -c '%g' /var/run/docker.sock`). It is not
required — it defaults to `999` — but a mismatch means the container cannot read the Docker socket.

The one-line installer generates all of these for you; this path is for operators who want to see
every value.

`goma.yml` interpolates `MIABI_DOMAIN` and `MIABI_ACME_EMAIL` from the environment, so a single
`.env` drives the whole stack — no separate gateway edit.

The Miabi container mounts the Docker socket to manage app and database containers, and shares the
`goma-providers` volume with Goma so route files are hot-reloaded.

:::tip Want the optional pieces wired up?
The [`examples/compose/`](https://github.com/miabi-io/miabi/tree/main/examples/compose) stack turns
on the built-in registry, one-click wildcard app URLs, an externalized log volume, and an optional
scaled-out worker — plus a **Traefik** variant. It is the only Compose stack Miabi ships.
:::

:::caution
Mounting the Docker socket is equivalent to root on the host. Run Miabi on a dedicated
host or VM and restrict who can reach the admin API. See [Security](/security/authentication).
:::

### Running unprivileged

By default the Miabi container runs as **root** so it works out of the box — reading the Docker
socket, binding any port, and writing bind-mounted directories. The image also ships a non-root
`miabi` account (uid/gid **10001**) whose data directories are pre-owned, so you can opt into
unprivileged mode by adding one line to the `miabi` service and keeping `group_add` for the host's
Docker GID:

```yaml
    user: "10001:10001"
    group_add:
      - "${DOCKER_GID:-999}"   # gid of the host's docker group
```

A fresh named volume inherits `10001:10001` from the image, so there's no chown dance. For a
purpose-built rootless image, use the rootless variant (`docker/Dockerfile.rootless`).

## First run

Open your domain in a browser and sign in as the **platform admin**, seeded into the database on
first boot. Unless you [set one](#automated-installs), the installer generates the password, prints
it once at the end of the run, and stores it in `/etc/miabi/miabi.yaml` — which is the only copy, so
back that file up. Change the password
from the UI after your first sign-in.

The login is `admin_email` from the manifest — the address you installed with. If you gave only an
ACME contact, that is the login; if you gave neither, it is `admin@<domain>` (see [Install
options](#install-options)).

There is no "first account to register becomes admin" behaviour — Miabi refuses to start outside
dev while the admin password is empty or left at its built-in default.

![Miabi login screen](/img/screenshots/login.png)

From there:

1. Create a [workspace](/workspaces/overview).
2. Deploy an [application](/applications/overview).
3. Attach a [domain](/networking/domains) and get [automatic SSL](/networking/tls-certificates).
4. Provision a [database](/databases/overview) and [back it up](/storage/backups).

See the [Quick Start](/getting-started/quickstart) for a guided walkthrough.

## Verifying the deployment

Once running, the control plane exposes health endpoints:

```bash
# Liveness
curl https://your-domain/healthz

# Readiness (checks DB + Redis)
curl https://your-domain/readyz
```

The interactive API reference is served at `https://your-domain/docs`.

