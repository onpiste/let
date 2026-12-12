import Foundation

/// Where a message sits among its versions (MessageVersion in messages.ts).
struct MessageVersion: Decodable, Equatable {
    let index: Int
    let count: Int
}

/// A model one chat runs on instead of Settings' (ChatModel in messages.ts).
struct ChatModel: Codable, Equatable, Hashable {
    let provider: String
    let model: String

    var json: JSONValue {
        .object(["provider": .string(provider), "model": .string(model)])
    }
}

/// What the messages ask of a chat beyond sending (ChatRpc): versions,
/// delete, feedback, and the chat's own model. The server sends the new
/// transcript once it has changed. Mirrors `use-message-ops.ts`.
extension ChatStore {
    /// Which shown messages have other versions (edits, regenerations).
    func loadVersions() {
        guard !messages.isEmpty else {
            versions = [:]
            return
        }
        let chat = chatID
        Task {
            do {
                let found = try await callChat("listVersions")
                    .decoded(as: [String: MessageVersion].self)
                guard chat == chatID else { return }
                versions = found
            } catch {
                DevLog.warn("chat", "Listing versions failed: \(error.localizedDescription)")
            }
        }
    }

    /// Shows the version `delta` steps away (-1 older, 1 newer).
    func showVersion(_ messageID: String, delta: Int) {
        guard !busy else { return }
        perform("showVersion", [.string(messageID), .number(Double(delta))])
    }

    /// A user message goes with its replies; a reply goes alone.
    func deleteMessage(_ messageID: String) {
        guard !busy else { return }
        perform("deleteMessage", [.string(messageID)])
    }

    /// Carries on the last reply, cut off at the length limit; the new reply
    /// streams in like any other (ChatRpc.continueReply).
    func continueReply() {
        guard !busy else { return }
        perform("continueReply", [])
    }

    /// "good", "bad", or nil to take the rating back.
    func setFeedback(_ messageID: String, _ value: String?) {
        let rating: JSONValue = value.map { JSONValue.string($0) } ?? .null
        perform("setFeedback", [.string(messageID), rating])
    }

    func loadSettings() {
        Task {
            do {
                settings = try await socket.call("getSettings").decoded(as: PublicSettings.self)
            } catch {
                DevLog.warn("chat", "Loading settings failed: \(error.localizedDescription)")
            }
        }
    }

    func loadChatModel() {
        let chat = chatID
        Task {
            do {
                let json = try await callChat("getChatModel")
                guard chat == chatID else { return }
                if json == .null {
                    chatModel = nil
                } else {
                    chatModel = try json.decoded(as: ChatModel.self)
                }
            } catch {
                DevLog.warn("chat", "Reading the chat's model failed: \(error.localizedDescription)")
            }
        }
    }

    /// Runs this chat on `model`; nil goes back to Settings'.
    func setChatModel(_ model: ChatModel?) {
        let before = chatModel
        chatModel = model
        Task {
            do {
                _ = try await callChat("setChatModel", [model?.json ?? .null])
            } catch {
                chatModel = before
                report(error.localizedDescription)
            }
        }
    }

    private func perform(_ method: String, _ args: [JSONValue]) {
        Task {
            do { _ = try await callChat(method, args) } catch {
                report(error.localizedDescription)
            }
        }
    }
}
