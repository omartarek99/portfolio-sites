import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { repositoryName, skillMetadata, sources, isSkillPath } from '../dist/catalog.mjs';
import { classifySkill, skillIdentity, subjectFor, subjectLabels } from '../dist/subjects.mjs';
import { syncSource, discoverSource } from '../dist/github.mjs';

const json = (data, headers = {}) => Response.json(data, { headers });
const head = () => json([{ sha: 'head2', commit: { tree: { sha: 'tree2' } } }]);
const file = (path, sha) => ({ type: 'blob', mode: '100644', path, sha });
const commit = (sha, date) => ({ sha, commit: { committer: { date } } });
const manifest = name => new Response('---\nname: ' + name + '\ndescription: >-\n  Read structured data\n  from a local file.\n---\nInstructions');
const repo = 'example/catalog';

test('the shipped feed has real file identities, publication commits, and one entry per repository path', async () => {
  const snapshot = JSON.parse(await readFile(new URL('../dist/catalog.json', import.meta.url)));
  const ids = new Set();
  for (const source of sources) assert.ok(snapshot.sources.some(s => s.repo === source.repo));
  for (const source of snapshot.sources) {
    assert.match(source.head, /^[a-f0-9]{40}$/);
    for (const skill of source.skills) {
      assert.ok(isSkillPath(skill.path, source.repo));
      assert.ok(skill.name && skill.description && Number.isFinite(Date.parse(skill.publishedAt)));
      assert.match(skill.commit, /^[a-f0-9]{40}$/);
      const id = source.repo + ':' + skill.path;
      assert.ok(!ids.has(id)); ids.add(id);
    }
  }
});

test('edits keep their original publication dates, new files use the oldest history page, and deleted files disappear', async () => {
  const original = { path: 'one/SKILL.md', name: 'one', description: 'Before', blob: 'old', commit: 'first1', publishedAt: '2025-01-01T00:00:00Z' };
  const removed = { ...original, path: 'removed/SKILL.md' };
  const historyLink = 'https://api.github.com/repos/example/catalog/commits?page=2';
  const calls = [];
  const fetcher = async url => {
    calls.push(url);
    if (url.endsWith('commits?per_page=1')) return head();
    if (url.includes('/git/trees/')) return json({ tree: [file(original.path, 'edit'), file('two/SKILL.md', 'new'), file('test/SKILL.md', 'fixture')] });
    if (url.startsWith('https://raw.')) return manifest(url.includes('/one/') ? 'one' : 'two');
    if (url === historyLink) return json([commit('first2', '2025-02-02T00:00:00Z')]);
    return json([commit('latestEdit', '2026-09-09T00:00:00Z')], { Link: '<' + historyLink + '>; rel="last"' });
  };
  const result = await syncSource({ repo, head: 'oldHead', skills: [original, removed] }, { fetcher });
  assert.equal(result.skills.length, 2);
  assert.equal(result.skills[0].publishedAt, original.publishedAt);
  assert.equal(result.skills[0].description, 'Read structured data from a local file.');
  assert.equal(result.skills[1].commit, 'first2');
  assert.equal(result.skills[1].publishedAt, '2025-02-02T00:00:00Z');
  assert.equal(result.skills[1].revision, 'head2');
  assert.ok(!calls.some(url => url.includes('/test/') || url.includes('path=one')));
  let unchangedCalls = 0;
  const unchanged = await syncSource(result, { fetcher: () => { unchangedCalls++; return head(); } });
  assert.equal(unchangedCalls, 1);
  assert.deepEqual(unchanged.skills, result.skills);
});

test('a rate-limited sync preserves completed files and resumes without dating them again', async () => {
  const tree = { tree: [file('a/SKILL.md', 'a'), file('b/SKILL.md', 'b')] };
  let partial;
  const fetcher = async url => {
    if (url.endsWith('commits?per_page=1')) return head();
    if (url.includes('/git/trees/')) return json(tree);
    if (url.startsWith('https://raw.')) return manifest('skill');
    if (url.includes('path=b')) return new Response('', { status: 429, headers: { 'Retry-After': '60' } });
    return json([commit('first', '2025-03-03T00:00:00Z')]);
  };
  await assert.rejects(syncSource({ repo, head: 'old', skills: [] }, { fetcher }), error => {
    partial = error.partial;
    return partial.pending && error.retryAt > Date.now() && partial.skills.length === 1 && partial.head === 'old';
  });
  const resumeCalls = [];
  const complete = await syncSource(partial, { fetcher: async url => {
    resumeCalls.push(url);
    if (url.includes('path=b')) return json([commit('second', '2025-04-04T00:00:00Z')]);
    return fetcher(url);
  }});
  assert.equal(complete.skills.length, 2);
  assert.equal(complete.pending, false);
  assert.ok(!resumeCalls.some(url => url.includes('path=a') || url.includes('/a/SKILL.md')));
});

test('topic discovery skips tracked repositories and requires a real skill manifest', async () => {
  const channel = { topic: 'codex-skills', group: 'Codex' };
  const items = ['tracked', 'list', 'skill'].map((name, i) => ({ full_name: 'test/' + name, created_at: '2026-01-0' + (3-i) }));
  const result = await discoverSource(channel, null, new Set(['test/tracked']), async url => {
    if (url.includes('/search/')) return json({ items });
    assert.ok(!url.includes('/tracked/'));
    if (url.endsWith('commits?per_page=1')) return head();
    if (url.includes('/git/trees/')) return json({ tree: [file(url.includes('/list/') ? 'README.md' : 'SKILL.md', 'blob')] });
    if (url.startsWith('https://raw.')) return manifest('real-skill');
    return json([commit('first', '2026-01-01T00:00:00Z')]);
  });
  assert.equal(result.repo, 'test/skill');
  assert.equal(result.group, 'Codex');
  assert.equal(result.skills[0].name, 'real-skill');
  assert.equal(skillMetadata('# This is only a README'), null);
  assert.equal(repositoryName('https://github.com/ORG/Repo.git'), 'org/repo');
  assert.equal(repositoryName('https://unrelated.example/org/repo'), null);
});

test('the expanded snapshot has 500 distinct manifests and both requested subjects dominate the additions', async () => {
  const catalog = JSON.parse(await readFile(new URL('../dist/catalog.json', import.meta.url)));
  const skills = catalog.sources.flatMap(source => source.skills);
  const names = new Set(catalog.sources.filter(s => !s.focus).flatMap(s => s.skills.map(k => skillIdentity(k.name))));
  const counts = { analytics: 0, frontend: 0 };
  let added = 0;
  for (const source of catalog.sources.filter(s => s.focus)) {
    for (const skill of source.skills.filter(skill => !skill.curated)) {
      const name = skillIdentity(skill.name);
      assert.ok(!names.has(name), 'Duplicate imported skill ' + name);
      names.add(name);
      assert.equal(skill.subject, subjectFor(source.repo, skill.path, skill));
      assert.ok(!source.excludedPaths.includes(skill.path));
      counts[skill.subject]++; added++;
    }
  }
  assert.ok(skills.length >= 500);
  assert.equal(new Set(skills.map(k => k.blob)).size, skills.length);
  assert.ok(counts.analytics > 0 && counts.frontend > 0 && counts.analytics + counts.frontend > added / 2);
});

test('focus collections use changed files and keep excluded mirrors out of live updates', async () => {
  const old = { path: 'skills/analytics/SKILL.md', name: 'analytics', blob: 'oldhash', description: 'Before', publishedAt: '2025-01-01', commit: 'first' };
  const excluded = 'skills/analytics-tracking/SKILL.md', newPath = 'skills/analytics-report/SKILL.md';
  const source = { repo: 'sickn33/antigravity-awesome-skills', focus: true, head: 'oldHead', skills: [old], excludedPaths: [excluded] };
  const calls = [];
  const result = await syncSource(source, { fetcher: async url => {
    calls.push(url);
    if (url.endsWith('commits?per_page=1')) return head();
    if (url.includes('/compare/')) return json({ status: 'ahead', files: [
      { filename: old.path, status: 'modified', sha: 'updated' }, { filename: excluded, status: 'modified', sha: 'copy' },
      { filename: newPath, status: 'added', sha: 'new' }, { filename: 'skills/unrelated/SKILL.md', status: 'added', sha: 'other' },
    ]});
    if (url.startsWith('https://raw.')) return manifest(url.includes(newPath) ? 'analytics-report' : 'analytics');
    return json([commit('newfirst', '2026-01-01T00:00:00Z')]);
  }});
  assert.equal(result.skills.length, 2);
  assert.equal(result.skills.find(k => k.path === newPath).subject, 'analytics');
  assert.equal(result.skills.find(k => k.path === old.path).commit, 'first');
  assert.ok(!calls.some(url => url.includes('/git/trees/') || url.includes(excluded) || url.includes('unrelated')));
});

test('the catalog preserves 500 skills and adds 100 star-ranked development picks', async () => {
  const {sources} = JSON.parse(await readFile(new URL('../dist/catalog.json', import.meta.url)));
  const development = sources.filter(source => source.development);
  assert.equal(sources.filter(source => !source.development && !source.video).flatMap(source => source.skills.filter(skill => !skill.curated)).length, 500);
  const picks = development.flatMap(source => source.skills.filter(skill => !skill.curated));
  assert.equal(picks.length, 100);
  assert.equal(new Set(picks.map(skill => skillIdentity(skill.name))).size, 100);
  assert.deepEqual(new Set(picks.map(skill => skill.purpose)), new Set(['Token efficiency', 'Code audits', 'Development workflow']));
  for (const source of development) {
    assert.ok(Number.isInteger(source.stars) && source.stars > 0 && Date.parse(source.starsCheckedAt));
    for (const skill of source.skills.filter(skill => !skill.curated)) {
      assert.equal(source.purposes[skill.path], skill.purpose);
      assert.equal(skill.subject, 'development');
      assert.ok(source.trackedPaths.includes(skill.path));
    }
  }
});

test('the 1,000-skill snapshot classifies every manifest and retains its 400 curated additions', async () => {
  const {sources} = JSON.parse(await readFile(new URL('../dist/catalog.json', import.meta.url)));
  const skills = sources.flatMap(source => source.skills);
  assert.equal(skills.length, 1050);
  assert.equal(skills.filter(skill => skill.curated).length, 400);
  const categories = new Set();
  for (const source of sources) {
    for (const skill of source.skills) {
      const subject = classifySkill(source.repo, skill.path, skill);
      assert.ok(Object.hasOwn(subjectLabels, subject));
      assert.equal(subject, skill.subject);
      categories.add(subject);
    }
  }
  assert.ok(categories.size >= 8);
});

test('curated source sync updates tracked files while skipping unrelated siblings', async () => {
  const path = 'skills/meeting-notes/SKILL.md';
  const source = {repo, curated: true, head: 'old', trackedPaths: [path], skills: []};
  const result = await syncSource(source, {fetcher: async url => {
    if (url.endsWith('commits?per_page=1')) return head();
    if (url.includes('/compare/')) return json({status: 'ahead', files: [
      {filename: path, status: 'added', sha: 'notes'}, {filename: 'skills/extra/SKILL.md', status: 'added', sha: 'extra'},
    ]});
    if (url.startsWith('https://raw.')) {
      assert.ok(url.endsWith(path));
      return manifest('meeting-notes');
    }
    return json([commit('first', '2026-01-01T00:00:00Z')]);
  }});
  assert.equal(result.skills.length, 1);
  assert.equal(result.skills[0].subject, 'productivity');
  assert.equal(result.skills[0].curated, true);
});


test('the expanded snapshot includes 50 video editing skills', async () => {
  const catalog = JSON.parse(await readFile(new URL('../dist/catalog.json', import.meta.url)));
  const video = catalog.sources.filter(source => source.video).flatMap(source => source.skills);
  assert.equal(video.length, 50);
  assert.ok(video.every(skill => skill.subject === 'video' && skill.video));
  assert.equal(new Set(video.map(skill => skill.blob)).size, 50);
});
