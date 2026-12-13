---
sidebar_position: 2
title: Terraform & OpenTofu
description: Manage a workspace's applications, databases, volumes, secrets and routes as code with the official Miabi provider for Terraform and OpenTofu.
---

# Terraform & OpenTofu

The official **Miabi provider** lets you declare a workspace's applications, databases, volumes,
secrets, middlewares and routes in HCL, then `plan` and `apply` them like the rest of your
infrastructure. It works the same with **Terraform** and **OpenTofu**.

- Registry: [`miabi-io/miabi`](https://registry.terraform.io/providers/miabi-io/miabi/latest) on the
  Terraform Registry
- Source: [github.com/miabi-io/terraform-provider-miabi](https://github.com/miabi-io/terraform-provider-miabi)
- Per-resource reference: the [registry docs](https://registry.terraform.io/providers/miabi-io/miabi/latest/docs)

The provider is a client of the public `/api/v1` REST API, like the [CLI](/docs/cicd/cli). Every call
carries your API key, so it is bound by the key's scopes, your [role](/docs/workspaces/roles-and-permissions)
and the workspace's [quotas](/docs/workspaces/plans-and-quotas), and every change it makes lands in
the [audit log](/docs/operations/audit-log). It is part of the free Community Edition.

## Terraform or GitOps?

Both are declarative; pick the one that fits how the rest of your stack is run.

| | Terraform / OpenTofu | [GitOps manifests](/docs/cicd/gitops) |
|---|---|---|
| Format | HCL | `miabi.io/v1` YAML |
| Who applies | You or your CI, on `terraform apply` | Miabi, continuously from Git, or a one-shot `miabi apply` |
| State | A Terraform state file | None: Miabi compares against the live workspace |
| Best for | Teams already using Terraform, mixing Miabi with DNS, cloud and other providers in one plan | Workspaces where Git is the single source of truth and drift is reconciled back automatically |

Don't manage the same resource with both: each would undo the other's changes.

## Requirements

- **Terraform 1.11+ or OpenTofu 1.11+.** Older versions lack the
  [write-only arguments](#secrets-without-leaking-them-into-state) used for secrets.
- An **API key with the `write` and `deploy` scopes.** Write and Deploy are
  [siblings](/docs/security/api-tokens#what-each-scope-allows): the provider edits resources *and*
  deploys or stops them, so it needs both. Create one under **Developers → API Keys**, or use a
  [service account](/docs/security/service-accounts) key for CI.

## Configure the provider

```hcl
terraform {
  required_providers {
    miabi = {
      source  = "miabi-io/miabi"
      version = "~> 0.1"
    }
  }
}

provider "miabi" {
  server    = "https://miabi.example.com"
  workspace = "my-team"
}
```

```bash
export MIABI_TOKEN="mb_…"
terraform init
```

:::note OpenTofu
The provider's listing in the OpenTofu registry is pending. If `tofu init` can't find `miabi-io/miabi`,
give the full address: `source = "registry.terraform.io/miabi-io/miabi"`.
:::

The provider reads the same settings as the `miabi` CLI:

| Argument | Environment variable | Description |
|---|---|---|
| `server` | `MIABI_SERVER` | Base URL of the Miabi server. |
| `token` | `MIABI_TOKEN` | API key. Prefer the environment variable so the key stays out of configuration. |
| `workspace` | `MIABI_WORKSPACE` | Workspace slug, numeric id or uid. `current` (the default) uses the workspace the key is bound to. |

A workspace-bound key needs no `workspace` argument at all. To manage several workspaces from one
configuration, declare one provider block per workspace with an `alias`.

## A first configuration

A Postgres instance, a database on it, an app linked to that database, and a route that publishes
the app:

```hcl
resource "miabi_database_instance" "pg" {
  engine  = "postgres"
  name    = "pg"
  version = "17-alpine"
}

resource "miabi_database" "app" {
  instance_id = miabi_database_instance.pg.id
  name        = "app"
}

resource "miabi_application" "web" {
  name  = "web"
  image = "miabi/guestbook"
  tag   = "3.4.0"

  env = {
    LOG_LEVEL = "info"
  }

  port {
    container_port = 8080
  }
}

resource "miabi_database_link" "app" {
  application_id = miabi_application.web.id
  instance_id    = miabi_database_instance.pg.id
  database_id    = miabi_database.app.id
}

resource "miabi_route" "web" {
  name           = "web"
  application_id = miabi_application.web.id
  hosts          = ["app.example.com"]
}
```

`terraform apply` creates the instance and database, deploys the app, links the database (which
injects `DB_URL`, `DB_HOST` and the rest, see [access and credentials](/docs/databases/access-and-credentials),
and redeploys the app to pick them up), then publishes it on `app.example.com`. The host must belong
to a [verified domain](/docs/networking/domains) of the workspace.

The repository's [`examples/complete`](https://github.com/miabi-io/terraform-provider-miabi/blob/main/examples/complete/main.tf)
adds a volume, a secret and a rate-limit middleware to the same setup.

## Resources

| Resource | Manages |
|---|---|
| `miabi_application` | An app from an image or a Git repository. Deploys on create and on every change that affects the container. Covers env vars, ports, volume mounts, CPU and memory limits, [GPUs](/docs/applications/gpus), [node placement](/docs/nodes/node-placement), the runtime and replicas. |
| `miabi_route` | Publishes an application through the gateway on one or more hostnames, with [middlewares](/docs/middlewares/overview) and TLS. See [Routes](/docs/routes/overview). |
| `miabi_database_instance` | A Postgres, MySQL, MariaDB, Redis, MongoDB or libSQL server. Changing `version` [upgrades it in place](/docs/databases/version-upgrades). |
| `miabi_database` | A logical database on an instance. |
| `miabi_database_link` | Links a database to an application and injects its connection variables. |
| `miabi_volume` | A persistent [volume](/docs/storage/volumes). Growing `size_mb` expands it in place. |
| `miabi_secret` | A workspace [secret](/docs/secrets/overview), set through a write-only argument. |
| `miabi_registry` | A container registry credential, used by `miabi_application.registry_id` to pull private images. |
| `miabi_middleware` | A gateway policy (rate limit, basic auth, OIDC and the others in the [reference](/docs/middlewares/reference)) that routes reference by name. |
| `miabi_cronjob` | A schedule that runs a command in an application's context. See [Jobs](/docs/applications/jobs). |
| `miabi_job` | A one-off job that runs according to its run policy. |

**Data sources:** `miabi_workspace`, plus `miabi_application`, `miabi_database_instance`,
`miabi_volume`, `miabi_secret` (metadata only, never the value) and `miabi_middleware`, each looked up
by `name` or `id`.

Every argument is documented on the
[registry](https://registry.terraform.io/providers/miabi-io/miabi/latest/docs).

## Build on what already exists

Data sources read resources created in the console or by another configuration without taking them
over: Terraform never changes or destroys them. Here a new app gets its own database on a shared
instance and mounts an existing volume:

```hcl
data "miabi_database_instance" "shared" {
  name = "shared-pg"
}

data "miabi_volume" "uploads" {
  name = "uploads"
}

resource "miabi_database" "reports" {
  instance_id = data.miabi_database_instance.shared.id
  name        = "reports"
}

resource "miabi_application" "reports" {
  name  = "reports"
  image = "miabi/guestbook"
  tag   = "3.4.0"

  port {
    container_port = 8080
  }

  mount {
    volume_id = data.miabi_volume.uploads.id
    path      = "/data"
  }
}
```

## Secrets without leaking them into state

Terraform state is plain JSON, so keep secret values out of it:

- **Write-only arguments.** `miabi_secret.value_wo` and `miabi_registry.secret_wo` are
  [write-only](https://developer.hashicorp.com/terraform/language/resources/ephemeral#write-only-arguments):
  sent to Miabi, never stored in state. To rotate one, change the value and bump its `_version`
  argument.

  ```hcl
  resource "miabi_secret" "admin_token" {
    name             = "GUESTBOOK_ADMIN_TOKEN"
    value_wo         = var.admin_token
    value_wo_version = 1
  }
  ```

- **Secret references.** Point an app's env var at a workspace secret. Miabi resolves the reference
  at deploy time, so the value never passes through Terraform. HCL needs the `$` doubled so it
  doesn't read `${` as its own interpolation:

  ```hcl
  env = {
    ADMIN_TOKEN = "$${{ secrets.GUESTBOOK_ADMIN_TOKEN }}"
  }
  ```

  Add `depends_on = [miabi_secret.admin_token]` when the secret is created in the same
  configuration, so it exists before the first deploy.

- **`secret_env`** stores variables encrypted in Miabi, but the values do sit in Terraform state
  (marked sensitive). Prefer a secret reference.

## Behaviour worth knowing

**Deploys.** `miabi_application` deploys on create and after each change that affects the running
container, then waits up to `deploy_timeout` seconds (default 600; `0` starts the deploy without
waiting). A failed deployment fails the apply, except on create: the app is kept with status
`failed`, a warning is shown, and every later apply retries the deployment until it succeeds. Set
`deploy = false` to only save the settings.

**Only what you declare is managed.**

- Only the keys listed in `env` and `secret_env` are managed. Variables injected by a database link,
  set in the console or [by Miabi itself](/docs/applications/environment-variables#variables-miabi-sets) (`MIABI_*`) are left alone.
- Once a `port` or `mount` block is declared, that list is authoritative. With none, ports detected
  from the image and volumes attached elsewhere are left alone.

**Destroy.** A running application or database instance is stopped before it is deleted.

**Replacement.** Changing a resource's `name`, or an application's or database's placement
(`location`, `server_id`), replaces it. For a database instance or volume that **destroys its
data**: check the plan for `must be replaced` before applying.

**Runtime.** `runtime_kind = "service"` runs the app as a Swarm service, which `replicas` above 1
needs. Changing it hands the app over between runtimes in place.

## Importing existing resources

Import a resource by its name or its numeric id; a name made only of digits is read as an id.

```bash
terraform import miabi_application.web web
terraform import miabi_database_instance.pg pg
terraform import miabi_database.app pg/app          # instance/database
terraform import miabi_database_link.app web/pg/app # application/instance/database
terraform import miabi_database_link.cache web/cache # Redis: application/instance
terraform import miabi_job.migrate api/migrate      # application/job
terraform import miabi_secret.db_pw DB_PASSWORD
```

Each part of a composite id may be a name or an id. `import` blocks work too, with the same ids.

An imported application's env vars, ports and mounts stay unmanaged until you declare them. The
first apply after an import adopts create-only arguments the API doesn't report (`location`,
`size_mb`, a volume's `driver`) instead of replacing the resource.

## Running it in CI

Use a [service account](/docs/security/service-accounts) key with the `write` and `deploy` scopes,
bound to the workspace, and pass it as `MIABI_TOKEN`. Store the Terraform state in a remote backend
your team shares; it holds resource ids and any `secret_env` values, so restrict who can read it.

```yaml
# .github/workflows/infra.yml
jobs:
  apply:
    runs-on: ubuntu-latest
    env:
      MIABI_SERVER: https://miabi.example.com
      MIABI_TOKEN: ${{ secrets.MIABI_TOKEN }}
    steps:
      - uses: actions/checkout@v4
      - uses: hashicorp/setup-terraform@v3
      - run: terraform init
      - run: terraform apply -auto-approve
```

## See also

- [CLI](/docs/cicd/cli): the same API from the shell, with the same `MIABI_*` settings
- [GitOps](/docs/cicd/gitops) and the [manifest reference](/docs/cicd/manifest-reference)
- [API keys](/docs/security/api-tokens) and their scopes
- [Resource model](/docs/concepts/resource-model)
