const { withGradleProperties, withAppBuildGradle } = require('@expo/config-plugins');

const ABI_LIST = ['arm64-v8a', 'armeabi-v7a', 'x86_64'];

const OPTIMIZED_PROPERTIES = {
  // Increase JVM heap & metaspace so R8/Gradle builds finish without daemon expiry warnings
  'org.gradle.jvmargs': '-Xmx4096m -XX:MaxMetaspaceSize=1024m',
  // Build lean per-ABI APKs for modern phones, older 32-bit devices, and x86_64 emulators/Chromebooks
  reactNativeArchitectures: ABI_LIST.join(','),
  // R8 bytecode shrinking, resource shrinking & PNG crunching for release APK builds
  'android.enableProguardInReleaseBuilds': 'true',
  'android.enableShrinkResourcesInReleaseBuilds': 'true',
  'android.enablePngCrunchInReleaseBuilds': 'true',
};

const ABI_SPLITS_BLOCK = `    splits {
        abi {
            enable true
            reset()
            include ${ABI_LIST.map((abi) => `"${abi}"`).join(', ')}
            universalApk false
        }
    }`;

const ABI_VERSION_CODE_BLOCK = `
// Assign distinct versionCodes per ABI so store clients (IzzyOnDroid/F-Droid/Obtainium) pick the right split
def stackedSemaphoreAbiCodes = ['armeabi-v7a': 1, 'arm64-v8a': 2, 'x86_64': 3]
android.applicationVariants.all { variant ->
    variant.outputs.each { output ->
        def abi = output.getFilter(com.android.build.OutputFile.ABI)
        if (abi != null && stackedSemaphoreAbiCodes.containsKey(abi)) {
            output.versionCodeOverride = variant.versionCode * 10 + stackedSemaphoreAbiCodes.get(abi)
        }
    }
}
`;

function findMatchingBrace(str, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < str.length; i += 1) {
    if (str[i] === '{') depth += 1;
    else if (str[i] === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Pure helper to idempotently inject ABI splits and per-ABI versionCode overrides
 * into android/app/build.gradle using brace-depth scoping.
 */
function applyAbiSplitsToGradle(contents) {
  let updated = String(contents || '');

  const androidMatch = /\bandroid\s*\{/.exec(updated);
  if (!androidMatch) {
    throw new Error(
      '[withAndroidBuildOptimization] Could not locate android { } block in android/app/build.gradle'
    );
  }
  const openIdx = androidMatch.index + androidMatch[0].length - 1;
  const closeIdx = findMatchingBrace(updated, openIdx);
  if (closeIdx === -1) {
    throw new Error(
      '[withAndroidBuildOptimization] Unbalanced braces in android { } block'
    );
  }

  const androidBody = updated.slice(openIdx + 1, closeIdx);
  if (!/\bsplits\s*\{/.test(androidBody)) {
    updated =
      updated.slice(0, closeIdx) +
      `${ABI_SPLITS_BLOCK}\n` +
      updated.slice(closeIdx);
  }

  if (!updated.includes('stackedSemaphoreAbiCodes')) {
    updated = updated.trimEnd() + '\n' + ABI_VERSION_CODE_BLOCK;
  }

  return updated;
}

function withAndroidBuildOptimization(config) {
  config = withGradleProperties(config, (modConfig) => {
    const props = modConfig.modResults || [];

    for (const [key, value] of Object.entries(OPTIMIZED_PROPERTIES)) {
      const existing = props.find(
        (item) => item.type === 'property' && item.key === key
      );
      if (existing) {
        existing.value = value;
      } else {
        props.push({ type: 'property', key, value });
      }
    }

    modConfig.modResults = props;
    return modConfig;
  });

  config = withAppBuildGradle(config, (modConfig) => {
    modConfig.modResults.contents = applyAbiSplitsToGradle(
      modConfig.modResults.contents
    );
    return modConfig;
  });

  return config;
}

withAndroidBuildOptimization.applyAbiSplitsToGradle = applyAbiSplitsToGradle;

module.exports = withAndroidBuildOptimization;
