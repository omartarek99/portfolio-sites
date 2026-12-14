import { discoveryCandidates, discoveryUrl, isSkillPath, repositoryName, skillMetadata } from './catalog.mjs';
import { classifySkill, skillIdentity, subjectFor } from './subjects.mjs';

export const syncInterval = 30 * 60 * 1000;
export const discoveryInterval = 6 * 60 * 60 * 1000;

export class GitHubError extends Error {
  constructor(message, status = 0, retryAt = null) {
    super(message);
    this.status = status;
    this.retryAt = retryAt;
  }
}

async function request(url, fetcher) {
  let response;
  try {
    response = await fetcher(url, {
      credentials: 'omit', signal: AbortSignal.timeout(15000),
      headers: url.startsWith('https://api.github.com/') ? { Accept: 'application/vnd.github+json' } : {},
    });
  } catch {
    throw new GitHubError('GitHub could not be reached. Check your connection and try again.');
  }
  if (response.ok) return response;
  if ([403, 429].includes(response.status)) {
    const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000;
    const retry = Number(response.headers.get('retry-after')) * 1000;
    const retryAt = retry > 0 ? Date.now() + retry : Math.max(reset, Date.now() + 60000);
    throw new GitHubError('GitHub has paused requests. Try again after ' +
      new Date(retryAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.', response.status, retryAt);
  }
  if (response.status === 404) throw new GitHubError('GitHub could not find that public repository or file.', 404);
  if (response.status === 409) throw new GitHubError('This repository has no commits yet.', 409);
  throw new GitHubError('GitHub returned an error (' + response.status + '). Try again later.', response.status);
}

const apiRoot = 'https://api.github.com/repos/';
const dateNow = () => new Date().toISOString();

async function firstPublication(repo, path, head, fetcher) {
  const params = new URLSearchParams({ path, sha: head, per_page: '50' });
  const response = await request(apiRoot + repo + '/commits?' + params, fetcher);
  const last = response.headers.get('link')?.match(/<([^>]+)>;\s*rel="last"/)?.[1];
  let page = response;
  if (last) {
    const url = new URL(last);
    if (url.origin !== 'https://api.github.com') throw new GitHubError('GitHub returned an invalid history link.');
    page = await request(url.href, fetcher);
  }
  const oldest = (await page.json()).at(-1);
  const publishedAt = oldest?.commit?.committer?.date;
  if (!publishedAt || !Number.isFinite(Date.parse(publishedAt)) || !oldest.sha) {
    throw new GitHubError('GitHub has not returned a publication date for this skill yet.');
  }
  return { publishedAt, commit: oldest.sha };
}

async function sourceFiles(source, latest, fetcher, curatedPaths) {
  const excluded = new Set(source.excludedPaths);
  const wanted = path => !excluded.has(path) && (curatedPaths.has(path) || !source.curated &&
    isSkillPath(path, source.repo) && (!source.development || source.trackedPaths.includes(path)));
  if ((source.focus || source.development || source.curated) && source.head) {
    // Comparing revisions avoids downloading thousands of unrelated files in large collections.
    let diff;
    try {
      diff = await (await request(apiRoot + source.repo + '/compare/' + source.head + '...' + latest.sha + '?per_page=1', fetcher)).json();
    } catch (error) { if (error.status !== 404 && error.status !== 409) throw error; }
    if (diff?.status === 'ahead' && Array.isArray(diff.files) && diff.files.length < 300) {
      const files = new Map(source.skills.map(skill => [skill.path, skill.blob]));
      for (const [path, blob] of Object.entries(source.ignored || {})) files.set(path, blob);
      for (const change of diff.files) {
        if (change.previous_filename) files.delete(change.previous_filename);
        if (change.status === 'removed') files.delete(change.filename);
        else if (wanted(change.filename)) files.set(change.filename, change.sha);
      }
      return [...files].map(([path, sha]) => ({ path, sha }));
    }
  }
  const tree = await (await request(apiRoot + source.repo + '/git/trees/' + latest.commit.tree.sha + '?recursive=1', fetcher)).json();
  if (tree.truncated) throw new GitHubError('This repository is too large for a complete GitHub tree listing.');
  return tree.tree.filter(file => file.type === 'blob' && /^100/.test(file.mode) && wanted(file.path));
}

export async function syncSource(source, { discovery = false, fetcher = fetch, existingNames = new Set() } = {}) {
  const { repo } = source;
  const commits = await (await request(apiRoot + repo + '/commits?per_page=1', fetcher)).json();
  const latest = commits[0];
  if (!latest?.sha || !latest.commit?.tree?.sha) throw new GitHubError('This repository has no readable commits.');
  if (!source.pending && source.head === latest.sha) return { ...source, checkedAt: dateNow() };
  const curatedPaths = new Set(source.curated ? source.trackedPaths : source.curatedPaths);
  const files = await sourceFiles(source, latest, fetcher, curatedPaths);
  if (discovery && (files.length === 0 || files.length > 8)) return null;

  const skills = new Map((source.skills || []).map(skill => [skill.path, skill]));
  const ignored = { ...source.ignored };
  const paths = new Set(files.map(file => file.path));
  for (const path of skills.keys()) if (!paths.has(path)) skills.delete(path);
  for (const path of Object.keys(ignored)) if (!paths.has(path)) delete ignored[path];
  let progressed = false;
  try {
    for (const file of files) {
      const old = skills.get(file.path);
      if (old?.blob === file.sha || ignored[file.path] === file.sha) continue;
      const raw = 'https://raw.githubusercontent.com/' + repo + '/' + latest.sha + '/' +
        file.path.split('/').map(encodeURIComponent).join('/');
      const metadata = skillMetadata(await (await request(raw, fetcher)).text());
      const identity = metadata && skillIdentity(metadata.name);
      const duplicate = metadata && source.focus && !old && existingNames.has(identity);
      if (metadata && !duplicate) {
        const { publishedAt, commit } = old || await firstPublication(repo, file.path, latest.sha, fetcher);
        const curated = curatedPaths.has(file.path) || old?.curated;
        const subject = source.video ? 'video' : curated ? classifySkill(repo, file.path, metadata) : source.development ? 'development' :
          source.focus ? subjectFor(repo, file.path, metadata) : classifySkill(repo, file.path, metadata);
        skills.set(file.path, { ...metadata, path: file.path, blob: file.sha, revision: latest.sha, publishedAt, commit, subject,
          ...(source.video ? { video: true } : {}),
          ...(curated ? { curated: true } : source.development ? { purpose: source.purposes?.[file.path] || old?.purpose } : {}) });
        existingNames.add(identity);
        delete ignored[file.path];
      } else {
        skills.delete(file.path);
        ignored[file.path] = file.sha;
      }
      progressed = true;
    }
  } catch (error) {
    if (progressed && !discovery) error.partial = { ...source, skills: [...skills.values()], ignored, pending: true };
    throw error;
  }
  return { ...source, skills: [...skills.values()], ignored, head: latest.sha, checkedAt: dateNow(), pending: false };
}

// One small verified repository per topic keeps public, token-free discovery within GitHub's quotas.
export async function discoverSource(channel, current, occupied, fetcher = fetch) {
  const data = await (await request(discoveryUrl(channel.topic), fetcher)).json();
  for (const repo of discoveryCandidates(data.items)) {
    if (repo === current?.repo) return current;
    if (occupied.has(repo)) continue;
    try {
      const stars = data.items.find(item => repositoryName(item.full_name) === repo)?.stargazers_count;
      const source = await syncSource({ repo, ...channel, skills: [],
        ...(Number.isInteger(stars) ? { stars, starsCheckedAt: dateNow() } : {}) }, { discovery: true, fetcher });
      if (source?.skills.length) return source;
    } catch (error) {
      if (![404, 409].includes(error.status)) throw error;
    }
  }
  return current;
}
