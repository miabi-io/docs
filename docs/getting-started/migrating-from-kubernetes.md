---
sidebar_position: 6
title: Migrating from Kubernetes
description: How Kubernetes objects map to Miabi, how to convert a Deployment, init containers and replicas, and what has no equivalent.
---

# Migrating from Kubernetes

Miabi runs on Docker, on one node or on several in [cluster mode](/nodes/cluster-mode), not on
Kubernetes. It keeps what teams use every day: declarative manifests, [GitOps](/cicd/gitops),
rolling and [canary](/applications/canary-deployments) deploys, health-gated rollouts,
[managed databases](/databases/provisioning) and [routes](/routes/overview) with TLS. It drops the
cluster machinery. Expect fewer objects: Services, Ingress controllers, cert-manager and most operators
disappear into an `Application`, a `Route` and a `Database`.

This page maps Kubernetes objects to Miabi, converts a Deployment, and lists what does not carry over.
Miabi manifests are described in the [manifest reference](/cicd/manifest-reference).

This video introduces the move:

<iframe
  src="https://www.youtube-nocookie.com/embed/_0sxUFrfN3E"
  title="From Kubernetes to Miabi"
  style={{width: '100%', aspectRatio: '16 / 9', border: 0, borderRadius: '8px'}}
  loading="lazy"
  referrerPolicy="strict-origin-when-cross-origin"
  allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
  allowFullScreen
></iframe>

[Watch it on YouTube](https://www.youtube.com/watch?v=_0sxUFrfN3E)

## How the objects map

### Workloads

| Kubernetes | Miabi | Notes |
|---|---|---|
| Namespace | [Workspace](/workspaces/overview) | The isolation boundary for apps, data, secrets and networking, and the scope of roles. |
| Deployment | [`Application`](/cicd/manifest-reference#application) | `deployment.replicas` for more than one replica. See [replicas](#replicas). |
| ReplicaSet, Pod | Release, replica | Not declared. Each deploy makes a [release](/applications/releases-and-rollbacks); `miabi apps replicas` lists the replicas. |
| Pod with sidecars | Several `Application`s in one [`Stack`](/applications/stacks) | Each container is its own app; they reach each other by app name, not `localhost`. |
| initContainer that migrates or seeds | [`Job`](/cicd/manifest-reference#job) with `runPolicy: beforeRelease` | See [init containers](#init-containers). |
| StatefulSet running your app | `Application` with a [`Volume`](/storage/volumes), one replica | A node-local volume keeps the app on its node. |
| StatefulSet running Postgres, MySQL, Redis or MongoDB | [`Database`](/cicd/manifest-reference#database) | Credentials, [backups](/storage/backups) and version upgrades are managed. |
| Job | [`Job`](/applications/jobs) | `runPolicy` `onChange`, `once`, `onRelease` or `beforeRelease`; `backoffLimit`. |
| CronJob | [`CronJob`](/cicd/manifest-reference#cronjob) | Runs in an app's image, environment and volumes; `concurrencyPolicy`. |
| Downward API (pod name, node) | [`MIABI_*` variables](/applications/environment-variables#variables-miabi-sets) | `MIABI_NODE`, `MIABI_REPLICA`, `MIABI_RELEASE` and more. |

### Networking

| Kubernetes | Miabi | Notes |
|---|---|---|
| Service (ClusterIP) | Nothing to declare | An app is reachable at its own name: `http://<app>:<port>`, or `{{ .applications.<app> }}` in a manifest. See [addressing another application](/cicd/manifest-reference#addressing-another-application). |
| Service (NodePort, LoadBalancer) | A port with `publish: true` and `hostPort` | See [port exposure](/cicd/manifest-reference#port-exposure). |
| Ingress, Gateway API HTTPRoute | [`Route`](/routes/overview) | Hosts and path prefixes to an app and port. |
| Ingress annotations (auth, rate limits, redirects) | [Middlewares](/middlewares/overview), listed on the route in order | Built-in ones include `force-https`, `hsts` and rate limiting. |
| cert-manager Issuer and Certificate | The route's TLS | ACME by default; wildcards over DNS-01 through a [DNS provider](/networking/dns-providers). See [TLS certificates](/networking/tls-certificates). |
| NetworkPolicy | [Workspace networks](/networking/workspace-networks) | Workspaces are isolated from each other; there is no per-app policy. |

### Configuration and storage

| Kubernetes | Miabi | Notes |
|---|---|---|
| ConfigMap as environment | `env` on the app | See [environment variables](/applications/environment-variables). |
| ConfigMap as files | [`Config`](/secrets/configs) mounted with `mounts` | A content change redeploys the app. |
| Secret | [`Secret`](/secrets/overview), referenced as `{{ .secrets.<name> }}` | Resolved at deploy. |
| Bitnami SealedSecret | [`SealedSecret`](/secrets/sealed-secrets) | Sealed for one workspace and one name. |
| PersistentVolumeClaim | [`Volume`](/storage/volumes) | A volume can grow, not shrink. |
| StorageClass | [Storage class](/storage/storage-classes) | Defined by the operator. |
| ReadWriteMany (NFS) | `miabi volumes create --driver nfs` | See the [CLI](/cicd/cli). |
| imagePullSecrets | [`Registry`](/cicd/manifest-reference#registry) and `spec.registry` | |

### Scheduling and resources

| Kubernetes | Miabi | Notes |
|---|---|---|
| Cluster | Cluster, seen by workspaces as a [location](/nodes/cluster-mode#locations) | One node, or a Swarm in cluster mode. |
| `resources.limits` | `resources.memory`, `resources.cpu` | `500m` becomes `"0.5"`. Limits only. |
| GPU (`nvidia.com/gpu`) | `resources.gpu`, `gpuKind` | See [GPUs](/applications/gpus). |
| readinessProbe, livenessProbe | `healthcheck` (`http` or `command`) | One check. It gates every rollout, and a replica that keeps failing it is restarted. |
| startupProbe | `healthcheck.startPeriodSeconds` | |
| RollingUpdate `maxSurge` and `maxUnavailable` | `deployment.strategy: rolling` and `deployment.update` | `parallelism` and `delaySeconds`. New replicas become healthy before old ones stop. |
| Argo Rollouts or Flagger canary | `deployment.strategy: canary` | Weights are set in the console. See [canary deployments](/applications/canary-deployments). |
| nodeSelector, nodeAffinity | `placement.constraints`, `placement.node` | Constraints are for an app with several replicas or a service. See [node placement](/nodes/node-placement). |
| podAntiAffinity, topologySpreadConstraints | Nothing to declare | Replicas are spread over the location's nodes. |
| securityContext | `security.runAsUser`, `readOnlyRootFilesystem`, `noNewPrivileges`, `capabilities` | The workspace's [security profile](/security/container-security-profile) applies on top. |

### Access and delivery

| Kubernetes | Miabi | Notes |
|---|---|---|
| Role, RoleBinding | [Workspace roles](/workspaces/roles-and-permissions) | Owner, Admin, Developer, Viewer. |
| ServiceAccount for CI | [Service accounts](/security/service-accounts) | Scoped tokens for pipelines. |
| Helm chart | [`Project`](/cicd/manifest-reference#project), or a [marketplace template](/marketplace/creating-a-template) with inputs | Plain manifests have no values templating. |
| Kustomize overlays | One directory of manifests per workspace | |
| Argo CD Application | [`GitSource`](/cicd/gitops) | Automatic sync, prune and self-heal. |
| `kubectl apply`, `diff`, `delete -f` | `miabi apply -f`, `--dry-run`, `miabi delete -f` | See the [CLI](/cicd/cli). |
| `kubectl rollout status`, `rollout undo` | `miabi apps deploy --wait`, `miabi apps rollback` | |
| `kubectl get pods` | `miabi apps replicas` | Each replica's node, state and restarts. |
| `kubectl scale` | `miabi apps scale` | |
| `kubectl logs` | `miabi apps logs` | `--replica` picks one replica. |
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
  deployment: { replicas: 3, strategy: rolling }
  placement: { constraints: [node.labels.disk==ssd] }
  ports: [{ name: http, container: 8080 }]
  resources: { memory: 512Mi, cpu: "0.5" }
  env:
    LOG_LEVEL: info
```

- The namespace becomes the workspace you apply to. It is not written in the manifest.
- Kubernetes `args` becomes `command`, and Kubernetes `command` becomes `entrypoint`. See
  [command and entrypoint](/cicd/manifest-reference#command-and-entrypoint).
- CPU in millicores becomes cores: `500m` is `"0.5"`. Memory units stay the same.
- The Service and Ingress in front of `api` become a [`Route`](/routes/creating-routes), or
  `externalAccess: true` on the port for a URL on the platform's domain.
- A secret holding a database URL becomes a [`Database`](/cicd/manifest-reference#database) and
  `{{ .databases.<db>.uri }}`.

## Init containers

Miabi has no per-container init step. What an init container is used for decides where it goes.

**Migrations and seeds** become a `Job` with `runPolicy: beforeRelease`. It runs inside each deploy, in
the new image, before the release starts. A failure fails the deploy and the current release keeps
serving. It runs once per deployment, never once per replica. See
[before each release](/cicd/manifest-reference#before-each-release), or set a
[pre-release command](/applications/jobs#before-each-release) on the app in the console.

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

`replicas: 3` in a Deployment becomes `deployment.replicas: 3`. Miabi starts the replicas as containers,
spreads them over the nodes of the app's location, restarts those that fail, and moves them off a node
that stops answering. On a single node, they all run there. The gateway spreads a route's requests over
the healthy replicas. Each replica gets its number, from `1`, in `MIABI_REPLICA`.

Check three things before you raise the count:

- **Host ports**: an app with several replicas cannot publish one. Use a [route](/routes/overview).
- **Volumes**: replicas can only mount a [shared volume](/storage/volumes), the equivalent of
  ReadWriteMany.
- **Plan**: the workspace's plan must [allow replicas](/workspaces/plans-and-quotas#capability-gates),
  and CPU and memory count once per replica.

Miabi itself replaces the replicas of a lost node, so it has to be running to do it. If you want the
cluster to do that on its own, as Kubernetes does, set `deployment.runtime: service` to run the app as a
Docker Swarm service. That needs a location in cluster mode. See
[who runs the replicas](/applications/scaling-and-resources#who-runs-the-replicas) for how the two differ.

## What has no equivalent

Say so before a migration starts:

- HorizontalPodAutoscaler. Set `deployment.replicas`, or use `miabi apps scale`.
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
4. **Recreate secrets** in the workspace with `miabi secrets set`, or [seal them](/secrets/sealed-secrets).
5. **Check** with `miabi apply -f <dir> --dry-run`.
6. **Move data**: dump and restore databases; copy volume contents with `kubectl cp` and
   `miabi volumes cp`.
7. **Apply**, check the apps on their external-access URLs, then add domains and routes and switch DNS.
8. **Hand it to GitOps**: a [Git source](/cicd/gitops) per workspace takes over from Argo CD.

## Related

- [Manifest reference](/cicd/manifest-reference)
- [GitOps](/cicd/gitops)
- [Jobs](/applications/jobs)
- [Cluster mode](/nodes/cluster-mode)
- [AI agents (MCP)](/cicd/mcp): the `migrate-from-kubernetes` skill converts manifests for you.
