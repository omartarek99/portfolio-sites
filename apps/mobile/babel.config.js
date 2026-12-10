module.exports = (api) => {
  api.cache(true);
  // babel-preset-expo also wires the Reanimated/worklets plugin and expo-router's transforms.
  return { presets: ['babel-preset-expo'] };
};
