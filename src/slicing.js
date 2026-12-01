// The Stretch and slicing section: for each sample name, how it's played
// (docs: sampleMode on <sample>/<group>, "Slice Stretch", "Slice Keys" and
// "Spectral Stretch and Solo Stretch").
// - Spectral stretch / solo stretch: every key plays the sample at its own
//   length (only the pitch changes); with beats or originalTempo the length
//   follows the host's tempo instead. Solo stretch is for one pitched voice.
//   Need Decent Sampler 1.42. Tested with StretchTest A–G.
// - Slice stretch: the loop plays in time with the host's tempo; the key
//   sets the pitch. Needs Decent Sampler 1.37.
// - Slice keys: one slice per key from the zone's low note, each at its own
//   pitch. Needs 1.39.
// The plugin needs the loop's length (beats, or the tempo it was recorded at,
// or it guesses) and where the slices are: the WAV's cue points if it has
// any, otherwise an even grid. The settings are written on the name's own
// groups (export.js), since a value on the sample stops the Gaps control
// working (tested with SliceTest H2).

import { midiToNoteName } from './filename.js';
import { isExportable } from './mapping.js';

export const SLICE_MODES = [
  ['', 'normal'],
  ['slice_stretch', 'slice stretch (follows tempo)'],
  ['slice_keys', 'slice keys (one slice per key)'],
  ['spectral_stretch', 'spectral stretch (same length on every key)'],
  ['solo_stretch', 'solo stretch (same length, one pitched voice)'],
];

// Whether a mode cuts the sample into slices (grid, gaps, slice envelope,
// slice markers and controls only apply then).
export function isSliceMode(mode) {
  return mode === 'slice_stretch' || mode === 'slice_keys';
}
export const SLICE_GRIDS = ['1/4', '1/8', '1/16', '1/32'];
export const SLICE_GAPS = [
  ['off', 'Off'],
  ['forward', 'Forward'],
  ['back_and_forth', 'Back and forth'],
];
const SLICE_LENGTHS = [
  ['beats', 'Beats'],
  ['tempo', 'Original tempo (BPM)'],
  ['guess', 'Let the plugin guess'],
];
// The stretch modes guess nothing (docs): without beats or originalTempo the
// sample keeps its own length.
const STRETCH_LENGTHS = [
  ['own', 'Own length'],
  ['beats', 'Follows tempo: beats'],
  ['tempo', 'Follows tempo: original tempo (BPM)'],
];
const lengthsFor = (mode) => (isSliceMode(mode) ? SLICE_LENGTHS : STRETCH_LENGTHS);

// A name's settings, or null when it plays normally.
export function sliceSettings(project, name) {
  return project.slicing?.[name] ?? null;
}

function newSettings(mode) {
  // The docs' defaults: grid 1/16, gaps forward, envelope 100.
  return { mode, length: isSliceMode(mode) ? 'beats' : 'own', beats: 8, originalTempo: 120, grid: '1/16', gaps: 'forward', envelope: 100 };
}

// After a mode change, keeps the length choice one the new mode offers.
function fitLength(settings) {
  if (!lengthsFor(settings.mode).some(([value]) => value === settings.length)) {
    settings.length = isSliceMode(settings.mode) ? 'beats' : 'own';
  }
}

// The attributes for a name's groups. Defaults aren't written; Gaps doesn't
// apply to slice keys, and nothing about slices to the stretch modes.
export function sliceAttributes(settings) {
  let attributes = ` sampleMode="${settings.mode}"`;
  if (settings.length === 'beats') attributes += ` beats="${settings.beats}"`;
  if (settings.length === 'tempo') attributes += ` originalTempo="${settings.originalTempo}"`;
  if (!isSliceMode(settings.mode)) return attributes;
  if (settings.grid !== '1/16') attributes += ` sliceGrid="${settings.grid}"`;
  if (settings.mode === 'slice_stretch' && settings.gaps !== 'forward') attributes += ` sliceLoopMode="${settings.gaps}"`;
  if (settings.envelope !== 100) attributes += ` sliceEnvelope="${settings.envelope}"`;
  return attributes;
}

// The `slices` attribute for a sample with slice markers (docs: frame
// positions separated by spaces), or ''.
export function slicesAttribute(sample) {
  return Array.isArray(sample.slices) && sample.slices.length > 0 ? ` slices="${sample.slices.join(' ')}"` : '';
}

// The loop's frames: the trimmed part of the file (docs: start and end set
// the part used as the loop). null when the header wasn't read.
function loopFrames(sample) {
  if (!Number.isInteger(sample.frames)) return null;
  return (sample.end ?? sample.frames) - (sample.start ?? 0);
}

// The loop's length in beats, as the plugin will work it out, or null if
// unknown. "Guess" follows the docs: 1, 2, 4, 8, 16… beats, whichever puts the
// tempo closest to 120 BPM.
function loopBeats(sample, settings) {
  if (settings.length === 'beats') return settings.beats;
  const frames = loopFrames(sample);
  if (frames === null || !sample.sampleRate) return null;
  const seconds = frames / sample.sampleRate;
  if (settings.length === 'tempo') return (seconds * settings.originalTempo) / 60;
  let best = 1;
  for (let beats = 1; beats <= 1024; beats *= 2) {
    if (Math.abs((beats * 60) / seconds - 120) < Math.abs((best * 60) / seconds - 120)) best = beats;
  }
  return best;
}

// The points inside the loop (after its start, before its end).
function inLoop(sample, points) {
  const start = sample.start ?? 0;
  const end = sample.end ?? sample.frames ?? Infinity;
  return points.filter((point) => point > start && point < end);
}

// The cue points inside the loop, or null if the file has none or they
// weren't read.
export function cuesInLoop(sample) {
  if (!sample.cuePoints || sample.cuePoints.length === 0) return null;
  return inLoop(sample, sample.cuePoints);
}

// Where the grid cuts the loop (after its start), in frames, or null if the
// loop's length isn't known.
export function gridPoints(sample, settings) {
  const frames = loopFrames(sample);
  const beats = loopBeats(sample, settings);
  if (frames === null || beats === null || !(beats > 0)) return null;
  const [, per] = settings.grid.split('/').map(Number);
  const step = frames / (beats * (per / 4)); // frames per slice (a bar is 4 beats)
  const start = sample.start ?? 0;
  const points = [];
  for (let at = start + step; at < start + frames - 0.5; at += step) points.push(Math.round(at));
  return points;
}

// Where a sample is cut, in the plugin's order (docs): the slice markers set
// in the app (sample.slices, written as `slices`), else the file's cue
// points, else the grid. Returns { source: 'markers' | 'cues' | 'grid',
// points } (points after the loop's start, which always starts a slice), or
// null if unknown.
export function slicePoints(sample, settings) {
  if (Array.isArray(sample.slices)) return { source: 'markers', points: inLoop(sample, sample.slices) };
  const cues = cuesInLoop(sample);
  if (cues !== null) return { source: 'cues', points: cues };
  const grid = gridPoints(sample, settings);
  return grid === null ? null : { source: 'grid', points: grid };
}

// How many slices a sample gets, or null if unknown.
export function sliceCount(sample, settings) {
  const cut = slicePoints(sample, settings);
  return cut === null ? null : cut.points.length + 1;
}

// A line about the name's first sample: tempo or beats, and where the
// slices come from.
function describe(sample, settings) {
  const parts = [];
  if (!isSliceMode(settings.mode)) {
    const frames = loopFrames(sample);
    if (frames === null || !sample.sampleRate) return '';
    const seconds = frames / sample.sampleRate;
    if (settings.length === 'own') return `${sample.path}: lasts ${seconds.toFixed(2)} s on every key`;
    const beats = loopBeats(sample, settings);
    if (!beats) return '';
    const tempo = (beats * 60) / seconds;
    return `${sample.path}: ${beats.toFixed(2)} beats, recorded at ${tempo.toFixed(1)} BPM; lasts ${beats.toFixed(2)} beats at the song's tempo`;
  }
  const frames = loopFrames(sample);
  const beats = loopBeats(sample, settings);
  if (frames !== null && sample.sampleRate && beats) {
    const tempo = (beats * 60) / (frames / sample.sampleRate);
    if (settings.length === 'beats') parts.push(`${tempo.toFixed(1)} BPM`);
    if (settings.length === 'tempo') parts.push(`${beats.toFixed(2)} beats`);
    if (settings.length === 'guess') parts.push(`the plugin will guess ${beats} beats (${tempo.toFixed(1)} BPM)`);
  }
  const source = slicePoints(sample, settings)?.source;
  if (source === 'markers') parts.push('sliced at your slice markers (the cue points and grid aren\'t used)');
  if (source === 'cues') parts.push("sliced at the file's cue points (the grid isn't used)");
  const count = sliceCount(sample, settings);
  if (count !== null) {
    let text = `${count} slice${count === 1 ? '' : 's'}`;
    if (settings.mode === 'slice_keys' && Number.isInteger(sample.loNote)) {
      text += `: ${midiToNoteName(sample.loNote)}–${midiToNoteName(Math.min(127, sample.loNote + count - 1))}`;
    }
    parts.push(text);
  }
  return parts.length > 0 ? `${sample.path}: ${parts.join(', ')}` : '';
}

// Sets each of the name's zones to cover one key per slice from its low note.
function fitKeyRanges(project, name, settings) {
  for (const sample of project.samples) {
    if (sample.name !== name || !isExportable(sample) || !Number.isInteger(sample.loNote)) continue;
    const count = sliceCount(sample, settings);
    if (count !== null) sample.hiNote = Math.min(127, sample.loNote + count - 1);
  }
}

// Export check for every name with slicing.
export function checkSlicing(project) {
  const problems = [];
  const names = new Set(project.samples.filter(isExportable).map((s) => s.name));
  for (const [name, settings] of Object.entries(project.slicing ?? {})) {
    if (!names.has(name)) continue;
    const label = `Slicing (${name})`;
    if (!SLICE_MODES.some(([value]) => value === settings.mode && value !== '')) problems.push(`${label}: unknown mode "${settings.mode}"`);
    if (settings.length === 'beats' && !(Number.isFinite(settings.beats) && settings.beats > 0)) {
      problems.push(`${label}: beats must be a number above 0`);
    }
    if (settings.length === 'tempo' && !(Number.isFinite(settings.originalTempo) && settings.originalTempo > 0)) {
      problems.push(`${label}: original tempo must be a number above 0`);
    }
    if (!lengthsFor(settings.mode).some(([value]) => value === settings.length)) {
      problems.push(`${label}: unknown length setting "${settings.length}"`);
    }
    if (!isSliceMode(settings.mode)) continue;
    if (!SLICE_GRIDS.includes(settings.grid)) problems.push(`${label}: unknown grid "${settings.grid}"`);
    if (!SLICE_GAPS.some(([value]) => value === settings.gaps)) problems.push(`${label}: unknown gaps setting "${settings.gaps}"`);
    if (!(Number.isFinite(settings.envelope) && settings.envelope >= 0 && settings.envelope <= 100)) {
      problems.push(`${label}: slice envelope must be a number from 0 to 100`);
    }
    // docs: slice keys on a grid needs the loop's length from beats or originalTempo.
    const samples = project.samples.filter((s) => s.name === name && isExportable(s));
    const usesGrid = samples.some((s) => !Array.isArray(s.slices) && cuesInLoop(s) === null);
    if (settings.mode === 'slice_keys' && settings.length === 'guess' && usesGrid) {
      problems.push(`${label}: slice keys on a grid needs Beats or Original tempo`);
    }
    // Slice markers: whole frames inside the file, in order.
    for (const s of samples) {
      if (!Array.isArray(s.slices)) continue;
      const ok = s.slices.every((point, i) => Number.isInteger(point) && point >= 0 && (s.frames === null || point < s.frames) && (i === 0 || point > s.slices[i - 1]));
      if (!ok) problems.push(`${s.path}: slice markers must be whole frames inside the file, in order`);
    }
  }
  return problems;
}

// `onChange` updates the export; `onControlsChange` also redraws Controls
// (leaving slice stretch removes the name's slice controls).
export function renderSlicingEditor(container, project, onChange, onControlsChange, removeSliceControls) {
  const rerender = () => renderSlicingEditor(container, project, onChange, onControlsChange, removeSliceControls);
  const names = [...new Set(project.samples.filter(isExportable).map((s) => s.name))].sort();

  const select = (options, value, onPick) => {
    const element = document.createElement('select');
    for (const [v, text] of options) element.append(new Option(text, v));
    element.value = value;
    element.addEventListener('change', () => onPick(element.value));
    return element;
  };
  const numberInput = (value, min, max, step, onInput) => {
    const input = document.createElement('input');
    input.type = 'number';
    input.min = min;
    if (max !== null) input.max = max;
    input.step = step;
    input.className = 'envelope-input';
    input.value = value ?? '';
    input.addEventListener('input', () => onInput(input.value === '' ? null : Number(input.value)));
    // The readout depends on it; redraw once editing is done.
    input.addEventListener('change', rerender);
    return input;
  };
  const field = (text, ...content) => {
    const label = document.createElement('label');
    label.className = 'effect-field';
    label.append(text, ...content);
    return label;
  };

  const rows = names.map((name) => {
    const settings = sliceSettings(project, name);
    const row = document.createElement('div');
    row.className = 'slice-row';
    const head = document.createElement('p');
    head.append(
      field(
        `${name} `,
        select(SLICE_MODES, settings?.mode ?? '', (mode) => {
          const wasStretch = settings?.mode === 'slice_stretch';
          if (mode === '') delete project.slicing[name];
          else if (settings) {
            settings.mode = mode;
            fitLength(settings);
          } else project.slicing[name] = newSettings(mode);
          // Slice controls only work in slice stretch (docs' table).
          if (wasStretch && mode !== 'slice_stretch') removeSliceControls(project, name);
          rerender();
          onControlsChange();
        }),
      ),
    );
    row.append(head);
    if (!settings) return row;

    const details = document.createElement('p');
    details.append(
      field(
        'Length ',
        select(lengthsFor(settings.mode), settings.length, (length) => {
          settings.length = length;
          rerender();
          onChange();
        }),
      ),
    );
    if (settings.length === 'beats') {
      details.append(' ', numberInput(settings.beats, 0, null, 1, (value) => { settings.beats = value; onChange(); }));
    } else if (settings.length === 'tempo') {
      details.append(' ', numberInput(settings.originalTempo, 0, null, 0.1, (value) => { settings.originalTempo = value; onChange(); }));
    }
    if (isSliceMode(settings.mode)) details.append(
      field(
        'Grid ',
        select(SLICE_GRIDS.map((g) => [g, g]), settings.grid, (grid) => {
          settings.grid = grid;
          rerender();
          onControlsChange();
        }),
      ),
    );
    if (settings.mode === 'slice_stretch') {
      details.append(
        field(
          'Gaps ',
          select(SLICE_GAPS, settings.gaps, (gaps) => {
            settings.gaps = gaps;
            onControlsChange();
          }),
        ),
      );
    }
    if (isSliceMode(settings.mode)) details.append(field('Slice envelope ', numberInput(settings.envelope, 0, 100, 1, (value) => { settings.envelope = value; onChange(); })));
    if (settings.mode === 'slice_keys') {
      const fit = document.createElement('button');
      fit.textContent = 'Fit key range';
      fit.title = 'Sets each zone of this name to one key per slice, from its low note.';
      fit.addEventListener('click', () => {
        fitKeyRanges(project, name, settings);
        rerender();
        onControlsChange();
      });
      details.append(' ', fit);
    }
    row.append(details);

    const first = project.samples.find((s) => s.name === name && isExportable(s));
    const readout = document.createElement('p');
    readout.className = 'hint';
    readout.textContent = describe(first, settings);
    row.append(readout);
    return row;
  });

  container.replaceChildren(...rows);
}
