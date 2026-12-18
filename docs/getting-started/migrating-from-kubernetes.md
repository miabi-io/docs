---
sidebar_position: 6
title: Migrating from Kubernetes
description: How Kubernetes objects map to Miabi, how to convert a Deployment, init containers and replicas, and what has no equivalent.
---

# Migrating from Kubernetes

Miabi runs on Docker, and on Docker Swarm in [cluster mode](/docs/nodes/cluster-mode), not on
Kubernetes. It keeps what teams use every day: declarative manifests, [GitOps](/docs/cicd/gitops),
rolling and [canary](/docs/applications/canary-deployments) deploys, health-gated rollouts,
[managed databases](/docs/databases/provisioning) and [routes](/docs/routes/overview) with TLS. It drops the
cluster machinery. Expect fewer objects: Services, Ingress controllers, cert-manager and most operators
disappear into an `Application`, a `Route` and a `Database`.

This page maps Kubernetes objects to Miabi, converts a Deployment, and lists what does not carry over.
Miabi manifests are described in the [manifest reference](/docs/cicd/manifest-reference).

## How the objects map

### Workloads

| Kubernetes | Miabi | Notes |
|---|---|---|
| Namespace | [Workspace](/docs/workspaces/overview) | The isolation boundary for apps, data, secrets and networking, and the scope of roles. |
| Deployment | [`Application`](/docs/cicd/manifest-reference#application) | `deployment.runtime: service` and `deployment.replicas` for more than one replica. |
| ReplicaSet, Pod | Release, container or Swarm task | Not managed directly. Each deploy makes a [release](/docs/applications/releases-and-rollbacks). |
| Pod with sidecars | Several `Application`s in one [`Stack`](/docs/applications/stacks) | Each container is its own app; they reach each other by app name, not `localhost`. |
| initContainer that migrates or seeds | [`Job`](/docs/cicd/manifest-reference#job) with `runPolicy: beforeRelease` | See [init containers](#init-containers). |
| StatefulSet running your app | `Application` with a [`Volume`](/docs/storage/volumes), one replica | A node-local volume keeps the app on its node. |
| StatefulSet running Postgres, MySQL, Redis or MongoDB | [`Database`](/docs/cicd/manifest-reference#database) | Credentials, [backups](/docs/storage/backups) and version upgrades are managed. |
| Job | [`Job`](/docs/applications/jobs) | `runPolicy` `onChange`, `once`, `onRelease` or `beforeRelease`; `backoffLimit`. |
| CronJob | [`CronJob`](/docs/cicd/manifest-reference#cronjob) | Runs in an app's image, environment and volumes; `concurrencyPolicy`. |
| Downward API (pod name, node) | [`MIABI_*` variables](/docs/applications/environment-variables#variables-miabi-sets) | `MIABI_NODE`, `MIABI_REPLICA`, `MIABI_RELEASE` and more. |

### Networking

| Kubernetes | Miabi | Notes |
|---|---|---|
| Service (ClusterIP) | Nothing to declare | An app is reachable at its own name: `http://<app>:<port>`, or `{{ .applications.<app> }}` in a manifest. See [addressing another application](/docs/cicd/manifest-reference#addressing-another-application). |
| Service (NodePort, LoadBalancer) | A port with `publish: true` and `hostPort` | See [port exposure](/docs/cicd/manifest-reference#port-exposure). |
| Ingress, Gateway API HTTPRoute | [`Route`](/docs/routes/overview) | Hosts and path prefixes to an app and port. |
| Ingress annotations (auth, rate limits, redirects) | [Middlewares](/docs/middlewares/overview), listed on the route in order | Built-in ones include `force-https`, `hsts` and rate limiting. |
| cert-manager Issuer and Certificate | The route's TLS | ACME by default; wildcards over DNS-01 through a [DNS provider](/docs/networking/dns-providers). See [TLS certificates](/docs/networking/tls-certificates). |
| NetworkPolicy | [Workspace networks](/docs/networking/workspace-networks) | Workspaces are isolated from each other; there is no per-app policy. |

### Configuration and storage

| Kubernetes | Miabi | Notes |
|---|---|---|
| ConfigMap as environment | `env` on the app | See [environment variables](/docs/applications/environment-variables). |
| ConfigMap as files | [`Config`](/docs/secrets/configs) mounted with `mounts` | A content change redeploys the app. |
| Secret | [`Secret`](/docs/secrets/overview), referenced as `{{ .secrets.<name> }}` | Resolved at deploy. |
| Bitnami SealedSecret | [`SealedSecret`](/docs/secrets/sealed-secrets) | Sealed for one workspace and one name. |
| PersistentVolumeClaim | [`Volume`](/docs/storage/volumes) | A volume can grow, not shrink. |
| StorageClass | [Storage class](/docs/storage/storage-classes) | Defined by the operator. |
| ReadWriteMany (NFS) | `miabi volumes create --driver nfs` | See the [CLI](/docs/cicd/cli). |
| imagePullSecrets | [`Registry`](/docs/cicd/manifest-reference#registry) and `spec.registry` | |

### Scheduling and resources

| Kubernetes | Miabi | Notes |
|---|---|---|
| Cluster | Cluster, seen by workspaces as a [location](/docs/nodes/cluster-mode#locations) | One node, or a Swarm in cluster mode. |
| `resources.limits` | `resources.memory`, `resources.cpu` | `500m` becomes `"0.5"`. Limits only. |
| GPU (`nvidia.com/gpu`) | `resources.gpu`, `gpuKind` | See [GPUs](/docs/applications/gpus). |
| readinessProbe, livenessProbe | `healthcheck` (`http` or `command`) | One check, which gates every rollout. |
| startupProbe | `healthcheck.startPeriodSeconds` | |
| RollingUpdate `maxSurge` and `maxUnavailable` | `deployment.strategy: rolling` and `deployment.update` | `parallelism` and `delaySeconds`. |
| Argo Rollouts or Flagger canary | `deployment.strategy: canary` | Weights are set in the console. See [canary deployments](/docs/applications/canary-deployments). |
| nodeSelector, nodeAffinity | `placement.constraints`, `placement.node` | See [node placement](/docs/nodes/node-placement). |
| securityContext | `security.runAsUser`, `readOnlyRootFilesystem`, `noNewPrivileges`, `capabilities` | The workspace's [security profile](/docs/security/container-security-profile) applies on top. |

### Access and delivery

| Kubernetes | Miabi | Notes |
|---|---|---|
| Role, RoleBinding | [Workspace roles](/docs/workspaces/roles-and-permissions) | Owner, Admin, Developer, Viewer. |
| ServiceAccount for CI | [Service accounts](/docs/security/service-accounts) | Scoped tokens for pipelines. |
| Helm chart | [`Project`](/docs/cicd/manifest-reference#project), or a [marketplace template](/docs/marketplace/creating-a-template) with inputs | Plain manifests have no values templating. |
| Kustomize overlays | One directory of manifests per workspace | |
| Argo CD Application | [`GitSource`](/docs/cicd/gitops) | Automatic sync, prune and self-heal. |
| `kubectl apply`, `diff`, `delete -f` | `miabi apply -f`, `--dry-run`, `miabi delete -f` | See the [CLI](/docs/cicd/cli). |
| `kubectl rollout status`, `rollout undo` | `miabi apps deploy --wait`, `miabi apps rollback` | |
| `kubectl logs` | `miabi apps logs` | |
| `kubectl config use-context` | `miabi context use` | |

## Converting a Deployment

```yaml
# Kubernetes
apiVersion: apps/v1
kind: Deployment
metadata: { name: api, namespace: guestbook }
spec:
  replicas: 3
  template:
    spec:
      imagePullSecrets: [{ name: ghcr }]
      containers:
        - name: api
          image: ghcr.io/miabi-io/guestbook:3.4.0
          args: ["server"]
          ports: [{ containerPort: 8080 }]
          env:
            - { name: LOG_LEVEL, value: info }
          readinessProbe: { httpGet: { path: /healthz, port: 8080 }, periodSeconds: 10 }
          resources: { limits: { memory: 512Mi, cpu: 500m } }
      nodeSelector: { disk: ssd }
```

```yaml
# Miabi, applied to the "guestbook" workspace
apiVersion: miabi.io/v1
kind: Application
metadata: { name: api }
spec:
  image: ghcr.io/miabi-io/guestbook
  tag: "3.4.0"
  registry: ghcr
  command: ["server"]
  deployment: { runtime: service, replicas: 3, strategy: rolling }
  placement: { constraints: [node.labels.disk==ssd] }
  ports: [{ name: http, container: 8080 }]
  healthcheck: { type: http, path: /healthz, intervalSeconds: 10 }
  resources: { memory: 512Mi, cpu: "0.5" }
  env:
    LOG_LEVEL: info
```

- The namespace becomes the workspace you apply to. It is not written in the manifest.
- Kubernetes `args` becomes `command`. Kubernetes `command` replaces the image's ENTRYPOINT, which an
  `Application` can't do: put the entrypoint in the image.
- CPU in millicores becomes cores: `500m` is `"0.5"`. Memory units stay the same.
- The Service and Ingress in front of `api` become a [`Route`](/docs/routes/creating-routes), or
  `externalAccess: true` on the port for a URL on the platform's domain.
- A secret holding a database URL becomes a [`Database`](/docs/cicd/manifest-reference#database) and
  `{{ .databases.<db>.uri }}`.

## Init containers

Miabi has no per-container init step. What an init container is used for decides where it goes.

**Migrations and seeds** become a `Job` with `runPolicy: beforeRelease`. It runs inside each deploy, in
the new image, before the release starts. A failure fails the deploy and the current release keeps
serving. It runs once per deployment, never once per replica. See
[before each release](/docs/cicd/manifest-reference#before-each-release), or set a
[pre-release command](/docs/applications/jobs#before-each-release) on the app in the console.

```yaml
apiVersion: miabi.io/v1
kind: Job
metadata: { name: api-migrate }
spec:
  app: api
  command: ["migrate"]
  runPolicy: beforeRelease
  timeoutSeconds: 600
```

**Waiting for a dependency** belongs in the image's entrypoint, or in the app itself.

**Fixing volume ownership** is done for you: attached volumes are chowned to `security.runAsUser` on
deploy.

## Replicas

`deployment.replicas` needs the `service` runtime, and the service runtime needs a location in
[cluster mode](/docs/nodes/cluster-mode). On a single node without it, an app runs as one container.
See [scaling and resources](/docs/applications/scaling-and-resources#replicas).

A manifest stays a container unless it says `deployment.runtime: service`, even where cluster mode is
on. Each replica gets its slot number in `MIABI_REPLICA`.

## What has no equivalent

Say so before a migration starts:

- HorizontalPodAutoscaler. Set `deployment.replicas`.
- Resource requests. Miabi sets limits only.
- DaemonSet.
- Taints and tolerations, PodDisruptionBudget, PriorityClass.
- Custom resources and operators.
- External Secrets Operator. Set secrets from your pipeline with `miabi secrets set`.

## A migration, step by step

1. **List what runs**, one namespace at a time:
   `kubectl get deploy,sts,ds,svc,ing,cm,secret,pvc,cronjob,job,hpa -n <ns> -o yaml`.
   For Helm, `helm template` or `helm get manifest`.
2. **Map** each object with the tables above, and flag everything without an equivalent.
3. **Write** one directory of Miabi manifests per namespace. Databases become `Database`s.
4. **Recreate secrets** in the workspace with `miabi secrets set`, or [seal them](/docs/secrets/sealed-secrets).
5. **Check** with `miabi apply -f <dir> --dry-run`.
6. **Move data**: dump and restore databases; copy volume contents with `kubectl cp` and
   `miabi volumes cp`.
7. **Apply**, check the apps on their external-access URLs, then add domains and routes and switch DNS.
8. **Hand it to GitOps**: a [Git source](/docs/cicd/gitops) per workspace takes over from Argo CD.

## Related

- [Manifest reference](/docs/cicd/manifest-reference)
- [GitOps](/docs/cicd/gitops)
- [Jobs](/docs/applications/jobs)
- [Cluster mode](/docs/nodes/cluster-mode)
- [AI agents (MCP)](/docs/cicd/mcp): the `migrate-from-kubernetes` skill converts manifests for you.
