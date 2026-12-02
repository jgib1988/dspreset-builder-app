// XY pads: a box with a dot dragged in two directions, left–right moving one
// setting and up–down another (docs: <xyPad> with <x> and <y> bindings, each
// axis 0–1). Tested with test-samples/PadTest A–C: right and up raise the
// value, and the bindings work like a knob's (linear, or a table for log).
//
// project.ui.pads: [{ id, label, x, y }]. Each axis is shaped like a knob
// control ({ kind: 'knob', effectId, key, scale, minValue, maxValue }), so it
// uses the knobs' targets, ranges and bindings. Each pad has its own panel
// (key = its id), placed and dragged like the others.

import { CONTROL_SCALES, availableTargets, createControl, resolveTarget } from './ui.js';

// A new pad: pan left–right and volume up–down, which every instrument has.
export function newPad(project) {
  const used = project.ui.pads.map((pad) => Number(pad.id.slice(3)));
  const number = Math.max(0, ...used) + 1;
  return {
    id: `pad${number}`,
    label: `XY pad ${number}`,
    x: createControl(project, null, 'globalPan'),
    y: createControl(project, null, 'volume'),
  };
}

// Where an axis's current setting sits along the pad, 0–1 (log axes measured
// in ratio, like their knobs), or null if it can't be worked out.
export function axisPosition(project, axis) {
  const value = resolveTarget(project, axis)?.value;
  const { minValue: min, maxValue: max } = axis;
  if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max) || min === max) return null;
  const position =
    axis.scale === 'log' && min > 0 && value > 0 ? Math.log(value / min) / Math.log(max / min) : (value - min) / (max - min);
  return Math.min(Math.max(position, 0), 1);
}

// The settings an axis can move: every knob target (not buttons or menus).
function axisTargets(project) {
  return availableTargets(project)
    .map((group) => ({
      ...group,
      options: group.options.filter(({ key }) => createControl(project, group.effectId, key).kind === 'knob'),
    }))
    .filter((group) => group.options.length > 0);
}

// The XY pads list in the Controls box. `rerender` rebuilds the Controls box
// (layout and preview), `onChange` updates the XML and export checks.
export function renderPadsEditor(project, rerender, onChange) {
  const box = document.createElement('div');
  const heading = document.createElement('h3');
  heading.textContent = 'XY pads';
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent =
    'A box with a dot: dragging it left and right moves one setting, up and down another (right and up raise ' +
    'the value). Each pad gets its own panel, which you can drag in the preview like the others. The dot starts ' +
    'at the settings\' current values.';
  const groups = axisTargets(project);

  const axisRow = (pad, which, labelText) => {
    const axis = pad[which];
    const line = document.createElement('p');
    const target = document.createElement('select');
    for (const group of groups) {
      const optgroup = document.createElement('optgroup');
      optgroup.label = group.title;
      for (const { key, label } of group.options) optgroup.append(new Option(label, JSON.stringify({ effectId: group.effectId, key })));
      target.append(optgroup);
    }
    const current = JSON.stringify({ effectId: axis.effectId, key: axis.key });
    if (![...target.options].some((o) => o.value === current)) target.append(new Option('(setting removed)', current));
    target.value = current;
    target.addEventListener('change', () => {
      const { effectId, key } = JSON.parse(target.value);
      // A new setting starts with its own range and scale, like a new knob.
      pad[which] = createControl(project, effectId, key);
      rerender();
      onChange();
    });
    const scale = document.createElement('select');
    for (const [value, text] of Object.entries(CONTROL_SCALES)) scale.append(new Option(text, value));
    scale.value = axis.scale;
    scale.addEventListener('change', () => {
      axis.scale = scale.value;
      rerender();
      onChange();
    });
    const range = (key) => {
      const input = document.createElement('input');
      input.type = 'number';
      input.className = 'control-input';
      input.value = axis[key] ?? '';
      input.addEventListener('change', () => {
        axis[key] = input.value === '' ? null : Number(input.value);
        rerender(); // the dot moves
        onChange();
      });
      const label = document.createElement('label');
      label.className = 'effect-field';
      label.append(key === 'minValue' ? 'Min ' : 'Max ', input);
      return label;
    };
    line.append(labelText, target, ' ', scale, range('minValue'), range('maxValue'));
    return line;
  };

  const list = document.createElement('div');
  project.ui.pads.forEach((pad, index) => {
    const item = document.createElement('div');
    item.className = 'pad-item';
    const top = document.createElement('p');
    const name = document.createElement('input');
    name.className = 'control-label';
    name.value = pad.label;
    name.addEventListener('change', () => {
      pad.label = name.value;
      rerender(); // the panel's title and width
      onChange();
    });
    const remove = document.createElement('button');
    remove.textContent = 'Remove';
    remove.addEventListener('click', () => {
      project.ui.pads.splice(index, 1);
      rerender();
      onChange();
    });
    top.append('Name ', name, ' ', remove);
    item.append(top, axisRow(pad, 'x', 'Left–right: '), axisRow(pad, 'y', 'Up–down: '));
    list.append(item);
  });

  const add = document.createElement('button');
  add.textContent = 'Add XY pad';
  add.addEventListener('click', () => {
    project.ui.pads.push(newPad(project));
    rerender();
    onChange();
  });
  const addRow = document.createElement('p');
  addRow.append(add);

  box.append(heading, hint, list, addRow);
  return box;
}
