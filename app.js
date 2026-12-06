(() => {
  'use strict';

  const byId = (id) => document.getElementById(id);
  const root = document.documentElement;
  const themeToggle = byId('theme-toggle');
  const filters = byId('filters');
  const search = byId('search');
  const grid = byId('site-grid');
  const emptyState = byId('empty-state');

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function httpsUrl(value) {
    if (!value) return null;
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && !url.username && !url.password) return url;
    } catch {}
    return null;
  }

  function updateThemeButton() {
    const nextTheme = root.dataset.theme === 'dark' ? '浅色' : '深色';
    byId('theme-label').textContent = nextTheme;
    themeToggle.setAttribute('aria-label', `切换到${nextTheme}模式`);
  }

  updateThemeButton();
  themeToggle.hidden = false;
  themeToggle.addEventListener('click', () => {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = theme;
    try { localStorage.setItem('portal-theme', theme); } catch {}
    updateThemeButton();
  });

  function isSiteList(sites) {
    return Array.isArray(sites) && sites.every((site) =>
      site && typeof site.name === 'string' && typeof site.category === 'string' &&
      (site.status === 'live' || site.status === 'planned'));
  }

  async function loadSites() {
    if (location.protocol !== 'file:') {
      try {
        const response = await fetch('./data/sites.json');
        if (response.ok) {
          const sites = await response.json();
          if (isSiteList(sites)) return sites;
        }
      } catch {}
    }
    return isSiteList(window.PORTAL_SITES) ? window.PORTAL_SITES : null;
  }

  async function probeHealth(url, label) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        credentials: 'omit',
        signal: controller.signal,
      });
      if (response.ok) {
        label.dataset.online = 'true';
        label.textContent = '服务在线';
        return;
      }
    } catch {
      // 跨域限制和网络错误都只表示本次探测无法确认。
    } finally {
      clearTimeout(timeout);
    }
    label.textContent = '连通性待确认';
  }

  function copyWithSelection(text) {
    const active = document.activeElement;
    const input = element('textarea', 'clipboard-input');
    input.value = text;
    input.readOnly = true;
    document.body.append(input);
    input.select();
    input.setSelectionRange(0, text.length);
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      input.remove();
      active?.focus();
    }
  }

  async function copyAddress(url, button) {
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch {}
    }
    if (!copied && !copyWithSelection(url)) {
      window.prompt('复制站点网址', url);
      return;
    }
    byId('feedback').textContent = '站点网址已复制';
    button.textContent = '已复制';
    clearTimeout(button.resetLabel);
    button.resetLabel = setTimeout(() => { button.textContent = '复制网址'; }, 1800);
  }

  function addSiteFooter(card, site, url) {
    const footer = element('div', 'card-footer');
    const address = element('div', 'card-address');
    address.append(element('span', 'card-domain', site.domainLabel || url.hostname));
    if (site.updatedAt) {
      address.append(element('span', '', `更新于 ${site.updatedAt}`));
    }

    const actions = element('div', 'card-actions');
    const primary = element('a', 'card-action card-action--primary', site.actionLabel || '进入站点 →');
    primary.href = url.href;
    actions.append(primary);

    const backupUrl = httpsUrl(site.backupUrl);
    if (backupUrl) {
      const backup = element('a', 'card-action card-action--backup', '备用入口');
      backup.href = backupUrl.href;
      actions.append(backup);
    }
    const copy = element('button', 'card-action', '复制网址');
    copy.type = 'button';
    copy.addEventListener('click', () => copyAddress(url.href, copy));
    actions.append(copy);
    footer.append(address, actions);
    card.append(footer);
  }

  function buildCard(site) {
    const live = site.status === 'live';
    const card = element('article', `card card--${site.status}`);
    if (live && site.featured) card.classList.add('card--featured');
    if (/^#[0-9a-f]{6}$/i.test(site.accent)) card.style.setProperty('--site-accent', site.accent);

    const header = element('div', 'card-head');
    const category = element('span', 'card-category', site.category);
    const status = element('span', 'card-status', live ? '已上线' : '待接入');
    const meta = element('div', 'card-meta');
    meta.append(category);
    if (live) meta.append(status);
    header.append(meta);
    if (!live) header.append(status);

    const healthUrl = live ? httpsUrl(site.healthUrl) : null;
    if (healthUrl) {
      const label = element('span', 'health', '正在检测');
      header.append(label);
      probeHealth(healthUrl, label);
    }

    card.append(header, element('h2', 'card-title', site.name));
    if (site.subtitle) card.append(element('p', 'card-subtitle', site.subtitle));
    if (site.description) card.append(element('p', 'card-description', site.description));
    if (site.highlights?.length && Array.isArray(site.highlights)) {
      const highlights = element('ul', 'highlights');
      for (const text of site.highlights) highlights.append(element('li', '', text));
      card.append(highlights);
    }

    const url = live ? httpsUrl(site.url) : null;
    if (url) addSiteFooter(card, site, url);
    return card;
  }

  function matchesText(site) {
    const fields = [site.name, site.subtitle, site.category, site.domainLabel, site.url,
      site.backupUrl, site.description, ...(Array.isArray(site.highlights) ? site.highlights : [])];
    return fields.filter(Boolean).map((field) => String(field).toLowerCase().replace(/\s+/g, '')).join('\n');
  }

  async function initializeDirectory() {
    const sites = await loadSites();
    if (!sites) {
      emptyState.textContent = '暂时无法加载站点目录，请刷新后重试。';
      emptyState.hidden = false;
      return;
    }

    const categories = [...new Set(sites.map((site) => site.category))];
    byId('live-count').textContent = sites.filter((site) => site.status === 'live').length;
    byId('category-count').textContent = categories.length;

    const priority = (site) => site.status === 'live' ? (site.featured ? 0 : 1) : 2;
    const cards = sites.slice().sort((a, b) => priority(a) - priority(b)).map((site) => ({
      category: site.category,
      searchableText: matchesText(site),
      node: buildCard(site),
    }));
    for (const card of cards) grid.append(card.node);

    let selectedCategory = null;
    function filterSites() {
      const terms = search.value.trim().toLowerCase().split(/\s+/);
      let visible = 0;
      for (const card of cards) {
        const inCategory = selectedCategory === null || card.category === selectedCategory;
        card.node.hidden = !inCategory || !terms.every((term) => card.searchableText.includes(term));
        if (!card.node.hidden) visible += 1;
      }
      emptyState.textContent = sites.length ? '没有找到匹配的站点。' : '暂无收录站点。';
      emptyState.hidden = visible > 0;
    }

    for (const category of [null, ...categories]) {
      const button = element('button', 'filter', category ?? '全部');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(category === null));
      button.addEventListener('click', () => {
        selectedCategory = category;
        for (const filter of filters.children) filter.setAttribute('aria-pressed', String(filter === button));
        filterSites();
      });
      filters.append(button);
    }

    byId('toolbar').hidden = false;
    search.addEventListener('input', filterSites);
    document.addEventListener('keydown', (event) => {
      if (event.key !== '/' || event.defaultPrevented || event.isComposing ||
          event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.target.closest?.('input, textarea, select') || event.target.isContentEditable) return;
      event.preventDefault();
      search.focus();
    });
    filterSites();
  }

  initializeDirectory();
})();
