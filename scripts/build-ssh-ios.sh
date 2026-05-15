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
echo "==> Creating universal simulator library..."
mkdir -p "$OUT"
lipo -create "$SIM_ARM" "$SIM_X86" -output "$OUT/libssh_core_sim.a"

# --- Package into XCFramework (headers = generated FFI header dir) ---
echo "==> Packaging XCFramework..."
rm -rf "$OUT/SshCore.xcframework"
xcodebuild -create-xcframework \
  -library "$DEV_LIB"               -headers "$BINDINGS_DIR" \
  -library "$OUT/libssh_core_sim.a" -headers "$BINDINGS_DIR" \
  -output  "$OUT/SshCore.xcframework"

echo ""
echo "Done!"
echo "  XCFramework    : $OUT/SshCore.xcframework"
echo "  Swift bindings : $BINDINGS_DIR/ssh_core.swift"
echo ""
echo "Next steps:"
echo "  npx expo prebuild --platform ios"
echo "  npx expo run:ios"
