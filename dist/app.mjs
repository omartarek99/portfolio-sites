import { topics, repositoryName, skillTitle, sourceGroup, fileUrl } from './catalog.mjs';
import { syncSource, discoverSource, syncInterval, discoveryInterval } from './github.mjs';
import { icon, thumbnail, hydrateIcons, drawRadar } from './visuals.mjs';
import { skillIdentity, classifySkill, subjectLabels } from './subjects.mjs';

const $ = id => document.getElementById(id);
const storage = { catalog: 'skillsignal.catalog.1', saved: 'skillsignal.saved.1' };
const pageSize = 12;
const groupIcons = { Claude: 'claude', Codex: 'terminal', Community: 'community' };
const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const dateLong = date => new Date(date).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
const plain = value => value.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_]{2}|[\x60]/g, '');
const now = () => new Date().toISOString();
let model, entries = [], filtered = [], selected = null, sourceFilter = '', group = 'All', subject = '';
let view = location.hash === '#saved' ? 'saved' : 'explore', limit = pageSize, busy = '', toastTimer;

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}
function lock(key, action) {
  return navigator.locks?.request ? navigator.locks.request(key, action) : action();
}
function readSaved() {
  const data = read(storage.saved);
  return new Map((Array.isArray(data) ? data : []).filter(item => item?.id && repositoryName(item.repo)).map(item =>
    [item.id, { ...item, subject: classifySkill(item.repo, item.path || '', item) }]));
}
let saved = readSaved();

function validModel(value) {
  return value?.version === 1 && Array.isArray(value.sources) && value.sources.every(source =>
    repositoryName(source.repo) && Array.isArray(source.skills));
}
function persist() {
  model.writtenAt = now();
  return write(storage.catalog, model);
}
function adoptLatest() {
  const cached = read(storage.catalog);
  if (validModel(cached) && cached.generatedAt >= model.generatedAt && cached.writtenAt > (model.writtenAt || '')) model = cached;
}
function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2500);
}
function badge(ecosystem) {
  return '<span class="badge ' + ecosystem.toLowerCase() + '">' + icon(groupIcons[ecosystem], 13) + escape(ecosystem) + '</span>';
}
function buildEntries() {
  entries = model.sources.flatMap(source => source.skills.map(skill => {
    const ecosystem = source.group in groupIcons ? source.group : sourceGroup(source.repo, skill.path);
    return { ...skill, id: source.repo + ':' + skill.path, repo: source.repo, title: skillTitle(skill.name),
      stars: source.stars, starsCheckedAt: source.starsCheckedAt, group: ecosystem, subject: classifySkill(source.repo, skill.path, skill), ref: skill.revision || source.head || 'HEAD' };
  }));
}
function dateBrief(value) {
  const t = new Date(value), today = new Date();
  if (t.toDateString() === today.toDateString()) return 'Today';
  today.setDate(today.getDate() - 1);
  if (t.toDateString() === today.toDateString()) return 'Yesterday';
  return t.toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', ...(t.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
  });
}
function checkedAgo(value) {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return minutes + 'm ago';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago';
  return dateBrief(value);
}
function isRecent(date) {
  const age = Date.now() - Date.parse(date);
  return age >= 0 && age < 7 * 86400000;
}
function renderStatus() {
  const sync = busy === 'sync';
  $('refresh').disabled = !!busy;
  $('refresh').classList.toggle('is-syncing', sync);
  $('add-source').disabled = !!busy;
  $('sync-label').textContent = sync ? 'Checking GitHub…' : model.problem ? 'Showing cached feed' : 'Checked ' + checkedAgo(model.lastComplete || model.generatedAt);
  $('sync-label').title = 'Last complete check: ' + new Date(model.lastComplete || model.generatedAt).toLocaleString();
  $('refresh').title = 'Refresh feed · ' + $('sync-label').textContent;
  $('notice').textContent = model.problem || '';
  $('notice').hidden = !model.problem;
}
function card(item) {
  const bookmarked = saved.has(item.id);
  const recent = isRecent(item.publishedAt);
  const id = escape(item.id), title = escape(item.title);
  return '<article class="skill-card"><div class="card-body"><div class="card-top">' +
    thumbnail(item.name) + '<span class="card-tags">' + badge(item.group) + (subjectLabels[item.subject] ?
      '<small>' + escape(subjectLabels[item.subject]) + '</small>' : '') +
    (Number.isInteger(item.stars) ? '<small class="repo-stars" title="' + escape(item.stars.toLocaleString() + ' GitHub repository stars') + '">★ ' +
      escape(new Intl.NumberFormat(undefined, { notation: 'compact' }).format(item.stars)) + '</small>' : '') + '</span>' +
    '<button class="icon-button save-button" type="button" data-save="' + id + '" aria-pressed="' + bookmarked +
    '" aria-label="' + (bookmarked ? 'Unsave ' : 'Save ') + title + '" title="' + (bookmarked ? 'Remove from saved' : 'Save skill') + '">' + icon('bookmark', 17) + '</button></div>' +
    '<h3><button class="card-open" type="button" data-open="' + id + '">' + title + '</button></h3>' +
    '<p class="card-description">' + escape(plain(item.description)) + '</p></div>' +
    '<div class="card-foot"><a class="repo-link" href="https://github.com/' + escape(item.repo) + '" target="_blank" rel="noopener noreferrer" title="' +
    escape(item.repo) + '">' + icon('github', 14) + '<span>' + escape(item.repo) + '</span></a>' +
    '<time class="date' + (recent ? ' recent' : '') + '" datetime="' + escape(item.publishedAt) + '" title="Published ' + escape(dateLong(item.publishedAt)) + '">' +
    (recent ? '' : icon('clock', 13)) + escape(dateBrief(item.publishedAt)) + '</time></div></article>';
}
function emptyState() {
  const noBookmarks = view === 'saved' && !saved.size;
  return '<div class="empty"><span class="dialog-icon">' + icon(noBookmarks ? 'bookmark' : 'search', 23) + '</span>' +
    '<h3>' + (noBookmarks ? 'Your saved skills will appear here' : 'No matching skills') + '</h3><p>' +
    (noBookmarks ? 'Use the bookmark on a skill to keep it in this browser.' : 'Try a different search or clear your filters.') +
    '</p><button class="control" type="button" data-empty>' + (noBookmarks ? 'Explore skills' : 'Clear filters') + '</button></div>';
}
function renderFeed() {
  const words = $('query').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const current = new Map(entries.map(item => [item.id, item]));
  const pool = view === 'saved' ? [...saved.values()].map(item => current.get(item.id) || item) : entries;
  const matching = pool.filter(item => {
    if (group !== 'All' && item.group !== group || sourceFilter && item.repo !== sourceFilter) return false;
    const text = [item.title, item.name, item.description, item.repo, item.group, item.purpose, subjectLabels[item.subject]].join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  });
  const development = subject === 'development';
  $('dev-filter').hidden = !development;
  filtered = matching.filter(item => (!subject || item.subject === subject) &&
    (!development || !$('dev-purpose').value || item.purpose === $('dev-purpose').value));
  const order = $('sort').value;
  filtered.sort((a,b) => (order === 'stars' ? (b.stars ?? -1) - (a.stars ?? -1) : 0) || (order === 'name' ? 0 : (Date.parse(b.publishedAt) - Date.parse(a.publishedAt)) *
    (order === 'oldest' ? -1 : 1)) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  $('skills').innerHTML = filtered.length ? filtered.slice(0, limit).map(card).join('') : emptyState();
  const shown = Math.min(limit, filtered.length);
  $('more-line').hidden = !filtered.length;
  $('shown-count').textContent = 'Showing ' + shown + ' of ' + filtered.length;
  $('more').hidden = shown >= filtered.length;
  $('results-label').textContent = filtered.length + (filtered.length === 1 ? ' skill' : ' skills') + ' found.';
  $('active-source').hidden = !sourceFilter;
  $('active-source').innerHTML = sourceFilter ? '<button class="source-filter" type="button" aria-label="Clear repository filter">' +
    icon('branch', 13) + escape(sourceFilter) + icon('close', 13) + '</button>' : '';
  for (const button of $('filters').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(subject === button.dataset.subject));
    const counter = button.querySelector('.topic-count');
    if (counter) counter.textContent = matching.filter(item => item.subject === button.dataset.subject).length;
  }
  const extraTopics = $('more-categories');
  for (const option of extraTopics.options) {
    if (!option.value) continue;
    const count = matching.filter(item => item.subject === option.value).length;
    option.textContent = subjectLabels[option.value] + ' (' + count + ')';
  }
  extraTopics.value = [...extraTopics.options].some(option => option.value === subject) ? subject : '';
  $('ecosystem').value = group;
  $('saved-count').hidden = !saved.size;
  $('saved-count').textContent = saved.size;
}
function renderSources() {
  if (!model) return;
  $('source-list').innerHTML = model.sources.map(source => {
    const group = source.group || 'Community';
    const kind = source.custom ? 'Your repository' : source.topic ? '#' + source.topic : source.focus ? 'Topic collection' : 'Publisher catalog';
    return '<div class="source-item"><button class="source-pick" type="button" data-source="' + escape(source.repo) +
      '" title="Browse skills from ' + escape(source.repo) + '"><span class="source-avatar ' + escape(group.toLowerCase()) + '">' +
      icon(groupIcons[group] || 'branch', 16) + '</span><span class="source-name"><b>' + escape(source.repo) +
      '</b><small>' + escape(kind) + (source.pending ? ' · Sync pending' : '') + '</small></span><span class="source-count">' + source.skills.length +
      '</span></button><a class="icon-button" aria-label="Open ' + escape(source.repo) + ' on GitHub" href="https://github.com/' + escape(source.repo) +
      '" target="_blank" rel="noopener noreferrer">' + icon('github', 15) + '</a>' +
      (source.custom ? '<button type="button" class="icon-button" data-remove="' + escape(source.repo) + '" aria-label="Stop tracking ' + escape(source.repo) + '">' + icon('trash', 14) + '</button>' : '') + '</div>';
  }).join('');
}
function render() {
  buildEntries();
  drawRadar($('radar'), entries);
  $('total-skills').textContent = entries.length.toLocaleString();
  $('total-repos').textContent = model.sources.length;
  $('week-skills').textContent = '+' + entries.filter(item => isRecent(item.publishedAt)).length;
  renderFeed();
  renderStatus();
  renderSources();
}
function clearFilters() {
  group = 'All'; subject = ''; sourceFilter = ''; limit = pageSize; $('query').value = ''; $('dev-purpose').value = '';
}
function setView(next) {
  if (view !== next) clearFilters();
  view = next;
  $('hero').hidden = view === 'saved';
  $('feed-heading').textContent = view === 'saved' ? 'Saved skills' : 'Skill feed';
  for (const [name, node] of [['explore', $('explore-nav')], ['saved', $('saved-nav')]]) {
    if (view === name) node.setAttribute('aria-current', 'page');
    else node.removeAttribute('aria-current');
  }
  if (model) renderFeed();
}
function goExplore() {
  if (location.hash !== '#explore') history.pushState(null, '', '#explore');
  setView('explore');
}
async function refresh(force = false) {
  if (!model || busy || (!force && document.hidden)) return;
  const due = () => force || !model.lastAttempt || Date.now() - Date.parse(model.lastAttempt) >= syncInterval;
  if (!due()) { renderStatus(); return; }
  if (model.retryAt > Date.now()) { if (force) toast('GitHub requests resume at ' + new Date(model.retryAt).toLocaleTimeString() + '.'); return; }
  busy = 'sync'; renderStatus();
  try {
    await lock(storage.catalog, async () => {
      adoptLatest();
      if (!due() || model.retryAt > Date.now()) return;
      const oldIds = new Set(model.sources.flatMap(s => s.skills.map(k => s.repo + ':' + k.path)));
      model.lastAttempt = now();
      const errors = [];
      let stop = false;
      const failed = error => {
        errors.push(error.message || 'GitHub could not finish the check.');
        if (error.retryAt) model.retryAt = error.retryAt;
        if (error.retryAt || !error.status || error.status >= 500) stop = true;
      };
      for (let i = 0; i < model.sources.length; i++) {
        try {
          const source = model.sources[i];
          const existingNames = source.focus ? new Set(model.sources.flatMap(s => s.skills.map(k => skillIdentity(k.name)))) : undefined;
          model.sources[i] = await syncSource(source, { existingNames });
        }
        catch (error) {
          if (error.partial) model.sources[i] = error.partial;
          failed(error);
          if (stop) break;
        }
      }
      if (!stop && Date.now() - Date.parse(model.discoveredAt || model.generatedAt) >= discoveryInterval) {
        let discovered = true;
        for (const channel of topics) {
          const old = model.sources.find(source => source.topic === channel.topic);
          try {
            const occupied = new Set(model.sources.filter(source => source !== old).map(source => source.repo));
            const next = await discoverSource(channel, old, occupied);
            if (next && next !== old) {
              if (old) model.sources[model.sources.indexOf(old)] = next;
              else model.sources.push(next);
            }
          } catch (error) {
            discovered = false; failed(error);
            if (stop) break;
          }
        }
        if (discovered) model.discoveredAt = now();
      }
      if (errors.length) {
        model.problem = errors[0] + ' Showing the most recent available feed.';
      } else {
        model.problem = ''; model.retryAt = 0; model.lastComplete = now();
        const added = model.sources.flatMap(s => s.skills.filter(k => !oldIds.has(s.repo + ':' + k.path))).length;
        if (force || added) toast(added ? added + (added === 1 ? ' new skill' : ' new skills') + ' in the feed.' : 'The feed is up to date.');
      }
      persist();
    });
  } finally { busy = ''; render(); }
}
function showSources() {
  $('source-feedback').hidden = true;
  renderSources(); $('sources-dialog').showModal();
}
function feedback(message) {
  $('source-feedback').hidden = false;
  $('source-feedback').textContent = message;
}
async function addSource(event) {
  event.preventDefault();
  if (busy || !model) return;
  const repo = repositoryName($('repo-input').value);
  if (!repo) { feedback('Enter a public GitHub repository as owner/repository or paste its GitHub URL.'); return; }
  busy = 'add'; renderStatus(); feedback('Checking ' + repo + ' for skills…');
  try {
    await lock(storage.catalog, async () => {
      adoptLatest();
      if (model.sources.some(source => source.repo === repo)) { feedback('This repository is already in your feed.'); return; }
      if (model.retryAt > Date.now()) { feedback('GitHub requests resume at ' + new Date(model.retryAt).toLocaleTimeString() + '.'); return; }
      try {
        const next = await syncSource({ repo, custom: true, skills: [] });
        if (!next.skills.length) { feedback('This repository contains no supported SKILL.md files with a name and description.'); return; }
        model.sources.push(next);
        const stored = persist();
        $('repo-input').value = '';
        feedback('Tracking ' + repo + ' with ' + next.skills.length + (next.skills.length === 1 ? ' skill.' : ' skills.') +
          (stored ? '' : ' Browser storage is unavailable, so this source lasts for this visit.'));
      } catch (error) {
        if (error.partial?.skills.length) model.sources.push(error.partial);
        if (error.retryAt) model.retryAt = error.retryAt;
        persist();
        feedback(error.message + (error.partial?.skills.length ? ' The remaining files will be checked on the next refresh.' : ''));
      }
    });
  } finally { busy = ''; render(); }
}
async function removeSource(repo) {
  if (busy) { feedback('Wait for the current GitHub check to finish.'); return; }
  await lock(storage.catalog, () => {
    adoptLatest();
    model.sources = model.sources.filter(source => !(source.repo === repo && source.custom));
    if (sourceFilter === repo) sourceFilter = '';
    persist(); render(); feedback('Stopped tracking ' + repo + '.');
  });
}
function detailView(item) {
  const isSaved = saved.has(item.id), title = escape(item.title);
  $('detail').innerHTML = '<div class="dialog-top detail-top">' + thumbnail(item.name) + badge(item.group) +
    '<button class="icon-button close" type="button" aria-label="Close skill details">' + icon('close') + '</button></div><h2 id="detail-title">' + title +
    '</h2><p class="detail-description">' + escape(plain(item.description)) + '</p><dl class="detail-meta"><div><dt>Repository</dt><dd class="mono"><a href="https://github.com/' +
    escape(item.repo) + '" target="_blank" rel="noopener noreferrer">' + escape(item.repo) + '</a></dd></div><div><dt>Published</dt><dd>' +
    escape(dateLong(item.publishedAt)) + '</dd></div>' + (subjectLabels[item.subject] ? '<div><dt>Topic</dt><dd>' +
    escape(subjectLabels[item.subject]) + '</dd></div>' : '') +
    (item.purpose ? '<div><dt>Development focus</dt><dd>' + escape(item.purpose) + '</dd></div>' : '') +
    (Number.isInteger(item.stars) ? '<div><dt>Repository stars</dt><dd>' + escape(item.stars.toLocaleString()) +
      (item.starsCheckedAt ? ' · ' + escape(dateLong(item.starsCheckedAt)) : '') + '</dd></div>' : '') + '<div><dt>Skill file</dt><dd class="mono">' + escape(item.path) +
    '</dd></div><div><dt>First commit</dt><dd class="mono"><a href="https://github.com/' + escape(item.repo) + '/commit/' + encodeURIComponent(item.commit) +
    '" target="_blank" rel="noopener noreferrer">' + escape(item.commit.slice(0, 8)) + '</a></dd></div></dl><div class="detail-actions"><a class="primary" href="' +
    escape(fileUrl(item.repo, item.path, item.ref)) + '" target="_blank" rel="noopener noreferrer">' + icon('github') +
    'View on GitHub</a><button type="button" class="control" data-detail-save aria-pressed="' + isSaved + '">' +
    icon(isSaved ? 'check' : 'bookmark') + (isSaved ? 'Saved' : 'Save skill') + '</button></div>';
}
function findItem(id) { return entries.find(item => item.id === id) || saved.get(id); }
function openDetail(id) {
  const item = findItem(id);
  if (!item) return;
  selected = item; detailView(item); $('skill-dialog').showModal();
}
async function toggleSaved(id, inDialog) {
  const item = findItem(id);
  if (!item) return;
  await lock(storage.saved, () => {
    if (read(storage.saved) !== null) saved = readSaved();
    const remove = saved.has(id);
    if (remove) saved.delete(id); else saved.set(id, item);
    const stored = write(storage.saved, [...saved.values()]);
    renderFeed();
    if (inDialog) {
      detailView(item); $('detail').querySelector('[data-detail-save]').focus({ preventScroll: true });
    } else {
      const next = $('skills').querySelector('[data-save="' + CSS.escape(id) + '"]') || $('skills').querySelector('button');
      next?.focus({ preventScroll: true });
    }
    toast(stored ? (remove ? 'Removed from saved skills.' : 'Skill saved.') : 'Browser storage is unavailable. Bookmarks last for this visit.');
  });
}

function bindEvents() {
  window.addEventListener('hashchange', () => setView(location.hash === '#saved' ? 'saved' : 'explore'));
  $('query').addEventListener('input', () => { limit = pageSize; renderFeed(); });
  $('sort').addEventListener('change', () => { limit = pageSize; renderFeed(); });
  $('dev-purpose').addEventListener('change', () => { limit = pageSize; renderFeed(); });
  $('ecosystem').addEventListener('change', () => { group = $('ecosystem').value; limit = pageSize; renderFeed(); });
  $('more-categories').addEventListener('change', event => {
    subject = event.target.value;
    $('dev-purpose').value = '';
    limit = pageSize;
    renderFeed();
  });
  $('filters').addEventListener('click', event => {
    const button = event.target.closest('[data-subject]');
    if (button) { subject = button.dataset.subject; $('dev-purpose').value = ''; limit = pageSize; renderFeed(); }
  });
  $('active-source').addEventListener('click', () => { sourceFilter = ''; limit = pageSize; renderFeed(); });
  $('more').addEventListener('click', () => {
    const firstNew = filtered[limit]?.id;
    limit += pageSize; renderFeed();
    if (firstNew) $('skills').querySelector('[data-open="' + CSS.escape(firstNew) + '"]')?.focus({ preventScroll: true });
  });
  $('skills').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-empty')) { if (view === 'saved' && !saved.size) goExplore(); clearFilters(); renderFeed(); }
    if (button.dataset.open) openDetail(button.dataset.open);
    if (button.dataset.save) toggleSaved(button.dataset.save, false);
  });
  $('sources-open').addEventListener('click', showSources);
  $('about-feed').addEventListener('click', showSources);
  $('refresh').addEventListener('click', () => refresh(true));
  $('source-form').addEventListener('submit', addSource);
  $('source-list').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button?.dataset.remove) { removeSource(button.dataset.remove); return; }
    if (!button?.dataset.source) return;
    $('sources-dialog').close(); goExplore(); clearFilters(); sourceFilter = button.dataset.source; renderFeed();
    $('catalog').focus({ preventScroll: true }); $('catalog').scrollIntoView({ block: 'start' });
  });
  $('detail').addEventListener('click', event => {
    if (event.target.closest('[data-detail-save]') && selected) toggleSaved(selected.id, true);
  });
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('click', event => {
      if (event.target === dialog || event.target.closest('.close')) dialog.close();
    });
  }
  $('skill-dialog').addEventListener('close', () => {
    if (selected) $('skills').querySelector('[data-open="' + CSS.escape(selected.id) + '"]')?.focus({ preventScroll: true });
    selected = null;
  });
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !document.querySelector('dialog[open]') &&
        !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)) {
      event.preventDefault(); $('query').focus();
    }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  window.addEventListener('online', () => { if (model?.problem && !document.hidden) refresh(true); });
  window.addEventListener('storage', event => {
    if (event.key === storage.saved) { saved = readSaved(); renderFeed(); if (selected) detailView(selected); }
    if (event.key === storage.catalog && !busy && model) { adoptLatest(); render(); }
  });
}

async function start() {
  hydrateIcons();
  const cached = read(storage.catalog);
  let seed;
  try {
    const response = await fetch('./catalog.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error();
    seed = await response.json();
    if (!validModel(seed)) throw new Error();
  } catch {
    if (!validModel(cached)) {
      $('skills').innerHTML = '<div class="empty"><h3>The feed could not load</h3><p>Reconnect and reload to get the catalog.</p><button type="button" class="control" id="reload">Reload feed</button></div>';
      $('reload').addEventListener('click', () => location.reload());
      $('sync-label').textContent = 'Feed unavailable'; return;
    }
  }
  if (validModel(cached) && (!seed || cached.generatedAt >= seed.generatedAt)) model = cached;
  else {
    model = { ...seed, lastComplete: seed.lastComplete || seed.generatedAt, discoveredAt: seed.discoveredAt || seed.generatedAt };
    if (validModel(cached)) {
      const names = new Set(model.sources.map(source => source.repo));
      model.sources.push(...cached.sources.filter(source => source.custom && !names.has(source.repo)));
    }
    persist();
  }
  bindEvents(); setView(view); render(); refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, 60000);
}
start();
