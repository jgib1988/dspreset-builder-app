// Free UI elements: images, animated images, text, lines and oscilloscopes,
// placed anywhere in the plugin's window (docs: <image>, <multiFrameImage>,
// <label>, <line>, <oscilloscope>, all under <tab>). They only display
// something: no bindings. Tested with test-samples/ElementTest (A–D).
//
// The list is project.ui.elements, in drawing order. Each element has a
// `type`, a `front` flag and its own fields (TYPES below). The plugin draws
// elements in the order they're written and a panel's rectangle covers
// whatever came before it (ElementTest B), so elements behind panels are
// written before the panels and elements in front after them.

const TYPES = {
  image: {
    label: 'Image',
    create: (project) => ({ x: 8, y: 8, width: 100, height: 100, path: project.imageFiles[0] ?? '', aspect: 'preserve', opacity: 1, front: false }),
  },
  animation: {
    label: 'Animated image',
    create: (project) => ({
      x: 8, y: 8, width: 64, height: 64, path: project.imageFiles[0] ?? '', numFrames: 8, frameRate: 12,
      orientation: 'vertical', playbackMode: 'forward_loop', opacity: 1, front: true,
    }),
  },
  label: {
    label: 'Text',
    create: () => ({
      x: 8, y: 8, width: 200, height: 30, text: 'Text', textSize: 16, textColor: 'FFFFFFFF', hAlign: 'left',
      orientation: 'horizontal', outline: false, outlineColor: 'FF000000', outlineWidth: 1, front: true,
    }),
  },
  line: {
    label: 'Line',
    create: () => ({ x1: 8, y1: 8, x2: 208, y2: 8, lineColor: 'FFFFFFFF', lineThickness: 1, front: true }),
  },
  scope: {
    label: 'Oscilloscope',
    create: () => ({
      x: 8, y: 8, width: 300, height: 80, backgroundColor: 'FF101010', waveColor: 'FF00FF88', lineThickness: 1.5,
      showCenterLine: true, front: true,
    }),
  },
};

// Docs values (aspectRatioMode, playbackMode, hAlign, orientation).
const ASPECTS = { preserve: 'Keep shape', stretch: 'Stretch to fill' };
const PLAYBACK_MODES = {
  forward_loop: 'Loop',
  forward_once: 'Play once',
  reverse_loop: 'Loop backwards',
  reverse_once: 'Play once backwards',
  ping_pong_loop: 'Back and forth',
  stopped: 'Stopped',
};
const ORIENTATIONS = { vertical: 'Frames stacked downwards', horizontal: 'Frames side by side' };
const H_ALIGNS = { left: 'Left', center: 'Centre', right: 'Right' };
const TEXT_ORIENTATIONS = { horizontal: 'Horizontal', vertical_up: 'Upwards', vertical_down: 'Downwards' };
const MAX_FRAME_RATE = 24; // docs: "The maximum supported frame rate is 24"

export function newElement(project, type) {
  return { type, ...TYPES[type].create(project) };
}

// The box an element covers (a line's from its two ends).
function bounds(element) {
  if (element.type === 'line') {
    const x = Math.min(element.x1, element.x2);
    const y = Math.min(element.y1, element.y2);
    return { x, y, width: Math.abs(element.x2 - element.x1), height: Math.abs(element.y2 - element.y1) };
  }
  return { x: element.x, y: element.y, width: element.width, height: element.height };
}

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

// Export checks, by element number (1-based, list order).
export function checkElements(project) {
  const problems = [];
  project.ui.elements.forEach((element, index) => {
    const name = `Element ${index + 1} (${TYPES[element.type].label})`;
    const fields = element.type === 'line' ? ['x1', 'y1', 'x2', 'y2'] : ['x', 'y', 'width', 'height'];
    if (!fields.every((key) => isNumber(element[key]))) problems.push(`${name}: position and size must be numbers`);
    else if (element.type !== 'line' && (element.width <= 0 || element.height <= 0)) problems.push(`${name}: width and height must be above 0`);
    if ('path' in element) {
      if (!element.path) problems.push(`${name}: choose an image`);
      else if (!project.imageFiles.includes(element.path)) problems.push(`${name}: "${element.path}" is not in the picked folder`);
    }
    if ('opacity' in element && !(isNumber(element.opacity) && element.opacity >= 0 && element.opacity <= 1)) {
      problems.push(`${name}: opacity must be from 0 to 1`);
    }
    if (element.type === 'animation') {
      if (!(Number.isInteger(element.numFrames) && element.numFrames >= 1)) problems.push(`${name}: frames must be a whole number, at least 1`);
      if (!(isNumber(element.frameRate) && element.frameRate > 0 && element.frameRate <= MAX_FRAME_RATE)) {
        problems.push(`${name}: frame rate must be above 0 and at most ${MAX_FRAME_RATE}`);
      }
    }
    if (element.type === 'label') {
      if (!element.text) problems.push(`${name}: enter some text`);
      if (!(isNumber(element.textSize) && element.textSize > 0)) problems.push(`${name}: text size must be above 0`);
      if (element.outline && !(isNumber(element.outlineWidth) && element.outlineWidth > 0)) problems.push(`${name}: outline width must be above 0`);
    }
    if ('lineThickness' in element && !(isNumber(element.lineThickness) && element.lineThickness > 0)) {
      problems.push(`${name}: line thickness must be above 0`);
    }
  });
  return problems;
}

// XML lines for the elements in front of (front = true) or behind the panels.
export function elementLines(project, front, escapeXml) {
  const opacity = (e) => (e.opacity !== 1 ? ` opacity="${e.opacity}"` : '');
  const box = (e) => `x="${e.x}" y="${e.y}" width="${e.width}" height="${e.height}"`;
  const lines = [];
  for (const e of project.ui.elements.filter((element) => element.front === front)) {
    if (e.type === 'image') {
      lines.push(`      <image ${box(e)} path="${escapeXml(e.path)}" aspectRatioMode="${e.aspect}"${opacity(e)}/>`);
    } else if (e.type === 'animation') {
      lines.push(
        `      <multiFrameImage ${box(e)} path="${escapeXml(e.path)}" numFrames="${e.numFrames}" frameRate="${e.frameRate}"` +
          ` sourceFormat="${e.orientation}_image_strip" playbackMode="${e.playbackMode}"${opacity(e)}/>`,
      );
    } else if (e.type === 'label') {
      // Text colours without "#", like the panel titles (docs' label examples).
      lines.push(
        `      <label ${box(e)} text="${escapeXml(e.text)}" textColor="${e.textColor}" textSize="${e.textSize}"` +
          ` hAlign="${e.hAlign}"` +
          (e.orientation !== 'horizontal' ? ` orientation="${e.orientation}"` : '') +
          (e.outline ? ` outlineColor="${e.outlineColor}" outlineWidth="${e.outlineWidth}"` : '') +
          '/>',
      );
    } else if (e.type === 'line') {
      lines.push(
        `      <line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" lineColor="#${e.lineColor}" lineThickness="${e.lineThickness}"/>`,
      );
    } else if (e.type === 'scope') {
      lines.push(
        `      <oscilloscope ${box(e)} backgroundColor="#${e.backgroundColor}" waveColor="#${e.waveColor}"` +
          ` lineThickness="${e.lineThickness}" showCenterLine="${e.showCenterLine}"/>`,
      );
    }
  }
  return lines;
}

// Preview: SVG nodes for the elements in front of or behind the panels, each
// draggable. `make(tag, attributes, text)` builds an SVG node; `imageUrl`
// gives an image's local URL (null until the folder is picked this session).
export function elementPreviewNodes(project, front, make, imageUrl, onDragStart) {
  const nodes = [];
  project.ui.elements.forEach((element, index) => {
    if (element.front !== front) return;
    // While a position or size box is empty (the export check reports it),
    // leave the element out rather than draw it from missing numbers.
    const boxFields = element.type === 'line' ? ['x1', 'y1', 'x2', 'y2'] : ['x', 'y', 'width', 'height'];
    if (!boxFields.every((key) => isNumber(element[key]))) return;
    // Other empty number boxes are drawn with their defaults.
    const e = {
      ...element,
      opacity: isNumber(element.opacity) ? element.opacity : 1,
      textSize: isNumber(element.textSize) ? element.textSize : 16,
      outlineWidth: isNumber(element.outlineWidth) ? element.outlineWidth : 1,
      lineThickness: isNumber(element.lineThickness) ? element.lineThickness : 1,
    };
    const group = make('g', { class: 'preview-element' });
    group.addEventListener('pointerdown', (event) => onDragStart(event, element));
    const url = 'path' in e ? imageUrl(e.path) : null;
    const missingImage = () => {
      group.append(make('rect', { x: e.x, y: e.y, width: e.width, height: e.height, class: 'preview-element-box' }));
      group.append(make('text', { x: e.x + 4, y: e.y + 14, class: 'preview-label-left' }, `${index + 1}. ${e.path || 'no image'}`));
    };
    if (e.type === 'image') {
      if (!url) missingImage();
      else {
        group.append(make('image', {
          href: url, x: e.x, y: e.y, width: e.width, height: e.height, opacity: e.opacity,
          preserveAspectRatio: e.aspect === 'stretch' ? 'none' : 'xMidYMid meet',
        }));
      }
    } else if (e.type === 'animation') {
      if (!url) missingImage();
      else {
        // The first frame: the whole strip drawn at frame size, clipped by a
        // frame-sized viewport.
        const frames = Math.max(1, e.numFrames || 1);
        const frame = make('svg', { x: e.x, y: e.y, width: e.width, height: e.height, viewBox: `0 0 ${e.width} ${e.height}`, opacity: e.opacity });
        frame.append(make('image', {
          href: url, x: 0, y: 0, preserveAspectRatio: 'none',
          width: e.orientation === 'horizontal' ? e.width * frames : e.width,
          height: e.orientation === 'vertical' ? e.height * frames : e.height,
        }));
        group.append(frame);
      }
    } else if (e.type === 'label') {
      // An invisible box to drag by, then the text. The outline is drawn
      // outside the letters (stroke under the fill), like the plugin's.
      group.append(make('rect', { x: e.x, y: e.y, width: e.width, height: e.height, fill: 'transparent' }));
      const vertical = e.orientation !== 'horizontal';
      const along = vertical ? e.height : e.width;
      const anchor = { left: 'start', center: 'middle', right: 'end' }[e.hAlign];
      const offset = { left: 0, center: along / 2, right: along }[e.hAlign];
      const attributes = {
        'font-size': e.textSize, fill: `#${e.textColor.slice(2)}`, 'text-anchor': anchor, 'dominant-baseline': 'central',
        ...(e.outline ? { stroke: `#${e.outlineColor.slice(2)}`, 'stroke-width': e.outlineWidth * 2, 'paint-order': 'stroke', 'stroke-linejoin': 'round' } : {}),
      };
      if (!vertical) {
        group.append(make('text', { ...attributes, x: e.x + offset, y: e.y + e.height / 2 }, e.text));
      } else {
        // Laid out horizontally through the box's centre, then turned about
        // it: upwards reads bottom to top (left-aligned starts at the bottom),
        // downwards top to bottom.
        const cx = e.x + e.width / 2;
        const cy = e.y + e.height / 2;
        const angle = e.orientation === 'vertical_up' ? -90 : 90;
        group.append(make('text', { ...attributes, x: cx - along / 2 + offset, y: cy, transform: `rotate(${angle} ${cx} ${cy})` }, e.text));
      }
    } else if (e.type === 'line') {
      // A wider invisible line underneath makes thin lines easy to grab.
      group.append(make('line', { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, stroke: 'transparent', 'stroke-width': Math.max(10, e.lineThickness) }));
      group.append(make('line', {
        x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, stroke: `#${e.lineColor.slice(2)}`,
        'stroke-opacity': parseInt(e.lineColor.slice(0, 2), 16) / 255, 'stroke-width': e.lineThickness,
      }));
    } else if (e.type === 'scope') {
      group.append(make('rect', { x: e.x, y: e.y, width: e.width, height: e.height, fill: `#${e.backgroundColor.slice(2)}` }));
      if (e.showCenterLine) {
        group.append(make('line', { x1: e.x, y1: e.y + e.height / 2, x2: e.x + e.width, y2: e.y + e.height / 2, stroke: '#ffffff', 'stroke-opacity': 0.2 }));
      }
      // A made-up wave, to show the colour and thickness.
      const points = [];
      for (let i = 0; i <= 60; i++) {
        const t = i / 60;
        points.push(`${e.x + t * e.width},${e.y + e.height / 2 - Math.sin(t * Math.PI * 6) * e.height * 0.3}`);
      }
      group.append(make('polyline', { points: points.join(' '), fill: 'none', stroke: `#${e.waveColor.slice(2)}`, 'stroke-width': e.lineThickness }));
    }
    nodes.push(group);
  });
  return nodes;
}

// Moves an element (both ends of a line) by dx, dy from where it was when the
// drag started, kept inside the window.
export function moveElement(element, origin, dx, dy, ui) {
  const b = bounds(origin);
  const clampedX = Math.min(Math.max(b.x + dx, 0), Math.max(0, ui.width - b.width)) - b.x;
  const clampedY = Math.min(Math.max(b.y + dy, 0), Math.max(0, ui.height - b.height)) - b.y;
  if (element.type === 'line') {
    Object.assign(element, { x1: origin.x1 + clampedX, y1: origin.y1 + clampedY, x2: origin.x2 + clampedX, y2: origin.y2 + clampedY });
  } else {
    Object.assign(element, { x: origin.x + clampedX, y: origin.y + clampedY });
  }
}

// The Elements list under Controls. `redraw` redraws the preview only (keeps
// focus while typing), `rerender` rebuilds the whole Controls box, `onChange`
// updates the XML and export checks.
export function renderElementsEditor(project, redraw, rerender, onChange) {
  const box = document.createElement('div');
  const heading = document.createElement('h3');
  heading.textContent = 'Elements';
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent =
    'Images, animated images, text, lines and an oscilloscope (a live picture of the sound), placed anywhere. ' +
    'They only display something. Drag them in the preview or type a position. Behind panels: hidden where a ' +
    'panel covers them. Animated images use one picture holding every frame in a strip, at most 24 frames per ' +
    'second; the preview shows the first frame. Images come from the PNG and JPEG files in the picked folder.';

  const changed = () => {
    redraw();
    onChange();
  };
  const field = (labelText, input) => {
    const label = document.createElement('label');
    label.className = 'effect-field';
    label.append(labelText, input);
    return label;
  };
  const number = (element, key, { min, max, step = 1 } = {}) => {
    const input = document.createElement('input');
    input.type = 'number';
    input.className = 'envelope-input';
    input.step = step;
    if (min !== undefined) input.min = min;
    if (max !== undefined) input.max = max;
    input.value = element[key] ?? '';
    input.addEventListener('input', () => {
      element[key] = input.value === '' ? null : Number(input.value);
      changed();
    });
    return input;
  };
  const choice = (element, key, options) => {
    const select = document.createElement('select');
    for (const [value, text] of Object.entries(options)) select.append(new Option(text, value));
    if (!(element[key] in options)) select.append(new Option(`${element[key]} (not found)`, element[key]));
    select.value = element[key];
    select.addEventListener('change', () => {
      element[key] = select.value;
      changed();
    });
    return select;
  };
  // 8-digit ARGB; the picker has no transparency, so the alpha is kept.
  const colour = (element, key) => {
    const input = document.createElement('input');
    input.type = 'color';
    input.value = `#${element[key].slice(2).toLowerCase()}`;
    input.addEventListener('input', () => {
      element[key] = element[key].slice(0, 2) + input.value.slice(1).toUpperCase();
      changed();
    });
    return input;
  };
  const checkbox = (element, key) => {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = element[key];
    input.addEventListener('change', () => {
      element[key] = input.checked;
      changed();
    });
    return input;
  };
  const imageChoice = (element) => {
    const options = Object.fromEntries(project.imageFiles.map((path) => [path, path]));
    if (!element.path) options[''] = '(choose an image)';
    return choice(element, 'path', options);
  };

  const list = document.createElement('div');
  project.ui.elements.forEach((element, index) => {
    const row = document.createElement('p');
    row.className = 'element-row';
    const title = document.createElement('strong');
    title.textContent = `${index + 1}. ${TYPES[element.type].label} `;
    const parts = [title];
    if (element.type === 'line') {
      parts.push(field('From x ', number(element, 'x1')), field('y ', number(element, 'y1')), field('To x ', number(element, 'x2')), field('y ', number(element, 'y2')));
    } else {
      parts.push(
        field('x ', number(element, 'x')),
        field('y ', number(element, 'y')),
        field('Width ', number(element, 'width', { min: 1 })),
        field('Height ', number(element, 'height', { min: 1 })),
      );
    }
    if (element.type === 'image') {
      parts.push(field('Image ', imageChoice(element)), field('Fit ', choice(element, 'aspect', ASPECTS)), field('Opacity ', number(element, 'opacity', { min: 0, max: 1, step: 0.1 })));
    } else if (element.type === 'animation') {
      parts.push(
        field('Image ', imageChoice(element)),
        field('Strip ', choice(element, 'orientation', ORIENTATIONS)),
        field('Frames ', number(element, 'numFrames', { min: 1 })),
        field('Frames per second ', number(element, 'frameRate', { min: 1, max: MAX_FRAME_RATE })),
        field('Play ', choice(element, 'playbackMode', PLAYBACK_MODES)),
        field('Opacity ', number(element, 'opacity', { min: 0, max: 1, step: 0.1 })),
      );
    } else if (element.type === 'label') {
      const text = document.createElement('input');
      text.type = 'text';
      text.value = element.text;
      text.addEventListener('input', () => {
        element.text = text.value;
        changed();
      });
      parts.push(
        field('Text ', text),
        field('Size ', number(element, 'textSize', { min: 1 })),
        field('Colour ', colour(element, 'textColor')),
        field('Align ', choice(element, 'hAlign', H_ALIGNS)),
        field('Direction ', choice(element, 'orientation', TEXT_ORIENTATIONS)),
        field('Outline ', checkbox(element, 'outline')),
        field('Outline colour ', colour(element, 'outlineColor')),
        field('Outline width ', number(element, 'outlineWidth', { min: 1 })),
      );
    } else if (element.type === 'line') {
      parts.push(field('Colour ', colour(element, 'lineColor')), field('Thickness ', number(element, 'lineThickness', { min: 0.5, step: 0.5 })));
    } else if (element.type === 'scope') {
      parts.push(
        field('Background ', colour(element, 'backgroundColor')),
        field('Wave ', colour(element, 'waveColor')),
        field('Thickness ', number(element, 'lineThickness', { min: 0.5, step: 0.5 })),
        field('Centre line ', checkbox(element, 'showCenterLine')),
      );
    }
    const layer = document.createElement('select');
    layer.append(new Option('In front of panels', 'front'), new Option('Behind panels', 'behind'));
    layer.value = element.front ? 'front' : 'behind';
    layer.addEventListener('change', () => {
      element.front = layer.value === 'front';
      changed();
    });
    const remove = document.createElement('button');
    remove.textContent = 'Remove';
    remove.addEventListener('click', () => {
      project.ui.elements.splice(index, 1);
      rerender();
      onChange();
    });
    parts.push(layer, ' ', remove);
    row.append(...parts);
    list.append(row);
  });

  const addRow = document.createElement('p');
  addRow.append('Add: ');
  for (const type of Object.keys(TYPES)) {
    const button = document.createElement('button');
    button.textContent = TYPES[type].label;
    button.addEventListener('click', () => {
      project.ui.elements.push(newElement(project, type));
      rerender();
      onChange();
    });
    addRow.append(button, ' ');
  }

  box.append(heading, hint, list, addRow);
  return box;
}
