import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isSkillPath, skillMetadata } from '../dist/catalog.mjs';
import { focusSources, skillIdentity, subjectFor } from '../dist/subjects.mjs';

function git(cwd, args) {
  return new Promise((resolve, reject) => {
    const child = execFile('git', args, {
      cwd, encoding: 'buffer', maxBuffer: 100 * 1024 * 1024, timeout: 300000, windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    }, (error, stdout) => error ? reject(error) : resolve(stdout));
    child.stdin.on('error', () => {});
    child.stdin.end();
  });
}
export async function indexCollection(config, scratch) {
  const { repo } = config;
  const dir = config.checkout || join(scratch, repo.replace('/', '--'));
  if (!config.checkout) await git(scratch, ['clone', '--quiet', '--bare', '--filter=blob:none', '--single-branch', '--no-tags', 'https://github.com/' + repo + '.git', dir]);
  const [head, tree] = await Promise.all([git(dir, ['rev-parse', 'HEAD']), git(dir, ['ls-tree','-r','-z','HEAD'])]);
  const files = tree.toString().split('\0').filter(Boolean).map(entry => {
    const [node, path] = entry.split('\t');
    const [mode,,blob] = node.split(' ');
    return { mode, path, blob };
  }).filter(file => /^100/.test(file.mode) && isSkillPath(file.path, repo) && (!config.accept || config.accept(file.path)));
  if (!files.length) throw new Error('No matching skill files in ' + repo);
  const revision = head.toString().trim();
  const history = await git(dir, ['-c','core.quotepath=false','log','--no-renames','--diff-filter=A','--format=%x1e%H%x09%cI','--name-only','HEAD','--',
    repo === 'sickn33/antigravity-awesome-skills' ? ':(glob)skills/*/SKILL.md' : ':(glob)**/SKILL.md']);
  const first = new Map();
  for (const record of history.toString().split('\x1e').slice(1)) {
    const [entry, ...paths] = record.trim().split(/\r?\n/);
    const [commit, publishedAt] = entry.split('\t');
    for (const path of paths.filter(Boolean)) first.set(path, { commit, publishedAt });
  }
  async function loadManifest({ path, blob }) {
    const url = 'https://raw.githubusercontent.com/' + repo + '/' + revision + '/' + path.split('/').map(encodeURIComponent).join('/');
    let response;
    for (let attempt = 0; attempt < 3; attempt++) {
      try { response = await fetch(url, { signal: AbortSignal.timeout(25000) }); }
      catch (error) { if (attempt === 2) throw error; }
      if (response?.ok || response && response.status < 500 && response.status !== 429) break;
      await new Promise(resolve => setTimeout(resolve, 500 * (attempt+1)));
    }
    if (!response?.ok) throw new Error('Unable to read ' + repo + '/' + path + ' (' + response?.status + ')');
    const raw = Buffer.from(await response.arrayBuffer());
    const oid = createHash('sha1').update('blob ' + raw.length + '\0').update(raw).digest('hex');
    if (oid !== blob) throw new Error('Git blob mismatch for ' + repo + '/' + path);
    const markdown = raw.toString('utf8');
    if (config.acceptManifest && !config.acceptManifest(markdown)) return null;
    const fields = skillMetadata(markdown);
    if (!fields || /^(?:index|template|example)$/i.test(fields.name)) return null;
    if (!first.has(path)) throw new Error('Missing publication history for ' + repo + '/' + path);
    return { path, blob, ...fields, ...first.get(path), subject: subjectFor(repo, path, fields) };
  }
  const skills = [];
  const batchSize = config.concurrency || 3;
  for (let i=0; i<files.length; i+=batchSize) {
    const result = await Promise.all(files.slice(i,i+batchSize).map(loadManifest));
    skills.push(...result.filter(Boolean));
  }
  console.log(repo + ' · ' + skills.length + ' eligible manifests');
  return { repo, group: config.group || 'Community', focus: true, head: head.toString().trim(),
    checkedAt: new Date().toISOString(), skills, allPaths: files.map(file => file.path), ignored: {} };
}

export function selectFocus(base, collections, target = 500) {
  const existing = base.flatMap(source => source.skills);
  const names = new Set(existing.map(skill => skillIdentity(skill.name)));
  const descKey = text => text.trim().toLowerCase().replace(/\s+/g, ' ');
  const descriptions = new Set(existing.map(skill => descKey(skill.description)));
  const blobs = new Set(existing.map(skill => skill.blob));
  const chosen = new Map(collections.map(source => [source.repo, new Set()]));
  const pools = { analytics: [], frontend: [] };
  for (const source of collections) {
    const ordered = [...source.skills].sort((a,b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || a.path.localeCompare(b.path));
    for (const skill of ordered) if (pools[skill.subject]) pools[skill.subject].push({ source, skill });
  }
  let count = existing.length;
  while (count < target && (pools.analytics.length || pools.frontend.length)) {
    for (const pool of Object.values(pools)) {
      while (pool.length && count < target) {
        const { source, skill } = pool.shift();
        const name = skillIdentity(skill.name), description = descKey(skill.description);
        if (names.has(name) || descriptions.has(description) || blobs.has(skill.blob)) continue;
        names.add(name); descriptions.add(description); blobs.add(skill.blob);
        chosen.get(source.repo).add(skill.path);
        count++;
        break;
      }
    }
  }
  if (count < target) throw new Error('Found only ' + count + ' distinct skills for a target of ' + target);
  return collections.filter(source => chosen.get(source.repo).size).map(({ allPaths, ...source }) => ({
    ...source, skills: source.skills.filter(skill => chosen.get(source.repo).has(skill.path)),
    excludedPaths: allPaths.filter(path => !chosen.get(source.repo).has(path)),
  }));
}

export async function expandCatalog(catalog) {
  const base = catalog.sources.filter(source => !source.focus && !source.development);
  const scratch = await mkdtemp(join(tmpdir(), 'skillsignal-focus-'));
  try {
    const collections = [];
    for (let i = 0; i < focusSources.length; i += 3) {
      const batch = await Promise.allSettled(focusSources.slice(i,i+3).map(source => indexCollection(source, scratch)));
      for (const result of batch) {
        if (result.status === 'rejected') throw result.reason;
        collections.push(result.value);
      }
    }
    const focused = selectFocus(base, collections);
    const all = [...base, ...focused];
    const generatedAt = new Date().toISOString();
    const counts = { analytics: 0, frontend: 0 };
    for (const skill of focused.flatMap(source => source.skills)) counts[skill.subject]++;
    console.log('Added ' + counts.analytics + ' data analytics and ' + counts.frontend + ' frontend design skills.');
    return { ...catalog, generatedAt, lastComplete: all.map(source => source.checkedAt).sort()[0],
      discoveredAt: catalog.discoveredAt || catalog.generatedAt, sources: all };
  } finally {
    if (dirname(resolve(scratch)) === resolve(tmpdir()) && basename(scratch).startsWith('skillsignal-focus-')) {
      await rm(scratch, { recursive: true, force: true });
    }
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const out = fileURLToPath(new URL('../dist/catalog.json', import.meta.url));
  const next = await expandCatalog(JSON.parse(await readFile(out, 'utf8')));
  await writeFile(out + '.tmp', JSON.stringify(next) + '\n');
  await rename(out + '.tmp', out);
}
