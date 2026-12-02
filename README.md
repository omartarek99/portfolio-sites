# SkillSignal

SkillSignal is a searchable catalog of agent skills published on GitHub. Browse by topic or ecosystem, sort by publication date or repository stars, and bookmark skills in your browser. Each entry links to its source manifest and publication history.

## Run locally

Use Node.js 22 or later.

```sh
npm start
```

Open [the local feed](http://127.0.0.1:4173). The site serves the included catalog immediately. No package installation or GitHub account is required.

## Catalog

The published snapshot indexes 1,000 distinct skill files. It combines publisher catalogs, specialist collections, and candidates from popular GitHub repositories. Categories cover analytics, frontend design, software development, and other fields. Stars measure repository popularity. They do not measure individual skill quality or token savings.

The feed periodically checks GitHub while the page is open. GitHub rate limits can delay a refresh. The bundled snapshot remains available, and bookmarks and user-added repositories stay in browser storage.

## Development

- `npm test` runs the feed and catalog checks.
- `npm run snapshot` rebuilds `dist/catalog.json` using Git and public GitHub data. It requires network access and can take several minutes.
- `dist/` contains the static site and can be served directly by a static host. Font license files are included in `dist/fonts/`.

Skill installation and use are governed by the respective upstream projects. SkillSignal displays discovery metadata and links to the original files.
