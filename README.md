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
  <a href="https://apps.obtainium.imranr.dev/redirect?r=obtainium://app/%7B%22id%22%3A%22io.github.swayvsys.stackedsemaphore%22%2C%22url%22%3A%22https%3A%2F%2Fgithub.com%2Fswayvsys%2FStackedSemaphore%22%2C%22author%22%3A%22swayvsys%22%2C%22name%22%3A%22StackedSemaphore%22%7D">
    <strong>Add to Obtainium</strong>
  </a> &middot;
  <a href="https://github.com/swayvsys/StackedSemaphore/releases/latest"><strong>GitHub Releases</strong></a> &middot;
  <a href="#quick-setup"><strong>Quick Setup</strong></a> &middot;
  <a href="#build-from-source"><strong>Build from Source</strong></a>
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
| **Recent Tasks Dashboard** | Filter chips (`All` \| `Running` \| `Failed`), live runtime ticker, pull-to-refresh, configurable auto-refresh while jobs run, completion toast & vibration (zero Firebase/Play Services), and 1-tap **Re-Run**. |
| **Templates & Run Safety Net** | Search, Semaphore **Views** filter chips, **Pinned** favorites, last-run status badges, template run history sheet, plus a confirmation modal supporting **Dry Run**, **Diff**, **Debug**, **Tags / Skip-Tags**, **Deploy build version picker**, and **dynamic Survey Variables** (`string`, `integer`, `enum`, `secret`). |
| **Live Log Viewer** | Monospace streaming output with ANSI SGR color rendering + Ansible semantic fallback (`ok`, `changed`, `FAILED`/`fatal`, `[WARNING]`, `PLAY`/`TASK`), **Errors/Warn** quick-filter, **log search**, **line-wrap toggle**, smart **Follow/auto-scroll** + Jump-to-Bottom pill, **Stop** button, Copy & Share. |
| **Ops Tab** | **Schedules** live active/paused toggle, read-only **Inventories** (including automatic `PLAY RECAP` host discovery & tap-to-copy `--limit` for `file`-based inventories), read-only **Environments** (secret values hidden), and project **Events / Audit Log**. |
| **14 Built-in IT Themes** | Live switching between `obsidian`, `graphite`, and 12 monospace Ops/Cloud/Retro-IT themes (`sysadmin`, `devops`, `proxmox`, `netops`, `nord`, `ansible`, `secops`, `matrix`, `cyberdeck`, `amber`, `bsod`, `gruvbox`). |
| **Bilingual UI (EN / DE)** | English default with instant live switching to German. |

---

## Quick Setup

1. Open your Ansible Semaphore web UI → click your avatar → **Account / API Tokens** → generate a token.
2. In **StackedSemaphore**, enter your optional server label, Server URL (e.g. `https://semaphore.example.com` or `http://192.168.1.50:3000`), and API token.
3. *(Optional)* Expand **WireGuard VPN** right in onboarding to enable the header toggle and enter your exact tunnel name.
4. Tap **Test connection & sign in** (verifies against `GET /api/projects` via `Authorization: Bearer <TOKEN>`).

### WireGuard Setup (Android Release APK)
1. Install the official WireGuard app (`com.wireguard.android`) from F-Droid or Play Store.
2. Enable **WireGuard → Settings → Advanced → Allow remote control apps**.
3. Grant **StackedSemaphore** the tunnel control permission in Android App Info when prompted.

---

## Security & Zero Trackers

- **0 trackers, 0 ads, 0 analytics, no Firebase, no Google Play Services.**
- Credentials are never sent anywhere except your configured Semaphore server.
- Tokens are stored in **Android Keystore** (`expo-secure-store`), never in plaintext profile metadata.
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

## License

[MIT](./LICENSE) © 2026 swayvsys
