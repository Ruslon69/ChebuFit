const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const loadCard = require('./render-card.cjs');
const { getTodayMessages, createTodayFormatters } = require(path.join(process.env.CHEBUFIT_BUILD, 'features/today/model/messages'));
const { WaterCard } = loadCard('today/ui/DailyOverview.tsx');
const { CaloriesCard } = loadCard('today/ui/CaloriesCard.tsx');

function controls(tree) {
  const result = {};
  function visit(node) {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node?.props) return;
    if (node.props.testID) result[node.props.testID] = node.props;
    visit(node.props.children);
  }
  visit(tree);
  return result;
}

for (const locale of ['ru', 'en']) {
  const copy = getTodayMessages(locale);
  const format = createTodayFormatters(locale);
  const water = (consumedMl, targetMl) => controls(WaterCard({
    copy, format, water: { consumedMl, targetMl, portionMl: 250 },
  }));
  const calories = nutrition => controls(CaloriesCard({ copy, format, nutrition }))['today-calorie-progress'];
  test(locale + ' Today hides percentages while loading or missing a valid goal', () => {
    for (const [amount, goal] of [[null, null], [null, 2000], [100, null], [100, 0]]) {
      const card = water(amount, goal);
      assert.equal(card['today-water-progress'], undefined);
      assert.equal(card['today-water-add'].disabled, true);
      assert.equal(card['today-water-remove'].disabled, true);
    }
    assert.equal(calories(null), undefined);
    assert.equal(calories({ calories: { target: 0, consumed: 100 } }), undefined);
  });
  test(locale + ' Today keeps real zero progress and describes the water portion', () => {
    const empty = water(0, 2000);
    assert.equal(empty['today-water-progress'].value, 0);
    assert.equal(empty['today-water-add'].disabled, false);
    assert.equal(empty['today-water-remove'].disabled, true);
    assert.equal(calories({ calories: { target: 2000, consumed: 0 } }).value, 0);
    const card = water(500, 2000);
    assert.equal(card['today-water-progress'].value, 0.25);
    assert.equal(card['today-water-remove'].disabled, false);
    assert.match(card['today-water-add'].accessibilityLabel, locale === 'ru' ? /Добавить 250/ : /Add 250/);
    assert.match(card['today-water-remove'].label, locale === 'ru' ? /Убавить 250/ : /Remove 250/);
  });
}
