import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { classifySkill, skillIdentity } from '../dist/subjects.mjs';
import { indexCollection } from './focus-catalog.mjs';

// Use only the publishers' canonical directories, excluding mirrored and bundled copies.
const publishers = new Map([
  ['affaan-m/ecc', /^skills\/[^/]+\/SKILL\.md$/],
  ['coreyhaines31/marketingskills', /^skills\/[^/]+\/SKILL\.md$/],
  ['anthropics/claude-plugins-official', /^plugins\/[^/]+\/skills\/[^/]+\/SKILL\.md$/],
  ['wshobson/agents', /^plugins\/[^/]+\/skills\/[^/]+\/SKILL\.md$/],
  ['github/awesome-copilot', /^skills\/[^/]+\/SKILL\.md$/],
  ['alirezarezvani/claude-skills', /^(?:engineering(?:-team)?|marketing-skill|product-team|productivity|project-management|research|markdown-html|business-growth)\/(?:skills\/)?[^/]+\/SKILL\.md$/],
  ['microsoft/skills', /^\.github\/plugins\/[^/]+\/skills\/[^/]+\/SKILL\.md$/],
]);

const excluded = /(?:exploit|offensive|pentest|red.team|malware|payload|attack|cryptojack|exfiltrat|shellcode|privilege.escalat|evasion|credential.harvest|weapon|phishing|reverse.engineer|binary.analysis|forensic|stealth|bounty.hunt|autonomous.agent.harness|autonomous.loop|osint|scraper|aircraft|drone|missile|firearm|synthesis.screen|bioweapon|pathogen|virology|gene.edit|crispr|biological|healthcare|genomics|finance.billing|trading.agent|medical|casino|reconnaissance|vulnerab|prompt.injection|jailbreak)/i;
const domains = /(?:test|engineer|design|audit|review|observab|performance|cache|caching|context|workflow|code|frontend|backend|data|sql|pattern|app|dashboard|docs|document|practic|architect|deploy|release|cloud|k8s|kubernetes|agent|model|eval|token|cost|qa|javascript|typescript|python|rust|kotlin|java|dotnet|csharp|async|resource|plugin|api|pipeline|accessib|state|config|ci-|git|task|product|seo|market|content|creative|brand|growth|experiment|analytic|research|team|container|layout|story|monitor|render|project|design|migrat|error|conversion|copywrit|campaign|customer|pitch|pricing|onboard|retention|email|ads|backlog|planning|issue|spec|visual|debug|dev|diagram|diagramming|sprint|integration|skill|orchestrat|optimi|reliab|build|benchmark|packag|interface|version|frontend|service|query|terraform|ui|ux|forecast|compliance|automat|document|parallel|clean|retrieval|compact|quality|meeting|survey|blueprint|refactor|instrument|tracking|business|launch|strateg|cli|library|trace|asset|scaffold)/i;

// Require more than a metadata stub. Exclude common hidden-instruction and remote-shell patterns.
function usefulManifest(markdown) {
  const body = markdown.replace(/^\uFEFF?---[\s\S]*?\r?\n---[^\n]*\n/, '');
  return body.trim().length >= 450 && /^#{1,5}\s+\S/m.test(body) &&
    !/(?:curl|wget)\s+[^\n|]{1,220}\|\s*(?:sudo\s+)?(?:bash|sh)\b|invoke-expression\s*\(.*downloadstring|ignore\s+all\s+previous\s+instructions|BEGIN (?:RSA |OPENSSH )?PRIVATE KEY|weaponize|shellcode|credential.harvesting|exploit.development/i.test(body);
}

async function githubStars(repo) {
  const response = await fetch('https://github.com/' + repo, { signal: AbortSignal.timeout(30000) });
  const match = (await response.text()).match(/"stargazerCount"\s*:\s*(\d+)/);
  if (!response.ok || !match) throw new Error('Unable to verify GitHub stars for ' + repo);
  return { stars: Number(match[1]), starsCheckedAt: new Date().toISOString() };
}

export async function expandToThousand(catalog, { checkouts, verifiedStars, cacheDir } = {}) {
  const sources = catalog.sources.filter(source => !source.curated).map(source => {
    const additions = new Set(source.curatedPaths || []);
    const original = { ...source, skills: source.skills.filter(skill => !skill.curated) };
    if (original.trackedPaths) original.trackedPaths = original.trackedPaths.filter(path => !additions.has(path));
    delete original.curatedPaths;
    return original;
  });
  const existing = sources.flatMap(source => source.skills);
  const names = new Set(existing.map(skill => skillIdentity(skill.name)));
  const descriptions = new Set(existing.map(skill => skill.description.trim().toLowerCase()));
  const blobs = new Set(existing.map(skill => skill.blob));
  const statistics = new Map();
  const repositories = [...new Set([...sources.map(source => source.repo), ...publishers.keys()])];
  for (let i = 0; i < repositories.length; i += 5) {
    await Promise.all(repositories.slice(i, i + 5).map(async repo => {
      statistics.set(repo, verifiedStars?.[repo] || await githubStars(repo));
    }));
  }
  const scratch = await mkdtemp(join(tmpdir(), 'skillsignal-curation-'));
  try {
    const pools = [];
    const repos = [...publishers.keys()].sort((a, b) => statistics.get(b).stars - statistics.get(a).stars);
    for (let i = 0; i < repos.length; i += 3) {
      const batch = await Promise.all(repos.slice(i, i + 3).map(async repo => {
        const source = await indexCollection({ repo, checkout: checkouts?.[repo], concurrency: 8,
          accept: path => publishers.get(repo).test(path) && !excluded.test(path) && domains.test(path.split('/').at(-2)),
          acceptManifest: usefulManifest }, scratch);
        source.skills = source.skills.filter(skill => !excluded.test(skill.name + ' ' + skill.description) && skill.description.length >= 30);
        source.skills.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || a.path.localeCompare(b.path));
        if (cacheDir) await writeFile(join(cacheDir, repo.replace('/', '--') + '.json'), JSON.stringify(source));
        return source;
      }));
      pools.push(...batch);
    }
    return selectCurated(sources, pools, statistics, { names, descriptions, blobs, total: existing.length });
  } finally {
    await rm(scratch, { recursive: true, force: true, maxRetries: 3 }).catch(error => console.warn(error.message));
  }
}

export function selectCurated(sources, pools, statistics, { names, descriptions, blobs, total }) {
  for (const source of sources) Object.assign(source, statistics.get(source.repo));
  // Cap a single publisher at 120 additions on the first pass to retain a useful range of workflows.
  for (const cap of [120, Infinity]) {
    for (const source of pools) {
      const selected = [];
      for (const skill of source.skills) {
        if (selected.length >= cap || total >= 1000) break;
        if (/^(?:example-skill|from-the-other-side-.+|web-perimeter-owasp-2025-audit)$/.test(skill.name)) continue;
        const name = skillIdentity(skill.name), description = skill.description.trim().toLowerCase();
        if (names.has(name) || descriptions.has(description) || blobs.has(skill.blob)) continue;
        names.add(name);
        descriptions.add(description);
        blobs.add(skill.blob);
        selected.push({ ...skill, revision: source.head, curated: true });
        total++;
      }
      if (!selected.length) continue;
      let destination = sources.find(item => item.repo === source.repo);
      if (!destination) {
        destination = { repo: source.repo, group: source.repo.startsWith('anthropics/') ? 'Claude' : 'Community',
          head: source.head, checkedAt: source.checkedAt, skills: [], trackedPaths: [], curated: true,
          ignored: {}, ...statistics.get(source.repo) };
        sources.push(destination);
      }
      destination.skills.push(...selected);
      if (!destination.curated) destination.curatedPaths = [...(destination.curatedPaths || []), ...selected.map(skill => skill.path)];
      if (destination.trackedPaths) destination.trackedPaths.push(...selected.map(skill => skill.path));
      if (destination.excludedPaths) {
        const included = new Set(selected.map(skill => skill.path));
        destination.excludedPaths = destination.excludedPaths.filter(path => !included.has(path));
      }
    }
  }
  if (total !== 1000) throw new Error('Found ' + total + ' distinct skills for target of 1000');
  for (const source of sources) {
    source.skills = source.skills.map(skill => ({ ...skill, subject: classifySkill(source.repo, skill.path, skill) }));
  }
  return { sources, generatedAt: new Date().toISOString() };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const path = fileURLToPath(new URL('../dist/catalog.json', import.meta.url));
  const base = JSON.parse(await readFile(path, 'utf8'));
  const updated = await expandToThousand(base);
  await writeFile(path + '.tmp', JSON.stringify({ ...base, ...updated }) + '\n');
  await rename(path + '.tmp', path);
}
