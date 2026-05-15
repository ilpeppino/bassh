fn main() {
    uniffi::generate_scaffolding("src/ssh_core.udl").unwrap();
}
