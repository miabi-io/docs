import type {ReactNode} from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Layout from '@theme/Layout';
import Heading from '@theme/Heading';
import CodeBlock from '@theme/CodeBlock';
import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

import styles from './index.module.css';

const GITHUB_URL = 'https://github.com/miabi-io/miabi';
const DEMO_URL = 'https://demo.miabi.io';
const VIDEO_URL = 'https://www.youtube.com/watch?v=RGCoAboHBWo';

const INSTALL_EXAMPLE = `curl -fsSL https://get.miabi.io | sudo bash -s -- \\
  --domain miabi.example.com --admin-email you@example.com`;

const MANIFEST_EXAMPLE = `apiVersion: miabi.io/v1
kind: Database
metadata: { name: guestbook-db }
spec:
  engine: postgres
  version: "17-alpine"
---
apiVersion: miabi.io/v1
kind: Database
metadata: { name: guestbook-cache }
spec:
  engine: redis
  version: "8-alpine"
---
apiVersion: miabi.io/v1
kind: Secret
metadata: { name: guestbook-admin-token }
spec:
  generate: true
  length: 48
---
apiVersion: miabi.io/v1
kind: Application
metadata: { name: guestbook }
spec:
  image: miabi/guestbook:3.3.0
  ports:
    - { name: http, container: 8080 }
    - { name: metrics, container: 9090 }
  env:
    DATABASE_URL: "{{ .databases.guestbook-db.url }}"
    REDIS_URL: "{{ .databases.guestbook-cache.url }}"
    ADMIN_TOKEN: "{{ .secrets.guestbook-admin-token }}"
    METRICS_ENABLED: "true"
  healthcheck:
    type: http
    path: /healthz
    port: 8080
  deployment:
    strategy: canary
---
apiVersion: miabi.io/v1
kind: Route
metadata: { name: guestbook }
spec:
  hosts: [guestbook.example.com]
  app: guestbook
  port: http`;

const CLI_EXAMPLE = `miabi login --server https://miabi.example.com

# Preview the change, then converge the workspace to it
miabi apply -f miabi/ --dry-run
miabi apply -f miabi/

# Watch the rollout
miabi logs guestbook --follow`;

function HomepageHeader() {
  return (
    <header className={styles.hero}>
      <div className={styles.heroGlow} aria-hidden="true" />
      <div className={clsx('container', styles.heroInner)}>
        <span className={styles.badge}>
          <span className={styles.badgeDot} aria-hidden="true" />
          Open source &amp; self-hosted
        </span>

        <p className={styles.heroKicker}>
          Kubernetes is overkill. Docker Compose isn’t enough anymore.
        </p>

        <Heading as="h1" className={styles.heroTitle}>
          Build and operate{' '}
          <span className={styles.gradientText}>your own cloud</span>
        </Heading>

        <p className={styles.heroSubtitle}>
          Ship apps, not infrastructure, on servers from any provider, region, or office. Deploy
          from a Git repo, a container image, or a template; Miabi handles builds, domains,
          automatic TLS, databases, backups, canary releases, and GitOps, from one web console or
          one YAML file.
        </p>

        <div className={styles.buttons}>
          <Link
            className="button button--primary button--lg"
            to="/getting-started/installation">
            Install Miabi
          </Link>
          <Link
            className="button button--secondary button--lg"
            to="/getting-started/quickstart">
            Deploy your first app
          </Link>
          <Link
            className={clsx('button button--secondary button--outline button--lg', styles.githubButton)}
            href={GITHUB_URL}>
            <svg className={styles.githubIcon} width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
            </svg>
            GitHub
          </Link>
        </div>

        <p className={styles.heroDemo}>
          Or <a href={DEMO_URL}>try the live demo</a> first.
        </p>

        <a
          className={styles.heroVideo}
          href={VIDEO_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Watch the Miabi introduction video on YouTube">
          <img
            src={useBaseUrl('/img/screenshots/dashboard.png')}
            alt=""
            width={1635}
            height={1157}
          />
          <span className={styles.heroVideoLabel}>
            <span aria-hidden="true">▶</span> Watch the introduction video
          </span>
        </a>

        <ul className={styles.stats}>
          {[
            {value: 'One binary', label: 'API + web console'},
            {value: 'Docker & Swarm', label: 'One VPS to many clusters'},
            {value: 'Multi-tenant', label: 'Workspaces, RBAC, quotas'},
            {value: 'API-first', label: 'REST, CLI, Terraform, MCP'},
          ].map((stat) => (
            <li key={stat.value} className={styles.statItem}>
              <div className={styles.statValue}>{stat.value}</div>
              <div className={styles.statLabel}>{stat.label}</div>
            </li>
          ))}
        </ul>
      </div>
    </header>
  );
}

type Row = {label: string; compose: string; miabi: string; k8s: string};

const GAP_ROWS: Row[] = [
  {label: 'Zero-downtime and canary releases', compose: 'No', miabi: 'Built in', k8s: 'With a service mesh'},
  {label: 'One-click rollback', compose: 'No', miabi: 'Built in', k8s: 'Built in'},
  {label: 'GitOps reconciliation', compose: 'No', miabi: 'Built in', k8s: 'Argo CD or Flux'},
  {label: 'Domains and automatic TLS', compose: 'By hand', miabi: 'Built in', k8s: 'Ingress + cert-manager'},
  {label: 'Managed databases and backups', compose: 'By hand', miabi: 'Built in', k8s: 'Operators'},
  {label: 'Teams, tenants and quotas', compose: 'No', miabi: 'Built in', k8s: 'Namespaces + policy'},
  {label: 'What you operate', compose: 'One file', miabi: 'One binary on Docker', k8s: 'A cluster and a team'},
];

function TheGap() {
  return (
    <section className={styles.section}>
      <div className="container">
        <div className={styles.sectionHeader}>
          <p className={styles.eyebrow}>Why Miabi</p>
          <Heading as="h2" className={styles.sectionTitle}>
            The middle ground you were missing
          </Heading>
          <p className={styles.sectionLead}>
            You get the parts of Kubernetes you actually wanted, on plain Docker, without
            Kubernetes to run.
          </p>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.gapTable}>
            <thead>
              <tr>
                <th scope="col"><span className={styles.srOnly}>Capability</span></th>
                <th scope="col">Docker Compose</th>
                <th scope="col" className={styles.gapMiabi}>Miabi</th>
                <th scope="col">Kubernetes</th>
              </tr>
            </thead>
            <tbody>
              {GAP_ROWS.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  <td>{r.compose}</td>
                  <td className={styles.gapMiabi}>{r.miabi}</td>
                  <td>{r.k8s}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function WaysToShip() {
  return (
    <section className={clsx(styles.section, styles.sectionMuted)}>
      <div className="container">
        <div className={styles.sectionHeader}>
          <p className={styles.eyebrow}>Your workflow</p>
          <Heading as="h2" className={styles.sectionTitle}>
            Click, declare, or script it
          </Heading>
          <p className={styles.sectionLead}>
            The console, the manifests, and the CLI all drive the same API, so you can start in the
            browser and move to Git when you're ready.
          </p>
        </div>

        <div className={styles.tabsWrap}>
          <Tabs groupId="ship" queryString>
            <TabItem value="console" label="Web console" default>
              <ol className={styles.steps}>
                <li>
                  <strong>Create an application</strong> from a Git repo, a container image, or a
                  marketplace template.
                </li>
                <li>
                  <strong>Attach a domain.</strong> Miabi verifies it and issues a TLS certificate
                  automatically.
                </li>
                <li>
                  <strong>Add a database</strong> and wire its credentials into the app's environment.
                </li>
                <li>
                  <strong>Deploy.</strong> Each release is kept, so a rollback is one click away.
                </li>
              </ol>
              <Link to="/getting-started/quickstart">Follow the quick start →</Link>
            </TabItem>
            <TabItem value="manifest" label="Manifest">
              <CodeBlock language="yaml" title="miabi/guestbook.yaml">
                {MANIFEST_EXAMPLE}
              </CodeBlock>
              <Link to="/cicd/manifest-reference">Read the manifest reference →</Link>
            </TabItem>
            <TabItem value="cli" label="CLI">
              <CodeBlock language="bash" title="Terminal">
                {CLI_EXAMPLE}
              </CodeBlock>
              <Link to="/cicd/gitops">Set up GitOps →</Link>
            </TabItem>
          </Tabs>
        </div>
      </div>
    </section>
  );
}

function QuickStart() {
  return (
    <section className={styles.section}>
      <div className="container">
        <div className={styles.sectionHeader}>
          <p className={styles.eyebrow}>One-line install</p>
          <Heading as="h2" className={styles.sectionTitle}>
            From a fresh server to your own cloud
          </Heading>
          <p className={styles.sectionLead}>
            The installer adds Docker if needed, generates secrets, and starts Miabi behind Goma
            Gateway with automatic TLS. It also runs alongside containers you already have.
          </p>
        </div>

        <div className={styles.installBlock}>
          <CodeBlock language="bash" title="Install Miabi">
            {INSTALL_EXAMPLE}
          </CodeBlock>
        </div>

        <div className={styles.codeCta}>
          <Link to="/getting-started/installation">Full installation guide</Link>
          <span aria-hidden="true">·</span>
          <Link to="/getting-started/existing-server">Install on a server you already use</Link>
        </div>
      </div>
    </section>
  );
}

type FeatureItem = {title: string; description: string; link: string};
type FeatureGroup = {name: string; items: FeatureItem[]};

const FEATURE_GROUPS: FeatureGroup[] = [
  {
    name: 'Ship',
    items: [
      {
        title: 'Applications',
        description: 'Deploy from Git (Dockerfile or buildpacks), an image, or a template. Releases, rollbacks, jobs, stacks, and environments.',
        link: '/applications/overview',
      },
      {
        title: 'Rolling and canary releases',
        description: 'Old containers keep serving until the new release is healthy, and traffic shifts to it gradually. No service mesh.',
        link: '/applications/canary-deployments',
      },
      {
        title: 'GitOps and manifests',
        description: 'Declare a workspace in miabi.io/v1 YAML. Plan, apply, prune, or let a Git source keep it in sync.',
        link: '/cicd/gitops',
      },
      {
        title: 'Pipelines and runners',
        description: 'Pipeline-as-code with dedicated build runners, version policies, git-push deploy, and signed webhooks.',
        link: '/cicd/pipelines',
      },
      {
        title: 'Marketplace',
        description: 'Versioned templates such as WordPress, Ghost, Nextcloud, n8n, and Gitea, with release notes and safe upgrades.',
        link: '/marketplace/overview',
      },
    ],
  },
  {
    name: 'Run',
    items: [
      {
        title: 'Domains, routing, and TLS',
        description: 'DNS-verified domains, automatic certificates (HTTP-01, DNS-01, wildcard), and 20+ gateway middlewares.',
        link: '/networking/domains',
      },
      {
        title: 'Databases',
        description: 'PostgreSQL, MySQL, MariaDB, Redis, MongoDB, and libSQL with managed credentials and in-place upgrades.',
        link: '/databases/overview',
      },
      {
        title: 'Storage and backups',
        description: 'Volumes on the disks you choose, shared and replicated storage that follows a service across nodes, and scheduled backups to S3.',
        link: '/storage/volumes',
      },
      {
        title: 'Built-in registry',
        description: 'A private registry namespaced per workspace, on local disk or S3, distributed to every node.',
        link: '/registry/overview',
      },
      {
        title: 'Nodes and clusters',
        description: 'Start on one server. Add nodes over an outbound agent tunnel, or run Docker Swarm clusters as locations.',
        link: '/nodes/overview',
      },
    ],
  },
  {
    name: 'Operate and secure',
    items: [
      {
        title: 'Monitoring and analytics',
        description: 'Container metrics, logs, request latency, and cookieless web analytics, all derived from the gateway.',
        link: '/operations/analytics',
      },
      {
        title: 'Alerts',
        description: 'Stateful alerts on app events with deduplication and auto-resolve, in every member’s inbox.',
        link: '/operations/alerts',
      },
      {
        title: 'Workspaces and teams',
        description: 'Every resource belongs to a workspace, with members, organizations, roles, plans, and quotas.',
        link: '/workspaces/overview',
      },
      {
        title: 'Identity and security',
        description: 'SSO, passkeys, 2FA, API tokens, service accounts, secrets encrypted per workspace, and an audit log.',
        link: '/security/authentication',
      },
      {
        title: 'Migration and upgrades',
        description: 'Move workspaces between installs, import running containers, and upgrade Miabi in place.',
        link: '/operations/migration',
      },
    ],
  },
];

const TOPOLOGIES: FeatureItem[] = [
  {title: 'One server', description: 'A VPS or a dedicated box. Where most installs start.', link: '/use-cases/single-node'},
  {title: 'Homelab', description: 'A mini PC or a Raspberry Pi, reachable from the internet or not.', link: '/use-cases/homelab'},
  {title: 'Swarm cluster', description: 'Replicas spread across nodes, rescheduled when one fails.', link: '/use-cases/swarm-cluster'},
  {title: 'Several regions', description: 'One control plane, a cluster per region or edge site.', link: '/use-cases/multi-region'},
  {title: 'Replicated storage', description: 'Apps with data move to a healthy node with their volumes.', link: '/use-cases/replicated-storage'},
];

const AUDIENCES: FeatureItem[] = [
  {title: 'Teams', description: 'A workspace per team or project, with roles and quotas.', link: '/use-cases/teams'},
  {title: 'Education', description: 'A workspace per student, sign-in with the university.', link: '/use-cases/education'},
  {title: 'Hosting providers', description: 'A workspace per client, sold as plans.', link: '/use-cases/hosting-providers'},
  {title: 'Several organizations', description: 'Separate companies or departments on one install.', link: '/use-cases/multiple-organizations'},
];

function UseCases() {
  return (
    <section className={styles.section}>
      <div className="container">
        <div className={styles.sectionHeader}>
          <p className={styles.eyebrow}>Use cases</p>
          <Heading as="h2" className={styles.sectionTitle}>
            From one server to many regions
          </Heading>
          <p className={styles.sectionLead}>
            Start on one server and add nodes, clusters and workspaces as you grow. Nothing is
            rebuilt or migrated along the way.
          </p>
        </div>

        <Heading as="h3" className={styles.groupTitle}>Where it runs</Heading>
        <div className={styles.useCaseGrid}>
          {TOPOLOGIES.map((p) => (
            <Link key={p.title} to={p.link} className={styles.pathCard}>
              <span className={styles.cardTitle}>{p.title}</span>
              <p className={styles.cardDescription}>{p.description}</p>
            </Link>
          ))}
        </div>

        <Heading as="h3" className={styles.groupTitle}>Who it serves</Heading>
        <div className={styles.pathGrid}>
          {AUDIENCES.map((p) => (
            <Link key={p.title} to={p.link} className={styles.pathCard}>
              <span className={styles.cardTitle}>{p.title}</span>
              <p className={styles.cardDescription}>{p.description}</p>
            </Link>
          ))}
        </div>

        <div className={styles.codeCta}>
          <Link to="/use-cases/overview">Choosing a setup →</Link>
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section className={clsx(styles.section, styles.sectionMuted)}>
      <div className="container">
        <div className={styles.sectionHeader}>
          <p className={styles.eyebrow}>Features</p>
          <Heading as="h2" className={styles.sectionTitle}>
            Everything you need to run apps on your own servers
          </Heading>
        </div>

        {FEATURE_GROUPS.map((group) => (
          <div key={group.name} className={styles.featureGroup}>
            <Heading as="h3" className={styles.groupTitle}>{group.name}</Heading>
            <div className={styles.featureGrid}>
              {group.items.map((f) => (
                <Link key={f.title} to={f.link} className={styles.card}>
                  <span className={styles.cardTitle}>{f.title}</span>
                  <p className={styles.cardDescription}>{f.description}</p>
                  <span className={styles.cardArrow} aria-hidden="true">→</span>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

const START_HERE: FeatureItem[] = [
  {title: 'New to Miabi', description: 'What it is and how the pieces fit.', link: '/introduction'},
  {title: 'Coming from Docker Compose', description: 'Import a docker-compose.yml as a stack, or adopt running containers.', link: '/applications/stacks#importing-a-docker-compose-file'},
  {title: 'Automating', description: 'CLI, manifests, GitHub Actions, and Terraform.', link: '/cicd/cli'},
  {title: 'Running the platform', description: 'Nodes, settings, backups, and upgrades.', link: '/administration/platform-admin'},
];

function StartHere() {
  return (
    <section className={clsx(styles.section, styles.sectionMuted)}>
      <div className="container">
        <div className={styles.sectionHeader}>
          <p className={styles.eyebrow}>Start here</p>
          <Heading as="h2" className={styles.sectionTitle}>
            Pick your path
          </Heading>
        </div>
        <div className={styles.pathGrid}>
          {START_HERE.map((p) => (
            <Link key={p.title} to={p.link} className={styles.pathCard}>
              <span className={styles.cardTitle}>{p.title}</span>
              <p className={styles.cardDescription}>{p.description}</p>
            </Link>
          ))}
        </div>

        <div className={styles.cta}>
          <Heading as="h2" className={styles.ctaTitle}>
            Ready to run your own platform?
          </Heading>
          <p className={styles.ctaLead}>
            Community edition is AGPL-3.0 and fully functional. Enterprise features unlock with an
            offline license key.
          </p>
          <div className={styles.buttons}>
            <Link className="button button--primary button--lg" to="/getting-started/installation">
              Install Miabi
            </Link>
            <Link className="button button--secondary button--lg" to="/editions/community-vs-enterprise">
              Compare editions
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Home(): ReactNode {
  const {siteConfig} = useDocusaurusContext();
  return (
    <Layout
      title="Documentation"
      description={`${siteConfig.title}: ${siteConfig.tagline}`}>
      <HomepageHeader />
      <main>
        <TheGap />
        <WaysToShip />
        <QuickStart />
        <Features />
        <UseCases />
        <StartHere />
      </main>
    </Layout>
  );
}
