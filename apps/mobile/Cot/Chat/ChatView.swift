import SwiftUI

/// The chat screen.
struct ChatView: View {
    let user: User
    let auth: AuthModel

    @State private var store: ChatStore
    @State private var input = ""
    @State private var attachments: [Attachment] = []
    /// The message the next one replies to, quoted above the composer.
    @State private var replyTo: ReplyQuote?
    @State private var showSettings = false
    @State private var showHistory = false
    @State private var showTasks = false
    @State private var showInbox = false
    /// The email the inbox opens straight to (a banner or push alert).
    @State private var inboxEmail: Int?
    /// The user message whose edit box is open.
    @State private var editingID: String?
    /// The conversation the empty state offers to continue.
    @State private var recent: ChatSummary?
    /// Find in this chat (⌘F, or a history search); nil while closed.
    @State private var find: ChatFind?
    /// Words to find once the chat a history search opened is showing.
    @State private var pendingFind: String?
    /// Auto-scroll with new content until the user drags the list away.
    @State private var following = true
    @State private var endVisible = true
    @Environment(\.scenePhase) private var scenePhase

    init(user: User, auth: AuthModel) {
        self.user = user
        self.auth = auth
        _store = State(initialValue: ChatStore(userID: user.id, token: { auth.token }))
    }

    /// The new-chat screen shows in place of messages.
    private var showsEmptyState: Bool {
        store.loaded && store.messages.isEmpty
    }

    private var waiting: Bool {
        // Until the reply shows something: it opens as an empty message long
        // before the model's first token arrives (chat-pane.tsx `waiting`).
        guard store.busy, let last = store.messages.last else { return store.busy }
        return last.isUser || !last.hasVisibleContent
    }

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 18) {
                        if showsEmptyState {
                            EmptyStateView(
                                user: user,
                                name: store.settings?.assistantName ?? "Cot",
                                avatar: store.settings?.assistantAvatar ?? "",
                                recent: recent,
                                onSuggestion: send,
                                onContinue: { store.openChat($0) }
                            )
                        }
                        // One view per message: a lazy stack given one or two
                        // views per element (the divider is conditional)
                        // misjudges row heights and can blank the list.
                        ForEach(ChatRow.rows(store.messages), id: \.message.id) { row in
                            VStack(alignment: .leading, spacing: 18) {
                                if let sent = row.message.createdAt, let before = row.previous,
                                   sent.timeIntervalSince(before) >= 15 * 60
                                {
                                    TimeDivider(date: sent)
                                }
                                messageRow(row.message, proxy)
                            }
                        }
                        if waiting {
                            TypingDots()
                        }
                        if let error = store.errorText {
                            if store.replyFailed, !store.busy {
                                ReplyErrorView(text: error) {
                                    following = true
                                    store.regenerate()
                                } onDismiss: {
                                    store.dismissError()
                                }
                            } else {
                                Text(error).font(.footnote).foregroundStyle(.red)
                            }
                        }
                        Color.clear.frame(height: 1).id("end")
                            .onAppear {
                                endVisible = true
                                following = true
                            }
                            .onDisappear { endVisible = false }
                    }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 12)
                }
                .scrollDismissesKeyboard(.interactively)
                // A new chat's glow, behind the list and the composer.
                .background {
                    if showsEmptyState {
                        HomeGlow().ignoresSafeArea()
                    }
                }
                // A chat not shown before has nothing cached: spin until the
                // server sends it rather than show a blank screen.
                .overlay {
                    if !store.loaded, store.messages.isEmpty {
                        ProgressView().controlSize(.large)
                    }
                }
                // The cached chat is there from the first frame, so no
                // messages change fires; start at the newest message.
                .chatScrollAnchors(following: following)
                .onAppear { scrollToEnd(proxy) }
                // Dragging toward older messages takes over from auto-scroll,
                // including mid-stream; it resumes once the end is back in view.
                .simultaneousGesture(
                    DragGesture(minimumDistance: 8)
                        .onChanged {
                            if $0.translation.height > 0 {
                                following = false
                            }
                        }
                        .onEnded { _ in
                            if endVisible {
                                following = true
                            }
                        }
                )
                // A new message always scrolls; a reply growing does too
                // where the scroll view can't stay at the bottom by itself.
                .onChange(of: store.messages.count) {
                    if following {
                        scrollToEnd(proxy)
                    }
                }
                .onChange(of: store.messages) {
                    if following, !ScrollFollow.automatic {
                        scrollToEnd(proxy)
                    }
                }
                .onChange(of: waiting) {
                    if following {
                        scrollToEnd(proxy)
                    }
                }
                // The find bar's current match comes into view.
                .onChange(of: foundID) {
                    if let foundID {
                        following = false
                        withAnimation { proxy.scrollTo(foundID, anchor: .center) }
                    }
                }
                // The animation is scoped to the button: on the scroll view it
                // also animated the rows whenever the end marker came and went.
                .overlay(alignment: .bottom) {
                    ZStack {
                        if !following, !endVisible {
                            Button {
                                following = true
                                scrollToEnd(proxy, animated: true)
                            } label: {
                                Image(systemName: "arrow.down")
                                    .font(.system(size: 15, weight: .semibold))
                                    .frame(width: 36, height: 36)
                                    .background(.regularMaterial, in: Circle())
                                    .overlay(Circle().strokeBorder(
                                        Color(.systemGray4),
                                        lineWidth: 1
                                    ))
                            }
                            .buttonStyle(.plain)
                            .padding(.bottom, 8)
                            .transition(.scale.combined(with: .opacity))
                            .accessibilityLabel("Scroll to latest")
                        }
                    }
                    .animation(.default, value: following || endVisible)
                }
                // A fresh scroll view for each chat, and again once the
                // new-chat screen gives way to the first message. Kept, the
                // offset of the longer content before (the last chat, or the
                // screen-tall empty state) outlived it, so a new chat opened
                // scrolled half off the top and a first message sat above
                // the screen until pulled down. Everything above is rebuilt
                // with it, so `onAppear` scrolls the new one to its end.
                .id(ScrollIdentity(chat: store.chatID, empty: showsEmptyState))
            }
            // The model pill, or the find bar in its place (chat-pane.tsx `chat-bar`).
            .safeAreaInset(edge: .top) { chatBar }
            .safeAreaInset(edge: .bottom) {
                VStack(spacing: 0) {
                    ResearchView(jobs: store.researchJobs)
                    QueuedView(queue: store.queue, onRemove: store.removeQueued)
                    ComposerView(
                        text: $input, attachments: $attachments, busy: store.busy,
                        replyTo: replyTo, onCancelReply: { replyTo = nil },
                        token: { auth.token }, onError: { store.report($0) },
                        onSend: { send(input) }, onStop: store.stopTurn,
                        onEditLast: editLast
                    )
                }
            }
            .overlay(alignment: .top) {
                if let notice = store.notice {
                    NoticeBanner(notice: notice) { store.notice = nil } onTap: {
                        store.notice = nil
                        if let id = notice.emailID {
                            openInbox(at: id)
                        }
                    }
                }
            }
            .animation(.default, value: store.notice)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { toolbar }
            // ⌘F still finds in this chat; there is no toolbar button for it
            // (search lives in the history drawer), as in `topbar.tsx`.
            .background {
                Button("Find in chat") { find = find ?? ChatFind() }
                    .keyboardShortcut("f", modifiers: .command)
                    .opacity(0)
                    .accessibilityHidden(true)
            }
        }
        .sideDrawer(isOpen: $showHistory) {
            HistoryView(
                store: store, isOpen: showHistory, token: { auth.token },
                onOpen: { id, query in
                    // A search's words are found again in the chat it opened.
                    if id == store.chatID {
                        find = query.map { ChatFind(query: $0) } ?? find
                    } else {
                        pendingFind = query
                    }
                    store.openChat(id)
                },
                onSettings: {
                    showHistory = false
                    showSettings = true
                },
                onClose: { showHistory = false }
            )
        }
        .sheet(isPresented: $showInbox) {
            InboxView(store: store, openID: inboxEmail) {}
        }
        .sheet(isPresented: $showTasks) {
            TasksView(store: store) { input = $0 }
        }
        .sheet(isPresented: $showSettings) {
            SettingsView(user: user, auth: auth)
        }
        .task {
            if let chat = store.chatID {
                input = DraftStore.load(userID: user.id, chatID: chat)
            }
            store.onConnectionLost = { Task { await auth.validate() } }
            store.start()
            Reminders.registerIfAllowed()
            takePendingEmail()
        }
        .task(id: store.chatID) {
            recent = await store.loadRecentChat()
        }
        .onReceive(NotificationCenter.default.publisher(for: Push.openEmail)) { _ in
            takePendingEmail()
        }
        .onDisappear { store.disconnect() }
        // A reply, a find and an edit belong to the chat they were started
        // in; the box shows the new chat's draft (lib/drafts.ts).
        .onChange(of: store.chatID) {
            replyTo = nil
            find = pendingFind.map { ChatFind(query: $0) }
            pendingFind = nil
            editingID = nil
            input = store.chatID.map { DraftStore.load(userID: user.id, chatID: $0) } ?? ""
        }
        .onChange(of: input) {
            if let chat = store.chatID {
                DraftStore.save(input, userID: user.id, chatID: chat)
            }
        }
        .onChange(of: scenePhase) {
            if scenePhase == .active {
                store.resume()
            }
        }
    }

    @ToolbarContentBuilder
    private var toolbar: some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            HStack(spacing: 8) {
                Button("History", systemImage: "clock") { showHistory = true }
                    .labelStyle(.iconOnly)
                    .keyboardShortcut("k", modifiers: .command)
                Circle()
                    .fill(store.connected ? Color.green : Color.gray)
                    .frame(width: 8, height: 8)
                    .accessibilityLabel(store.connected ? "Connected" : "Reconnecting")
            }
        }
        ToolbarItemGroup(placement: .topBarTrailing) {
            InboxButton(unread: store.unreadEmails) { openInbox(at: nil) }
            Button("Tasks", systemImage: "calendar") { showTasks = true }
            Button("New chat", systemImage: "square.and.pencil", action: store.startNewChat)
                .keyboardShortcut("o", modifiers: [.command, .shift])
        }
    }

    /// The inbox sheet, opened on one email or (nil) the list.
    private func openInbox(at id: Int?) {
        inboxEmail = id
        showInbox = true
    }

    /// An email a tapped push alert asked for (see `Push.open`).
    private func takePendingEmail() {
        guard let id = Push.pendingEmail else { return }
        Push.pendingEmail = nil
        // Reopen so the sheet starts on this email even if it was showing.
        showInbox = false
        Task { @MainActor in
            openInbox(at: id)
        }
    }

    /// The find bar's matches and the current one.
    private var findMatches: [String] {
        find?.matches(in: store.messages) ?? []
    }

    private var foundID: String? {
        find?.current(in: findMatches)?.id
    }

    @ViewBuilder
    private var chatBar: some View {
        if find != nil {
            let matches = findMatches
            FindBarView(
                find: Binding(get: { find ?? ChatFind() }, set: { find = $0 }),
                position: find?.current(in: matches)?.position ?? 0,
                count: matches.count,
                onClose: { find = nil }
            )
        }
    }

    /// ↑ on a hardware keyboard in the empty box: edit the last message.
    private func editLast() -> Bool {
        guard !store.busy, let last = store.messages.last(where: \.isUser) else { return false }
        editingID = last.id
        return true
    }

    /// One message with its actions; on its own so `body` type-checks in time.
    private func messageRow(_ message: ChatMessage, _ proxy: ScrollViewProxy) -> MessageRow {
        let isLast = message.id == store.messages.last?.id
        let idle = !store.busy
        // Not mid-reply: an edit or a regenerate would race the turn still running.
        let onEdit: ((String, [Int]?) -> Void)? = idle ? { text, keep in
            Task { await store.edit(message.id, text: text, keep: keep) }
        } : nil
        let onRegenerate: ((ChatModel?) -> Void)? = idle && !message.isUser ? { model in
            following = true
            store.regenerate(message.id, model: model)
        } : nil
        return MessageRow(
            message: message,
            toolLabels: store.mcp?.toolLabels ?? [:],
            streaming: store.busy && isLast,
            found: foundID == message.id,
            version: store.versions[message.id],
            onApproval: store.respond(toApproval:approved:),
            // Replying to the message already quoted takes the quote back.
            onReply: { replyTo = replyTo?.id == $0.id ? nil : $0 },
            onShowMessage: { id in
                following = false
                withAnimation { proxy.scrollTo(id, anchor: .center) }
            },
            onEdit: onEdit,
            onRegenerate: onRegenerate,
            regenerateModels: store.settings.map(ProviderModels.usable) ?? [],
            onContinue: isLast && idle ? {
                following = true
                store.continueReply()
            } : nil,
            onVersion: idle ? { store.showVersion(message.id, delta: $0) } : nil,
            editing: Binding(
                get: { editingID == message.id },
                set: { editingID = $0 ? message.id : nil }
            )
        )
    }

    private func send(_ text: String) {
        Reminders.requestPermission()
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        following = true
        store.send(text, attachments: attachments, replyTo: replyTo)
        input = ""
        attachments = []
        replyTo = nil
    }

    /// Following new content jumps without animation: an animated scroll
    /// on a lazy stack, fired again on every streamed chunk, lands on rows
    /// it hasn't measured yet and shows a blank screen until they are, so
    /// the chat seemed to empty and reload after each send. Only the
    /// scroll-to-latest button animates.
    ///
    /// The scroll also waits for the next run-loop turn. Sending changes the
    /// list, the typing dots and the composer's height in one update; a
    /// `scrollTo` fired inside it lands on rows the lazy stack hasn't laid out
    /// yet and shows a blank screen until they are, so every message vanished
    /// for a moment on send and then came back.
    private func scrollToEnd(_ proxy: ScrollViewProxy, animated: Bool = false) {
        DispatchQueue.main.async {
            if animated {
                withAnimation(.easeOut(duration: 0.15)) { proxy.scrollTo("end", anchor: .bottom) }
            } else {
                proxy.scrollTo("end", anchor: .bottom)
            }
        }
    }
}
