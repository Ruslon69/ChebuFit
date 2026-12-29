const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const existing = config.resolver.blockList;
// QA snapshots, screenshots and previous exports are local artifacts, not app source.
config.resolver.blockList = [
  ...(Array.isArray(existing) ? existing : existing ? [existing] : []),
  /[/\\]\.artifacts[/\\].*/,
];

module.exports = config;
