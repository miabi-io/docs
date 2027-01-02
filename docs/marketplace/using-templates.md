---
sidebar_position: 2
title: Using Templates
description: Install a marketplace template, configure it, upgrade to newer versions, and uninstall it.
---

# Using Templates

Templates turn popular software into a one-click install. This page walks through installing a
template, configuring it for your environment, keeping it up to date, and removing it.

![Install a template](/img/screenshots/marketplace-template.png)

## Installing a template

1. Open your workspace and go to **Deploy → Marketplace**.
2. Browse or search the catalog (tabs **All**, **Official**, **Community**, **Custom**) and select a
   template.
3. Review the template details and the **version** you're installing.
4. Under **Configure & install**, fill in the form:
   - **Name** — the display name for the installed app(s). Everything the install creates (apps,
     stack, volumes, configs) is named after it.
   - The template's **inputs**. Password inputs marked as generated can be left blank to get a
     random value. An input that asks for a **secret** lets you pick one of the workspace's
     [secrets](/secrets/overview) or create one: the install keeps a reference to it, never its value.
   - Some inputs switch optional parts on or off, such as a dedicated worker. The **Provisions** list
     greys out whatever your answers leave out.
   - **Location** — shown when the workspace can deploy to more than one
     [location](/nodes/cluster-mode#locations). The install's databases stay in the same
     location, since private networks don't span locations.
   - One placement per **database** the template declares: **Automatic (reuse or create)**, **New
     dedicated instance**, or an existing instance of that engine in the chosen location. Redis always
     gets a dedicated instance.
5. Select **Install…**, confirm, and follow the progress as Miabi provisions the databases, creates
   volumes and configs, and deploys the apps.

The install creates standard Miabi resources: an [application](/applications/overview) per app
in the template, grouped into a [stack](/applications/stacks) when there is more than one. From
here on you manage them like anything else in the workspace.

## Configuring the app

Templates ship with sensible defaults, but you'll usually customize a few things after install:

### Environment variables

Values from the install form, and the connection details of the databases the install provisioned,
land in the app's environment. Values the template marks secret are stored encrypted. Review the
defaults and override what you need.

### Domain and SSL

Attach a custom domain to make the app reachable, and Miabi handles SSL automatically. Add the
domain in the application's **Domains** section after install.

### Resources

Set CPU and memory limits to match the workload. You can adjust resource limits and scale the app
at any time from its settings.

## Upgrading to a newer template version

Because templates are **versioned**, upgrades are deliberate:

1. Go to **Marketplace → Installed**. An install with a newer version shows a **v*X* available**
   badge.
2. Select **Upgrade**. It opens the template page with the upgrade plan: what changes between your
   version and the new one, including new volumes and configs, and any **New settings to provide**.
3. Fill in the new settings and select **Upgrade to v*X***.

The plan also shows the **release notes** of every version the upgrade crosses. A version marked
**Breaking** needs your attention (a data migration or a configuration change), so read its notes
before you upgrade.

Some applications can't skip versions; Nextcloud, for example, only upgrades one major version at a
time. When the newest version can't be reached from yours in one step, the plan upgrades you to the
furthest version you can reach and says so. Upgrade again afterwards to continue.

An upgrade moves each app to the new image, adds new environment variables, creates new volumes and
configs and mounts them, then redeploys. A config file the new version changed is updated too, as long
as you haven't edited it since install; otherwise it is reported for you to apply. It does **not** overwrite environment values you already
have, and changes it can't apply safely are reported as warnings instead: changed or removed
variables, new databases (add those manually), and structural changes to an app. A new `command`
or `entrypoint` is applied unless you changed the app's own since install; then yours is kept and
the plan warns you. Optional parts keep
the answers you gave at install: an app you left out stays out, and one you installed stays installed.

A template's [jobs](/marketplace/creating-a-template#jobs) follow the new version: the upgrade adds,
updates and removes them, and the plan lists each change. A scheduled job you paused stays paused. A changed
migration runs at the app's next deploy; if the upgrade doesn't change the app itself, nothing
redeploys. If a
migration the new version needs can't be saved, the upgrade stops before any app changes.

An app installed from a template shows that it is managed by the template. Changing its image by hand
means it no longer matches, and a later upgrade may overwrite your change, so prefer **Upgrade via
Marketplace**.

:::caution
Treat a template upgrade like any deploy: take a [backup](/storage/backups) of the app's
databases and volumes first, then upgrade. If anything goes wrong you can roll back the deployment.
:::

## Image pinning

Official templates record the exact image each version was published with, by digest. An install or
upgrade runs that image even if the upstream tag is later moved to a different build. Changing an
app's image or tag in its settings removes the pin, so your change takes effect.

## Deprecated templates

A template is deprecated when it can no longer be installed safely, for example because upstream
stopped publishing its image. It disappears from the marketplace and new installs are refused, but
existing installs keep running and can still be upgraded. The template page names a replacement when
there is one.

## Uninstalling

**Marketplace → Installed → Uninstall** (workspace admins) removes everything the install created: its
apps and stack, the logical databases its apps use, the database instances it provisioned, and its
configs and volumes. It is best-effort, so it carries on past individual failures and lists what was
removed and what wasn't. You confirm by typing the install's name.

A database instance that something else still uses is kept running: one that hosts databases created
outside the install, or that is linked to other apps. The install's own databases on it are removed, and
the result names what kept it.

:::warning
Uninstalling deletes the install's volumes and dedicated database instances along with their data.
Back up anything you need first.
:::
