const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Ensure react resolves via its classic main/module fields,
// bypassing the react-server condition in React 19's exports map.
config.resolver.resolverMainFields = ['react-native', 'browser', 'main'];

module.exports = config;
