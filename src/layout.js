// Page layout: the tabs along the top and the foldable sections. Each tab
// button (in #tabs) shows the .tab-panel with the same data-tab and hides
// the others. Each section's heading is a <details class="fold"> summary, so
// clicking it opens or folds the section (the browser does that part itself).
// Sections start folded, except the mapping grid and Export.
//
// Which tab is shown and which sections are open are screen-only settings,
// not part of the project: they're kept in the browser's localStorage, so
// they survive a reload. If the browser blocks storage, the page still works
// and just starts on the first tab with the default sections open.

const TAB_KEY = 'dspreset-builder.tab';
// The list of open sections. (An older version stored the folded ones under
// 'dspreset-builder.folded'; that's ignored, so everyone starts from the new
// folded default once.)
const OPENED_KEY = 'dspreset-builder.opened';
const OPEN_AT_FIRST = ['mapping-section', 'export-section'];

export function setUpLayout() {
  const tabs = [...document.querySelectorAll('#tabs button')];
  const panels = [...document.querySelectorAll('.tab-panel')];

  const show = (name) => {
    for (const button of tabs) button.classList.toggle('active', button.dataset.tab === name);
    for (const panel of panels) panel.hidden = panel.dataset.tab !== name;
    store(TAB_KEY, name);
  };
  for (const button of tabs) button.addEventListener('click', () => show(button.dataset.tab));
  const saved = read(TAB_KEY);
  show(tabs.some((b) => b.dataset.tab === saved) ? saved : tabs[0].dataset.tab);

  // Open sections, by their <section>'s id.
  let opened;
  try {
    const saved = read(OPENED_KEY);
    opened = new Set(saved === null ? OPEN_AT_FIRST : JSON.parse(saved));
  } catch {
    opened = new Set(OPEN_AT_FIRST); // unreadable: start from the default
  }
  for (const details of document.querySelectorAll('details.fold')) {
    const id = details.closest('section').id;
    details.open = opened.has(id);
    details.addEventListener('toggle', () => {
      if (details.open) opened.add(id);
      else opened.delete(id);
      store(OPENED_KEY, JSON.stringify([...opened]));
    });
  }
}

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked (e.g. a private window): nothing is remembered.
  }
}
