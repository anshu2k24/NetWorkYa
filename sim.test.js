import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  configure, connect, createState, disconnect, getObjectives, getScore, injectFault, runTest, TARGETS,
} from './sim.js'

function wired() {
  const links = [
    ['desk', 'sw2'], ['server', 'sw1'], ['router-lan', 'sw3'], ['router-wan', 'isp'],
  ]
  return links.reduce((state, [a, b]) => {
    const outcome = connect(state, a, b)
    assert.equal(outcome.ok, true, outcome.message)
    return outcome.state
  }, createState())
}

function configured() {
  return ['dhcp', 'http', 'dns', 'gateway'].reduce((state, key) => {
    const outcome = configure(state, key, true)
    assert.equal(outcome.ok, true, outcome.message)
    return outcome.state
  }, wired())
}

function verified() {
  return Object.keys(TARGETS).reduce((state, target) => {
    const outcome = runTest(state, target)
    assert.equal(outcome.ok, true, outcome.message)
    return outcome.state
  }, configured())
}

test('switch ports may be assigned in any order; occupied and incompatible pairs are rejected', () => {
  const blank = createState()
  for (const pair of [['server', 'desk'], ['sw1', 'sw2'], ['router-wan', 'sw1'], ['desk', 'desk'], ['constructor', 'sw1']]) {
    const outcome = connect(blank, ...pair)
    assert.equal(outcome.ok, false)
    assert.equal(outcome.state, blank)
  }

  const connected = connect(blank, 'desk', 'sw3').state
  assert.deepEqual(blank.cables, [])
  assert.deepEqual(connected.cables, [['desk', 'sw3']])
  assert.equal(connect(connected, 'server', 'sw3').ok, false)
  assert.deepEqual(disconnect(connected, 'sw3').state.cables, [])
})

test('probes identify the first broken dependency', () => {
  for (const [state, target, expected] of [
    [createState(), 'name', 'Ethernet link'],
    [wired(), 'ip', 'DHCP lease'],
    [configure(wired(), 'dhcp', true).state, 'ip', 'HTTP response'],
    [configure(wired(), 'dhcp', true).state, 'name', 'DNS lookup'],
    [configure(wired(), 'dhcp', true).state, 'external', 'Default route'],
    [disconnect(configured(), 'isp').state, 'external', 'ISP handoff'],
    [disconnect(configured(), 'server').state, 'name', 'Server link'],
  ]) {
    const outcome = runTest(state, target)
    assert.equal(outcome.ok, false)
    assert.equal(outcome.trace.at(-1).label, expected)
    assert.equal(outcome.trace.at(-1).status, 'fail')
    assert.ok(outcome.trace.slice(0, -1).every(step => step.status === 'pass'))
  }
})

test('changing the topology invalidates only the affected verifications', () => {
  const state = verified()
  const after = disconnect(state, 'isp').state
  assert.deepEqual(after.checks, { ip: true, name: true, external: false })
  assert.equal(injectFault(after).ok, false)
  const routerOut = disconnect(state, 'router-lan').state
  assert.deepEqual(routerOut.checks, { ip: false, name: false, external: false })
})

test('mission completes and awards full points after diagnosing and fixing DNS', () => {
  assert.equal(injectFault(configured()).ok, false)
  const ready = verified()
  assert.equal(getScore(ready).score, 75)
  const ticket = injectFault(ready)
  assert.equal(ticket.ok, true)
  assert.equal(ticket.state.phase, 'diagnosis')
  assert.equal(runTest(ticket.state, 'ip').ok, true)
  const failure = runTest(ticket.state, 'name')
  assert.equal(failure.state.faultObserved, true)
  assert.match(failure.trace.at(-1).detail, /NXDOMAIN/)
  const restored = configure(failure.state, 'dns', true).state
  const complete = runTest(restored, 'name').state
  assert.equal(complete.phase, 'complete')
  assert.ok(getObjectives(complete).every(goal => goal.done))
  assert.deepEqual(getScore(complete), { score: 100, max: 100, rank: 'Network Lead' })
})

test('restoring several interrupted services can finish in any test order', () => {
  const ticket = injectFault(verified()).state
  const restored = configure(disconnect(ticket, 'isp').state, 'dns', true).state
  const name = runTest(restored, 'name')
  assert.equal(name.state.phase, 'diagnosis')
  const linked = connect(name.state, 'router-wan', 'isp').state
  assert.equal(runTest(linked, 'external').state.phase, 'complete')
})