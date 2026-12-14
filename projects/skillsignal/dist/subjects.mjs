export const subjectLabels = {
  video: 'Video editing', analytics: 'Data analytics', frontend: 'Frontend design', development: 'Software development',
  ai: 'AI & agents', infrastructure: 'Cloud & infrastructure', creative: 'Creative media',
  business: 'Business & marketing', research: 'Research & learning', integrations: 'Integrations',
  productivity: 'Productivity & operations',
};

const normalize = value => value.toLowerCase().replace(/[-_./]+/g, ' ');
const analytics = /\b(?:analytics|analytical|data analys\w*|data scien\w*|data engineer\w*|data explor\w*|exploratory data|data model\w*|data visuali\w*|data quality|data lineage|data clean\w*|data pipeline\w*|data warehous\w*|data mining|data wrangl\w*|data storytelling|data transformation|business intelligence|statistic\w*|hypothesis test\w*|regression analysis|causal inference|cohort\w*|a b test\w*|ab test\w*|forecast\w*|funnel analysis|retention analysis|revenue analysis|trend analysis|audience analysis|market siz\w*|experiment analysis|attribution model\w*|kpis?|dashboard\w*|sklearn|scikit learn|pandas|polars|numpy|scipy|matplotlib|ggplot\w*|plotly|seaborn|duckdb|snowflake|bigquery|clickhouse|looker|tableau|power bi|powerbi|dbt|dataform|lakehouse|lakeflow|medallion architecture|metric views?|sql quer\w*|sql optim\w*|spreadsheet\w*|pivot table\w*|excel analysis|xlsx|etl|geospatial analysis)\b/;
const frontend = /\b(?:frontend|front end|ui|ux|web design|website design|web apps?|web interface\w*|web components?|web typography|web animation\w*|landing pages?|accessibility|a11y|wcag|responsive (?:design|layout)|css\w*|tailwind\w*|sass|typography|design systems?|design tokens?|component librar\w*|color palettes?|interaction design|microinteraction\w*|micro interaction\w*|motion design|motion graphics|gsap|webgl\w*|threejs|three js|figma|framer|storybook|shadcn|wirefram\w*|react|nextjs|next js|nuxt\w*|svelte\w*|vue\w*|angular|remotion)\b/;
const normalizedSubject = text => analytics.test(text) ? 'analytics' : frontend.test(text) ? 'frontend' : '';

// Each collection uses its canonical manifest tree. Several also publish identical plugin bundles.
export const focusSources = [
  { repo: 'anthropics/knowledge-work-plugins', group: 'Claude', paths: /^(data|design)\/skills\/[^/]+\/SKILL\.md$/ },
  { repo: 'openai/plugins', group: 'Codex', paths: /^plugins\/(?:data-analytics|figma|looker|amplitude|mixpanel|tableau|webflow)\/skills\/[^/]+\/SKILL\.md$/ },
  { repo: 'dbt-labs/dbt-agent-skills', paths: /^skills\/.*\/SKILL\.md$/ },
  { repo: 'databricks/databricks-agent-skills', paths: /^skills\/[^/]+\/SKILL\.md$/ },
  { repo: 'google/skills', paths: /^skills\/.+\/SKILL\.md$/ },
  { repo: 'paskevich/analytics-skills', paths: /^0[1-6]-[^/]+\/[^/]+\/SKILL\.md$/ },
  { repo: 'itsual/agent-skills-collection', paths: /^skills\/(?:data-analytics|design|ui-ux|web-development|software-engineering|product-management)\/[^/]+\/SKILL\.md$/ },
  { repo: 'owl-listener/designer-skills', paths: /^(?:design-research|design-systems|interaction-design|prototyping-testing|ui-design|visual-critique|ux-strategy)\/skills\/[^/]+\/SKILL\.md$/ },
  { repo: 'hidekatsu-izuno/design-system-skills', paths: /^skills\/[^/]+\/SKILL\.md$/ },
  { repo: 'sickn33/antigravity-awesome-skills', paths: /^skills\/[^/]+\/SKILL\.md$/ },
];
const focusByRepo = new Map(focusSources.map(source => [source.repo, source]));
export function subjectFor(repo, path, skill = {}) {
  if (/(?:^|\/)(?:hunt-nextjs|google-cloud-global-frontend-configuration|google-cloud-solution-n-tier-serverless-web-app|figma-use-slides|ui-skills-root)\/SKILL\.md$/.test(path)) return '';
  if (repo === 'anthropics/knowledge-work-plugins') return path.startsWith('data/') ? 'analytics' : 'frontend';
  if (repo === 'openai/plugins') return /^plugins\/(figma|webflow)\//.test(path) ? 'frontend' : 'analytics';
  if (['paskevich/analytics-skills','dbt-labs/dbt-agent-skills'].includes(repo)) return 'analytics';
  if (['owl-listener/designer-skills','hidekatsu-izuno/design-system-skills'].includes(repo)) return 'frontend';
  if (path.startsWith('skills/data-analytics/')) return 'analytics';
  if (repo === 'databricks/databricks-agent-skills') {
    if (path.includes('/databricks-app-design/')) return 'frontend';
    if (/(dashboards|sql|pipelines|notebooks|mlflow-evaluation|genie|synthetic-data|data-quality|forecast|metric|unity-catalog|lakebase|spark|delta|data-engineering)/.test(path)) return 'analytics';
    return '';
  }
  const nameAndPath = normalize(path.replace(/SKILL\.md$/, '') + ' ' + (skill.name || ''));
  if (/\b(?:injection|pentest|exploit|payload|red team|vulnerabilit\w*|malware|offensive)\b/.test(nameAndPath)) return '';
  const fromName = normalizedSubject(nameAndPath);
  if (fromName || focusByRepo.has(repo)) return fromName;
  return normalizedSubject(normalize((skill.description || '').split(/[.!?]\s/)[0].slice(0,180)));
}

export function allowsFocusPath(repo, path) {
  const source = focusByRepo.get(repo);
  return !source || source.paths.test(path) && Boolean(subjectFor(repo, path));
}

export function skillIdentity(name) {
  return name.normalize('NFKC').toLowerCase().trim().replace(/[\s_]+/g, '-').replace(/-skill$/, '');
}

// Prefer the author's skill name and directory over incidental examples in a description.
const categories = [
  ['integrations', /\b(?:mcp|power apps|flowstudio|d365|shopify|integration\w*|connector\w*|webhooks?|linear|zapier|slack|gmail|jira|notion|calendar|asana|hubspot|salesforce|airtable|mcp builder)\b/],
  ['creative', /\b(?:blender|shaders?|gdscript art|imagegen|image generat\w*|image edit\w*|illustrat\w*|algorithmic art|canvas design|animation|gif|photo\w*|audio|music|video|creative|poster|logo|storyboard|theme factory|transcrib\w*|hatch pet)\b/],
  ['research', /\b(?:research|investigat\w*|literature|papers?|academic|scientific|scholar\w*|bibliograph\w*|citation\w*|education|learning materials|lesson|teach\w*|academy|tutor\w*)\b/],
  ['business', /\b(?:billing|customer inquiry|rfq|prospecting|cold email|marketing|campaign\w*|sales|branding|brand|competitor\w*|copywriting|seo|advertis\w*|pricing|recruit\w*|finance|financial|product management|customer success|customer discover\w*|customer support|pitch deck|negotiat\w*)\b/],
  ['infrastructure', /\b(?:gitops|on call|network|sre|infrastructure|k8s|monitoring|cloudwatch|cloud|cloudflare|deploy\w*|devops|docker|containers?|kubernetes|aws|gcp|azure|terraform|infrastructure|observability|sentry|workers|wrangler|networking|serverless|hosting|durable objects)\b/],
  ['ai', /\b(?:llms?|ml|mle|fine ?tuning|token budget|context optimiz\w*|context compress\w*|agents?|agentic|claude|codex|openai|huggingface|llm\w*|model training|model inference|fine tun\w*|prompt\w*|embeddings?|transformers?|langchain|rag|skill (?:creator|installer)|plugin creator|machine learning|neural|gradio|trl training)\b/],
  ['development', /\b(?:bugs?|codebase|openapi|java|dotnet|gitmoji|patterns?|gdscript|godot|unity|mysql|redis|mybatis|pester|qdrant|compiler|migration|migrate|debugging|threat model|data breach|testcontainers|development|changelog|architecture|architect|commit|pipeline|software|code\w*|programming|api|sdk|framework\w*|developer\w*|backend|database|debug\w*|tests?|testing|webapp|ci|git|github|refactor\w*|profil\w*|security|audit\w*|typescript|javascript|python|rust|golang|php|swift|android|ios|iphone|winui|aspnet|linux|shell|cli|plugin|snippet\w*|pull request|terminal|build tool)\b/],
  ['productivity', /\b(?:document\w*|docx|pdf|pptx|presentation\w*|report\w*|tasks?|workflow\w*|organize|planning|goal|productivity|writing|comms|meeting\w*|office|communication\w*|screenshot)\b/],
];

export function classifySkill(repo, path, skill = {}) {
  if (Object.hasOwn(subjectLabels, skill.subject)) return skill.subject;
  const plugin = path.match(/^plugins\/([^/]+)\/skills\//)?.[1];
  if (repo === 'coreyhaines31/marketingskills') {
    const specialty = normalizedSubject(normalize(skill.name || ''));
    return specialty || 'business';
  }
  if (repo === 'wshobson/agents') {
    const domains = {
      'content-marketing': 'business', 'hr-legal-compliance': 'business', 'payment-processing': 'business',
      'startup-business-analyst': 'business', 'brand-landingpage': 'frontend', 'ui-design': 'frontend',
      'frontend-mobile-development': 'frontend', 'accessibility-compliance': 'frontend', 'data-engineering': 'analytics',
      'quantitative-trading': 'analytics', 'documentation-generation': 'productivity', 'documentation-standards': 'productivity',
      'pptx-deck-creation': 'productivity', 'file-conversion': 'productivity', 'llm-finetuning': 'ai',
      'llm-application-dev': 'ai', 'skill-forge-essentials': 'ai', 'machine-learning-ops': 'ai', 'agent-teams': 'ai',
      'review-agent-governance': 'ai', 'cicd-automation': 'infrastructure', 'kubernetes-operations': 'infrastructure',
      'incident-response': 'infrastructure', 'cloud-infrastructure': 'infrastructure', 'observability-monitoring': 'infrastructure',
    };
    if (plugin) return domains[plugin] || 'development';
  }
  const title = normalize(skill.name || '');
  const directory = normalize(path.replace(/(?:^|\/)SKILL\.md$/, '').replace(/(?:^|\/)(?:plugins|skills)(?=\/|$)/g, ' '));
  const description = normalize((skill.description || '').split(/[.!?]\s/)[0]);
  for (const text of [title, directory, description]) {
    const focused = normalizedSubject(text);
    if (focused) return focused;
    const match = categories.find(([, pattern]) => pattern.test(text));
    if (match) return match[0];
  }
  if (repo === 'huggingface/skills') return 'ai';
  if (repo === 'cloudflare/skills') return 'infrastructure';
  return 'productivity';
}
