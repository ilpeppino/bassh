import Foundation

// Implements the uniffi-generated OutputDelegateProtocol.
// Called from the Rust read loop on a background thread — sendEvent is thread-safe.
final class SSHOutputBridge: OutputDelegateProtocol {
    private weak var module: BasshSSHModule?
    let connectionId: Int

    init(module: BasshSSHModule, connectionId: Int) {
        self.module = module
        self.connectionId = connectionId
    }

    func onData(data: Data) {
        guard let module = module else { return }
        module.sendEvent("onData", [
            "connectionId": connectionId,
            "data": data.base64EncodedString(),
        ])
    }

    func onEof() {
        guard let module = module else { return }
        module.sendEvent("onDisconnect", [
            "connectionId": connectionId,
            "reason": "EOF",
        ])
    }

    func onError(message: String) {
        guard let module = module else { return }
        module.sendEvent("onError", [
            "connectionId": connectionId,
            "message": message,
        ])
    }
}
