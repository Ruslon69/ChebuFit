const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { lightColors, tokens } = require(path.join(process.env.CHEBUFIT_BUILD, 'shared/theme/tokens.js'));

const lum = hex => hex.slice(1).match(/../g).reduce((sum, channel, i) => {
  const v = parseInt(channel, 16) / 255;
  return sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
}, 0);

const pairs = [
  ['text', 'background'], ['text', 'surface'], ['text', 'surfaceSecondary'],
  ['textSecondary', 'background'], ['textSecondary', 'surface'], ['textSecondary', 'surfaceSecondary'],
  ['textTertiary', 'surface'], ['primaryText', 'surface'], ['primaryText', 'background'],
  ['primaryText', 'primarySubtle'], ['primaryText', 'primarySubtlePressed'],
  ['onPrimary', 'primary'], ['onPrimary', 'primaryPressed'], ['destructive', 'surface'],
];

test('text on navigation, cards, inputs and enabled buttons has at least 4.5:1 contrast', () => {
  for (const [foreground, background] of pairs) {
    const [dark, light] = [foreground, background].map(role => lum(lightColors[role])).sort((a, b) => a - b);
    const ratio = (light + 0.05) / (dark + 0.05);
    assert.ok(ratio >= 4.5, `${foreground} on ${background}: ${ratio}`);
  }
});

test('standard touch targets and button sizes meet the 44 pt minimum', () => {
  for (const role of ['touchTarget', 'button', 'floatingControl', 'tabBar']) {
    assert.ok(tokens.size[role] >= 44, role);
  }
});
