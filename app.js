import { createScene } from './scene.js';
import {
  TARGETS, configure, connect, createState, disconnect, getObjectives,
  getScore, injectFault, runTest,
} from './sim.js';

const byId = (id) => document.getElementById(id);
const saveKey = 'networkya.opening-day.v1';
const serviceLabels = {
  dhcp: ['Automatic addressing', 'DHCP · Assign a desk PC address'],
  http: ['Staff web service', 'HTTP · Publish the staff portal'],
  dns: ['Office name record', 'DNS · Point the portal name to the server'],
  gateway: ['ISP default route', 'Routing · Send remote requests upstream'],
};
const testLabels = {
  ip: 'Staff portal by IP',
  name: 'Staff portal by name',
  external: 'Provider status page',
};
const equipment = [
  ['Desk PC', ['desk']],
  ['Access switch', ['sw1', 'sw2', 'sw3']],
  ['Web server', ['server']],
  ['Gateway', ['router-lan', 'router-wan']],
  ['Provider', ['isp']],
];
const portLabels = {
  desk: 'Ethernet', server: 'Ethernet', sw1: '01', sw2: '02', sw3: '03',
  'router-lan': 'LAN', 'router-wan': 'WAN', isp: 'Uplink',
};
const validPort = (id) => Object.hasOwn(portLabels, id);
let state = loadState();
let selected = null;
let lastTest = null;
let configFeedback = '';
let feedback = 'Select two free ports to connect them.';
let scene = null;

const element = (tag, className, value) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value) node.textContent = value;
  return node;
};

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(saveKey));
    const initial = createState();
    if (!saved || !Array.isArray(saved.cables) || !saved.settings || !saved.checks) return initial;
    const claimed = new Set();
    for (const cable of saved.cables) {
      if (!Array.isArray(cable) || cable.length !== 2) return initial;
      const [a, b] = cable;
      if (!validPort(a) || !validPort(b) || a === b || claimed.has(a) || claimed.has(b)) return initial;
      claimed.add(a);
      claimed.add(b);
    }
    if (!['build', 'diagnosis', 'complete'].includes(saved.phase)
      || Object.keys(serviceLabels).some((key) => typeof saved.settings[key] !== 'boolean')
      || Object.keys(testLabels).some((key) => typeof saved.checks[key] !== 'boolean')) return initial;
    return { ...initial, ...saved };
  } catch {
    return createState();
  }
}

function saveState() {
  try {
    localStorage.setItem(saveKey, JSON.stringify(state));
    byId('save-status').textContent = 'Saved on this device';
  } catch {
    byId('save-status').textContent = 'Session only';
  }
}

function gameplayButton(label, className = '') {
  const button = element('button', className, label);
  button.type = 'button';
  return button;
}

function deviceName(port) {
  const [group] = equipment.find(([, ports]) => ports.includes(port)) ?? [];
  return group ? group + ' · ' + portLabels[port] : port;
}

const portButtons = new Map();
const overlayButtons = new Map();
for (const [label, ports] of equipment) {
  const group = element('div', 'port-group');
  group.append(element('span', 'port-group-label', label));
  for (const id of ports) {
    const button = gameplayButton('', 'port');
    button.append(element('span', 'port-led'), element('span', 'port-label', portLabels[id]));
    button.dataset.port = id;
    button.addEventListener('click', () => selectPort(id));
    portButtons.set(id, button);
    group.append(button);

    const overlay = gameplayButton('', 'scene-port');
    overlay.title = deviceName(id);
    overlay.setAttribute('aria-label', deviceName(id));
    overlay.tabIndex = -1;
    overlay.hidden = true;
    overlay.dataset.scenePort = id;
    overlay.addEventListener('click', () => selectPort(id));
    overlayButtons.set(id, overlay);
    byId('scene-ports').append(overlay);
  }
  byId('port-controls').append(group);
}

function selectPort(id) {
  if (selected === id) {
    selected = null;
    feedback = 'Select two free ports to connect them.';
  } else if (!selected || state.cables.some((cable) => cable.includes(selected))) {
    selected = id;
    const cable = state.cables.find((pair) => pair.includes(id));
    feedback = cable
      ? deviceName(id) + ' is connected to ' + deviceName(cable.find((port) => port !== id)) + '.'
      : 'Cable attached to ' + deviceName(id) + '. Choose a second port.';
  } else {
    const outcome = connect(state, selected, id);
    feedback = outcome.ok ? deviceName(selected) + ' → ' + deviceName(id) : outcome.message;
    if (outcome.ok) {
      selected = null;
      if (state !== outcome.state) lastTest = null;
    }
    update(outcome.state);
    return;
  }
  render();
}

byId('unplug').addEventListener('click', () => {
  if (!selected) return;
  const outcome = disconnect(state, selected);
  feedback = outcome.ok ? 'Unplugged ' + deviceName(selected) + '.' : outcome.message;
  selected = null;
  if (outcome.ok) lastTest = null;
  update(outcome.state);
});

const serviceInputs = new Map();
for (const [id, [title, detail]] of Object.entries(serviceLabels)) {
  const label = element('label', 'config-field');
  const copy = element('span', 'config-copy');
  copy.append(element('strong', '', title), element('small', '', detail));
  const check = element('input', 'service-switch');
  check.type = 'checkbox';
  check.name = id;
  check.setAttribute('role', 'switch');
  check.addEventListener('change', () => {
    const outcome = configure(state, id, check.checked);
    if (outcome.ok) lastTest = null;
    configFeedback = outcome.ok ? '' : outcome.message;
    update(outcome.state);
  });
  label.append(copy, check);
  serviceInputs.set(id, check);
  byId('services').append(label);
}

const testButtons = new Map();
for (const [id, title] of Object.entries(testLabels)) {
  const button = gameplayButton('', 'test-button');
  const copy = element('span', 'test-copy');
  copy.append(element('strong', '', title), element('small', '', TARGETS[id]));
  const status = element('span', 'test-status', 'Run');
  button.append(copy, status);
  button.dataset.test = id;
  button.addEventListener('click', () => {
    const outcome = runTest(state, id);
    lastTest = { target: id, ...outcome };
    update(outcome.state);
  });
  testButtons.set(id, { button, status });
  byId('tests').append(button);
}

function openDialog(title, contents, actions) {
  byId('modal-title').textContent = title;
  byId('modal-body').replaceChildren(...contents);
  byId('modal-actions').replaceChildren(...actions);
  byId('modal').showModal();
}

function showHelp() {
  const steps = [
    'Connect the desk PC, web server, and gateway LAN port to the three access-switch ports. Any order on the switch works.',
    'Connect the gateway WAN port to the provider uplink.',
    'Enable DHCP and the staff web service. Request the staff portal by IP from the desk PC.',
    'Enable the DNS record and default route, then test the portal by name and the provider page.',
    'When the incident arrives, compare requests by IP and name before changing a service.',
  ];
  const list = element('ol', 'guide-steps');
  list.append(...steps.map((step) => element('li', '', step)));
  const glossary = element('p', 'muted', 'The switch links devices in the office. The gateway links the office to another network. DNS turns a name into an address.');
  const close = gameplayButton('Back to the office', 'primary');
  close.addEventListener('click', () => byId('modal').close());
  openDialog('Field guide', [list, glossary], [close]);
}
byId('help').addEventListener('click', showHelp);

byId('reset').addEventListener('click', () => {
  const cancel = gameplayButton('Keep playing', 'icon-button');
  const reset = gameplayButton('Restart mission', 'primary');
  cancel.addEventListener('click', () => byId('modal').close());
  reset.addEventListener('click', () => {
    selected = null;
    lastTest = null;
    configFeedback = '';
    feedback = 'Select two free ports to connect them.';
    update(createState());
    byId('modal').close();
  });
  openDialog('Restart Opening Day?', [
    element('p', '', 'This clears your cabling, service settings, and score for this mission.'),
  ], [cancel, reset]);
});

for (const button of document.querySelectorAll('[data-view]')) {
  button.addEventListener('click', () => {
    for (const sibling of document.querySelectorAll('[data-view]')) {
      sibling.setAttribute('aria-pressed', String(sibling === button));
    }
    scene?.setView(button.dataset.view);
    byId('viewport-label').textContent = button.dataset.view === 'rack'
      ? 'Northstar · Rack A' : 'Northstar · Floor 01';
  });
}

function update(nextState) {
  state = nextState;
  saveState();
  render();
}

function renderMission() {
  const objectives = getObjectives(state);
  const done = objectives.filter((job) => job.done).length;
  byId('progress').max = objectives.length;
  byId('progress').value = done;
  byId('progress-label').textContent = done + ' / ' + objectives.length;
  byId('objectives').replaceChildren(...objectives.map((job, index) => {
    const item = element('li', 'objective' + (job.done ? ' is-complete' : ''));
    item.dataset.complete = String(job.done);
    item.append(element('span', 'objective-index', job.done ? '✓' : String(index + 1).padStart(2, '0')));
    item.append(element('span', 'objective-copy', job.label));
    return item;
  }));

  const phase = byId('phase');
  phase.textContent = { build: 'Build', diagnosis: 'Incident', complete: 'Complete' }[state.phase];
  phase.dataset.tone = { build: 'warn', diagnosis: 'bad', complete: 'good' }[state.phase];
  byId('mission-description').textContent = {
    build: 'The team arrives this morning. Wire the office, publish the staff portal, and bring the new internet line online.',
    diagnosis: 'The front desk says the staff portal stopped opening by name. Find the failing step and restore access.',
    complete: 'The office is online and the staff portal is working again. Your opening-day report is ready.',
  }[state.phase];

  const action = byId('mission-action');
  const ready = Object.keys(testLabels).every((id) => state.checks[id]);
  if (state.phase === 'complete') {
    const { score, max, rank } = getScore(state);
    const scorebook = element('div', 'score-summary');
    scorebook.append(element('strong', '', score + ' / ' + max), element('span', '', rank));
    const share = gameplayButton('Download scorecard', 'primary');
    share.addEventListener('click', downloadScorecard);
    action.replaceChildren(scorebook, share);
  } else if (state.phase === 'build' && ready) {
    const incident = gameplayButton('Start the incident', 'primary');
    incident.id = 'start-incident';
    incident.addEventListener('click', () => {
      const outcome = injectFault(state);
      lastTest = null;
      update(outcome.state);
      testButtons.get('name').button.focus();
    });
    action.replaceChildren(element('p', 'muted', 'All acceptance checks passed. Run the outage drill.'), incident);
  } else {
    const tip = state.phase === 'diagnosis'
      ? 'Tip: run both staff portal requests and compare their traces.'
      : 'New to networking? The field guide walks through the first setup.';
    action.replaceChildren(element('p', 'muted', tip));
  }
}

function renderPorts() {
  for (const [id, button] of portButtons) {
    const linked = state.cables.some((pair) => pair.includes(id));
    for (const control of [button, overlayButtons.get(id)]) {
      control.classList.toggle('is-connected', linked);
      control.classList.toggle('is-selected', selected === id);
      control.classList.toggle('is-available', !!selected && selected !== id && !linked);
      control.setAttribute('aria-pressed', String(selected === id));
      control.setAttribute('aria-label', deviceName(id) + (linked ? ', connected' : ', free'));
    }
  }
  byId('unplug').disabled = !state.cables.some((pair) => pair.includes(selected));
  byId('cable-feedback').textContent = feedback;
  byId('link-status').textContent = state.cables.length + (state.cables.length === 1 ? ' link' : ' links');
}

function renderConsole() {
  byId('config-feedback').textContent = configFeedback;
  byId('config-feedback').hidden = !configFeedback;
  for (const [id, input] of serviceInputs) input.checked = state.settings[id];
  for (const [id, { button, status }] of testButtons) {
    button.dataset.status = state.checks[id] ? 'pass' : lastTest?.target === id && !lastTest.ok ? 'fail' : 'idle';
    status.textContent = state.checks[id] ? 'OK' : button.dataset.status === 'fail' ? 'Failed' : 'Run';
  }

  const result = byId('browser-result');
  result.replaceChildren();
  if (lastTest?.ok) {
    const card = element('div', 'browser-card');
    card.append(element('small', 'eyebrow', 'HTTP 200 · ' + TARGETS[lastTest.target]));
    card.append(element('strong', '', lastTest.target === 'external' ? 'Provider status · Operational' : 'Northstar staff portal'));
    result.append(card);
  }

  byId('trace-summary').textContent = lastTest?.message
    ?? 'Run a browser request to see how it travels through your network.';
  byId('trace').replaceChildren(...(lastTest?.trace ?? []).map((step) => {
    const row = element('li', 'trace-row');
    row.dataset.status = step.status;
    row.append(element('strong', '', step.label), element('span', '', step.detail));
    return row;
  }));
}

function render() {
  renderMission();
  renderPorts();
  renderConsole();
  scene?.update({ ...state, selected });
}

function syncOverlay() {
  if (document.hidden) return;
  const positions = scene?.getPortPositions?.() ?? {};
  for (const [id, button] of overlayButtons) {
    const point = positions[id];
    button.hidden = !point?.visible;
    if (point?.visible) {
      button.style.left = point.x + 'px';
      button.style.top = point.y + 'px';
    }
  }
}

function setupScene() {
  try {
    scene = createScene(byId('scene'));
  } catch (error) {
    console.warn('The 3D view could not start.', error);
  }
  if (!scene || scene.available === false) {
    byId('viewport').classList.add('scene-unavailable');
    byId('scene-status').textContent = 'Patch controls active';
    const fallback = element('p', 'scene-fallback', '3D view unavailable. Use the patch panel below to complete the mission.');
    byId('viewport').append(fallback);
    return;
  }
  window.setInterval(syncOverlay, 40);
}

function downloadScorecard() {
  const { score, max, rank } = getScore(state);
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const gradient = ctx.createLinearGradient(0, 0, 1200, 630);
  gradient.addColorStop(0, '#102b34');
  gradient.addColorStop(1, '#081018');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1200, 630);
  ctx.strokeStyle = '#25464c';
  ctx.lineWidth = 2;
  for (let x = 738; x < 1200; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 630);
    ctx.stroke();
  }
  for (let y = 0; y < 630; y += 36) {
    ctx.beginPath();
    ctx.moveTo(738, y);
    ctx.lineTo(1200, y);
    ctx.stroke();
  }
  ctx.strokeStyle = '#76efcc';
  ctx.beginPath();
  ctx.moveTo(792, 338);
  ctx.lineTo(885, 338);
  ctx.lineTo(885, 227);
  ctx.lineTo(1068, 227);
  ctx.moveTo(885, 338);
  ctx.lineTo(885, 438);
  ctx.lineTo(1068, 438);
  ctx.stroke();
  for (const [x, y] of [[792, 338], [885, 338], [1068, 227], [1068, 438]]) {
    ctx.fillStyle = '#0c1922';
    ctx.fillRect(x - 13, y - 13, 26, 26);
    ctx.strokeRect(x - 13, y - 13, 26, 26);
  }
  ctx.fillStyle = '#76efcc';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('NETWORKYA / NORTHSTAR STUDIO', 68, 95);
  ctx.fillStyle = '#f4f9fb';
  ctx.font = 'bold 88px system-ui';
  ctx.fillText('Opening Day', 63, 235);
  ctx.font = 'bold 42px system-ui';
  ctx.fillText('Mission complete', 68, 309);
  ctx.font = '30px system-ui';
  ctx.fillText('Staff portal restored', 68, 389);
  ctx.fillStyle = '#76efcc';
  ctx.font = 'bold 38px monospace';
  ctx.fillText(score + '/' + max + '  ·  ' + rank, 68, 536);
  canvas.toBlob((image) => {
    if (!image) return;
    const url = URL.createObjectURL(image);
    const link = element('a');
    link.href = url;
    link.download = 'networkya-opening-day.png';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

setupScene();
saveState();
render();
