const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { createRequire } = require('node:module');

// Keep the card's real React tree, replacing its native controls with named leaves.
module.exports = function loadCard(file, width = 390, fontScale = 1) {
  const filename = path.resolve(__dirname, '../src/features', file);
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    fileName: filename,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const components = {};
  const resolve = createRequire(filename);
  const load = id => {
    if (id === 'react-native') return {
      View: 'View', StyleSheet: { create: obj => obj }, useWindowDimensions: () => ({ width, fontScale }),
    };
    if (id.endsWith('/tokens')) return require(path.join(process.env.CHEBUFIT_BUILD, 'shared/theme/tokens'));
    if (id.endsWith('/nutrition')) return require(path.join(process.env.CHEBUFIT_BUILD, 'features/nutrition'));
    if (id.includes('/ui/')) return { [path.basename(id)]: path.basename(id) };
    return resolve(id);
  };
  new Function('exports', 'require', compiled)(components, load);
  return components;
};
