# Bassh — Implementation Plan

## Context

Bassh is an iOS-first SSH terminal app that lets developers access their own machines (Mac, servers, NAS, Raspberry Pi) from an iPhone/iPad. The architecture (see `architecture.md`) defines a three-layer stack:

- **Client**: React Native + Expo + TypeScript
- **Terminal rendering**: xterm.js inside a React Native WebView
- **SSH core**: Native Rust module via `uniffi-rs` Swift bindings

No source code exists yet. This document is the milestone-by-milestone execution plan.

---

## Phase 0 — Repository Bootstrap

**Goal**: Establish the monorepo skeleton so all subsequent milestones have a clean place to land.

**Tasks**:
- `npx create-expo-app bassh --template blank-typescript`
- Configure ESLint + Prettier + TypeScript strict mode
- Add path aliases (`@/components`, `@/hooks`, `@/lib`, etc.) via `tsconfig.json` + `babel.config.js`
- Set up `eas.json` for iOS development builds (required to load native modules)
- Create `/rust` Cargo workspace placeholder
- Create `docs/adr/` directory

**Deliverable**: `npx expo start` opens a blank iOS screen.

---

## Milestone 1 — Technical Spike: xterm.js in WebView

**Goal**: Prove that xterm.js renders correctly inside React Native WebView and that keyboard input flows bidirectionally.

### Files to create

```
app/
  _layout.tsx                  # Expo Router root layout
  index.tsx                    # Temporary spike screen
components/
  terminal/
    TerminalWebView.tsx         # WebView wrapping the xterm.js HTML bundle
    xterm-bundle/
      index.html               # Self-contained xterm.js page (no CDN)
      xterm-init.js            # FitAddon setup, theme, RN message bridge
hooks/
  useTerminalBridge.ts         # Typed postMessage ↔ onMessage bridge
```

### Key decisions

- Embed xterm.js as a local asset (`require('./xterm-bundle/index.html')`) — no network dependency at runtime
- Bidirectional I/O: `WebView.postMessage` (RN → web) and `window.ReactNativeWebView.postMessage` (web → RN)
- `FitAddon` recalculates columns/rows whenever the WebView layout changes
- `KeyboardAvoidingView` keeps the terminal above the soft keyboard

### Acceptance criteria

- ANSI 256-color output renders correctly
- Arrow keys, Ctrl sequences, Backspace, Enter all work
- Terminal reflows correctly on orientation change

---

## Milestone 2 — SSH Prototype: Native Rust Module

**Goal**: Open a real SSH connection from iOS and pipe PTY I/O through the xterm.js terminal.

### Files to create

```
rust/
  Cargo.toml                   # Workspace root
  ssh-core/
    Cargo.toml
    src/
      lib.rs                   # uniffi exports
      connection.rs            # Connect, authenticate, open PTY channel
      channel.rs               # Async read/write loop
      error.rs                 # Error types

ios/
  BasshSSH.swift               # Swift wrapper calling Rust via uniffi bindings
  BasshSSH.m                   # ObjC bridge header

modules/
  SSHModule.ts                 # Expo Native Module JS declaration
hooks/
  useSSH.ts                    # React hook: connect / send / receive / disconnect
```

### SSH library choice (per ADR-003)

- **Primary**: `russh` — pure Rust, async, actively maintained
- **Fallback**: `async-ssh2-lite` — wraps libssh2, simpler FFI surface
- Binding generation: `uniffi-rs`

### Data flow

```
xterm.js  →  postMessage(input)  →  useTerminalBridge  →  useSSH.send()
                                                                 ↓
                                                       Rust channel.write()
                                                                 ↓
                                         Rust channel.read()  →  useSSH callback
                                                                 ↓
                                    postMessage(output)  →  xterm.js.write()
```

### Acceptance criteria

- SSH into a local Mac with password auth
- `ls`, `vim`, `htop` all work end-to-end through the PTY
- Terminal resize (columns × rows) propagates to the remote PTY

---

## Milestone 3 — Secure Host Storage & Key Management

**Goal**: Persist host configs and credentials securely; enforce host key verification.

### Files to create

```
app/
  hosts/
    index.tsx                  # Host list screen
    add.tsx                    # Add / Edit host form
  keys/
    index.tsx                  # Key manager screen
  (terminal)/
    [id].tsx                   # Terminal screen, dynamic route per host

lib/
  storage/
    hostStore.ts               # MMKV-backed host config (non-sensitive fields)
    keychain.ts                # expo-secure-store wrapper for keys and passwords
    hostKeyStore.ts            # Known-hosts registry: fingerprint → host mapping

types/
  Host.ts                      # HostConfig, AuthMethod union type
  SSHKey.ts                    # KeyPair, KeyMetadata types
```

### Security details

| Data | Storage |
|---|---|
| Passwords, private key PEM | `expo-secure-store` → iOS Keychain |
| Host configs (hostname, port, username) | MMKV or `expo-file-system` |
| Known host fingerprints | MMKV (non-secret, TOFU model) |

- **TOFU**: Store fingerprint on first connect; warn and block on mismatch thereafter
- **Key generation**: Ed25519 via Rust module — private key never leaves the device in plaintext

### Acceptance criteria

- Add a host → close app → reopen → host persists
- Private key auth connects successfully
- Modified server fingerprint triggers a warning dialog before connecting
- Credentials survive app restarts; survive reinstall only if iCloud Keychain backup is on

---

## Milestone 4 — Polished Terminal UX

**Goal**: Make the terminal feel like a real native session.

### Files to create / update

```
components/
  terminal/
    AccessoryBar.tsx           # Ctrl, Esc, Tab, arrow keys, symbol row
    TerminalWebView.tsx        # Add: font size prop, theme prop, scrollback limit
  ui/
    ThemePicker.tsx
    FontSizeStepper.tsx

hooks/
  useExternalKeyboard.ts       # Detect Magic Keyboard; hide accessory bar
  useWakeLock.ts               # expo-keep-awake during active sessions

app/
  settings/
    index.tsx                  # Theme, font size, cursor style, scrollback, wake lock
```

### UX items

- Accessory bar keys: `Ctrl`, `Esc`, `Tab`, `↑ ↓ ← →`, `|`, `~`, `/`, `-`
- Long-press `Ctrl` → sticky Ctrl mode (for `Ctrl+C`, `Ctrl+Z`)
- Two-finger tap → context menu (Copy / Paste / Select All)
- Pinch-to-zoom font scaling stored in settings
- Font size change recalculates terminal columns/rows and fires PTY resize
- External keyboard detected → accessory bar hidden automatically
- External keyboard shortcuts: `Cmd+K` clear, `Cmd+W` disconnect
- Themes: Dark, Light, Solarized Dark, Dracula (xterm.js theme objects)

### Acceptance criteria

- Can use `vim` comfortably with the accessory bar
- Magic Keyboard works without the accessory bar visible
- Font size and theme persist across sessions

---

## Milestone 5 — MVP Release Candidate

**Goal**: Handle edge cases, add onboarding, make the app shippable.

### Files to create

```
app/
  onboarding/
    index.tsx                  # Welcome + security model explanation
    network.tsx                # Tailscale / private network recommendation
    keys.tsx                   # SSH key setup guide

components/
  connection/
    ReconnectBanner.tsx        # Shown on disconnect; shows auto-retry countdown
    DiagnosticsSheet.tsx       # Is port reachable? Auth method? Measured latency?

hooks/
  useAppState.ts               # AppState: background → disconnect; foreground → reconnect
  useNetworkMonitor.ts         # NetInfo: warn on network change, offer reconnect

lib/
  telemetry.ts                 # Opt-in anonymous crash/usage reporting
```

### Robustness items

- Graceful SSH disconnect when app backgrounds
- Auto-reconnect on foreground: exponential backoff, max 3 attempts
- Network change detection → warn and offer reconnect
- Connection timeout: configurable, default 15 s
- "Test connection" on host edit: TCP ping + SSH handshake only (no PTY)

### Onboarding flow

1. **Welcome** — explain the "your machine, your keys, your network" model
2. **Network** — recommend Tailscale; show App Store button; skippable
3. **Keys** — "Generate a key now or import one"; link to Key Manager

### Acceptance criteria

- Full flow: onboarding → add host → generate key → copy pubkey → SSH in → interactive session
- Background during session → reconnect banner on foreground → tap reconnect → session resumes
- All MVP must-haves from `architecture.md` satisfied

---

## Complete File Structure

```
bassh/
├── app/
│   ├── _layout.tsx
│   ├── index.tsx                    # Host list
│   ├── hosts/add.tsx
│   ├── (terminal)/[id].tsx
│   ├── keys/index.tsx
│   ├── settings/index.tsx
│   └── onboarding/{index,network,keys}.tsx
├── components/
│   ├── terminal/                    # TerminalWebView, AccessoryBar, xterm-bundle/
│   ├── connection/                  # ReconnectBanner, DiagnosticsSheet
│   └── ui/                          # ThemePicker, FontSizeStepper
├── hooks/                           # useSSH, useTerminalBridge, useExternalKeyboard, …
├── lib/
│   └── storage/                     # hostStore, keychain, hostKeyStore
├── modules/                         # SSHModule.ts
├── types/                           # Host.ts, SSHKey.ts
├── rust/
│   ├── Cargo.toml
│   └── ssh-core/src/
├── ios/                             # BasshSSH.swift, BasshSSH.m
└── docs/
    ├── architecture.md
    ├── implementation-plan.md       ← this file
    └── adr/
```

---

## Key Dependencies

| Package | Purpose |
|---|---|
| `expo` ~52 | Framework + EAS Build |
| `expo-router` | File-based navigation |
| `react-native-webview` | xterm.js WebView host |
| `expo-secure-store` | iOS Keychain (credentials) |
| `expo-keep-awake` | Screen wake lock during sessions |
| `@react-native-community/netinfo` | Network change detection |
| `xterm` + `xterm-addon-fit` | Terminal rendering (bundled in WebView HTML) |
| `russh` (Rust) | SSH protocol |
| `uniffi-rs` (Rust) | Swift/Kotlin binding generation |
| `mmkv` | Fast local key-value storage for host configs |

---

## Verification Strategy

End-to-end test path on a **physical iPhone** (simulator has no real network):

1. `npx expo run:ios` → app launches
2. Complete onboarding
3. Add host (local Mac via Tailscale IP)
4. Generate Ed25519 key → copy public key → append to `~/.ssh/authorized_keys` on Mac
5. Connect → run `vim`, `htop`, `git log --oneline` — verify interactive PTY
6. Background app for 10 s → foreground → verify reconnect banner → tap reconnect
7. Modify server host key (test scenario) → verify fingerprint warning dialog blocks connection

### Critical files

| File | Why it matters |
|---|---|
| `docs/architecture.md` | ADRs, security requirements, MVP scope |
| `rust/ssh-core/src/lib.rs` | Rust/Swift FFI boundary — highest correctness risk |
| `lib/storage/keychain.ts` | Credential security boundary |
| `lib/storage/hostKeyStore.ts` | TOFU host key verification logic |
| `components/terminal/TerminalWebView.tsx` | postMessage bridge — latency-sensitive |
| `hooks/useSSH.ts` | Orchestrates connect / auth / PTY / I/O lifecycle |
