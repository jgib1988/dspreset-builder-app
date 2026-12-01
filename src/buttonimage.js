// Button images: pictures for every two-state button (effect and modulator
// On/Off, Mono/Poly, sequence Play), instead of the plugin's text buttons
// (docs: <button style="image"> with mainImage/hoverImage on each <state>).
// Tested with test-samples/ButtonTest A: pictures switch with the state,
// hover works, bigger pictures are scaled to the button's size.
//
// project.ui.buttonImage: { on, off, onHover, offHover } (paths, '' = none).
// Used only when both the On and Off pictures are set. Mono and a playing
// sequence use the On picture, Poly and a stopped sequence the Off one.

export function usesButtonImages(project) {
  const b = project.ui.buttonImage;
  return Boolean(b.on && b.off);
}

// The `style` attribute for a <button>.
export function buttonStyleAttribute(project) {
  return usesButtonImages(project) ? ' style="image"' : ' style="text"';
}

// Extra attributes for a <state>: its picture, and the hover one if set.
export function stateImageAttributes(project, on, escapeXml) {
  if (!usesButtonImages(project)) return '';
  const b = project.ui.buttonImage;
  const hover = on ? b.onHover : b.offHover;
  return ` mainImage="${escapeXml(on ? b.on : b.off)}"` + (hover ? ` hoverImage="${escapeXml(hover)}"` : '');
}

export function checkButtonImages(project) {
  const b = project.ui.buttonImage;
  const problems = [];
  if (Boolean(b.on) !== Boolean(b.off)) problems.push('Button images: choose both the On and Off pictures (buttons stay text until both are set)');
  for (const [key, label] of [['on', 'On'], ['off', 'Off'], ['onHover', 'On under the mouse'], ['offHover', 'Off under the mouse']]) {
    if (b[key] && !project.imageFiles.includes(b[key])) problems.push(`Button image (${label}) "${b[key]}" is not in the picked folder`);
  }
  return problems;
}

// The Button images row in the Controls box.
export function renderButtonImageEditor(project, rerender, onChange) {
  const b = project.ui.buttonImage;
  const box = document.createElement('div');
  const row = document.createElement('p');
  const select = (key, labelText) => {
    const input = document.createElement('select');
    input.append(new Option('(none)', ''));
    for (const path of project.imageFiles) input.append(new Option(path, path));
    if (b[key] && !project.imageFiles.includes(b[key])) input.append(new Option(`${b[key]} (not found)`, b[key]));
    input.value = b[key];
    input.addEventListener('change', () => {
      b[key] = input.value;
      rerender(); // the preview shows the pictures
      onChange();
    });
    const label = document.createElement('label');
    label.className = 'effect-field';
    label.append(labelText, input);
    return label;
  };
  row.append(select('on', 'Button On picture '), select('off', 'Off picture '));
  if (b.on || b.off) row.append(select('onHover', 'On under the mouse '), select('offHover', 'Off under the mouse '));
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent =
    'Pictures for every On/Off button (also Mono/Poly: Mono uses On; and sequence Play buttons: playing uses On), ' +
    'instead of text. Buttons are 50 × 18 pixels; a picture of another size is scaled to fit, so make it that ' +
    'shape (e.g. 100 × 36 for sharper edges). The pictures under the mouse are optional.';
  box.append(row, hint);
  return box;
}
