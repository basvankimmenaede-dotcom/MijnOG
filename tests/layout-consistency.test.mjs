import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read = p => readFileSync(new URL('../'+p, import.meta.url), 'utf8')
test('transport management uses a dedicated equal-column form and full-width heading, error and submit', () => {
  const jsx=read('components/transport.js'), css=read('app/styles/dialogs.css')
  assert.match(jsx, /className="driver-form transport-manager-form"><h3>/)
  assert.match(jsx, /className="transport-manager-seats"/)
  assert.match(css, /\.transport-manager-form\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/)
  assert.match(css, /\.transport-manager-form>h3[^{}]+\{grid-column:1\/-1\}/)
  assert.match(css, /\.driver-form \.primary\{grid-column:1\/-1/)
  assert.match(css, /@media\(max-width:640px\)[\s\S]*\.driver-form,\.transport-manager-form\{grid-template-columns:minmax\(0,1fr\)/)
})
test('unanswered transport is neutral, not a green success state', () => {
  assert.match(read('components/transport.js'), /!hasTransportData \? 'neutral' : summary.shortage/)
  assert.match(read('app/styles/dialogs.css'), /\.transport-alert\.neutral\{/)
})
test('typographic hierarchy separates display and interface typefaces', () => {
  const css=read('app/styles/components.css')
  assert.match(css, /h1,h2\{font-family:var\(--font-display\)/)
  assert.match(css, /h3,h4\{font-family:var\(--font-ui\)/)
  assert.match(css, /\.form-stack>h3,\.sheet-form>h3\{font:700 16px/)
})
test('dialog heading is centered between equally wide buttons and form columns can shrink', () => {
  assert.match(read('app/styles/dialogs.css'), /\.club-admin-modal \.sheet-header,\.activity-editor \.sheet-header\{display:grid;grid-template-columns:40px minmax\(0,1fr\) 40px/)
  assert.match(read('app/styles/legacy.css'), /\.admin-form-grid\{ display: grid; grid-template-columns: repeat\(2,minmax\(0,1fr\)\)/)
})
