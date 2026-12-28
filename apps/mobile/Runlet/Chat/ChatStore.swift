import Foundation
import Observation
import UIKit

/// The chat with the assistant: the message list, the turn in
/// flight and the push notices. `socket` reaches the assistant itself (the
/// callables and notices); each conversation is its own agent with its own
/// socket (`chatSocket`), so switching chats closes it while the server keeps
/// answering, and opening the chat again resumes the stream. The chat frame
/// types are the Agents SDK chat protocol (`cf_agent_*`). Mirrors
/// `chat-page.tsx` and `chat-pane.tsx`.
@MainActor
@Observable
final class ChatStore {
    private(set) var messages: [ChatMessage] = []
    private(set) var queue: [Queued] = []
    private(set) var status: Status = .ready
    private(set) var connected = false
    /// False until the server has sent the conversation once; with nothing
    /// cached the empty start page waits for it instead of flashing.
    private(set) var loaded = false
    private(set) var mcp: McpState?
    private(set) var errorText: String? {
        // Every error the user sees is also a log line (web: chat-page.tsx).
        didSet {
            if let errorText {
                DevLog.warn("notice", errorText)
            } else {
                replyFailed = false
            }
        }
    }

    var notice: Notice?
    /// Deep Research runs still going; set from ChatStore+Research.swift.
    var researchJobs: [ResearchJob] = []
    /// Unread mail outside the archive, for the inbox button's badge; set
    /// from ChatStore+Inbox.swift.
    var unreadEmails = 0
    /// What the feed follows and how it is doing; Feed/ChatStore+Feed.swift.
    var feed: FeedStatus?
    /// The linked browser extension, for the toolbar; ChatStore+Browser.swift.
    var browser: BrowserLinkStatus?
    /// The shown messages that have other versions; ChatStore+Messages.swift.
    var versions: [String: MessageVersion] = [:]
    /// The user's settings, for the model menu; ChatStore+Messages.swift.
    var settings: PublicSettings?
    /// The model this chat runs on instead of Settings', if any.
    var chatModel: ChatModel?

    /// The main chat's id, once known; ChatStore+History.swift.
    var mainChatID: String?

    /// How many of the oldest messages to leave out; ChatStore+Window.swift.
    var hiddenFront = 0

    let socket: AgentSocket
    /// The open conversation (ChatSummary.id); nil until the server names one.
    private(set) var chatID: String?
    private var chatSocket: AgentSocket?
    /// Set once the launch's chat is chosen: the main one, one used a moment ago, or one a
    /// tapped alert opened first (`openChat`), which the former mustn't undo.
    var askedCurrent = false
    private let token: () -> String?
    private let userID: String?
    var onConnectionLost: (() -> Void)?

    private var requestID: String?
    /// The transcript before a regenerate dropped the last reply, put back
    /// if the turn fails before a new reply arrives.
    private var beforeRegenerate: [ChatMessage]?
    /// The last reply failed: `errorText` says why and offers Retry
    /// (reply-error.tsx), unlike a problem reported outside a turn.
    private(set) var replyFailed = false
    private var stream = ReplyStream()
    /// Streamed chunks waiting for the next redraw (ReplyBuffer.swift).
    private var replyBuffer = ReplyBuffer()
    private var replyFlush: Task<Void, Never>?
    /// The server's latest transcript, which the reply being streamed here
    /// overrides until its stream ends.
    private var serverMessages: [ChatMessage] = []
    /// The turn in flight when the last resume probe went out.
    private var turnAtProbe: String?
    /// `withdrawReply` calls the server hasn't answered yet.
    private var withdrawing = 0
    /// A reply was withdrawn; what's shown of it goes once its turn has ended.
    private var dropReply = false
    private var suspendedAt: Date?
    private var lastAuthCheck = Date.distantPast

    var busy: Bool {
        status != .ready
    }

    init(userID: String? = nil, token: @escaping () -> String?) {
        self.userID = userID
        self.token = token
        if let userID, let cached = ChatCache.load(userID: userID) {
            chatID = cached.chatID
            messages = cached.messages
        }
        socket = AgentSocket(url: Config.socketURL(basePath: "chat"), token: token)
        socket.onFrame = { [weak self] in self?.handleAssistant($0) }
        socket.onOpen = { [weak self] in self?.assistantOpened() }
        socket.onClose = { [weak self] in self?.closed() }
        Push.onToken = { [weak self] _ in self?.registerPush() }
        showNewest()
    }

    func start() {
        socket.start()
        if let chatID {
            connectChat(chatID)
        }
    }

    func disconnect() {
        socket.stop()
        chatSocket?.stop()
    }

    /// The app went to the background, where iOS soon suspends it and its
    /// sockets die unnoticed.
    func suspend() {
        suspendedAt = Date()
    }

    func resume() {
        let away = suspendedAt.map { Date().timeIntervalSince($0) } ?? 0
        suspendedAt = nil
        let stale = away > 10
        let start = Date()
        // Logged once the main thread is free again: how long it was busy.
        DispatchQueue.main.async {
            DevLog.info("chat", "Resumed", [
                "away": String(Int(away)), "stale": String(stale),
                "busyMs": String(Int(Date().timeIntervalSince(start) * 1000))
            ])
        }
        socket.reconnectIfNeeded(stale: stale)
        chatSocket?.reconnectIfNeeded(stale: stale)
    }

    /// Shows another conversation. The old one's reply, if any, goes on.
    func show(chat id: String) {
        guard id != chatID || chatSocket == nil else { return }
        chatSocket?.stop()
        chatSocket = nil
        chatID = id
        messages = []
        queue = []
        versions = [:]
        chatModel = nil
        loaded = false
        errorText = nil
        connected = false
        resetTurn()
        connectChat(id)
    }

    /// A chat just created is known to be empty: show the new-chat screen at
    /// once rather than a spinner until the socket says so (the web caches
    /// it empty, chat-page.tsx `openNewChat`).
    func markNewChatLoaded() {
        loaded = true
    }

    private func connectChat(_ id: String) {
        // chatSocketPath in @runlet/shared routes.ts; ids are UUIDs.
        let chat = AgentSocket(
            url: Config.socketURL(basePath: "chat/sub/chat/\(id)"), token: token
        )
        chat.onFrame = { [weak self, weak chat] frame in
            guard let self, chat === chatSocket else { return }
            handle(frame)
        }
        chat.onOpen = { [weak self, weak chat] in
            guard let self, chat === chatSocket else { return }
            opened()
        }
        chat.onClose = { [weak self, weak chat] in
            guard let self, chat === chatSocket else { return }
            connected = false
            closed()
        }
        chatSocket = chat
        chat.start()
    }

    // MARK: Actions

    func send(_ text: String, attachments: [Attachment] = [], replyTo: ReplyQuote? = nil) {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty || !attachments.isEmpty else { return }
        let message = Queued(text: trimmed, attachments: attachments, replyTo: replyTo)
        guard busy || withdrawing > 0 else { return dispatch([message]) }
        queue.append(message)
        withdrawReply()
    }

    /// Asks the server to take back the reply in progress, which ends the
    /// turn at once if it had said nothing yet, or after the tools it is
    /// running, so messages sent in quick succession get one answer (`ChatRpc.withdrawReply`; web:
    /// use-send-queue.ts).
    private func withdrawReply() {
        guard let chatSocket else { return }
        withdrawing += 1
        Task {
            do {
                let withdrawn = try await chatSocket.call("withdrawReply").bool == true
                if withdrawn, self.chatSocket === chatSocket {
                    dropReply = true
                }
            } catch {
                // The messages wait for the reply to end, as they would anyway.
                DevLog.warn("chat", "Withdrawing the reply failed: \(String(describing: error))")
            }
            // A chat switched to meanwhile has its own queue and count.
            guard self.chatSocket === chatSocket else { return }
            withdrawing -= 1
            sendQueue()
        }
    }

    /// Sends everything waiting in one request, which gets one reply. Not
    /// while a reply is being withdrawn: the server drops it a little after
    /// its turn ends, and the request has to come after that.
    private func sendQueue() {
        guard !busy, withdrawing == 0 else { return }
        // `withoutWithdrawn` in send-queue.ts.
        if dropReply, let last = messages.last, !last.isUser, !last.hasAnswered {
            messages.removeLast()
        }
        dropReply = false
        guard !queue.isEmpty else { return }
        let waiting = queue
        queue = []
        dispatch(waiting)
    }

    func removeQueued(_ id: Queued.ID) {
        queue.removeAll { $0.id == id }
        guard queue.isEmpty, let chatSocket else { return }
        // The reply was to stop for these messages; now it needn't.
        Task {
            do {
                _ = try await chatSocket.call("finishReply")
            } catch {
                DevLog.warn("chat", "Resuming the reply failed: \(String(describing: error))")
            }
        }
    }

    private func dispatch(_ waiting: [Queued]) {
        errorText = nil
        messages += waiting.map {
            .user(text: $0.text, attachments: $0.attachments, replyTo: $0.replyTo)
        }
        startTurn(trigger: "submit-message")
    }

    /// Answers again in place of reply `messageID` (by default the last),
    /// with `model` this once if given. Think keeps the old reply as a hidden
    /// branch and shows the new one; what followed it goes with it, as with
    /// the AI SDK's `regenerate({ messageId })` (use-message-ops.ts).
    func regenerate(_ messageID: String? = nil, model: ChatModel? = nil) {
        guard !busy else { return }
        let keep: Int
        if let messageID, let at = messages.firstIndex(where: { $0.id == messageID }), !messages[at].isUser {
            keep = at
        } else if let last = messages.lastIndex(where: \.isUser) {
            keep = last + 1
        } else {
            return
        }
        errorText = nil
        beforeRegenerate = messages
        messages.removeSubrange(keep...)
        startTurn(trigger: "regenerate-message", extra: model.map { ["model": $0.json] } ?? [:])
    }

    /// Replaces a user message, dropping what followed it, then answers the
    /// edit (ChatRpc.editMessage; web: use-message-ops.ts edit). `keep`
    /// lists the attachments left, by index; nil keeps them all.
    /// Busy from the start, so a message sent meanwhile queues behind the
    /// edit's reply instead of racing it.
    func edit(_ messageID: String, text: String, keep: [Int]? = nil) async {
        guard !busy, let chatSocket else { return }
        status = .submitted
        do {
            var args: [JSONValue] = [.string(messageID), .string(text)]
            if let keep {
                args.append(.array(keep.map { .number(Double($0)) }))
            }
            let json = try await chatSocket.call("editMessage", args)
            // A chat switched to meanwhile owns the turn state now.
            guard self.chatSocket === chatSocket else { return }
            // The server's new transcript may already have replaced it.
            guard let edited = ChatMessage(json: json),
                  let index = messages.firstIndex(where: {
                      $0.id == messageID || $0.id == edited.id
                  })
            else { return finishTurn() }
            errorText = nil
            messages = Array(messages[..<index]) + [edited]
            startTurn(trigger: "regenerate-message")
        } catch {
            guard self.chatSocket === chatSocket else { return }
            report(error.localizedDescription)
            finishTurn()
        }
    }

    /// Posts the transcript as shown and streams the reply; `trigger` is the
    /// chat protocol's "submit-message" or "regenerate-message", and `extra`
    /// the turn's body fields (`TurnRequest` in turns.ts).
    private func startTurn(trigger: String, extra: [String: JSONValue] = [:]) {
        let id = randomID(length: 8)
        requestID = id
        status = .submitted
        replyFailed = false
        var fields = extra
        fields["messages"] = .array(messages.map(\.json))
        fields["trigger"] = .string(trigger)
        let body = JSONValue.object(fields)
        // Queued while the chat reconnects, so the message isn't lost.
        chatSocket?.send(
            .object([
                "type": .string("cf_agent_use_chat_request"),
                "id": .string(id),
                "init": .object(["method": .string("POST"), "body": .string(body.serialized())])
            ]),
            queue: true
        )
    }

    /// Calls one of the open chat's own callables (ChatRpc).
    func callChat(_ method: String, _ args: [JSONValue] = []) async throws -> JSONValue {
        guard let chatSocket else {
            throw AgentSocket.RPCError(message: "No chat is open.")
        }
        return try await chatSocket.call(method, args)
    }

    /// Shows a problem (e.g. a file that can't be attached) under the chat.
    func dismissError() {
        errorText = nil
    }

    func report(_ message: String) {
        replyFailed = false
        errorText = message
    }

    func stopTurn() {
        guard let requestID else { return }
        chatSocket?.send(
            .object(["type": .string("cf_agent_chat_request_cancel"), "id": .string(requestID)])
        )
        finishTurn()
    }

    func respond(toApproval approvalID: String, approved: Bool) {
        let isTarget: (JSONValue) -> Bool = {
            $0["approval"]?["id"]?.string == approvalID
        }
        guard let index = messages.lastIndex(where: { $0.parts.contains(where: isTarget) }),
              let partIndex = messages[index].parts.firstIndex(where: isTarget),
              let callID = messages[index].parts[partIndex]["toolCallId"]?.string
        else { return }
        messages[index].parts[partIndex].set("state", .string("approval-responded"))
        status = .submitted
        chatSocket?.send(
            .object([
                "type": .string("cf_agent_tool_approval"),
                "toolCallId": .string(callID),
                "approved": .bool(approved),
                "autoContinue": .bool(true)
            ])
        )
    }

    /// Sends the answer to an askUser question as the tool's output, which
    /// continues the reply (chat-pane.tsx `addToolOutput`).
    func answer(question toolCallID: String, output: JSONValue) {
        guard let index = messages.lastIndex(where: { $0.partIndex(toolCallID: toolCallID) != nil }),
              let partIndex = messages[index].partIndex(toolCallID: toolCallID)
        else { return }
        messages[index].parts[partIndex].set("state", .string("output-available"))
        messages[index].parts[partIndex].set("output", output)
        status = .submitted
        chatSocket?.send(
            .object([
                "type": .string("cf_agent_tool_result"),
                "toolCallId": .string(toolCallID),
                "toolName": .string(AskUserQuestion.toolName),
                "output": output,
                "autoContinue": .bool(true)
            ])
        )
    }

    // MARK: Socket events

    private func opened() {
        connected = true
        loadChatModel()
        turnAtProbe = requestID
        chatSocket?.send(
            .object([
                "type": .string("cf_agent_stream_resume_request"),
                "probeId": .string(randomID(length: 8))
            ])
        )
    }

    private func assistantOpened() {
        registerPush()
        loadSettings()
        loadResearch()
        loadUnreadEmails()
        loadBrowser()
        loadFeedStatus()
        // Once per launch: open the main chat, or one used a moment ago.
        guard !askedCurrent else { return }
        askedCurrent = true
        Task {
            do { try await show(chat: currentChat()) } catch {
                errorText = error.localizedDescription
            }
        }
    }

    /// The assistant's own socket carries notices and the MCP state; its
    /// chat frames (it holds no conversation) are ignored.
    private func handleAssistant(_ frame: JSONValue) {
        switch frame["type"]?.string {
        case "cf_agent_mcp_servers":
            mcp = frame["mcp"].flatMap { try? $0.decoded(as: McpState.self) }
        case "reminder", "research", "research-jobs", "email", "inbox":
            handleNotice(frame)
        case "browser":
            handleBrowser(frame)
        default:
            break
        }
    }

    private func closed() {
        // A closed socket may mean the session expired; checked at most
        // every 15 s so an offline phone doesn't hammer /auth/me.
        if Date().timeIntervalSince(lastAuthCheck) > 15 {
            lastAuthCheck = Date()
            onConnectionLost?()
        }
    }

    func handle(_ frame: JSONValue) {
        // Anything but the reply's next chunk sees the reply as it really is.
        if frame["type"]?.string != "cf_agent_use_chat_response" {
            showHeldReply()
        }
        switch frame["type"]?.string {
        case "cf_agent_chat_messages":
            replaceMessages(with: frame["messages"]?.array ?? [])
            loaded = true
        case "cf_agent_chat_clear":
            messages = []
            loaded = true
            cache()
            finishTurn()
        case "cf_agent_message_updated":
            if let message = frame["message"].flatMap(ChatMessage.init(json:)) {
                update(message)
            }
        case "cf_agent_stream_resume_none":
            streamEnded()
        case "cf_agent_stream_resuming":
            // Mid-stream the server skips the transcript on connect.
            if !loaded {
                loadTranscript()
            }
            if let id = frame["id"]?.string {
                requestID = id
                chatSocket?.send(
                    .object(["type": .string("cf_agent_stream_resume_ack"), "id": .string(id)])
                )
            }
        case "cf_agent_use_chat_response":
            handleResponse(frame)
        default:
            break
        }
    }

    /// After a reconnect the server has no stream for this chat: the reply
    /// ended (or failed) while the socket was down, so its final version is
    /// in the transcript just sent. Without this the turn spun forever.
    private func streamEnded() {
        // A message sent after the probe went out is a new turn; leave it.
        guard status != .ready, requestID == turnAtProbe else { return }
        stream.end()
        if loaded {
            messages = serverMessages
        }
        finishTurn()
    }

    /// A socket that connects while a reply streams (e.g. the chat "Ask Runlet"
    /// just started) gets no `cf_agent_chat_messages`, so the question only
    /// showed at the next broadcast. Fetched over HTTP instead, as the web's
    /// `getInitialMessages` does (chat-pane.tsx).
    private func loadTranscript() {
        guard let id = chatID, let bearer = token() else { return }
        var request = URLRequest(url: Config.url("chat/sub/chat/\(id)/get-messages"))
        request.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization")
        Task {
            do {
                let (data, response) = try await URLSession.shared.data(for: request)
                guard (response as? HTTPURLResponse)?.statusCode == 200 else { return }
                let text = String(decoding: data, as: UTF8.self)
                guard let json = await JSONValue.parseInBackground(text) else { return }
                // A socket frame that arrived meanwhile is newer; keep it.
                guard id == chatID, !loaded else { return }
                replaceMessages(with: json.array ?? [])
                loaded = true
            } catch {
                DevLog.warn("chat", "Couldn't load the transcript: \(String(describing: error))")
            }
        }
    }

    /// The server's list is the truth, except for the reply still streaming.
    private func replaceMessages(with json: [JSONValue]) {
        var incoming = json.compactMap(ChatMessage.init(json:))
        serverMessages = incoming
        if let id = stream.messageID, let local = messages.first(where: { $0.id == id }) {
            if let index = incoming.firstIndex(where: { $0.id == id }) {
                incoming[index] = local
            } else {
                incoming.append(local)
            }
        }
        // After a reconnect it is mostly what's shown already.
        let first = messages.isEmpty
        if messages != incoming {
            messages = incoming
        }
        if first {
            showNewest()
        }
        cache()
        if status == .ready {
            loadVersions()
        }
    }

    private func cache() {
        if let userID, let chatID {
            ChatCache.save(messages, chatID: chatID, userID: userID)
        }
    }

    private func update(_ message: ChatMessage) {
        let toolIDs = Set(message.parts.compactMap { $0["toolCallId"]?.string })
        let index =
            messages.firstIndex { $0.id == message.id }
                ?? messages.firstIndex { existing in
                    existing.parts.contains { part in
                        part["toolCallId"]?.string.map(toolIDs.contains) ?? false
                    }
                }
        guard let index else { return }
        var updated = message
        updated.id = messages[index].id
        messages[index] = updated
    }

    private func handleResponse(_ frame: JSONValue) {
        var next = replyBuffer.applied(to: messages)
        let outcome = stream.receive(frame, into: &next)
        let growing = !outcome.failed && !outcome.aborted && !outcome.done
            && next.count == messages.count
        if growing, let id = stream.messageID, let reply = next.first(where: { $0.id == id }),
           replyBuffer.hold(reply)
        {
            scheduleHeldReply()
        } else {
            _ = replyBuffer.take()
            messages = next
        }
        if outcome.failed {
            errorText = outcome.errorText
            replyFailed = true
        }
        // A regenerate that failed before answering: show the old reply.
        if outcome.aborted, let before = beforeRegenerate, messages.last?.isUser ?? false {
            messages = before
        }
        if outcome.streaming, status != .streaming {
            status = .streaming
        }
        if outcome.done, status != .ready {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
        if outcome.aborted || outcome.done {
            finishTurn()
        }
    }

    private func resetTurn() {
        status = .ready
        serverMessages = []
        withdrawing = 0
        dropReply = false
        turnAtProbe = nil
        requestID = nil
        beforeRegenerate = nil
        stream = ReplyStream()
    }

    private func scheduleHeldReply() {
        guard replyFlush == nil else { return }
        let delay = replyBuffer.interval
        replyFlush = Task { [weak self] in
            try? await Task.sleep(for: .seconds(delay))
            self?.replyFlush = nil
            self?.showHeldReply()
        }
    }

    /// Puts the held-back reply on screen, if it is still there.
    private func showHeldReply() {
        guard let reply = replyBuffer.take(),
              let index = messages.firstIndex(where: { $0.id == reply.id })
        else { return }
        messages[index] = reply
    }

    private func finishTurn() {
        cache()
        loadVersions()
        status = .ready
        stream.end()
        requestID = nil
        beforeRegenerate = nil
        sendQueue()
    }
}
