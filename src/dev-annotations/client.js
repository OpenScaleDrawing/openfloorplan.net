// Copied unchanged from simpledraw-site src/dev-annotations/client.js (MIT; see THIRD-PARTY-NOTICES.md).
// Browser half of the dev-only review comments. Loaded on every page by
// integration.js, and only by `astro dev`.
//
// Right-click inside a text selection to comment on that text, or anywhere else
// to comment on the element under the cursor. Right-click a highlight or a badge
// to open a saved comment. Shift+right-click gives the browser's own menu.

const API = '/__annotations';
const HOST_ID = '__dev-annotations-host';
const HIGHLIGHT = 'dev-annotations';
const PENDING = 'dev-annotations-pending';
const CONTEXT_CHARS = 40;
const MAX_EXACT = 1000;
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);
const BLOCK_TAGS = new Set(['ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'BODY', 'DD', 'DETAILS',
  'DIV', 'DL', 'DT', 'FIELDSET', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'FORM', 'H1', 'H2', 'H3', 'H4',
  'H5', 'H6', 'HEADER', 'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE', 'SECTION', 'SUMMARY', 'TABLE',
  'TD', 'TH', 'TR', 'UL']);
const canHighlight = typeof CSS !== 'undefined' && 'highlights' in CSS;

/** State for the current page. Rebuilt on every view-transition navigation. */
let page = null;
let marksVisible = true;

// ---------------------------------------------------------------------------
// Server

async function api(method, suffix = '', body) {
  const res = await fetch(API + suffix, {
    method,
    headers: { 'X-Annotations': '1', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: `${res.status} ${res.statusText}` }));
  if (!res.ok) throw new Error(data.error ?? `${res.status} ${res.statusText}`);
  return data;
}

// The dev server serves /x and /x/ as one page, so both are stored as /x/.
function pagePath() {
  const p = location.pathname;
  return p.endsWith('/') ? p : `${p}/`;
}

// ---------------------------------------------------------------------------
// Page text index
//
// All text under <body> as one string with whitespace runs collapsed to a
// single space, plus a map from each character back to its text node. Quotes
// are stored and found in this string, so a quote that crosses element
// boundaries (a phrase containing a link, say) is one match. Text from
// different blocks is separated by a space even where the built HTML has no
// whitespace between them, so two paragraphs never run together as one word.

function blockOf(node) {
  let el = node.parentElement;
  while (el && !BLOCK_TAGS.has(el.tagName.toUpperCase())) el = el.parentElement;
  return el;
}

function buildIndex() {
  const nodes = [];
  const charNode = [];
  const charOffset = [];
  const separator = new Set(); // indexes of spaces added between blocks
  let text = '';
  let previousBlock = null;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      for (let el = node.parentElement; el; el = el.parentElement) {
        if (SKIP_TAGS.has(el.tagName.toUpperCase()) || el.id === HOST_ID) return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const data = node.data;
    const block = blockOf(node);
    if (block !== previousBlock && text.length > 0 && text[text.length - 1] !== ' ') {
      separator.add(text.length);
      text += ' ';
      charNode.push(node);
      charOffset.push(0);
    }
    previousBlock = block;
    // positions[i] is the index in `text` of the first character kept at or
    // after raw offset i.
    const positions = new Int32Array(data.length + 1);
    for (let i = 0; i < data.length; i++) {
      positions[i] = text.length;
      const ch = data[i];
      if (/\s/.test(ch)) {
        if (text.length === 0 || text[text.length - 1] === ' ') continue;
        text += ' ';
      } else {
        text += ch;
      }
      charNode.push(node);
      charOffset.push(i);
    }
    positions[data.length] = text.length;
    nodes.push({ node, positions });
  }
  return { text, nodes, charNode, charOffset, separator };
}

/** Index in the text of a DOM range boundary. */
function boundaryIndex(index, container, offset) {
  if (container.nodeType === Node.TEXT_NODE) {
    const entry = index.nodes.find((n) => n.node === container);
    if (entry) return entry.positions[offset];
  }
  // An element boundary (triple-click selects this way), or a text node the
  // index skips: use the first indexed text at or after the boundary.
  const point = document.createRange();
  point.setStart(container, offset);
  for (const { node, positions } of index.nodes) {
    if (point.comparePoint(node, 0) >= 0) return positions[0];
  }
  return index.text.length;
}

function quoteFromRange(index, range) {
  const start = boundaryIndex(index, range.startContainer, range.startOffset);
  let end = boundaryIndex(index, range.endContainer, range.endOffset);
  const truncated = end - start > MAX_EXACT;
  if (truncated) end = start + MAX_EXACT;
  return {
    exact: index.text.slice(start, end),
    prefix: index.text.slice(Math.max(0, start - CONTEXT_CHARS), start),
    suffix: index.text.slice(end, end + CONTEXT_CHARS),
    ...(truncated ? { truncated: true } : {}),
  };
}

function allIndexesOf(text, needle) {
  const found = [];
  if (!needle) return found;
  for (let i = text.indexOf(needle); i !== -1; i = text.indexOf(needle, i + 1)) found.push(i);
  return found;
}

function rangeAt(index, start, length) {
  const range = document.createRange();
  const last = start + length - 1;
  range.setStart(index.charNode[start], index.charOffset[start]);
  // A separator belongs to no text, so a range ending on one ends before the
  // next block's first character.
  range.setEnd(index.charNode[last], index.charOffset[last] + (index.separator.has(last) ? 0 : 1));
  return range;
}

/**
 * Finds a saved quote on the current page: the quote with its context first,
 * then the quote alone, and each only if it occurs exactly once. Otherwise
 * returns null. A comment attached to a guessed spot is worse than one listed
 * as not found.
 */
function findQuote(index, record) {
  const { exact, prefix = '', suffix = '' } = record.quote ?? {};
  if (!exact) return null;
  const attempts = [
    { needle: prefix + exact + suffix, offset: prefix.length },
    { needle: exact, offset: 0 },
  ];
  for (const { needle, offset } of attempts) {
    const starts = allIndexesOf(index.text, needle);
    if (starts.length === 1) return rangeAt(index, starts[0] + offset, exact.length);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Describing a target

function cssPath(el) {
  const parts = [];
  for (let node = el; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
    if (node.id && document.querySelectorAll(`#${CSS.escape(node.id)}`).length === 1) {
      parts.unshift(`#${CSS.escape(node.id)}`);
      return parts.join(' > ');
    }
    let part = node.tagName.toLowerCase();
    const parent = node.parentElement;
    if (parent) {
      const same = [...parent.children].filter((c) => c.tagName === node.tagName);
      if (same.length > 1) part += `:nth-of-type(${same.indexOf(node) + 1})`;
    }
    parts.unshift(part);
  }
  parts.unshift(el === document.documentElement ? 'html' : 'body');
  return parts.join(' > ');
}

function describeElement(el) {
  const tag = el.tagName.toLowerCase();
  let text;
  if (tag === 'img') text = el.getAttribute('alt') || el.getAttribute('src') || '';
  else text = (el.innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
  return { tag, text: text.slice(0, 200) };
}

function nearestHeading(el) {
  let found = null;
  for (const h of document.body.querySelectorAll('h1, h2, h3')) {
    if (h === el || h.contains(el) || h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) {
      found = h;
    } else {
      break;
    }
  }
  return found ? found.textContent.replace(/\s+/g, ' ').trim() : null;
}

function elementOf(node) {
  return node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
}

// ---------------------------------------------------------------------------
// UI

const STYLES = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: system-ui, sans-serif; }
  .layer { position: absolute; top: 0; left: 0; width: 0; height: 0; z-index: 2147483646; }
  .outline { position: absolute; pointer-events: none; border: 2px dashed #7c3aed;
    background: rgba(124, 58, 237, 0.08); border-radius: 2px; }
  .badge { position: absolute; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px;
    background: #f59e0b; color: #111; font: 600 12px/20px system-ui, sans-serif; text-align: center;
    cursor: pointer; box-shadow: 0 1px 3px rgba(0,0,0,.4); }
  .popover, .panel { position: fixed; z-index: 2147483647; width: 340px; max-width: calc(100vw - 16px);
    background: #fff; color: #111; border: 1px solid #d4d4d8; border-radius: 8px;
    box-shadow: 0 8px 24px rgba(0,0,0,.25); padding: 10px; font-size: 13px; }
  .title { font-weight: 600; margin-bottom: 6px; display: flex; gap: 6px; align-items: baseline; }
  .status { font-weight: 400; color: #15803d; font-size: 12px; }
  .target { color: #3f3f46; background: #f4f4f5; border-radius: 4px; padding: 4px 6px; margin-bottom: 6px;
    max-height: 5.5em; overflow: auto; word-break: break-word; display: flex; gap: 6px; align-items: flex-start; }
  .target span { flex: 1; }
  textarea { width: 100%; min-height: 80px; resize: vertical; font-size: 13px; padding: 6px;
    border: 1px solid #a1a1aa; border-radius: 4px; color: #111; background: #fff; }
  .buttons { display: flex; gap: 6px; margin-top: 6px; flex-wrap: wrap; }
  button { font-size: 12px; padding: 4px 10px; border-radius: 4px; border: 1px solid #a1a1aa;
    background: #fff; color: #111; cursor: pointer; }
  button.primary { background: #7c3aed; border-color: #7c3aed; color: #fff; }
  button.danger { color: #b91c1c; }
  button.small { padding: 1px 6px; }
  .hint { color: #71717a; font-size: 11px; margin-top: 6px; }
  .error { color: #b91c1c; font-size: 12px; margin-top: 6px; white-space: pre-wrap; }
  .fab { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; border-radius: 18px;
    background: #7c3aed; color: #fff; border: none; padding: 8px 14px; font-weight: 600;
    box-shadow: 0 2px 8px rgba(0,0,0,.35); }
  .panel { right: 16px; bottom: 60px; max-height: 60vh; overflow: auto; }
  .item { border-top: 1px solid #e4e4e7; padding: 6px 0; cursor: pointer; }
  .item:hover { background: #faf5ff; }
  .muted { color: #71717a; }
  .missing { color: #b45309; font-size: 11px; }
`;

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else el.setAttribute(key, value);
  }
  el.append(...children.filter((c) => c != null));
  return el;
}

function ensureDocumentStyle() {
  // ::highlight() rules only apply from a document-level stylesheet, not from
  // inside the shadow root.
  if (document.getElementById(`${HOST_ID}-style`)) return;
  document.head.append(h('style', { id: `${HOST_ID}-style` },
    `::highlight(${HIGHLIGHT}) { background-color: rgba(245, 158, 11, 0.35); }
     ::highlight(${PENDING}) { background-color: rgba(124, 58, 237, 0.3); }`));
}

function shorten(text, max) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

// ---------------------------------------------------------------------------
// Page lifecycle

async function init() {
  if (page && page.body === document.body) return;
  teardown();

  const host = h('div', { id: HOST_ID });
  const shadow = host.attachShadow({ mode: 'open' });
  const layer = h('div', { class: 'layer' });
  shadow.append(h('style', {}, STYLES), layer);
  document.body.append(host);
  ensureDocumentStyle();

  page = {
    body: document.body,
    path: pagePath(),
    host,
    shadow,
    layer,
    records: [],
    anchors: new Map(), // id -> { range } | { element }
    popover: null,
    panel: null,
    fab: null,
    error: null,
    observer: null,
    frame: 0,
  };

  page.observer = new MutationObserver(scheduleLayout);
  page.observer.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });

  await reload();
}

function teardown() {
  if (!page) return;
  page.observer?.disconnect();
  cancelAnimationFrame(page.frame);
  if (canHighlight) {
    CSS.highlights.delete(HIGHLIGHT);
    CSS.highlights.delete(PENDING);
  }
  page.host.remove();
  page = null;
}

async function reload() {
  const current = page;
  try {
    const records = await api('GET', `?page=${encodeURIComponent(current.path)}`);
    if (page !== current) return;
    current.records = records;
    current.error = null;
  } catch (err) {
    if (page !== current) return;
    current.error = err.message;
  }
  anchorAll();
  render();
}

function openRecords() {
  return page.records.filter((r) => r.status === 'open');
}

function numberOf(record) {
  return openRecords().indexOf(record) + 1;
}

function anchorAll() {
  page.anchors.clear();
  const index = buildIndex();
  for (const record of openRecords()) {
    if (record.kind === 'text') {
      const range = findQuote(index, record);
      if (range) page.anchors.set(record.id, { range });
    } else {
      let element = null;
      try {
        element = document.querySelector(record.selector);
      } catch {
        // Treated as not found.
      }
      if (element) page.anchors.set(record.id, { element });
    }
  }
}

function render() {
  if (canHighlight) {
    const ranges = marksVisible
      ? [...page.anchors.values()].filter((a) => a.range).map((a) => a.range)
      : [];
    CSS.highlights.set(HIGHLIGHT, new Highlight(...ranges));
  }
  renderFab();
  if (page.panel) renderPanel();
  layout();
}

function scheduleLayout() {
  if (!page) return;
  cancelAnimationFrame(page.frame);
  page.frame = requestAnimationFrame(layout);
}

/** Positions the badges and the target outline, which move with the page. */
function layout() {
  if (!page) return;
  page.layer.replaceChildren();
  if (marksVisible) {
    for (const record of openRecords()) {
      const anchor = page.anchors.get(record.id);
      if (!anchor?.element) continue;
      const rect = anchor.element.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      const badge = h('div', { class: 'badge', 'data-id': record.id, title: shorten(record.comment, 200) },
        String(numberOf(record)));
      // Kept inside the page width, or a badge on a full-width element would
      // add a horizontal scrollbar.
      const left = Math.min(rect.right - 10, document.documentElement.clientWidth - 24);
      badge.style.left = `${left + scrollX}px`;
      badge.style.top = `${rect.top + scrollY - 10}px`;
      page.layer.append(badge);
    }
  }
  const target = page.popover?.target;
  if (target?.element) {
    const rect = target.element.getBoundingClientRect();
    const outline = h('div', { class: 'outline' });
    Object.assign(outline.style, {
      left: `${rect.left + scrollX - 2}px`,
      top: `${rect.top + scrollY - 2}px`,
      width: `${rect.width + 4}px`,
      height: `${rect.height + 4}px`,
    });
    page.layer.append(outline);
  }
}

// ---------------------------------------------------------------------------
// Floating button and list

function renderFab() {
  const count = openRecords().length;
  if (!page.fab) {
    page.fab = h('button', { class: 'fab', title: 'Review comments on this page', onclick: togglePanel });
    page.shadow.append(page.fab);
  }
  page.fab.textContent = page.error ? '💬 !' : `💬 ${count}`;
}

function togglePanel() {
  if (page.panel) {
    page.panel.remove();
    page.panel = null;
  } else {
    page.panel = h('div', { class: 'panel' });
    page.shadow.append(page.panel);
    renderPanel();
  }
}

function renderPanel() {
  const records = openRecords();
  const children = [
    h('div', { class: 'title' },
      h('span', {}, `${records.length} open comment${records.length === 1 ? '' : 's'} on this page`)),
    h('div', { class: 'buttons' },
      h('button', {
        class: 'small',
        onclick: () => {
          marksVisible = !marksVisible;
          render();
        },
      }, marksVisible ? 'Hide marks' : 'Show marks')),
  ];
  if (page.error) children.push(h('div', { class: 'error' }, page.error));
  for (const record of records) {
    const found = page.anchors.has(record.id);
    const what = record.kind === 'text'
      ? `“${shorten(record.quote?.exact ?? '', 60)}”`
      : `<${record.element?.tag ?? '?'}> ${shorten(record.element?.text ?? '', 50)}`;
    children.push(h('div', { class: 'item', onclick: () => openExisting(record, null) },
      h('div', {}, h('strong', {}, `#${numberOf(record)} `), h('span', { class: 'muted' }, what)),
      h('div', {}, shorten(record.comment, 120)),
      found ? null : h('div', { class: 'missing' },
        record.kind === 'text' ? 'text not found on page' : 'element not found on page')));
  }
  page.panel.replaceChildren(...children);
}

// ---------------------------------------------------------------------------
// Comment box

function closePopover() {
  if (!page?.popover) return;
  page.popover.el.remove();
  page.popover = null;
  if (canHighlight) CSS.highlights.delete(PENDING);
  layout();
}

function placePopover(el, point) {
  page.shadow.append(el);
  const width = el.offsetWidth;
  const height = el.offsetHeight;
  const x = point ? point.x : innerWidth - width - 16;
  const y = point ? point.y : innerHeight - height - 64;
  el.style.left = `${Math.max(8, Math.min(x, innerWidth - width - 8))}px`;
  el.style.top = `${Math.max(8, Math.min(y, innerHeight - height - 8))}px`;
}

/**
 * @param {{ kind: 'text', range: Range } | { kind: 'element', element: Element }} target
 * @param {{ x: number, y: number } | null} point
 * @param {object | null} record  the saved comment, or null for a new one
 */
function showPopover(target, point, record) {
  closePopover();

  const textarea = h('textarea', { placeholder: 'Your comment' });
  textarea.value = record?.comment ?? '';
  const error = h('div', { class: 'error' });
  const targetLine = h('div', { class: 'target' });
  const popover = { el: null, target, dirty: () => textarea.value !== (record?.comment ?? '') };

  const describeTarget = () => {
    if (target.kind === 'text') {
      const exact = record ? record.quote?.exact ?? '' : target.range.toString().replace(/\s+/g, ' ').trim();
      targetLine.replaceChildren(h('span', {}, `“${shorten(exact, 160)}”`));
    } else {
      const { tag, text } = record?.element ?? describeElement(target.element);
      const parts = [h('span', {}, `<${tag}> ${shorten(text, 100)}`)];
      const parent = target.element?.parentElement;
      if (!record && parent && parent !== document.documentElement) {
        parts.push(h('button', {
          class: 'small',
          title: 'Comment on the enclosing element instead',
          onclick: () => {
            target.element = parent;
            describeTarget();
            layout();
          },
        }, 'Parent'));
      }
      targetLine.replaceChildren(...parts);
    }
  };
  describeTarget();

  // Ignore further clicks and auto-repeated Ctrl+Enter while a request is out,
  // or one comment could be saved twice.
  let busy = false;
  const run = async (action) => {
    if (busy) return;
    busy = true;
    error.textContent = '';
    try {
      await action();
      closePopover();
      await reload();
    } catch (err) {
      error.textContent = err.message;
    } finally {
      busy = false;
    }
  };

  const save = () => run(async () => {
    const comment = textarea.value;
    if (!comment.trim()) throw new Error('Type a comment first.');
    if (record) {
      await api('PATCH', `/${encodeURIComponent(record.id)}`, { comment });
    } else {
      await api('POST', '', newRecordBody(target, comment));
    }
  });

  const buttons = [h('button', { class: 'primary', onclick: save }, 'Save')];
  if (record) {
    buttons.push(
      h('button', {
        onclick: () => run(() => api('PATCH', `/${encodeURIComponent(record.id)}`, { status: 'resolved' })),
      }, 'Resolve'),
      h('button', {
        class: 'danger',
        onclick: () => run(() => api('DELETE', `/${encodeURIComponent(record.id)}`)),
      }, 'Delete'),
    );
  }
  buttons.push(h('button', { onclick: closePopover }, 'Cancel'));

  const title = record
    ? h('div', { class: 'title' }, h('span', {}, `Comment #${numberOf(record)}`))
    : h('div', { class: 'title' }, h('span', {}, target.kind === 'text' ? 'Comment on text' : 'Comment on element'));

  popover.el = h('div', {
    class: 'popover',
    onkeydown: (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePopover();
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        save();
      }
    },
  },
  title,
  targetLine,
  textarea,
  h('div', { class: 'buttons' }, ...buttons),
  error,
  h('div', { class: 'hint' }, 'Ctrl+Enter to save · Esc to cancel · Shift+right-click for the browser menu'));

  page.popover = popover;
  // A saved comment whose text is no longer on the page has no range.
  if (target.range && canHighlight) CSS.highlights.set(PENDING, new Highlight(target.range));
  placePopover(popover.el, point);
  layout();
  textarea.focus();
}

function newRecordBody(target, comment) {
  const element = target.kind === 'text' ? elementOf(target.range.commonAncestorContainer) : target.element;
  const body = {
    page: page.path,
    url: location.href,
    viewport: { width: innerWidth, height: innerHeight },
    kind: target.kind,
    selector: cssPath(element),
    element: describeElement(element),
    heading: nearestHeading(target.kind === 'text' ? elementOf(target.range.startContainer) : element),
    comment,
  };
  if (target.kind === 'text') body.quote = quoteFromRange(buildIndex(), target.range);
  return body;
}

function openExisting(record, point) {
  const anchor = page.anchors.get(record.id);
  const target = record.kind === 'text'
    ? { kind: 'text', range: anchor?.range ?? null }
    : { kind: 'element', element: anchor?.element ?? null };
  showPopover(target, point, record);
}

// ---------------------------------------------------------------------------
// Right-click

function rectsContain(rects, x, y) {
  for (const r of rects) {
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return true;
  }
  return false;
}

/** The most recent saved text comment whose highlight is under the point. */
function highlightAt(x, y) {
  if (!marksVisible) return null;
  const hits = openRecords().filter((r) => {
    const range = page.anchors.get(r.id)?.range;
    return range && rectsContain(range.getClientRects(), x, y);
  });
  return hits.sort((a, b) => b.created.localeCompare(a.created))[0] ?? null;
}

function onContextMenu(e) {
  if (!page || e.shiftKey) return;
  const point = { x: e.clientX, y: e.clientY };
  const path = e.composedPath();

  const badge = path.find((n) => n instanceof Element && n.classList.contains('badge'));
  // Inside the comment box: keep the native menu for paste etc.
  if (path.includes(page.host) && !badge) return;

  e.preventDefault();

  // Don't throw away a half-typed comment by right-clicking somewhere else.
  if (page.popover?.dirty()) {
    page.popover.el.querySelector('textarea').focus();
    return;
  }

  if (badge) {
    const record = page.records.find((r) => r.id === badge.dataset.id);
    if (record) openExisting(record, point);
    return;
  }

  const saved = highlightAt(point.x, point.y);
  if (saved) {
    openExisting(saved, point);
    return;
  }

  const selection = getSelection();
  if (selection && !selection.isCollapsed && selection.rangeCount > 0) {
    const range = selection.getRangeAt(0);
    if (rectsContain(range.getClientRects(), point.x, point.y)) {
      // Copy it now: the selection is lost when the comment box takes focus.
      showPopover({ kind: 'text', range: range.cloneRange() }, point, null);
      return;
    }
  }

  const element = e.target instanceof Element ? e.target : document.body;
  showPopover({ kind: 'element', element }, point, null);
}

function onClick(e) {
  if (!page) return;
  const badge = e.composedPath().find((n) => n instanceof Element && n.classList.contains('badge'));
  if (!badge || page.popover?.dirty()) return;
  const record = page.records.find((r) => r.id === badge.dataset.id);
  if (record) openExisting(record, { x: e.clientX, y: e.clientY });
}

window.addEventListener('contextmenu', onContextMenu, true);
window.addEventListener('click', onClick, true);
window.addEventListener('resize', scheduleLayout);
window.addEventListener('load', scheduleLayout);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && page?.popover && !page.popover.dirty()) closePopover();
});

// The site navigates with view transitions, which swap <body> without
// reloading this module: set up again on every page-load. Pages without the
// view-transition router never fire it, hence the direct call as well.
document.addEventListener('astro:before-swap', teardown);
document.addEventListener('astro:page-load', init);
init();
