---
sidebar_position: 3
title: TLS Certificates
description: Automatic HTTP-01, managed wildcard DNS-01, uploaded custom certificates, and certificates served from a domain.
---

# TLS Certificates

Miabi serves traffic over HTTPS by default. There are **three certificate paths**, and most
of the time you don't have to think about any of them — verified
[domains](/networking/domains) get a certificate automatically.

![TLS certificates](/img/screenshots/tls-certificates.png)

## The three paths

### 1. Default HTTP-01 (handled inside Goma)

By default, [Goma Gateway](/networking/routing-and-middlewares) terminates TLS
and obtains certificates from **Let's Encrypt using the HTTP-01 challenge**. This runs
**globally inside Goma** — when a route serves a host under a verified domain, Goma requests,
installs, and renews the certificate with no extra configuration. This is the right
choice for ordinary single-hostname domains.

A route can also be set to TLS **None** (`tls: { enabled: false }` in a manifest), in which case it answers plain
HTTP only.

#### Choosing the issuer

The gateway's `certManager` can define more than one named provider — a public ACME issuer
and an internal CA, say — with one of them as the default. Routes use the default unless
told otherwise:

- **Per route** — a [declarative Route](/cicd/manifest-reference) sets `tls.provider` to
  pick the provider for its automatic certificate.
- **Per cluster** — the one-click URLs generated for apps in a cluster use that cluster's
  **certificate provider**, set by a platform admin next to its external domain in the
  cluster's **Edit** dialog (`MIABI_EXTERNAL_BASE_PROVIDER` pins it for the default cluster). See
  [Cluster mode](/nodes/cluster-mode#external-access).

Leaving either empty uses the gateway's default provider.

### 2. Managed wildcard / DNS-01 certificates

For **wildcard** domains (`*.example.com`) — or any case where HTTP-01 isn't suitable —
Miabi issues certificates **itself** using `go-acme/lego` and the **DNS-01 challenge**,
solved through your connected [DNS provider](/networking/dns-providers). These are
stored as workspace **Certificates** and served through Goma's custom-cert path. They are
**auto-renewed** before expiry.

Issuance runs in the background; the certificate's page shows it **issuing**, then **active** or
**failed** with the reason. Miabi writes the `_acme-challenge` TXT record, then waits until every
authoritative nameserver of the zone serves it before asking the certificate authority to check. It
waits up to the DNS provider's propagation time (2 minutes unless the provider needs longer, at most
15 minutes). A record that never shows up there fails without reaching the certificate authority, so
it does not count against its limit on failed validations.

A failed certificate is tried again by itself after 10 minutes, 30 minutes, 2 hours, 6 hours, then
once a day, until it succeeds. The certificate's page shows when the next attempt runs. A failed
renewal of a certificate with auto-renew off waits for you instead. On the certificate's page:

- **Retry** requests a failed certificate again now, with the same names, without waiting for the
  next automatic attempt.
- **Renew now** requests a new certificate for an active one. The current certificate keeps serving
  until the new one arrives. Certificate authorities limit how often the same names can be issued,
  so renew only when needed.

Both need the certificate's domain to still be verified and connected to a DNS provider; they use
the provider the domain has now. Developers and above can use them, or call
`POST /api/v1/workspaces/{workspace}/certificates/{id}/reissue`. An attempt interrupted by a Miabi
restart can be retried after 20 minutes.

A managed certificate for a domain that is not verified yet, or has no DNS provider, waits instead
of failing against the certificate authority. Miabi checks it again every 15 minutes, without
counting a failed attempt, and issues it as soon as the domain is verified or gets a provider.

### 3. Uploaded custom certificates

If you already have a certificate (for example, from a corporate CA), upload the
certificate and private key directly. Miabi stores it as a workspace Certificate. A route serves it
when you choose it in the route's TLS settings, or through its [domain](#domain-certificates).

## Domain certificates

Attach a certificate to a [domain](/networking/domains) to serve it on every route under that
domain. A managed `*.example.com` certificate attached to `example.com` covers `api.example.com`,
`www.example.com` and every new route you add, with no per-route setting. Attach one from the
**Certificate** card on the domain's page; the list offers the workspace's certificates for that
domain or a name under it.

A route picks its certificate in this order:

1. TLS turned off on the route: none.
2. A certificate chosen on the route.
3. A certificate provider chosen on the route: an ACME certificate from that provider.
4. The domain's certificate, when one issued certificate covers every host of the route.
5. Otherwise, an ACME certificate from the gateway.

A route falls through to the gateway's ACME certificate when the domain's certificate has not been
issued yet, does not cover one of its hosts, or when its hosts span domains with different
certificates. The route's TLS settings, its Flow tab and the API (`effective_certificate_name`,
`certificate_note`) say which certificate it serves and why. A wildcard covers one label only:
`*.example.com` covers `api.example.com`, not `example.com` or `v1.api.example.com`, so issue a
managed certificate with the `*.` option to cover both the domain and its subdomains.

Switching the domain's TLS mode to ACME detaches its certificate. A certificate a domain uses cannot
be deleted; its page lists the domains under **Used by**. Over the API, set or clear it with
`PUT /api/v1/workspaces/{workspace}/domains/{id}/certificate` (`{"certificate_id": 12}` or
`null`), and list a certificate's domains with
`GET /api/v1/workspaces/{workspace}/certificates/{id}/usage/domains`.

## Declaring certificates

Certificates are a manifest kind too. A [`Certificate`](/cicd/manifest-reference#certificate) either
asks Miabi to issue one (`acme`) or brings yours (`import`), with the private key in a
[sealed secret](/secrets/sealed-secrets) rather than in the manifest. A
[`Domain`](/cicd/manifest-reference#domain) names it with `tls.certificate`:

```yaml
apiVersion: miabi.io/v1
kind: Certificate
metadata: { name: example-wildcard }
spec:
  acme:
    domain: example.com
    wildcard: true
---
apiVersion: miabi.io/v1
kind: Domain
metadata: { name: example.com }
spec:
  tls:
    certificate: example-wildcard
```

## Auto-renewal

- **HTTP-01** certs are renewed by Goma automatically.
- **Managed DNS-01** certs are renewed by Miabi ahead of expiry, as long as the DNS
  provider stays connected.
- **Uploaded** certs are **not** renewed automatically — you must upload a new one
  before it expires. Miabi warns you as the expiry approaches. A declared imported certificate is
  replaced by applying the new chain.

Routes serving a certificate through their domain pick up a renewed or replaced one on their own.

## Encryption at rest

Private keys for managed and uploaded certificates are **encrypted at rest** and never
logged or returned in plaintext. See [Encryption](/security/encryption) for details
on how secrets are protected.

:::caution
All TLS termination for routed traffic happens at Goma, so certificates live in one place
rather than being copied into each container. A [published host port](/applications/exposing-your-app)
bypasses the gateway — any TLS on it is the application's own.
:::

:::note
A single domain uses one active certificate at a time. When both a managed wildcard and a
more specific certificate match a hostname, **Goma Gateway 0.15.1 or newer** serves the more
specific one. Older gateways can serve the wildcard instead, so on those avoid overlapping
certificates for the same host.
:::
