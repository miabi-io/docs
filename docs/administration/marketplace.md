---
sidebar_position: 6
title: Marketplace
description: See how marketplace templates are used across the platform, and choose the catalog Miabi syncs from.
---

# Marketplace

**Platform admin → Marketplace** has two tabs: **Insights**, how templates are used across every
workspace, and **Settings**, where the catalog comes from.

## Insights

:::info Business and Enterprise
Insights need a Business or Enterprise license. Miabi records install history in every edition, so
the full history is there when you upgrade.
:::

![Marketplace insights: the platform totals and the usage of each template](/img/screenshots/admin-marketplace.png)

Pick a period (7 days, 30 days, 90 days or 12 months). The top row sums the platform:

| Figure | Meaning |
|---|---|
| **Active installations** | Installations that still have an application or database, and how many templates have at least one. Orphaned installations are not included. |
| **Installs** · **Uninstalls** | Made in the period, with the number of upgrades. |
| **Failures** | Installs and upgrades that did not finish. Mistakes in the form, such as a name already taken, are not counted. |
| **Need attention** | Installations on an older version than the catalog's latest (**outdated**), plus those whose applications and databases were all deleted outside the marketplace (**orphaned**). |

The table lists every template in the catalog, plus any installed template that has since left it.
Filter by name and source, or show only templates in use. **All platforms** is the template's install
count across Miabi servers, when the catalog publishes one (the official one does).

Click a template for its detail:

- **Activity**: installs and uninstalls per day (per week over 90 days and 12 months). Hover a bar
  for its numbers, or switch to the table.
- **Versions in use**: how the active installations spread across versions.
- **Installations**: each one with its workspace, version and status. The workspace opens its admin
  page.
- **History**: every install, upgrade, uninstall and failure, with the failure's error and whether
  an uninstall came from a user or from deleting the workspace.

History is kept for 13 months. Installs are kept for good, so a template's lifetime install count
never goes down.

## Settings

| Field | Meaning |
|---|---|
| **Marketplace URL** | The catalog to sync from. Empty means the official one, `https://marketplace.miabi.io`. |
| **Syncing from** | The URL in use right now. It differs from the field when the license does not allow a custom catalog. |
| **Templates** · **Last sync** | What the last sync brought in, and when. Miabi syncs every 15 minutes. |
| **Last error** | Why the most recent sync failed, until one succeeds. |

**Sync now** fetches the catalog immediately; saving a new URL does too. Changing the URL needs a
fresh admin unlock and is recorded in the audit log as `admin.marketplace.update`.

A custom catalog needs an Enterprise license with the `private_registry` entitlement; without it the
field stays on the official catalog. See
[running your own catalog](/marketplace/overview#running-your-own-catalog).

### Set from the environment

| Variable | Effect on this page |
|---|---|
| `MIABI_MARKETPLACE_URL` | Pins the URL: the field is read-only and says where it is set. |
| `MIABI_MARKETPLACE_ENABLED=false` | The marketplace is off: the page says so, and neither the URL nor **Sync now** can be used. |

Both are read at startup. See [Configuration](/getting-started/configuration).
