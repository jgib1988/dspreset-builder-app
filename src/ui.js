// The Controls section: knobs, sliders, on/off buttons, the articulation and
// glide mode menus, the Mono/Poly button, mix layer volumes and sequence
// Play buttons and Play menu shown in Decent Sampler's own window (docs: "The <ui> element"), each
// bound to a setting (docs: "Appendix B: The <binding> element"). Settings
// are instrument-wide ones, effect parameters and modulator settings.
//
// A control stores only what it targets and how it looks. Its starting value
// is read from the setting it controls, so the project stays the single
// source of truth. Controls are placed automatically (layoutControls):
// Global, Glide, Amp envelope, Articulation and Mixer panels first, then one per
// mix layer with its own knobs, then one panel per effect in chain order, one per per-note effect, one per bus
// (volume) and per bus effect, one per modulator, then
// the Arpeggiator panel, the Sequences panel (Play menu) and one panel per
// sequence (Play button, Rate).

import { EFFECT_BINDINGS, EFFECT_KINDS, NOTE_EFFECTS_TAG, visibleParams } from './effects.js';
import { articulationLabel, articulationVolume, mixLayerLabel, mixLayerSettings, mixLayerVolume, usedArticulations, usedMixLayers } from './mapping.js';
import { MODULATOR_BINDINGS, MODULATOR_KINDS, visibleFields } from './modulators.js';
import { ARP_NUMBERS, ARP_ORDERS } from './arpeggiator.js';
import { SLICE_GAPS, SLICE_GRIDS, sliceSettings } from './slicing.js';
import { elementPreviewNodes, moveElement, renderElementsEditor } from './elements.js';
import { knobImageNode, renderKnobImageEditor, usesKnobImage } from './knobimage.js';
import { renderButtonImageEditor, usesButtonImages } from './buttonimage.js';
import { axisPosition, renderPadsEditor } from './pads.js';
import { lookOf, renderLookEditor, svgColour } from './look.js';

// The window size is project.ui.width/height (new projects: the docs'
// recommended 812 × 375). The plugin never shows the window shorter than 375
// pixels (tested): a smaller height is just stretched, so it isn't offered.
export const MIN_UI_HEIGHT = 375;

// The plugin draws its keyboard over the bottom of the interface. At its
// smallest window it covers the bottom 160 pixels, whatever the height or
// width (docs: everything below y = 215 of a 375-high interface; tested at
// 375, 400 and 600 high with SizeTest O–Q). Controls below this line can be
// hidden.
export const KEYBOARD_HEIGHT = 160;
// The picked folder's images by path, for this session only (like the audio
// in waveform.js), so the preview can show the background image. Read
// locally, never uploaded. After loading a project, the folder has to be
// picked again to see it.
const imageFiles = new Map();
const imageUrls = new Map();
export function setImageFiles(images) {
  for (const url of imageUrls.values()) URL.revokeObjectURL(url);
  imageFiles.clear();
  imageUrls.clear();
  for (const { path, file } of images) imageFiles.set(path, file);
}
function imageUrl(path) {
  if (!imageFiles.has(path)) return null;
  if (!imageUrls.has(path)) imageUrls.set(path, URL.createObjectURL(imageFiles.get(path)));
  return imageUrls.get(path);
}

// The background image (bgImage) covers the plugin's whole window, including
// its top bar (BROWSE, VOLUME…), but controls start below that bar. So at the
// smallest window the image is drawn this many UI pixels higher than the
// controls: image row = UI row + 50 (measured from a plugin screenshot of
// ImageTest H at the smallest window).
export const TOP_BAR_HEIGHT = 50;

export function keyboardTop(ui) {
  return ui.height - KEYBOARD_HEIGHT;
}

// Targets with effectId null, in the order they're laid out: the Global
// panel's, then the Amp envelope panel's. `range` is a new control's
// min/max; `valid` is what the setting itself allows (docs give no upper
// limit for envelope times or volume).
const AMP_TARGETS = [
  { key: 'volume', label: 'Volume', parameter: 'AMP_VOLUME', range: [0, 1], valid: [0, Infinity] },
  { key: 'velocityTracking', label: 'Vel track', parameter: 'AMP_VEL_TRACK', range: [0, 1], valid: [0, 1] },
  // The docs give no range for tuning; ±48 matches the Global section's check.
  { key: 'globalTuning', label: 'Tuning', parameter: 'GLOBAL_TUNING', range: [-12, 12], valid: [-48, 48] },
  { key: 'globalPan', label: 'Pan', parameter: 'PAN', range: [-100, 100], valid: [-100, 100] },
  // type="amp" as in the docs' table (type="general", as in their example, also works).
  { key: 'glideTime', label: 'Glide', parameter: 'GLIDE_TIME', range: [0, 2], valid: [0, Infinity] },
  { key: 'attack', label: 'Attack', parameter: 'ENV_ATTACK', range: [0, 10], valid: [0, Infinity] },
  { key: 'decay', label: 'Decay', parameter: 'ENV_DECAY', range: [0, 10], valid: [0, Infinity] },
  { key: 'sustain', label: 'Sustain', parameter: 'ENV_SUSTAIN', range: [0, 1], valid: [0, 1] },
  { key: 'release', label: 'Release', parameter: 'ENV_RELEASE', range: [0, 10], valid: [0, Infinity] },
  { key: 'attackCurve', label: 'Atk curve', parameter: 'ENV_ATTACK_CURVE', range: [-100, 100], valid: [-100, 100] },
  { key: 'decayCurve', label: 'Dec curve', parameter: 'ENV_DECAY_CURVE', range: [-100, 100], valid: [-100, 100] },
  { key: 'releaseCurve', label: 'Rel curve', parameter: 'ENV_RELEASE_CURVE', range: [-100, 100], valid: [-100, 100] },
];

// A mix layer's own knobs (docs: type="amp" level="group"; tested in the
// plugin with groupTags="mixN" and with groupIndex). Pan and tuning move
// all the layer's groups, release ones too, as groupPan and groupTuning do.
// The envelope ones only work while the layer has its own envelope.
const LAYER_TARGETS = [
  { key: 'pan', label: 'Pan', parameter: 'PAN', range: [-100, 100], valid: [-100, 100] },
  // ±48 matches the Mix layers section's check.
  { key: 'tuning', label: 'Tuning', parameter: 'GROUP_TUNING', range: [-12, 12], valid: [-48, 48] },
  { key: 'attack', label: 'Attack', parameter: 'ENV_ATTACK', range: [0, 10], valid: [0, Infinity], envelope: true },
  { key: 'decay', label: 'Decay', parameter: 'ENV_DECAY', range: [0, 10], valid: [0, Infinity], envelope: true },
  { key: 'sustain', label: 'Sustain', parameter: 'ENV_SUSTAIN', range: [0, 1], valid: [0, 1], envelope: true },
  { key: 'release', label: 'Release', parameter: 'ENV_RELEASE', range: [0, 10], valid: [0, Infinity], envelope: true },
];
const LAYER_ENVELOPE_KEYS = LAYER_TARGETS.filter((t) => t.envelope).map((t) => t.key);

// Starting settings for new controls on some effect parameters: a log
// scale for ones that span a wide range (log needs a min above 0), and a
// narrower range for delay stereo offset. Anything else starts linear over
// the parameter's full range. Keyed by setting, or by "kind.setting" for
// one effect only (both distortions have a drive; the compressor and the
// wave folder both have a threshold).
const EFFECT_CONTROL_DEFAULTS = {
  // Every frequency and cutoff: log, so each part of the knob covers the
  // same number of octaves.
  frequency: { scale: 'log', min: 20 }, // filter cutoff, EQ frequency
  centerFrequency: { scale: 'log', min: 20 },
  feedbackCutoff: { scale: 'log' },
  delayTime: { scale: 'log', min: 0.01 },
  attack: { scale: 'log' }, // compressor, 0.1–200 ms
  release: { scale: 'log' }, // compressor, 5–2000 ms
  stereoOffset: { min: -1, max: 1 },
  // Drive is input gain (×1000 = +60 dB), so the full range is far too loud
  // for a knob: log over a narrower range (the docs' example knob stops at 40).
  'wave_shaper.drive': { scale: 'log', max: 40 },
  'wave_folder.drive': { scale: 'log', max: 20 },
  // Above 1 the folded signal gets very loud; the docs' example knob uses 0–1.
  'wave_folder.threshold': { max: 1 },
};

// Starting settings for new controls on modulator settings whose own range
// has no top (rates and times), or that span a wide range (rates, log).
const MODULATOR_CONTROL_DEFAULTS = {
  frequency: { scale: 'log', min: 0.05, max: 20 },
  delayTime: { max: 5 },
  attack: { max: 10 },
  decay: { max: 10 },
  release: { max: 10 },
};

// How a control's movement maps to the setting. Decent Sampler has no log
// option, so a log control runs 0–1 and its binding uses a translation
// table (docs: Appendix B, "Translation Modes").
export const CONTROL_SCALES = { linear: 'Linear', log: 'Log' };

// Global targets, stored directly on the project (the rest are envelope
// values), with the setting's name in the Global section for messages.
const INSTRUMENT_SETTINGS = {
  volume: 'Volume',
  velocityTracking: 'Velocity tracking',
  globalTuning: 'Tuning',
  globalPan: 'Pan',
  glideTime: 'Glide time',
};

// Panels for controls with effectId null. A control's panel is its effect's
// id, or one of these.
const SECTION_TITLES = {
  global: 'Global',
  glide: 'Glide',
  amp: 'Amp envelope',
  articulation: 'Articulation',
  mixer: 'Mixer',
  arpeggiator: 'Arpeggiator',
  sequences: 'Sequences',
};

// Arpeggiator knobs (docs: arpeggiator tutorial; tested in the plugin), by
// the setting's key in project.arpeggiator: a new knob's range, and the
// binding parameter. The key's 'arp' prefix keeps them apart from others.
const ARP_KNOBS = {
  octaveRange: { label: 'Octaves', parameter: 'ARP_OCTAVE_RANGE', range: [1, 4] },
  stepCount: { label: 'Steps', parameter: 'ARP_STEP_COUNT', range: [1, 16] },
  gateLength: { label: 'Gate', parameter: 'ARP_GATE_LENGTH', range: [0.05, 1.5] },
  rateMultiplier: { label: 'Rate x', parameter: 'ARP_RATE_MULTIPLIER', range: [0.25, 4] },
  overrideBpm: { label: 'BPM', parameter: 'ARP_OVERRIDE_BPM', range: [30, 300] },
};
const arpKnobKey = (setting) => `arp${setting[0].toUpperCase()}${setting.slice(1)}`;
const ARP_BINDING = 'type="arpeggiator" level="instrument"';
function sectionKey({ effectId, key }) {
  if (effectId !== null) return effectId;
  const slice = sliceSetting(key);
  if (slice) return `slice:${slice.name}`;
  if (key === 'articulation' || articulationNumber(key) !== null) return 'articulation';
  if (key === 'glideMode' || key === 'monophonic') return 'glide';
  if (key === 'sequenceMenu') return 'sequences';
  if (key.startsWith('arp')) return 'arpeggiator';
  if (mixLayerNumber(key) !== null) return 'mixer';
  const layer = layerSetting(key);
  if (layer) return `layer${layer.mixLayer}`;
  return key in INSTRUMENT_SETTINGS ? 'global' : 'amp';
}

// Control looks (docs: the `style` attribute). Sizes are in UI pixels and
// include the built-in label. `style: null` means the docs' default knob.
export const CONTROL_STYLES = {
  knob: { label: 'Knob', style: null, width: 70, height: 80 },
  // The same knob drawn smaller; 50 × 64 is about the smallest whose label
  // still reads well in the plugin (SizeTest D).
  small: { label: 'Small knob', style: null, width: 50, height: 64 },
  vertical: { label: 'Vertical slider', style: 'linear_vertical', width: 56, height: 80 },
  horizontal: { label: 'Horizontal slider', style: 'linear_horizontal', width: 130, height: 44 },
};

// Panel layout, in UI pixels.
const MARGIN = 8; // around and between panels
const PAD = 6; // inside a panel
const GAP = 6; // between controls
const TITLE_HEIGHT = 20;
const ROW_HEIGHT = 80; // row height of a panel without knobs (button or menu only)
const BUTTON = { width: 50, height: 18 };
const MENU = { width: 160, height: 26 };
const PAD_BOX = { width: 200, height: 120 }; // an XY pad inside its panel (pads.js)
const SNAP = 8; // dragged panels snap to this grid
// A panel with a menu and knobs (e.g. Arpeggiator) is taller: menu, then knobs.
const MENU_ROW = MENU.height + GAP;

// A slice control's key is 'slice:', the setting and the sample name, e.g.
// 'slice:gaps:Break'. Returns { setting, name }, or null for other keys.
function sliceSetting(key) {
  const match = /^slice:(envelope|gaps|grid):([\s\S]*)$/.exec(key);
  return match ? { setting: match[1], name: match[2] } : null;
}
const SLICE_CONTROL_LABELS = { envelope: 'Slice env', gaps: 'Gaps', grid: 'Grid' };

// An articulation volume control's key is 'art' and its number, e.g. 'art2'.
// Returns the number, or null for other keys.
function articulationNumber(key) {
  const match = /^art(\d+)$/.exec(key);
  return match ? Number(match[1]) : null;
}

// A mix layer volume control's key is 'mix' and the layer number, e.g.
// 'mix2'. Returns the number, or null for other keys.
function mixLayerNumber(key) {
  const match = /^mix(\d+)$/.exec(key);
  return match ? Number(match[1]) : null;
}

// A mix layer's own knob's key is 'mix', the layer number and the setting,
// e.g. 'mix2pan'. Returns { mixLayer, setting }, or null for other keys.
function layerSetting(key) {
  const match = /^mix(\d+)(pan|tuning|attack|decay|sustain|release|send)$/.exec(key);
  return match ? { mixLayer: Number(match[1]), setting: match[2] } : null;
}

// The panel title for a mix layer's own knobs, e.g. "Mix layer 2 (Room)".
function layerTitle(project, mixLayer) {
  return `Mix layer ${mixLayer} (${mixLayerLabel(project, mixLayer)})`;
}

// The name shown for an effect or modulator, in the plugin's panels and in
// the app: its kind, numbered when there are several of the same kind
// (e.g. "LFO 1", "LFO 2"), in list order. Per-note effects say so, e.g.
// "Note filter".
export function ownerTitle(project, owner) {
  // A sequence's panel is titled with its name.
  if (project.sequences.includes(owner)) return owner.name.trim() || owner.id;
  // A bus's panel (its volume) is titled with its name; its effects with
  // the bus name and their kind, e.g. "Reverb bus: Reverb".
  if (project.buses.includes(owner)) return busName(owner);
  const bus = project.buses.find((b) => b.effects.includes(owner));
  const list = bus ? bus.effects : [project.effects, project.noteEffects, project.modulators].find((l) => l.includes(owner));
  const isModulator = list === project.modulators;
  let label = (isModulator ? MODULATOR_KINDS : EFFECT_KINDS)[owner.kind].label;
  if (list === project.noteEffects) label = `Note ${label.toLowerCase()}`;
  if (bus) label = `${busName(bus)}: ${label}`;
  const same = list.filter((o) => o.kind === owner.kind);
  return same.length > 1 ? `${label} ${same.indexOf(owner) + 1}` : label;
}

// A bus's name for titles and menus.
export function busName(bus) {
  return bus.name.trim() || bus.id;
}

// Effects on the instrument's mixed sound and on buses.
export function instrumentEffects(project) {
  return [...project.effects, ...project.buses.flatMap((bus) => bus.effects)];
}

// What a control points at, or null if that setting no longer exists.
// `effectId` is null for Global and Amp envelope targets.
export function resolveTarget(project, { effectId, key }) {
  // The articulation menu (key switching). Only there with two or more
  // articulations to choose between.
  if (effectId === null && key === 'articulation') {
    const articulations = usedArticulations(project);
    if (articulations.length < 2) return null;
    return {
      key,
      label: 'Menu',
      order: 0,
      sectionTitle: SECTION_TITLES.articulation,
      options: articulations.map((n) => ({ articulation: n, name: articulationLabel(project, n) })),
      needsEnvelope: false,
      needsValue: null,
      applies: true,
    };
  }
  // The Glide panel: the glide mode menu (docs: GLIDE_MODE, with the mode's
  // name) and the Mono/Poly button (docs: TAG_POLYPHONY on the mono tags).
  if (effectId === null && key === 'glideMode') {
    return {
      key,
      label: 'Mode',
      order: 0,
      sectionTitle: SECTION_TITLES.glide,
      value: project.glideMode,
      bindingTarget: 'type="amp" level="instrument" position="0"',
      parameter: 'GLIDE_MODE',
      options: [
        { name: 'Legato', value: 'legato' },
        { name: 'Always', value: 'always' },
        { name: 'Off', value: 'off' },
      ],
      needsEnvelope: false,
      needsValue: null,
      applies: true,
    };
  }
  if (effectId === null && key === 'monophonic') {
    return {
      key,
      label: 'Mono/Poly',
      order: 0,
      sectionTitle: SECTION_TITLES.glide,
      value: project.monophonic,
      needsEnvelope: false,
      needsValue: null,
      applies: true,
    };
  }
  // The Arpeggiator panel: an On/Off button, the Order menu and knobs. Only
  // there while the preset includes an arpeggiator.
  if (effectId === null && key.startsWith('arp')) {
    if (!project.arpeggiator.included) return null;
    const arp = project.arpeggiator;
    const common = { sectionTitle: SECTION_TITLES.arpeggiator, bindingTarget: ARP_BINDING, needsEnvelope: false, needsValue: null, applies: true };
    if (key === 'arpEnabled') return { ...common, key, label: 'On/off', parameter: 'ARP_ENABLED', order: -1, value: arp.enabled };
    if (key === 'arpOrder') {
      return { ...common, key, label: 'Order', parameter: 'ARP_ORDER', order: 0, value: arp.order, options: ARP_ORDERS.map(([value, name]) => ({ name, value })) };
    }
    const settings = Object.keys(ARP_KNOBS);
    const setting = settings.find((s) => arpKnobKey(s) === key);
    if (!setting) return null;
    const { min, max, integer } = ARP_NUMBERS.find((n) => n.key === setting);
    return {
      ...common,
      key,
      label: ARP_KNOBS[setting].label,
      parameter: ARP_KNOBS[setting].parameter,
      order: settings.indexOf(setting),
      value: arp[setting],
      range: ARP_KNOBS[setting].range,
      valid: [min, max],
      integer: Boolean(integer),
    };
  }
  // The sequence Play menu: Off, then one option per sequence (docs: note
  // sequences tutorial, seqTriggerBehavior on/off; tested in the plugin).
  // Only there while there are sequences.
  if (effectId === null && key === 'sequenceMenu') {
    if (project.sequences.length === 0) return null;
    return {
      key,
      label: 'Play menu',
      order: 0,
      sectionTitle: SECTION_TITLES.sequences,
      value: null, // starts on Off
      options: [{ name: 'Off', sequenceIndex: null }, ...project.sequences.map((s, i) => ({ name: ownerTitle(project, s), sequenceIndex: i }))],
      needsEnvelope: false,
      needsValue: null,
      applies: true,
    };
  }
  // A sequence's Play button (On starts it from the window, Off stops it) and
  // Rate knob. RATE sets the sequence's own rate in steps per beat (4 = 16ths,
  // 1 = quarter notes), for key and window playback alike (tested in the
  // plugin). The docs give no range; 1–8 covers the app's step sizes.
  const sequenceIndex = project.sequences.findIndex((s) => s.id === effectId);
  if (sequenceIndex >= 0) {
    if (key === 'rate') {
      return {
        key,
        label: 'Rate',
        order: 0,
        sectionTitle: ownerTitle(project, project.sequences[sequenceIndex]),
        value: project.sequences[sequenceIndex].stepsPerBeat,
        bindingTarget: `type="note_sequence" level="instrument" seqIndex="${sequenceIndex}"`,
        parameter: 'RATE',
        range: [1, 8],
        valid: [0.001, Infinity],
        needsEnvelope: false,
        needsValue: null,
        applies: true,
        integer: false,
      };
    }
    if (key !== 'play') return null;
    return {
      key,
      label: 'Play',
      order: -1,
      sectionTitle: ownerTitle(project, project.sequences[sequenceIndex]),
      value: false, // starts stopped
      sequenceIndex,
      needsEnvelope: false,
      needsValue: null,
      applies: true,
    };
  }
  // A sliced name's Slice env knob (SLICE_ENVELOPE, 0–100), Gaps menu
  // (SLICE_LOOP_MODE) and Grid menu (SLICE_GRID). Docs: type="general"
  // level="group", slice stretch only; tested in the plugin (SliceTest H1).
  // The export binds them to each of the name's groups by number.
  const slice = effectId === null ? sliceSetting(key) : null;
  if (slice) {
    const settings = sliceSettings(project, slice.name);
    if (settings?.mode !== 'slice_stretch') return null;
    const common = {
      key,
      label: SLICE_CONTROL_LABELS[slice.setting],
      order: ['envelope', 'gaps', 'grid'].indexOf(slice.setting),
      sectionTitle: `Slicing: ${slice.name}`,
      sliceName: slice.name,
      needsEnvelope: false,
      needsValue: null,
      applies: true,
    };
    if (slice.setting === 'envelope') {
      return { ...common, parameter: 'SLICE_ENVELOPE', value: settings.envelope, range: [0, 100], valid: [0, 100], integer: false };
    }
    if (slice.setting === 'gaps') {
      return { ...common, parameter: 'SLICE_LOOP_MODE', value: settings.gaps, options: SLICE_GAPS.map(([value, name]) => ({ name: `Gaps: ${name}`, value })) };
    }
    return { ...common, parameter: 'SLICE_GRID', value: settings.grid, options: SLICE_GRIDS.map((grid) => ({ name: `Grid: ${grid}`, value: grid })) };
  }
  // An articulation's volume (docs: TAG_VOLUME on its artN tag, 0–1; tested
  // with key switching). Only there while the articulation has samples.
  const articulation = effectId === null ? articulationNumber(key) : null;
  if (articulation !== null) {
    if (!usedArticulations(project).includes(articulation)) return null;
    return {
      key,
      label: articulationLabel(project, articulation),
      order: articulation,
      sectionTitle: SECTION_TITLES.articulation,
      value: articulationVolume(project, articulation),
      bindingTarget: `type="amp" level="tag" identifier="${key}"`,
      parameter: 'TAG_VOLUME',
      range: [0, 1],
      valid: [0, 1],
      needsEnvelope: false,
      needsValue: null,
      applies: true,
      integer: false,
    };
  }
  // A mix layer's own pan, tuning or envelope knob. Envelope knobs reach the
  // layer's key-down groups by number (export.js), so the release groups
  // keep following the instrument's envelope.
  const layer = effectId === null ? layerSetting(key) : null;
  if (layer?.setting === 'send') {
    // A mix layer's send level (docs: OUTPUT_2_VOLUME, type amp, level
    // group; tested with BusTest C). The send is always output 2. Reaches
    // every group of the layer, release ones too, by number (export.js).
    const settings = mixLayerSettings(project, layer.mixLayer);
    if (!usedMixLayers(project).includes(layer.mixLayer) || !settings.send) return null;
    return {
      key,
      label: 'Send',
      order: LAYER_TARGETS.length,
      sectionTitle: layerTitle(project, layer.mixLayer),
      value: settings.sendLevel,
      bindingTarget: null,
      layerAll: layer.mixLayer,
      parameter: 'OUTPUT_2_VOLUME',
      range: [0, 1],
      valid: [0, 1],
      needsEnvelope: false,
      needsValue: null,
      applies: true,
      integer: false,
    };
  }
  if (layer) {
    if (!usedMixLayers(project).includes(layer.mixLayer)) return null;
    const order = LAYER_TARGETS.findIndex((t) => t.key === layer.setting);
    const { envelope, ...target } = LAYER_TARGETS[order];
    return {
      ...target,
      key,
      order,
      sectionTitle: layerTitle(project, layer.mixLayer),
      value: mixLayerSettings(project, layer.mixLayer)[layer.setting],
      bindingTarget: `type="amp" level="group" groupTags="mix${layer.mixLayer}"`,
      // The layer number, for envelope knobs (null for pan and tuning).
      layerEnvelope: envelope ? layer.mixLayer : null,
      needsEnvelope: false,
      needsValue: null,
      applies: true,
      integer: false,
    };
  }
  // A mix layer's volume (docs: TAG_VOLUME, 0–1). Only there while the
  // layer has samples.
  const mixLayer = effectId === null ? mixLayerNumber(key) : null;
  if (mixLayer !== null) {
    if (!usedMixLayers(project).includes(mixLayer)) return null;
    return {
      key,
      label: mixLayerLabel(project, mixLayer),
      order: mixLayer,
      sectionTitle: SECTION_TITLES.mixer,
      value: mixLayerVolume(project, mixLayer),
      bindingTarget: `type="amp" level="tag" identifier="${key}"`,
      parameter: 'TAG_VOLUME',
      range: [0, 1],
      valid: [0, 1],
      needsEnvelope: false,
      needsValue: null,
      applies: true,
      integer: false,
    };
  }
  if (effectId === null) {
    const order = AMP_TARGETS.findIndex((t) => t.key === key);
    if (order < 0) return null;
    const target = AMP_TARGETS[order];
    return {
      ...target,
      order,
      sectionTitle: SECTION_TITLES[sectionKey({ effectId, key })],
      value: key in INSTRUMENT_SETTINGS ? project[key] : project.envelope[key],
      bindingTarget: 'type="amp" level="instrument" position="0"',
      needsEnvelope: !(key in INSTRUMENT_SETTINGS),
      // e.g. velocity tracking has no value until it's set in the Global section.
      needsValue: INSTRUMENT_SETTINGS[key] ?? null,
      applies: true,
      integer: false,
    };
  }
  const modulatorIndex = project.modulators.findIndex((m) => m.id === effectId);
  if (modulatorIndex >= 0) return resolveModulatorTarget(project, project.modulators[modulatorIndex], modulatorIndex, key);
  // A bus's volume (docs: BUS_VOLUME, type amp, level bus, busIndex from 0;
  // tested with BusTest C). The docs allow up to 16 on the binding.
  const busIndex = project.buses.findIndex((b) => b.id === effectId);
  if (busIndex >= 0) {
    if (key !== 'volume') return null;
    const bus = project.buses[busIndex];
    return {
      key,
      label: 'Volume',
      order: 0,
      sectionTitle: busName(bus),
      value: bus.volume,
      bindingTarget: `type="amp" level="bus" busIndex="${busIndex}"`,
      parameter: 'BUS_VOLUME',
      range: [0, 1],
      valid: [0, 16],
      needsEnvelope: false,
      needsValue: null,
      applies: true,
      integer: false,
    };
  }
  const noteIndex = project.noteEffects.findIndex((e) => e.id === effectId);
  const effect = noteIndex >= 0 ? project.noteEffects[noteIndex] : instrumentEffects(project).find((e) => e.id === effectId);
  if (!effect) return null;
  const definition = EFFECT_KINDS[effect.kind];
  // A bus effect is found by its bus and its place in the bus's chain
  // (docs: level bus, busIndex, effectIndex; tested with BusTest J1).
  // effectTags doesn't reach bus effects (BusTest J2, J3).
  const effectBus = project.buses.findIndex((b) => b.effects.includes(effect));
  const common = {
    sectionTitle: ownerTitle(project, effect),
    // Per-note effects live in every group: found by the groups' tag and
    // their place in the chain (tested in the plugin).
    bindingTarget:
      noteIndex >= 0
        ? `type="effect" level="group" groupTags="${NOTE_EFFECTS_TAG}" effectIndex="${noteIndex}"`
        : effectBus >= 0
          ? `type="effect" level="bus" busIndex="${effectBus}" effectIndex="${project.buses[effectBus].effects.indexOf(effect)}"`
          : `type="effect" level="instrument" effectTags="${effect.id}"`,
    needsEnvelope: false,
    applies: true,
  };
  if (key === 'enabled') {
    return { ...common, key, label: 'On/off', parameter: 'ENABLED', order: -1, value: effect.enabled };
  }
  const order = definition.params.findIndex((p) => p.key === key);
  const parameter = EFFECT_BINDINGS[effect.kind]?.[key];
  if (order < 0 || !parameter) return null;
  const param = definition.params[order];
  const defaults = EFFECT_CONTROL_DEFAULTS[`${effect.kind}.${key}`] ?? EFFECT_CONTROL_DEFAULTS[key] ?? {};
  return {
    ...common,
    key,
    label: param.label,
    parameter,
    order,
    value: effect[key],
    range: [Math.max(param.min, defaults.min ?? param.min), defaults.max ?? param.max],
    defaultScale: defaults.scale ?? 'linear',
    valid: [param.min, param.max],
    // Whole-number settings (e.g. bit depth) get an integer control.
    integer: param.step >= 1,
    // e.g. resonance doesn't apply to lowpass_1pl.
    applies: visibleParams(effect).includes(param),
  };
}

// A modulator setting (docs: type="modulator", found by its place in
// <modulators>, as the docs' examples do).
function resolveModulatorTarget(project, modulator, index, key) {
  const definition = MODULATOR_KINDS[modulator.kind];
  const common = {
    sectionTitle: ownerTitle(project, modulator),
    bindingTarget: `type="modulator" level="instrument" modulatorIndex="${index}"`,
    needsEnvelope: false,
    needsValue: null,
    applies: true,
  };
  if (key === 'enabled') {
    return { ...common, key, label: 'On/off', parameter: 'ENABLED', order: -1, value: modulator.enabled };
  }
  const order = definition.fields.findIndex((f) => f.key === key);
  const parameter = MODULATOR_BINDINGS[modulator.kind]?.[key];
  if (order < 0 || !parameter) return null;
  const field = definition.fields[order];
  const defaults = MODULATOR_CONTROL_DEFAULTS[key] ?? {};
  return {
    ...common,
    key,
    label: field.label,
    parameter,
    order,
    value: modulator[key],
    range: [defaults.min ?? field.min, defaults.max ?? field.max],
    defaultScale: defaults.scale ?? 'linear',
    valid: [field.min, field.max],
    integer: false,
    // e.g. random's rate only applies at a set rate.
    applies: visibleFields(modulator).includes(field),
  };
}

// The sample names played with slice stretch (the only mode with slice
// controls), sorted.
function slicedNames(project) {
  return Object.entries(project.slicing ?? {})
    .filter(([name, settings]) => settings.mode === 'slice_stretch' && project.samples.some((s) => s.name === name))
    .map(([name]) => name)
    .sort();
}

// Everything a control can be added for, grouped by panel, for the Add menu.
export function availableTargets(project) {
  const options = (section) =>
    AMP_TARGETS.filter((t) => sectionKey({ effectId: null, key: t.key }) === section).map(({ key, label }) => ({ key, label }));
  const groups = [
    { title: SECTION_TITLES.global, effectId: null, options: options('global') },
    {
      title: SECTION_TITLES.glide,
      effectId: null,
      options: [
        { key: 'glideMode', label: 'Glide mode menu' },
        { key: 'monophonic', label: 'Mono/Poly button' },
      ],
    },
    { title: SECTION_TITLES.amp, effectId: null, options: options('amp') },
  ];
  const articulations = usedArticulations(project);
  if (articulations.length > 0) {
    const options = articulations.map((n) => ({ key: `art${n}`, label: `Articulation ${n} volume (${articulationLabel(project, n)})` }));
    // The menu needs two articulations to choose between.
    if (articulations.length >= 2) options.unshift({ key: 'articulation', label: 'Menu' });
    groups.push({ title: SECTION_TITLES.articulation, effectId: null, options });
  }
  const mixLayers = usedMixLayers(project);
  if (mixLayers.length > 0) {
    const options = mixLayers.map((n) => ({ key: `mix${n}`, label: `Mix layer ${n} (${mixLayerLabel(project, n)})` }));
    groups.push({ title: SECTION_TITLES.mixer, effectId: null, options });
  }
  for (const mixLayer of mixLayers) {
    const ownEnvelope = mixLayerSettings(project, mixLayer).ownEnvelope;
    const options = LAYER_TARGETS.filter((t) => ownEnvelope || !t.envelope).map((t) => ({ key: `mix${mixLayer}${t.key}`, label: t.label }));
    if (mixLayerSettings(project, mixLayer).send) options.push({ key: `mix${mixLayer}send`, label: 'Send level' });
    groups.push({ title: layerTitle(project, mixLayer), effectId: null, options });
  }
  for (const [list, prefix] of [[project.effects, ''], [project.noteEffects, 'Per note ']]) {
    list.forEach((effect, index) => {
      const definition = EFFECT_KINDS[effect.kind];
      const bindings = EFFECT_BINDINGS[effect.kind] ?? {};
      const options = [{ key: 'enabled', label: 'On/off button' }];
      for (const param of definition.params) {
        if (bindings[param.key]) options.push({ key: param.key, label: param.label });
      }
      groups.push({ title: `${prefix}${index + 1}. ${definition.label} (${effect.id})`, effectId: effect.id, options });
    });
  }
  for (const bus of project.buses) {
    groups.push({ title: `${busName(bus)} (${bus.id})`, effectId: bus.id, options: [{ key: 'volume', label: 'Volume' }] });
    bus.effects.forEach((effect, index) => {
      const definition = EFFECT_KINDS[effect.kind];
      const bindings = EFFECT_BINDINGS[effect.kind] ?? {};
      const options = [{ key: 'enabled', label: 'On/off button' }];
      for (const param of definition.params) {
        if (bindings[param.key]) options.push({ key: param.key, label: param.label });
      }
      groups.push({ title: `${busName(bus)} ${index + 1}. ${definition.label} (${effect.id})`, effectId: effect.id, options });
    });
  }
  for (const modulator of project.modulators) {
    const definition = MODULATOR_KINDS[modulator.kind];
    const bindings = MODULATOR_BINDINGS[modulator.kind] ?? {};
    const options = [{ key: 'enabled', label: 'On/off button' }];
    for (const field of visibleFields(modulator)) {
      if (bindings[field.key]) options.push({ key: field.key, label: field.label });
    }
    groups.push({ title: `${definition.label} (${modulator.id})`, effectId: modulator.id, options });
  }
  for (const name of slicedNames(project)) {
    groups.push({
      title: `Slicing: ${name}`,
      effectId: null,
      options: [
        { key: `slice:envelope:${name}`, label: 'Slice envelope knob' },
        { key: `slice:gaps:${name}`, label: 'Gaps menu' },
        { key: `slice:grid:${name}`, label: 'Grid menu' },
      ],
    });
  }
  if (project.arpeggiator.included) {
    const options = [
      { key: 'arpEnabled', label: 'On/off button' },
      { key: 'arpOrder', label: 'Order menu' },
      ...Object.entries(ARP_KNOBS).map(([setting, { label }]) => ({ key: arpKnobKey(setting), label })),
    ];
    groups.push({ title: SECTION_TITLES.arpeggiator, effectId: null, options });
  }
  if (project.sequences.length > 0) {
    groups.push({ title: SECTION_TITLES.sequences, effectId: null, options: [{ key: 'sequenceMenu', label: 'Play menu (Off / each sequence)' }] });
  }
  for (const sequence of project.sequences) {
    groups.push({ title: `${ownerTitle(project, sequence)} (${sequence.id})`, effectId: sequence.id, options: [{ key: 'play', label: 'Play button' }, { key: 'rate', label: 'Rate (steps per beat)' }] });
  }
  return groups;
}

// Places every control. Returns { panels, outside, underKeyboard, overlaps }
// (outside: panels past the window's edges; underKeyboard: panels reaching
// below keyboardTop). Each panel has a
// `key` ('global', 'glide', 'amp', 'articulation', 'mixer', or the effect or modulator id), its
// title, an optional on/off button (top right), an optional menu, and its
// knobs/sliders in a row.
//
// Until a panel is dragged (project.ui.positions is null), panels flow left
// to right and wrap. After that, panels sit at their saved positions, and a
// panel without one goes into the first free space that fits it.
export function layoutControls(project) {
  // First work out each panel's contents and size.
  const uiWidth = project.ui.width;
  const specs = [];
  const owners = [
    ...project.effects,
    ...project.noteEffects,
    ...project.buses.flatMap((bus) => [bus, ...bus.effects]),
    ...project.modulators,
  ];
  const sections = [
    'global', 'glide', 'amp', 'articulation', 'mixer',
    ...usedMixLayers(project).map((n) => `layer${n}`),
    ...slicedNames(project).map((name) => `slice:${name}`),
    ...owners.map((o) => o.id),
    'arpeggiator',
    'sequences',
    ...project.sequences.map((s) => s.id),
  ];
  owners.push(...project.sequences);
  for (const section of sections) {
    const controls = project.ui.controls.filter((c) => sectionKey(c) === section);
    if (controls.length === 0) continue;
    // Knobs (and menus) in the order their settings appear, not the order they were added.
    const order = (c) => resolveTarget(project, c)?.order ?? Infinity;
    const owner = owners.find((o) => o.id === section);
    const title =
      SECTION_TITLES[section] ??
      (owner
        ? ownerTitle(project, owner)
        : section.startsWith('slice:')
          ? `Slicing: ${section.slice(6)}`
          : layerTitle(project, Number(section.slice(5))));
    const button = controls.find((c) => c.kind === 'button') ?? null;
    // Menus stack under the title (a slicing panel has two), in setting order.
    const menus = controls.filter((c) => c.kind === 'menu').sort((a, b) => order(a) - order(b));
    const knobs = controls.filter((c) => c.kind === 'knob').sort((a, b) => order(a) - order(b));
    // Knobs go in one row, or wrap onto more rows when a row would be wider
    // than the window. Rows are as tall as the panel's tallest control.
    const rows = wrapKnobs(knobs, uiWidth - MARGIN * 2 - PAD * 2);
    const rowWidth = (row) => row.reduce((sum, c) => sum + CONTROL_STYLES[c.style].width, 0) + GAP * Math.max(row.length - 1, 0);
    const knobsWidth = Math.max(0, ...rows.map(rowWidth));
    const rowHeight = knobs.length > 0 ? Math.max(...knobs.map((c) => CONTROL_STYLES[c.style].height)) : ROW_HEIGHT;
    const titleWidth = title.length * 8 + (button ? BUTTON.width + GAP : 0);
    const width = PAD * 2 + Math.max(knobsWidth, titleWidth, menus.length > 0 ? MENU.width : 0);
    const rowsHeight =
      knobs.length > 0
        ? menus.length * MENU_ROW + rows.length * rowHeight + GAP * (rows.length - 1)
        : Math.max(ROW_HEIGHT, menus.length * MENU_ROW);
    const height = PAD + TITLE_HEIGHT + rowsHeight + PAD;
    specs.push({ key: section, title, button, menus, rows, rowHeight, width, height });
  }

  // One panel per XY pad, titled with its name.
  for (const pad of project.ui.pads) {
    const width = PAD * 2 + Math.max(PAD_BOX.width, pad.label.length * 8);
    const height = PAD + TITLE_HEIGHT + PAD_BOX.height + PAD;
    specs.push({ key: pad.id, title: pad.label, button: null, menus: [], rows: [], rowHeight: 0, width, height, pad });
  }

  // Then where each panel goes.
  const visibleHeight = keyboardTop(project.ui);
  const positions = project.ui.positions;
  const where = new Map();
  if (positions === null) {
    // Left to right, wrapping to a new row when a panel doesn't fit.
    // A row is as tall as its tallest panel.
    let x = MARGIN;
    let y = MARGIN;
    let rowHeight = 0;
    for (const spec of specs) {
      if (x > MARGIN && x + spec.width > uiWidth - MARGIN) {
        x = MARGIN;
        y += rowHeight + MARGIN;
        rowHeight = 0;
      }
      where.set(spec, { x, y });
      x += spec.width + MARGIN;
      rowHeight = Math.max(rowHeight, spec.height);
    }
  } else {
    // Saved positions first, then new panels into the space left over.
    const placed = [];
    for (const spec of specs.filter((s) => positions[s.key])) {
      where.set(spec, positions[spec.key]);
      placed.push({ ...positions[spec.key], width: spec.width, height: spec.height });
    }
    for (const spec of specs.filter((s) => !positions[s.key])) {
      const spot = findFreeSpace(placed, spec.width, spec.height, uiWidth, visibleHeight) ?? { x: MARGIN, y: MARGIN };
      where.set(spec, spot);
      placed.push({ ...spot, width: spec.width, height: spec.height });
    }
  }
  const panels = specs.map((spec) => placePanel(spec, where.get(spec)));

  // Panels running past the window's edges (cut off), and panels reaching
  // under the keyboard (hidden at the smallest window size).
  const outside = panels.filter((p) => p.x < 0 || p.y < 0 || p.x + p.width > uiWidth || p.y + p.height > project.ui.height);
  const underKeyboard = panels.filter((p) => !outside.includes(p) && p.y + p.height > visibleHeight);
  // Pairs of panels that overlap (only possible after dragging).
  const overlaps = [];
  panels.forEach((a, i) => {
    for (const b of panels.slice(i + 1)) if (intersects(a, b, 0)) overlaps.push([a, b]);
  });
  return { panels, outside, underKeyboard, overlaps };
}

// Splits a panel's knobs into rows no wider than `maxWidth` (in order; a
// knob wider than that still gets a row of its own).
function wrapKnobs(knobs, maxWidth) {
  const rows = [];
  let row = [];
  let rowWidth = 0;
  for (const control of knobs) {
    const w = CONTROL_STYLES[control.style].width;
    if (row.length > 0 && rowWidth + GAP + w > maxWidth) {
      rows.push(row);
      row = [];
      rowWidth = 0;
    }
    rowWidth += (row.length > 0 ? GAP : 0) + w;
    row.push(control);
  }
  if (row.length > 0) rows.push(row);
  return rows;
}

function placePanel({ key, title, width, height, button, menus, rows, rowHeight, pad = null }, { x, y }) {
  const panel = { key, x, y, width, height, title, button: null, menus: [], knobs: [], pad: null };
  if (pad) panel.pad = { pad, x: x + PAD, y: y + PAD + TITLE_HEIGHT, ...PAD_BOX };
  if (button) {
    panel.button = { control: button, x: x + width - PAD - BUTTON.width, y: y + PAD + 1, ...BUTTON };
  }
  // Menus just under the title, one under another.
  menus.forEach((menu, i) => {
    panel.menus.push({ control: menu, x: x + PAD, y: y + PAD + TITLE_HEIGHT + 4 + i * MENU_ROW, ...MENU });
  });
  rows.forEach((row, i) => {
    const rowY = y + PAD + TITLE_HEIGHT + menus.length * MENU_ROW + i * (rowHeight + GAP);
    let knobX = x + PAD;
    for (const control of row) {
      const { width: w, height: h } = CONTROL_STYLES[control.style];
      // Centre shorter controls (e.g. horizontal sliders) in the row.
      panel.knobs.push({ control, x: knobX, y: rowY + (rowHeight - h) / 2, width: w, height: h });
      knobX += w + GAP;
    }
  });
  return panel;
}

// Do two rectangles overlap, counting `gap` pixels of space around them?
function intersects(a, b, gap) {
  return a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;
}

// The first spot (top to bottom, left to right, on the snap grid) where a
// panel of this size fits above the keyboard without touching the others.
function findFreeSpace(placed, width, height, uiWidth, visibleHeight) {
  for (let y = MARGIN; y + height <= visibleHeight - MARGIN; y += SNAP) {
    for (let x = MARGIN; x + width <= uiWidth - MARGIN; x += SNAP) {
      const spot = { x, y, width, height };
      if (!placed.some((p) => intersects(spot, p, MARGIN))) return { x, y };
    }
  }
  return null;
}

// Saves every panel's current position, so the layout stops being automatic
// and panels stay put. Also drops positions of panels that no longer exist.
function freezePositions(project) {
  const positions = {};
  for (const { key, x, y } of layoutControls(project).panels) positions[key] = { x, y };
  project.ui.positions = positions;
}

// `onChange` is called after any control changes, so the XML preview and
// export checks can update.
export function renderControlsEditor(container, project, onChange) {
  const rerender = () => renderControlsEditor(container, project, onChange);
  const controls = project.ui.controls;
  const preview = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  preview.classList.add('ui-preview');
  // Label edits only need the picture redrawn (a full rerender would lose
  // the text box's focus while typing).
  // After a drag, rebuild everything: the hint and Reset button depend on
  // whether the layout is manual, and the export uses the new positions.
  const afterDrag = () => {
    rerender();
    onChange();
  };
  const redrawPreview = () => drawPreview(preview, project, afterDrag);
  // Once the layout is manual, pin every panel (including newly added ones)
  // so later changes don't move them.
  if (project.ui.positions !== null) freezePositions(project);

  // Background colour (docs: bgColor, 8-digit ARGB). The picker has no
  // transparency, so the alpha is always FF (solid).
  const colourRow = document.createElement('p');
  const colour = document.createElement('input');
  colour.type = 'color';
  colour.value = `#${project.ui.bgColor.slice(2).toLowerCase()}`;
  colour.addEventListener('input', () => {
    project.ui.bgColor = `FF${colour.value.slice(1).toUpperCase()}`;
    redrawPreview();
    onChange();
  });
  const colourLabel = document.createElement('label');
  colourLabel.append('Background colour ', colour);

  // Window size (docs: width and height on <ui>, required; 812 × 375
  // recommended). Read on Return or click away, since the preview redraws.
  const sizeInput = (key, min) => {
    const input = document.createElement('input');
    input.type = 'number';
    input.min = min;
    input.step = 1;
    input.className = 'control-input';
    input.value = project.ui[key];
    input.addEventListener('change', () => {
      const value = Number(input.value);
      if (input.value === '' || !Number.isInteger(value) || value < min) {
        input.value = project.ui[key];
        return;
      }
      project.ui[key] = value;
      rerender();
      onChange();
    });
    return input;
  };
  const widthLabel = document.createElement('label');
  widthLabel.className = 'effect-field';
  widthLabel.append('Width ', sizeInput('width', 1));
  const heightLabel = document.createElement('label');
  heightLabel.className = 'effect-field';
  heightLabel.append('Height ', sizeInput('height', MIN_UI_HEIGHT));
  colourRow.append(colourLabel, widthLabel, heightLabel);
  // Background image and cover art (docs: bgImage, coverArt on <ui>): any
  // PNG or JPEG in the picked folder, by its path relative to the folder.
  const imageRow = document.createElement('p');
  const imageSelect = (key, labelText) => {
    const select = document.createElement('select');
    select.append(new Option('(none)', ''));
    for (const path of project.imageFiles) select.append(new Option(path, path));
    // A saved choice that's no longer in the folder stays listed (the export
    // check reports it).
    if (project.ui[key] && !project.imageFiles.includes(project.ui[key])) {
      select.append(new Option(`${project.ui[key]} (not found)`, project.ui[key]));
    }
    select.value = project.ui[key];
    select.addEventListener('change', () => {
      project.ui[key] = select.value;
      rerender(); // the hint and preview depend on it
      onChange();
    });
    const label = document.createElement('label');
    label.className = 'effect-field';
    label.append(labelText, select);
    return label;
  };
  imageRow.append(imageSelect('bgImage', 'Background image '), imageSelect('coverArt', 'Cover art '));
  const imageHint = document.createElement('p');
  imageHint.className = 'hint';
  const missingPreview = project.ui.bgImage && !imageFiles.has(project.ui.bgImage)
    ? ' Pick the folder again to see the image in the preview.'
    : '';
  imageHint.textContent =
    (project.imageFiles.length === 0
      ? 'To use a background image or cover art, put PNG or JPEG files in the instrument folder and pick it again. '
      : '') +
    'The plugin stretches the background image over its whole window, including its top bar: the top ' +
    `${TOP_BAR_HEIGHT} pixels of the image sit behind the bar and the bottom ${KEYBOARD_HEIGHT - TOP_BAR_HEIGHT} ` +
    `behind the keyboard. Make the image ${project.ui.width} × ${project.ui.height} pixels and put the important ` +
    `parts between ${TOP_BAR_HEIGHT} and ${project.ui.height - (KEYBOARD_HEIGHT - TOP_BAR_HEIGHT)} pixels from ` +
    'its top. Cover art is shown in the plugin\'s library list.' +
    missingPreview;

  const sizeHint = document.createElement('p');
  sizeHint.className = 'hint';
  sizeHint.textContent =
    'A bigger window gives more room for controls. Height is at least 375 (the plugin\'s minimum). The plugin\'s ' +
    'keyboard always covers the bottom 160 pixels (shaded orange), so keep controls above it.';

  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent =
    controls.length === 0 && project.ui.pads.length === 0
      ? 'No controls yet. Without controls, elements or keyboard colours, the preset has no custom window.'
      : project.ui.positions === null
        ? 'Controls are placed automatically: Global, Glide, Amp envelope, Articulation, Mixer, each effect in chain order, each modulator, then the arpeggiator and sequences. Drag a panel in the preview to move it.'
        : 'Drag a panel in the preview to move it. New panels go into the first free space.';

  // One row per control, in layout order.
  const table = document.createElement('table');
  table.className = 'controls-table';
  const { panels } = layoutControls(project);
  for (const panel of panels) {
    const rows = [panel.button, ...panel.menus, ...panel.knobs].filter(Boolean).map(({ control }) => control);
    for (const control of rows) table.append(renderControlRow(control, panel.title, project, rerender, redrawPreview, onChange));
  }

  // "Add control" row. Settings that already have a control are greyed out.
  const addRow = document.createElement('p');
  const targetSelect = document.createElement('select');
  for (const group of availableTargets(project)) {
    const optgroup = document.createElement('optgroup');
    optgroup.label = group.title;
    for (const { key, label } of group.options) {
      const option = new Option(label, JSON.stringify({ effectId: group.effectId, key }));
      option.disabled = controls.some((c) => c.effectId === group.effectId && c.key === key);
      optgroup.append(option);
    }
    targetSelect.append(optgroup);
  }
  const firstFree = [...targetSelect.options].find((o) => !o.disabled);
  if (firstFree) targetSelect.value = firstFree.value;
  const addButton = document.createElement('button');
  addButton.textContent = 'Add';
  addButton.disabled = !firstFree;
  addButton.addEventListener('click', () => {
    const { effectId, key } = JSON.parse(targetSelect.value);
    addControl(project, effectId, key);
    rerender();
    onChange();
  });
  // "Add all": every control in the selected option's section that isn't
  // there yet and applies right now (e.g. not resonance on lowpass_1pl).
  const groups = availableTargets(project);
  const groupOf = (value) => {
    const { effectId, key } = JSON.parse(value);
    return groups.find((g) => g.effectId === effectId && g.options.some((o) => o.key === key));
  };
  const missing = (group) =>
    group.options.filter(
      ({ key }) =>
        !controls.some((c) => c.effectId === group.effectId && c.key === key) &&
        resolveTarget(project, { effectId: group.effectId, key })?.applies,
    );
  const addAllButton = document.createElement('button');
  const updateAddAll = () => {
    const group = targetSelect.value ? groupOf(targetSelect.value) : null;
    addAllButton.textContent = group ? `Add all ${group.title}` : 'Add all';
    addAllButton.disabled = !group || missing(group).length === 0;
  };
  targetSelect.addEventListener('change', updateAddAll);
  addAllButton.addEventListener('click', () => {
    const group = groupOf(targetSelect.value);
    for (const { key } of missing(group)) addControl(project, group.effectId, key);
    rerender();
    onChange();
  });
  updateAddAll();
  addRow.append('Add control: ', targetSelect, ' ', addButton, ' ', addAllButton);

  // Back to the automatic layout.
  const resetRow = document.createElement('p');
  const reset = document.createElement('button');
  reset.textContent = 'Reset layout';
  reset.disabled = project.ui.positions === null;
  reset.addEventListener('click', () => {
    project.ui.positions = null;
    rerender();
    onChange();
  });
  resetRow.append(reset);

  redrawPreview();
  // Set every knob and slider to one style at once (buttons and menus have
  // no style). Each control's own menu can change it back afterwards.
  const styleRow = document.createElement('p');
  const allStyle = document.createElement('select');
  for (const [value, { label: text }] of Object.entries(CONTROL_STYLES)) allStyle.append(new Option(text, value));
  allStyle.value = 'small';
  const applyStyle = document.createElement('button');
  applyStyle.textContent = 'Apply';
  applyStyle.disabled = !controls.some((c) => c.kind === 'knob');
  applyStyle.addEventListener('click', () => {
    for (const control of controls) if (control.kind === 'knob') control.style = allStyle.value;
    rerender(); // the layout changes
    onChange();
  });
  styleRow.append('Set all knobs and sliders to: ', allStyle, ' ', applyStyle);

  const elements = renderElementsEditor(project, redrawPreview, rerender, onChange);
  const knobImage = renderKnobImageEditor(project, imageUrl, rerender, onChange);
  const buttonImage = renderButtonImageEditor(project, rerender, onChange);
  const pads = renderPadsEditor(project, rerender, onChange);
  const lookBox = renderLookEditor(project, redrawPreview, rerender, onChange);
  container.replaceChildren(colourRow, sizeHint, imageRow, imageHint, hint, table, addRow, styleRow, pads, lookBox, knobImage, buttonImage, preview, resetRow, elements);
}

// Controls are added automatically (and can then be removed in the list):
// - adding an effect adds its on/off button and a control for every
//   parameter that can be bound and applies to its current type;
// - adding a modulator adds its on/off button and its main settings
//   (AUTO_MODULATOR_KEYS);
// - ticking the envelope adds attack, decay, sustain and release (curves
//   only from the Add menu); unticking removes all envelope controls;
// - a new project starts with a Volume control;
// - a second articulation (key switching) adds the articulation menu, and
//   going back to fewer than two removes it;
// - a new mix layer adds its volume control, and a mix layer with no
//   samples left loses it and its own knobs;
// - ticking a mix layer's own envelope adds its attack, decay, sustain and
//   release; unticking removes them.
// Controls that stop applying (e.g. resonance on lowpass_1pl) are removed.
const AUTO_ENVELOPE_KEYS = ['attack', 'decay', 'sustain', 'release'];
const AUTO_MODULATOR_KEYS = {
  lfo: ['frequency', 'modAmount'],
  envelope: ['attack', 'decay', 'sustain', 'release'],
  midiCC: ['modAmount'],
  midiVelocity: ['modAmount'],
  random: ['frequency'],
};

// Adds a control for a setting, unless it already has one.
export function addControl(project, effectId, key) {
  const controls = project.ui.controls;
  if (controls.some((c) => c.effectId === effectId && c.key === key)) return;
  controls.push(createControl(project, effectId, key));
}

export function addEffectControls(project, effect) {
  addControl(project, effect.id, 'enabled');
  const bindings = EFFECT_BINDINGS[effect.kind] ?? {};
  for (const param of visibleParams(effect)) {
    if (bindings[param.key]) addControl(project, effect.id, param.key);
  }
}

// Removes a sample name's slice controls (it no longer uses slice stretch).
export function removeSliceControls(project, name) {
  project.ui.controls = project.ui.controls.filter((c) => c.effectId !== null || sliceSetting(c.key)?.name !== name);
}

export function removeArticulationMenu(project) {
  project.ui.controls = project.ui.controls.filter((c) => c.key !== 'articulation');
}

// Removes the volume controls of articulations no longer in use.
export function removeUnusedArticulationVolumes(project) {
  const used = usedArticulations(project);
  project.ui.controls = project.ui.controls.filter((c) => {
    const articulation = c.effectId === null ? articulationNumber(c.key) : null;
    return articulation === null || used.includes(articulation);
  });
}

// Adds a volume control for each mix layer in use that has none, and removes
// those of mix layers no longer in use.
export function updateMixerControls(project) {
  const used = usedMixLayers(project);
  project.ui.controls = project.ui.controls.filter((c) => {
    const mixLayer = c.effectId === null ? (mixLayerNumber(c.key) ?? layerSetting(c.key)?.mixLayer ?? null) : null;
    return mixLayer === null || used.includes(mixLayer);
  });
  for (const mixLayer of used) addControl(project, null, `mix${mixLayer}`);
}

// A mix layer's Send knob: there while the layer sends to a bus.
export function updateSendControl(project, mixLayer) {
  const key = `mix${mixLayer}send`;
  if (mixLayerSettings(project, mixLayer).send) addControl(project, null, key);
  else project.ui.controls = project.ui.controls.filter((c) => c.effectId !== null || c.key !== key);
}

// Removes a bus's controls (its volume and its effects' controls), as
// removing an effect does.
export function removeBusControls(project, bus) {
  const ids = [bus.id, ...bus.effects.map((e) => e.id)];
  project.ui.controls = project.ui.controls.filter((c) => !ids.includes(c.effectId));
}

// A mix layer's own envelope knobs, added when its Own envelope is ticked
// and removed when it's unticked.
export function addLayerEnvelopeControls(project, mixLayer) {
  for (const key of LAYER_ENVELOPE_KEYS) addControl(project, null, `mix${mixLayer}${key}`);
}

export function removeLayerEnvelopeControls(project, mixLayer) {
  project.ui.controls = project.ui.controls.filter(
    (c) => c.effectId !== null || !LAYER_ENVELOPE_KEYS.some((key) => c.key === `mix${mixLayer}${key}`),
  );
}

export function addModulatorControls(project, modulator) {
  addControl(project, modulator.id, 'enabled');
  for (const key of AUTO_MODULATOR_KEYS[modulator.kind]) {
    if (resolveTarget(project, { effectId: modulator.id, key })?.applies) addControl(project, modulator.id, key);
  }
}

export function addEnvelopeControls(project) {
  for (const key of AUTO_ENVELOPE_KEYS) addControl(project, null, key);
}

export function removeEnvelopeControls(project) {
  // Only the envelope's own controls (attack, decay, … and the curves).
  project.ui.controls = project.ui.controls.filter((c) => !resolveTarget(project, c)?.needsEnvelope);
}

// After an effect's type (or a modulator's setting) changes, drop controls
// for parameters it no longer has. `owner` is the effect or modulator.
export function removeInapplicableControls(project, owner) {
  project.ui.controls = project.ui.controls.filter(
    (c) => c.effectId !== owner.id || resolveTarget(project, c)?.applies,
  );
}

// A new control for a setting. Its label and range start from the setting.
export function createControl(project, effectId, key) {
  const target = resolveTarget(project, { effectId, key });
  if (key === 'enabled' || key === 'monophonic' || key === 'play' || key === 'arpEnabled') return { kind: 'button', effectId, key };
  if (key === 'articulation' || key === 'glideMode' || key === 'sequenceMenu' || key === 'arpOrder' || target?.options) {
    return { kind: 'menu', effectId, key };
  }
  return {
    kind: 'knob',
    effectId,
    key,
    label: target.label,
    style: 'knob',
    scale: target.defaultScale ?? 'linear',
    minValue: target.range[0],
    maxValue: target.range[1],
  };
}

function renderControlRow(control, panelTitle, project, rerender, redrawPreview, onChange) {
  const row = document.createElement('tr');
  const target = resolveTarget(project, control);
  const cell = (...content) => {
    const td = document.createElement('td');
    td.append(...content);
    row.append(td);
  };
  cell(`${panelTitle} › ${target ? target.label : '(missing)'}`);

  if (control.kind === 'button' || control.kind === 'menu') {
    const description = {
      enabled: 'On/off button',
      monophonic: 'Mono/Poly button',
      articulation: 'Menu (one option per articulation)',
      glideMode: 'Menu (Legato / Always / Off)',
      play: 'Play button (On plays the sequence from the window, no key needed)',
      sequenceMenu: 'Menu (Off / each sequence; plays from the window)',
      arpEnabled: 'On/off button',
      arpOrder: 'Menu (one option per order)',
    };
    cell(description[control.key]);
    cell('');
    cell('');
    cell('');
    cell('');
  } else {
    const label = document.createElement('input');
    label.value = control.label;
    label.className = 'control-label';
    label.addEventListener('input', () => {
      control.label = label.value;
      redrawPreview();
      onChange();
    });
    cell(label);

    const style = document.createElement('select');
    for (const [value, { label: text }] of Object.entries(CONTROL_STYLES)) style.append(new Option(text, value));
    style.value = control.style;
    style.addEventListener('change', () => {
      control.style = style.value;
      rerender(); // the layout changes
      onChange();
    });
    cell(style);

    const scale = document.createElement('select');
    for (const [value, text] of Object.entries(CONTROL_SCALES)) scale.append(new Option(text, value));
    scale.value = control.scale;
    scale.addEventListener('change', () => {
      control.scale = scale.value;
      onChange();
    });
    cell(scale);

    for (const key of ['minValue', 'maxValue']) {
      const input = document.createElement('input');
      input.type = 'number';
      input.className = 'control-input';
      input.value = control[key] ?? '';
      input.addEventListener('input', () => {
        control[key] = input.value === '' ? null : Number(input.value);
        onChange();
      });
      cell(key === 'minValue' ? 'Min ' : 'Max ', input);
    }
  }

  const remove = document.createElement('button');
  remove.textContent = 'Remove';
  remove.addEventListener('click', () => {
    project.ui.controls.splice(project.ui.controls.indexOf(control), 1);
    rerender();
    onChange();
  });
  cell(remove);
  return row;
}

// A rough picture of the Decent Sampler window: panels, titles, controls.
// Panels can be dragged; overlapping ones are outlined in red.
function drawPreview(svg, project, onDragEnd) {
  const ns = 'http://www.w3.org/2000/svg';
  const make = (tag, attributes, text) => {
    const element = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    if (text !== undefined) element.textContent = text;
    return element;
  };
  const { width, height } = project.ui;
  const top = keyboardTop(project.ui);
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  // Drawn at the same scale whatever the size, like the plugin (its keyboard
  // is always the same size): a wider or taller window makes the preview
  // wider or taller. On a page narrower than 812 pixels every preview is
  // scaled down by the same amount, as if the standard 812 × 375 window were
  // squeezed to fit (a window wider than the page is shrunk to fit it).
  svg.style.width = `calc(min(100%, 812px) * ${width / 812})`;
  const children = [
    make('rect', { x: 0, y: 0, width, height, fill: `#${project.ui.bgColor.slice(2)}` }),
    // The background image, stretched like the plugin does (tested with
    // ImageTest), on top of the background colour. Its top rows are behind
    // the plugin's top bar, so it starts above the preview's top edge.
    ...(imageUrl(project.ui.bgImage)
      ? [make('image', { href: imageUrl(project.ui.bgImage), x: 0, y: -TOP_BAR_HEIGHT, width, height, preserveAspectRatio: 'none' })]
      : []),
    // Free elements behind the panels (elements.js).
    ...elementPreviewNodes(project, false, make, imageUrl, (event, element) => startElementDrag(event, svg, project, element, onDragEnd)),
    // Where the plugin's keyboard covers the interface at its smallest size.
    make('rect', { x: 0, y: top, width, height: height - top, class: 'preview-keyboard' }),
    make('text', { x: width / 2, y: top + 18, class: 'preview-keyboard-label' }, "The plugin's keyboard covers this"),
  ];
  const { panels, outside, underKeyboard, overlaps } = layoutControls(project);
  const overlapping = new Set([...overlaps.flat(), ...outside]);
  const hidden = new Set(underKeyboard);
  const look = lookOf(project);
  const knobLabel = svgColour(look.knobLabel);
  // Unset tracks are drawn grey (the plugin's own colours aren't documented).
  const track = svgColour(look.knobTrack ?? 'FFAAAAAA');
  const trackRest = svgColour(look.knobTrackBackground ?? 'FF666666');
  for (const panel of panels) {
    // One group per panel, so the whole panel is the drag handle.
    const group = make('g', { class: 'preview-panel-group' });
    group.addEventListener('pointerdown', (event) => startDrag(event, svg, project, panel, onDragEnd));
    const className = overlapping.has(panel)
      ? 'preview-panel preview-overlap'
      : hidden.has(panel)
        ? 'preview-panel preview-under-keyboard'
        : 'preview-panel';
    // The Look's colours (look.js). Inline styles, so they win over the
    // stylesheet; a warning outline (overlap, under the keyboard) keeps its colour.
    const fill = svgColour(look.panelFill);
    const border = svgColour(look.panelBorder);
    const title = svgColour(look.panelTitle);
    group.append(make('rect', {
      x: panel.x, y: panel.y, width: panel.width, height: panel.height, class: className,
      style: `fill:${fill.colour};fill-opacity:${fill.opacity}` + (className === 'preview-panel' ? `;stroke:${border.colour};stroke-opacity:${border.opacity}` : ''),
    }));
    group.append(make('text', { x: panel.x + PAD, y: panel.y + PAD + 14, class: 'preview-title', style: `fill:${title.colour};fill-opacity:${title.opacity}` }, panel.title));
    if (panel.button) {
      const b = panel.button;
      const on = b.control.key === 'play' ? false : resolveTarget(project, b.control)?.value; // Play starts stopped
      const picture = usesButtonImages(project) ? imageUrl(on ? project.ui.buttonImage.on : project.ui.buttonImage.off) : null;
      if (picture) {
        // Stretched to the button, like the plugin (ButtonTest A5).
        group.append(make('image', { href: picture, x: b.x, y: b.y, width: b.width, height: b.height, preserveAspectRatio: 'none' }));
      } else {
        group.append(make('rect', { x: b.x, y: b.y, width: b.width, height: b.height, class: 'preview-control' }));
        const states = b.control.key === 'monophonic' ? ['Mono', 'Poly'] : ['On', 'Off'];
        group.append(make('text', { x: b.x + b.width / 2, y: b.y + 13, class: 'preview-label' }, on ? states[0] : states[1]));
      }
    }
    if (panel.pad) {
      // The pad and its dot at the settings' current values (up = higher).
      const p = panel.pad;
      group.append(make('rect', { x: p.x, y: p.y, width: p.width, height: p.height, class: 'preview-control' }));
      const across = axisPosition(project, p.pad.x) ?? 0.5;
      const up = axisPosition(project, p.pad.y) ?? 0.5;
      group.append(make('circle', { cx: p.x + across * p.width, cy: p.y + (1 - up) * p.height, r: 5, fill: '#fff' }));
    }
    for (const m of panel.menus) {
      // The option it starts on: the current glide mode, or the first articulation.
      const target = resolveTarget(project, m.control);
      const first = (target?.options.find((o) => o.value === target.value) ?? target?.options[0])?.name ?? '';
      group.append(make('rect', { x: m.x, y: m.y, width: m.width, height: m.height, class: 'preview-control' }));
      group.append(make('text', { x: m.x + 6, y: m.y + 17, class: 'preview-title' }, `${first} ▾`));
    }
    for (const k of panel.knobs) {
      const style = k.control.style;
      const skin = usesKnobImage(project, k.control) ? imageUrl(project.ui.knobImage.path) : null;
      // Where the knob starts, 0–1 (log knobs measured in ratio).
      const { minValue: min, maxValue: max } = k.control;
      const value = resolveTarget(project, k.control)?.value;
      const raw = !(Number.isFinite(value) && max !== min)
        ? 0
        : k.control.scale === 'log' && min > 0 && value > 0
          ? Math.log(value / min) / Math.log(max / min)
          : (value - min) / (max - min);
      const position = Math.min(Math.max(raw, 0), 1);
      const stroke = (c, width) => ({ fill: 'none', stroke: c.colour, 'stroke-opacity': c.opacity, 'stroke-width': width });
      if (skin) {
        // The knob image's frame for the starting value, square, under the label.
        const side = Math.min(k.width, k.height - 18);
        group.append(knobImageNode(project, make, skin, { x: k.x + (k.width - side) / 2, y: k.y + 18, width: side, height: side }, position));
      } else if (style === 'knob' || style === 'small') {
        // Below the label, filling the rest of the control (r 22 for a 70 × 80 knob),
        // with the track round it: 270°, from bottom left, the value part first.
        const r = Math.min(k.width - 26, k.height - 36) / 2;
        const cx = k.x + k.width / 2;
        const cy = k.y + 18 + (k.height - 18) / 2;
        group.append(make('circle', { cx, cy, r: r - 3, class: 'preview-control' }));
        group.append(make('path', { d: arcPath(cx, cy, r + 1, 0, 1), ...stroke(trackRest, 3) }));
        if (position > 0) group.append(make('path', { d: arcPath(cx, cy, r + 1, 0, position), ...stroke(track, 3) }));
      } else if (style === 'vertical') {
        // Filled from the bottom up to the value.
        const bar = { x: k.x + k.width / 2 - 4, y: k.y + 20, width: 8, height: 56 };
        group.append(make('rect', { ...bar, fill: trackRest.colour, 'fill-opacity': trackRest.opacity }));
        group.append(make('rect', { ...bar, y: bar.y + bar.height * (1 - position), height: bar.height * position, fill: track.colour, 'fill-opacity': track.opacity }));
      } else {
        // Filled from the left up to the value.
        const bar = { x: k.x + 4, y: k.y + 24, width: k.width - 8, height: 8 };
        group.append(make('rect', { ...bar, fill: trackRest.colour, 'fill-opacity': trackRest.opacity }));
        group.append(make('rect', { ...bar, width: bar.width * position, fill: track.colour, 'fill-opacity': track.opacity }));
      }
      group.append(make('text', { x: k.x + k.width / 2, y: k.y + 12, class: 'preview-label', style: `fill:${knobLabel.colour};fill-opacity:${knobLabel.opacity}` }, k.control.label));
    }
    children.push(group);
  }
  children.push(...elementPreviewNodes(project, true, make, imageUrl, (event, element) => startElementDrag(event, svg, project, element, onDragEnd)));
  svg.replaceChildren(...children);
}

// An SVG arc along a knob's 270° track, from `from` to `to` (0–1 along it;
// 0 = bottom left, 1 = bottom right, clockwise).
function arcPath(cx, cy, r, from, to) {
  const point = (t) => {
    const angle = ((-135 + 270 * t) * Math.PI) / 180; // 0° = straight up
    return [cx + r * Math.sin(angle), cy - r * Math.cos(angle)];
  };
  const [x1, y1] = point(from);
  const [x2, y2] = point(to);
  const large = (to - from) * 270 > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
}

// Screen pixels → UI pixels (the preview is scaled to fit the page).
function toUiPoint(svg, e) {
  const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  return { x: point.x, y: point.y };
}

// Dragging a free element: whole pixels, no grid, kept inside the window.
function startElementDrag(event, svg, project, element, onDragEnd) {
  event.preventDefault();
  const start = toUiPoint(svg, event);
  const origin = { ...element };
  const move = (e) => {
    const now = toUiPoint(svg, e);
    moveElement(element, origin, Math.round(now.x - start.x), Math.round(now.y - start.y), project.ui);
    drawPreview(svg, project, onDragEnd);
  };
  const end = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    onDragEnd();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
}

// Dragging a panel: the first drag pins every panel where it is (so nothing
// else moves), then this panel follows the pointer, snapped to the grid and
// kept inside the window. Listeners are on window so fast drags don't escape.
function startDrag(event, svg, project, panel, onDragEnd) {
  event.preventDefault();
  if (project.ui.positions === null) freezePositions(project);
  const toUi = (e) => toUiPoint(svg, e);
  const start = toUi(event);
  const origin = { x: panel.x, y: panel.y };
  const clamp = (value, max) => Math.min(Math.max(value, 0), max);

  const move = (e) => {
    const now = toUi(e);
    project.ui.positions[panel.key] = {
      x: clamp(Math.round((origin.x + now.x - start.x) / SNAP) * SNAP, project.ui.width - panel.width),
      y: clamp(Math.round((origin.y + now.y - start.y) / SNAP) * SNAP, project.ui.height - panel.height),
    };
    drawPreview(svg, project, onDragEnd);
  };
  const end = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    onDragEnd();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
}
