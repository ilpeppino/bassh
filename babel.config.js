module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      [
        'module-resolver',
        {
          root: ['.'],
          alias: {
            '@/components': './components',
            '@/hooks': './hooks',
            '@/lib': './lib',
            '@/modules': './modules',
            '@/types': './types',
          },
        },
      ],
      // must be last
      'react-native-reanimated/plugin',
    ],
  };
};
