import { allowsFocusPath } from './subjects.mjs';

export const sources = [
  { repo: 'anthropics/skills', group: 'Claude', label: 'Anthropic' },
  { repo: 'openai/skills', group: 'Codex', label: 'OpenAI' },
  { repo: 'vercel-labs/agent-skills', group: 'Community', label: 'Vercel' },
  { repo: 'huggingface/skills', group: 'Community', label: 'Hugging Face' },
  { repo: 'cloudflare/skills', group: 'Community', label: 'Cloudflare' },
];

export const topics = [
  { topic: 'claude-skills', group: 'Claude' },
  { topic: 'codex-skills', group: 'Codex' },
  { topic: 'agent-skills', group: 'Community' },
];

export function discoveryUrl(topic, now = Date.now()) {
  const since = new Date(now - 30 * 86400000).toISOString().slice(0, 10);
  const params = new URLSearchParams({
    q: 'topic:' + topic + ' archived:false fork:false stars:>0 size:<8000 created:>=' + since,
    sort: 'updated', order: 'desc', per_page: '6',
  });
  return 'https://api.github.com/search/repositories?' + params;
}

export function discoveryCandidates(items) {
  return items.filter(item => !item.fork && !item.archived && repositoryName(item.full_name))
    .sort((a, b) => b.created_at.localeCompare(a.created_at)).map(item => repositoryName(item.full_name));
}

export function repositoryName(input) {
  const value = String(input).trim()
    .replace(/^https?:\/\/github\.com\//i, '').replace(/\/$/, '').replace(/\.git$/i, '');
  return /^[\w-]+\/[\w.-]+$/.test(value) && !/\/(?:\.|\.\.)$/.test(value)
    ? value.toLowerCase() : null;
}

export function isSkillPath(path, repo) {
  if (typeof path !== 'string' || !/(^|\/)SKILL\.md$/.test(path)) return false;
  if (!allowsFocusPath(repo, path)) return false;
  if (sources.some(source => source.repo === repo) && !path.startsWith('skills/')) return false;
  return !/(^|\/)(?:node_modules|vendor|tests?|__tests__|fixtures|examples?|templates?|references|evals|\.git)(\/|$)/i.test(path);
}

// Read only the two public discovery fields. Skill instructions are never loaded by the UI.
function scalar(header, key) {
  const lines = header.split('\n');
  const start = lines.findIndex(line => line.startsWith(key + ':'));
  if (start < 0) return '';
  const parts = [lines[start].slice(key.length + 1).trim()];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() && !/^\s/.test(line)) break;
    if (line.trim()) parts.push(line.trim());
  }
  let value = parts.join(' ').replace(/^[>|][+-]?\s*/, '').trim();
  if (value.startsWith('"') && value.endsWith('"')) {
    try { value = JSON.parse(value); } catch { value = value.slice(1, -1); }
  } else if (value.startsWith("'") && value.endsWith("'")) {
    value = value.slice(1, -1).replace(/''/g, "'");
  }
  return value.replace(/\s+/g, ' ').trim();
}

export function skillMetadata(markdown) {
  const text = markdown.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const header = text.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/)?.[1];
  if (!header) return null;
  const name = scalar(header, 'name');
  const description = scalar(header, 'description');
  return name && description ? { name: name.slice(0, 180), description: description.slice(0, 5000) } : null;
}

const spellings = new Map(Object.entries({
  ai: 'AI', api: 'API', apis: 'APIs', aspnet: 'ASP.NET', aspnetcore: 'ASP.NET Core',
  ci: 'CI', cli: 'CLI', cpu: 'CPU', css: 'CSS', csv: 'CSV', db: 'DB', devs: 'Devs',
  discord: 'Discord', docx: 'DOCX', d1: 'D1', figma: 'Figma', github: 'GitHub', gh: 'GitHub',
  gitlab: 'GitLab', gpu: 'GPU', html: 'HTML', ios: 'iOS', json: 'JSON', jupyter: 'Jupyter',
  llm: 'LLM', mcp: 'MCP', ml: 'ML', nextjs: 'Next.js', openai: 'OpenAI', pdf: 'PDF',
  pptx: 'PPTX', pr: 'PR', react: 'React', sdk: 'SDK', sql: 'SQL', tdd: 'TDD', ui: 'UI',
  ux: 'UX', vercel: 'Vercel', webgpu: 'WebGPU', winui: 'WinUI', xlsx: 'XLSX', yaml: 'YAML',
  hf: 'HF', huggingface: 'Hugging Face', gradio: 'Gradio', modal: 'Modal', iphone: 'iPhone',
  aws: 'AWS', cf: 'cf', sagemaker: 'SageMaker', iam: 'IAM', dbt: 'dbt', ga4: 'GA4', bi: 'BI',
  bigquery: 'BigQuery', kpi: 'KPI', kpis: 'KPIs', uxui: 'UX/UI', wcag: 'WCAG', a11y: 'A11y', ab: 'A/B',
  on: 'on', and: 'and', to: 'to', for: 'for', with: 'with', in: 'in',
}));

export function skillTitle(name) {
  return name.replace(/\ba[-_]b[-_]test/i, 'A/B-test').replace(/[-_]+/g, ' ').trim().split(/\s+/).map(word =>
    spellings.get(word.toLowerCase()) || word[0]?.toUpperCase() + word.slice(1)
  ).join(' ');
}

export function sourceGroup(repo, path = '') {
  const known = sources.find(source => source.repo === repo);
  if (known) return known.group;
  if (/(^|\/)\.claude\//.test(path)) return 'Claude';
  if (/(^|\/)\.codex\//.test(path)) return 'Codex';
  return 'Community';
}

export function fileUrl(repo, path, ref = 'HEAD') {
  return 'https://github.com/' + repo + '/blob/' + encodeURIComponent(ref) + '/' +
    path.split('/').map(encodeURIComponent).join('/');
}
