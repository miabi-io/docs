---
sidebar_position: 2
title: Workspace Analytics
description: HTTP traffic, performance and web analytics for your apps — derived from the gateway, no instrumentation, no cookies.
---

# Workspace Analytics

Workspace Analytics answers *"who is hitting my apps, how fast, is anything
failing, and is anyone on the site right now?"* — without adding a single line of
code to your app. Every request already flows through **Goma Gateway**; Miabi
turns that stream into minute-bucketed rollups and four dashboards, scoped per
workspace (and per app).

It is **privacy-first by design**: cookieless, the client IP is resolved to a
country at the edge and then dropped, unique visitors are counted with a
daily-salted hash, and no per-request rows or PII are ever stored.

:::info Requires Goma Gateway
The dashboards are rollups of a per-request event stream that **only Goma
publishes**. Requests to your apps never pass through the Miabi control plane, so
there is no second source to fall back on: on an install that uses a different
edge proxy (for example the [Traefik Compose
variant](https://github.com/miabi-io/miabi/blob/main/examples/compose/compose.traefik.yaml)),
every panel — Traffic, Performance, Web Analytics and the live-visitor count —
stays empty rather than partially populated. Set `MIABI_ANALYTICS_ENABLED=false`
there so no consumer runs waiting on a stream nothing writes, and use your
proxy's own metrics or access logs instead.
:::

![Workspace Analytics data pipeline](/img/analytics-pipeline.svg)

## The four views

Open **Analytics** in the sidebar. A shared header carries the time range
(30 min · 1h · 24h · 7d · 30d, or **Custom**), an app filter, a **live visitor count**, and the
absolute window the range resolves to — all four tabs share them.

**Custom** picks a From and To date; both days are included, cut at your local midnight. It reaches
at most 90 days back, and no further than the plan's [retention](#retention--export). Over the API it is
`range=<from>..<to>`, each an RFC 3339 time or a `YYYY-MM-DD` date (UTC midnight), with `to`
exclusive.

- **Overview** — headline tiles (requests, unique visitors, data served, and
  **server errors (5xx)** with client errors (4xx) beside it), a
  requests-over-time chart that separates success / 4xx / 5xx, and the status-code
  split as a ring with every class and its count beside it.

  ![Analytics Overview: headline tiles, requests over time, and the status breakdown](/img/screenshots/analytics-overview.png)

- **HTTP Traffic** — a world **map of requests by country** (from GeoIP), plus
  breakdowns by country, method, status code and path. **Countries** and **Top paths**
  list every entry with its share, scroll, and get a filter box once they pass 15
  rows. Hovering a country row highlights it on the map; clicking the map or a row
  pins it. Under the map, a [credit](#attribution) names the GeoIP source when your platform
  admin has set one. Paths are the **request paths** the gateway saw (`/api/v1/orders/42`), not
  route patterns — so an app with ids in its URLs shows many low-count rows rather
  than one grouped `/api/v1/orders/:id`, with the rest of the tail folded into an
  **Other** row.

  ![Analytics HTTP Traffic: the requests-by-country map with method, status and path breakdowns](/img/screenshots/analytics-http-traffic.png)

- **Performance** — request vs. upstream latency percentiles (p50/p95/p99),
  gateway overhead (total − upstream), p95 over time, and the slowest routes.
- **Web Analytics** — cookieless visitors, page views, and audience breakdowns:
  top pages, referrers, countries, browsers, operating systems, devices, and a
  human-vs-bot split. `curl` is reported as its own browser family, and a **Top
  user agents** panel lists the raw `User-Agent` strings (clipped to 180
  characters) with their share and a search box, so you can see exactly which
  clients and scripts are calling. Top pages and countries show the top 15, with
  the remainder in an **Other** row.

:::tip 4xx and 5xx are not the same
Client errors (4xx — 404s, failed auth, bots) are usually noise; server errors
(5xx) are the real health signal. Analytics keeps them separate everywhere, and
the Overview error tile leads with the 5xx rate so a flood of 404s never reads
as an outage.
:::

:::note Times are local, except daily buckets
Charts label their axis in **your browser's timezone**, and the header spells out
the absolute window behind the selected range. The one exception is the 7-day and
30-day views: those bucket by **UTC day**, so they are labelled in UTC — a bucket
cut at UTC midnight would otherwise be shown under the wrong date for anyone west
of Greenwich. Tooltips on daily bars say so.
:::

## Live visitors

The analytics header and the workspace dashboard both show a **live visitor
count**: distinct visitors seen in the last five minutes, per workspace (and per
app when the filter is set). It comes off the same event stream as everything
else, keyed on the same daily-salted visitor id — no cookies, no extra
instrumentation.

Bots are excluded, using the same user-agent rule as the human-vs-bot split, so a
crawler sweeping the site doesn't read as an audience.

The window matters more than it looks: it spans the gap **between one visitor's
requests**, not the length of their visit. Somebody reading a page sends nothing
for minutes and is still there, which is why five minutes is the norm across
analytics products. A gateway fronting an API, whose clients poll every few
seconds, reads truer lower — set `MIABI_ANALYTICS_LIVE_WINDOW_SECONDS` to change
it.

:::note Two live numbers, two settings
Goma also exposes its own real-time visitors **Prometheus gauge**, computed
independently and gateway-wide (no workspace dimension). If you change the window
on one side, change it on the other — Miabi's
`MIABI_ANALYTICS_LIVE_WINDOW_SECONDS` and the gateway's `monitoring.visitorTTL`
default to the same five minutes, and will disagree visibly if they drift apart.
:::

## On the workspace dashboard

You don't have to open Analytics to see whether traffic is healthy. The
[dashboard](/concepts/web-console) carries a **Traffic** card: requests,
visitors, 5xx rate and p95 for the last 24 hours — each against the previous 24
hours — plus the requests-over-time chart and the live visitor count. It reads a
lighter summary endpoint than the full dashboards, so it costs a fraction of a
report, and it hides itself if analytics isn't reachable rather than showing an
error on an otherwise-working dashboard.

## On a route

A route's [request flow](/routes/request-flow) shows that route's last 15 minutes on its
drawing: request rate, visitors, time spent in the gateway, p95 and 5xx, and the requests its
middlewares answered early (`26 × 301`, `38 × 401`). Status codes are kept per exact code for 3xx,
4xx and 5xx from this version on; traffic recorded before shows only the classes.

During a [canary](/applications/canary-deployments), traffic is also kept per release when the
gateway reports which backend answered each request. The route then shows the measured split and
each release's errors, and an automatic rollout uses the same numbers to [pause itself on
errors](/applications/canary-deployments#pausing-on-errors).

## Apps on edge-gateway nodes

An app served by a node's own [edge gateway](/nodes/adding-a-node) is counted too. That gateway
publishes its events into the node's local Redis as a store-and-forward buffer, and the node's agent
drains it to the control plane, which appends them to the same `goma:analytics` stream. Nothing extra
needs configuring, and a node that is briefly disconnected catches up when it reconnects.

The control plane only accepts events for routes the reporting node actually serves; anything else is
dropped and counted in `miabi_analytics_rejected_events_total{node}` (see
[Monitoring](/operations/monitoring#prometheus-integration)), since a node claiming someone else's
traffic is a compromise signal.

## Enabling it

Analytics is on by default, but it needs the gateway to emit events and both
sides to share the **same Redis database**. This applies to the manager's gateway; edge-gateway
nodes forward through their agent instead (see above).

1. **Goma Gateway** — enable the event stream (and, for the country panels, mount
   a GeoIP database). Either in `goma.yml`:

   ```yaml
   gateway:
     analytics:
       enabled: true
       stream: goma:analytics
   ```

   …or from the gateway's environment, which overrides the file:

   ```bash
   GOMA_ANALYTICS_ENABLED=true
   GOMA_ANALYTICS_STREAM=goma:analytics
   GOMA_REDIS_DB=0            # must equal Miabi's MIABI_REDIS_DB
   ```

   The [Compose example](https://github.com/miabi-io/miabi/tree/main/examples/compose)
   ships analytics already enabled, and a commented-out `./geoip:/etc/goma/geoip:ro` mount for the
   [GeoIP database](#geoip-database).

2. **Miabi** — the consumer reads that stream (defaults shown):

   ```bash
   MIABI_ANALYTICS_ENABLED=true
   MIABI_ANALYTICS_STREAM=goma:analytics
   MIABI_ANALYTICS_FLUSH_SECONDS=15
   MIABI_ANALYTICS_RETENTION_DAYS=90
   MIABI_ANALYTICS_LIVE_WINDOW_SECONDS=300   # how long a visitor counts as "live"
   MIABI_REDIS_DB=0          # must equal Goma's GOMA_REDIS_DB
   ```

Data appears a couple of minutes after traffic starts (closed minute buckets
flush on a short grace window) — except the [live visitor
count](#live-visitors), which is immediate.

## GeoIP database

The country map and the [geo-block middleware](/networking/routing-and-middlewares)
need a GeoIP database on the gateway. **Miabi ships and downloads none** — see
[why](#why-miabi-does-not-ship-one) — so you supply it:

1. Download a country-level database in MaxMind-DB (`.mmdb`) format — the options are
   below.
2. Save it as **`/etc/miabi/geoip/country.mmdb`** (the `geoip/` directory beside
   `goma.yml`; if you moved the config with `MIABI_ETC`, it is there instead). The name
   `GeoLite2-Country.mmdb` is also recognized.
3. If its license asks for a credit — the free ones do — [set it](#attribution).

No restart: the gateway checks the file every 5 minutes, so countries start appearing
within 5 minutes. To turn geo off without deleting the file, set
`MIABI_GEOIP=off` and re-run `sudo miabi system setup`.

### Updating the database

The free databases are refreshed monthly. Replace the file in `/etc/miabi/geoip/` however
you like — copy over it, `mv` a new one into place, or point
[`geoipupdate`](https://github.com/maxmind/geoipupdate) at the directory
(`DatabaseDirectory /etc/miabi/geoip`). The gateway loads the new database within 5
minutes, without a restart and without dropping a request. A corrupt or half-copied file
is ignored and the previous database stays in use; the gateway log says why.

:::note Upgrading from an earlier release
Earlier releases read the database from `/etc/miabi/country.mmdb`. `sudo miabi system setup`
(or `miabi system upgrade`) moves it into `/etc/miabi/geoip/` for you.
:::

### Country header for your apps

With a database in place, the gateway can also tell your apps where each request comes
from, so they don't need a GeoIP database of their own (for localisation, currency or tax
defaults, consent banners). Turn it on in the install manifest:

```yaml
spec:
  gateway:
    countryHeader: true
```

Then re-run `sudo miabi system setup`, which recreates the gateway. Every request reaching an
app carries `X-Goma-Country` with the ISO 3166-1 alpha-2 code, e.g. `X-Goma-Country: DE`.

- The header is **omitted** when the country is unknown: no database, a private or
  internal address, or an address the database does not cover.
- A client cannot fake it: any `X-Goma-Country` sent with the request is stripped before
  the gateway sets its own.
- It covers WebSocket and server-sent-event connections too.

### Where to get one

| Database | License | Cost |
|---|---|---|
| [DB-IP IP-to-Country Lite](https://db-ip.com/db/lite.php) | CC BY 4.0 — **you must credit DB-IP** wherever the data is shown | Free, monthly |
| [IP2Location LITE DB1](https://lite.ip2location.com/) | CC BY-SA 4.0 — attribution + share-alike | Free, monthly, registration |
| [MaxMind GeoLite2 Country](https://dev.maxmind.com/geoip/geolite2-free-geolocation-data) | [GeoLite EULA](https://www.maxmind.com/en/geolite/eula) — **you must credit MaxMind**; no redistribution without consent; replace old versions within 30 days of a new release | Free, needs a MaxMind account + license key |
| MaxMind GeoIP2 / DB-IP commercial | Commercial terms, no attribution clause | Paid |

Any of them works — Goma reads the MMDB format, not a specific vendor. The free ones
are accurate enough for country-level traffic analytics.

### Attribution

The free databases ask you to credit their source on pages that display their data. If yours
does, set the credit once in **Admin → Platform → Platform Settings → GeoIP attribution**:

| Setting | Example |
|---|---|
| **Source of the GeoIP database** (`geoip_origin`) | `IP Geolocation by DB-IP` |
| **Link to the source** (`geoip_url`) | `https://db-ip.com` |

Every workspace then sees *GeoIP data: IP Geolocation by DB-IP*, linked to the source, under the
world map and every country list, including the one on the dashboard. The source can be a name or
the full sentence your provider asks for (up to 200 characters); the link must be an `http(s)` URL.
Leave both blank to show no credit.

If the credit is missing, Miabi tells platform admins, never workspace members. From Goma Gateway
1.2.8 the gateway reports which database it loaded, so Platform Settings names it and offers the
matching credit in one click for GeoLite2, DB-IP Lite and IP2Location LITE, and the world map
carries a reminder. With an older gateway or a
database Miabi does not recognize, Platform Settings only suggests checking the license.

These settings only display text; they don't download a database. Update them when you change
provider: Miabi does not check that an existing credit matches the database. Choosing the wording
your license requires remains your responsibility, which is part of why Miabi does not choose a
database for you.

### Why Miabi does not ship one

MaxMind's [GeoLite EULA](https://www.maxmind.com/en/geolite/eula) forbids disclosing
their databases to third parties without written consent, so Miabi cannot bundle or
mirror GeoLite2 — and the community GitHub mirrors that do are neither licensed to nor
stable (they prune old releases, so pinned URLs break within the month).

The permissive alternatives *are* redistributable, but they oblige whoever displays the
data to credit the source. Auto-downloading one would silently make that promise on your
behalf, for your deployment, without you knowing it had been made. Handing you the choice
is the honest version — and it costs one download.

## Retention & export

Every edition gets all dashboards and the world map, the read API, and retention that is
configurable (90 days by default, `MIABI_ANALYTICS_RETENTION_DAYS`). CSV export is Enterprise:

| | Community | Enterprise |
|---|---|---|
| All dashboards + world map | ✅ | ✅ |
| Read API | ✅ | ✅ |
| Retention | configurable (90 days by default) | configurable (90 days by default) |
| CSV export | — | ✅ (`analytics_export`) |

The **Export** button is enabled with an Enterprise license.

## Troubleshooting

**The dashboard is empty even though there's traffic.** In almost every case the
gateway and Miabi are on **different Redis databases**, so the events never reach
the consumer. Confirm `GOMA_REDIS_DB` equals `MIABI_REDIS_DB`, then check the
stream is filling:

```bash
redis-cli -n <db> XLEN goma:analytics          # should grow with traffic
redis-cli -n <db> XINFO GROUPS goma:analytics   # a "miabi-analytics" group, lag ~0
```

Also make sure real traffic reached a **routed app** (the gateway only emits on
proxied requests — hitting the dashboard itself doesn't count), and that the
event's route name looks like `mb-ws<id>-<slug>` (that prefix is how a request is
attributed to a workspace).

**No country data / empty map.** The gateway has no GeoIP database — Miabi never
installs one. See [GeoIP database](#geoip-database); analytics keeps working
without it, just without countries. If you did place the file, confirm it is in
`/etc/miabi/geoip/` and named `country.mmdb`, wait up to 5 minutes, and check the gateway log
(`docker logs miabi-gateway`) for a GeoIP line saying why it was not loaded.
Requests from private addresses (`10.x`, `192.168.x`) never resolve to a country, so a test from
your own network leaves the map empty. If the gateway sits behind another proxy, it must
[trust that proxy](/networking/reverse-proxy-and-traefik) to see the visitor's address.

**Platform Settings doesn't show the database in use.** The gateway reports it from Goma Gateway
1.2.8, within a minute of loading the file, and only with analytics enabled. An older gateway still
resolves countries; set the [credit](#attribution) by hand.

## What it is not

Workspace Analytics is request/traffic analytics, distinct from
[Monitoring](/operations/monitoring) (container CPU/memory/health) and the
[Audit Log](/operations/audit-log) (a compliance record of user actions).
