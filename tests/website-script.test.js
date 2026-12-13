const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('website inline JavaScript parses successfully', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'api', 'index.js'), 'utf8');
  const match = html.match(/<script>([\\s\\S]*?)<\\/script>/);
  assert.ok(match, 'expected the website to contain an inline script');
  assert.doesNotThrow(() => new Function(match[1]));
});

test('website skill gating is synchronous and cloud profile saving is async', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'api', 'index.js'), 'utf8');
  assert.match(html, /function mayaSkillEnabled\\(id\\)/);
  assert.doesNotMatch(html, /async function mayaSkillEnabled\\(id\\)/);
  assert.match(html, /async function saveMayaCompanion\\(\\)/);
});
