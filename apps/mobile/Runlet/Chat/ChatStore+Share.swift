import Foundation

/// Sends what was shared to Runlet from another app (the share extension, via
/// `SharedInbox`) as the first message of a new chat. Called when the
/// extension opens the app and whenever it comes to the front, so a share
/// whose hand-off didn't open the app still goes the next time it is used.
extension ChatStore {
    /// One run at a time: the open URL and the scene turning active both ask.
    private static var sendingShared = false

    func sendShared() async {
        guard let root = SharedInbox.root, SharedInbox.hasPending(in: root),
              !Self.sendingShared
        else { return }
        Self.sendingShared = true
        defer { Self.sendingShared = false }
        // On a cold launch the server's choice of chat opens first; a new chat made
        // before that would be switched away from.
        guard await waitUntilChatReady() else { return }
        for share in SharedInbox.takeAll(from: root) {
            var attachments: [Attachment] = []
            for (file, data) in share.files {
                do {
                    let attachment = try file.isPhoto
                        ? Attachment.photo(data: data)
                        : Attachment.make(name: file.name, data: data)
                    try Attachment.check(attachments + [attachment])
                    attachments.append(attachment)
                } catch {
                    report(error.localizedDescription)
                }
            }
            guard !share.text.isEmpty || !attachments.isEmpty else { continue }
            do {
                try await newChat()
            } catch {
                report(error.localizedDescription)
                return
            }
            // The new chat's socket sends its (empty) transcript just after
            // it opens; a message shown before that would blink out until
            // the server's next broadcast.
            _ = await waitUntilChatReady()
            try? await Task.sleep(for: .milliseconds(500))
            DevLog.info("share", "Sending a share with \(attachments.count) file(s)")
            send(share.text, attachments: attachments)
        }
    }

    /// Waits up to 15 s for the open chat's socket and transcript.
    private func waitUntilChatReady() async -> Bool {
        for _ in 0 ..< 150 {
            if connected, loaded {
                return true
            }
            try? await Task.sleep(for: .milliseconds(100))
        }
        return false
    }
}
