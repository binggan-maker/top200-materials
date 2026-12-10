(function () {
  const materials = Array.isArray(window.MATERIALS) ? window.MATERIALS : [];
  const spendRank = new Map([
    ['250万-500万', 5],
    ['100万-250万', 4],
    ['75万-100万', 3],
    ['50万-75万', 2],
    ['25万-50万', 1],
  ]);

  const state = { query: '', spend: 'all', sort: 'spend-desc', drama: 'all' };
  const els = {
    search: document.getElementById('searchInput'),
    spend: document.getElementById('spendFilter'),
    sort: document.getElementById('sortSelect'),
    dramaSelect: document.getElementById('dramaSelect'),
    dramaNav: document.getElementById('dramaNav'),
    groups: document.getElementById('groups'),
    resultTitle: document.getElementById('resultTitle'),
    resultCount: document.getElementById('resultCount'),
    empty: document.getElementById('emptyState'),
    materialCount: document.getElementById('materialCount'),
    dramaCount: document.getElementById('dramaCount'),
    sidebarCount: document.getElementById('sidebarCount'),
    dialog: document.getElementById('videoDialog'),
    closePlayer: document.getElementById('closePlayer'),
    playerFrame: document.getElementById('playerFrame'),
    playerTitle: document.getElementById('playerTitle'),
    playerDescription: document.getElementById('playerDescription'),
    playerSpend: document.getElementById('playerSpend'),
    playerDuration: document.getElementById('playerDuration'),
    playerAuthor: document.getElementById('playerAuthor'),
  };

  const allDramaCounts = countByDrama(materials);
  const dramaNames = [...allDramaCounts.keys()].sort(dramaSort);

  els.materialCount.textContent = materials.length;
  els.dramaCount.textContent = dramaNames.length;
  els.sidebarCount.textContent = dramaNames.length;

  function countByDrama(items) {
    const counts = new Map();
    items.forEach(item => counts.set(item.drama, (counts.get(item.drama) || 0) + 1));
    return counts;
  }

  function dramaSort(a, b) {
    const aPending = a.startsWith('待识别｜');
    const bPending = b.startsWith('待识别｜');
    if (aPending !== bPending) return aPending ? 1 : -1;
    const countDelta = (allDramaCounts.get(b) || 0) - (allDramaCounts.get(a) || 0);
    return countDelta || a.localeCompare(b, 'zh-CN');
  }

  function formatDuration(seconds) {
    const total = Math.max(0, Number(seconds) || 0);
    const minutes = Math.floor(total / 60);
    const remain = Math.floor(total % 60);
    return `${String(minutes).padStart(2, '0')}:${String(remain).padStart(2, '0')}`;
  }

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
  }

  function renderDramaNavigation() {
    const options = [`<option value="all">全部剧目（${materials.length}）</option>`]
      .concat(dramaNames.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}（${allDramaCounts.get(name)}）</option>`));
    els.dramaSelect.innerHTML = options.join('');

    const buttons = [
      `<button class="drama-button active" type="button" data-drama="all"><span>全部剧目</span><span class="count">${materials.length}</span></button>`,
      ...dramaNames.map(name => `<button class="drama-button" type="button" data-drama="${escapeHtml(name)}" title="${escapeHtml(name)}"><span>${escapeHtml(name)}</span><span class="count">${allDramaCounts.get(name)}</span></button>`),
    ];
    els.dramaNav.innerHTML = buttons.join('');
  }

  function filteredItems() {
    const query = state.query.trim().toLocaleLowerCase('zh-CN');
    return materials.filter(item => {
      if (state.drama !== 'all' && item.drama !== state.drama) return false;
      if (state.spend !== 'all' && item.spendRange !== state.spend) return false;
      if (!query) return true;
      const haystack = [item.drama, item.sourceTitle, item.description, item.author].join(' ').toLocaleLowerCase('zh-CN');
      return haystack.includes(query);
    });
  }

  function sortItems(items) {
    return items.slice().sort((a, b) => {
      if (state.sort === 'duration-desc') return b.duration - a.duration;
      if (state.sort === 'duration-asc') return a.duration - b.duration;
      return (spendRank.get(b.spendRange) || 0) - (spendRank.get(a.spendRange) || 0) || b.duration - a.duration;
    });
  }

  function card(item) {
    const cover = item.cover
      ? `<img src="${escapeHtml(item.cover)}" alt="${escapeHtml(item.drama)}素材封面" loading="lazy">`
      : `<span class="cover-fallback">封面暂不可用<br>${escapeHtml(item.drama)}</span>`;
    const detail = item.description || item.sourceTitle || '点击查看原素材';
    return `
      <article class="material-card">
        <button class="cover-link" type="button" data-play-id="${item.id}" aria-label="站内播放：${escapeHtml(item.drama)}">
          ${cover}
          <span class="spend-chip">${escapeHtml(item.spendRange)}</span>
          <span class="play-chip"><span class="play-triangle" aria-hidden="true"></span>点击观看</span>
        </button>
        <div class="card-body">
          <div class="meta-row"><span>${formatDuration(item.duration)}</span><span>${escapeHtml(item.author || '抖音素材')}</span></div>
          <div class="card-title">${escapeHtml(item.drama)}</div>
          <p class="card-source">${escapeHtml(detail)}</p>
          <button class="watch-link" type="button" data-play-id="${item.id}">站内播放 →</button>
        </div>
      </article>`;
  }

  function openPlayer(item) {
    const videoId = item.douyinUrl.match(/\/video\/(\d+)/)?.[1];
    els.playerTitle.textContent = item.drama;
    els.playerDescription.textContent = item.description || item.sourceTitle || '素材视频';
    els.playerSpend.textContent = item.spendRange;
    els.playerDuration.textContent = formatDuration(item.duration);
    els.playerAuthor.textContent = item.author || '未知账号';
    els.playerFrame.innerHTML = videoId
      ? `<video src="/api/video/${videoId}" poster="${escapeHtml(item.cover)}" title="${escapeHtml(item.drama)}视频播放器" controls autoplay playsinline preload="metadata"></video>`
      : '<p class="cover-fallback">视频暂不可用</p>';
    const video = els.playerFrame.querySelector('video');
    if (video) video.addEventListener('error', () => {
      els.playerFrame.innerHTML = '<p class="cover-fallback">视频暂时无法加载，请稍后重试。</p>';
    }, { once: true });
    els.dialog.showModal();
    document.body.style.overflow = 'hidden';
  }

  function closePlayer() {
    els.playerFrame.innerHTML = '';
    if (els.dialog.open) els.dialog.close();
    document.body.style.overflow = '';
  }

  function render() {
    const items = sortItems(filteredItems());
    const grouped = new Map();
    items.forEach(item => {
      if (!grouped.has(item.drama)) grouped.set(item.drama, []);
      grouped.get(item.drama).push(item);
    });

    const groupNames = [...grouped.keys()].sort(dramaSort);
    els.groups.innerHTML = groupNames.map(name => `
      <section class="drama-group">
        <div class="group-heading">
          <h3>${escapeHtml(name)}</h3>
          <span>${grouped.get(name).length} 条素材</span>
        </div>
        <div class="card-grid">${grouped.get(name).map(card).join('')}</div>
      </section>`).join('');

    els.resultTitle.textContent = state.drama === 'all' ? '全部剧目' : state.drama;
    els.resultCount.textContent = `${items.length} 条素材 · ${groupNames.length} 个分组`;
    els.empty.hidden = items.length !== 0;
    els.groups.hidden = items.length === 0;

    document.querySelectorAll('.drama-button').forEach(button => {
      button.classList.toggle('active', button.dataset.drama === state.drama);
    });
    els.dramaSelect.value = state.drama;
  }

  renderDramaNavigation();
  render();

  let searchTimer;
  els.search.addEventListener('input', event => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.query = event.target.value; render(); }, 120);
  });
  els.spend.addEventListener('change', event => { state.spend = event.target.value; render(); });
  els.sort.addEventListener('change', event => { state.sort = event.target.value; render(); });
  els.dramaSelect.addEventListener('change', event => { state.drama = event.target.value; render(); });
  els.dramaNav.addEventListener('click', event => {
    const button = event.target.closest('[data-drama]');
    if (!button) return;
    state.drama = button.dataset.drama;
    render();
    document.querySelector('.catalog').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  els.groups.addEventListener('click', event => {
    const trigger = event.target.closest('[data-play-id]');
    if (!trigger) return;
    const item = materials.find(material => material.id === Number(trigger.dataset.playId));
    if (item) openPlayer(item);
  });
  els.closePlayer.addEventListener('click', closePlayer);
  els.dialog.addEventListener('cancel', event => { event.preventDefault(); closePlayer(); });
  els.dialog.addEventListener('click', event => {
    if (event.target === els.dialog) closePlayer();
  });
})();
