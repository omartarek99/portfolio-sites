import { readFile, writeFile, rename, mkdtemp, rm }  from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { indexCollection } from './focus-catalog.mjs';
import { skillIdentity } from '../dist/subjects.mjs';

const checkoutRoot = resolve('../video-sources');
const collections = [
  ['iamaanahmad/agents-video-editing-skills', /^skills\/[^/]+\/SKILL\.md$/],
  ['iuliacodau/video-editing-skills', /^skills\/[^/]+\/SKILL\.md$/],
  ['zaddy99999/video-editing-skills', /^skills\/[^/]+\/SKILL\.md$/],
  ['eliftforlife/claude-video-editing-skills', /^[^/]+\/SKILL\.md$/],
  ['jsath/claude-skills', /^skills\/video\/[^/]+\/SKILL\.md$/],
  ['remotion-dev/skills', /^skills\/remotion-(?!license|docs|upgrade)[^/]+\/SKILL\.md$/],
  ['digitalsamba/agent-video-toolkit', /^(?:skills\/video-toolkit|\.claude\/skills\/(?:ffmpeg|video-design|remotion))\/SKILL\.md$/],
  ['broomva/skills', /^skills\/video\/(?:creative-review|filmcraft|launch-video|motion-lab|reel-loop|video-cut|content-engine)\/SKILL\.md$/],
];

export async function addVideoSkills(catalog) {
  const base = catalog.sources.filter(source => !source.video);
  const existing = base.flatMap(source => source.skills);
  const names = new Set(existing.map(skill => skillIdentity(skill.name)));
  const blobs = new Set(existing.map(skill => skill.blob));
  const additions = [];
  let count = 0;
  const scratch = await mkdtemp(join(tmpdir(), 'skillsignal-video-'));
  try {
  for (const [repo, paths] of collections) {
    const local = join(checkoutRoot, repo.replace('/', '--'));
    const checkout = existsSync(local) ? local : undefined;
    const source = await indexCollection({ repo, checkout, accept: path => paths.test(path) }, scratch);
    const page = await fetch('https://github.com/' + repo, { signal: AbortSignal.timeout(30000) });
    const stars = (await page.text()).match(/"stargazerCount"\s*:\s*(\d+)/);
    if (!page.ok || !stars) throw Error('Missing GitHub stars for ' + repo);
    const skills = source.skills.filter(skill => {
      const name = skillIdentity(skill.name);
      if (names.has(name) || blobs.has(skill.blob) || count >= 50) return false;
      names.add(name);
      blobs.add(skill.blob);
      count++;
      return true;
    }).map(skill => ({ ...skill, subject: 'video', revision: source.head, video: true }));
    if (skills.length) additions.push({
      repo, group: 'Community', head: source.head, checkedAt: source.checkedAt,
      stars: Number(stars[1]), starsCheckedAt: new Date().toISOString(),
      video: true, curated: true, trackedPaths: skills.map(skill => skill.path), skills,
    });
    if (count === 50) break;
  }
  if (count !== 50) throw Error('Found only ' + count + ' distinct video skills');
  return { ...catalog, generatedAt: new Date().toISOString(), sources: [...base, ...additions] };
  } finally { await rm(scratch, { recursive: true, force: true, maxRetries: 3 }); }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const path = resolve('dist/catalog.json');
  const result = await addVideoSkills(JSON.parse(await readFile(path, 'utf8')));
  await writeFile(path + '.tmp', JSON.stringify(result) + '\n');
  await rename(path + '.tmp', path);
  console.log(result.sources.flatMap(source => source.skills).length + ' published skills');
}
