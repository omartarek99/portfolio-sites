import { mkdtemp, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { indexCollection } from './focus-catalog.mjs';
import { skillIdentity } from '../dist/subjects.mjs';

// Reviewed canonical paths, grouped by the engineering task they support.
// Each row gives the repository, path prefix, and token, audit and workflow candidates.
const rows = [
  ['mattpocock/skills','skills/engineering/','wayfinder research grill-with-docs','code-review improve-codebase-architecture diagnosing-bugs triage','implement-spec implement tdd codebase-design domain-modeling pr prototype retro to-spec to-tickets'],
  ['mattpocock/skills','skills/productivity/','handoff writing-for-agents','','grill-me'],
  ['mattpocock/skills','skills/misc/','','setup-pre-commit','git-guardrails-claude-code'],
  ['obra/superpowers','skills/','','receiving-code-review requesting-code-review verification-before-completion systematic-debugging','test-driven-development dispatching-parallel-agents executing-plans finishing-a-development-branch subagent-driven-development using-git-worktrees writing-plans brainstorming'],
  ['affaan-m/ecc','skills/','strategic-compact iterative-retrieval cost-aware-llm-pipeline search-first','verification-loop python-review cpp-testing golang-testing tdd-workflow e2e-testing eval-harness','backend-patterns coding-standards database-migrations deployment-patterns python-testing django-tdd springboot-tdd continuous-learning-v2'],
  ['multica-ai/andrej-karpathy-skills','skills/','','','karpathy-guidelines'],
  ['dietrichgebert/ponytail','skills/','ponytail','ponytail-audit ponytail-review ponytail-debt','ponytail-gain'],
  ['garrytan/gstack','','context-save context-restore learn','review test-audit health build-check benchmark canary devex-review plan-eng-review plan-devex-review qa-only qa ios-qa eval-plan benchmark-models','ship land-and-deploy investigate document-release ios-fix ios-clean ios-sync modernize plan-tune deslop-shared-libs freeze guard runaway-stopper spec'],
  ['juliusbrussee/caveman','skills/','caveman caveman-compress caveman-commit caveman-review','',''],
  ['addyosmani/agent-skills','skills/','context-engineering source-driven-development','code-review-and-quality code-simplification browser-testing-with-devtools debugging-and-error-recovery doubt-driven-development performance-optimization','incremental-implementation constraint-driven-development planning-and-task-breakdown spec-driven-development ci-cd-and-automation api-and-interface-design git-workflow-and-versioning deprecation-and-migration observability-and-instrumentation'],
  ['thedotmack/claude-mem','plugin/skills/','agent-cost-report smart-explore mem-search learn-codebase pathfinder handoff','babysit','make-plan do'],
  ['egonex-ai/understand-anything','understand-anything-plugin/skills/','understand-chat understand-knowledge understand-onboard','understand-diff','understand-domain'],
  ['alibaba/open-code-review','skills/','','open-code-review open-code-review-delegate',''],
  ['othmanadi/planning-with-files','skills/','planning-with-files','',''],
  ['muratcankoylan/agent-skills-for-context-engineering','skills/','context-compression context-degradation context-optimization filesystem-context compaction-control-profiling latent-briefing self-managed-context memory-systems context-fundamentals','evaluation advanced-evaluation','harness-engineering'],
];
const purposes = ['Token efficiency', 'Code audits', 'Development workflow'];

export function candidatesByRepository() {
  const repositories = new Map();
  for (const [repo, prefix, ...groups] of rows) {
    if (!repositories.has(repo)) repositories.set(repo, new Map());
    const paths = repositories.get(repo);
    groups.forEach((group, index) => {
      for (const name of group.split(' ').filter(Boolean)) {
        paths.set(prefix + name + '/SKILL.md', purposes[index]);
      }
    });
  }
  return repositories;
}

export async function readRepository(repo, paths, scratch, checkout) {
  const page = await fetch('https://github.com/' + repo, { signal: AbortSignal.timeout(30000) });
  const match = (await page.text()).match(/"stargazerCount"\s*:\s*(\d+)/);
  if (!page.ok || !match) throw Error('Missing verified stars for ' + repo);
  const source = await indexCollection({ repo, checkout, accept: path => paths.has(path) }, scratch);
  return { ...source, stars: Number(match[1]), starsCheckedAt: new Date().toISOString() };
}

export function selectDevelopment(base, candidates, repositories) {
  const existing = base.flatMap(source => source.skills);
  const names = new Set(existing.map(skill => skillIdentity(skill.name)));
  const blobs = new Set(existing.map(skill => skill.blob));
  const descriptions = new Set(existing.map(skill => skill.description.trim().toLowerCase()));
  const selected = new Map();
  const pools = new Map(purposes.map(purpose => [purpose, []]));
  candidates.sort((a, b) => b.stars - a.stars || a.repo.localeCompare(b.repo));
  for (const source of candidates) {
    for (const skill of source.skills) {
      const purpose = repositories.get(source.repo).get(skill.path);
      pools.get(purpose).push({ source, skill, purpose });
    }
  }

  // Rotate through the use cases. Each queue is already ranked by repository stars.
  let count = 0;
  while (count < 100 && [...pools.values()].some(pool => pool.length)) {
    for (const pool of pools.values()) {
      while (pool.length && count < 100) {
        const { source, skill, purpose } = pool.shift();
        const identity = skillIdentity(skill.name);
        const description = skill.description.trim().toLowerCase();
        if (names.has(identity) || blobs.has(skill.blob) || descriptions.has(description)) continue;
        names.add(identity);
        blobs.add(skill.blob);
        descriptions.add(description);
        if (!selected.has(source.repo)) selected.set(source.repo, []);
        selected.get(source.repo).push({ ...skill, subject: 'development', purpose });
        count++;
        break;
      }
    }
  }
  if (count !== 100) throw Error('Only ' + count + ' distinct qualified skills');
  return candidates.filter(source => selected.has(source.repo)).map(({ allPaths, focus, ...source }) => {
    const skills = selected.get(source.repo);
    return { ...source, development: true, skills,
      purposes: Object.fromEntries(skills.map(skill => [skill.path, skill.purpose])),
      trackedPaths: skills.map(skill => skill.path) };
  });
}

export async function addDevelopment(catalog) {
  const base = catalog.sources.filter(source => !source.development);
  const repositories = candidatesByRepository();
  const repos = [...repositories.keys()];
  const scratch = await mkdtemp(join(tmpdir(), 'skillsignal-development-'));
  try {
    const candidates = [];
    for (let i = 0; i < repos.length; i += 3) {
      const results = await Promise.allSettled(repos.slice(i, i + 3).map(repo =>
        readRepository(repo, repositories.get(repo), scratch)));
      for (const result of results) {
        if (result.status === 'fulfilled') candidates.push(result.value);
        else console.warn(String(result.reason));
      }
    }
    const additions = selectDevelopment(base, candidates, repositories);
    return { ...catalog, generatedAt: new Date().toISOString(), sources: [...base, ...additions] };
  } finally {
    if (dirname(resolve(scratch)) === resolve(tmpdir())) {
      await rm(scratch, { recursive: true, force: true, maxRetries: 3 }).catch(error => console.warn(error.message));
    }
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const path = fileURLToPath(new URL('../dist/catalog.json', import.meta.url));
  const result = await addDevelopment(JSON.parse(await readFile(path, 'utf8')));
  await writeFile(path + '.tmp', JSON.stringify(result) + '\n');
  await rename(path + '.tmp', path);
  console.log(result.sources.flatMap(source => source.skills).length + ' published skills');
}
