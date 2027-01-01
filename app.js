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
  const MAX_QUESTION_LENGTH = 300;
  const MAX_QUESTION_BULK = 200;
  const MAX_CUSTOM_STICKERS = 30;
  const MAX_STICKER_DATA_URL = 700000;

  /* 内置表情包（文件在 assets/stickers/ 里，全部原创绘制） */
  const BUILTIN_STICKERS = [
    { id: 'builtin-hug', name: '抱抱', src: 'assets/stickers/hug.png' },
    { id: 'builtin-cuddle', name: '贴贴', src: 'assets/stickers/cuddle.png' },
    { id: 'builtin-kiss', name: '亲亲', src: 'assets/stickers/kiss.png' },
    { id: 'builtin-miss', name: '想你', src: 'assets/stickers/miss.png' },
    { id: 'builtin-stare', name: '盯——', src: 'assets/stickers/stare.png' },
    { id: 'builtin-goodnight', name: '晚安', src: 'assets/stickers/goodnight.png' },
    { id: 'builtin-pat', name: '摸摸头', src: 'assets/stickers/pat.png' },
    { id: 'builtin-angry', name: '生气', src: 'assets/stickers/angry.png' },
    { id: 'builtin-sulk', name: '委屈', src: 'assets/stickers/sulk.png' },
    { id: 'builtin-smirk', name: '坏笑', src: 'assets/stickers/smirk.png' },
    { id: 'builtin-ok', name: '收到', src: 'assets/stickers/ok.png' },
    { id: 'builtin-ignore', name: '不理你', src: 'assets/stickers/ignore.png' }
  ];

  /* 拍一拍：你做出的动作 / 秦彻的回应 */
  const POKE_ACTIONS = [
    '拍了拍秦彻的肩膀',
    '伸手揉了揉秦彻的头发',
    '戳了戳秦彻的脸颊',
    '握住了秦彻的手',
    '从背后抱住了秦彻',
    '轻轻拽了拽秦彻的衣角',
    '把下巴搁在了秦彻肩上',
    '凑到秦彻耳边说了句悄悄话'
  ];
  const POKE_REPLIES = [
    '嗯？拍我做什么。手这么闲，不如牵着我。',
    '摸头可以。别得寸进尺。',
    '脸给你碰一下就不错了，还捏上瘾了？',
    '手都伸过来了，还想收回？握好。',
    '从背后抱上来……你是不知道这样很危险，还是故意的？',
    '衣角快被你拽皱了。说吧，想要什么。',
    '肩上长了个你？……就这样待着吧，别乱动。',
    '悄悄话就免了。凑这么近，我听得见。',
    '拍够了没有？再拍，我可要还手了。',
    '想引起我注意，直说就行。绕这么大一圈。',
    '你这一下，拍得我心跳都快了半拍。满意了？',
    '手拿开。……算了，再放一会儿。',
    '又来？行，这次换我碰你。',
    '嗯，我在。拍一下就行，我又不会跑。'
  ];

  /* 问问秦彻（问答卡片） */
  const ASK_KINDS = ['choice', 'multi', 'text', 'score', 'wish'];
  const ASK_KIND_HINTS = {
    choice: '秦彻会从下面的答案里选一个回答你。',
    multi: '秦彻会从下面的答案里勾几个回答你（至少两个）。',
    text: '秦彻会用字卡库里的字卡回答你（随机 1～8 张）。',
    score: '秦彻会随机给你一个 1～10 的满意度打分。',
    wish: '秦彻会随机给你一个 1～10 的意愿度打分。'
  };
  const ASK_KIND_LABELS = { choice: '单选题', multi: '多选题', text: '文字题', score: '满意度', wish: '意愿度' };
  const ASK_MIN_OPTIONS = 2;
  const ASK_MAX_OPTIONS = 4;
  const ASK_MAX_PICK = 4;
  const ASK_DELAY_MIN = 2000;
  const ASK_DELAY_MAX = 8000;

  /* 自由造句（参考 Mochi 字卡的「梦角自由造句」，算法为本地原创实现） */
  const FREE_SENTENCE_CATEGORY = '自由造句';
  const FREE_DEFAULT = { enabled: true, probability: 20, style: 'mix' };
  const FREE_STYLE_NAMES = { mix: '混合模式', tone: '语气词式', recall: '撤回式', replace: '换字卡式' };
  const FREE_SUFFIXES = ['呀', '啦', '哦', '呢', '嘛', '哟', '嘿嘿', '啊', '好不好', '听见没'];
  const FREE_FILLS = ['想你了', '抱抱', '亲亲', '最喜欢你', '好不好', '听见没', '行不行', '知道吗', '嘿嘿', '晚安', '早安'];
  const FREE_FINAL_PUNCT = ['。', '。', '。', '！', '~', '……'];
  let wordSegmenter = null;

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
      pending: 0,
      pokePending: 0,
      lastPokeReply: '',
      lastPokeAction: ''
    };
  }

  function createSeedState() {
    const base = Date.now();
    const seedCards = Array.isArray(SEED.cards) ? SEED.cards : [];
    return {
      version: 3,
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
      recentCardIds: [],
      questions: [],
      stickers: [],
      freeSentence: { enabled: FREE_DEFAULT.enabled, probability: FREE_DEFAULT.probability, style: FREE_DEFAULT.style }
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
      if (c.generated) card.generated = true;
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

    const questions = [];
    const questionTexts = new Set();
    const questionIds = new Set();
    if (Array.isArray(raw.questions)) {
      raw.questions.forEach(function (q, i) {
        let text = '';
        let id = '';
        let createdAt = NaN;
        if (typeof q === 'string') {
          text = q;
        } else if (q && typeof q === 'object' && typeof q.text === 'string') {
          text = q.text;
          id = typeof q.id === 'string' ? q.id : '';
          createdAt = Number(q.createdAt);
        }
        text = text.trim().replace(/\s*\n+\s*/g, ' ');
        if (!text || questionTexts.has(text)) return;
        if (text.length > MAX_QUESTION_LENGTH) text = text.slice(0, MAX_QUESTION_LENGTH);
        questionTexts.add(text);
        if (!id || questionIds.has(id)) id = uid('q');
        questionIds.add(id);
        questions.push({
          id: id,
          text: text,
          createdAt: Number.isFinite(createdAt) ? createdAt : Date.now() + i
        });
      });
    }

    const stickers = [];
    const stickerIds = new Set();
    if (Array.isArray(raw.stickers)) {
      raw.stickers.slice(0, MAX_CUSTOM_STICKERS).forEach(function (s, i) {
        if (!s || typeof s !== 'object') return;
        if (typeof s.dataUrl !== 'string' || s.dataUrl.length > MAX_STICKER_DATA_URL) return;
        if (!/^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(s.dataUrl)) return;
        let id = typeof s.id === 'string' && s.id ? s.id : uid('sticker');
        if (id.indexOf('builtin-') === 0 || stickerIds.has(id)) id = uid('sticker');
        stickerIds.add(id);
        const created = Number(s.createdAt);
        stickers.push({
          id: id,
          name: typeof s.name === 'string' && s.name.trim() ? s.name.trim().slice(0, 20) : '表情',
          dataUrl: s.dataUrl,
          createdAt: Number.isFinite(created) ? created : Date.now() + i
        });
      });
    }

    let fsRaw = raw.freeSentence && typeof raw.freeSentence === 'object' ? raw.freeSentence : {};
    let fsProbability = Math.round(Number(fsRaw.probability));
    if (!Number.isFinite(fsProbability)) fsProbability = FREE_DEFAULT.probability;
    fsProbability = Math.max(0, Math.min(100, fsProbability));
    const fsStyle = ['mix', 'tone', 'recall', 'replace'].includes(fsRaw.style) ? fsRaw.style : FREE_DEFAULT.style;
    const freeSentence = {
      enabled: fsRaw.enabled !== false,
      probability: fsProbability,
      style: fsStyle
    };

    return {
      version: 3,
      categories: categories,
      cards: cards,
      recentCardIds: recent,
      questions: questions,
      stickers: stickers,
      freeSentence: freeSentence
    };
  }

  function normalizeChat(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.messages)) return defaultChat();
    const messages = [];
    const usedIds = new Set();
    raw.messages.forEach(function (m) {
      if (!m) return;
      let id = typeof m.id === 'string' && m.id ? m.id : uid('msg');
      if (usedIds.has(id)) id = uid('msg');
      usedIds.add(id);
      const ts = Number.isFinite(Number(m.ts)) ? Number(m.ts) : Date.now();

      if (m.type === 'ask' && m.ask && typeof m.ask === 'object' && ASK_KINDS.includes(m.ask.kind)) {
        const question = typeof m.text === 'string' ? m.text.trim() : '';
        if (!question) return;
        const kind = m.ask.kind;
        const ask = {
          kind: kind,
          status: m.ask.status === 'answered' ? 'answered' : 'waiting',
          askedAt: ts
        };
        if (kind === 'choice' || kind === 'multi') {
          const opts = [];
          if (Array.isArray(m.ask.opts)) {
            m.ask.opts.forEach(function (o) {
              if (typeof o === 'string' && o.trim() && !opts.includes(o.trim()) && opts.length < ASK_MAX_OPTIONS) opts.push(o.trim());
            });
          }
          if (opts.length < ASK_MIN_OPTIONS) return;
          ask.opts = opts;
          if (kind === 'multi') {
            const pm = Math.round(Number(m.ask.pickMax));
            ask.pickMax = Number.isFinite(pm) ? Math.max(2, Math.min(ASK_MAX_PICK, pm)) : 3;
          }
          if (ask.status === 'answered') {
            if (kind === 'choice') {
              let idx = Number(m.ask.pickIdx);
              if (!Number.isInteger(idx) || idx < 0 || idx >= opts.length) idx = opts.indexOf(m.ask.pick);
              if (idx >= 0) {
                ask.pickIdx = idx;
                ask.pick = opts[idx];
              } else {
                ask.status = 'waiting';
              }
            } else {
              let idxs = Array.isArray(m.ask.picksIdx) ? m.ask.picksIdx.filter(function (i) { return Number.isInteger(i) && i >= 0 && i < opts.length; }) : [];
              if (!idxs.length && Array.isArray(m.ask.picks)) idxs = m.ask.picks.map(function (o) { return opts.indexOf(o); }).filter(function (i) { return i >= 0; });
              idxs = Array.from(new Set(idxs));
              if (idxs.length) {
                ask.picksIdx = idxs;
                ask.picks = idxs.map(function (i) { return opts[i]; });
              } else {
                ask.status = 'waiting';
              }
            }
          }
        } else if (kind === 'score' || kind === 'wish') {
          if (ask.status === 'answered') {
            const score = Math.round(Number(m.ask.score));
            if (Number.isFinite(score) && score >= 1 && score <= 10) ask.score = score;
            else ask.status = 'waiting';
          }
        } else if (kind === 'text') {
          if (ask.status === 'answered') {
            ask.parts = Array.isArray(m.ask.parts) ? m.ask.parts.filter(function (p) { return typeof p === 'string' && p.trim(); }).slice(0, 8) : [];
          }
        }
        if (ask.status === 'waiting') {
          const due = Number(m.ask.dueAt);
          ask.dueAt = Number.isFinite(due) ? due : ts + ASK_DELAY_MIN;
        }
        messages.push({ id: id, from: 'me', type: 'ask', text: question.slice(0, 60), ask: ask, ts: ts });
        return;
      }

      if (m.type === 'poke') {
        messages.push({
          id: id,
          from: 'system',
          type: 'poke',
          text: typeof m.text === 'string' && m.text.trim() ? m.text.trim() : '你拍了拍秦彻',
          ts: ts
        });
        return;
      }

      if (typeof m.stickerId === 'string' && m.stickerId) {
        const stickerMsg = {
          id: id,
          from: m.from === 'ta' ? 'ta' : 'me',
          stickerId: m.stickerId,
          text: typeof m.text === 'string' ? m.text : '',
          ts: ts
        };
        if (typeof m.stickerName === 'string' && m.stickerName) stickerMsg.stickerName = m.stickerName;
        messages.push(stickerMsg);
        return;
      }

      if (typeof m.text !== 'string' || !m.text.trim()) return;
      if (m.from !== 'me' && m.from !== 'ta') return;
      const msg = {
        id: id,
        from: m.from,
        text: m.text,
        ts: ts
      };
      if (typeof m.category === 'string' && m.category) msg.category = m.category;
      if (typeof m.cardId === 'string' && m.cardId) msg.cardId = m.cardId;
      if (m.greeting) msg.greeting = true;
      messages.push(msg);
    });
    if (!messages.length) return defaultChat();
    let pending = Math.floor(Number(raw.pending) || 0);
    pending = Math.max(0, Math.min(20, pending));
    let pokePending = Math.floor(Number(raw.pokePending) || 0);
    pokePending = Math.max(0, Math.min(20, pokePending));
    return {
      messages: messages,
      pending: pending,
      pokePending: pokePending,
      lastPokeReply: typeof raw.lastPokeReply === 'string' ? raw.lastPokeReply : '',
      lastPokeAction: typeof raw.lastPokeAction === 'string' ? raw.lastPokeAction : ''
    };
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
      return true;
    } catch (err) {
      console.warn('[彻字卡] 保存字卡失败', err);
      showToast('保存失败了，可能是浏览器存储空间不足');
      return false;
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
  let pokeTimer = null;
  const askTimers = new Map();
  let toastTimer = null;
  let confirmResolver = null;

  /* ── DOM ────────────────────────────────────────────────── */
  const els = {
    chatView: $('#chatView'),
    qaView: $('#qaView'),
    libraryView: $('#libraryView'),
    messages: $('#messages'),
    typing: $('#typing'),
    typingText: $('#typingText'),
    chatScroll: $('#chatScroll'),
    composer: $('#composer'),
    msgInput: $('#msgInput'),
    drawBtn: $('#drawBtn'),
    pokeBtn: $('#pokeBtn'),
    chatStickerBtn: $('#chatStickerBtn'),
    chatPickerBtn: $('#chatPickerBtn'),

    qaScroll: $('#qaScroll'),
    qaEntries: $('#qaEntries'),
    qaEmpty: $('#qaEmpty'),
    qaAskOpenBtn: $('#qaAskOpenBtn'),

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

    askDialog: $('#askDialog'),
    askForm: $('#askForm'),
    askKindButtons: Array.prototype.slice.call(document.querySelectorAll('.ask-kind')),
    askKindHint: $('#askKindHint'),
    askQuestionInput: $('#askQuestionInput'),
    askQuestionError: $('#askQuestionError'),
    askOptsBox: $('#askOptsBox'),
    askOptsInput: $('#askOptsInput'),
    askOptsError: $('#askOptsError'),
    askPickMaxBox: $('#askPickMaxBox'),
    askPickMaxInput: $('#askPickMaxInput'),
    askGeneralError: $('#askGeneralError'),
    askSendBtn: $('#askSendBtn'),

    stickerDialog: $('#stickerDialog'),
    stickerGrid: $('#stickerGrid'),
    uploadStickerBtn: $('#uploadStickerBtn'),
    stickerFile: $('#stickerFile'),

    dataDialog: $('#dataDialog'),
    exportBtn: $('#exportBtn'),
    importBtn: $('#importBtn'),
    importFile: $('#importFile'),
    clearChatBtn: $('#clearChatBtn'),
    clearQaBtn: $('#clearQaBtn'),
    resetCardsBtn: $('#resetCardsBtn'),

    fsEnabled: $('#fsEnabled'),
    fsProb: $('#fsProb'),
    fsStyle: $('#fsStyle'),
    fsTryBtn: $('#fsTryBtn'),
    fsPreview: $('#fsPreview'),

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

  function scrollQaToBottom(behavior) {
    requestAnimationFrame(function () {
      const reduce = prefersReducedMotion();
      try {
        els.qaScroll.scrollTo({
          top: els.qaScroll.scrollHeight,
          behavior: behavior === false || reduce ? 'auto' : 'smooth'
        });
      } catch (err) {
        els.qaScroll.scrollTop = els.qaScroll.scrollHeight;
      }
    });
  }

  function setTyping(visible) {
    if (!els.typing) return;
    els.typing.classList.toggle('is-hidden', !visible);
    els.typing.setAttribute('aria-hidden', visible ? 'false' : 'true');
  }

  function updateTypingState() {
    const cardWaiting = !!chatTimer && Number(chat.pending) > 0;
    const pokeWaiting = !!pokeTimer && Number(chat.pokePending) > 0;
    const visible = cardWaiting || pokeWaiting;
    setTyping(visible);
    if (els.typingText) {
      els.typingText.textContent = cardWaiting ? '正在翻字卡' : (pokeWaiting ? '正在回复' : '正在翻字卡');
    }
  }

  function getStickerById(id) {
    if (typeof id !== 'string') return null;
    const builtin = BUILTIN_STICKERS.find(function (s) { return s.id === id; });
    if (builtin) return builtin;
    const custom = (state.stickers || []).find(function (s) { return s.id === id; });
    return custom || null;
  }

  function getStickerSrc(id) {
    const sticker = getStickerById(id);
    return sticker ? (sticker.src || sticker.dataUrl) : null;
  }

  function createMessageRow(m) {
    const row = document.createElement('div');

    if (m.type === 'ask' && m.ask) {
      row.className = 'msg-row ask-row';
      row.appendChild(createAskCard(m));
      return row;
    }

    if (m.type === 'poke' || m.from === 'system') {
      row.className = 'msg-row from-system';
      const line = document.createElement('div');
      line.className = 'poke-line';
      line.innerHTML = '<svg aria-hidden="true"><use href="#i-hand"></use></svg>';
      const text = document.createElement('span');
      text.textContent = m.text || '你拍了拍秦彻';
      line.appendChild(text);
      row.appendChild(line);
      return row;
    }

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

    let bubble;
    if (m.stickerId) {
      bubble = document.createElement('div');
      bubble.className = 'bubble ' + (m.from === 'me' ? 'bubble-me' : 'bubble-ta') + ' sticker-bubble';
      const src = getStickerSrc(m.stickerId);
      if (src) {
        const img = document.createElement('img');
        img.className = 'chat-sticker';
        img.src = src;
        img.alt = m.stickerName || '表情';
        img.draggable = false;
        bubble.appendChild(img);
      } else {
        bubble.textContent = '[表情已删除]';
      }
    } else {
      bubble = document.createElement('div');
      bubble.className = 'bubble ' + (m.from === 'me' ? 'bubble-me' : 'bubble-ta');
      bubble.textContent = m.text;
    }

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
    const pool = getReplyCards();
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
    chatTimer = setTimeout(deliverReply, delay);
    updateTypingState();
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
      updateTypingState();
      return;
    }
    let card = null;
    let free = null;
    if (shouldTriggerFreeSentence()) {
      free = generateFreeSentence(null);
      if (free) card = addGeneratedCard(free.text, free.style);
    }
    if (!card) card = pickRandomCard();
    if (!card) {
      chat.pending = 0;
      saveChat();
      updateTypingState();
      showToast('没有可以用来回答的字卡了，去「字卡库」写几张吧');
      return;
    }
    const replyMessage = {
      id: uid('msg'),
      from: 'ta',
      text: card.text,
      category: card.category,
      cardId: card.id,
      ts: Date.now()
    };
    if (free) {
      replyMessage.freeSentence = true;
      replyMessage.freeStyle = free.style;
    }
    chat.messages.push(replyMessage);
    chat.pending = Math.max(0, chat.pending - 1);
    saveChat();
    renderMessages();
    if (chat.pending > 0) {
      scheduleReply(replyDelay());
    } else {
      updateTypingState();
      scrollToBottom(true);
    }
  }

  function pickPokeAction() {
    let pool = POKE_ACTIONS.filter(function (a) { return a !== chat.lastPokeAction; });
    if (!pool.length) pool = POKE_ACTIONS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    chat.lastPokeAction = pick;
    return pick;
  }

  function pickPokeReply() {
    let pool = POKE_REPLIES.filter(function (r) { return r !== chat.lastPokeReply; });
    if (!pool.length) pool = POKE_REPLIES;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    chat.lastPokeReply = pick;
    return pick;
  }

  function schedulePokeReply(delay) {
    if (pokeTimer) clearTimeout(pokeTimer);
    pokeTimer = setTimeout(deliverPokeReply, delay);
    updateTypingState();
    scrollToBottom(true);
  }

  function performPoke() {
    const line = '你' + pickPokeAction();
    chat.messages.push({
      id: uid('msg'),
      from: 'system',
      type: 'poke',
      text: line,
      ts: Date.now()
    });
    chat.pokePending = Math.min(20, (Number(chat.pokePending) || 0) + 1);
    saveChat();
    renderMessages();
    scrollToBottom(true);
    if (!pokeTimer) {
      schedulePokeReply(replyDelay());
    } else {
      updateTypingState();
    }
  }

  function deliverPokeReply() {
    pokeTimer = null;
    if (!chat.pokePending || chat.pokePending <= 0) {
      chat.pokePending = 0;
      saveChat();
      updateTypingState();
      return;
    }
    const reply = pickPokeReply();
    chat.messages.push({
      id: uid('msg'),
      from: 'ta',
      text: reply,
      ts: Date.now()
    });
    chat.pokePending = Math.max(0, chat.pokePending - 1);
    saveChat();
    renderMessages();
    if (chat.pokePending > 0) {
      schedulePokeReply(replyDelay());
    } else {
      updateTypingState();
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
    if (!getReplyCards().length) {
      showToast('字卡库是空的，先去写几张字卡吧');
      return;
    }
    enqueueReply();
  }

  function sendSticker(stickerId) {
    const info = getStickerById(stickerId);
    if (!info) return;
    if (els.stickerDialog.open) els.stickerDialog.close();
    chat.messages.push({
      id: uid('msg'),
      from: 'me',
      stickerId: stickerId,
      stickerName: info.name,
      text: '',
      ts: Date.now()
    });
    saveChat();
    renderMessages();
    scrollToBottom(true);
    enqueueReply();
  }

  function createStickerTile(sticker, isCustom) {
    const tile = document.createElement('div');
    tile.className = 'sticker-tile';

    const pick = document.createElement('button');
    pick.type = 'button';
    pick.className = 'sticker-pick';
    pick.title = '发送「' + sticker.name + '」';
    pick.setAttribute('aria-label', '发送表情 ' + sticker.name);

    const img = document.createElement('img');
    img.src = sticker.src || sticker.dataUrl;
    img.alt = sticker.name;
    img.draggable = false;
    img.loading = 'lazy';

    const name = document.createElement('span');
    name.className = 'sticker-name';
    name.textContent = sticker.name;

    pick.appendChild(img);
    pick.appendChild(name);
    pick.addEventListener('click', function () { sendSticker(sticker.id); });
    tile.appendChild(pick);

    if (isCustom) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'sticker-del';
      del.title = '删除这个表情';
      del.setAttribute('aria-label', '删除表情 ' + sticker.name);
      del.innerHTML = '<svg aria-hidden="true"><use href="#i-close"></use></svg>';
      del.addEventListener('click', function () { deleteCustomSticker(sticker); });
      tile.appendChild(del);
    }
    return tile;
  }

  function renderStickerGrid() {
    els.stickerGrid.textContent = '';
    const builtTitle = document.createElement('div');
    builtTitle.className = 'sticker-section-title';
    builtTitle.textContent = '内置表情';
    els.stickerGrid.appendChild(builtTitle);
    BUILTIN_STICKERS.forEach(function (sticker) {
      els.stickerGrid.appendChild(createStickerTile(sticker, false));
    });

    const custom = state.stickers || [];
    if (custom.length) {
      const myTitle = document.createElement('div');
      myTitle.className = 'sticker-section-title';
      const a = document.createElement('span');
      a.textContent = '我的表情';
      const b = document.createElement('span');
      b.textContent = custom.length + ' / ' + MAX_CUSTOM_STICKERS;
      myTitle.appendChild(a);
      myTitle.appendChild(b);
      els.stickerGrid.appendChild(myTitle);
      custom.forEach(function (sticker) {
        els.stickerGrid.appendChild(createStickerTile(sticker, true));
      });
    }
  }

  function openStickerDialog() {
    renderStickerGrid();
    if (!els.stickerDialog.open) els.stickerDialog.showModal();
  }

  function readFileAsDataURL(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result)); };
      reader.onerror = function () { reject(new Error('读取文件失败')); };
      reader.readAsDataURL(file);
    });
  }

  function compressStickerImage(file, maxSide) {
    return readFileAsDataURL(file).then(function (dataUrl) {
      return new Promise(function (resolve, reject) {
        const img = new Image();
        img.onload = function () {
          const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
          const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          let out = canvas.toDataURL('image/webp', 0.86);
          if (out.indexOf('data:image/webp') !== 0) out = canvas.toDataURL('image/png');
          resolve(out);
        };
        img.onerror = function () { reject(new Error('图片解析失败')); };
        img.src = dataUrl;
      });
    });
  }

  async function handleStickerUpload(event) {
    const input = event.target;
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const type = (file.type || '').toLowerCase();
      const isGif = type === 'image/gif' || /\.gif$/i.test(file.name || '');
      const isAllowed = isGif || type === 'image/png' || type === 'image/jpeg' || type === 'image/webp' || /\.(png|jpe?g|webp)$/i.test(file.name || '');
      if (!isAllowed) {
        showToast('只支持 PNG、JPG、WebP 和 GIF 图片');
        return;
      }
      if ((state.stickers || []).length >= MAX_CUSTOM_STICKERS) {
        showToast('最多保存 ' + MAX_CUSTOM_STICKERS + ' 个自建表情');
        return;
      }
      if (isGif && file.size > 300 * 1024) {
        showToast('GIF 超过 300KB 了，换一张小一点的吧');
        return;
      }
      if (!isGif && file.size > 15 * 1024 * 1024) {
        showToast('图片太大了，15MB 以内可以自动压缩');
        return;
      }
      const dataUrl = isGif ? await readFileAsDataURL(file) : await compressStickerImage(file, 220);
      if (dataUrl.length > MAX_STICKER_DATA_URL) {
        showToast('这张表情压完还是太大了，换一张试试');
        return;
      }
      const rawName = String(file.name || '表情').replace(/\.[^.]+$/, '').trim();
      const name = (rawName || '表情').slice(0, 20);
      const before = (state.stickers || []).slice();
      state.stickers = [{
        id: uid('sticker'),
        name: name,
        dataUrl: dataUrl,
        createdAt: Date.now()
      }].concat(state.stickers || []);
      if (!saveState()) {
        state.stickers = before;
        return;
      }
      renderStickerGrid();
      showToast('表情已添加');
    } catch (err) {
      console.warn('[彻字卡] 添加表情失败', err);
      showToast('这张图片没处理成功，换一张试试');
    } finally {
      input.value = '';
    }
  }

  async function deleteCustomSticker(sticker) {
    const ok = await askConfirm({
      title: '删除这个表情？',
      message: '「' + sticker.name + '」会从表情包里删除；已经发出去的旧表情也会显示成已删除。',
      okLabel: '删除'
    });
    if (!ok) return;
    state.stickers = (state.stickers || []).filter(function (s) { return s.id !== sticker.id; });
    saveState();
    renderStickerGrid();
    showToast('表情已删除');
  }

  /* ── 自由造句（截字重造句） ───────────────────────────── */
  let askDraftKind = 'choice';

  function getReplyCards() {
    return state.cards.filter(function (c) {
      return c && typeof c.text === 'string' && c.text.trim() && !c.generated && c.category !== FREE_SENTENCE_CATEGORY;
    });
  }

  function getCorpusCards() {
    return getReplyCards().filter(function (c) {
      const t = c.text;
      return t.length >= 4 && t.length <= 60 &&
        (t.match(/[\u4e00-\u9fff]/g) || []).length >= 4 &&
        !/[“”"]/.test(t);
    });
  }

  function getFreeSentenceSettings() {
    const fs = state.freeSentence;
    if (!fs || typeof fs !== 'object') {
      return { enabled: FREE_DEFAULT.enabled, probability: FREE_DEFAULT.probability, style: FREE_DEFAULT.style };
    }
    const probability = Math.max(0, Math.min(100, Number(fs.probability) || 0));
    return {
      enabled: fs.enabled !== false,
      probability: probability,
      style: ['mix', 'tone', 'recall', 'replace'].includes(fs.style) ? fs.style : FREE_DEFAULT.style
    };
  }

  function shouldTriggerFreeSentence() {
    const fs = getFreeSentenceSettings();
    if (!fs.enabled || fs.probability <= 0) return false;
    if (!getCorpusCards().length) return false;
    return Math.random() * 100 < fs.probability;
  }

  function freePick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function freeTokens(text) {
    try {
      if (!wordSegmenter) wordSegmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' });
      const out = [];
      for (const part of wordSegmenter.segment(text)) {
        out.push({ t: part.segment, word: !!part.isWordLike });
      }
      return out;
    } catch (err) {
      return Array.from(text).map(function (ch) {
        return { t: ch, word: /[\u4e00-\u9fff]/.test(ch) };
      });
    }
  }

  function freeCleanEnd(text) {
    return String(text).replace(/[，。！？、…～,\.!\?~\s]+$/g, '');
  }

  function freeAddFinal(text) {
    const trimmed = String(text || '').trim().replace(/[，、,；;：:\s]+$/g, '');
    if (!trimmed) return '';
    if (/[。！？!?~～…]$/.test(trimmed)) return trimmed;
    return trimmed + freePick(FREE_FINAL_PUNCT);
  }

  function freeClauses(text) {
    const out = [];
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      if ('，。！？；：,.!?;:'.includes(text[i])) {
        out.push(text.slice(start, i + 1));
        start = i + 1;
      }
    }
    if (start < text.length) out.push(text.slice(start));
    return out.filter(Boolean);
  }

  function freeRecall(source) {
    const units = freeClauses(source);
    const candidates = [];
    for (let k = 1; k < units.length; k++) {
      const prefix = units.slice(0, k).join('').replace(/[，、,；;：:\s]+$/g, '').trim();
      if (prefix.length >= 4 && prefix !== source) candidates.push(prefix);
    }
    if (candidates.length) return freeAddFinal(freePick(candidates));
    const toks = freeTokens(source);
    const clean = freeCleanEnd(source);
    const fallback = [];
    let acc = '';
    for (let i = 0; i < toks.length; i++) {
      acc += toks[i].t;
      if (i < toks.length - 1) {
        const p = acc.replace(/[，、,；;：:\s]+$/g, '').trim();
        if (p.length >= 4 && p.length < clean.length) fallback.push(p);
      }
    }
    return fallback.length ? freeAddFinal(freePick(fallback)) : null;
  }

  function freeTone(source) {
    const toks = freeTokens(source);
    const clean = freeCleanEnd(source);
    const roll = Math.random();
    if (roll < 0.42) {
      const suffix = freePick(FREE_SUFFIXES);
      if (clean.length + suffix.length >= 4) return freeAddFinal(clean + suffix);
    } else if (roll < 0.68) {
      const gaps = [];
      for (let i = 1; i < toks.length; i++) {
        const a = toks[i - 1];
        const b = toks[i];
        if (a.word && b.word && /[\u4e00-\u9fff]/.test(a.t) && /[\u4e00-\u9fff]/.test(b.t) && b.t.length >= 2) gaps.push(i);
      }
      if (gaps.length) {
        const gap = freePick(gaps);
        const sep = Math.random() < 0.6 ? '，' : ' ';
        return freeAddFinal(toks.slice(0, gap).map(function (x) { return x.t; }).join('') + sep + toks.slice(gap).map(function (x) { return x.t; }).join(''));
      }
    }
    const units = freeClauses(source);
    const prefixes = [];
    for (let k = 1; k < units.length; k++) {
      const raw = units.slice(0, k).join('');
      if (raw.includes('“') || raw.includes('”') || /[：:]$/.test(raw)) continue;
      const p = raw.replace(/[，、,；;：:\s]+$/g, '').trim();
      if (p.length >= 2 && p.length < clean.length) prefixes.push(p);
    }
    if (prefixes.length) {
      const prefix = freePick(prefixes);
      const fill = freePick(FREE_FILLS);
      const joiner = /[。！？!?~～…]$/.test(prefix) ? '' : '，';
      return freeAddFinal(prefix + joiner + fill);
    }
    return freeAddFinal(clean + freePick(FREE_SUFFIXES));
  }

  function freeReplace(source, corpus) {
    const sourceClauses = freeClauses(source).map(function (s) { return s.trim(); }).filter(Boolean);
    const donorClauses = [];
    corpus.forEach(function (c) {
      if (c.text === source) return;
      freeClauses(c.text).forEach(function (u) {
        const clean = u.replace(/[，。！？；：,.!?;:]+$/g, '').trim();
        if (clean.length >= 2 && clean.length <= 18 && !/[“”":：]/.test(u)) donorClauses.push(clean);
      });
    });
    if (sourceClauses.length >= 2 && donorClauses.length) {
      for (let attempt = 0; attempt < 24; attempt++) {
        const k = 1 + Math.floor(Math.random() * (sourceClauses.length - 1));
        const prefix = sourceClauses.slice(0, k).join('').trim();
        if (!prefix || /[“”":：]$/.test(prefix)) continue;
        const donorClause = freePick(donorClauses);
        const out = prefix + donorClause;
        if (out !== source && freeCleanEnd(out).length >= 4) return freeAddFinal(out);
      }
    }
    const toks = freeTokens(source);
    const wordIdx = [];
    toks.forEach(function (x, i) {
      if (x.word && /[\u4e00-\u9fff]/.test(x.t)) wordIdx.push(i);
    });
    if (wordIdx.length < 2) return null;
    const donors = corpus.filter(function (c) { return c.text !== source; });
    if (!donors.length) return null;
    const stopSingle = /^[的了着过吗呢吧啊哦呀嘛啦就都也还又很太最才只没不在是我你他她它这那哪谁把被让给和跟对为与于而及或但可要会能先得地之其此]$/;
    for (let attempt = 0; attempt < 24; attempt++) {
      const startIdx = freePick(wordIdx);
      if (toks[startIdx].t.length === 1 && stopSingle.test(toks[startIdx].t)) continue;
      let spanEnd = startIdx;
      let taken = 0;
      const wanted = 1 + (Math.random() < 0.35 ? 1 : 0);
      for (let j = startIdx; j < toks.length && taken < wanted; j++) {
        const x = toks[j];
        if (x.word && /[\u4e00-\u9fff]/.test(x.t)) {
          spanEnd = j;
          taken++;
        } else {
          break;
        }
      }
      const removed = toks.slice(startIdx, spanEnd + 1).map(function (x) { return x.t; }).join('');
      const donor = freePick(donors);
      const donorToks = freeTokens(donor.text);
      const donorWords = [];
      donorToks.forEach(function (x, i) {
        if (x.word && /[\u4e00-\u9fff]/.test(x.t)) donorWords.push(i);
      });
      const donorStop = new Set(['什么', '怎么', '为什么', '哪里', '哪个', '谁', '这个', '那个', '一个', '一下', '一点', '一些', '已经', '可以', '是不是', '不是', '没有', '还是', '或者', '但是', '因为', '所以', '如果', '虽然', '然后', '现在', '今天', '明天', '昨天', '时候', '自己', '我们', '你们', '他们', '她们', '它们', '大家', '这样', '那样', '这么', '那么', '多少', '几个', '怎样', '如何', '有没有', '可不']);
      const donorLong = donorWords.filter(function (i) { return donorToks[i].t.length >= 2 && !donorStop.has(donorToks[i].t); });
      const donorPool = donorLong.length ? donorLong : donorWords;
      if (!donorPool.length) continue;
      const di = freePick(donorPool);
      let filler = donorToks[di].t;
      if (Math.random() < 0.35 && di + 1 < donorToks.length && donorToks[di + 1].word && /[\u4e00-\u9fff]/.test(donorToks[di + 1].t) && donorToks[di + 1].t.length >= 2) {
        filler += donorToks[di + 1].t;
      }
      if (filler === removed) continue;
      const out = toks.slice(0, startIdx).map(function (x) { return x.t; }).join('') + filler + toks.slice(spanEnd + 1).map(function (x) { return x.t; }).join('');
      if (out !== source && freeCleanEnd(out).length >= 3) return freeAddFinal(out);
    }
    return null;
  }

  function generateFreeSentence(styleOverride) {
    const corpus = getCorpusCards();
    if (!corpus.length) return null;
    const existing = new Set(state.cards.map(function (c) { return c.text; }));
    const requested = styleOverride || getFreeSentenceSettings().style;
    for (let attempt = 0; attempt < 40; attempt++) {
      const source = freePick(corpus).text;
      const style = requested === 'mix' ? freePick(['tone', 'recall', 'replace']) : requested;
      let out = null;
      if (style === 'tone') out = freeTone(source);
      else if (style === 'recall') out = freeRecall(source);
      else out = freeReplace(source, corpus);
      if (out && out !== source && !existing.has(out) && out.length <= 80 && (out.match(/[\u4e00-\u9fff]/g) || []).length >= 3) {
        return { text: out, style: style, source: source };
      }
    }
    return null;
  }

  function addGeneratedCard(text, style) {
    const card = {
      id: uid('card'),
      text: text,
      category: FREE_SENTENCE_CATEGORY,
      fav: false,
      createdAt: Date.now(),
      generated: true
    };
    if (!state.categories.includes(FREE_SENTENCE_CATEGORY)) state.categories.push(FREE_SENTENCE_CATEGORY);
    state.cards.unshift(card);
    saveState();
    return card;
  }

  function renderFreeSentenceSettings() {
    const fs = getFreeSentenceSettings();
    if (els.fsEnabled) els.fsEnabled.checked = fs.enabled;
    if (els.fsProb && document.activeElement !== els.fsProb) els.fsProb.value = String(fs.probability);
    if (els.fsStyle) els.fsStyle.value = fs.style;
  }

  function handleFsProbChange() {
    const raw = String(els.fsProb.value || '').trim();
    let n = Math.round(Number(raw));
    if (raw === '' || !Number.isFinite(n)) n = getFreeSentenceSettings().probability;
    n = Math.max(0, Math.min(100, n));
    els.fsProb.value = String(n);
    if (!state.freeSentence || typeof state.freeSentence !== 'object') state.freeSentence = { enabled: FREE_DEFAULT.enabled, probability: FREE_DEFAULT.probability, style: FREE_DEFAULT.style };
    state.freeSentence.probability = n;
    saveState();
  }

  function handleTryFreeSentence() {
    if (!els.fsPreview) return;
    const sample = generateFreeSentence(null);
    if (!sample) {
      els.fsPreview.textContent = '这次没造出来，再试一次吧。';
      return;
    }
    els.fsPreview.textContent = '【' + FREE_STYLE_NAMES[sample.style] + '】' + sample.text;
  }

  /* ── 问问秦彻（问答卡片） ─────────────────────────────── */
  function askDelay() {
    return ASK_DELAY_MIN + Math.floor(Math.random() * (ASK_DELAY_MAX - ASK_DELAY_MIN + 1));
  }

  function createAskCard(m) {
    const a = m.ask || {};
    const card = document.createElement('div');
    card.className = 'ask-card' + (a.status === 'answered' ? ' is-answered' : ' is-waiting') + (a.kind === 'multi' ? ' is-multi' : '');
    card.dataset.askId = m.id;

    const head = document.createElement('div');
    head.className = 'ask-head';
    const badge = document.createElement('span');
    badge.className = 'ask-badge';
    badge.textContent = '问问秦彻';
    const stateEl = document.createElement('span');
    stateEl.className = 'ask-state';
    stateEl.textContent = a.status === 'answered' ? '已回答' : '等待秦彻回答…';
    head.appendChild(badge);
    head.appendChild(stateEl);
    card.appendChild(head);

    const question = document.createElement('p');
    question.className = 'ask-q';
    question.textContent = m.text || '';
    card.appendChild(question);

    if (a.kind === 'choice' || a.kind === 'multi') {
      const opts = Array.isArray(a.opts) ? a.opts : [];
      const picks = a.kind === 'multi'
        ? (Array.isArray(a.picksIdx) ? a.picksIdx : [])
        : (Number.isInteger(a.pickIdx) ? [a.pickIdx] : []);
      const wrap = document.createElement('div');
      wrap.className = 'ask-opts';
      opts.forEach(function (optText, i) {
        const picked = picks.includes(i);
        const row = document.createElement('div');
        row.className = 'ask-opt' + (picked ? ' picked' : '');
        const letter = document.createElement('span');
        letter.className = 'ask-letter';
        letter.textContent = String.fromCharCode(65 + i);
        const mark = document.createElement('span');
        mark.className = 'ask-mark';
        const text = document.createElement('span');
        text.className = 'ask-opt-text';
        text.textContent = optText;
        row.appendChild(letter);
        row.appendChild(mark);
        row.appendChild(text);
        if (picked) {
          const check = document.createElement('span');
          check.className = 'ask-check';
          check.textContent = '✓';
          row.appendChild(check);
        }
        wrap.appendChild(row);
      });
      card.appendChild(wrap);
    } else if (a.kind === 'score' || a.kind === 'wish') {
      const label = a.kind === 'wish' ? '意愿度' : '满意度';
      const score = a.status === 'answered' ? Math.max(0, Math.min(10, Number(a.score) || 0)) : 0;
      const scale = document.createElement('div');
      scale.className = 'ask-score';
      scale.setAttribute('role', 'img');
      scale.setAttribute('aria-label', score ? label + ' ' + score + ' 分（满分 10 分）' : label + '打分尺（满分 10 分）');
      for (let i = 1; i <= 10; i++) {
        const cell = document.createElement('span');
        cell.className = 'ask-score-cell' + (score >= i ? ' lit' : '');
        cell.textContent = String(i);
        scale.appendChild(cell);
      }
      card.appendChild(scale);
    }

    if (a.status === 'answered') {
      let noteText = '';
      if (a.kind === 'choice') {
        noteText = '秦彻选了「' + (a.pick || '') + '」';
      } else if (a.kind === 'multi') {
        noteText = '秦彻勾了' + (Array.isArray(a.picks) ? a.picks.map(function (p) { return '「' + p + '」'; }).join('') : '');
      } else if (a.kind === 'score' || a.kind === 'wish') {
        noteText = '秦彻给了 ' + (Number(a.score) || 0) + ' 分' + (a.kind === 'wish' ? '意愿度' : '满意度');
      } else if (a.kind === 'text') {
        noteText = a.parts && a.parts.length ? '秦彻用 ' + a.parts.length + ' 张字卡回复了你' : '秦彻翻了翻字卡，什么也没找到。';
      }
      if (noteText) {
        const note = document.createElement('div');
        note.className = 'ask-note';
        note.textContent = noteText;
        card.appendChild(note);
      }
      if (a.kind === 'text' && Array.isArray(a.parts) && a.parts.length) {
        const parts = document.createElement('div');
        parts.className = 'ask-parts';
        a.parts.forEach(function (part) {
          const chip = document.createElement('span');
          chip.className = 'ask-part';
          chip.textContent = part;
          parts.appendChild(chip);
        });
        card.appendChild(parts);
      }
    }

    const foot = document.createElement('div');
    foot.className = 'ask-foot';
    const time = document.createElement('span');
    time.textContent = formatTime(m.ts);
    foot.appendChild(time);
    card.appendChild(foot);
    return card;
  }

  function renderQa() {
    const asks = chat.messages.filter(function (m) { return m.type === 'ask' && m.ask; });
    els.qaEntries.textContent = '';
    asks.forEach(function (m) {
      const wrap = document.createElement('div');
      wrap.className = 'qa-entry';
      wrap.appendChild(createAskCard(m));
      els.qaEntries.appendChild(wrap);
    });
    els.qaEmpty.classList.toggle('is-hidden', asks.length > 0);
  }

  function clearAllAskTimers() {
    askTimers.forEach(function (timer) { clearTimeout(timer); });
    askTimers.clear();
  }

  function scheduleAskTimer(msg) {
    if (!msg || msg.type !== 'ask' || !msg.ask || msg.ask.status !== 'waiting') return;
    const old = askTimers.get(msg.id);
    if (old) clearTimeout(old);
    const dueAt = Number(msg.ask.dueAt) || (Date.now() + ASK_DELAY_MIN);
    const wait = Math.max(180, dueAt - Date.now());
    const timer = setTimeout(function () {
      askTimers.delete(msg.id);
      deliverAskAnswer(msg.id);
    }, wait);
    askTimers.set(msg.id, timer);
  }

  function scheduleAllAsks() {
    clearAllAskTimers();
    let changed = false;
    chat.messages.forEach(function (m) {
      if (!m || m.type !== 'ask' || !m.ask || m.ask.status !== 'waiting') return;
      if (!Number.isFinite(Number(m.ask.dueAt)) || !m.ask.dueAt) {
        m.ask.dueAt = Date.now() + ASK_DELAY_MIN;
        changed = true;
      }
      scheduleAskTimer(m);
    });
    if (changed) saveChat();
  }

  function deliverAskAnswer(id) {
    const msg = chat.messages.find(function (m) { return m.id === id; });
    if (!msg || msg.type !== 'ask' || !msg.ask || msg.ask.status !== 'waiting') return;
    const a = msg.ask;
    if (a.kind === 'choice') {
      const idx = a.opts && a.opts.length ? Math.floor(Math.random() * a.opts.length) : -1;
      if (idx >= 0) {
        a.pickIdx = idx;
        a.pick = a.opts[idx];
      }
    } else if (a.kind === 'multi') {
      const bag = (a.opts || []).map(function (o, i) { return { o: o, i: i }; });
      const lo = Math.min(2, bag.length);
      const cap = Math.max(lo, Math.min(bag.length, Number(a.pickMax) || 3));
      const want = lo + Math.floor(Math.random() * (cap - lo + 1));
      const picks = [];
      const picksIdx = [];
      for (let i = 0; i < want && bag.length; i++) {
        const it = bag.splice(Math.floor(Math.random() * bag.length), 1)[0];
        picks.push(it.o);
        picksIdx.push(it.i);
      }
      a.picks = picks;
      a.picksIdx = picksIdx;
    } else if (a.kind === 'score' || a.kind === 'wish') {
      a.score = 1 + Math.floor(Math.random() * 10);
    } else if (a.kind === 'text') {
      const bag = getReplyCards().slice();
      const want = Math.min(bag.length, 1 + Math.floor(Math.random() * Math.min(8, bag.length)));
      const picked = [];
      for (let i = 0; i < want && bag.length; i++) {
        picked.push(bag.splice(Math.floor(Math.random() * bag.length), 1)[0]);
      }
      a.parts = picked.map(function (c) { return c.text; });
    } else {
      return;
    }
    a.status = 'answered';
    a.answeredAt = Date.now();
    saveChat();
    renderMessages();
    renderQa();
    if (currentView === 'chat') scrollToBottom(true);
    else if (currentView === 'qa') scrollQaToBottom(true);
  }

  function setAskKind(kind) {
    if (!ASK_KINDS.includes(kind)) kind = 'choice';
    askDraftKind = kind;
    els.askKindButtons.forEach(function (btn) {
      const active = btn.dataset.kind === kind;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    if (els.askKindHint) els.askKindHint.textContent = ASK_KIND_HINTS[kind] || '';
    const needsOptions = kind === 'choice' || kind === 'multi';
    if (els.askOptsBox) els.askOptsBox.classList.toggle('is-hidden', !needsOptions);
    if (els.askPickMaxBox) els.askPickMaxBox.classList.toggle('is-hidden', kind !== 'multi');
    if (els.askOptsError) hideError(els.askOptsError);
    if (els.askGeneralError) hideError(els.askGeneralError);
  }

  function openAskDialog() {
    if (els.askDialog.open) return;
    if (els.askQuestionInput) els.askQuestionInput.value = '';
    if (els.askOptsInput) els.askOptsInput.value = '';
    if (els.askPickMaxInput) els.askPickMaxInput.value = '3';
    hideError(els.askQuestionError);
    hideError(els.askOptsError);
    hideError(els.askGeneralError);
    setAskKind('choice');
    els.askDialog.showModal();
    setTimeout(function () { els.askQuestionInput.focus(); }, 40);
  }

  function handleAskSubmit(event) {
    event.preventDefault();
    hideError(els.askQuestionError);
    hideError(els.askOptsError);
    hideError(els.askGeneralError);
    const question = els.askQuestionInput.value.trim();
    if (!question) {
      showError(els.askQuestionError, '先写下想问秦彻的话吧');
      els.askQuestionInput.focus();
      return;
    }
    if (question.length > 60) {
      showError(els.askQuestionError, '问题最多 60 个字');
      return;
    }
    const kind = askDraftKind;
    let opts = null;
    let pickMax = null;
    if (kind === 'choice' || kind === 'multi') {
      const rawLines = els.askOptsInput.value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
      const unique = [];
      rawLines.forEach(function (line) { if (!unique.includes(line)) unique.push(line); });
      if (unique.length < ASK_MIN_OPTIONS) {
        showError(els.askOptsError, '至少要有 ' + ASK_MIN_OPTIONS + ' 个答案，每行一个');
        els.askOptsInput.focus();
        return;
      }
      if (unique.length > ASK_MAX_OPTIONS) {
        showError(els.askOptsError, '最多 ' + ASK_MAX_OPTIONS + ' 个答案，请删掉多余的 ' + (unique.length - ASK_MAX_OPTIONS) + ' 个');
        els.askOptsInput.focus();
        return;
      }
      if (unique.some(function (x) { return x.length > 20; })) {
        showError(els.askOptsError, '每个答案最多 20 个字');
        els.askOptsInput.focus();
        return;
      }
      opts = unique;
      if (kind === 'multi') {
        const raw = els.askPickMaxInput.value.trim();
        const n = Number(raw);
        if (!Number.isFinite(n) || Math.round(n) !== n || n < 2 || n > ASK_MAX_PICK) {
          showError(els.askGeneralError, '「最多选几个」请填 2～' + ASK_MAX_PICK + ' 的整数');
          els.askPickMaxInput.focus();
          return;
        }
        pickMax = Math.round(n);
      }
    }
    if (kind === 'text' && !getReplyCards().length) {
      showError(els.askGeneralError, '字卡库是空的，文字题需要字卡库里的字卡来回答');
      return;
    }
    const now = Date.now();
    const ask = {
      kind: kind,
      status: 'waiting',
      askedAt: now,
      dueAt: now + askDelay()
    };
    if (opts) {
      ask.opts = opts;
      if (pickMax) ask.pickMax = pickMax;
    }
    const msg = {
      id: uid('msg'),
      from: 'me',
      type: 'ask',
      text: question,
      ask: ask,
      ts: now
    };
    chat.messages.push(msg);
    saveChat();
    els.askDialog.close();
    renderMessages();
    renderQa();
    scheduleAskTimer(msg);
    if (currentView === 'chat') scrollToBottom(true);
    else if (currentView === 'qa') scrollQaToBottom(true);
    showToast('问题已经发给他了');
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
    renderFreeSentenceSettings();
    if (els.fsPreview) els.fsPreview.textContent = '语料来自你的字卡库（不含「自由造句」分类）';
    els.dataDialog.showModal();
  }

  function exportBackup() {
    try {
      const backup = {
        app: 'N109-chezika',
        version: 3,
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
      const nextAskCount = nextChat.messages.filter(function (m) { return m.type === 'ask' && m.ask; }).length;
      const ok = await askConfirm({
        title: '导入这份备份？',
        message: '备份里有 ' + nextState.cards.length + ' 张字卡、' + nextState.categories.length + ' 个分类、' + nextAskCount + ' 张问答卡片。\n导入会覆盖当前所有字卡、分类、自建表情、设置和聊天/问答记录。',
        okLabel: '导入并覆盖'
      });
      if (!ok) return;

      if (chatTimer) {
        clearTimeout(chatTimer);
        chatTimer = null;
      }
      if (pokeTimer) {
        clearTimeout(pokeTimer);
        pokeTimer = null;
      }
      clearAllAskTimers();
      state = nextState;
      chat = nextChat;
      currentFilter = '全部';
      searchText = '';
      els.searchInput.value = '';
      saveState();
      saveChat();
      renderLibrary();
      renderMessages();
      renderQa();
      renderFreeSentenceSettings();
      if (chat.pending > 0) scheduleReply(replyDelay());
      if (chat.pokePending > 0) schedulePokeReply(replyDelay());
      scheduleAllAsks();
      updateTypingState();
      scrollToBottom(false);
      scrollQaToBottom(false);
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
    if (pokeTimer) {
      clearTimeout(pokeTimer);
      pokeTimer = null;
    }
    clearAllAskTimers();
    chat = defaultChat();
    saveChat();
    updateTypingState();
    renderMessages();
    renderQa();
    scrollToBottom(false);
    if (els.dataDialog.open) els.dataDialog.close();
    showToast('传讯记录已清空');
  }

  async function handleClearQa() {
    const count = chat.messages.filter(function (m) { return m.type === 'ask' && m.ask; }).length;
    const ok = await askConfirm({
      title: '清空问答记录？',
      message: '「问问秦彻」的问答卡片会全部清空（共 ' + count + ' 张），普通聊天消息和字卡库不受影响。',
      okLabel: '清空问答'
    });
    if (!ok) return;
    const ids = new Set(chat.messages.filter(function (m) { return m.type === 'ask' && m.ask; }).map(function (m) { return m.id; }));
    ids.forEach(function (id) {
      const timer = askTimers.get(id);
      if (timer) {
        clearTimeout(timer);
        askTimers.delete(id);
      }
    });
    chat.messages = chat.messages.filter(function (m) { return !(m.type === 'ask' && m.ask); });
    saveChat();
    renderMessages();
    renderQa();
    scrollQaToBottom(false);
    if (els.dataDialog.open) els.dataDialog.close();
    showToast('问答记录已清空');
  }

  async function handleResetCards() {
    const ok = await askConfirm({
      title: '恢复默认字卡？',
      message: '你添加和修改过的字卡（包括自由造句生成的字卡）会被替换成最初的 99 张默认字卡。\n传讯记录、问答卡片、自建表情和自由造句设置会保留。\n\n如果舍不得，先导出一份备份吧。',
      okLabel: '恢复默认'
    });
    if (!ok) return;
    const keptStickers = state.stickers || [];
    const keptFreeSentence = state.freeSentence;
    state = createSeedState();
    state.stickers = keptStickers;
    if (keptFreeSentence && typeof keptFreeSentence === 'object') state.freeSentence = keptFreeSentence;
    renderFreeSentenceSettings();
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
    if (view !== 'chat' && view !== 'qa' && view !== 'library') view = 'chat';
    currentView = view;
    els.chatView.classList.toggle('is-active', view === 'chat');
    els.qaView.classList.toggle('is-active', view === 'qa');
    els.libraryView.classList.toggle('is-active', view === 'library');
    els.navButtons.forEach(function (btn) {
      const active = btn.dataset.view === view;
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    if (view === 'library') {
      renderLibrary();
    } else if (view === 'qa') {
      renderQa();
      scrollQaToBottom(false);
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
      if (view === 'chat' || view === 'qa' || view === 'library') switchView(view, false);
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
    els.pokeBtn.addEventListener('click', performPoke);
    els.chatStickerBtn.addEventListener('click', openStickerDialog);
    els.chatPickerBtn.addEventListener('click', openAskDialog);

    // 问答
    els.qaAskOpenBtn.addEventListener('click', openAskDialog);
    els.askForm.addEventListener('submit', handleAskSubmit);
    els.askKindButtons.forEach(function (btn) {
      btn.addEventListener('click', function () { setAskKind(btn.dataset.kind); });
    });
    els.askQuestionInput.addEventListener('input', function () {
      if (!els.askQuestionError.hidden) hideError(els.askQuestionError);
    });
    els.askOptsInput.addEventListener('input', function () {
      if (!els.askOptsError.hidden) hideError(els.askOptsError);
    });
    els.askPickMaxInput.addEventListener('input', function () {
      if (!els.askGeneralError.hidden) hideError(els.askGeneralError);
    });
    els.uploadStickerBtn.addEventListener('click', function () { els.stickerFile.click(); });
    els.stickerFile.addEventListener('change', handleStickerUpload);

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
    [els.cardDialog, els.bulkDialog, els.dataDialog, els.askDialog, els.stickerDialog].forEach(function (dialog) {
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
    els.clearQaBtn.addEventListener('click', handleClearQa);
    els.resetCardsBtn.addEventListener('click', handleResetCards);
    els.fsEnabled.addEventListener('change', function () {
      if (!state.freeSentence || typeof state.freeSentence !== 'object') {
        state.freeSentence = { enabled: FREE_DEFAULT.enabled, probability: FREE_DEFAULT.probability, style: FREE_DEFAULT.style };
      }
      state.freeSentence.enabled = els.fsEnabled.checked;
      saveState();
      showToast(els.fsEnabled.checked ? '自由造句已开启' : '自由造句已关闭');
    });
    els.fsProb.addEventListener('change', handleFsProbChange);
    els.fsStyle.addEventListener('change', function () {
      if (!state.freeSentence || typeof state.freeSentence !== 'object') {
        state.freeSentence = { enabled: FREE_DEFAULT.enabled, probability: FREE_DEFAULT.probability, style: FREE_DEFAULT.style };
      }
      state.freeSentence.style = els.fsStyle.value;
      saveState();
      showToast('造句手法：' + (FREE_STYLE_NAMES[els.fsStyle.value] || '混合模式'));
    });
    els.fsTryBtn.addEventListener('click', handleTryFreeSentence);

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
    renderQa();
    renderLibrary();
    renderFreeSentenceSettings();
    bindEvents();

    const initialView = location.hash.replace('#', '');
    if (initialView === 'library' || initialView === 'qa' || initialView === 'chat') switchView(initialView, false);
    else switchView('chat', false);

    if (chat.pending > 0) {
      scheduleReply(600);
    }
    if (chat.pokePending > 0) schedulePokeReply(600);
    scheduleAllAsks();
    updateTypingState();
    scrollToBottom(false);
    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
