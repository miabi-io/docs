---
sidebar_position: 3
title: Configuration
description: Configure Miabi through environment variables and secrets
---

# Configuration

Miabi is configured entirely through **environment variables**, loaded from the `.env` file in the
Compose directory (or the process environment). This page covers the variables you are most likely
to set; the official image ships with sensible defaults for the rest.

The control plane (and the optional worker) in the shipped Compose files reads that single `.env`
via Docker Compose's `env_file` directive, and the gateway and PostgreSQL interpolate what they need
from it, so the workflow is: **rename `.env.example` → `.env`, fill in the values, and
`docker compose up`** — no per-service edits.

:::caution If you installed with the installer, there is no `.env`
A stack install (the [one-liner](/getting-started/installation) or `docker run … install`)
keeps its configuration in the manifest at **`/etc/miabi/miabi.yaml`**, and passes it to the
containers itself. Creating a `.env` file there changes nothing — nothing reads it.

Set these variables under the manifest's `spec.server.env` instead, then apply them — either with
one command, or by editing the file and converging:

```bash
sudo miabi system env set MIABI_LOG_LEVEL=debug  # writes the value and shows the change
sudo miabi system apply                          # recreates only the components that changed

sudo vi /etc/miabi/miabi.yaml     # spec: { server: { env: { MIABI_LOG_LEVEL: debug, … } } }
sudo miabi system setup           # re-converges; recreates only what actually changed
```

Use `setup` (`install` on the `docker run` path), **not** `restart`. An env var is part of a
container's spec, and a spec can only be changed by recreating the container — `restart` restarts
the ones you already have, so an edited manifest would appear to do nothing (it prints a note when it
spots this). Re-running `setup` on a live stack is safe and idempotent: it leaves containers whose
spec is unchanged alone.

At install time, pass them to the installer with `--env KEY=VALUE` or `--env-file PATH` — see
[Configuring the control plane at install time](/getting-started/installation#configuring-the-control-plane-at-install-time).

The variable names and meanings below are the same either way; only where you write them differs.
Miabi owns a handful of keys in that file (the database URL, the secrets, the domain) and rejects
attempts to override them from `env:` — see [The manifest](/getting-started/installation#the-manifest).
:::

## Core

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_PORT` | `9000` | API listen port |
| `MIABI_ENV` | `production` | `production` or `dev`. `dev` relaxes the production checks below; never use it on a reachable host |
| `MIABI_JWT_SECRET` | — | **Required in production.** Signs access tokens |
| `MIABI_ENCRYPTION_KEY` | — | **Required in production.** AES key for secrets at rest (env vars, DB passwords, custom certs). Miabi refuses to start outside dev without it; in dev, those values are then only base64-encoded |
| `MIABI_WEB_URL` | — | Public URL of your instance (used for links, OAuth callbacks, invitations). Also the CORS allowlist, so it must be a concrete origin |
| `MIABI_CORS_ORIGINS` | `MIABI_WEB_URL`, else `*` | Comma-separated allowed origins; a `*` wildcard is rejected in production |
| `MIABI_TRUSTED_PROXIES` | Miabi's private network | Comma-separated CIDRs or IPs allowed to set `X-Forwarded-For` / `X-Real-IP`. Unset, Miabi trusts only its private network (where the gateway connects from) and loopback — see [Trusted proxies](#trusted-proxies) |
| `MIABI_LOGIN_TOKEN_TTL_HOURS` | `24` | Lifetime of the API key minted by `miabi login` and **Copy login command** — see [Signing in from the CLI](/security/authentication) |
| `MIABI_LOGIN_TOKEN_MAX_TTL_HOURS` | `168` | Longest lifetime a caller may request for that key |
| `MIABI_PASSKEYS_ENABLED` | `true` | Passkey (WebAuthn) sign-in. Needs `MIABI_WEB_URL`, which passkeys are bound to |
| `MIABI_PASSKEY_RP_ID` | host of `MIABI_WEB_URL` | The WebAuthn relying-party ID. Set it to a parent domain (`example.com`) only if passkeys must work across its subdomains; changing it later invalidates every registered passkey |
| `MIABI_PASSKEY_ORIGINS` | — | Extra comma-separated origins allowed to use passkeys, besides `MIABI_WEB_URL`'s own |
| `MIABI_ADMIN_EMAIL` | `admin@example.com` | Login of the platform admin seeded on first boot |
| `MIABI_ADMIN_PASSWORD` | *(built-in, dev only)* | **Required in production.** Password for the seeded platform admin. At least 12 characters. Miabi refuses to start outside dev while this is empty, shorter, or left at its built-in default |
| `MIABI_LOG_LEVEL` | `info` | How chatty Miabi's own logs are: `debug`, `info`, `warn`, `error`. Set but empty, it is `debug` when `MIABI_DEV_MODE=true` and `info` otherwise. It also sets database query logging: every query at `debug`, failed and slow (over 1s) queries at `info` and `warn`, failed queries only at `error`. Queries are logged without their bound values |
| `TZ` | `UTC` | Timezone for log timestamps and scheduled jobs. Any zoneinfo name (`Europe/Paris`, `America/New_York`) |

:::caution
Generate strong random values for `MIABI_JWT_SECRET` and `MIABI_ENCRYPTION_KEY` with
`openssl rand -hex 32`. Keep `.env` at `chmod 600` and out of version control. See
[Encryption](/security/encryption) for how secrets are protected at rest.
:::

### Log level

A value Miabi does not recognize is a **startup error**, not a silent fallback to `info` — otherwise
a typo would leave you watching for logs that were never going to appear.

`off` is deliberately not offered. The logging library cannot honour it for the calls Miabi actually
makes: it would silence part of the logging and leave the rest running, which is more confusing than
useful. Use `error` for near-silence.

### Timezone

On a [stack install](/getting-started/installation) `TZ` applies to the **whole** stack — Miabi,
PostgreSQL, Redis and the gateway — so their log timestamps agree. Setting it on the control plane
alone would put Miabi's logs in a different timezone from every container it manages, which is the
worst way to read a timeline across them.

## Enforcement switches

Two similarly named variables that do unrelated things. Both are on by default; turning either off
removes a protection:

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_PLAN_ENFORCEMENT` | `true` | Enforce per-workspace [plan quotas and capability gates](/workspaces/plans-and-quotas). Set `false` to make every quota check pass and every gate open |
| `MIABI_QUOTA_CPU_OVERCOMMIT` | `1` | How far a workspace's CPU limits may add up past its plan's CPU cores (app and database budgets), e.g. `4` lets a 2-core plan run apps whose limits total 8 cores. Memory is never overcommitted. See [shared CPU](/workspaces/plans-and-quotas#shared-cpu) |
| `MIABI_SECURITY_ENFORCEMENT` | `true` | Stop a platform admin from raw-stopping or removing a Miabi-managed container from the admin node view. Set `false` only as a break-glass escape hatch |
| `MIABI_UPDATE_CHECK` | `true` | Daily check (from `versions.miabi.io`) for newer Miabi, agent, runner and gateway releases, surfaced as admin notices; a security release is flagged as one. Notify-only — Miabi never upgrades itself. See [Upgrades](/upgrades/upgrading) |
| `MIABI_TELEMETRY` | `true` | Send the anonymous startup and daily [telemetry](/operations/telemetry) event. Set `false` (or `DO_NOT_TRACK=1`) to turn it off. Environment only |
| `MIABI_PASSWORD_RESET_ENABLED` | `true` | Allow self-service password reset (the "forgot password" flow). A critical auth control, so it is fixed at boot — set `false` to disable it, and **restart** to apply. Not editable at runtime |

### GPUs

Off by default. See [GPUs](/applications/gpus) for the full workflow.

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_GPU_ENABLED` | `false` | Master switch for GPU support. When off, nodes are never probed and the GPU UI is hidden |
| `MIABI_NVIDIA_RUNTIME` | `nvidia` | The container runtime name that signals the NVIDIA Container Toolkit is installed |
| `MIABI_GPU_PROBE_IMAGE` | `nvidia/cuda:12.4.1-base-ubuntu22.04` | One-shot image the device-inventory probe runs `nvidia-smi` in. Point at a mirror for air-gapped fleets |
| `MIABI_GPU_INVENTORY_MINUTES` | `30` | How often nodes are re-inventoried for GPUs |

## Database & cache

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_DB_HOST` | `localhost` | PostgreSQL host |
| `MIABI_DB_PORT` | `5432` | PostgreSQL port |
| `MIABI_DB_USER` | `miabi` | PostgreSQL user |
| `MIABI_DB_PASSWORD` | `miabi` | PostgreSQL password |
| `MIABI_DB_NAME` | `miabi` | Database name |
| `MIABI_DB_SSL_MODE` | `disable` | libpq `sslmode` (`disable`, `require`, `verify-full`, …) |
| `MIABI_DB_URL` | — | Full DSN; overrides every `MIABI_DB_*` part above |
| `MIABI_REDIS_ADDR` | `localhost:6379` | Redis address (cache, rate limiting, job queue) |
| `MIABI_REDIS_PASSWORD` | — | Redis password |

## Workers, metrics & proxy

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_WORKER_CONCURRENCY` | `10` | Background worker (asynq) concurrency |
| `MIABI_WORKER_MAX_RETRIES` | `5` | Task retry attempts |
| `MIABI_METRICS_ENABLED` | `false` | Prometheus `/metrics` + history scraper. **Off by default** — `/metrics` is not served until you enable it |
| `MIABI_METRICS_SCRAPE_SECONDS` | `60` | Metrics sampling interval |
| `MIABI_METRICS_RETENTION_HOURS` | `24` | Metrics history window |
| `MIABI_PROXY_NETWORK` | *(discovered)* | Docker network shared by the gateway and app containers so the proxy can reach backends (legacy alias: `MIABI_GOMA_NETWORK`). Unset, Miabi uses the network labelled `io.miabi.role=control-plane`, else an existing `miabi` network from before the rename, else creates `miabi-proxy` |
| `MIABI_PROXY_SUBNET` | *(unset)* | Subnet every node creates the proxy network with. `miabi system setup` writes it from `spec.networking.proxy.subnet`. Unset, remote nodes copy the control plane's proxy network, else use `10.63.0.0/16`; see [the shared gateway network](/networking/networks-and-subnets#the-shared-gateway-network) |
| `MIABI_INTERNAL_NETWORK` | `miabi-internal` | The platform's [private network](/networking/networks-and-subnets#the-platforms-private-network), where the control-plane database and cache live. `miabi system setup` writes it from `spec.networking.internal`; on a Compose stack it is the network `compose.yaml` creates |
| `MIABI_GOMA_PROVIDER_DIR` | `/etc/goma/providers` | Directory where Miabi writes per-route Goma config files that the gateway hot-reloads |
| `MIABI_WEB_DIR` | — | Directory of the built web UI; when set, Miabi serves it as an SPA at `/`. The official image serves the UI from the embedded binary |
| `DOCKER_HOST` | `unix:///var/run/docker.sock` | Docker Engine endpoint |
| `MIABI_WORKER_HEALTH_ENABLED` | `true` | A dedicated `miabi worker` serves `/healthz` and `/readyz` on `MIABI_PORT`. Set `false` when a worker runs beside the server on one host, where both would bind the same port |
| `MIABI_CONTROL_MANAGER_MODE` | — | How far [reconciliation](/operations/reconciliation) goes when a workload disappears: `observe` reports it, `enforce` also redeploys it in place, `off` stops watching. Unset leaves it to **Platform Settings → Control manager** (`enforce` on a new install); set here it is pinned |

:::note On a managed install, the manifest sets these for you
Many of the variables on this page have a field in the [install manifest](/administration/install-manifest)
— `spec.networking.pool`, `spec.networking.hostPorts`, `spec.backup`, `spec.license` and others.
`miabi system setup` compiles those into the control plane's environment, so you configure them in one place
rather than exporting variables by hand. A field stated there also **pins** the matching console
setting read-only, which is what keeps an infrastructure-as-code install authoritative.
:::

## Public app URLs

Miabi can hand every app a ready-to-use public URL under a wildcard domain (the "one-click URL"
feature). Each cluster has its own **external domain**, set under **Clusters → Edit**, and `*.<domain>`
DNS points at that cluster's gateway. The default cluster's can also come from the environment:

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_EXTERNAL_BASE_DOMAIN` | — | The default cluster's external domain, e.g. `apps.example.com` (point `*.apps.example.com` at the gateway). Pins the field when set; unset leaves it to the cluster page |
| `MIABI_EXTERNAL_BASE_PROVIDER` | — | Goma certManager provider for the default cluster's generated URLs (empty = gateway default). Pins the field when set |

An install upgraded from a version that kept the domain in **Platform Settings** moves it onto the
default cluster, and generated URLs keep their hostnames.

## Log store

Deploy, pipeline, job, and backup logs are **externalized out of Postgres** into a filesystem
backend once a run is terminal, keeping only a bounded tail in the database. Mount `MIABI_LOG_DIR`
on a volume so logs survive restarts — and if you run a **separate `worker` service, mount the same
volume there** so the control plane can read the logs the worker writes.

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_LOG_BACKEND` | `filesystem` | `filesystem` or `off` (keep only the DB tail) |
| `MIABI_LOG_DIR` | `/var/lib/miabi/logs` | Root directory for externalized logs |
| `MIABI_LOG_RETENTION_DAYS` | `30` | Days to keep externalized logs (`0` = forever) |
| `MIABI_LOG_MAX_BYTES` | `33554432` | Per-log cap (32 MiB); middle-truncated past it |
| `MIABI_LOG_TAIL_BYTES` | `16384` | Bounded tail (16 KiB) kept in the database |
| `MIABI_LOG_COMPRESSION` | `gzip` | `gzip` or `none` |

See [Log storage](/operations/log-storage) for the full model.

## The background worker

Miabi runs an [asynq](https://github.com/hibiken/asynq) worker that executes deploys, database
provisioning, backups, and other long-running jobs. By default the worker is **embedded** in the
control plane process — no separate container required. For production you can run a dedicated
worker process so the API and background processing scale independently:

```bash
# API server
miabi server

# Worker (separate process / container)
miabi worker
```

Multiple worker instances share the same Redis queue, so you can scale them horizontally. Scaling
out never runs two deploys of the same application at once: each deploy holds a per-app lock in
Redis, and one cluster may hold at most half of a worker's `MIABI_WORKER_CONCURRENCY` slots, so a
slow region cannot starve the rest.

Scheduled jobs, periodic scans and [reconciliation](/operations/reconciliation) are not queue
work: they run in the **server** process that holds a leader lease in Redis. A second control plane
started against the same Redis stands by instead of running them twice. This is not multi-replica
high availability — agent and runner tunnels still belong to the process they dialled.

A dedicated worker answers `/healthz` and `/readyz` on `MIABI_PORT`; set
`MIABI_WORKER_HEALTH_ENABLED=false` if it shares a host with the server.

## Reverse proxy & TLS

Routing and TLS termination are handled by [Goma Gateway](/networking/routing-and-middlewares),
configured through `goma/goma.yml`. Miabi drives the **local** gateway purely through the watched
file-provider directory (`MIABI_GOMA_PROVIDER_DIR`) — it writes per-route files there and Goma
hot-reloads them, with no API endpoint or token involved.

Gateways on **remote nodes** work differently: they poll a token-authenticated HTTP provider
endpoint on the control plane for their routes.

`goma.yml` itself supports **`${VAR}` environment-variable substitution** in any field — `hosts`,
`redis.password`, `certManager.acme.email`, and so on — so the shipped config reads your domain and
ACME email straight from the same `.env`. Only the braced `${VAR}` form is expanded; unset variables
are left literal and a bare `$` (bcrypt hashes, regex) is untouched.

Prefer **Traefik** as the edge proxy? Miabi ships a Traefik variant
(`compose.traefik.yaml`) — see [Reverse proxy & Traefik](/networking/reverse-proxy-and-traefik)
for its trade-offs (label-based routing; rolling/canary and the built-in registry require Goma). See
[TLS Certificates](/networking/tls-certificates) for the certificate model.

### Trusted proxies

Miabi takes the client IP from `X-Forwarded-For` / `X-Real-IP`, and uses it for rate limits, the
admin IP allowlist, API-key IP restrictions and the audit log. It believes those headers only on
requests that come from a trusted proxy; every other request is attributed to its connection address,
so a client that reaches the control plane directly cannot claim another address.

The gateway is the proxy in front of Miabi, and it connects over Miabi's private network. You
normally don't need to set anything:

- **Installed with the install command:** `MIABI_TRUSTED_PROXIES` is written for you, set to the
  private network's subnet (`10.62.0.0/16` by default, plus its exact IPv6 `/64` when the private
  network has IPv6 on).
- **Compose stack, or the variable left unset:** at startup Miabi looks up its private network (the
  one named by `MIABI_INTERNAL_NETWORK`, or labelled `io.miabi.role=platform-internal`) and trusts its
  subnets, plus loopback. The Compose files pin that network to `10.62.0.0/16`, the same as an
  installed stack. If the network cannot be found, Miabi trusts `10.62.0.0/16` and loopback and logs
  a warning. The startup log shows what it chose either way.

Set it yourself only when something else talks to Miabi directly and forwards client IPs, such as a
reverse proxy on the host that bypasses the gateway. List the gateway's network as well, or requests
through the gateway lose their client IP:

```bash
sudo miabi system env set MIABI_TRUSTED_PROXIES=10.62.0.0/16,192.0.2.7
sudo miabi system apply
```

On a Compose stack, set it in `.env`. Entries are CIDRs (`10.62.0.0/16`) or single addresses
(`192.0.2.7`). Never list a range that holds app containers — the shared gateway network
(`10.63.0.0/16`), or a broad range such as `10.0.0.0/8` or `fc00::/7`: any app there could then forge
its address. If any entry is invalid, Miabi logs an error
and trusts **no** proxy until it is fixed, so a typo cannot widen what is trusted.

:::note Two separate settings
`MIABI_TRUSTED_PROXIES` decides which forwarded IPs Miabi believes from the gateway. A CDN or load
balancer *in front of the gateway* is configured on the gateway instead, with `proxy.trustedProxies`
in `goma.yml` — see [The gateway config](/getting-started/installation#the-gateway-config).
:::

## Outbound email (SMTP)

Used for invitations, password resets, and welcome mails. Without a host and a from-address those
emails are **silently skipped** — nothing fails, they simply never arrive.

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_SMTP_HOST` | — | SMTP server hostname. Unset ⇒ platform email disabled |
| `MIABI_SMTP_PORT` | `587` | SMTP port |
| `MIABI_SMTP_USERNAME` | — | SMTP auth username |
| `MIABI_SMTP_PASSWORD` | — | SMTP auth password |
| `MIABI_SMTP_FROM` | — | From address, e.g. `Miabi <no-reply@example.com>` |
| `MIABI_SMTP_ENCRYPTION` | `starttls` | `starttls`, `tls`, or `none` |
| `MIABI_APP_NAME` | `Miabi` | Product name shown in those emails |

## Certificates & DNS

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_ACME_EMAIL` | — | Contact address registered with Let's Encrypt (Goma + node gateways) |
| `MIABI_ACME_DIRECTORY_URL` | — | ACME directory for **managed** DNS-01 certs. Empty = Let's Encrypt production; point at staging while testing to avoid rate limits |
| `MIABI_CERT_RENEW_DAYS` | `30` | Renew a managed certificate this many days before expiry |
| `MIABI_DNS_RECONCILE_MINUTES` | `30` | Cadence of the managed-DNS reconcile sweep |

## Encryption & key rotation

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_KEY_AUTO_ROTATE` | `false` | Enable the per-workspace encryption-key rotation cron |
| `MIABI_KEY_ROTATE_MONTHS` | `6` | Max age of an active key before rotation (re-encrypts the workspace's secrets) |
| `GOMA_CONFIG_ENCRYPTION_KEY` | — | Encrypts sensitive gateway config (middleware rules, TLS material) at rest: Miabi encrypts, Goma decrypts. Set the **same value on both** the `miabi` and `gateway` services (Miabi injects it into remote edge gateways automatically). Empty = off. See [Encryption](/security/encryption) |

## Builds & runners

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_RUNNER_IMAGE` | `miabi/runner:latest` | Runner image for the install and upgrade commands, for a mirror or private registry. With a `miabi/runner` release tag or `latest`, the commands use the newest stable release instead |
| `MIABI_BUILD_TIMEOUT_MINUTES` | `30` | Platform-wide cap on a single image build |
| `MIABI_RUNNER_WAIT_TIMEOUT_MINUTES` | `30` | How long a build waits for a free runner before failing. There is **no** local-build fallback |
| `MIABI_JOB_API_TOKEN_ENABLED` | `true` | Inject a short-lived `MIABI_JOB_TOKEN` into pipeline steps |

## Built-in registry

The registry is configured from **Admin → Container Registry**, or here. A variable set in the
environment **pins** its field: the console shows it read-only with the variable that owns it, and
changing it takes an environment edit and a restart. A variable left unset leaves that field to the
console, so an install that sets none of them is configured entirely from the UI — and one declared
by docker-compose or a Helm chart keeps its values authoritative.

The lock is per field, so pinning the hostname while managing storage from the console is fine.
Setting `MIABI_REGISTRY_HOST` turns the registry **on** and pins the switch; leave it unset to hand
the switch to the console. An invalid host refuses to boot.

The `s3` driver requires the `registry_s3` entitlement, checked where the driver is selected **and**
where it is used — at startup and before each garbage collection. Without a license, or with `s3`
and no bucket, the registry is **not started** and the reason is logged and shown on the Overview
tab. See [Registry](/registry/administration).

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_REGISTRY_ENABLED` | — | Only `false` is useful: it keeps the registry *off* even when `MIABI_REGISTRY_HOST` is set |
| `MIABI_REGISTRY_HOST` | — | Registry hostname; setting it **enables** the registry and pins the field. Unset ⇒ the console's value, else `registry.<domain>` under the default cluster's external domain; with neither, image distribution fails. Must be a bare DNS hostname with an optional port (no scheme, no path, not a single label) |
| `MIABI_REGISTRY_HTTPS_REDIRECT` | `true` | Redirect plaintext registry requests to HTTPS. Set `false` **only** when a TLS terminator (Cloudflare, nginx, a load balancer) sits in front of the gateway and the gateway's `proxy.trustedProxies` is not configured — otherwise the redirect loops and every push and pull fails. Configuring trusted proxies on the gateway is the better fix; see [Running behind a proxy](https://goma.jkaninda.dev/usermanual/running-behind-a-proxy.html) |
| `MIABI_REGISTRY_STORAGE` | `filesystem` | `filesystem` or `s3`; pins the driver when set. `s3` is an Enterprise feature, verified when selected and at startup |
| `MIABI_REGISTRY_STORAGE_CLASS` | — | Storage class the `filesystem` driver's volume lives on (a class on the control-plane node, or a shared one); pins the field when set. Unset ⇒ the console's value, else Docker's data root |
| `MIABI_REGISTRY_IMAGE` | — | Override the registry image (default `registry:3`) |
| `MIABI_REGISTRY_AUTH_URL` | `http://miabi:9000` | Where the gateway reaches Miabi's registry auth endpoint |
| `MIABI_REGISTRY_PLATFORM_TOKEN` | — | Pin the platform token (otherwise derived from the master encryption key) |
| `MIABI_REGISTRY_S3_ENDPOINT` | — | S3 endpoint URL (set it for MinIO; leave empty for Amazon S3) — pins the field when set |
| `MIABI_REGISTRY_S3_BUCKET` | — | S3 bucket — required when `MIABI_REGISTRY_STORAGE=s3` — pins the field when set |
| `MIABI_REGISTRY_S3_REGION` | — | S3 region — pins the field when set |
| `MIABI_REGISTRY_S3_ACCESS_KEY` | — | S3 access key — pins the field when set |
| `MIABI_REGISTRY_S3_SECRET_KEY` | — | S3 secret key (encrypted at rest) — pins the field when set |
| `MIABI_REGISTRY_S3_FORCE_PATH_STYLE` | `false` | Path-style addressing (MinIO and most S3-compatible stores) — pins the field when set |

## Nodes, networks & port forwarding

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_NODE_GATEWAY_IMAGE` | `jkaninda/goma-gateway:%GATEWAY_VERSION%` (v%MIABI_VERSION%) | Goma image deployed on edge-gateway nodes. The default is the gateway version this Miabi release is tested against, published with it on `versions.miabi.io` |
| `MIABI_CONTROL_URL` | falls back to `MIABI_API_URL` | Public URL remote nodes reach the control plane at |
| `MIABI_NETWORK_POOL_CIDR` | `10.64.0.0/12` | Address pool workspace networks are carved from. Must not overlap the shared `miabi-proxy` network (`10.63.0.0/16` by default — set with `miabi system setup --subnet` or `spec.networking.proxy.subnet`), your LAN or a VPN |
| `MIABI_NETWORK_SUBNET_PREFIX` | `24` | Prefix length per workspace network (a `/12` pool ⇒ 4096 networks) |
| `MIABI_NETWORK_IPV6` | `false` | Give every Miabi-created network a dual-stack address space. Needs Docker Engine 26+ unless `MIABI_NETWORK_IPV6_ULA_PREFIX` is set; on an older engine Miabi logs why and leaves it off rather than failing every network |
| `MIABI_NETWORK_IPV6_ULA_PREFIX` | generated by setup | The install's IPv6 prefix (`/48` or shorter, e.g. `fd42:6d69:6162::/48`); each network's `/64` is derived from it and its IPv4 subnet. `miabi system setup` generates a random one once and keeps it in `spec.networking.pool.ipv6UlaPrefix`. Unset on a Compose stack lets Docker assign each `/64`. With IPv6 on, workspace subnets must be `/24` or larger — see [IPv6](/networking/networks-and-subnets#ipv6) |
| `MIABI_HOST_PORT_MIN` | `1024` | Lowest host port Miabi may allocate |
| `MIABI_HOST_PORT_MAX` | `65535` | Highest host port Miabi may allocate |
| `MIABI_FORWARD_TTL_MINUTES` | `30` | How long a temporary database port-forward lives |
| `MIABI_FORWARD_BIND_ADDR` | `127.0.0.1` | Address the database forward listener binds to on the control plane. On a non-loopback address, only the IP that opened the forward may connect |
| `MIABI_FORWARD_ADVERTISE_HOST` | — | Host shown to the user in the forward's connection string |
| `MIABI_FORWARD_RELAY_IMAGE` | `alpine/socat:latest` | Image used for the forward relay container |
| `MIABI_METADATA_GUARD` | *(unset)* | Overrides [cloud metadata protection](/security/tenant-isolation#cloud-metadata-protection) for every cluster; unset, each cluster has its own switch, off by default. `true` blocks containers on every node from reaching cloud metadata services (`169.254.0.0/16`, Azure's `168.63.129.16`, Alibaba's `100.100.100.200`, AWS's `fd00:ec2::254`) with an nftables table, via an `mb-metadata-guard` container per node. DNS to those addresses stays open. `false` keeps it off everywhere and removes the guard and its table. Needs `nft` on the host |
| `MIABI_HOST_PROC` | `/host/proc` | procfs path for real host CPU/memory. The compose binds `/proc:/host/proc:ro` |
| `MIABI_NODE_PINNING` | `true` | Workspace members (Developer and above) may pin volumes, apps and databases to a node of their location. `false` leaves node choice to platform admins. A plan can override it; see [node placement](/nodes/node-placement#who-can-choose-a-node) |
| `MIABI_NODE_STATS_AGENT` | `true` | Remote nodes' agents push their host CPU/memory readings. `false` measures each remote node with a short-lived helper container instead |

## Container security profile

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_FORCE_NON_ROOT_USER` | `false` | Force every app & job container to a non-root UID regardless of plan |
| `MIABI_RESTRICTED_UID` | `100000` | The UID used by the restricted profile |
| `MIABI_SECURITY_INIT_IMAGE` | `busybox:latest` | Init image used to prepare restricted containers |
| `MIABI_CONTAINER_GRANTS_ENABLED` | `false` | Allow applications to be granted Linux capabilities and host devices. Off, nothing may be granted in **any** workspace — the system workspace included — and the console offers neither. See [Capabilities & devices](/applications/capabilities-and-devices) |

## Registration

Self-service sign-up is off until you turn it on. See [Authentication](/security/authentication).

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_REGISTRATION_ENABLED` | `false` | Open the `/register` page. Fixed at boot — **restart** to apply, and it is shown read-only in Platform Settings |
| `MIABI_REQUIRE_EMAIL_VERIFICATION` | — | Require a new account to confirm its address before it can sign in. Unset leaves it editable in Platform Settings; set here it is pinned read-only. Sign-up refuses to open if this is on with no SMTP configured |
| `MIABI_ALLOWED_SIGNUP_DOMAINS` | — | Comma-separated domain allow-list (`acme.com,acme.co.uk`); a subdomain matches its parent. Blank admits any domain. Same pinning rule as above |
| `MIABI_INVITATION_SIGNUP_ENABLED` | — | `true` / `false`: whether an invitee can [create their account from the invitation](/workspaces/members-and-invitations#signing-up-from-an-invitation) while sign-up is closed. Unset leaves it to Platform Settings (default on) |
| `MIABI_WORKSPACE_CREATION` | — | `anyone`, `except_invited` or `admins_only`: [who can create workspaces](/workspaces/organizations#who-can-create-workspaces). Unset leaves it to Platform Settings (default `except_invited`). Any other value refuses to boot |

## Licensing

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_LICENSE` | — | The signed license token itself, auto-installed on boot. Wins over `MIABI_LICENSE_FILE`; a DB-installed license still wins over both. The installer's `--license-file` sets it |
| `MIABI_LICENSE_FILE` | — | Path to a signed license token auto-installed on boot (air-gapped / IaC friendly). A newer DB-installed license still wins |
| `MIABI_BILLING_ENROLMENT_CODE` | — | One-time code that [connects the instance to Miabi Console](/administration/miabi-console) at boot. Needs `MIABI_BILLING_API_ENABLED=true`; a code already used is ignored |

## Platform backups

The [platform backup](/administration/platform-backup) destination, schedule, retention and
passphrase can be set with `MIABI_PLATFORM_BACKUP_*` variables instead of the admin page. When set,
the environment wins and the matching fields are locked in the UI — see
[Configuring from the environment](/administration/platform-backup#configuring-from-the-environment)
for the full list.

## Advanced

| Variable | Default | Description |
|----------|---------|-------------|
| `MIABI_DEV_MODE` | `false` | Relax production guards. Never enable on a public instance |
| `MIABI_OPENAPI_DOCS` | `true` | Serve the interactive API reference at `/docs` |
| `MIABI_MARKETPLACE_ENABLED` | `true` | Set to `false` to turn the marketplace sync off: workspaces see only the templates embedded in Miabi (offline / air-gapped). |
| `MIABI_MARKETPLACE_URL` | *(unset)* | Where templates are synced from. Unset leaves it to **Admin → Marketplace → Settings**, which defaults to `https://marketplace.miabi.io`; set, it **pins** that field. A server base URL is read through `/v1/catalog` (falling back to `/v1/export` on older servers); a `.json` URL is fetched as-is. Set to an explicit empty value for the same effect as `MIABI_MARKETPLACE_ENABLED=false`. Your **own** catalog requires an Enterprise license — see [running your own catalog](/marketplace/overview#running-your-own-catalog) |
| `MIABI_DELETION_GRACE_DAYS` | `7` | Days an admin-scheduled account deletion waits before the data is purged |
| `MIABI_RESTORE_MAX_MB` | `1024` | Max size of an uploaded database dump for restore |
| `MIABI_STORAGE_USAGE_ENABLED` | `true` | Periodically measure each volume's real on-disk usage (`docker system df`) and cache it, so the UI shows declared-vs-used. Off ⇒ no filesystem walks; the UI shows declared sizes only |
| `MIABI_STORAGE_USAGE_MINUTES` | `60` | Cadence of that measurement sweep. Raise it on nodes with many/large volumes where the `df` walk is heavy |
| `MIABI_DATABASE_SIZE_CRON` | `20 2 * * *` | Cron schedule (platform timezone) for the nightly sweep that measures every **running** database instance's on-disk size. Without it, sizes refresh only when a detail page is opened and the value is over a day old — so a database nobody looks at is never measured. Set to an empty value to disable |
| `MIABI_WEBHOOK_ALLOW_PRIVATE_TARGETS` | `false` | Allow outbound webhooks to RFC1918/ULA addresses. Loopback and link-local (incl. cloud metadata) are always blocked |
| `MIABI_BACKUP_ALLOW_PRIVATE_TARGETS` | `false` | Allow workspace S3 backup endpoints on RFC1918/ULA addresses, such as a MinIO on your LAN. Loopback and link-local (incl. cloud metadata) are always blocked. Since 1.10.38 |
| `MIABI_EXTERNAL_REGISTRY_ALLOW_PRIVATE_TARGETS` | `false` | Allow the connection test of an external registry to reach RFC1918/ULA addresses. Image pulls are not affected by this setting. Loopback and link-local (incl. cloud metadata) are always blocked. Since 1.10.38 |
| `MIABI_GIT_ALLOW_PRIVATE_TARGETS` | `false` | Allow Git repositories (app sources, pipelines and GitOps) on RFC1918/ULA addresses, such as a Gitea or GitLab on your LAN. Loopback and link-local (incl. cloud metadata) are always blocked. Since 1.10.41; see [Git servers on a private network](/applications/deploy-from-git#git-servers-on-a-private-network) |
| `MIABI_ALLOW_DOWNGRADE` | `false` | Boot even when the binary is older than the version recorded in the database |
| `MIABI_API_URL` | — | Public base URL of the API, when it differs from `MIABI_WEB_URL` |

## Platform roles

Per-workspace roles are **Owner > Admin > Developer > Viewer**. The **platform admin** is seeded on
first boot from `MIABI_ADMIN_EMAIL` / `MIABI_ADMIN_PASSWORD`; that account manages nodes and
platform-wide settings. See
[Roles & Permissions](/workspaces/roles-and-permissions) and
[Platform Admin](/administration/platform-admin).

## Next steps

- [Quick Start](/getting-started/quickstart) — deploy your first application.
- [Security](/security/authentication) — harden your instance.
