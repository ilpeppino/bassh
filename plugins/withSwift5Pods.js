const { withDangerousMods } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

// Config plugin that patches the generated Podfile to force Swift 5 mode
// for all CocoaPods targets. Required in Xcode 26+ / Swift 6 because strict
// concurrency checking is on by default and breaks pods not updated for Swift 6
// (expo-image, etc.).
const withSwift5Pods = (config) =>
  withDangerousMods(config, [
    'ios',
    async (cfg) => {
      const podfile = path.join(cfg.modRequest.platformProjectRoot, 'Podfile');
      let contents = fs.readFileSync(podfile, 'utf8');

      const patch = `
    # Force Swift 5 mode for all pods (Xcode 26 / Swift 6 strict concurrency fix)
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |cfg|
        swift_ver = cfg.build_settings['SWIFT_VERSION']
        if swift_ver.nil? || swift_ver.to_f >= 6.0
          cfg.build_settings['SWIFT_VERSION'] = '5.0'
        end
        cfg.build_settings['SWIFT_STRICT_CONCURRENCY'] = 'minimal'
      end
    end`;

      // Inject just before the end of the post_install block.
      // The marker is the closing of react_native_post_install(...).
      const marker = ':ccache_enabled => ccache_enabled?(podfile_properties),\n    )';
      if (contents.includes(patch.trim())) {
        // Already patched
        fs.writeFileSync(podfile, contents);
        return cfg;
      }

      contents = contents.replace(marker, `${marker}\n${patch}`);
      fs.writeFileSync(podfile, contents);
      return cfg;
    },
  ]);

module.exports = withSwift5Pods;
