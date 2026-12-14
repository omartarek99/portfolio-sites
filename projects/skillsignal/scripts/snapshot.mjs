import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sources, topics, discoveryUrl, discoveryCandidates, isSkillPath, skillMetadata } from '../dist/catalog.mjs';
import { expandToThousand } from './curated-catalog.mjs';
import { addVideoSkills } from './video-catalog.mjs';
import { addDevelopment } from './development.mjs';
import { expandCatalog } from './focus-catalog.mjs';

const exec = promisify(execFile);
const run = async (args, cwd) => (await exec('git', args, {
  cwd, maxBuffer: 40 * 1024 * 1024, timeout: 240000, windowsHide: true,
  env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
})).stdout;
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const scratch = await mkdtemp(join(tmpdir(), 'skillsignal-index-'));

async function indexSource({ repo, topic, group }) {
  const dir = join(scratch, repo.replace('/', '--'));
  await run(['clone', '--quiet', '--bare', '--single-branch', '--no-tags', 'https://github.com/' + repo + '.git', dir]);
  const [head, tree, history] = await Promise.all([
    run(['rev-parse', 'HEAD'], dir),
    run(['ls-tree', '-r', '-z', 'HEAD'], dir),
    run(['-c', 'core.quotepath=false', 'log', '--no-renames', '--diff-filter=A',
      '--format=%x1e%H%x09%cI', '--name-only', 'HEAD', '--', ':(glob)**/SKILL.md'], dir),
  ]);
  // Git writes newest commits first. The final addition for a path is its first publication.
  const first = new Map();
  for (const record of history.split('\x1e').slice(1)) {
    const [entry, ...paths] = record.trim().split(/\r?\n/);
    const [commit, publishedAt] = entry.split('\t');
    for (const path of paths.filter(Boolean)) first.set(path, { commit, publishedAt });
  }
  const skills = [];
  const ignored = {};
  if (topic && tree.split('\0').filter(entry => isSkillPath(entry.split('\t')[1], repo)).length > 8) return null;
  for (const entry of tree.split('\0').filter(Boolean)) {
    const [node, path] = entry.split('\t');
    if (!isSkillPath(path, repo) || !node.startsWith('100')) continue;
    const blob = node.split(' ')[2];
    const metadata = skillMetadata(await run(['cat-file', 'blob', blob], dir));
    if (!metadata) { ignored[path] = blob; continue; }
    if (!first.has(path)) throw new Error('Missing publication commit for ' + repo + '/' + path);
    skills.push({ path, blob, ...metadata, ...first.get(path) });
  }
  if (!skills.length && topic) return null;
  if (!skills.length) throw new Error('No skill manifests found in ' + repo);
  console.log(repo + ' · ' + skills.length + ' skills');
  return { repo, group, ...(topic ? { topic } : {}), head: head.trim(), checkedAt: new Date().toISOString(), skills, ignored };
}

try {
  const results = await Promise.allSettled(sources.map(indexSource));
  for (const result of results) if (result.status === 'rejected') throw result.reason;
  const indexed = results.map(result => result.value);
  const tried = new Set(indexed.map(source => source.repo));
  for (const channel of topics) {
    const res = await fetch(discoveryUrl(channel.topic));
    if (!res.ok) throw new Error('GitHub topic search returned ' + res.status);
    const data = await res.json();
    for (const repo of discoveryCandidates(data.items)) {
      if (tried.has(repo)) continue;
      tried.add(repo);
      const indexedSource = await indexSource({ repo, ...channel });
      if (indexedSource) { indexed.push(indexedSource); break; }
    }
  }
  const foundation = await addDevelopment(await expandCatalog({ version: 1, generatedAt: new Date().toISOString(), sources: indexed }));
  const catalog = await addVideoSkills({ ...foundation, ...await expandToThousand(foundation) });
  const out = join(root, 'dist', 'catalog.json');
  await writeFile(out + '.tmp', JSON.stringify(catalog) + '\n');
  await rename(out + '.tmp', out);
} finally {
  if (dirname(resolve(scratch)) === resolve(tmpdir()) && /[\\/]skillsignal-index-[\w-]+$/.test(scratch)) {
    await rm(scratch, { recursive: true, force: true });
  }
}
