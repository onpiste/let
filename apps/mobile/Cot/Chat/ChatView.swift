import SwiftUI

/// The chat screen.
struct ChatView: View {
    let user: User
    let auth: AuthModel
    let store: ChatStore
    /// Chat or Feed; `ChatScreen` shows the feed over this screen.
    @Binding var tab: MainTab

    @State private var input = ""
    @State private var attachments: [Attachment] = []
    /// The message the next one replies to, quoted above the composer.
    @State private var replyTo: ReplyQuote?
    @State private var showSettings = false
    @State private var showHistory = false
    @State private var showTasks = false
    @State private var showInbox = false
    /// The sheet behind the assistant's avatar.
    @State private var showActivity = false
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
    /// The message a tapped alert opened, scrolled to once it has loaded.
    @State private var jumpTo: String?
    /// Auto-scroll with new content until the user drags the list away.
    @State private var following = true
    @State private var endVisible = true
    /// Bumped to scroll to the newest message (`scrollsToEnd(on:proxy:)`).
    @State private var endRequest = EndScrollRequest()
    @Environment(\.scenePhase) private var scenePhase

    /// The new-chat screen shows in place of messages.
    private var showsEmptyState: Bool {
        store.loaded && store.messages.isEmpty
    }

    private var waiting: Bool {
        // Whenever the chat itself isn't moving: before the first token, and
        // while the assistant thinks or uses tools (use-working.ts).
        guard store.busy, let last = store.messages.last else { return store.busy }
        return last.isUser || last.isWorkingUnseen
    }

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                // The new-chat screen is a scroll view of its own, never a row
                // of the message list: kept in the list, the screen-tall view
                // giving way to one short message left the list scrolled past
                // its content, blank until pulled down.
                if showsEmptyState {
                    emptyState
                } else {
                    messageList(proxy)
                }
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
                .background {
                    // The chat fades out above the composer and stops at
                    // it, instead of showing through around and under it.
                    // The empty state keeps its glow, so nothing there.
                    if !showsEmptyState {
                        VStack(spacing: 0) {
                            LinearGradient(
                                colors: [
                                    Color(.systemBackground).opacity(0),
                                    Color(.systemBackground)
                                ],
                                startPoint: .top, endPoint: .bottom
                            )
                            .frame(height: Space.xl)
                            Color(.systemBackground)
                        }
                        .padding(.top, -Space.xl)
                        .ignoresSafeArea(edges: .bottom)
                    }
                }
            }
            .overlay(alignment: .top) {
                if let notice = store.notice {
                    NoticeBanner(notice: notice) { store.notice = nil } onTap: {
                        store.notice = nil
                        if let id = notice.emailID {
                            openInbox(at: id)
                        } else if let path = notice.path {
                            // The same way in as tapping the system alert.
                            Push.open(path: path)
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
                onTasks: {
                    showHistory = false
                    showTasks = true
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
        .sheet(isPresented: $showActivity) {
            ActivityView(store: store)
        }
        .sheet(isPresented: $showTasks) {
            TasksView(store: store) { input = $0 }
        }
        .sheet(isPresented: $showSettings) {
            SettingsView(user: user, auth: auth)
        }
        .task {
            DevLog.info("app", "Chat shown", [
                "ms": String(Int(Date().timeIntervalSince(DevLog.launchedAt) * 1000)),
                "messages": String(store.messages.count)
            ])
            if let chat = store.chatID {
                input = DraftStore.load(userID: user.id, chatID: chat)
            }
            store.onConnectionLost = { Task { await auth.validate() } }
            store.start()
            Reminders.registerIfAllowed()
            takePendingEmail()
            takePendingChat()
            await store.sendShared()
        }
        .task(id: store.chatID) {
            recent = await store.loadRecentChat()
        }
        .onReceive(NotificationCenter.default.publisher(for: Push.openEmail)) { _ in
            takePendingEmail()
        }
        .onReceive(NotificationCenter.default.publisher(for: Push.openChat)) { _ in
            takePendingChat()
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
            switch scenePhase {
            case .active:
                store.resume()
                Task { await store.sendShared() }
            case .background:
                store.suspend()
            default:
                break
            }
        }
        // The share extension opens the app this way (SharedInbox).
        .onOpenURL { url in
            if SharedInbox.isOpenURL(url) {
                tab = .chat
                Task { await store.sendShared() }
            }
        }
    }

    /// The new-chat screen with its glow, behind the composer too.
    private var emptyState: some View {
        ScrollView {
            EmptyStateView(
                user: user,
                name: store.settings?.assistantName ?? "Cot",
                avatar: store.settings?.assistantAvatar ?? "",
                recent: recent,
                topic: store.mainChatID != nil && store.chatID != store.mainChatID,
                onSuggestion: send,
                onContinue: { store.openChat($0) }
            )
            .padding(.horizontal, Space.page)
            .padding(.vertical, Space.md)
        }
        .scrollDismissesKeyboard(.interactively)
        .background { HomeGlow().ignoresSafeArea() }
    }

    private var shownRows: [ChatRow] {
        let rows = Array(ChatRow.rows(store.messages).dropFirst(store.hiddenCount))
        // Only the typing dots until the reply has something for the chat.
        if store.busy, let last = rows.last?.message, !last.isUser, last.chatItems(settled: false).isEmpty {
            return Array(rows.dropLast())
        }
        return rows
    }

    /// The messages, following the newest while `following`.
    private func messageList(_ proxy: ScrollViewProxy) -> some View {
        ScrollView {
            // Not lazy, like the web's list: a LazyVStack guesses the height
            // of rows it hasn't drawn, and every scroll to the end (a send,
            // the typing dots, a reply starting) landed by that guess, past
            // the content in a long chat, blank until the rows were measured.
            VStack(alignment: .leading, spacing: Space.turn) {
                if store.hiddenCount > 0 {
                    earlierButton(proxy)
                }
                ForEach(shownRows, id: \.message.id) { row in
                    VStack(alignment: .leading, spacing: Space.lg) {
                        if let sent = row.message.createdAt, let before = row.previous,
                           sent.timeIntervalSince(before) >= 15 * 60
                        {
                            TimeDivider(date: sent)
                        }
                        messageRow(row.message, proxy).equatable()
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
                        Text(error).font(.footnote).foregroundStyle(Color.danger)
                    }
                }
                Color.clear.frame(height: 1).id("end")
                    .onAppear {
                        endVisible = true
                        following = true
                    }
                    .onDisappear { endVisible = false }
            }
            .padding(.horizontal, Space.page)
            .padding(.vertical, Space.md)
            // Artifact cards step through other versions in the chat.
            .environment(\.artifactHistory, Artifact.history(in: store.messages))
        }
        .scrollDismissesKeyboard(.interactively)
        // A chat not shown before has nothing cached: spin until the
        // server sends it rather than show a blank screen.
        .overlay {
            if !store.loaded, store.messages.isEmpty {
                ProgressView().controlSize(.large)
            }
        }
        // Opens at the newest message and, from iOS 18, keeps the bottom in
        // place as messages arrive and the reply grows.
        .chatScrollAnchors(following: following)
        .scrollsToEnd(on: endRequest, proxy: proxy)
        .onAppear {
            if !ScrollFollow.automatic {
                scrollToEnd()
            }
        }
        // Dragging toward older messages takes over from auto-scroll,
        // including mid-stream; it resumes once the end is back in view. A
        // sideways pull (reply, the drawer) that drifts down isn't one.
        .simultaneousGesture(
            DragGesture(minimumDistance: 8)
                .onChanged {
                    if $0.translation.height > abs($0.translation.width) {
                        following = false
                    }
                }
                .onEnded { _ in
                    if endVisible {
                        following = true
                    }
                }
        )
        // A new message (one sent, a reply starting) and the typing dots
        // always scroll to the bottom edge while following: `endVisible`
        // still describes the frame before the new rows were laid out.
        // A growing reply is left to the anchor from iOS 18; before it,
        // nothing keeps the bottom, so every change scrolls.
        .onChange(of: store.messages.count) { followNewRow() }
        .onChange(of: waiting) { followNewRow() }
        .onChange(of: store.messages) {
            if !ScrollFollow.automatic {
                followNewContent()
            }
        }
        .jumpsToMessage($jumpTo, in: store.messages, proxy: proxy, following: $following, reveal: store.reveal)
        // The find bar's current match comes into view.
        .onChange(of: foundID) {
            if let foundID {
                show(foundID, proxy)
            }
        }
        // The animation is scoped to the button: on the scroll view it
        // also animated the rows whenever the end marker came and went.
        .overlay(alignment: .bottom) {
            ZStack {
                if !following, !endVisible {
                    Button {
                        following = true
                        scrollToEnd(animated: true)
                    } label: {
                        Image(systemName: "arrow.down")
                            .font(.symbol)
                            .frame(width: 36, height: 36)
                            .background(.regularMaterial, in: Circle())
                            .overlay(Circle().strokeBorder(
                                Color(.systemGray4),
                                lineWidth: 1
                            ))
                            .touchTarget(from: 36)
                    }
                    .buttonStyle(.plain)
                    .padding(.bottom, Space.sm)
                    .transition(Motion.enter(.scale))
                    .accessibilityLabel("Scroll to latest")
                }
            }
            .animation(.default, value: following || endVisible)
        }
        // A fresh scroll view for each chat: kept, the offset of the last
        // chat's longer content outlived it and opened the new one scrolled
        // off the top. Everything above is rebuilt with it.
        .id(store.chatID)
    }

    @ToolbarContentBuilder
    private var toolbar: some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            HStack(spacing: Space.sm) {
                Button("History", systemImage: "clock") { showHistory = true }
                    .labelStyle(.iconOnly)
                    .keyboardShortcut("k", modifiers: .command)
                // The way back from any other chat (topbar.tsx `onMain`).
                if let main = store.mainChatID, store.chatID != main {
                    Button("Main chat", systemImage: "house") { store.openChat(main) }
                        .labelStyle(.iconOnly)
                }
                // What it did behind the replies (topbar.tsx `onActivity`).
                Button { showActivity = true } label: {
                    AssistantAvatar(avatar: store.settings?.assistantAvatar ?? "", busy: store.busy)
                        .overlay(alignment: .bottomTrailing) {
                            Circle()
                                .fill(store.connected ? Color.ok : Color.warn)
                                .frame(width: 8, height: 8)
                        }
                }
                .buttonStyle(.plain)
                .accessibilityLabel("\(store.settings?.assistantName ?? "Cot")'s activity, \(store.statusText)")
                // The linked browser, shown only while the extension is
                // connected; topbar.tsx's `browser-linked` on the web.
                if let browser = store.browser, browser.connected {
                    Image(systemName: "desktopcomputer")
                        .font(.caption)
                        .foregroundStyle(Color.ok)
                        .accessibilityLabel("Browser linked: \(browser.name ?? "Chrome")")
                }
            }
        }
        ToolbarItem(placement: .principal) {
            MainTabs(tab: $tab, unseen: store.feed?.unseen ?? 0)
        }
        ToolbarItemGroup(placement: .topBarTrailing) {
            InboxButton(unread: store.unreadEmails) { openInbox(at: nil) }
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
        tab = .chat
        // Reopen so the sheet starts on this email even if it was showing.
        showInbox = false
        Task { @MainActor in
            openInbox(at: id)
        }
    }

    /// A chat message a tapped alert asked for (see `Push.open`), shown
    /// over whatever sheet was open.
    private func takePendingChat() {
        guard let target = Push.pendingChat else { return }
        Push.pendingChat = nil
        tab = .chat
        showInbox = false
        showTasks = false
        showHistory = false
        showSettings = false
        showActivity = false
        jumpTo = target.messageID
        store.openChat(target.chatID)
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
            // Only the waiting reply's question; an older one was passed by.
            onAnswer: isLast && idle ? { id, output in
                following = true
                store.answer(question: id, output: output)
            } : nil,
            // Replying to the message already quoted takes the quote back.
            onReply: { replyTo = replyTo?.id == $0.id ? nil : $0 },
            onShowMessage: { id in
                show(id, proxy)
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

    /// Brings back older messages, keeping the ones on screen in place.
    private func earlierButton(_ proxy: ScrollViewProxy) -> some View {
        Button("Show earlier messages") {
            let top = store.messages[store.hiddenCount].id
            following = false
            store.showEarlier()
            // A run-loop turn later, once the new rows are laid out.
            DispatchQueue.main.async {
                proxy.scrollTo(top, anchor: .top)
            }
        }
        .font(.footnote.weight(.medium))
        .frame(maxWidth: .infinity)
    }

    /// Scrolls to a message, which may be one left out at the top.
    private func show(_ id: String, _ proxy: ScrollViewProxy) {
        following = false
        store.reveal(id)
        DispatchQueue.main.async {
            withAnimation(Motion.moving(.default)) { proxy.scrollTo(id, anchor: .center) }
        }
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

    private func followNewRow() {
        if following {
            scrollToEnd()
        }
    }

    private func followNewContent() {
        if following, !endVisible || !ScrollFollow.automatic {
            scrollToEnd()
        }
    }

    private func scrollToEnd(animated: Bool = false) {
        endRequest = EndScrollRequest(count: endRequest.count + 1, animated: animated)
    }
}
