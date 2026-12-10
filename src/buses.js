// The Buses section: extra effect chains that mix layers can play through
// or send to (docs: "The <buses> element"; tested with test-samples/BusTest).
// Each bus has a name, a volume (busVolume, 0–1) and its own effects, and
// goes to the main output, where the instrument-wide effects also process it.
//
// A bus is an insert chain, not a pure "wet" return: reverb and delay pass
// the dry sound through as well, so a layer sent to them is heard twice
// (louder). Playing a layer through the bus instead avoids that. A
// convolution at mix 1 is wet only, so it suits a send.

import { renderEffectsEditor } from './effects.js';
import { usedMixLayers, mixLayerSettings } from './mapping.js';
import { addControl, removeBusControls, updateSendControl } from './ui.js';

const MAX_BUSES = 16;

// `onStructureChange` redraws the whole page (bus names and the list of
// buses appear in the Mix layers section); `onChange` redraws the controls,
// modulators and XML (for volume and effect changes).
export function renderBusesEditor(container, project, onStructureChange, onChange) {
  const list = document.createElement('div');
  project.buses.forEach((bus, index) => {
    const item = document.createElement('div');
    item.className = 'bus-item';

    const top = document.createElement('p');
    const name = document.createElement('input');
    name.className = 'control-label';
    name.value = bus.name;
    name.addEventListener('change', () => {
      bus.name = name.value;
      onStructureChange(); // titles in Mix layers, Controls and panels
    });
    const volume = document.createElement('input');
    volume.type = 'number';
    volume.min = 0;
    volume.max = 1;
    volume.step = 0.05;
    volume.className = 'envelope-input';
    volume.value = bus.volume;
    volume.addEventListener('input', () => {
      bus.volume = volume.value === '' ? null : Number(volume.value);
      onChange();
    });
    const remove = document.createElement('button');
    remove.textContent = 'Remove bus';
    remove.title = 'Remove this bus, its effects and their controls. Mix layers using it go back to the main output.';
    remove.addEventListener('click', () => {
      project.buses.splice(index, 1);
      removeBusControls(project, bus);
      // Mix layers playing through or sending to it go back to the main output.
      for (const mixLayer of usedMixLayers(project)) {
        const settings = mixLayerSettings(project, mixLayer);
        if (settings.output !== bus.id && settings.send !== bus.id) continue;
        project.mixLayerSettings[mixLayer] = {
          ...settings,
          output: settings.output === bus.id ? null : settings.output,
          send: settings.send === bus.id ? null : settings.send,
        };
        updateSendControl(project, mixLayer);
      }
      onStructureChange();
    });
    const volumeLabel = document.createElement('label');
    volumeLabel.className = 'envelope-field';
    volumeLabel.append('Volume ', volume, ' (0–1)');
    top.append(`Bus ${index + 1}: `, name, ' ', volumeLabel, ' ', remove);

    const effects = document.createElement('div');
    renderEffectsEditor(effects, project, onChange, false, bus);
    item.append(top, effects);
    list.append(item);
  });

  const add = document.createElement('button');
  add.textContent = 'Add bus';
  add.disabled = project.buses.length >= MAX_BUSES;
  add.addEventListener('click', () => {
    const number = project.nextBusNumber++;
    const bus = { id: `bus${number}`, name: `Bus ${number}`, volume: 1, effects: [] };
    project.buses.push(bus);
    addControl(project, bus.id, 'volume');
    onStructureChange();
  });
  const addRow = document.createElement('p');
  addRow.append(add, project.buses.length >= MAX_BUSES ? ' (Decent Sampler allows 16 buses)' : '');

  container.replaceChildren(list, addRow);
}
