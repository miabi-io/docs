---
sidebar_position: 2
title: Self-host NetBird on Miabi
sidebar_label: Self-host NetBird
description: Self-host NetBird, an open-source WireGuard mesh VPN, on Miabi from one manifest, and optionally publish services running on your devices through the NetBird Proxy.
---

# Self-host NetBird on Miabi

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

Tested in January 2027 with NetBird 0.86.1, its dashboard 2.104.0 and PostgreSQL 18.

## Requirements

- **Miabi 1.10.40 or later**, and the [CLI](/cicd/cli) signed in to your workspace.
- **A DNS record** for `netbird.example.com`, pointing to your server.
- **Goma Gateway 1.2.8 or later.** See [Prepare the gateway](#1-prepare-the-gateway).
- **Open ports** `80/tcp`, `443/tcp` and `3478/udp`.
- **A platform admin**, to prepare the gateway and approve the STUN port.

## 1. Prepare the gateway

NetBird clients use gRPC and keep connections open for a long time. Both need a change on the
gateway, made on the host.

**Version.** You need Goma Gateway 1.2.8 or later. Older versions drop the HTTP trailers that gRPC
needs: the dashboard works, but devices cannot connect. To upgrade:

```bash
sudo miabi system upgrade miabi-gateway --version 1.2.8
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
the change applies to all of them. With no timeouts, the gateway no longer cuts off slow or stuck
connections, so a client can hold one open for as long as it likes. Avoid this on a server that hosts
apps for people you don't trust.
:::

## 2. Deploy NetBird

Download the manifest and put your hostname in it. Read it before you apply it:

```bash
curl -fsSLO https://docs.miabi.io/examples/netbird/netbird.yaml
sed -i.bak 's/netbird\.example\.com/vpn.your-domain.com/g' netbird.yaml
```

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

5. **On Miabi 1.10.41 and earlier, attach the certificate** to your domain. In these versions, a
   deploy takes the workspace's certificates off the gateway, and attaching puts them back. Once the
   proxy is running, choose the certificate on the domain's
   [**Certificate** card](/networking/domains#serving-one-certificate-for-the-domain), or run:

   ```bash
   miabi certificates attach netbird-wildcard --domain netbird.example.com
   ```

   After each later deploy in the workspace, detach it and attach it again.

6. **Add a service** in the NetBird dashboard, under **Reverse Proxy → Services**.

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
| `server closed the stream without sending trailers` | The gateway is older than 1.2.8 |
| Devices reconnect about every minute | The gateway timeouts are not set to 0 |
| Devices connect only through the relay | The STUN port is not approved, not deployed yet or blocked by a firewall, or a strict NAT is in the way |
| The browser gets the certificate `GOMA DEFAULT CERT` | On Miabi 1.10.41 and earlier, a deploy took the certificate off the gateway: detach it from the domain and attach it again |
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
