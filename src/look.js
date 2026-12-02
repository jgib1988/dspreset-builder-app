// The look of the default panels and knobs, shared by all of them: colours
// with opacity (docs: fillColor/borderColor on <rectangle>, textColor on
// <label>, trackForegroundColor/trackBackgroundColor/textColor on
// <labeled-knob>; all 8-digit ARGB, where the first two digits are the
// opacity). Tested with test-samples/ColorTest A–C.
//
// project.ui.look: each value an ARGB string, or null for the knob tracks
// to keep the plugin's own colours (not written). The defaults are the look
// the app always had.

export const LOOK_DEFAULTS = {
  panelFill: 'FF333333',
  panelBorder: 'FF555555',
  panelTitle: 'FFFFFFFF',
  knobLabel: 'FFFFFFFF',
  knobTrack: null,
  knobTrackBackground: null,
};

const FIELDS = [
  { key: 'panelFill', label: 'Panel fill' },
  { key: 'panelBorder', label: 'Panel border' },
  { key: 'panelTitle', label: 'Panel title' },
  { key: 'knobLabel', label: 'Knob label' },
  { key: 'knobTrack', label: 'Knob track (value)', optional: true, start: 'FF4FA3FF' },
  { key: 'knobTrackBackground', label: 'Knob track (rest)', optional: true, start: 'FF555555' },
];

// Saved projects from before this setting get the defaults for any missing value.
export function lookOf(project) {
  return { ...LOOK_DEFAULTS, ...project.ui.look };
}

// An ARGB string as SVG colour and opacity, for the preview.
export function svgColour(argb) {
  return { colour: `#${argb.slice(2)}`, opacity: Number((parseInt(argb.slice(0, 2), 16) / 255).toFixed(3)) };
}

// Extra attributes for a <labeled-knob>: its track colours, when set.
export function knobTrackAttributes(project) {
  const look = lookOf(project);
  return (
    (look.knobTrack ? ` trackForegroundColor="${look.knobTrack}"` : '') +
    (look.knobTrackBackground ? ` trackBackgroundColor="${look.knobTrackBackground}"` : '')
  );
}

export function checkLook(project) {
  const look = lookOf(project);
  return FIELDS.filter(({ key }) => look[key] !== null && !/^[0-9A-F]{8}$/.test(look[key])).map(
    ({ label }) => `Look: ${label} must be 8 hex digits`,
  );
}

// The Look rows in the Controls box: a colour and an opacity for each part.
// `redraw` redraws the preview, `rerender` the whole box, `onChange` the XML.
export function renderLookEditor(project, redraw, rerender, onChange) {
  project.ui.look = lookOf(project);
  const look = project.ui.look;
  const box = document.createElement('div');
  const heading = document.createElement('h3');
  heading.textContent = 'Look';
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent =
    'Colours for every panel and knob (sliders too). Opacity 0% is invisible, 100% solid; a see-through panel ' +
    'shows the background image behind it. The knob track is the ring round a knob (or a slider\'s bar): the ' +
    'value part and the rest. Left unticked, the plugin\'s own track colours are used (the preview shows grey). ' +
    'A knob image replaces the track. The knob itself has no colour setting.';
  const changed = () => {
    redraw();
    onChange();
  };

  const rows = document.createElement('div');
  for (const { key, label, optional, start } of FIELDS) {
    const row = document.createElement('p');
    row.className = 'look-row';
    const name = document.createElement('span');
    name.className = 'look-name';
    name.textContent = label;
    row.append(name);
    if (optional) {
      const use = document.createElement('input');
      use.type = 'checkbox';
      use.checked = look[key] !== null;
      use.title = 'Untick to use the plugin\'s own colour';
      use.addEventListener('change', () => {
        look[key] = use.checked ? start : null;
        rerender();
        onChange();
      });
      row.append(use, ' ');
    }
    if (look[key] !== null) {
      const colour = document.createElement('input');
      colour.type = 'color';
      colour.value = `#${look[key].slice(2).toLowerCase()}`;
      colour.addEventListener('input', () => {
        look[key] = look[key].slice(0, 2) + colour.value.slice(1).toUpperCase();
        changed();
      });
      // Opacity in percent, written as the alpha byte (00–FF).
      const opacity = document.createElement('input');
      opacity.type = 'range';
      opacity.min = 0;
      opacity.max = 100;
      opacity.value = Math.round((parseInt(look[key].slice(0, 2), 16) / 255) * 100);
      const percent = document.createElement('span');
      percent.className = 'look-percent';
      percent.textContent = `${opacity.value}%`;
      opacity.addEventListener('input', () => {
        const alpha = Math.round((Number(opacity.value) / 100) * 255).toString(16).toUpperCase().padStart(2, '0');
        look[key] = alpha + look[key].slice(2);
        percent.textContent = `${opacity.value}%`;
        changed();
      });
      row.append(colour, ' Opacity ', opacity, ' ', percent);
    } else {
      row.append('plugin\'s own');
    }
    rows.append(row);
  }

  const reset = document.createElement('button');
  reset.textContent = 'Reset look';
  reset.addEventListener('click', () => {
    project.ui.look = { ...LOOK_DEFAULTS };
    rerender();
    onChange();
  });
  const resetRow = document.createElement('p');
  resetRow.append(reset);

  box.append(heading, hint, rows, resetRow);
  return box;
}
