// Services on a laptop (01.01.2027, Ильгиз: «сервисы должны быть на всю ширину: слева меню, середина, справа намазы»).
// A service is written as one column of cards for a phone. From 700px the same children stand in 2–3 columns here: cards side by side,
// each under the shortest column, while headings, tabs, fields and texts take the whole row, so a section never mixes with the next one.
// Nothing in the services themselves changes, and a new one gets this by itself: its root only has to be one of BOXES. Styles: «Сервисы на всю ширину».

const BOXES = '.light-sess > .h-wrap, .um-app:not(.um-chat), .um-app > .page, .um-sec, .light-sess > .q-list, .page.tb:not(.dk), .page.du-app, .qt-page, .sv-cols';
/** Never a card, whatever it looks like: controls, heads, and what needs the whole row. */
const ROW = '.seg, .la-seg, .la-top, .um-top, .um-title, .la-hero, .la-ban, .qibla, .chips, .sess-top, .hint, .dc-row, .tb-seg, .jb-nav, .gmap, .fd-word, .um-stg';
/** Lines of a list: they have no frame of their own, but stand side by side too. */
const CELL = '.q-line, .q-row, .book, .lh-qw, .ar-letter, .phrase-row';
const CTL = /(^|[ -])(btn|pri|gold|wh|chip|link|out|back|skip|open|add)([ -]|$)/;
const BAR = /seg|tabs|chips/;
const STEP = 2;

/** The gap the box had as one column (read before it becomes a grid). */
const gaps = new WeakMap<HTMLElement, number>();
const clear = (e: HTMLElement) => { e.style.gridColumn = ''; e.style.gridRowEnd = ''; delete e.dataset.dc; };

function isCard(e: HTMLElement, s: CSSStyleDeclaration): boolean {
  if (e.matches(CELL)) return true;
  if (/^(INPUT|SELECT|TEXTAREA|LABEL|NAV|H1|H2|H3|H4|P|UL|OL|SMALL|A|CANVAS|VIDEO|IFRAME)$/.test(e.tagName) || e.matches(ROW) || BAR.test(e.className)) return false;
  if (e.tagName === 'BUTTON' && (CTL.test(e.className) || e.offsetHeight < 54)) return false;
  const bg = s.backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0\))$/.test(s.backgroundColor);
  return bg || (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderLeftWidth) > 0 && parseFloat(s.borderRightWidth) > 0);
}

function lay(box: HTMLElement, sizes: ResizeObserver) {
  const w = box.clientWidth - parseFloat(getComputedStyle(box).paddingLeft) * 2;
  if (!box.dataset.dcols) { const s = getComputedStyle(box); gaps.set(box, /flex|grid/.test(s.display) ? parseFloat(s.rowGap) || 0 : 0); }
  const gap = gaps.get(box) ?? 0;
  const cols = w >= 1000 ? 3 : w >= 640 ? 2 : 1;
  const kids: { e: HTMLElement; card: boolean; m: number }[] = [];
  for (const e of Array.from(box.children) as HTMLElement[]) {
    if (!(e instanceof HTMLElement)) continue;
    const s = getComputedStyle(e);
    if (s.display === 'none' || s.position === 'fixed' || s.position === 'absolute') { clear(e); continue; }
    sizes.observe(e);
    kids.push({ e, card: isCard(e, s), m: (parseFloat(s.marginTop) || 0) + (parseFloat(s.marginBottom) || 0) });
  }
  // a run of cards between two whole rows: one takes the row, two share it, three and more go in `cols` columns
  const span: number[] = [];
  for (let i = 0; i < kids.length;) {
    if (!kids[i].card) { span.push(6); i++; continue; }
    let j = i; while (j < kids.length && kids[j].card) j++;
    for (let k = i; k < j; k++) span.push(6 / Math.min(cols, j - i));
    i = j;
  }
  box.dataset.dcols = String(cols);
  kids.forEach(({ e, card }, i) => { e.dataset.dc = card ? 'card' : 'row'; e.style.gridColumn = `span ${span[i]}`; });
  const hs = kids.map(({ e, m }) => e.getBoundingClientRect().height + m);
  kids.forEach(({ e }, i) => { e.style.gridRowEnd = `span ${Math.max(1, Math.ceil((hs[i] + (hs[i] ? gap : 0)) / STEP))}`; });
}

/** Keeps the columns in order while the app is open wide; the returned function takes everything back. */
export function startDeskCols(root: HTMLElement): () => void {
  let raf = 0;
  const seen = new Set<HTMLElement>();
  const run = () => {
    raf = 0;
    for (const b of seen) if (!b.isConnected || !b.matches(BOXES)) { undo(b); seen.delete(b); }
    root.querySelectorAll<HTMLElement>(BOXES).forEach((b) => { seen.add(b); sizes.observe(b); lay(b, sizes); });
  };
  const ask = () => { if (!raf) raf = requestAnimationFrame(run); };
  const sizes = new ResizeObserver(ask);
  const undo = (b: HTMLElement) => { delete b.dataset.dcols; (Array.from(b.children) as HTMLElement[]).forEach((e) => { if (e instanceof HTMLElement) clear(e); }); };
  const mo = new MutationObserver(ask);
  mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-pressed', 'aria-expanded', 'open'] });
  ask();
  return () => { mo.disconnect(); sizes.disconnect(); cancelAnimationFrame(raf); seen.forEach(undo); };
}
