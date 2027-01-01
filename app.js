/* ═══════════════════════════════════════════════════════════
   N109 · 彻字卡 —— 应用逻辑（原生 JS，无依赖、无后端）
   数据存储：localStorage（只在本机浏览器里）
   ═══════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const STORAGE_KEY = 'n109-chezika:v1';
  const CHAT_KEY = 'n109-chezika-chat:v1';
  const GREETING_TEXT = '频道接通了。想说什么，直接发给我。';
  const AVATAR_SRC = 'assets/qinche-avatar.jpg';
  const SEED = window.N109_SEED || { version: 1, categories: ['未分类'], cards: [] };
  const MAX_CARD_LENGTH = 600;
  const MAX_TEXT_INPUT = 500;
  const MAX_BULK = 2000;

  /* ── 小工具 ─────────────────────────────────────────────── */
  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function pad2(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function formatTime(ts) {
    const d = new Date(ts);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function dayStart(ts) {
    const d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  }

  function dateKey(ts) {
    const d = new Date(ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function formatDayLabel(ts) {
    const diff = Math.round((dayStart(Date.now()) - dayStart(ts)) / 86400000);
    if (diff === 0) return '今天';
    if (diff === 1) return '昨天';
    const d = new Date(ts);
    const yearText = d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '年';
    return yearText + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* ── 状态 ───────────────────────────────────────────────── */
  function defaultChat() {
    return {
      messages: [
        {
          id: uid('msg'),
          from: 'ta',
          text: GREETING_TEXT,
          category: '频道问候',
          greeting: true,
          ts: Date.now()
        }
      ],
      pending: 0
    };
  }

  function createSeedState() {
    const base = Date.now();
    const seedCards = Array.isArray(SEED.cards) ? SEED.cards : [];
    return {
      version: 1,
      categories: (Array.isArray(SEED.categories) ? SEED.categories : ['未分类']).slice(),
      cards: seedCards.map(function (pair, i) {
        return {
          id: 'seed-' + String(i + 1).padStart(3, '0'),
          text: String(pair[1]),
          category: String(pair[0]),
          fav: false,
          createdAt: base + i
        };
      }),
      recentCardIds: []
    };
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.cards)) return null;
    const cards = [];
    const usedIds = new Set();
    raw.cards.forEach(function (c, i) {
      if (!c || typeof c.text !== 'string') return;
      const text = c.text.trim();
      if (!text) return;
      let id = typeof c.id === 'string' && c.id ? c.id : uid('card');
      if (usedIds.has(id)) id = uid('card');
      usedIds.add(id);
      const category = typeof c.category === 'string' && c.category.trim() ? c.category.trim() : '未分类';
      const created = Number(c.createdAt);
      const card = {
        id: id,
        text: text,
        category: category,
        fav: !!c.fav,
        createdAt: Number.isFinite(created) ? created : Date.now() + i
      };
      if (c.updatedAt) {
        const updated = Number(c.updatedAt);
        if (Number.isFinite(updated)) card.updatedAt = updated;
      }
      cards.push(card);
    });

    let categories = [];
    if (Array.isArray(raw.categories)) {
      raw.categories.forEach(function (cat) {
        if (typeof cat === 'string' && cat.trim() && !categories.includes(cat.trim())) {
          categories.push(cat.trim());
        }
      });
    }
    cards.forEach(function (c) {
      if (!categories.includes(c.category)) categories.push(c.category);
    });
    if (!categories.length) categories = (Array.isArray(SEED.categories) ? SEED.categories : ['未分类']).slice();

    const ids = new Set(cards.map(function (c) { return c.id; }));
    const recent = [];
    if (Array.isArray(raw.recentCardIds)) {
      raw.recentCardIds.forEach(function (id) {
        if (typeof id === 'string' && ids.has(id) && !recent.includes(id)) recent.push(id);
      });
    }
    return { version: 1, categories: categories, cards: cards, recentCardIds: recent };
  }

  function normalizeChat(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.messages)) return defaultChat();
    const messages = [];
    raw.messages.forEach(function (m) {
      if (!m || typeof m.text !== 'string' || !m.text.trim()) return;
      if (m.from !== 'me' && m.from !== 'ta') return;
      const msg = {
        id: typeof m.id === 'string' && m.id ? m.id : uid('msg'),
        from: m.from,
        text: m.text,
        ts: Number.isFinite(Number(m.ts)) ? Number(m.ts) : Date.now()
      };
      if (typeof m.category === 'string' && m.category) msg.category = m.category;
      if (typeof m.cardId === 'string' && m.cardId) msg.cardId = m.cardId;
      if (m.greeting) msg.greeting = true;
      messages.push(msg);
    });
    if (!messages.length) return defaultChat();
    let pending = Math.floor(Number(raw.pending) || 0);
    pending = Math.max(0, Math.min(20, pending));
    return { messages: messages, pending: pending };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const state = normalizeState(JSON.parse(raw));
        if (state) return state;
      }
    } catch (err) {
      console.warn('[彻字卡] 读取字卡失败', err);
    }
    return createSeedState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('[彻字卡] 保存字卡失败', err);
      showToast('保存失败了，可能是浏览器存储空间不足');
    }
  }

  function loadChat() {
    try {
      const raw = localStorage.getItem(CHAT_KEY);
      if (raw) return normalizeChat(JSON.parse(raw));
    } catch (err) {
      console.warn('[彻字卡] 读取聊天失败', err);
    }
    return defaultChat();
  }

  function saveChat() {
    try {
      localStorage.setItem(CHAT_KEY, JSON.stringify(chat));
    } catch (err) {
      console.warn('[彻字卡] 保存聊天失败', err);
      showToast('聊天记录没保存上，可能是浏览器存储空间不足');
    }
  }

  /* ── 变量 ───────────────────────────────────────────────── */
  let state = null;
  let chat = null;
  let currentView = 'chat';
  let currentFilter = '全部';
  let searchText = '';
  let editingCardId = null;
  let chatTimer = null;
  let toastTimer = null;
  let confirmResolver = null;

  /* ── DOM ────────────────────────────────────────────────── */
  const els = {
    chatView: $('#chatView'),
    libraryView: $('#libraryView'),
    messages: $('#messages'),
    typing: $('#typing'),
    chatScroll: $('#chatScroll'),
    composer: $('#composer'),
    msgInput: $('#msgInput'),
    drawBtn: $('#drawBtn'),

    libraryScroll: $('#libraryScroll'),
    libCode: $('#libCode'),
    libMeta: $('#libMeta'),
    openDataBtn: $('#openDataBtn'),
    openDataQuick: $('#openDataQuick'),
    addCardBtn: $('#addCardBtn'),
    searchInput: $('#searchInput'),
    searchClear: $('#searchClear'),
    bulkAddBtn: $('#bulkAddBtn'),
    categoryChips: $('#categoryChips'),
    cardsGrid: $('#cardsGrid'),
    emptyState: $('#emptyState'),
    emptyTitle: $('#emptyTitle'),
    emptyText: $('#emptyText'),
    emptyAddBtn: $('#emptyAddBtn'),

    navButtons: Array.prototype.slice.call(document.querySelectorAll('.nav-btn')),

    cardDialog: $('#cardDialog'),
    cardForm: $('#cardForm'),
    cardDialogEyebrow: $('#cardDialogEyebrow'),
    cardDialogTitle: $('#cardDialogTitle'),
    cardText: $('#cardText'),
    cardCharCount: $('#cardCharCount'),
    cardTextError: $('#cardTextError'),
    cardCategory: $('#cardCategory'),
    cardNewCatRow: $('#cardNewCatRow'),
    cardNewCat: $('#cardNewCat'),
    cardCategoryError: $('#cardCategoryError'),
    cardSaveBtn: $('#cardSaveBtn'),

    bulkDialog: $('#bulkDialog'),
    bulkForm: $('#bulkForm'),
    bulkText: $('#bulkText'),
    bulkCount: $('#bulkCount'),
    bulkCategory: $('#bulkCategory'),
    bulkNewCatRow: $('#bulkNewCatRow'),
    bulkNewCat: $('#bulkNewCat'),
    bulkError: $('#bulkError'),
    bulkSaveBtn: $('#bulkSaveBtn'),

    dataDialog: $('#dataDialog'),
    exportBtn: $('#exportBtn'),
    importBtn: $('#importBtn'),
    importFile: $('#importFile'),
    clearChatBtn: $('#clearChatBtn'),
    resetCardsBtn: $('#resetCardsBtn'),

    confirmDialog: $('#confirmDialog'),
    confirmTitle: $('#confirmTitle'),
    confirmMessage: $('#confirmMessage'),
    confirmCancel: $('#confirmCancel'),
    confirmOk: $('#confirmOk'),

    toast: $('#toast')
  };

  /* ── 轻提示 / 确认框 ─────────────────────────────────────── */
  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.add('is-show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.classList.remove('is-show');
      toastTimer = null;
    }, 2600);
  }

  function askConfirm(options) {
    return new Promise(function (resolve) {
      if (confirmResolver) {
        const old = confirmResolver;
        confirmResolver = null;
        old(false);
      }
      confirmResolver = resolve;
      els.confirmTitle.textContent = options.title || '确认';
      els.confirmMessage.textContent = options.message || '';
      els.confirmOk.textContent = options.okLabel || '确定';
      els.confirmOk.classList.toggle('danger', options.danger !== false);
      els.confirmDialog.returnValue = '';
      els.confirmDialog.showModal();
      setTimeout(function () { els.confirmCancel.focus(); }, 30);
    });
  }

  /* ── 传讯（聊天） ───────────────────────────────────────── */
  function scrollToBottom(behavior) {
    requestAnimationFrame(function () {
      const reduce = prefersReducedMotion();
      try {
        els.chatScroll.scrollTo({
          top: els.chatScroll.scrollHeight,
          behavior: behavior === false || reduce ? 'auto' : 'smooth'
        });
      } catch (err) {
        els.chatScroll.scrollTop = els.chatScroll.scrollHeight;
      }
    });
  }

  function setTyping(visible) {
    if (!els.typing) return;
    els.typing.classList.toggle('is-hidden', !visible);
    els.typing.setAttribute('aria-hidden', visible ? 'false' : 'true');
  }

  function createMessageRow(m) {
    const row = document.createElement('div');
    row.className = 'msg-row ' + (m.from === 'me' ? 'from-me' : 'from-ta');

    if (m.from !== 'me') {
      const avatar = document.createElement('img');
      avatar.className = 'msg-avatar';
      avatar.src = AVATAR_SRC;
      avatar.alt = '';
      avatar.draggable = false;
      row.appendChild(avatar);
    }

    const body = document.createElement('div');
    body.className = 'msg-body';

    const bubble = document.createElement('div');
    bubble.className = 'bubble ' + (m.from === 'me' ? 'bubble-me' : 'bubble-ta');
    bubble.textContent = m.text;

    const meta = document.createElement('div');
    meta.className = 'msg-meta';

    const time = document.createElement('span');
    time.textContent = formatTime(m.ts);
    meta.appendChild(time);

    if (m.from !== 'me' && m.category) {
      const cat = document.createElement('span');
      cat.className = 'msg-cat';
      cat.textContent = m.category;
      meta.appendChild(cat);
    }

    body.appendChild(bubble);
    body.appendChild(meta);
    row.appendChild(body);
    return row;
  }

  function renderMessages() {
    els.messages.textContent = '';
    let lastDay = '';
    chat.messages.forEach(function (m) {
      const key = dateKey(m.ts);
      if (key !== lastDay) {
        const divider = document.createElement('div');
        divider.className = 'day-divider';
        const label = document.createElement('span');
        label.textContent = formatDayLabel(m.ts);
        divider.appendChild(label);
        els.messages.appendChild(divider);
        lastDay = key;
      }
      els.messages.appendChild(createMessageRow(m));
    });
  }

  function replyDelay() {
    return 800 + Math.floor(Math.random() * 650);
  }

  function pickRandomCard() {
    const pool = state.cards.filter(function (c) { return c && typeof c.text === 'string' && c.text.trim(); });
    if (!pool.length) return null;
    const recent = new Set(Array.isArray(state.recentCardIds) ? state.recentCardIds : []);
    let candidates = pool.filter(function (c) { return !recent.has(c.id); });
    if (!candidates.length) {
      state.recentCardIds = [];
      candidates = pool;
    }
    const card = candidates[Math.floor(Math.random() * candidates.length)];
    const recentIds = Array.isArray(state.recentCardIds) ? state.recentCardIds.slice() : [];
    recentIds.push(card.id);
    const maxRecent = Math.min(12, Math.max(0, pool.length - 1));
    if (maxRecent <= 0) {
      state.recentCardIds = [];
    } else if (recentIds.length > maxRecent) {
      state.recentCardIds = recentIds.slice(-maxRecent);
    } else {
      state.recentCardIds = recentIds;
    }
    saveState();
    return card;
  }

  function scheduleReply(delay) {
    if (chatTimer) clearTimeout(chatTimer);
    setTyping(true);
    chatTimer = setTimeout(deliverReply, delay);
    scrollToBottom(true);
  }

  function enqueueReply() {
    chat.pending = Math.min(20, (Number(chat.pending) || 0) + 1);
    saveChat();
    if (!chatTimer) {
      scheduleReply(replyDelay());
    } else {
      scrollToBottom(true);
    }
  }

  function deliverReply() {
    chatTimer = null;
    if (!chat.pending || chat.pending <= 0) {
      chat.pending = 0;
      saveChat();
      setTyping(false);
      return;
    }
    const card = pickRandomCard();
    if (!card) {
      chat.pending = 0;
      saveChat();
      setTyping(false);
      showToast('字卡库是空的，去「字卡库」写几张吧');
      return;
    }
    chat.messages.push({
      id: uid('msg'),
      from: 'ta',
      text: card.text,
      category: card.category,
      cardId: card.id,
      ts: Date.now()
    });
    chat.pending = Math.max(0, chat.pending - 1);
    saveChat();
    renderMessages();
    if (chat.pending > 0) {
      scheduleReply(replyDelay());
    } else {
      setTyping(false);
      scrollToBottom(true);
    }
  }

  function sendUserMessage(text) {
    const clean = String(text || '').trim();
    if (!clean) return;
    chat.messages.push({
      id: uid('msg'),
      from: 'me',
      text: clean.slice(0, MAX_TEXT_INPUT),
      ts: Date.now()
    });
    saveChat();
    renderMessages();
    scrollToBottom(true);
    enqueueReply();
  }

  function drawOne() {
    if (!state.cards.length) {
      showToast('字卡库是空的，先去写几张字卡吧');
      return;
    }
    enqueueReply();
  }

  /* ── 字卡库渲染 ─────────────────────────────────────────── */
  function iconButton(kind, iconId, label) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card-action ' + kind;
    btn.setAttribute('aria-label', label);
    btn.title = label;
    btn.innerHTML = '<svg aria-hidden="true"><use href="#' + iconId + '"></use></svg>';
    return btn;
  }

  function createCardElement(card) {
    const item = document.createElement('article');
    item.className = 'card-item';
    item.dataset.id = card.id;

    const text = document.createElement('p');
    text.className = 'card-text';
    text.textContent = card.text;

    const foot = document.createElement('div');
    foot.className = 'card-foot';

    const cat = document.createElement('span');
    cat.className = 'card-cat';
    cat.textContent = card.category;

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const heart = iconButton('heart' + (card.fav ? ' is-fav' : ''), 'i-heart', card.fav ? '取消收藏' : '收藏');
    heart.setAttribute('aria-pressed', card.fav ? 'true' : 'false');
    heart.addEventListener('click', function () { toggleFavorite(card.id); });

    const edit = iconButton('edit', 'i-edit', '编辑字卡');
    edit.addEventListener('click', function () { openCardDialog(card); });

    const del = iconButton('delete', 'i-trash', '删除字卡');
    del.addEventListener('click', function () { handleDeleteCard(card); });

    actions.appendChild(heart);
    actions.appendChild(edit);
    actions.appendChild(del);
    foot.appendChild(cat);
    foot.appendChild(actions);
    item.appendChild(text);
    item.appendChild(foot);
    return item;
  }

  function renderChips() {
    const total = state.cards.length;
    const favCount = state.cards.filter(function (c) { return c.fav; }).length;
    const entries = [
      { key: '全部', label: '全部', count: total },
      { key: '收藏', label: '收藏', count: favCount }
    ];
    state.categories.forEach(function (cat) {
      entries.push({
        key: cat,
        label: cat,
        count: state.cards.filter(function (c) { return c.category === cat; }).length
      });
    });

    els.categoryChips.textContent = '';
    entries.forEach(function (entry) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (currentFilter === entry.key ? ' is-active' : '');
      btn.dataset.filter = entry.key;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', currentFilter === entry.key ? 'true' : 'false');
      const label = document.createElement('span');
      label.textContent = entry.label;
      const count = document.createElement('b');
      count.textContent = String(entry.count);
      btn.appendChild(label);
      btn.appendChild(count);
      btn.addEventListener('click', function () {
        currentFilter = entry.key;
        renderLibrary();
        els.libraryScroll.scrollTop = 0;
      });
      els.categoryChips.appendChild(btn);
    });
  }

  function renderLibrary() {
    const total = state.cards.length;
    const favCount = state.cards.filter(function (c) { return c.fav; }).length;
    const keyword = searchText.trim().toLowerCase();

    if (currentFilter !== '全部' && currentFilter !== '收藏' && !state.categories.includes(currentFilter)) {
      currentFilter = '全部';
    }

    els.libCode.textContent = String(total).padStart(3, '0');
    els.libMeta.textContent = total + ' 张字卡 · ' + favCount + ' 张收藏 · ' + state.categories.length + ' 个分类';
    els.searchClear.hidden = !searchText;

    renderChips();

    const list = state.cards.filter(function (c) {
      if (currentFilter === '收藏' && !c.fav) return false;
      if (currentFilter !== '全部' && currentFilter !== '收藏' && c.category !== currentFilter) return false;
      if (keyword) {
        const hay = (c.text + '\n' + c.category).toLowerCase();
        if (!hay.includes(keyword)) return false;
      }
      return true;
    });

    els.cardsGrid.textContent = '';
    list.forEach(function (card) {
      els.cardsGrid.appendChild(createCardElement(card));
    });

    const isEmpty = list.length === 0;
    els.emptyState.classList.toggle('is-hidden', !isEmpty);
    if (isEmpty) {
      let title = '这里还没有字卡';
      let hint = '换一个分类看看，或者亲手写一张新的。';
      if (total === 0) {
        title = '字卡库还是空的';
        hint = '写一张只属于你的字卡吧，之后传讯时就会随机抽到它。';
      } else if (keyword) {
        title = '没有找到匹配的字卡';
        hint = '换个关键词试试，或者把这句话写成一张新字卡。';
      } else if (currentFilter === '收藏') {
        title = '还没有收藏的字卡';
        hint = '在字卡上点一下小爱心，就会出现在这里。';
      } else if (currentFilter !== '全部') {
        title = '「' + currentFilter + '」里还没有字卡';
        hint = '可以在这个分类下写一张新的，或者切回其他分类看看。';
      }
      els.emptyTitle.textContent = title;
      els.emptyText.textContent = hint;
    }
  }

  function toggleFavorite(cardId) {
    const card = state.cards.find(function (c) { return c.id === cardId; });
    if (!card) return;
    card.fav = !card.fav;
    card.updatedAt = Date.now();
    saveState();
    renderLibrary();
  }

  async function handleDeleteCard(card) {
    const preview = card.text.length > 64 ? card.text.slice(0, 64) + '…' : card.text;
    const ok = await askConfirm({
      title: '删除这张字卡？',
      message: '删掉之后就找不回来了：\n「' + preview + '」',
      okLabel: '删除'
    });
    if (!ok) return;
    state.cards = state.cards.filter(function (c) { return c.id !== card.id; });
    state.recentCardIds = (state.recentCardIds || []).filter(function (id) { return id !== card.id; });
    saveState();
    renderLibrary();
    showToast('这张字卡已经删掉了');
  }

  /* ── 分类下拉框 & 弹窗 ───────────────────────────────────── */
  function fillCategorySelect(select, preferred) {
    select.textContent = '';
    state.categories.forEach(function (cat) {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      select.appendChild(opt);
    });
    const newOpt = document.createElement('option');
    newOpt.value = '__new__';
    newOpt.textContent = '＋ 新建分类…';
    select.appendChild(newOpt);
    let value = preferred && state.categories.includes(preferred) ? preferred : state.categories[0];
    if (!value) value = '__new__';
    select.value = value;
  }

  function syncNewCategoryRow(select, row, input) {
    const isNew = select.value === '__new__';
    row.classList.toggle('is-hidden', !isNew);
    if (isNew) setTimeout(function () { input.focus(); }, 20);
  }

  function hideError(el) {
    el.hidden = true;
    el.textContent = '';
  }

  function showError(el, message) {
    el.textContent = message;
    el.hidden = false;
  }

  function resolveCategory(select, input, errorEl) {
    hideError(errorEl);
    let category = select.value;
    if (category === '__new__') {
      category = input.value.trim();
      if (!category) {
        showError(errorEl, '先给新分类起个名字吧');
        return null;
      }
      if (category.length > 16) {
        showError(errorEl, '分类名最多 16 个字');
        return null;
      }
      if (category === '全部' || category === '收藏') {
        showError(errorEl, '「全部」和「收藏」是保留名字，换一个吧');
        return null;
      }
      if (!state.categories.includes(category)) state.categories.push(category);
    }
    return category;
  }

  function openCardDialog(card, presetCategory) {
    if (!els.cardDialog) return;
    editingCardId = card ? card.id : null;
    els.cardDialogEyebrow.textContent = card ? 'EDIT CARD' : 'NEW CARD';
    els.cardDialogTitle.textContent = card ? '编辑字卡' : '写一张新字卡';
    els.cardSaveBtn.textContent = card ? '保存修改' : '保存字卡';
    els.cardText.value = card ? card.text : '';
    els.cardNewCat.value = '';
    fillCategorySelect(els.cardCategory, card ? card.category : presetCategory);
    syncNewCategoryRow(els.cardCategory, els.cardNewCatRow, els.cardNewCat);
    hideError(els.cardTextError);
    hideError(els.cardCategoryError);
    updateCardCharCount();
    els.cardDialog.showModal();
    setTimeout(function () {
      els.cardText.focus();
      if (card) els.cardText.setSelectionRange(els.cardText.value.length, els.cardText.value.length);
    }, 40);
  }

  function updateCardCharCount() {
    els.cardCharCount.textContent = els.cardText.value.length + ' / ' + MAX_CARD_LENGTH;
  }

  function handleCardSubmit(event) {
    event.preventDefault();
    hideError(els.cardTextError);
    hideError(els.cardCategoryError);

    const text = els.cardText.value.trim();
    if (!text) {
      showError(els.cardTextError, '写点什么再保存吧');
      els.cardText.focus();
      return;
    }
    if (text.length > MAX_CARD_LENGTH) {
      showError(els.cardTextError, '字卡最多 ' + MAX_CARD_LENGTH + ' 个字');
      els.cardText.focus();
      return;
    }

    const category = resolveCategory(els.cardCategory, els.cardNewCat, els.cardCategoryError);
    if (!category) {
      if (!els.cardNewCatRow.classList.contains('is-hidden')) els.cardNewCat.focus();
      else els.cardCategory.focus();
      return;
    }

    if (editingCardId) {
      const card = state.cards.find(function (c) { return c.id === editingCardId; });
      if (!card) {
        showToast('这张字卡好像已经被删掉了');
        els.cardDialog.close();
        return;
      }
      card.text = text;
      card.category = category;
      card.updatedAt = Date.now();
      saveState();
      renderLibrary();
      els.cardDialog.close();
      showToast('字卡已更新');
    } else {
      state.cards.unshift({
        id: uid('card'),
        text: text,
        category: category,
        fav: false,
        createdAt: Date.now()
      });
      saveState();
      currentFilter = '全部';
      searchText = '';
      els.searchInput.value = '';
      renderLibrary();
      els.cardDialog.close();
      els.libraryScroll.scrollTop = 0;
      showToast('写好了，已经收进字卡库');
    }
  }

  /* ── 批量添加 ───────────────────────────────────────────── */
  function updateBulkCount() {
    const lines = els.bulkText.value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    els.bulkCount.textContent = lines.length + ' 张';
  }

  function openBulkDialog() {
    els.bulkText.value = '';
    els.bulkNewCat.value = '';
    fillCategorySelect(els.bulkCategory, currentFilter !== '全部' && currentFilter !== '收藏' ? currentFilter : null);
    syncNewCategoryRow(els.bulkCategory, els.bulkNewCatRow, els.bulkNewCat);
    hideError(els.bulkError);
    updateBulkCount();
    els.bulkDialog.showModal();
    setTimeout(function () { els.bulkText.focus(); }, 40);
  }

  function handleBulkSubmit(event) {
    event.preventDefault();
    hideError(els.bulkError);
    const lines = els.bulkText.value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!lines.length) {
      showError(els.bulkError, '至少写一张字卡再添加吧');
      els.bulkText.focus();
      return;
    }
    if (lines.length > MAX_BULK) {
      showError(els.bulkError, '一次最多添加 ' + MAX_BULK + ' 张，分几次来吧');
      return;
    }
    const tooLong = lines.find(function (line) { return line.length > MAX_CARD_LENGTH; });
    if (tooLong) {
      showError(els.bulkError, '有一张字卡超过 ' + MAX_CARD_LENGTH + ' 个字了，精简一下再试');
      return;
    }

    const category = resolveCategory(els.bulkCategory, els.bulkNewCat, els.bulkError);
    if (!category) {
      if (!els.bulkNewCatRow.classList.contains('is-hidden')) els.bulkNewCat.focus();
      return;
    }

    const existingTexts = new Set(state.cards.map(function (c) { return c.text.trim(); }));
    const seen = new Set();
    const fresh = [];
    let skipped = 0;
    lines.forEach(function (line) {
      if (existingTexts.has(line) || seen.has(line)) {
        skipped += 1;
        return;
      }
      seen.add(line);
      fresh.push(line);
    });

    if (!fresh.length) {
      showError(els.bulkError, '这些字卡都已经在库里了，没有新增');
      return;
    }

    const base = Date.now();
    const newCards = fresh.map(function (line, i) {
      return {
        id: uid('card'),
        text: line,
        category: category,
        fav: false,
        createdAt: base + i
      };
    });
    state.cards = newCards.concat(state.cards);
    saveState();
    currentFilter = '全部';
    searchText = '';
    els.searchInput.value = '';
    renderLibrary();
    els.bulkDialog.close();
    els.libraryScroll.scrollTop = 0;
    showToast(skipped > 0 ? '添加了 ' + newCards.length + ' 张，跳过 ' + skipped + ' 张重复的' : '添加了 ' + newCards.length + ' 张字卡');
  }

  /* ── 备份 / 导入 / 清空 / 恢复默认 ───────────────────────── */
  function openDataDialog() {
    els.dataDialog.showModal();
  }

  function exportBackup() {
    try {
      const backup = {
        app: 'N109-chezika',
        version: 1,
        exportedAt: new Date().toISOString(),
        state: JSON.parse(JSON.stringify(state)),
        chat: JSON.parse(JSON.stringify(chat))
      };
      const now = new Date();
      const filename = '彻字卡-备份-' + now.getFullYear() + pad2(now.getMonth() + 1) + pad2(now.getDate()) + '-' + pad2(now.getHours()) + pad2(now.getMinutes()) + '.json';
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      if (els.dataDialog.open) els.dataDialog.close();
      showToast('备份已导出');
    } catch (err) {
      console.warn('[彻字卡] 导出失败', err);
      showToast('导出失败了，换个浏览器试试');
    }
  }

  async function handleImportFile(event) {
    const input = event.target;
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      if (file.size > 8 * 1024 * 1024) {
        showToast('文件太大了，不像是彻字卡的备份');
        return;
      }
      const text = await file.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch (err) {
        showToast('这个文件不是有效的备份文件');
        return;
      }
      if (!data || data.app !== 'N109-chezika' || !data.state) {
        showToast('这不是彻字卡的备份文件');
        return;
      }
      const nextState = normalizeState(data.state);
      if (!nextState) {
        showToast('备份内容不完整，没法导入');
        return;
      }
      const nextChat = normalizeChat(data.chat);
      nextState.recentCardIds = (nextState.recentCardIds || []).filter(function (id) {
        return nextState.cards.some(function (c) { return c.id === id; });
      });
      const ok = await askConfirm({
        title: '导入这份备份？',
        message: '备份里有 ' + nextState.cards.length + ' 张字卡、' + nextState.categories.length + ' 个分类。\n导入会覆盖当前所有字卡、分类和聊天记录。',
        okLabel: '导入并覆盖'
      });
      if (!ok) return;

      if (chatTimer) {
        clearTimeout(chatTimer);
        chatTimer = null;
      }
      state = nextState;
      chat = nextChat;
      currentFilter = '全部';
      searchText = '';
      els.searchInput.value = '';
      saveState();
      saveChat();
      renderLibrary();
      renderMessages();
      setTyping(false);
      if (chat.pending > 0) scheduleReply(replyDelay());
      scrollToBottom(false);
      if (els.dataDialog.open) els.dataDialog.close();
      showToast('备份已导入，' + state.cards.length + ' 张字卡都回来了');
    } catch (err) {
      console.warn('[彻字卡] 导入失败', err);
      showToast('导入失败了，文件可能损坏了');
    } finally {
      input.value = '';
    }
  }

  async function handleClearChat() {
    const ok = await askConfirm({
      title: '清空传讯记录？',
      message: '聊天记录会全部清空，字卡库不会受影响。\n清空后频道会回到最初接通时的样子。',
      okLabel: '清空聊天'
    });
    if (!ok) return;
    if (chatTimer) {
      clearTimeout(chatTimer);
      chatTimer = null;
    }
    chat = defaultChat();
    saveChat();
    setTyping(false);
    renderMessages();
    scrollToBottom(false);
    if (els.dataDialog.open) els.dataDialog.close();
    showToast('传讯记录已清空');
  }

  async function handleResetCards() {
    const ok = await askConfirm({
      title: '恢复默认字卡？',
      message: '你添加和修改过的字卡会被替换成最初的 99 张默认字卡。\n传讯记录会保留。\n\n如果舍不得，先导出一份备份吧。',
      okLabel: '恢复默认'
    });
    if (!ok) return;
    state = createSeedState();
    currentFilter = '全部';
    searchText = '';
    els.searchInput.value = '';
    saveState();
    renderLibrary();
    if (els.dataDialog.open) els.dataDialog.close();
    showToast('已恢复默认字卡');
  }

  /* ── 视图切换 ───────────────────────────────────────────── */
  function switchView(view, updateHash) {
    if (view !== 'chat' && view !== 'library') view = 'chat';
    currentView = view;
    els.chatView.classList.toggle('is-active', view === 'chat');
    els.libraryView.classList.toggle('is-active', view === 'library');
    els.navButtons.forEach(function (btn) {
      const active = btn.dataset.view === view;
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    if (view === 'library') {
      renderLibrary();
    } else {
      scrollToBottom(false);
      if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
        setTimeout(function () { els.msgInput.focus(); }, 60);
      }
    }
    if (updateHash !== false && location.hash !== '#' + view) {
      try {
        history.replaceState(null, '', '#' + view);
      } catch (err) { /* file:// 下某些浏览器不允许，忽略即可 */ }
    }
  }

  /* ── 事件绑定 ───────────────────────────────────────────── */
  function bindEvents() {
    // 底部导航
    els.navButtons.forEach(function (btn) {
      btn.addEventListener('click', function () { switchView(btn.dataset.view); });
    });
    window.addEventListener('hashchange', function () {
      const view = location.hash.replace('#', '');
      if (view === 'chat' || view === 'library') switchView(view, false);
    });

    // 传讯
    els.composer.addEventListener('submit', function (event) {
      event.preventDefault();
      const text = els.msgInput.value;
      if (!text.trim()) {
        els.msgInput.focus();
        return;
      }
      els.msgInput.value = '';
      sendUserMessage(text);
      els.msgInput.focus();
    });
    els.drawBtn.addEventListener('click', drawOne);

    // 字卡库顶部按钮
    els.addCardBtn.addEventListener('click', function () { openCardDialog(null, null); });
    els.emptyAddBtn.addEventListener('click', function () {
      const preset = currentFilter !== '全部' && currentFilter !== '收藏' ? currentFilter : null;
      openCardDialog(null, preset);
    });
    els.bulkAddBtn.addEventListener('click', openBulkDialog);

    // 搜索
    els.searchInput.addEventListener('input', function () {
      searchText = els.searchInput.value || '';
      renderLibrary();
    });
    els.searchClear.addEventListener('click', function () {
      searchText = '';
      els.searchInput.value = '';
      renderLibrary();
      els.searchInput.focus();
    });

    // 新增 / 编辑字卡弹窗
    els.cardText.addEventListener('input', function () {
      updateCardCharCount();
      if (!els.cardTextError.hidden) hideError(els.cardTextError);
    });
    els.cardCategory.addEventListener('change', function () {
      syncNewCategoryRow(els.cardCategory, els.cardNewCatRow, els.cardNewCat);
      hideError(els.cardCategoryError);
    });
    els.cardNewCat.addEventListener('input', function () { hideError(els.cardCategoryError); });
    els.cardForm.addEventListener('submit', handleCardSubmit);

    // 批量添加弹窗
    els.bulkText.addEventListener('input', function () {
      updateBulkCount();
      if (!els.bulkError.hidden) hideError(els.bulkError);
    });
    els.bulkCategory.addEventListener('change', function () {
      syncNewCategoryRow(els.bulkCategory, els.bulkNewCatRow, els.bulkNewCat);
      hideError(els.bulkError);
    });
    els.bulkNewCat.addEventListener('input', function () { hideError(els.bulkError); });
    els.bulkForm.addEventListener('submit', handleBulkSubmit);

    // 关闭按钮 & 点遮罩关闭
    document.querySelectorAll('[data-close]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const dialog = document.getElementById(btn.getAttribute('data-close'));
        if (dialog && dialog.open) dialog.close();
      });
    });
    [els.cardDialog, els.bulkDialog, els.dataDialog].forEach(function (dialog) {
      dialog.addEventListener('click', function (event) {
        if (event.target === dialog) dialog.close();
      });
    });

    // 确认框
    els.confirmDialog.addEventListener('close', function () {
      if (!confirmResolver) return;
      const resolve = confirmResolver;
      confirmResolver = null;
      resolve(els.confirmDialog.returnValue === 'ok');
    });
    els.confirmOk.addEventListener('click', function () {
      els.confirmDialog.close('ok');
    });
    els.confirmCancel.addEventListener('click', function () {
      els.confirmDialog.close('cancel');
    });

    // 备份与设置
    els.openDataBtn.addEventListener('click', openDataDialog);
    els.openDataQuick.addEventListener('click', openDataDialog);
    els.exportBtn.addEventListener('click', exportBackup);
    els.importBtn.addEventListener('click', function () { els.importFile.click(); });
    els.importFile.addEventListener('change', handleImportFile);
    els.clearChatBtn.addEventListener('click', handleClearChat);
    els.resetCardsBtn.addEventListener('click', handleResetCards);

    // 全局：输入中按 Esc 关闭弹窗交给浏览器；这里防止拖拽文件到页面时跳走
    window.addEventListener('dragover', function (event) { event.preventDefault(); });
    window.addEventListener('drop', function (event) { event.preventDefault(); });
  }

  /* ── PWA ────────────────────────────────────────────────── */
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.protocol !== 'http:') return;
    const doRegister = function () {
      navigator.serviceWorker.register('sw.js').catch(function (err) {
        console.warn('[彻字卡] Service Worker 注册失败', err);
      });
    };
    if (document.readyState === 'complete') doRegister();
    else window.addEventListener('load', doRegister);
  }

  /* ── 初始化 ─────────────────────────────────────────────── */
  function init() {
    state = loadState();
    chat = loadChat();
    renderMessages();
    renderLibrary();
    bindEvents();

    const initialView = location.hash.replace('#', '');
    if (initialView === 'library' || initialView === 'chat') switchView(initialView, false);
    else switchView('chat', false);

    if (chat.pending > 0) {
      scheduleReply(600);
    } else {
      setTyping(false);
    }
    scrollToBottom(false);
    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
