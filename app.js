const searchSpelling = (query) => query.replace(/(^|\s)ноогдол(?=\s|$)/gu, '$1ногдол');

async function enhanceDocsSearch(form) {
  const input = form.elements.namedItem('q');
  const list = form.querySelector('[data-results]');
  const status = form.querySelector('[data-search-status]');
  const base = new URL('.', import.meta.url);
  let index;
  try {
    const indexPath = form.dataset.index === 'en' ? './en/docs/search.json' : './docs/search.json';
    const response = await fetch(new URL(indexPath, import.meta.url), { credentials: 'omit', redirect: 'error' });
    if (!response.ok) throw new Error('index unavailable');
    index = await response.json();
    if (!Array.isArray(index)) throw new Error('invalid index');
  } catch {
    return;
  }
  const english = form.dataset.index === 'en';
  const noResults = english ? 'No results' : 'Илэрц олдсонгүй';
  const fold = (text) => String(text).normalize('NFC').toLocaleLowerCase(english ? 'en' : 'mn');
  const entries = index.map((entry) => ({
    ...entry,
    titleKey: fold(entry.title),
    terms: (entry.terms ?? []).map(fold),
    headingKey: fold(entry.headings.join(' ')),
    textKey: fold(entry.text),
  }));
  function render() {
    const words = searchSpelling(fold(input.value.trim().slice(0, 80))).split(/\s+/).filter(Boolean);
    list.replaceChildren();
    if (!words.length) {
      list.hidden = true;
      status.textContent = '';
      return;
    }
    const phrase = words.join(' ');
    const scored = [];
    for (const entry of entries) {
      let score = 0;
      if (entry.titleKey === phrase) score = 12;
      else if (entry.terms.includes(phrase)) score = 10;
      else if (entry.titleKey.includes(phrase)) score = 6;
      else if (entry.headingKey.includes(phrase)) score = 4;
      else if (entry.textKey.includes(phrase)) score = 2;
      for (const word of words) {
        if (entry.titleKey.includes(word)) score += 3;
        else if (entry.headingKey.includes(word) || entry.terms.some((term) => term.includes(word))) score += 2;
        else if (entry.textKey.includes(word)) score += 1;
        else { score = -1; break; }
      }
      if (score > 0) scored.push([score, entry]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    for (const [, entry] of scored.slice(0, 5)) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = new URL(entry.path.slice(1), base).pathname;
      link.textContent = entry.title;
      const section = document.createElement('span');
      section.textContent = entry.section;
      link.append(section);
      item.append(link);
      list.append(item);
    }
    list.hidden = false;
    const found = Math.min(scored.length, 5);
    status.textContent = scored.length ? (english ? `${found} ${found === 1 ? 'result' : 'results'}` : `${found} үр дүн`) : noResults;
    if (!scored.length) {
      const item = document.createElement('li');
      item.className = 'docs-results-empty';
      item.textContent = noResults;
      list.append(item);
    }
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    list.querySelector('a')?.click();
  });
  input.addEventListener('input', render);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      input.value = '';
      render();
    }
  });
  form.hidden = false;
}

const COPY_LABELS = {
  mn: { name: 'Код хуулах', copy: 'Хуулах', done: 'Хуулсан', failed: 'Текстийг сонгож хуулна уу' },
  en: { name: 'Copy code', copy: 'Copy', done: 'Copied', failed: 'Select the text and copy it' },
};
function enhanceCode(pre, labels) {
  const code = pre.querySelector('code');
  if (!code) return;
  const block = document.createElement('div');
  block.className = 'code-block';
  pre.before(block);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'copy-code';
  button.setAttribute('aria-label', labels.name);
  button.dataset.copy = labels.copy;
  button.dataset.done = labels.done;
  button.textContent = labels.copy;
  const status = document.createElement('span');
  status.className = 'sr-only';
  status.setAttribute('role', 'status');
  block.append(pre, button, status);
  let restore;
  function reset() {
    clearTimeout(restore);
    button.textContent = labels.copy;
    status.textContent = '';
    status.className = 'sr-only';
  }
  pre.closest('.stock-request')?.addEventListener('change', reset);
  button.addEventListener('click', async () => {
    clearTimeout(restore);
    status.textContent = '';
    const sample = code.textContent;
    let copied = true;
    try {
      await navigator.clipboard.writeText(sample);
    } catch {
      copied = false;
    }
    if (sample !== code.textContent) return;
    button.textContent = copied ? labels.done : labels.copy;
    status.className = copied ? 'sr-only' : 'copy-note';
    status.textContent = copied ? labels.done : labels.failed;
    restore = setTimeout(reset, 3000);
  });
}

if (navigator.clipboard) {
  const labels = COPY_LABELS[document.documentElement.lang] ?? COPY_LABELS.en;
  for (const pre of document.querySelectorAll('.doc-code')) enhanceCode(pre, labels);
}

const stockPicker = document.querySelector('.stock-picker select');
if (stockPicker) {
  const request = document.querySelector('#stock-sample span');
  const response = document.querySelector('#stock-response');
  const heading = response.querySelector('h2');
  const code = response.querySelector('code');
  const firstRequest = request.textContent;
  const capture = response.querySelector('.stock-capture');
  const replies = new Map([[request.textContent, [heading.textContent, code.textContent]]]);
  for (const item of response.querySelectorAll('template[data-request]')) {
    replies.set(item.dataset.request, [item.dataset.title, item.content.textContent]);
  }
  const showRequest = () => {
    request.textContent = stockPicker.value;
    const reply = replies.get(stockPicker.value);
    response.hidden = !reply;
    if (capture) capture.hidden = stockPicker.value !== firstRequest;
    if (reply) {
      [heading.textContent, code.textContent] = reply;
      code.closest('pre').scrollTop = 0;
    }
  };
  document.querySelector('.stock-picker span').hidden = true;
  stockPicker.hidden = false;
  stockPicker.addEventListener('change', showRequest);
  window.addEventListener('pageshow', showRequest);
  showRequest();
}

const docsSearch = document.querySelector('[data-docs-search]');
if (docsSearch) void enhanceDocsSearch(docsSearch);

const header = document.querySelector('.top');
if (header) {
  const button = header.querySelector('.menu');
  function menu(open) {
    header.classList.toggle('expanded', open);
    button.setAttribute('aria-expanded', String(open));
  }
  button.addEventListener('click', () => menu(!header.classList.contains('expanded')));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && header.classList.contains('expanded')) {
      menu(false);
      button.focus();
    }
  });
  for (const type of ['click', 'focusin'])
    document.addEventListener(type, (event) => {
      if (!header.contains(event.target)) menu(false);
    });
  matchMedia('(min-width:1001px)').addEventListener('change', () => menu(false));
}
const film = document.querySelector('dialog');
const filmLink = document.querySelector('a.watch');
if (filmLink && film && typeof film.showModal === 'function') {
  const video = film.querySelector('video');
  const watch = document.createElement('button');
  watch.type = 'button';
  watch.className = filmLink.className;
  watch.setAttribute('aria-haspopup', 'dialog');
  watch.append(...filmLink.childNodes);
  filmLink.replaceWith(watch);
  watch.addEventListener('click', () => {
    film.showModal();
    video.focus();
    video.play().catch(() => {
      if (film.open) video.focus();
    });
  });
  film.addEventListener('close', () => {
    video.pause();
    watch.focus();
  });
  film.addEventListener('click', (e) => {
    if (e.target === film) film.close();
  });
}
const input = document.querySelector('.finder search input, .filter input');
if (input) {
  const fold = (v) => v.normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ');
  const sections = [...document.querySelectorAll('.topic,#directory .data-section')].map(
    (node) => ({
      node,
      initial: node.open,
      items: [...node.querySelectorAll('[data-terms]')].map((li) => [li, fold(li.dataset.terms)]),
    }),
  );
  const missing = document.querySelector('.empty,.no-match');
  const finder = input.closest('.finder-head');
  const files = document.querySelector('.file-summary a, .methods a[href$="/guides/dataset-files/"]');
  const shortcut = finder && files ? document.createElement('a') : null;
  if (shortcut) {
    shortcut.className = 'textlink file-shortcut';
    shortcut.textContent = finder.dataset.filesLabel;
    shortcut.href = files.href;
  }
  let fileQuery = false;
  function apply() {
    const query = searchSpelling(fold(input.value)),
      tokens = query.split(/\s+/);
    fileQuery = /^(parquet|csv|backtest(?:ing)?|файл татах|(?:bulk )?download)$/.test(query);
    if (shortcut) {
      if (fileQuery) finder.after(shortcut);
      else shortcut.remove();
    }
    const marker = '|' + query + '|';
    const exact = query && sections.some((group) =>
      group.items.some(([, terms]) => terms.includes(marker)),
    );
    let found = false;
    for (const group of sections) {
      let show = false;
      for (const [li, terms] of group.items) {
        li.hidden = exact
          ? !terms.includes(marker)
          : !tokens.every((word) => terms.includes(word));
        if (!li.hidden) show = true;
      }
      group.node.hidden = !show;
      if (group.node.tagName === 'DETAILS') group.node.open = query ? show : group.initial;
      if (show) found = true;
    }
    missing.hidden = found;
  }
  input.closest('search').hidden = false;
  input.addEventListener('input', apply);
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter' && input.value.trim()) {
      const target = fileQuery && files ? files : document.querySelector('[data-terms]:not([hidden]) a');
      target?.click();
    } else if (event.key === 'Escape') {
      input.value = '';
      apply();
    }
  });
  window.addEventListener('pageshow', apply);
  apply();
}

for (const block of document.querySelectorAll('.code-block')) {
  const sample = block.querySelector('code').textContent.trimStart();
  for (const [rule, label] of [
    [/^from t21 /, 'Python'],
    [/^\{/, 'JSON'],
    [/^\[mcp_servers\./, 'TOML'],
    [/^(curl|export|python3)\s/, 'Shell'],
  ]) {
    if (rule.test(sample)) {
      block.dataset.syntax = label;
      break;
    }
  }
}
