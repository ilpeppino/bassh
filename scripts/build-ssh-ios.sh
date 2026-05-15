#!/usr/bin/env bash
# Build the Rust ssh-core crate for iOS and generate Swift/uniffi bindings.
#
# Prerequisites (run once):
#   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
#   rustup target add aarch64-apple-ios aarch64-apple-ios-sim x86_64-apple-ios
#   (uniffi-bindgen is now a binary in the crate itself — no separate install needed)
#
# Usage:
#   npm run build:ssh            # debug build
#   RELEASE=1 npm run build:ssh  # release build

set -euo pipefail

PROFILE=${RELEASE:+release}
PROFILE=${PROFILE:-debug}
CARGO_FLAGS=""
[[ "$PROFILE" == "release" ]] && CARGO_FLAGS="--release"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CRATE="$ROOT/rust/ssh-core"
OUT="$ROOT/modules/BasshSSH/ios/libs"
BINDINGS_DIR="$ROOT/modules/BasshSSH/ios/generated"
TDIR="$ROOT/rust/target"

DEV_LIB="$TDIR/aarch64-apple-ios/$PROFILE/libssh_core.a"
SIM_ARM="$TDIR/aarch64-apple-ios-sim/$PROFILE/libssh_core.a"
SIM_X86="$TDIR/x86_64-apple-ios/$PROFILE/libssh_core.a"

echo "==> Building ssh-core for iOS targets ($PROFILE)..."
cargo build $CARGO_FLAGS --manifest-path "$CRATE/Cargo.toml" --target aarch64-apple-ios
cargo build $CARGO_FLAGS --manifest-path "$CRATE/Cargo.toml" --target aarch64-apple-ios-sim
cargo build $CARGO_FLAGS --manifest-path "$CRATE/Cargo.toml" --target x86_64-apple-ios

# --- Generate Swift bindings first (proc-macro mode uses the compiled lib) ---
# This also produces ssh_coreFFI.h and ssh_coreFFI.modulemap which are required
# as the "headers" input for xcodebuild -create-xcframework.
echo "==> Generating Swift bindings..."
mkdir -p "$BINDINGS_DIR"
# cd into the crate so uniffi-bindgen can find Cargo.toml via `cargo metadata`.
(cd "$CRATE" && cargo run $CARGO_FLAGS \
  --bin uniffi-bindgen \
  -- generate "$DEV_LIB" \
  --language swift \
  --out-dir "$BINDINGS_DIR")

# --- Create universal simulator slice ---
# CocoaPods requires all XCFramework slices to have the same binary name.
# Put the simulator fat binary in its own subdirectory so both can be named libssh_core.a.
echo "==> Creating universal simulator library..."
mkdir -p "$OUT/sim"
lipo -create "$SIM_ARM" "$SIM_X86" -output "$OUT/sim/libssh_core.a"

# --- Build a clean C-only headers directory for the XCFramework ---
# XCFramework headers must contain only C/ObjC files, not Swift.
# The uniffi-generated modulemap's `use` directives reference clang builtins
# that aren't always available, so we replace it with a minimal one.
HEADERS_DIR="$OUT/headers"
mkdir -p "$HEADERS_DIR"
cp "$BINDINGS_DIR/ssh_coreFFI.h" "$HEADERS_DIR/"
cat > "$HEADERS_DIR/ssh_coreFFI.modulemap" << 'EOF'
module ssh_coreFFI {
    header "ssh_coreFFI.h"
    export *
}
EOF

# --- Package into XCFramework ---
echo "==> Packaging XCFramework..."
rm -rf "$OUT/SshCore.xcframework"
xcodebuild -create-xcframework \
  -library "$DEV_LIB"               -headers "$HEADERS_DIR" \
  -library "$OUT/sim/libssh_core.a" -headers "$HEADERS_DIR" \
  -output  "$OUT/SshCore.xcframework"

echo ""
echo "Done!"
echo "  XCFramework    : $OUT/SshCore.xcframework"
echo "  Swift bindings : $BINDINGS_DIR/ssh_core.swift"
echo ""
echo "Next steps:"
echo "  npx expo prebuild --platform ios"
echo "  npx expo run:ios"
