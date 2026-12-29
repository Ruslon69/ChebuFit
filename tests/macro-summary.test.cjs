const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadCard = require('./render-card.cjs');

// Inspect the actual React tree with only native primitives replaced.
function render(width, fontScale, macros, scope = 'today') {
  const components = loadCard('nutrition/ui/MacroSummary.tsx', width, fontScale);
  const copy = { macros: { protein: 'Protein', fat: 'Fat', carbs: 'Carbs' }, grams: 'g' };
  const tree = components.MacroSummary({ macros, copy, number: String, scope });
  return { direction: Object.assign({}, ...tree.props.style).flexDirection, items: tree.props.children };
}
const values = [
  { id: 'fat', consumed: 24, target: 60 },
  { id: 'carbs', consumed: 140, target: 200 },
  { id: 'protein', consumed: 90, target: 120 },
];
test('Today and Nutrition keep the same macro order, units and scale', () => {
  for (const scope of ['today', 'nutrition']) {
    const { items, direction } = render(402, 1, values, scope);
    assert.equal(direction, 'row');
    assert.deepEqual(items.map(i => i.props.testID), ['protein', 'fat', 'carbs'].map(id => scope + '-macro-' + id));
    assert.equal(items[0].props.children[0].props.accessibilityLabel, 'Protein, 90 / 120 g');
    assert.deepEqual(items.map(i => i.props.children[1].props.value), [0.75, 0.4, 0.7]);
  }
});
test('compact widths, large fonts and long values stack every macro together', () => {
  assert.equal(render(320, 1, values).direction, 'column');
  assert.equal(render(402, 1.8, values).direction, 'column');
  assert.equal(render(402, 1, [{ ...values[0], consumed: 12000 }]).direction, 'column');
});
test('missing data and zero targets do not announce a fictitious percentage', () => {
  for (const macros of [undefined, [{ ...values[0], target: 0 }]]) {
    const { items } = render(402, 1, macros);
    assert.ok(items.every(i => !i.props.children[1]));
    assert.equal(items[0].props.children[0].props.accessibilityLabel, 'Protein, — / — g');
  }
});
