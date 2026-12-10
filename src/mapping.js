// Works out each sample's key and velocity ranges from its parsed values and
// stores them on the sample (loNote, hiNote, loVel, hiVel). The export only
// reads these fields, so later the mapping grid can edit them directly.

// Every sample whose filename was parsed is exported.
export function isExportable(sample) {
  return sample.parseError === null;
}

// Release samples (their name is in project.releaseNames) play when a key is
// released. They're mapped and exported separately from the normal ones.
export function isRelease(project, sample) {
  return (project.releaseNames ?? []).includes(sample.name);
}

// The sample's legato trigger: 'first' (only when no other note is held),
// 'legato' (only when one is), or null (every note). Release samples have none.
export function legatoTrigger(project, sample) {
  if (isRelease(project, sample)) return null;
  return project.legatoTriggers?.[sample.name] ?? null;
}

// Which mapping the sample belongs to: 'release' (key up), 'legato' (legato
// transitions, which share keys with the normal samples) or 'normal'.
export function sampleKind(project, sample) {
  if (isRelease(project, sample)) return 'release';
  return legatoTrigger(project, sample) === 'legato' ? 'legato' : 'normal';
}

// The sample's articulation number (key switching), or 0 for none.
export function articulationOf(project, sample) {
  return project.articulations?.[sample.name] ?? 0;
}

// The articulation numbers in use, lowest first.
export function usedArticulations(project) {
  const used = project.samples.filter(isExportable).map((s) => articulationOf(project, s));
  return [...new Set(used)].filter((n) => n > 0).sort((a, b) => a - b);
}

// An articulation's name for menus: its sample names, e.g. "Sustain" or
// "Sustain / Legato".
export function articulationLabel(project, articulation) {
  const names = project.samples.filter((s) => isExportable(s) && articulationOf(project, s) === articulation).map((s) => s.name);
  return [...new Set(names)].sort().join(' / ');
}

// An articulation's starting volume, 0–1 (null while its box is blank).
export function articulationVolume(project, articulation) {
  const volume = project.articulationVolumes?.[articulation];
  return volume === undefined ? 1 : volume;
}

// The sample's mix layer number, or 0 for none. Mix layers play together on
// the same keys (e.g. close and room mics), each with its own volume.
export function mixLayerOf(project, sample) {
  return project.mixLayers?.[sample.name] ?? 0;
}

// The mix layer numbers in use, lowest first.
export function usedMixLayers(project) {
  const used = project.samples.filter(isExportable).map((s) => mixLayerOf(project, s));
  return [...new Set(used)].filter((n) => n > 0).sort((a, b) => a - b);
}

// A mix layer's starting volume, 0–1 (null while its box is blank).
export function mixLayerVolume(project, mixLayer) {
  const volume = project.mixLayerVolumes?.[mixLayer];
  return volume === undefined ? 1 : volume;
}

// A mix layer's own pan (−100–100, added to each sample's pan), tuning
// (semitones) and envelope, with defaults for anything not set.
// output: null (main output) or a bus id the layer plays through instead;
// send: null or a bus id it also sends to, at sendLevel (0–1).
export const MIX_LAYER_DEFAULTS = {
  pan: 0, tuning: 0, ownEnvelope: false, attack: 0, decay: 0, sustain: 1, release: 0.5,
  output: null, send: null, sendLevel: 0.5,
};
export function mixLayerSettings(project, mixLayer) {
  return { ...MIX_LAYER_DEFAULTS, ...project.mixLayerSettings?.[mixLayer] };
}

// A mix layer's name for labels: its sample names, e.g. "Close" or "Close / CloseRel".
export function mixLayerLabel(project, mixLayer) {
  const names = project.samples.filter((s) => isExportable(s) && mixLayerOf(project, s) === mixLayer).map((s) => s.name);
  return [...new Set(names)].sort().join(' / ');
}

// Samples that are mapped together: the same articulation, mix layer and kind
// (normal, legato or release). Different sets normally cover the same keys on purpose.
export function mappingSet(project, sample) {
  return `${articulationOf(project, sample)}|${mixLayerOf(project, sample)}|${sampleKind(project, sample)}`;
}

// A "zone" is a set of round-robin variations of one sound: samples with the
// same name, filename note and velocity layer. They always share the same key
// and velocity ranges, and the grid draws them as one rectangle.
export function zoneKey(sample) {
  return `${sample.name}|${sample.fileNote}|${sample.velocityLayer}`;
}

// Returns the zones as arrays of samples, each sorted by round-robin number.
export function getZones(project) {
  const zones = new Map();
  for (const sample of project.samples.filter(isExportable)) {
    const key = zoneKey(sample);
    if (!zones.has(key)) zones.set(key, []);
    zones.get(key).push(sample);
  }
  return [...zones.values()].map((zone) => zone.sort((a, b) => a.roundRobin - b.roundRobin));
}

export function autoMap(project) {
  for (const sample of project.samples) {
    sample.loNote = sample.hiNote = sample.loVel = sample.hiVel = null;
  }

  // Each mapping set (articulation, normal or release) is mapped on its own,
  // so e.g. a release sample on a key without a normal sample doesn't split
  // the normal samples' ranges.
  const sets = new Map();
  for (const sample of project.samples.filter(isExportable)) {
    const key = mappingSet(project, sample);
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key).push(sample);
  }
  for (const samples of sets.values()) mapSet(samples);
}

// Auto-maps one mapping set of samples.
function mapSet(samples) {
  const layers = uniqueSorted(samples.map((s) => s.velocityLayer));

  // The outer zones stop at the set's lowest and highest recorded notes (taken
  // over all layers, so every layer covers the same keys). A set with only one
  // note has no neighbour to meet, so it keeps the whole keyboard.
  const allNotes = uniqueSorted(samples.map((s) => s.fileNote));
  const single = allNotes.length === 1;
  const bottom = single ? 0 : allNotes[0];
  const top = single ? 127 : allNotes[allNotes.length - 1];

  layers.forEach((layer, index) => {
    const inLayer = samples.filter((s) => s.velocityLayer === layer);
    const [loVel, hiVel] = velocityRange(index, layers.length);
    const notes = uniqueSorted(inLayer.map((s) => s.fileNote));

    // "Stretch to nearest": each key plays the sample with the nearest root note,
    // between the set's bottom and top notes.
    for (const sample of inLayer) {
      const i = notes.indexOf(sample.fileNote);
      sample.loNote = i === 0 ? bottom : splitPoint(notes[i - 1], notes[i]) + 1;
      sample.hiNote = i === notes.length - 1 ? top : splitPoint(notes[i], notes[i + 1]);
      sample.loVel = loVel;
      sample.hiVel = hiVel;
    }
  });
}

// The highest key that still belongs to the lower of two neighbouring root
// notes: halfway between them, e.g. 60 and 64 -> 62.
function splitPoint(lower, upper) {
  return Math.floor((lower + upper) / 2);
}

// Splits velocity 1–127 evenly. index 0 is the softest layer.
// 2 layers -> 1–63, 64–127. 3 layers -> 1–42, 43–84, 85–127.
function velocityRange(index, count) {
  const lo = Math.floor((index * 127) / count) + 1;
  const hi = Math.floor(((index + 1) * 127) / count);
  return [lo, hi];
}

function uniqueSorted(numbers) {
  return [...new Set(numbers)].sort((a, b) => a - b);
}

// Re-picking the folder: `project.samples` holds the freshly read files and
// `previousSamples` the ones from before. Files are matched by path:
// - still there: keep their root note, key/velocity ranges and loop settings
//   (header info comes from the fresh read, in case the file was edited);
// - new, in a zone that already exists (e.g. another round-robin): copy that
//   zone's root note and ranges;
// - new, in a new zone: the ranges auto-map would give it, leaving the other
//   zones alone (so it may overlap them);
// - gone: dropped (they're simply not in the fresh list).
// Returns what happened, for the summary.
export function mergeSamples(project, previousSamples) {
  const previous = new Map(previousSamples.map((s) => [s.path, s]));
  const kept = new Map(); // zone key -> a kept sample in that zone
  const added = [];

  for (const sample of project.samples) {
    const old = previous.get(sample.path);
    if (old) {
      // Values set by hand replace what the filename gave (usually nothing).
      if (old.manual) for (const key of MANUAL_FIELDS) sample[key] = old[key];
      for (const key of KEPT_FIELDS) sample[key] = old[key];
      if (isExportable(sample)) kept.set(zoneKey(sample), sample);
    } else {
      added.push(sample);
    }
  }

  const newZones = placeSamples(project, added, kept);

  const paths = new Set(project.samples.map((s) => s.path));
  return {
    kept: project.samples.length - added.length,
    added: added.length,
    newZones: [...newZones],
    removed: previousSamples.filter((s) => !paths.has(s.path)).map((s) => s.path),
  };
}

// Places samples that have just become exportable (new on a re-pick, or
// assigned by hand): one whose zone already has samples joins it with that
// zone's ranges and root note; one in a new zone gets the ranges auto-map
// would give it, leaving every other zone alone (so it may overlap them).
// `existing` maps zone keys to a sample already placed there; by default,
// every other exportable sample. Returns the keys of the new zones.
export function placeSamples(project, samples, existing = null) {
  if (existing === null) {
    existing = new Map();
    for (const s of project.samples) if (isExportable(s) && !samples.includes(s)) existing.set(zoneKey(s), s);
  }
  // Where auto-map would put everything, worked out on copies so nothing
  // already mapped changes.
  const copies = project.samples.map((s) => ({ ...s }));
  autoMap({ ...project, samples: copies });

  const newZones = new Set();
  for (const sample of samples.filter(isExportable)) {
    const zone = existing.get(zoneKey(sample));
    const source = zone ?? copies[project.samples.indexOf(sample)];
    for (const key of ['rootNote', 'loNote', 'hiNote', 'loVel', 'hiVel']) sample[key] = source[key];
    if (!zone) newZones.add(zoneKey(sample));
  }
  return [...newZones];
}

// After a name is marked or unmarked as release samples, or its articulation
// or mix layer changes (so it's in a different mapping set): gives that name's samples
// the ranges auto-map would give them now, leaving every other zone (and
// root notes) as they are.
export function remapName(project, name) {
  const copies = project.samples.map((s) => ({ ...s }));
  autoMap({ ...project, samples: copies });
  project.samples.forEach((sample, i) => {
    if (sample.name !== name || !isExportable(sample)) return;
    for (const key of ['loNote', 'hiNote', 'loVel', 'hiVel']) sample[key] = copies[i][key];
  });
}

// What a sample set by hand keeps when the folder is re-picked.
const MANUAL_FIELDS = ['name', 'fileNote', 'velocityLayer', 'roundRobin', 'parseError', 'manual'];

// What a sample keeps when the folder is re-picked.
const KEPT_FIELDS = [
  'rootNote', 'loNote', 'hiNote', 'loVel', 'hiVel', 'start', 'end',
  'loopEnabled', 'loopStart', 'loopEnd', 'loopCrossfade', 'volumeDb', 'pan', 'tuning',
  'previousNotes', 'legatoInterval', 'slices',
];
