// All devices and requests live in this simulation.
export const PORTS = Object.freeze({
  desk: { id: 'desk', label: 'Desk PC · Ethernet', device: 'Desk PC', kind: 'lan' },
  server: { id: 'server', label: 'Web server · Ethernet', device: 'Web server', kind: 'lan' },
  'router-lan': { id: 'router-lan', label: 'Router · LAN', device: 'Router', kind: 'lan' },
  'router-wan': { id: 'router-wan', label: 'Router · WAN', device: 'Router', kind: 'wan' },
  isp: { id: 'isp', label: 'ISP · Handoff', device: 'ISP', kind: 'wan' },
  sw1: { id: 'sw1', label: 'Switch · Port 1', device: 'Switch', kind: 'switch' },
  sw2: { id: 'sw2', label: 'Switch · Port 2', device: 'Switch', kind: 'switch' },
  sw3: { id: 'sw3', label: 'Switch · Port 3', device: 'Switch', kind: 'switch' },
})

export const TARGETS = Object.freeze({
  ip: '10.24.1.10',
  name: 'portal.office.test',
  external: 'status.isp.test',
})

const DESK_IP = '10.24.1.21'
const ROUTER_IP = '10.24.1.1'

export const SETTINGS = Object.freeze({
  dhcp: { label: 'Automatic addressing', description: 'The router leases an IP address, gateway, and DNS server to the desk PC.' },
  http: { label: 'Publish office site', description: 'The server hosts the staff portal over HTTP.' },
  dns: { label: 'Office DNS record', description: `${TARGETS.name} resolves to ${TARGETS.ip}.` },
  gateway: { label: 'Default route', description: 'The router forwards internet-bound traffic through the ISP handoff.' },
})

export function createState() {
  return {
    cables: [],
    settings: { dhcp: false, http: false, dns: false, gateway: false },
    checks: { ip: false, name: false, external: false },
    phase: 'build',
    faultObserved: false,
    faultsFixed: 0,
  }
}

export function portConnected(state, port) {
  return state.cables.some(cable => cable.includes(port))
}

function lanConnected(state, port) {
  return state.cables.some(cable => cable.includes(port) && cable.some(id => PORTS[id]?.kind === 'switch'))
}

function validPair(a, b) {
  const kinds = [PORTS[a]?.kind, PORTS[b]?.kind]
  return a !== b && (
    (kinds.includes('switch') && kinds.includes('lan')) ||
    (kinds[0] === 'wan' && kinds[1] === 'wan')
  )
}

function result(state, ok, message, trace = []) {
  return { state, ok, message, trace }
}

function withValidatedChecks(state) {
  const checks = Object.fromEntries(
    Object.keys(TARGETS).map(target => [target, Boolean(state.checks[target] && runProbe(state, target).ok)]),
  )
  return { ...state, checks }
}

export function connect(state, a, b) {
  if (!Object.hasOwn(PORTS, a) || !Object.hasOwn(PORTS, b)) {
    return result(state, false, 'Choose two labeled ports.')
  }
  if (a === b) return result(state, false, 'Choose a different port for the second end.')
  if (portConnected(state, a) || portConnected(state, b)) {
    return result(state, false, 'That port is occupied. Unplug its cable to reuse it.')
  }
  if (!validPair(a, b)) {
    return result(state, false, 'Connect LAN equipment to the switch. Connect the router WAN to the ISP handoff.')
  }

  const cables = [...state.cables, [a, b]]
  return result({ ...state, cables }, true, `${PORTS[a].label} connected to ${PORTS[b].label}.`)
}

export function disconnect(state, port) {
  if (!portConnected(state, port)) return result(state, false, 'That port is already empty.')
  const cables = state.cables.filter(cable => !cable.includes(port))
  return result(withValidatedChecks({ ...state, cables }), true, `Unplugged ${PORTS[port].label}.`)
}

export function configure(state, key, enabled) {
  if (!Object.hasOwn(SETTINGS, key)) return result(state, false, 'That setting is unavailable.')
  if (typeof enabled !== 'boolean') return result(state, false, 'Choose on or off.')
  if (enabled && (key === 'http' || key === 'dns') && !lanConnected(state, 'server')) {
    return result(state, false, 'Cable the web server into the switch before provisioning its services.')
  }
  if (enabled && (key === 'dhcp' || key === 'gateway') && !lanConnected(state, 'router-lan')) {
    return result(state, false, 'Cable the router LAN into the switch before configuring the office network.')
  }

  const next = withValidatedChecks({ ...state, settings: { ...state.settings, [key]: enabled } })
  return result(next, true, `${SETTINGS[key].label} ${enabled ? 'enabled' : 'disabled'}.`)
}

function runProbe(state, target) {
  const trace = []
  const check = (label, condition, pass, fail) => {
    trace.push({ label, detail: condition ? pass : fail, status: condition ? 'pass' : 'fail' })
    return condition
  }
  const done = (ok, message) => ({ ok, message, trace })

  if (!check('Ethernet link', lanConnected(state, 'desk'),
    'The desk PC has a live link to the office switch.',
    'The desk PC has no link. Patch its Ethernet port into a free switch port.')) {
    return done(false, 'Check the desk PC cable.')
  }

  if (!check('DHCP lease', lanConnected(state, 'router-lan') && state.settings.dhcp,
    `Assigned ${DESK_IP}/24 with gateway ${ROUTER_IP}.`,
    'The desk PC has no lease. Check the router LAN cable and enable automatic addressing.')) {
    return done(false, 'The desk PC needs an IP address.')
  }

  if (target === 'external') {
    if (!check('Default route', state.settings.gateway,
      'The router has an upstream route for traffic outside the office subnet.',
      'The router has no upstream route. Enable its default route.')) {
      return done(false, 'Enable the router default route.')
    }

    if (!check('ISP handoff', portConnected(state, 'router-wan'),
      'The router WAN link is up and reaches the simulated ISP.',
      'The router WAN port has no link. Connect it to the ISP handoff.')) {
      return done(false, 'Connect the router WAN to the ISP handoff.')
    }

    check('Upstream DNS', true, `The provider resolves ${TARGETS.external} to 198.51.100.20.`)
    check('HTTP response', true, '200 OK · ISP status page received.')
    return done(true, 'The simulated ISP status page loaded.')
  }

  if (!check('Server link', lanConnected(state, 'server'),
    `The server is connected at ${TARGETS.ip}.`,
    'There is no Ethernet path to the web server. Check its cable.')) {
    return done(false, 'Patch the web server into the switch.')
  }

  if (target === 'name' && !check('DNS lookup', state.settings.dns,
    `${TARGETS.name} resolved to ${TARGETS.ip}.`,
    `NXDOMAIN · The office DNS server has no record for ${TARGETS.name}.`)) {
    return done(false, 'The site name could not be resolved.')
  }

  if (!check('HTTP response', state.settings.http,
    '200 OK · Office portal received.',
    'The server is reachable. Its HTTP service is disabled.')) {
    return done(false, 'Publish the office site on the web server.')
  }

  return done(true, target === 'name' ? 'The office portal loaded by name.' : 'The office portal loaded by IP.')
}

export function runTest(state, target) {
  if (!Object.hasOwn(TARGETS, target)) return result(state, false, 'Choose a known test destination.')
  const probe = runProbe(state, target)
  const next = {
    ...state,
    checks: { ...state.checks, [target]: probe.ok },
  }

  if (state.phase === 'diagnosis') {
    if (target === 'name' && probe.trace.at(-1)?.label === 'DNS lookup' && !probe.ok) {
      next.faultObserved = true
    }
    if (probe.ok && Object.values(next.checks).every(Boolean)) {
      next.phase = 'complete'
      next.faultsFixed = 1
      return result(next, true, 'The portal is back online. Incident resolved.', probe.trace)
    }
  }

  return result(next, probe.ok, probe.message, probe.trace)
}

export function injectFault(state) {
  if (state.phase !== 'build') return result(state, false, 'The incident has already started.')
  if (!Object.values(state.checks).every(Boolean)) {
    return result(state, false, 'Verify the portal by IP, portal by name, and ISP page first.')
  }
  const next = withValidatedChecks({
    ...state,
    phase: 'diagnosis',
    settings: { ...state.settings, dns: false },
  })
  return result(next, true, 'New ticket: The front desk says the portal shortcut stopped working.')
}

function objective(id, label, done) {
  return { id, label, done }
}

export function getObjectives(state) {
  return [
    objective('lan', 'Connect desk, server, and router LAN to the switch',
      ['desk', 'server', 'router-lan'].every(port => lanConnected(state, port))),
    objective('dhcp', 'Enable automatic addressing', state.settings.dhcp),
    objective('ip', 'Publish and open the portal by IP', state.checks.ip),
    objective('name', 'Open the portal by name', state.checks.name),
    objective('external', 'Connect to the ISP and verify the status page', state.checks.external),
    objective('repair', 'Restore service after the incident', state.faultsFixed > 0),
  ]
}

export function getScore(state) {
  const points = [15, 10, 15, 15, 20, 20]
  const score = getObjectives(state).reduce((sum, goal, index) => sum + (goal.done ? points[index] : 0), state.faultObserved ? 5 : 0)
  const rank = score === 100 ? 'Network Lead' : score >= 80 ? 'Network Engineer' : score >= 45 ? 'IT Technician' : 'Apprentice'
  return { score, max: 100, rank }
}