const { withAppBuildGradle } = require('@expo/config-plugins');

const RELEASE_SIGNING_BLOCK = `        release {
            if (System.getenv("RELEASE_STORE_FILE")) {
                storeFile file(System.getenv("RELEASE_STORE_FILE"))
                storePassword System.getenv("RELEASE_STORE_PASSWORD")
                keyAlias System.getenv("RELEASE_KEY_ALIAS")
                keyPassword System.getenv("RELEASE_KEY_PASSWORD")
            }
        }`;

/**
 * Finds the matching closing brace index for an opening brace at `openIdx`.
 */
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
 * Pure helper to idempotently inject release signing config into android/app/build.gradle.
 * Uses brace-depth scoping so blocks like `buildTypes { release { ... } }` are never
 * confused with `signingConfigs { release { ... } }`.
 *
 * When RELEASE_STORE_FILE is unset (e.g. F-Droid source builds), release builds fall back
 * cleanly to debug signing so F-Droid can build and re-sign with its own key.
 */
function applyReleaseSigningToGradle(contents) {
  let updated = String(contents || '');

  // 1. Insert signingConfigs.release strictly inside signingConfigs { ... }
  const signingMatch = /\bsigningConfigs\s*\{/.exec(updated);
  if (!signingMatch) {
    throw new Error(
      '[withAndroidReleaseSigning] Could not locate signingConfigs block in android/app/build.gradle'
    );
  }
  const signingOpenIdx = signingMatch.index + signingMatch[0].length - 1;
  const signingCloseIdx = findMatchingBrace(updated, signingOpenIdx);
  if (signingCloseIdx === -1) {
    throw new Error(
      '[withAndroidReleaseSigning] Unbalanced braces in signingConfigs block'
    );
  }
  const signingBody = updated.slice(signingOpenIdx + 1, signingCloseIdx);
  if (!/\brelease\s*\{/.test(signingBody)) {
    updated =
      updated.slice(0, signingCloseIdx) +
      `${RELEASE_SIGNING_BLOCK}\n    ` +
      updated.slice(signingCloseIdx);
  }

  // 2. Point buildTypes.release.signingConfig conditionally to signingConfigs.release
  const buildTypesMatch = /\bbuildTypes\s*\{/.exec(updated);
  if (buildTypesMatch) {
    const btOpenIdx = buildTypesMatch.index + buildTypesMatch[0].length - 1;
    const btCloseIdx = findMatchingBrace(updated, btOpenIdx);
    if (btCloseIdx !== -1) {
      const btBody = updated.slice(btOpenIdx + 1, btCloseIdx);
      const patchedBtBody = btBody.replace(
        /(\brelease\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/,
        '$1signingConfig System.getenv("RELEASE_STORE_FILE") ? signingConfigs.release : signingConfigs.debug'
      );
      if (patchedBtBody !== btBody) {
        updated =
          updated.slice(0, btOpenIdx + 1) +
          patchedBtBody +
          updated.slice(btCloseIdx);
      }
    }
  }

  return updated;
}

function withAndroidReleaseSigning(config) {
  return withAppBuildGradle(config, (modConfig) => {
    modConfig.modResults.contents = applyReleaseSigningToGradle(
      modConfig.modResults.contents
    );
    return modConfig;
  });
}

withAndroidReleaseSigning.applyReleaseSigningToGradle =
  applyReleaseSigningToGradle;

module.exports = withAndroidReleaseSigning;
