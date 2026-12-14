const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanPlan } = require('../api/agent');

function plan(kind, type, value, message = '') {
  return cleanPlan({ summary: 'test', steps: [{ title: 'step', kind, action: { type, value, message } }] });
}

test('allows only bounded Android settings, alarm and timer actions', () => {
  assert.equal(plan('device_action', 'open_settings', 'accessibility').steps[0].action.value, 'accessibility');
  assert.equal(plan('device_action', 'set_alarm', '07:30').steps[0].action.value, '07:30');
  assert.equal(plan('device_action', 'set_timer', '600').steps[0].action.value, '600');
  assert.equal(plan('device_action', 'set_alarm', '25:99').steps[0].action.type, 'none');
  assert.equal(plan('device_action', 'set_timer', '90000').steps[0].action.type, 'none');
  assert.equal(plan('device_action', 'open_settings', 'root').steps[0].action.type, 'none');
});

test('never runs settings, alarm or timer from non-device steps', () => {
  assert.equal(plan('reason', 'set_alarm', '07:30').steps[0].action.type, 'none');
  assert.equal(plan('user_input', 'set_timer', '30').steps[0].action.type, 'none');
});

test('alarm and timer labels are retained only for supported actions', () => {
  assert.equal(plan('device_action', 'set_alarm', '07:30', 'Wake up').steps[0].action.message, 'Wake up');
  assert.equal(plan('device_action', 'set_timer', '30', 'Tea').steps[0].action.message, 'Tea');
});
