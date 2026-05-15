#!/usr/bin/env bash
# Build the Rust ssh-core crate for iOS and generate Swift/uniffi bindings.
#
# Prerequisites (run once):
#   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
#   rustup target add aarch64-apple-ios aarch64-apple-ios-sim x86_64-apple-ios
#   cargo install uniffi-bindgen
#
# Usage:
#   bash scripts/build-ssh-ios.sh         # debug build
#   RELEASE=1 bash scripts/build-ssh-ios.sh  # release build

set -euo pipefail

PROFILE=${RELEASE:+release}
PROFILE=${PROFILE:-debug}
CARGO_FLAGS=""
[[ "$PROFILE" == "release" ]] && CARGO_FLAGS="--release"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CRATE="$ROOT/rust/ssh-core"
OUT="$ROOT/modules/BasshSSH/ios/libs"
BINDINGS_DIR="$ROOT/modules/BasshSSH/ios/generated"

echo "==> Building ssh-core for iOS targets ($PROFILE)..."

# --- Compile for three targets ---
cargo build $CARGO_FLAGS --manifest-path "$CRATE/Cargo.toml" --target aarch64-apple-ios
cargo build $CARGO_FLAGS --manifest-path "$CRATE/Cargo.toml" --target aarch64-apple-ios-sim
cargo build $CARGO_FLAGS --manifest-path "$CRATE/Cargo.toml" --target x86_64-apple-ios

TDIR="$CRATE/../../target"   # rust workspace target/ is at project root
# (cargo workspace root is at rust/Cargo.toml so target/ is at rust/target)
TDIR="$ROOT/rust/target"

DEV_LIB="$TDIR/aarch64-apple-ios/$PROFILE/libssh_core.a"
SIM_ARM="$TDIR/aarch64-apple-ios-sim/$PROFILE/libssh_core.a"
SIM_X86="$TDIR/x86_64-apple-ios/$PROFILE/libssh_core.a"

mkdir -p "$OUT"

# --- Create universal simulator slice ---
echo "==> Creating universal simulator library..."
lipo -create "$SIM_ARM" "$SIM_X86" -output "$OUT/libssh_core_sim.a"

# --- Package into XCFramework ---
echo "==> Packaging XCFramework..."
rm -rf "$OUT/SshCore.xcframework"
xcodebuild -create-xcframework \
  -library "$DEV_LIB"          -headers "$CRATE/include" \
  -library "$OUT/libssh_core_sim.a" -headers "$CRATE/include" \
  -output "$OUT/SshCore.xcframework"

# --- Generate Swift bindings ---
echo "==> Generating Swift bindings..."
mkdir -p "$BINDINGS_DIR"
uniffi-bindgen generate \
  "$CRATE/src/ssh_core.udl" \
  --language swift \
  --out-dir "$BINDINGS_DIR"

echo ""
echo "Done! Artifacts:"
echo "  XCFramework : $OUT/SshCore.xcframework"
echo "  Swift bindings : $BINDINGS_DIR/ssh_core.swift"
echo ""
echo "Run 'npx expo prebuild --platform ios' then 'npx expo run:ios' to rebuild the app."
