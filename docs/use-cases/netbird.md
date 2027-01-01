---
sidebar_position: 11
title: Private network with NetBird
description: Self-host NetBird, an open-source WireGuard mesh VPN, on Miabi from one manifest, and optionally publish services running on your devices through the NetBird Proxy.
---

# Private network with NetBird

[NetBird](https://netbird.io) connects your laptops, servers and phones in a private WireGuard
network. This guide runs your own NetBird on Miabi, behind the Miabi gateway, from one
[manifest](/cicd/manifest-reference). A second, optional manifest adds the **NetBird Proxy**, which
publishes web services running on your devices at `https://<name>.netbird.example.com`.

**Good for:** reaching servers and internal tools from anywhere without exposing them, linking
machines in different places, and publishing an app that runs behind a home router.

![Browsers and NetBird devices reach the Miabi server through Goma Gateway, which routes to the NetBird dashboard, the NetBird server with PostgreSQL, and the optional NetBird Proxy; devices use STUN on port 3478 and connect to each other over WireGuard](/img/diagrams/uc-netbird.png)

## What it deploys

| Manifest | Resources |
|---|---|
| [`netbird.yaml`](pathname:///examples/netbird/netbird.yaml) | NetBird server (management, signal, relay, STUN and login), its dashboard, a PostgreSQL instance with three databases, a volume, generated secrets, the domain and eight routes |
| [`netbird-proxy.yaml`](pathname:///examples/netbird/netbird-proxy.yaml) | Optional: the NetBird Proxy, its internal certificate and one route |

Tested with NetBird 0.86.1, its dashboard 2.104.0 and PostgreSQL 18.

## Requirements

- **Miabi 1.10.32 or later**, and the [CLI](/cicd/cli) signed in to your workspace.
- **A DNS record** for `netbird.example.com`, pointing to your server.
- **Open ports** `80/tcp`, `443/tcp` and `3478/udp`.
- **A platform admin**, to prepare the gateway and approve the STUN port.

## 1. Prepare the gateway

NetBird clients use gRPC and keep connections open for a long time. Both need a change on the
gateway, made on the host.

**Version.** Use a Goma Gateway release newer than 1.2.7. Up to 1.2.7, the gateway drops the HTTP
trailers that gRPC needs: the dashboard works, but devices cannot connect. Until a newer release is
out, use the `nightly` image:

```bash
sudo miabi system upgrade miabi-gateway --version nightly
```

**Timeouts.** With the defaults, long connections are cut about once a minute. Turn off the read and
write timeouts in `/etc/miabi/goma.yml`:

```yaml
gateway:
  timeouts:
    read: 0
    write: 0
```

```bash
sudo miabi system restart miabi-gateway
```

:::caution This affects every site
The gateway serves all your apps and the Miabi console. Restarting it interrupts them briefly, and
the new timeouts apply to all of them.
:::

## 2. Deploy NetBird

Download the manifest and put your hostname in it:

```bash
curl -fsSLO https://docs.miabi.io/examples/netbird/netbird.yaml
sed -i.bak 's/netbird\.example\.com/vpn.your-domain.com/g' netbird.yaml
```

<details>
<summary>Show <code>netbird.yaml</code></summary>

```yaml title="netbird.yaml"
# NetBird on Miabi: management, signal, relay, STUN, login and dashboard on one hostname.
#
#   client ──443──> Miabi gateway (public TLS certificate)
#                     ├─ gRPC, /relay /ws-proxy /api /oauth2 ─ https/h2 ─> netbird-server:443
#                     └─ everything else ───────────────────── http ─────> netbird-dashboard:80
#   client ──3478/udp──> netbird-server (STUN, published on the node)
#
# Replace every netbird.example.com with your hostname, then:
#   miabi apply -f netbird.yaml
#
# Read https://docs.miabi.io/use-cases/netbird first: the gateway needs two settings for gRPC.
#
# Why netbird-server serves TLS: its gRPC needs HTTP/2 all the way, and the gateway speaks
# HTTP/2 only to an https backend. The server uses a self-signed certificate that only the
# gateway sees; clients get the gateway's public certificate.
#
# Back up the secret netbird-key-seed with the databases: without it their encrypted fields
# cannot be read.
---
apiVersion: miabi.io/v1
kind: Stack
metadata:
  name: netbird
spec:
  description: NetBird server and dashboard.
---
# Relay shared secret (NB_AUTH_SECRET).
apiVersion: miabi.io/v1
kind: Secret
metadata:
  name: netbird-auth-secret
spec:
  generate: true
  length: 48
---
# Seed the store encryption key is derived from. NEVER rotate or regenerate it:
# a different key cannot read the existing database.
apiVersion: miabi.io/v1
kind: Secret
metadata:
  name: netbird-key-seed
spec:
  generate: true
  length: 64
---
# PostgreSQL: one instance, a database per NetBird store.
apiVersion: miabi.io/v1
kind: DatabaseInstance
metadata:
  name: netbird-db
spec:
  engine: postgres
  version: "18-alpine"
  resources:
    memory: 512Mi
    cpu: "0.5"
---
# Accounts, peers, policies and proxy access logs.
apiVersion: miabi.io/v1
kind: Database
metadata:
  name: netbird
spec:
  engine: postgres
  instance:
    type: shared
    name: netbird-db
  backup:
    schedule: daily
    retention:
      keep: 7
      days: 30
---
# Activity events.
apiVersion: miabi.io/v1
kind: Database
metadata:
  name: netbird-events
spec:
  engine: postgres
  instance:
    type: shared
    name: netbird-db
  backup:
    schedule: daily
    retention:
      keep: 7
      days: 30
---
# Login accounts (embedded identity provider).
apiVersion: miabi.io/v1
kind: Database
metadata:
  name: netbird-idp
spec:
  engine: postgres
  instance:
    type: shared
    name: netbird-db
  backup:
    schedule: daily
    retention:
      keep: 7
      days: 30
---
# NetBird's data directory (downloaded GeoIP files); the stores are in PostgreSQL.
apiVersion: miabi.io/v1
kind: Volume
metadata:
  name: netbird-data
spec:
  size: 5Gi
---
apiVersion: miabi.io/v1
kind: Config
metadata:
  name: netbird-config
spec:
  sensitive: true   # holds the database credentials
  data:
    config.yaml: |
      server:
        listenAddress: ":443"
        exposedAddress: "https://netbird.example.com:443"
        stunPorts:
          - 3478
        metricsPort: 9090
        healthcheckAddress: ":9000"
        logLevel: "info"
        logFile: "console"
        # Placeholder only: NB_AUTH_SECRET overrides it (NetBird >= 0.83).
        authSecret: "overridden-by-NB_AUTH_SECRET"
        dataDir: "/var/lib/netbird/"
        # Self-signed, written by the entrypoint below; needed for HTTP/2 from the gateway.
        tls:
          certFile: "/etc/netbird-tls/tls.crt"
          keyFile: "/etc/netbird-tls/tls.key"
        auth:
          issuer: "https://netbird.example.com/oauth2"
          localAuthDisabled: false
          signKeyRefreshEnabled: true
          dashboardRedirectURIs:
            - "https://netbird.example.com/nb-auth"
            - "https://netbird.example.com/nb-silent-auth"
          cliRedirectURIs:
            - "http://localhost:53000/"
        store:
          engine: "postgres"
          dsn: "host={{ .databases.netbird.host }} port={{ .databases.netbird.port }} user={{ .databases.netbird.user }} password={{ .databases.netbird.password }} dbname={{ .databases.netbird.name }} sslmode=disable"
          # Set through NB_STORE_ENCRYPTION_KEY by the entrypoint below.
          encryptionKey: ""
        activityStore:
          engine: "postgres"
          dsn: "host={{ .databases.netbird-events.host }} port={{ .databases.netbird-events.port }} user={{ .databases.netbird-events.user }} password={{ .databases.netbird-events.password }} dbname={{ .databases.netbird-events.name }} sslmode=disable"
        authStore:
          engine: "postgres"
          dsn: "host={{ .databases.netbird-idp.host }} port={{ .databases.netbird-idp.port }} user={{ .databases.netbird-idp.user }} password={{ .databases.netbird-idp.password }} dbname={{ .databases.netbird-idp.name }} sslmode=disable"
        reverseProxy:
          # One proxy sits in front of the server: the Miabi gateway.
          trustedHTTPProxiesCount: 1
---
apiVersion: miabi.io/v1
kind: Application
metadata:
  name: netbird-server
spec:
  image: netbirdio/netbird-server
  tag: "0.86.1"
  stack: netbird
  # Derive the 32-byte store key from the Miabi secret, create the internal certificate,
  # then hand over to netbird-server.
  entrypoint: ["/bin/sh", "-c"]
  command:
    - |
      set -e
      NB_STORE_ENCRYPTION_KEY="$(printf %s "$NETBIRD_KEY_SEED" | openssl dgst -sha256 -binary | openssl base64 -A)"
      export NB_STORE_ENCRYPTION_KEY
      unset NETBIRD_KEY_SEED
      mkdir -p /etc/netbird-tls
      openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 3650 \
        -subj "/CN=netbird-server" -addext "subjectAltName=DNS:netbird-server" \
        -keyout /etc/netbird-tls/tls.key -out /etc/netbird-tls/tls.crt 2>/dev/null
      exec /go/bin/netbird-server --config /etc/netbird/config.yaml
  ports:
    # API, OAuth2, gRPC, relay and WebSocket. https, so the gateway connects over HTTP/2.
    - container: 443
      name: https
      scheme: https
      primary: true
    # STUN, straight on the node. Needs admin approval, then a redeploy, unless the
    # workspace is privileged.
    - container: 3478
      protocol: udp
      publish: true
      hostPort: 3478
  env:
    NB_AUTH_SECRET: "{{ .secrets.netbird-auth-secret }}"
    NETBIRD_KEY_SEED: "{{ .secrets.netbird-key-seed }}"
  mounts:
    - volume: netbird-data
      path: /var/lib/netbird
    - config: netbird-config
      key: config.yaml
      path: /etc/netbird/config.yaml
  deployment:
    runtime: container
    strategy: recreate      # in-memory peer state and a fixed host port: never two at once
  healthcheck:
    type: none
  resources:
    memory: 512Mi
    cpu: "1"
---
apiVersion: miabi.io/v1
kind: Application
metadata:
  name: netbird-dashboard
spec:
  image: netbirdio/dashboard
  tag: "v2.104.0"
  stack: netbird
  ports:
    - container: 80
      name: http
      scheme: http
  env:
    NETBIRD_MGMT_API_ENDPOINT: "https://netbird.example.com"
    NETBIRD_MGMT_GRPC_API_ENDPOINT: "https://netbird.example.com"
    AUTH_AUDIENCE: netbird-dashboard
    AUTH_CLIENT_ID: netbird-dashboard
    AUTH_CLIENT_SECRET: ""
    AUTH_AUTHORITY: "https://netbird.example.com/oauth2"
    USE_AUTH0: "false"
    AUTH_SUPPORTED_SCOPES: "openid profile email groups"
    AUTH_REDIRECT_URI: /nb-auth
    AUTH_SILENT_REDIRECT_URI: /nb-silent-auth
    NGINX_SSL_PORT: "443"
    LETSENCRYPT_DOMAIN: none
  healthcheck:
    type: http
    path: /
    port: 80
    startPeriodSeconds: 20
  resources:
    memory: 128Mi
    cpu: "0.25"
---
# Verify it in the console after the first apply; the routes serve once it is verified.
# Remove this block if a wildcard domain above it (example.com) is already in the workspace.
apiVersion: miabi.io/v1
kind: Domain
metadata:
  name: netbird.example.com
spec:
  wildcard: true   # also covers <name>.netbird.example.com, for netbird-proxy.yaml
  tls:
    mode: acme
---
# The gateway matches the longest path first, so these win over the dashboard's "/".
# Paths must reach the server unchanged: no rewrite.
# Native gRPC.
apiVersion: miabi.io/v1
kind: Route
metadata:
  name: netbird-grpc-management
spec:
  hosts: [netbird.example.com]
  path: /management.ManagementService
  app: netbird-server
  port: https
---
apiVersion: miabi.io/v1
kind: Route
metadata:
  name: netbird-grpc-signal
spec:
  hosts: [netbird.example.com]
  path: /signalexchange.SignalExchange
  app: netbird-server
  port: https
---
# Used only by NetBird's own reverse-proxy feature.
apiVersion: miabi.io/v1
kind: Route
metadata:
  name: netbird-grpc-proxy
spec:
  hosts: [netbird.example.com]
  path: /management.ProxyService
  app: netbird-server
  port: https
---
# Relay and the WebSocket fallbacks for gRPC.
apiVersion: miabi.io/v1
kind: Route
metadata:
  name: netbird-relay
spec:
  hosts: [netbird.example.com]
  path: /relay
  app: netbird-server
  port: https
---
apiVersion: miabi.io/v1
kind: Route
metadata:
  name: netbird-ws-proxy
spec:
  hosts: [netbird.example.com]
  path: /ws-proxy
  app: netbird-server
  port: https
---
# REST API and embedded identity provider.
apiVersion: miabi.io/v1
kind: Route
metadata:
  name: netbird-api
spec:
  hosts: [netbird.example.com]
  path: /api
  app: netbird-server
  port: https
---
apiVersion: miabi.io/v1
kind: Route
metadata:
  name: netbird-oauth2
spec:
  hosts: [netbird.example.com]
  path: /oauth2
  app: netbird-server
  port: https
---
# Dashboard (everything else).
apiVersion: miabi.io/v1
kind: Route
metadata:
  name: netbird
spec:
  hosts: [netbird.example.com]
  path: /
  app: netbird-dashboard
  port: http
```

</details>

Preview the changes, then apply them:

```bash
miabi apply -f netbird.yaml --dry-run
miabi apply -f netbird.yaml
```

`netbird-server` may restart a few times while PostgreSQL starts.

## 3. Verify the domain

Open **Domains** in the console and [verify](/networking/domains#verifying-ownership) your hostname.
The routes stay **offline** until you do.

If a verified wildcard domain in the workspace already covers the hostname, remove the `Domain`
document from the manifest before you apply it.

![The NetBird routes in the Miabi console, all live](/img/screenshots/netbird-routes.jpg)

## 4. Publish the STUN port

STUN helps devices connect directly to each other. It uses a port on the node, which needs approval
unless the workspace is [privileged](/administration/workspace-oversight#privileged-workspaces).

1. A platform admin approves `3478/udp` under **Platform admin → Security Center → Host ports**. See
   [Moderating host ports](/administration/workspace-oversight#moderating-host-ports).
2. Redeploy, because the port is published on the next deploy:

   ```bash
   miabi apps deploy netbird-server --wait
   ```

Without this step NetBird still works, but devices may have to send their traffic through the relay.

## 5. Connect your devices

Open `https://netbird.example.com/setup` and create the admin account.

:::warning Do this straight away
Until the account exists, anyone who can reach the page can create it.
:::

Then [install NetBird](https://docs.netbird.io/get-started/install) on a device and connect it:

```bash
netbird up --management-url https://netbird.example.com
netbird status
```

![Two connected devices in the NetBird dashboard](/img/screenshots/netbird-peers.jpg)

## Publish services with NetBird Proxy

Optional. Open a web service running on any connected device from a browser, without opening a port on
that device.

1. **DNS.** Point `*.netbird.example.com` to your server.

2. **Certificate.** Issue a wildcard certificate named `netbird-wildcard`. The domain needs a
   connected [DNS provider](/networking/dns-providers):

   ```bash
   miabi certificates issue netbird.example.com --wildcard --name netbird-wildcard
   ```

   Or import one you already have:

   ```bash
   miabi certificates import netbird-wildcard --cert wildcard.crt --key wildcard.key
   ```

3. **Token.** Open the shell of `netbird-server` in the console and create a proxy token. It is shown
   once:

   ```bash
   /go/bin/netbird-server admin token create --name miabi-proxy --config /etc/netbird/config.yaml
   ```

   Save it as a [secret](/secrets/overview). Paste it, press Enter, then Ctrl-D:

   ```bash
   miabi secrets set netbird-proxy-token --from-file -
   ```

4. **Deploy**, with the same hostname as before:

   ```bash
   curl -fsSLO https://docs.miabi.io/examples/netbird/netbird-proxy.yaml
   sed -i.bak 's/netbird\.example\.com/vpn.your-domain.com/g' netbird-proxy.yaml
   miabi apply -f netbird-proxy.yaml
   ```

   <details>
   <summary>Show <code>netbird-proxy.yaml</code></summary>

   ```yaml title="netbird-proxy.yaml"
   # NetBird Proxy (optional): publishes HTTP services running on your NetBird peers at
   # https://<name>.netbird.example.com.
   #
   #   browser ──443──> Miabi gateway (TLS for *.netbird.example.com)
   #                      └─ https ─> netbird-proxy:443 ─ WireGuard (P2P or relay) ─> peer
   #
   # Apply netbird.yaml first. Then replace every netbird.example.com here too, and create:
   #   - a DNS record for *.netbird.example.com, pointing to the gateway
   #   - the certificate "netbird-wildcard"
   #   - the secret "netbird-proxy-token"
   # https://docs.miabi.io/use-cases/netbird has the commands. Then:
   #   miabi apply -f netbird-proxy.yaml
   #
   # HTTP services only: TLS passthrough and raw TCP/UDP need the client's own connection, which
   # ends at the gateway.
   ---
   # Private CA only. If netbird.example.com has a certificate from your own CA, uncomment this
   # Config, paste the CA certificate (never its key), and uncomment SSL_CERT_FILE and the
   # mount below. The proxy connects to that address and trusts only public CAs by default.
   #
   # apiVersion: miabi.io/v1
   # kind: Config
   # metadata:
   #   name: netbird-proxy-ca
   # spec:
   #   data:
   #     ca.crt: |
   #       -----BEGIN CERTIFICATE-----
   #       ...
   #       -----END CERTIFICATE-----
   # ---

   # Holds the internal certificate, written by the job below.
   apiVersion: miabi.io/v1
   kind: Volume
   metadata:
     name: netbird-proxy-certs
   spec:
     size: 100Mi
   ---
   apiVersion: miabi.io/v1
   kind: Application
   metadata:
     name: netbird-proxy
   spec:
     image: netbirdio/reverse-proxy
     tag: "0.86.1"             # keep in step with netbird-server
     ports:
       - container: 443
         name: https
         scheme: https
         primary: true
       - container: 80
         name: health
         scheme: http
     env:
       NB_PROXY_TOKEN: "{{ .secrets.netbird-proxy-token }}"
       NB_PROXY_MANAGEMENT_ADDRESS: "https://netbird.example.com:443"
       # Services get <name>.netbird.example.com; the bare domain stays the dashboard's.
       NB_PROXY_DOMAIN: netbird.example.com
       NB_PROXY_REQUIRE_SUBDOMAIN: "true"
       NB_PROXY_ADDRESS: ":443"
       NB_PROXY_HEALTH_ADDRESS: ":80"
       # The gateway owns the public certificate; this one is only seen by the gateway.
       NB_PROXY_ACME_CERTIFICATES: "false"
       NB_PROXY_CERTIFICATE_DIRECTORY: /certs
       NB_PROXY_FORWARDED_PROTO: https
       # Take the client address from the gateway's X-Forwarded-For.
       NB_PROXY_TRUSTED_PROXIES: "10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,fc00::/7"
       # No extra ports are published, so do not offer TCP/UDP services on custom ports.
       NB_PROXY_SUPPORTS_CUSTOM_PORTS: "false"
       # Private CA only. Added to the image's public CAs, which are still trusted.
       # SSL_CERT_FILE: /etc/netbird-ca/ca.crt
     mounts:
       - volume: netbird-proxy-certs
         path: /certs
       # Private CA only.
       # - config: netbird-proxy-ca
       #   key: ca.crt
       #   path: /etc/netbird-ca/ca.crt
     deployment:
       runtime: container
       strategy: recreate
     healthcheck:
       type: none              # distroless image, nothing to run a check with
     # The image already runs as 1000; stating it makes Miabi chown the volume.
     security:
       runAsUser: "1000:1000"
     resources:
       memory: 256Mi
       cpu: "0.5"
   ---
   # Creates the internal self-signed certificate once; the proxy image has no openssl.
   apiVersion: miabi.io/v1
   kind: Job
   metadata:
     name: netbird-proxy-cert
   spec:
     app: netbird-proxy
     image: netbirdio/netbird-server:0.86.1
     entrypoint: ["/bin/sh", "-c"]
     command:
       - |
         set -e
         if [ ! -s /certs/tls.crt ] || [ ! -s /certs/tls.key ]; then
           openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 3650 \
             -subj "/CN=netbird-proxy" -addext "subjectAltName=DNS:*.netbird.example.com" \
             -keyout /certs/tls.key -out /certs/tls.crt
         fi
         # On every run, not only the first: this job runs as root, and Miabi gives the volume
         # to the job's user. The proxy runs as uid 1000 and must be able to read the key.
         chown -R 1000:1000 /certs
     inheritEnv: false
     runPolicy: beforeRelease
     timeoutSeconds: 120
     security:
       runAsUser: "0"
   ---
   apiVersion: miabi.io/v1
   kind: Route
   metadata:
     name: netbird-proxy
   spec:
     hosts: ["*.netbird.example.com"]
     app: netbird-proxy
     port: https
     tls:
       certificate: netbird-wildcard
   ```

   </details>

5. **Add a service** in the NetBird dashboard, under **Reverse Proxy → Services**.

![A service running on a device, published through the NetBird Proxy](/img/screenshots/netbird-proxy-services.jpg)

:::caution Protect what you publish
Without a login or an access rule, anyone who can reach the address can open the service. Add single
sign-on, a password or a PIN on the service's **Authentication** tab.
:::

Only HTTP services work: TLS passthrough and raw TCP or UDP cannot go through the gateway. NetBird
marks its reverse proxy as beta.

### Without a wildcard certificate

In the `Route` of `netbird-proxy.yaml`, list each hostname under `hosts` and remove the `tls` block.
The gateway then gets a certificate for each one, but every new service needs its hostname added
there.

### With a private CA

The proxy connects to `https://netbird.example.com` and trusts only public certificate authorities.
If that certificate comes from your own CA, uncomment the three "Private CA only" blocks in
`netbird-proxy.yaml` and paste the CA certificate. Never paste its private key.

## Back up

The manifest schedules a daily backup of the three databases. Set a
[backup target](/storage/backup-targets) outside the server to keep them safe.

:::warning Keep the key with the backups
The `netbird-key-seed` secret encrypts data inside the database. Without it, a restored backup cannot
be fully read. Keep a copy somewhere safe and never rotate it.
:::

## Update

Read the [NetBird release notes](https://github.com/netbirdio/netbird/releases), change the image
tags and run `miabi apply` again. Keep `netbird-server`, `netbird-proxy` and the image of the
`netbird-proxy-cert` job on the same version. NetBird is offline for a moment, because only one
server can run at a time.

## Troubleshooting

| Problem | Likely cause |
|---|---|
| `no matching domain is registered in this workspace` | The `Domain` document was removed, but no domain in the workspace covers the hostname |
| The routes are **offline**, or the hostname returns 404 | The domain is not verified |
| `server closed the stream without sending trailers` | The gateway is 1.2.7 or older |
| Devices reconnect about every minute | The gateway timeouts are not set to 0 |
| Devices connect only through the relay | The STUN port is not approved, not deployed yet or blocked by a firewall, or a strict NAT is in the way |
| The proxy logs a certificate error | The hostname uses a [private CA](#with-a-private-ca) |

## Remove it

:::danger This deletes the data
Deleting the manifests also deletes the databases and volumes. Add `--dry-run` to see the list first.
:::

```bash
miabi delete -f netbird-proxy.yaml   # if you installed it
miabi delete -f netbird.yaml
```

## Related

- [Exposing an application](/applications/exposing-your-app) — routes, generated URLs and host ports.
- [Homelab](/use-cases/homelab) — running Miabi at home.
- [Manifest reference](/cicd/manifest-reference) — every field used in these files.
