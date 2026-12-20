---
sidebar_position: 1
title: Community vs Enterprise
description: Miabi's open-core model, the AGPL-3.0 license, and what Community and Enterprise include.
---

# Community vs Enterprise

Miabi is **open-core**. The **Community edition** core is free and open source under **AGPL-3.0-or-later** and is fully functional — a complete, production-ready platform, not a crippled trial. A **commercial license** is also available for uses that don't fit the AGPL (for example, offering a modified Miabi as a hosted service without publishing your changes). The **Enterprise** code is under a separate commercial license and adds capabilities aimed at larger teams and regulated environments.

## How features are gated

Enterprise functionality is gated in two layers:

1. **Build tag.** Enterprise features are compiled behind the `enterprise` build tag. A binary built without it links a **deny-all stub** in place of those features.
2. **Signed license key.** Even in the Enterprise binary, features stay locked until they are unlocked at runtime by a **signed license key**, verified **offline** against a public key embedded in the binary.

This means there is no hidden code path to "turn on" Enterprise in a Community build, and no network call is needed to validate a license. See [Licensing](/editions/licensing) for how activation works.

### Which artifact you run

The official **`miabi/miabi` images and release binaries are the Enterprise build** — the enterprise code is compiled in but stays dormant, so they run as free **Community until a license is installed**. That's the frictionless path: pull `miabi/miabi:latest`, and if you later buy a license, drop it in and features unlock — no re-pull or redeploy.

Miabi publishes **one edition**. The tags are `miabi/miabi:latest`, `miabi/miabi:<version>`, and their `-rootless` forms. There are no `-ce` or `-ee` image variants.

If you want a build with **zero enterprise code** (the deny-all stub), build it from source without the tag: `go build ./cmd/miabi`, or `docker build --build-arg GO_TAGS= -f docker/Dockerfile .` for an image. `make build` and the published images both pass `-tags enterprise`. No pure-Community image is published.

## Feature comparison

If it helps you **ship and run your applications**, it's in Community. If it helps an organization **govern many users, tenants or compliance requirements**, it's Enterprise.

### Community

Free forever, AGPL-3.0. For developers, startups, homelabs and self-hosters.

- Application deployments, releases, rollbacks and canary releases (automatic or manual)
- Docker Compose import
- GitOps and pipelines, with unlimited build runners
- Databases, persistent volumes and database backups
- Domains, routing and automatic TLS
- Monitoring, logs, alerts and analytics
- Unlimited nodes, clusters and workspaces, plus GPU workloads
- Single sign-on (one OAuth/OIDC provider), built-in roles and an audit trail
- CLI, API, MCP server and Terraform provider

The only caps are three plans and one SSO provider.

### Enterprise

Commercial license, everything in Community, plus:

| Area | What you get |
|---|---|
| Identity | SAML 2.0, SCIM 2.0, LDAP / Active Directory, multiple SSO providers and enforced SSO |
| Access | Custom RBAC roles and per-resource permission policies |
| Governance | Audit log viewer and export, SIEM streaming, Security Center policies and analytics CSV export |
| Multi-tenancy | [Organizations](/workspaces/organizations), per-workspace quota overrides and platform announcements |
| Platform operators | White-label [branding](/administration/branding), private template registry and S3 registry storage |
| Recovery | Platform backup and restore, and [recovery points](/storage/backups#recovery-points) |
| Scale | Plan placement across locations, node pools and [live migration](/applications/moving-between-locations) |
| Support | Commercial support and SLAs, direct to the maintainers |

:::info Need more detail?
For a feature-by-feature breakdown, licensing questions or a quote, contact [sales@miabi.io](mailto:sales@miabi.io).
:::

## Where to go next

- [Licensing](/editions/licensing) — how the offline license key works and how to activate it.
- [Roles & Permissions](/workspaces/roles-and-permissions) — the workspace role model (custom roles are Enterprise).
