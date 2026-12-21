---
sidebar_position: 1
title: Marketplace Overview
description: A catalog of official, versioned one-click app templates for your workspace.
---

# Marketplace Overview

The Marketplace is a curated catalog of **official, versioned templates** you can install into a
workspace with one click. Each template captures everything an app needs to run — image, ports,
environment variables, volumes, and sensible defaults — so you can stand up popular software in
minutes without writing any configuration.

![Marketplace](/img/screenshots/marketplace.png)

## The catalog

Miabi **embeds 7 official templates**, available offline with no catalog sync:

| Category | Templates |
|----------|-----------|
| Web | NGINX |
| Databases | PostgreSQL, MySQL, Redis, MongoDB, libSQL |
| Storage | MinIO |

More templates (WordPress, Ghost, n8n, and others) come from the remote catalog, which Miabi syncs
every 15 minutes. The embedded set is the offline floor used when syncing is off.

The catalog is maintained by the Miabi project and grows over time. Templates are **extensible**,
so the set can expand without changing how you install them. Anyone can author and contribute one —
see [Creating a template](/marketplace/creating-a-template).

## Install counts and verified publishers

Each template card shows how many times it has been installed across Miabi servers, and the
template page adds how many of those installations still exist. The numbers come from the
[anonymous telemetry](/operations/telemetry#template-usage) servers send to the marketplace, are
refreshed every 15 minutes, and appear only once at least three installations report a template.

A **Verified** badge means the template is published by the upstream project itself: its
maintainers submitted it from the account or organisation that owns the project's repository. It
says who published the template, independently of whether it is official or community. See
[Contributing to the catalog](/marketplace/creating-a-template#contributing-to-the-catalog).

## Turning the sync off

`MIABI_MARKETPLACE_ENABLED=false` stops the sync: workspaces see only the embedded templates, which
suits offline and [air-gapped](/administration/air-gapped) installs. Setting
`MIABI_MARKETPLACE_URL` to an explicit empty value does the same.

## Running your own catalog

Miabi syncs from `https://marketplace.miabi.io` unless told otherwise. A platform admin can point it
at another catalog under **Platform admin → [Marketplace](/administration/marketplace) → Settings**:
a self-hosted marketplace service, or a static `export.json` on a CDN or git release. Clearing the
field returns to the official catalog. Setting `MIABI_MARKETPLACE_URL` pins the value, and the field
becomes read-only.

A private catalog is how you ship templates that are yours — internal services, a golden stack, a
customer-specific bundle — through the same install flow as the official ones.

:::info Enterprise feature
Syncing from your own catalog needs an Enterprise license with the `private_registry` entitlement.
The official catalog and turning the sync off are never gated.

Without a license, `MIABI_MARKETPLACE_URL` pointing elsewhere is not an error and Miabi does not
refuse to start: it logs a warning naming the entitlement and **syncs from the official catalog
instead**, so the marketplace keeps working. The check runs at each sync rather than only at boot,
so installing a license takes effect on the next sync without a restart — and a lapsed one returns
the install to the official catalog the same way.

See [Community vs Enterprise](/editions/community-vs-enterprise) and
[Licensing](/editions/licensing).
:::

Bundles are cached per source, so switching catalogs — or being returned to the official one by an
expired license — never serves the other catalog's templates.

## Versioning

Every template is **versioned**. When you install one, you pin a specific version, and the
template's history is tracked so you can move to a newer version later in a controlled way. This
keeps installs reproducible and makes upgrades deliberate rather than accidental. See
[Using templates](/marketplace/using-templates) for the install and update flow.

## Installs become normal applications

Installing a template doesn't create a special, locked-down object — it creates **standard Miabi
applications** in your workspace, grouped into a [stack](/applications/stacks) when the template
has more than one, along with any databases, volumes and configs it declares. Once installed, every
application feature applies:

- Custom domains and automatic SSL
- Environment variables and secrets
- Resource limits and scaling
- Deployments, rollbacks, and history
- Volumes, monitoring, and backups

In other words, the Marketplace is a fast starting point; after install you manage the result
exactly like any app you deployed from Git or a Docker image. See
[Applications overview](/applications/overview).

:::tip
For data services like PostgreSQL, MySQL, MariaDB, Redis, MongoDB, and libSQL you can also provision them as managed
[databases](/databases/overview). Use the Marketplace template when you want a self-managed
container app; use a managed database when you want Miabi to own credentials, backups, and upgrades.
:::

:::note
To remove an install and everything it created, including its volumes and the database instances it
provisioned, use **Uninstall** under **Marketplace → Installed**. See
[Using templates](/marketplace/using-templates#uninstalling).
:::
