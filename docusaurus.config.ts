import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import miabiVersions from './src/remark/miabi-versions.mjs';

const config: Config = {
  title: 'Miabi',
  tagline: 'The open-source platform for building and operating your own cloud',
  favicon: 'img/favicon.ico',

  future: {
    v4: true,
  },

  url: 'https://docs.miabi.io',
  baseUrl: '/',

  organizationName: 'miabi-io',
  projectName: 'miabi',

  onBrokenLinks: 'warn',

  // Screenshots are added later (see static/img/screenshots/README.md), so a
  // missing image should warn rather than fail the build.
  markdown: {
    mermaid: true,
    hooks: {
      onBrokenMarkdownImages: 'warn',
    },
  },

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          editUrl: 'https://github.com/miabi-io/miabi-docs/tree/main/',
          routeBasePath: '/',
          remarkPlugins: [miabiVersions],
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],
  plugins: [
    [
      '@docusaurus/plugin-client-redirects',
      {
        // GitHub Pages has no server redirects, so every pre-move /docs URL gets a static redirect page.
        createRedirects(path: string) {
          if (path === '/' || path.startsWith('/search')) return [];
          if (path === '/introduction') return ['/docs', '/docs/getting-started/introduction'];
          return [`/docs${path}`];
        },
      },
    ],
  ],
  themes: [
    '@docusaurus/theme-mermaid',
    [
      '@easyops-cn/docusaurus-search-local',
      {
        hashed: true, // cache-bust the index when content changes
        indexBlog: false, // blog is disabled above
        docsRouteBasePath: '/',
        highlightSearchTermsOnTargetPage: true,
        searchResultLimits: 10,
        explicitSearchResultPath: true,
      },
    ],
  ],

  themeConfig: {
    image: 'img/miabi-social-card.png',
    colorMode: {
      defaultMode: 'dark',
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: 'Miabi',
      logo: {
        alt: 'Miabi Logo',
        src: 'img/logo.svg',
        srcDark: 'img/logo-white.svg',
      },
      items: [
        {
          type: 'docSidebar',
          sidebarId: 'docsSidebar',
          position: 'left',
          label: 'Documentation',
        },
        {
          href: 'https://demo.miabi.io/docs',
          label: 'API Reference',
          position: 'left',
        },
        {
          href: 'https://github.com/miabi-io/miabi',
          label: 'GitHub',
          position: 'right',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Documentation',
          items: [
            {label: 'Introduction', to: '/introduction'},
            {label: 'Installation', to: '/getting-started/installation'},
            {label: 'API Reference', href: 'https://demo.miabi.io/docs'},
          ],
        },
        {
          title: 'Features',
          items: [
            {label: 'Applications', to: '/applications/overview'},
            {label: 'Domains & TLS', to: '/networking/domains'},
            {label: 'Databases', to: '/databases/overview'},
            {label: 'Marketplace', to: '/marketplace/overview'},
          ],
        },
        {
          title: 'Ecosystem',
          items: [
            {label: 'GitHub', href: 'https://github.com/miabi-io/miabi'},
            {label: 'Goma Gateway', href: 'https://github.com/jkaninda/goma-gateway'},
            {label: 'Posta', href: 'https://github.com/goposta/posta'},
          ],
        },
        {
          title: 'Community',
          items: [
            {label: 'YouTube', href: 'https://www.youtube.com/@miabi-io'},
            {label: 'GitHub Discussions', href: 'https://github.com/miabi-io/miabi/discussions'},
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} Miabi. Community edition licensed under AGPL-3.0-or-later.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: ['bash', 'json', 'go', 'yaml', 'toml', 'docker'],
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
