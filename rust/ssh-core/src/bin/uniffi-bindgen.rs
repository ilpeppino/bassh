// Entry point for the uniffi-bindgen CLI binary.
// Run via: cargo run --bin uniffi-bindgen -- generate src/ssh_core.udl --language swift
fn main() {
    uniffi::uniffi_bindgen_main()
}
