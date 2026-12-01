// Keyboard colours: ranges of keys coloured on the plugin's on-screen keyboard
// (docs: <ui><keyboard><color loNote hiNote color>). Only white keys are
// coloured fully (black keys faintly, tested), overlaid at 75% transparency.
// Once any colour is set, the plugin stops highlighting the mapped keys
// itself (docs; tested with KeyColorTest), so every key that should stand out
// needs a colour. The list is project.ui.keyColors: [{ loNote, hiNote, color }],
// color as 8-digit ARGB like bgColor.

import { midiToNoteName } from './filename.js';
import { isExportable, usedArticulations } from './mapping.js';

// The docs' example colours: blue for playing keys, orange for keyswitches.
const RANGE_COLOUR = 'FF6D9DC5';
const KEYSWITCH_COLOUR = 'FFD19D61';

// One row per run of mapped keys (gaps split them, e.g. a drum kit), then one
// per keyswitch note. The mapped keys come from every exported sample,
// including release and legato samples.
export function keyColorsFromInstrument(project) {
  const keys = new Set();
  for (const s of project.samples.filter(isExportable)) {
    if (!Number.isInteger(s.loNote) || !Number.isInteger(s.hiNote)) continue;
    for (let note = Math.max(0, s.loNote); note <= Math.min(127, s.hiNote); note++) keys.add(note);
  }
  const rows = [];
  for (let note = 0; note <= 127; note++) {
    if (!keys.has(note)) continue;
    const last = rows.at(-1);
    if (last && last.hiNote === note - 1) last.hiNote = note;
    else rows.push({ loNote: note, hiNote: note, color: RANGE_COLOUR });
  }
  for (const articulation of usedArticulations(project)) {
    const note = project.keyswitches[articulation];
    if (Number.isInteger(note) && note >= 0 && note <= 127) rows.push({ loNote: note, hiNote: note, color: KEYSWITCH_COLOUR });
  }
  return rows;
}

// Export check: each range inside 0–127 with low ≤ high, and an ARGB colour.
export function checkKeyColors(project) {
  const problems = [];
  project.ui.keyColors.forEach(({ loNote, hiNote, color }, index) => {
    const valid = Number.isInteger(loNote) && Number.isInteger(hiNote) && loNote >= 0 && loNote <= hiNote && hiNote <= 127;
    if (!valid) problems.push(`Keyboard colour ${index + 1}: notes must be whole numbers from 0 to 127, low no higher than high`);
    if (!/^[0-9A-F]{8}$/.test(color)) problems.push(`Keyboard colour ${index + 1}: colour must be 8 hex digits`);
  });
  return problems;
}

// `onChange` updates the XML preview and export checks.
export function renderKeyColorsEditor(container, project, onChange) {
  const rerender = () => renderKeyColorsEditor(container, project, onChange);
  const colors = project.ui.keyColors;

  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent =
    'Colours keys on the plugin\'s on-screen keyboard (strongest on white keys). Once any colour is set, the plugin ' +
    'stops highlighting your mapped keys itself, so colour every key that should stand out, including the playable ' +
    'range. With none, the plugin highlights the mapped keys as usual.';

  const list = document.createElement('div');
  colors.forEach((row, index) => {
    const line = document.createElement('p');
    const noteInput = (key) => {
      const input = document.createElement('input');
      input.type = 'number';
      input.min = 0;
      input.max = 127;
      input.step = 1;
      input.className = 'envelope-input';
      input.value = row[key] ?? '';
      const name = document.createElement('span');
      const showName = () => {
        const note = row[key];
        name.textContent = Number.isInteger(note) && note >= 0 && note <= 127 ? ` ${midiToNoteName(note)}` : '';
      };
      showName();
      input.addEventListener('input', () => {
        row[key] = input.value === '' ? null : Number(input.value);
        showName();
        onChange();
      });
      const label = document.createElement('label');
      label.className = 'effect-field';
      label.append(key === 'loNote' ? 'Low ' : 'High ', input, name);
      return label;
    };
    // The picker has no transparency, so the alpha is always FF (solid).
    const colour = document.createElement('input');
    colour.type = 'color';
    colour.value = `#${row.color.slice(2).toLowerCase()}`;
    colour.addEventListener('input', () => {
      row.color = `FF${colour.value.slice(1).toUpperCase()}`;
      onChange();
    });
    const remove = document.createElement('button');
    remove.textContent = 'Remove';
    remove.addEventListener('click', () => {
      colors.splice(index, 1);
      rerender();
      onChange();
    });
    line.append(`${index + 1}. `, noteInput('loNote'), noteInput('hiNote'), colour, ' ', remove);
    list.append(line);
  });

  const buttons = document.createElement('p');
  const add = document.createElement('button');
  add.textContent = 'Add range';
  add.addEventListener('click', () => {
    colors.push({ loNote: 60, hiNote: 60, color: RANGE_COLOUR });
    rerender();
    onChange();
  });
  const fill = document.createElement('button');
  fill.textContent = 'Fill from instrument';
  fill.title = 'One range per run of mapped keys (blue) and one per keyswitch (orange). Replaces the list.';
  fill.addEventListener('click', () => {
    if (colors.length > 0 && !confirm('Replace the keyboard colours with ones from the instrument?')) return;
    colors.splice(0, colors.length, ...keyColorsFromInstrument(project));
    rerender();
    onChange();
  });
  buttons.append(add, ' ', fill);

  container.replaceChildren(hint, list, buttons);
}
