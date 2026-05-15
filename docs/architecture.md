iOS SSH Terminal App — Architecture & Design Document

1. Product Vision

Build an iOS-first SSH terminal application that allows a user to connect from anywhere to terminals on their own machines, especially a Mac, with an experience that feels as close as possible to using the terminal directly on the connected laptop.

The app should initially target iPhone and iPad, while being architected so that Android and web clients can be added later without a full rewrite.

2. Core Product Goals

2.1 Primary Goal

Provide a smooth, reliable, secure SSH terminal experience from iOS to a user-owned machine.

2.2 User Experience Goal

The terminal should feel like a real local terminal session:

* Low-latency input
* Correct ANSI color rendering
* Proper shell behavior
* Support for interactive tools such as vim, nano, htop, git, npm, docker, tmux, and shell prompts
* Keyboard shortcuts where possible
* External keyboard support
* Session continuity guidance through tmux or equivalent tools
* Reliable reconnect behavior after app backgrounding, network changes, or screen lock

2.3 Platform Goal

Start with iOS, but avoid an architecture that locks the app into iOS-only native code.

Target platform roadmap:

1. iOS MVP
2. iPad improvements
3. Android support
4. Web terminal client
5. Optional desktop companion or browser-based access layer

3. Target Users

3.1 Initial Target User

Developers, technical users, homelab users, and makers who want to access their own machines remotely from an iPhone or iPad.

3.2 Example Use Cases

* SSH into a Mac from an iPhone
* Restart a local development server
* Check Docker containers
* Run git commands
* Monitor logs
* Use tmux to resume long-running sessions
* Manage a NAS, VPS, Raspberry Pi, or home server
* Emergency access while away from laptop

4. Product Positioning

The app is not just a basic SSH client. The differentiator should be a polished mobile terminal workflow that makes remote development or machine management feel practical from iOS.

Possible positioning:

A seamless mobile terminal for securely accessing your own machines from anywhere.

Alternative positioning:

Your Mac terminal, always in your pocket.

5. Recommended Technical Stack

5.1 Client Framework

Recommended primary stack:

* React Native
* Expo
* TypeScript

Rationale:

* iOS-first development without losing Android future compatibility
* Reusable UI and application logic across mobile platforms
* Good ecosystem for secure storage, navigation, settings, and device integration
* Allows native modules where necessary
* Aligns with future Android support

5.2 Terminal Renderer

Recommended terminal renderer:

* xterm.js rendered inside a WebView for iOS/Android

Rationale:

* Mature terminal rendering engine
* Supports ANSI escape sequences
* Strong ecosystem
* Also usable in the future web version
* Allows one terminal rendering strategy across iOS, Android, and web

5.3 SSH Engine

Recommended long-term SSH engine:

* Native Rust SSH core exposed to React Native through a native bridge

Potential Rust libraries to evaluate:

* russh
* libssh2 bindings
* async-ssh2-lite or similar wrappers

Rationale:

* SSH protocol handling should not be implemented directly in JavaScript
* Rust gives strong memory safety and portability
* Same SSH core can potentially be reused across iOS and Android
* Better long-term foundation for PTY, resize, key auth, agent-like behavior, and tunneling

5.4 MVP SSH Engine Alternative

For the very first proof of concept, there are two possible paths:

Option A — Native SSH immediately

Use a Rust/native SSH module from the beginning.

Pros:

* Best production direction
* Security model starts correctly
* Avoids throwaway networking layer

Cons:

* More complex initial setup
* Requires native iOS bridging work
* Expo managed workflow may need development build or prebuild

Option B — Temporary backend relay prototype

Use a local/private backend service that opens SSH and streams terminal I/O to the app over WebSocket.

Pros:

* Faster to prototype terminal rendering and UX
* Easier to support web later
* Avoids early native bridge complexity

Cons:

* Introduces a server-side trust boundary
* More sensitive from a security perspective
* Not ideal if users expect credentials to stay only on device

Recommendation

Use Option A for the actual app architecture. Use Option B only as a throwaway internal prototype if terminal UX needs to be validated quickly.

6. High-Level Architecture

+-----------------------------+
| iOS App                     |
| React Native + Expo         |
|                             |
| - Host manager              |
| - Terminal screen           |
| - Settings                  |
| - Key management UI         |
| - Connection state manager  |
+--------------+--------------+
               |
               | React Native bridge
               v
+-----------------------------+
| Native SSH Core             |
| Rust / iOS native module    |
|                             |
| - SSH handshake             |
| - Authentication            |
| - PTY allocation            |
| - Terminal resize           |
| - Shell channel I/O         |
| - Disconnect/reconnect      |
+--------------+--------------+
               |
               | SSH
               v
+-----------------------------+
| Remote Machine              |
| Mac / NAS / VPS / Server    |
|                             |
| - sshd                      |
| - shell                     |
| - tmux optional             |
+-----------------------------+

7. Terminal Rendering Architecture

The terminal UI should be split into three layers:

7.1 Terminal View Layer

Responsible for:

* Rendering terminal output
* Handling ANSI sequences
* Text selection
* Font scaling
* Theme support
* Cursor rendering
* Scrollback
* Copy/paste

Recommended implementation:

* xterm.js inside React Native WebView

7.2 Terminal Controller Layer

Responsible for:

* Translating keyboard input into terminal input
* Sending terminal input to SSH session
* Receiving SSH output and forwarding it to the renderer
* Managing terminal resize events
* Managing focus, paste, keyboard visibility, and accessory controls

7.3 SSH Session Layer

Responsible for:

* Opening SSH connection
* Authenticating
* Requesting PTY
* Opening shell
* Reading/writing I/O streams
* Detecting disconnects
* Reporting errors to the app

8. Session Continuity Strategy

iOS apps can be suspended when backgrounded. Long-running terminal sessions should not rely on the app process remaining alive forever.

Recommended approach:

8.1 MVP

Educate the user to use tmux or screen on the remote machine.

Example:

* User connects
* App suggests starting or attaching to tmux
* If connection drops, user reconnects and resumes tmux session

8.2 Later Enhancement

Add first-class tmux integration:

* Detect if tmux is installed
* Offer “Start resilient session”
* Auto-run tmux new -A -s mobile
* Show reconnect banner after disconnect

8.3 Future Advanced Option

Build an optional persistent relay/agent for session continuity. This should not be part of the MVP unless the product becomes more ambitious.

9. Remote Access From Anywhere

The app should avoid recommending direct public exposure of SSH ports.

Recommended approaches:

9.1 MVP Recommendation

Use Tailscale, WireGuard, or another private VPN/mesh network.

The app can provide setup guidance but does not need to implement VPN functionality itself.

9.2 Supported Connection Types

MVP:

* LAN IP
* Tailscale IP / MagicDNS hostname
* Standard hostname

Later:

* Jump hosts
* Bastion hosts
* ProxyCommand-like behavior
* Port forwarding
* Cloud relay

10. Security Architecture

Security is central to the product.

10.1 Credential Storage

Credentials must be stored locally using platform secure storage.

For iOS:

* Keychain for private keys, passphrases, passwords, and host credentials

For Android later:

* Android Keystore / encrypted storage

For web later:

* Avoid storing private keys in plain browser storage
* Prefer WebAuthn, encrypted local vault, or backend-assisted architecture if needed

10.2 Authentication Methods

MVP:

* Password authentication
* Private key authentication
* Private key with passphrase

Post-MVP:

* Hardware/security key support where platform APIs allow it
* SSH agent forwarding evaluation
* Certificate-based SSH auth

10.3 Host Key Verification

The app must support host key verification.

Required behavior:

* On first connection, show host key fingerprint
* Allow user to trust host
* Store trusted host key
* Warn strongly if host key changes
* Do not silently accept changed host keys

10.4 Logging Policy

The app should not log sensitive terminal content by default.

Never log:

* Passwords
* Private keys
* Passphrases
* Full terminal output by default
* Clipboard content

Allowed logs:

* Connection state transitions
* Non-sensitive error categories
* Latency metrics
* Crash diagnostics without terminal content

11. iOS-Specific Design Considerations

11.1 App Backgrounding

When the app is backgrounded, iOS may suspend the process. The app should handle this gracefully.

Required behavior:

* Detect disconnects after resume
* Show clear reconnect action
* Encourage tmux for persistent sessions
* Avoid pretending that sessions are guaranteed to stay alive in the background

11.2 Keyboard Support

The app should support:

* iOS software keyboard
* External hardware keyboard
* Common terminal keys through an accessory bar

Accessory bar should include:

* Esc
* Tab
* Ctrl
* Alt/Option
* Cmd helper if useful
* Arrow keys
* Function keys menu
* Paste
* Quick commands

11.3 iPad Support

iPad should be treated as a serious terminal environment.

Post-MVP improvements:

* Split view support
* Larger terminal layout
* Multiple sessions
* External keyboard-first UX
* Stage Manager friendliness

12. Core Screens

12.1 Onboarding

Purpose:

* Explain what the app does
* Explain secure access model
* Recommend SSH keys and private networking

Content:

* “Connect securely to your own machines”
* “Use SSH keys for best security”
* “Use Tailscale/WireGuard instead of opening SSH to the internet”

12.2 Host List

Purpose:

Show saved machines.

Fields:

* Host nickname
* Hostname/IP
* Username
* Port
* Last connected
* Status indicator if available

Actions:

* Connect
* Edit
* Duplicate
* Delete
* Test connection

12.3 Add/Edit Host

Fields:

* Name
* Hostname/IP
* Port
* Username
* Authentication type
* Password or key selection
* Startup command optional
* Auto-attach tmux option

12.4 Terminal Screen

Core requirements:

* Full-screen terminal
* Smooth input
* Responsive resizing
* Copy/paste
* Accessory key bar
* Connection status
* Reconnect button
* Session settings

12.5 Key Manager

Purpose:

Manage SSH keys.

Features:

* Generate key pair
* Import private key
* Copy public key
* Delete key
* Rename key
* Show fingerprint

12.6 Settings

Possible settings:

* Theme
* Font family
* Font size
* Cursor style
* Bell behavior
* Scrollback size
* Keep screen awake while connected
* Confirm before disconnecting
* Telemetry opt-in/out

13. MVP Scope

13.1 MVP Must-Have Features

* iOS app
* Host list
* Add/edit/delete host
* SSH password authentication
* SSH private key authentication
* Host key verification
* Interactive PTY shell
* xterm.js terminal rendering
* Keyboard accessory bar
* Copy/paste
* Terminal resize support
* Basic reconnect handling
* Secure credential storage in iOS Keychain
* Clear Tailscale/private-network setup guidance

13.2 MVP Should-Have Features

* Private key generation
* Public key copy/share helper
* tmux recommendation screen
* External keyboard support
* Dark/light terminal themes
* Connection diagnostics

13.3 Not MVP

* Full web client
* Android release
* Cloud relay
* Team accounts
* File manager/SFTP
* Port forwarding UI
* SSH agent forwarding
* Multi-window terminal tabs
* AI command assistant

14. Post-MVP Roadmap

Phase 1 — iOS MVP

Goal:

Prove that the app can reliably connect to a Mac/server via SSH and provide a usable terminal experience.

Phase 2 — iPad and Power User UX

Goal:

Make the app excellent with external keyboards and larger screens.

Features:

* Multiple sessions
* Better keyboard shortcut mapping
* Split terminal views
* iPad layout improvements

Phase 3 — Android

Goal:

Reuse the React Native app and native SSH core on Android.

Work required:

* Android native bridge for SSH core
* Android secure storage
* Android keyboard behavior
* Android WebView validation

Phase 4 — Web

Goal:

Offer browser-based terminal access.

Important architectural note:

A browser cannot directly open a raw SSH connection in the same way a native app can. A web version would likely need a backend or local companion service that bridges SSH to WebSocket.

Phase 5 — Advanced Connectivity

Features:

* Jump hosts
* Port forwarding
* Persistent relay
* Device pairing
* Encrypted sync of host profiles
* Optional account layer

15. Major Architecture Decisions

ADR-001 — Use React Native + Expo for the app shell

Decision:

Use React Native + Expo + TypeScript for the iOS-first application.

Reason:

This supports the immediate iOS target while preserving a realistic path to Android.

Tradeoff:

Native modules will require Expo development builds or prebuild workflow.

ADR-002 — Use xterm.js for terminal rendering

Decision:

Render the terminal using xterm.js inside a WebView.

Reason:

It provides mature terminal emulation and can be reused for the future web version.

Tradeoff:

The WebView bridge must be optimized to avoid input/output latency.

ADR-003 — Use native SSH core instead of JavaScript SSH

Decision:

Implement SSH through a native module, preferably Rust-based.

Reason:

SSH is security-sensitive and performance-sensitive. A native implementation is more appropriate than a pure JavaScript approach.

Tradeoff:

Higher initial implementation complexity.

ADR-004 — Use tmux for session resilience in MVP

Decision:

Rely on tmux/screen on the remote machine for persistent sessions.

Reason:

iOS background execution limits make guaranteed persistent in-app terminal sessions unrealistic.

Tradeoff:

Requires user education and remote machine setup.

ADR-005 — Avoid public SSH exposure as the default recommendation

Decision:

Recommend private networking such as Tailscale/WireGuard instead of opening SSH to the public internet.

Reason:

This significantly reduces attack surface for consumer users.

Tradeoff:

Requires users to configure an additional networking tool.

16. Open Questions

1. Should the first MVP support password auth, or should it strongly prefer SSH keys from the start?
2. Should the app generate SSH keys internally, or only import existing keys?
3. Should host profile sync exist, or should all data remain local-only at launch?
4. Should the app include SFTP/file browsing later?
5. Should the app support a paid Pro tier from the beginning?
6. Should Tailscale setup be only documented, or should the app detect Tailscale hostnames/IPs?
7. Should the native SSH core be Rust from day one, or should the first prototype use a faster native iOS library?

17. Initial Development Milestones

Milestone 1 — Technical Spike

Goal:

Validate xterm.js inside React Native WebView with acceptable keyboard input and rendering performance.

Acceptance criteria:

* Terminal renderer loads on iOS
* Can write output into terminal
* Can capture keyboard input
* Can send input events back to React Native
* Supports basic ANSI color output

Milestone 2 — SSH Prototype

Goal:

Connect to a Mac over SSH and stream PTY I/O into the terminal renderer.

Acceptance criteria:

* Connect to host using username/password
* Open interactive shell
* Run commands
* Render output correctly
* Send keyboard input correctly
* Disconnect cleanly

Milestone 3 — Secure Host Storage

Goal:

Save hosts and credentials securely.

Acceptance criteria:

* Host profile can be saved
* Password/key material is stored in Keychain
* Host key verification is implemented
* Changed host key warning is shown

Milestone 4 — Usable Terminal UX

Goal:

Make the terminal practical on iPhone.

Acceptance criteria:

* Accessory key bar exists
* Copy/paste works
* Font size can be changed
* Terminal resizes correctly
* External keyboard works for common keys

Milestone 5 — MVP Release Candidate

Goal:

Prepare for TestFlight.

Acceptance criteria:

* App handles network failure
* App handles background/resume gracefully
* App has onboarding and security guidance
* App has basic settings
* No sensitive information is logged
* App has privacy policy draft

18. Recommended Next Step

The first technical task should not be full SSH implementation. The first task should validate the terminal rendering and keyboard bridge:

Build an Expo iOS proof of concept with xterm.js inside a WebView, including bidirectional communication between React Native and the terminal renderer.

Only after that works smoothly should the SSH core be integrated.