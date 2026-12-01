// Knob image: one filmstrip picture (KnobMan format: every frame of the knob
// in one strip) used by every Knob and Small knob control (docs:
// customSkinImage, customSkinNumFrames, customSkinImageOrientation,
// customSkinHoverImage, style="custom_skin_..._drag"). Tested with
// test-samples/SkinTest: it works on <labeled-knob> (the label stays), and a
// non-square size stretches the frames, so knobs keep their usual sizes.
// Sliders keep their normal look.
//
// project.ui.knobImage: { path, numFrames, orientation, hoverPath, drag };
// path '' means no image (ordinary knobs).

const ORIENTATIONS = { vertical: 'Frames stacked downwards', horizontal: 'Frames side by side' };
// Docs: custom_skin_vertical_drag, custom_skin_horizontal_drag,
// custom_skin_horizontal_vertical_drag.
const DRAGS = { vertical: 'Drag up and down', horizontal: 'Drag left and right', horizontal_vertical: 'Drag either way' };

export const KNOB_IMAGE_STYLES = ['knob', 'small'];

export function usesKnobImage(project, control) {
  return Boolean(project.ui.knobImage.path) && KNOB_IMAGE_STYLES.includes(control.style);
}

// The attributes a knob gets instead of its usual style.
export function knobImageAttributes(project, escapeXml) {
  const k = project.ui.knobImage;
  return (
    ` style="custom_skin_${k.drag}_drag" customSkinImage="${escapeXml(k.path)}" customSkinNumFrames="${k.numFrames}"` +
    (k.orientation === 'horizontal' ? ' customSkinImageOrientation="horizontal"' : '') +
    (k.hoverPath ? ` customSkinHoverImage="${escapeXml(k.hoverPath)}"` : '')
  );
}

export function checkKnobImage(project) {
  const k = project.ui.knobImage;
  if (!k.path) return [];
  const problems = [];
  for (const [path, label] of [[k.path, 'Knob image'], [k.hoverPath, 'Knob hover image']]) {
    if (path && !project.imageFiles.includes(path)) problems.push(`${label} "${path}" is not in the picked folder`);
  }
  // A wrong count gives a garbled knob (SkinTest D).
  if (!(Number.isInteger(k.numFrames) && k.numFrames >= 1)) problems.push('Knob image: frames must be a whole number, at least 1');
  return problems;
}

// Preview: the frame for the knob's starting point (`position` 0–1) inside
// the box, the whole strip drawn at frame size and clipped to one frame.
export function knobImageNode(project, make, url, box, position) {
  const k = project.ui.knobImage;
  const frames = Math.max(1, k.numFrames || 1);
  const index = Math.round(Math.min(Math.max(position, 0), 1) * (frames - 1));
  const node = make('svg', { ...box, viewBox: `0 0 ${box.width} ${box.height}` });
  const horizontal = k.orientation === 'horizontal';
  node.append(make('image', {
    href: url, preserveAspectRatio: 'none',
    x: horizontal ? -index * box.width : 0,
    y: horizontal ? 0 : -index * box.height,
    width: horizontal ? box.width * frames : box.width,
    height: horizontal ? box.height : box.height * frames,
  }));
  return node;
}

// The Knob image row in the Controls box. `imageUrl` gives a picked image's
// local URL (null until the folder is picked this session); it's used to
// count the frames when an image is chosen (frames assumed square).
export function renderKnobImageEditor(project, imageUrl, rerender, onChange) {
  const k = project.ui.knobImage;
  const box = document.createElement('div');
  const row = document.createElement('p');
  const field = (labelText, input) => {
    const label = document.createElement('label');
    label.className = 'effect-field';
    label.append(labelText, input);
    return label;
  };
  const imageSelect = (key, noneText) => {
    const select = document.createElement('select');
    select.append(new Option(noneText, ''));
    for (const path of project.imageFiles) select.append(new Option(path, path));
    if (k[key] && !project.imageFiles.includes(k[key])) select.append(new Option(`${k[key]} (not found)`, k[key]));
    select.value = k[key];
    return select;
  };
  const choice = (key, options) => {
    const select = document.createElement('select');
    for (const [value, text] of Object.entries(options)) select.append(new Option(text, value));
    select.value = k[key];
    select.addEventListener('change', () => {
      k[key] = select.value;
      rerender();
      onChange();
    });
    return select;
  };

  const image = imageSelect('path', '(none: ordinary knobs)');
  image.addEventListener('change', () => {
    k.path = image.value;
    const url = k.path ? imageUrl(k.path) : null;
    if (!url) {
      rerender();
      onChange();
      return;
    }
    // Count the frames from the picture's shape: a strip of square frames is
    // N times as long as it is wide.
    const picture = new Image();
    picture.addEventListener('load', () => {
      const { naturalWidth: w, naturalHeight: h } = picture;
      k.orientation = w > h ? 'horizontal' : 'vertical';
      k.numFrames = Math.max(1, Math.round(Math.max(w, h) / Math.min(w, h)));
      rerender();
      onChange();
    });
    picture.src = url;
  });
  row.append(field('Knob image ', image));

  if (k.path) {
    const frames = document.createElement('input');
    frames.type = 'number';
    frames.min = 1;
    frames.step = 1;
    frames.className = 'envelope-input';
    frames.value = k.numFrames ?? '';
    frames.addEventListener('input', () => {
      k.numFrames = frames.value === '' ? null : Number(frames.value);
      rerender();
      onChange();
    });
    const hover = imageSelect('hoverPath', '(none)');
    hover.addEventListener('change', () => {
      k.hoverPath = hover.value;
      onChange();
    });
    row.append(
      field('Frames ', frames),
      field('Strip ', choice('orientation', ORIENTATIONS)),
      field('Under the mouse ', hover),
      field('', choice('drag', DRAGS)),
    );
  }

  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent =
    'A picture of a knob in every position, in one strip (KnobMan format), used by every Knob and Small knob ' +
    '(sliders keep their usual look). Make each frame square: knobs are drawn about as wide as tall, and other ' +
    'shapes get squashed. Frames are counted from the picture when you choose it; a wrong count shows a garbled ' +
    'knob. "Under the mouse" is an optional second strip with the same frames, shown while the mouse is over a knob.';
  box.append(row, hint);
  return box;
}
