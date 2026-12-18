(() => {
  const UI_TEXT = {
    en: {
      copy: 'Copy',
      copied: 'Copied',
      searchEmpty: 'No matching documentation sections found.',
      docTitle: 'Teskur Documentation — Guide & CLI Reference',
    },
    id: {
      copy: 'Salin',
      copied: 'Tersalin',
      searchEmpty: 'Bagian dokumentasi tidak ditemukan.',
      docTitle: 'Dokumentasi Teskur — Panduan & Referensi CLI',
    },
  };

  const body = document.body;
  const sidebar = document.getElementById('sidebar');
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const sidebarFilter = document.getElementById('sidebarFilter');
  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const tocList = document.getElementById('tocList');
  const searchModal = document.getElementById('searchModal');
  const openSearchBtn = document.getElementById('openSearchBtn');
  const searchInput = document.getElementById('searchInput');
  const searchResults = document.getElementById('searchResults');
  const langButtons = Array.from(document.querySelectorAll('[data-set-lang]'));
  const navLinks = Array.from(document.querySelectorAll('.nav-link'));
  const sections = Array.from(document.querySelectorAll('.doc-section'));

  let activeLang = 'en';
  let searchSelectedIndex = 0;
  let currentSearchMatches = [];

  function getHeadingTitle(section, lang) {
    const h2 = section.querySelector('h2');
    if (!h2) return section.id;
    const localized = h2.querySelector(`.lang-${lang}`);
    return (localized ? localized.textContent : h2.textContent || section.id).trim();
  }

  function getSectionSnippet(section, lang) {
    const paras = Array.from(section.querySelectorAll('p'));
    for (const p of paras) {
      const span = p.querySelector(`.lang-${lang}`);
      const text = (span ? span.textContent : p.textContent || '').trim().replace(/\s+/g, ' ');
      if (text) return text.slice(0, 115) + (text.length > 115 ? '…' : '');
    }
    return '';
  }

  function applyTheme(dark) {
    document.documentElement.classList.toggle('dark', dark);
    if (themeToggleBtn) {
      themeToggleBtn.textContent = dark ? '☀' : '☾';
      themeToggleBtn.setAttribute('aria-pressed', String(dark));
    }
    localStorage.setItem('teskur-docs-theme', dark ? 'dark' : 'light');
  }

  function renderToc() {
    if (!tocList) return;
    tocList.innerHTML = '';
    for (const section of sections) {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.className = 'toc-link';
      link.href = `#${section.id}`;
      link.dataset.target = section.id;
      link.textContent = getHeadingTitle(section, activeLang);
      li.appendChild(link);
      tocList.appendChild(li);
    }
  }

  function setLanguage(lang) {
    activeLang = lang === 'id' ? 'id' : 'en';
    body.dataset.lang = activeLang;
    document.documentElement.lang = activeLang;
    document.title = UI_TEXT[activeLang].docTitle;
    localStorage.setItem('teskur-docs-lang', activeLang);

    for (const btn of langButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.setLang === activeLang));
    }

    for (const input of document.querySelectorAll('[data-placeholder-en]')) {
      const nextPlaceholder = input.getAttribute(`data-placeholder-${activeLang}`);
      if (nextPlaceholder) input.setAttribute('placeholder', nextPlaceholder);
    }

    for (const copyBtn of document.querySelectorAll('.copy-btn')) {
      if (!copyBtn.classList.contains('copied')) {
        copyBtn.textContent = UI_TEXT[activeLang].copy;
      }
    }

    renderToc();
    filterSidebar(sidebarFilter ? sidebarFilter.value : '');
    if (searchModal && !searchModal.hidden) {
      renderSearchResults(searchInput ? searchInput.value : '');
    }
  }

  function setActiveSection(id) {
    for (const link of navLinks) {
      link.classList.toggle('active', link.getAttribute('href') === `#${id}`);
    }
    for (const tocLink of document.querySelectorAll('.toc-link')) {
      tocLink.classList.toggle('active', tocLink.dataset.target === id);
    }
  }

  function filterSidebar(query) {
    const q = (query || '').trim().toLowerCase();
    for (const group of document.querySelectorAll('.nav-group')) {
      let visibleCount = 0;
      for (const link of group.querySelectorAll('.nav-link')) {
        const text = (link.textContent || '').toLowerCase();
        const show = !q || text.includes(q);
        link.style.display = show ? '' : 'none';
        if (show) visibleCount++;
      }
      group.style.display = visibleCount > 0 ? '' : 'none';
    }
  }

  function buildSearchIndex() {
    return sections.map((sec) => {
      const title = getHeadingTitle(sec, activeLang);
      const snippet = getSectionSnippet(sec, activeLang);
      const fullText = (sec.textContent || '').toLowerCase().replace(/\s+/g, ' ');
      return { id: sec.id, title, snippet, fullText };
    });
  }

  function renderSearchResults(query) {
    if (!searchResults) return;
    const q = (query || '').trim().toLowerCase();
    const index = buildSearchIndex();
    currentSearchMatches = q
      ? index.filter((item) => item.title.toLowerCase().includes(q) || item.fullText.includes(q))
      : index;

    if (searchSelectedIndex >= currentSearchMatches.length) {
      searchSelectedIndex = 0;
    }

    searchResults.innerHTML = '';
    if (currentSearchMatches.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'search-empty';
      empty.textContent = UI_TEXT[activeLang].searchEmpty;
      searchResults.appendChild(empty);
      return;
    }

    currentSearchMatches.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `search-item${idx === searchSelectedIndex ? ' selected' : ''}`;
      btn.innerHTML = '';

      const titleEl = document.createElement('span');
      titleEl.className = 'search-item-title';
      titleEl.textContent = item.title;

      const snipEl = document.createElement('span');
      snipEl.className = 'search-item-snippet';
      snipEl.textContent = item.snippet;

      btn.appendChild(titleEl);
      if (item.snippet) btn.appendChild(snipEl);

      btn.addEventListener('click', () => {
        closeSearch();
        const target = document.getElementById(item.id);
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        history.replaceState(null, '', `#${item.id}`);
        setActiveSection(item.id);
      });
      searchResults.appendChild(btn);
    });
  }

  function openSearch() {
    if (!searchModal || !searchInput) return;
    searchModal.hidden = false;
    searchSelectedIndex = 0;
    searchInput.value = '';
    renderSearchResults('');
    setTimeout(() => searchInput.focus(), 10);
  }

  function closeSearch() {
    if (!searchModal) return;
    searchModal.hidden = true;
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }

  // Wire theme
  const savedTheme = localStorage.getItem('teskur-docs-theme');
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(savedTheme ? savedTheme === 'dark' : prefersDark);

  themeToggleBtn?.addEventListener('click', () => {
    applyTheme(!document.documentElement.classList.contains('dark'));
  });

  // Wire language switcher
  for (const btn of langButtons) {
    btn.addEventListener('click', () => setLanguage(btn.dataset.setLang || 'en'));
  }

  // Wire mobile menu
  mobileMenuBtn?.addEventListener('click', () => {
    sidebar?.classList.toggle('open');
  });

  for (const link of navLinks) {
    link.addEventListener('click', () => {
      sidebar?.classList.remove('open');
    });
  }

  // Wire sidebar filter
  sidebarFilter?.addEventListener('input', (e) => {
    filterSidebar(e.target.value);
  });

  // Wire copy buttons
  for (const btn of document.querySelectorAll('.copy-btn')) {
    btn.addEventListener('click', async () => {
      const code = btn.closest('.code-card')?.querySelector('pre')?.textContent || '';
      if (!code) return;
      await copyText(code);
      btn.classList.add('copied');
      btn.textContent = UI_TEXT[activeLang].copied;
      setTimeout(() => {
        btn.classList.remove('copied');
        btn.textContent = UI_TEXT[activeLang].copy;
      }, 1400);
    });
  }

  // Wire doc tabs
  for (const tabGroup of document.querySelectorAll('[data-tabs]')) {
    const buttons = Array.from(tabGroup.querySelectorAll('[data-tab]'));
    const panels = Array.from(tabGroup.querySelectorAll('[data-panel]'));
    for (const tabBtn of buttons) {
      tabBtn.addEventListener('click', () => {
        const target = tabBtn.dataset.tab;
        for (const b of buttons) {
          b.setAttribute('aria-selected', String(b === tabBtn));
        }
        for (const p of panels) {
          p.hidden = p.dataset.panel !== target;
        }
      });
    }
  }

  // Wire search modal
  openSearchBtn?.addEventListener('click', openSearch);
  searchModal?.addEventListener('click', (e) => {
    if (e.target === searchModal) closeSearch();
  });

  searchInput?.addEventListener('input', (e) => {
    searchSelectedIndex = 0;
    renderSearchResults(e.target.value);
  });

  searchInput?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (currentSearchMatches.length > 0) {
        searchSelectedIndex = (searchSelectedIndex + 1) % currentSearchMatches.length;
        renderSearchResults(searchInput.value);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (currentSearchMatches.length > 0) {
        searchSelectedIndex =
          (searchSelectedIndex - 1 + currentSearchMatches.length) % currentSearchMatches.length;
        renderSearchResults(searchInput.value);
      }
    } else if (e.key === 'Enter' && currentSearchMatches[searchSelectedIndex]) {
      e.preventDefault();
      const targetId = currentSearchMatches[searchSelectedIndex].id;
      closeSearch();
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      history.replaceState(null, '', `#${targetId}`);
      setActiveSection(targetId);
    } else if (e.key === 'Escape') {
      closeSearch();
    }
  });

  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      searchModal?.hidden ? openSearch() : closeSearch();
    } else if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
      e.preventDefault();
      openSearch();
    }
  });

  // Scroll spy via IntersectionObserver
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        }
      },
      { rootMargin: '-80px 0px -70% 0px', threshold: 0.01 },
    );
    for (const sec of sections) observer.observe(sec);
  }

  // Initial language & TOC
  const savedLang = localStorage.getItem('teskur-docs-lang');
  const browserLang = (navigator.language || '').toLowerCase().startsWith('id') ? 'id' : 'en';
  setLanguage(savedLang || browserLang);
})();
