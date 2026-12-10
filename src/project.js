// The project data is the app's single source of truth. The .dspreset XML
// will be generated from it on export (step 4). Later steps add fields to
// each sample (e.g. loop points).

import { createArpeggiator } from './arpeggiator.js';
import { LOOK_DEFAULTS } from './look.js';

// The docs' default envelope curve shapes (-100 = log, 0 = linear, 100 = exp).
// Curves still at these values aren't exported.
export const CURVE_DEFAULTS = { attackCurve: -100, decayCurve: 100, releaseCurve: 100 };

export function createProject(folderName) {
  return {
    folderName,
    // How Decent Sampler picks between round-robins (docs: seqMode).
    roundRobinMode: 'round_robin',
    // Instrument volume, linear (docs: volume on <groups>, default 1.0).
    // Only exported when changed.
    volume: 1,
    // How much velocity affects loudness, 0–1 (docs: ampVelTrack). null means
    // not written, so Decent Sampler's own default applies.
    velocityTracking: null,
    // Instrument tuning in semitones and pan offset (−100 to 100) (docs:
    // globalTuning, globalPan on <groups>). Only exported when not 0.
    globalTuning: 0,
    globalPan: 0,
    // Glide (portamento) for the whole instrument (docs: glideTime in
    // seconds, glideMode on <groups>). 0 means no glide. 'legato' (the docs'
    // default) glides only from a held note; 'always' from the last note.
    glideTime: 0,
    glideMode: 'legato',
    // One voice at a time (docs: polyphony="1" on a <tag>). Each mix layer is
    // monophonic on its own; release samples are left out.
    monophonic: false,
    // In a monophonic instrument, releasing the sounding key plays a key
    // that's still held again, like a mono synth (docs: returnToHeldNote on
    // <groups>, Decent Sampler 1.41; tested in the plugin).
    returnToHeldNote: false,
    // In a monophonic instrument with glide, a legato glide carries on the
    // sounding note instead of starting it again (docs: glideRetrigger="false"
    // on <groups>, Decent Sampler 1.41; tested in the plugin). false = the
    // docs' default (restart), which isn't written.
    smoothLegato: false,
    // One amp envelope for the whole instrument (docs: attack, decay, sustain,
    // release on <groups>). Only exported when `enabled` is true. Times in
    // seconds, sustain 0–1. These names are what UI controls will bind to.
    envelope: { enabled: false, attack: 0, decay: 0, sustain: 1, release: 0.5, ...CURVE_DEFAULTS },
    // Instrument-wide effects in processing order, e.g.
    // { id: 'fx1', kind: 'filter', type: 'lowpass', frequency: 800, resonance: 0.7 }.
    effects: [],
    // Counter for effect ids, so an id is never reused after an effect is removed.
    nextEffectNumber: 1,
    // Per-note effects: a chain copied into every <group>, so each note gets
    // its own copy (docs: group-level effects). Same shape as effects, ids
    // nfx1, nfx2…; only filter, gain and chorus.
    noteEffects: [],
    nextNoteEffectNumber: 1,
    // Buses (docs: <buses>), e.g. { id: 'bus1', name: 'Bus 1', volume: 1,
    // effects: [...] }. Bus effects share the effect ids (fx1, fx2…); their
    // controls find them by bus and place in the chain (BusTest J1). Mix layers
    // play through a bus or send to one (mixLayerSettings output / send).
    buses: [],
    nextBusNumber: 1,
    // LFOs, e.g. { id: 'lfo1', kind: 'lfo', enabled: true, shape: 'sine',
    // frequency: 5, modAmount: 1, delayTime: 0, scope: 'global', targets:
    // [{ effectId: null, key: 'globalTuning', behavior: 'modulate', min: -0.2, max: 0.2 }] }.
    // See modulators.js.
    modulators: [],
    nextModulatorNumber: 1,
    // Note sequences, each with its step-grid notes and trigger keys. See
    // sequences.js (createSequence) for the shape.
    sequences: [],
    nextSequenceNumber: 1,
    // The arpeggiator's settings; see arpeggiator.js (createArpeggiator).
    arpeggiator: createArpeggiator(),
    // Decent Sampler's window (docs: <ui>), only exported when there are
    // controls. bgColor is 8-digit ARGB. Each control is e.g.
    // { kind: 'knob', effectId: 'fx1', key: 'frequency', label: 'Frequency',
    //   style: 'knob', minValue: 0, maxValue: 22000 }
    // or { kind: 'button', effectId: 'fx1', key: 'enabled' }.
    // effectId is the id of the effect or modulator (e.g. 'lfo1') the control
    // belongs to, or null for Global controls (volume, velocity tracking, tuning,
    // pan) and Amp envelope controls.
    // positions: null for the automatic layout, or each panel's dragged
    // position, keyed 'global', 'amp' or the effect id, e.g. { amp: { x: 8, y: 8 } }.
    // width and height: the window size in UI pixels (docs: <ui width height>).
    // keyColors: coloured key ranges on the plugin's keyboard (keycolors.js).
    // elements: free images, text, lines and oscilloscopes (elements.js).
    // knobImage: a filmstrip picture for every knob (knobimage.js).
    // buttonImage: On/Off pictures for every button (buttonimage.js).
    // pads: XY pads, each with two knob-like axes (pads.js).
    // look: colours and opacity of every panel and knob (look.js).
    // bgImage, coverArt: paths of images in the folder, or '' for none (docs:
    // bgImage and coverArt on <ui>).
    ui: { bgColor: 'FF2A2A2A', width: 812, height: 375, controls: [], positions: null, keyColors: [], bgImage: '', coverArt: '', elements: [],
      knobImage: { path: '', numFrames: null, orientation: 'vertical', hoverPath: '', drag: 'vertical' },
      buttonImage: { on: '', off: '', onHover: '', offHover: '' }, pads: [],
      look: { ...LOOK_DEFAULTS } },
    // The PNG and JPEG files in the picked folder (paths), for the background
    // image and cover art menus. Updated every time the folder is picked.
    imageFiles: [],
    // Sample names whose samples play when a key is released (docs: trigger
    // "release"), e.g. ['PianoRel']. They're exported in their own groups.
    releaseNames: [],
    // How much quieter a release sample gets per second the key was held, in
    // dB (docs: releaseTriggerDecay). null means not written (no decay).
    releaseDecay: null,
    // Release samples play to the end of the file instead of following the
    // instrument's amp envelope (docs: ampEnvEnabled="false" on their groups).
    releaseIgnoresEnvelope: false,
    // Choking by sample name: which names cut each one off, e.g.
    // { HatOpen: ['HatClosed', 'HatOpen'] } (the closed hat and a new open hat
    // stop the open hat; docs: tags, silencedByTags). Not necessarily both ways.
    chokedBy: {},
    // Most notes of a name that can sound at once, e.g. { Crash: 2 } (docs:
    // polyphony on <tag>). Names not listed have no limit.
    voiceLimits: {},
    // How a cut-off sample stops: 'fast' (immediately, the docs' default),
    // 'normal' (the amp envelope's release; docs: silencingMode) or 'decay'
    // (a fade over chokeDecay seconds; docs: silencingDecay).
    chokeMode: 'fast',
    chokeDecay: 0.05,
    // Key switching: articulation number by sample name, e.g. { Sustain: 1,
    // Pizz: 2 }, and each articulation's keyswitch note, e.g. { 1: 24, 2: 25 }.
    // Names without an articulation always play. The lowest articulation used
    // is on when the preset loads.
    articulations: {},
    keyswitches: {},
    // Each articulation's starting volume, 0–1, by number, e.g. { 2: 0.5 }
    // (docs: volume on <tag>). Missing means 1, which isn't written.
    articulationVolumes: {},
    // Mix layers by sample name, e.g. { Close: 1, Room: 2 }: they play together
    // on the same keys, and each is exported with tags="mixN" so a volume knob
    // can set its level (docs: TAG_VOLUME). Names without one have no tag.
    mixLayers: {},
    // Each mix layer's starting volume, 0–1, by number, e.g. { 2: 0.5 }
    // (docs: volume on <tag>). Missing means 1, which isn't written.
    mixLayerVolumes: {},
    // Each mix layer's own pan, tuning and (optionally) envelope, by number,
    // e.g. { 2: { pan: -50, tuning: 0, ownEnvelope: true, attack: 2, decay: 0,
    // sustain: 1, release: 0.5 } } (docs: groupPan, groupTuning and attack,
    // decay, sustain, release on <group>). Missing means the defaults in
    // mapping.js (mixLayerSettings): nothing is written.
    mixLayerSettings: {},
    // Legato triggers by sample name (docs: trigger on <group>), e.g.
    // { Sustain: 'first', Slur: 'legato' }: 'first' plays only when no other
    // note is held, 'legato' only when one is. Names without one play on
    // every note. Release samples ignore it.
    legatoTriggers: {},
    // Slicing by sample name (slicing.js), e.g. { Break: { mode:
    // 'slice_stretch', length: 'beats', beats: 8, originalTempo: 120,
    // grid: '1/16', gaps: 'forward', envelope: 100 } }. Names without one
    // play normally.
    slicing: {},
    samples: [],
  };
}

// `info` is the result of readWavInfo, or null if the header wasn't read.
// `readError` explains why reading the header failed, or is null.
// `parsed` is the result of parseFilename, or null if it failed.
// `parseError` explains why the filename didn't match the format, or is null.
export function createSample({ path, sizeBytes, info, readError, parsed, parseError }) {
  return {
    path, // relative to the instrument folder, e.g. "Samples/Piano_C3_v1_rr1.wav"
    sizeBytes,
    sampleRate: info ? info.sampleRate : null,
    channels: info ? info.channels : null,
    bitDepth: info ? info.bitDepth : null,
    frames: info ? info.frames : null,
    // The file's cue points in frames ([] if none; null if not read, e.g. a
    // project saved before they were read). Used as slice points (slicing.js).
    cuePoints: info ? info.cuePoints : null,
    // Slice markers set on the waveform, in frames, sorted (docs: slices on
    // <sample>); null to let the plugin use the cue points or the grid.
    slices: null,
    readError,
    name: parsed ? parsed.name : null,
    rootNote: parsed ? parsed.rootNote : null, // can be changed in the grid
    fileNote: parsed ? parsed.rootNote : null, // the note in the filename; never changes
    velocityLayer: parsed ? parsed.velocityLayer : null,
    roundRobin: parsed ? parsed.roundRobin : null,
    parseError,
    // true when name, note, layer and round-robin were set by hand in the
    // file table (assign.js) because the filename didn't match the format.
    manual: false,
    // Key and velocity ranges, set by autoMap (mapping.js).
    loNote: null,
    hiNote: null,
    loVel: null,
    hiVel: null,
    // Trim in frames, set in the Trim and loop box (loops.js). null means the
    // file's own start/end, and nothing is exported.
    start: null,
    end: null,
    // Loop settings in frames, set in the Trim and loop box (loops.js).
    loopEnabled: false,
    loopStart: null,
    loopEnd: null,
    loopCrossfade: 0,
    // Level and tuning, set in the Level and tuning box (levels.js): volume
    // in dB, pan −100 (left) to 100 (right), tuning in semitones (docs:
    // volume, pan, tuning on <sample>). Values at 0 aren't exported.
    volumeDb: 0,
    pan: 0,
    tuning: 0,
    // Legato conditions, set in the Legato box under the grid (legato.js) and
    // only exported on "legato only" samples (docs: previousNotes,
    // legatoInterval on <sample>): play only when the previous note is one of
    // these MIDI numbers (empty = any), and only when the new note minus the
    // previous one is this many semitones (null = any).
    previousNotes: [],
    legatoInterval: null,
  };
}
