<p align="center">
  <img src="assets/icon.png" alt="StackedSemaphore Icon" width="112" />
</p>

<h1 align="center">StackedSemaphore</h1>

<p align="center">
  <a href="https://github.com/swayvsys/StackedSemaphore/releases/latest"><img src="https://img.shields.io/github/v/release/swayvsys/StackedSemaphore?style=flat-square&color=22c55e&label=Release" alt="Latest Release" /></a>
  <a href="https://github.com/swayvsys/StackedSemaphore/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/swayvsys/StackedSemaphore/ci.yml?branch=main&style=flat-square&label=CI" alt="CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-3b82f6?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white" alt="Android" />
  <img src="https://img.shields.io/badge/Trackers-0-22c55e?style=flat-square" alt="Zero Trackers" />
</p>

<p align="center">
  <strong>A tracker-free, homelab-first open-source Android client for self-hosted <a href="https://semaphoreui.com">Ansible Semaphore</a> servers.</strong><br/>
  Built on the <a href="https://github.com/swayvsys/StackedMemos">StackedMemos</a> architecture, design system, and homelab networking stack.
</p>

<p align="center">
  <a href="#features">Features</a> &middot;
  <a href="#installation">Installation</a> &middot;
  <a href="#quick-setup">Quick Setup</a> &middot;
  <a href="#security--zero-trackers">Security</a> &middot;
  <a href="#build-from-source">Build from Source</a>
</p>

<p align="center">
  <a href="https://apps.obtainium.imranr.dev/redirect?r=obtainium://app/%7B%22id%22%3A%22io.github.swayvsys.stackedsemaphore%22%2C%22url%22%3A%22https%3A%2F%2Fgithub.com%2Fswayvsys%2FStackedSemaphore%22%2C%22author%22%3A%22swayvsys%22%2C%22name%22%3A%22StackedSemaphore%22%7D">
    <img src="assets/badge_obtainium.png" width="190" alt="Get it on Obtainium" />
  </a><br/>
  <sub>or download signed APKs directly from <a href="https://github.com/swayvsys/StackedSemaphore/releases/latest">GitHub Releases</a></sub>
</p>

> [!IMPORTANT]
> **StackedSemaphore is a client app** — it requires a running, self-hosted **Ansible Semaphore** instance reachable over your LAN, WireGuard VPN, or HTTPS.

---

## Features

| Area | What it gives you |
| --- | --- |
| **Homelab Networking** | Custom `network_security_config.xml` trusting user-installed Root CAs (Step-CA, mkcert, internal PKI) and local LAN HTTP IPs out of the box. |
| **1-Tap WireGuard Toggle** | Optional native `WireGuardControl` shield toggle in the header (and onboarding) to raise/lower your official WireGuard tunnel (long-press opens WireGuard). |
| **Encrypted Token Storage & App Lock** | API tokens are stored encrypted in Android Keystore via `expo-secure-store` (with automatic migration). Optional biometric/PIN App Lock with `0s / 1m / 5m` timeout. |
| **Multi-Server & Project Switcher** | Manage multiple Semaphore instances with custom labels and switch projects directly from the header. |
| **Recent Tasks Dashboard** | Filter chips (`All` \| `Running` \| `Failed`), live runtime ticker, pull-to-refresh, configurable auto-refresh while jobs run, completion toast, vibration & **tracker-free local Android system notifications** (native `TaskNotifier`, zero Firebase / Play Services), plus 1-tap **Re-Run**. |
| **Templates & Run Safety Net** | Search, Semaphore **Views** filter chips, **Pinned** favorites, last-run status badges, template run history sheet, plus a confirmation modal supporting **Dry Run**, **Diff**, **Debug**, **Tags / Skip-Tags**, **Deploy build version picker**, **quick-pick `Limit` host chips**, and **dynamic Survey Variables** (`string`, `integer`, `enum`, `secret`). |
| **Live Log Viewer** | Monospace streaming output with ANSI SGR color rendering + Ansible semantic fallback (`ok`, `changed`, `FAILED`/`fatal`, `[WARNING]`, `PLAY`/`TASK`), **Errors/Warn** quick-filter, **log search**, **line-wrap toggle**, smart **Follow/auto-scroll** + Jump-to-Bottom pill, **Stop** button, Copy, Share & **`.log` file export**. |
| **Ops Tab** | **Schedules** live active/paused toggle & **Cron Timer Editor** (visual Interval/Daily/Weekly/Monthly builder, 1-tap presets & raw 5-field cron), read-only **Inventories** (including automatic `PLAY RECAP` host discovery & tap-to-copy `--limit` for `file`-based inventories), read-only **Environments** (secret values hidden), and project **Events / Audit Log**. |
| **14 Built-in IT Themes** | Live switching between `obsidian`, `graphite`, and 12 monospace Ops, Cloud, Cyber & Retro-IT themes. |
| **Bilingual UI (EN / DE)** | English default with instant live switching to German. |

<details>
<summary><strong>Browse all 14 built-in themes</strong></summary>

<br/>

| Category | Theme | Badge |
| --- | --- | :---: |
| Classic & Web | Semaphore Obsidian *(default)* | — |
| Classic & Web | Soft Graphite (Classic) | — |
| Ops, Cloud & Homelab | Sysadmin Terminal | `OPS` |
| Ops, Cloud & Homelab | DevOps Pipeline | `CI/CD` |
| Ops, Cloud & Homelab | Proxmox / Homelab | `PVE` |
| Ops, Cloud & Homelab | Cisco / NetOps | `NET` |
| Ops, Cloud & Homelab | Nordic Cloud / SRE | `SRE` |
| Ops, Cloud & Homelab | Ansible / Neovim | `IAC` |
| Cyber, Hacker & Retro-IT | Red Team / SecOps | `SEC` |
| Cyber, Hacker & Retro-IT | Zero-Day / Matrix | `0DAY` |
| Cyber, Hacker & Retro-IT | Synthwave / Cyberdeck | `DECK` |
| Cyber, Hacker & Retro-IT | Amber Mainframe | `TTY` |
| Cyber, Hacker & Retro-IT | Blue Screen / BIOS | `BIOS` |
| Cyber, Hacker & Retro-IT | Vim / Gruvbox Retro | `VIM` |

</details>

---

## Installation

### 1. Obtainium *(recommended — automatic updates)*

<p>
  <a href="https://apps.obtainium.imranr.dev/redirect?r=obtainium://app/%7B%22id%22%3A%22io.github.swayvsys.stackedsemaphore%22%2C%22url%22%3A%22https%3A%2F%2Fgithub.com%2Fswayvsys%2FStackedSemaphore%22%2C%22author%22%3A%22swayvsys%22%2C%22name%22%3A%22StackedSemaphore%22%7D">
    <img src="assets/badge_obtainium.png" width="180" alt="Get it on Obtainium" />
  </a>
</p>

Tap the badge above on your Android device to import **StackedSemaphore** directly into [Obtainium](https://github.com/ImranR98/Obtainium) (automatically picks the matching ABI APK and delivers future GitHub release updates).

**Manual Obtainium setup:**

| Setting | Value |
| --- | --- |
| **App Source URL** | `https://github.com/swayvsys/StackedSemaphore` |
| **Package ID** | `io.github.swayvsys.stackedsemaphore` |
| **APK Architecture Filtering** | Automatic (default) — or filter via regex `arm64-v8a\.apk$` / `armeabi-v7a\.apk$` / `x86_64\.apk$` |
| **Include Prereleases** | `false` |

<details>
<summary><strong>Importable Obtainium JSON config</strong></summary>

<br/>

Save as `stackedsemaphore-obtainium.json` and import via **Obtainium → Import/Export → Import Obtainium**:

```json
{
  "id": "io.github.swayvsys.stackedsemaphore",
  "url": "https://github.com/swayvsys/StackedSemaphore",
  "author": "swayvsys",
  "name": "StackedSemaphore",
  "additionalSettings": "{\"autoApkFilterByArch\":true,\"fallbackToOlderReleases\":true,\"includePrereleases\":false}"
}
```

</details>

### 2. Direct APK Download (GitHub Releases)

Download the signed APK matching your device architecture from the [Releases](https://github.com/swayvsys/StackedSemaphore/releases) page (SHA-256 checksums included in `SHA256SUMS.txt`):

| Architecture | Filename pattern | Recommended for |
| --- | --- | --- |
| **`arm64-v8a`** | `StackedSemaphore-v*-arm64-v8a.apk` | Modern Android phones & tablets *(most devices)* |
| **`armeabi-v7a`** | `StackedSemaphore-v*-armeabi-v7a.apk` | Older 32-bit ARM Android devices |
| **`x86_64`** | `StackedSemaphore-v*-x86_64.apk` | Android emulators & Chromebooks |

### 3. F-Droid / IzzyOnDroid *(planned)*

Fastlane store metadata (`fastlane/metadata/android/en-US` and `de-DE`) is already included in this repository for future F-Droid / IzzyOnDroid submission.

---

## Quick Setup

1. Open your Ansible Semaphore web UI → click your avatar → **Account / API Tokens** → generate a token.
2. In **StackedSemaphore**, enter your optional server label, Server URL (e.g. `https://semaphore.example.com` or `http://192.168.1.50:3000`), and API token.
3. *(Optional — Private CA)* If your server uses a self-signed or private Root CA (e.g. Step-CA, mkcert), install the Root CA certificate in Android's user certificate store — StackedSemaphore trusts it automatically.
4. *(Optional — WireGuard)* Expand **WireGuard VPN** right in onboarding (or in **Settings**) to enable the header toggle and enter your exact tunnel name.
5. Tap **Test connection & sign in** (verifies against `GET /api/projects` via `Authorization: Bearer <TOKEN>`).

### WireGuard Setup (Android Release APK)
1. Install the official WireGuard app (`com.wireguard.android`) from F-Droid or Play Store.
2. Enable **WireGuard → Settings → Advanced → Allow remote control apps**.
3. Grant **StackedSemaphore** the tunnel control permission in Android App Info when prompted.

---

## Security & Zero Trackers

- **0 trackers, 0 ads, 0 analytics, no Firebase, no Google Play Services.**
- **`network_security_config.xml`**: Explicitly enables `user` trust anchors and cleartext HTTP so self-hosters can connect to private Step-CA instances or LAN IPs. Always use `https://` when exposed over the public internet.
- **Local Notifications**: Implemented via the native AndroidX `TaskNotifier` module (`POST_NOTIFICATIONS` on Android 13+) — zero cloud push relays.
- **Encrypted Credentials**: API tokens are stored in **Android Keystore** (`expo-secure-store`), never in plaintext profile metadata, and sent exclusively to the server you configure.
- Intentionally **out of scope** for mobile safety: creating/editing SSH keys, Git repositories, inventories, environments, or users/roles.

---

## Build from Source

```bash
npm ci
npm test
npm run lint
npx expo prebuild --platform android --clean
cd android && ./gradlew assembleRelease
```

Signed ABI-split APKs (`arm64-v8a`, `armeabi-v7a`, `x86_64`) are built automatically via [`.github/workflows/release.yml`](.github/workflows/release.yml) on `v*` tags when these GitHub Actions secrets are configured:
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

---

## Disclaimer & License

StackedSemaphore is an independent, community-built third-party Android client and is **not affiliated with** Ansible or [Semaphore UI](https://semaphoreui.com).

Licensed under the [MIT License](./LICENSE) © 2026 swayvsys.
