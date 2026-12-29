// Standalone check for the installed Expo Router version. No camera, device or network.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { StackRouter, StackActions } = require('../node_modules/expo-router/build/react-navigation/routers/StackRouter.js');

// Render the actual screen, replacing only the native environment and view components.
let router, lookup, search;
const container = ({ children }) => children ?? null;
const stubs = {
  'react-native': { StyleSheet: { create: styles => styles }, View: container, ActivityIndicator: () => null },
  'expo-camera': { useCameraPermissions: () => [null] },
  'expo-router': { useRouter: () => router },
  '../../../application/food-catalog/useBarcodeLookup': { useBarcodeLookup: () => ({ state: lookup, focused: true, foreground: true }) },
  '../../../application/rewards/RewardFeedbackProvider': { useRewardFeedback: () => ({}) },
  '../../../shared/ui/Button': { Button: props => {
    if (props.testID === 'scanner-search') search = props.onPress;
    return null;
  } },
  './FoodSelectionSheet': {},
};
for (const name of ['AppText', 'Screen', 'Card', 'Icon']) stubs['../../../shared/ui/' + name] = { [name]: container };

function compile(module, file) {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const local = createRequire(file);
  const resolve = id => stubs[id] ?? local(id);
  new Function('exports', 'require', outputText)(module.exports, resolve);
}
require.extensions['.ts'] = require.extensions['.tsx'] = compile;
const { FoodScannerScreen } = require('../src/features/food-catalog/ui/FoodScannerScreen');
const { quickFoodRoute } = require('../src/application/quick-add/routes');
const stack = StackRouter({ initialRouteName: '(tabs)' });
const options = { routeNames: ['(tabs)', 'add-food', 'scan-food'], routeParamList: {}, routeGetIdList: {} };

for (const fromSearch of [false, true]) {
  for (const status of ['idle', 'notFound', 'error']) {
    test((fromSearch ? 'food search' : 'quick add') + ' → scanner (' + status + ') → name search', () => {
      const quick = quickFoodRoute('barcode', new Date('2026-12-24T23:59:59'));
      const context = fromSearch ? { date: '2026-12-20', meal: 'lunch' } : quick.params;
      const routes = [{ name: '(tabs)', key: 'root' }];
      if (fromSearch) routes.push({ name: 'add-food', params: context, key: 'existing-search' });
      routes.push({ name: quick.pathname.slice(1), key: 'scanner', params: context });
      let state = { type: 'stack', key: 'main', routeNames: options.routeNames, index: routes.length - 1, routes };
      const dispatch = action => { state = stack.getStateForAction(state, action, options).state; };
      router = {
        canGoBack: () => state.index > 0,
        back: () => dispatch(StackActions.pop()),
        replace: target => dispatch(StackActions.replace(target.pathname.slice(1), target.params)),
        dismissTo: target => dispatch(StackActions.popTo(target.pathname.slice(1), target.params)),
      };
      lookup = { status, error: 'network', code: '2000000000008', lookupCode: '2000000000008' };
      search = null;
      renderToStaticMarkup(React.createElement(FoodScannerScreen, { context }));
      assert.equal(typeof search, 'function');
      search();
      assert.deepEqual(state.routes.map(r => r.name), ['(tabs)', 'add-food']);
      assert.deepEqual(state.routes[state.index].params, context);
      if (fromSearch) assert.equal(state.routes[state.index].key, 'existing-search');
    });
  }
}
