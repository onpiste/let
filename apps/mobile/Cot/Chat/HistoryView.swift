import SwiftUI

/// Conversations in the side drawer: search them, tap to open one, swipe or
/// long-press to pin, rename, archive, export or delete one (several at once
/// in Select), or start a new one. The main chat leads the list, then
/// pinned chats; archived ones wait in the archive at the bottom. A chat
/// whose reply is still running says so; switching away never stops it, and
/// the chat scheduled tasks run in has a calendar icon. Scheduled tasks open from a row above the chats; Settings
/// sits at the foot of the drawer. Mirrors `history-panel.tsx`.
struct HistoryView: View {
    let store: ChatStore
    /// Whether the drawer is showing; the list reloads each time it opens.
    let isOpen: Bool
    let token: () -> String?
    /// Opens a chat; `query` is the search that found it, to find again.
    let onOpen: (String, String?) -> Void
    let onTasks: () -> Void
    let onSettings: () -> Void
    let onClose: () -> Void

    @State private var model: HistoryModel
    @State private var query = ""
    /// The chat whose title is being edited.
    @State private var renaming: ChatSummary?
    @State private var newTitle = ""

    init(
        store: ChatStore, isOpen: Bool, token: @escaping () -> String?,
        onOpen: @escaping (String, String?) -> Void,
        onTasks: @escaping () -> Void,
        onSettings: @escaping () -> Void, onClose: @escaping () -> Void
    ) {
        self.store = store
        self.isOpen = isOpen
        self.token = token
        self.onOpen = onOpen
        self.onTasks = onTasks
        self.onSettings = onSettings
        self.onClose = onClose
        _model = State(initialValue: HistoryModel(store: store))
    }

    private var needle: String {
        query.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Search stays tucked into the header until asked for, like the
    /// Claude app: tap the magnifier or pull the list down past `threshold`.
    @State private var searching = false
    /// How far the list is pulled down past its top, in points.
    @State private var overscroll: CGFloat = 0
    /// Where the iOS 17 marker sits at rest; the pull is measured from it.
    @State private var restY: CGFloat?
    private let threshold: CGFloat = 72
    private static let space = "history-list"

    private var pull: CGFloat {
        searching ? 0 : min(1, max(0, overscroll) / threshold)
    }

    var body: some View {
        VStack(spacing: 0) {
            if let picked = model.picked {
                selectBar(picked)
            } else {
                HistoryHeader(
                    query: $query, searching: $searching, pull: pull,
                    title: model.showingArchive ? "Archive" : "History",
                    onBack: model.showingArchive ? { model.showingArchive = false } : nil,
                    onSelect: model.all.isEmpty ? nil : { model.picked = [] },
                    onClose: onClose
                )
            }
            list
            if let text = model.undoText {
                HStack(spacing: Space.sm) {
                    Text(text)
                    Spacer()
                    Button("Undo", action: model.undo).fontWeight(.semibold)
                }
                .font(.subheadline)
                .padding(.horizontal, Space.page)
                .padding(.vertical, Space.md)
                .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .padding(Space.md)
                .transition(Motion.enter(.move(edge: .bottom)))
            }
            footer
        }
        .animation(.default, value: model.undoText)
        .task(id: Load(isOpen: isOpen, query: needle, archive: model.showingArchive)) {
            guard isOpen else { return }
            await model.load(query: needle)
        }
        .onChange(of: isOpen) {
            if !isOpen {
                query = ""
                searching = false
                model.picked = nil
                model.flush()
            }
        }
        .sheet(item: Binding(
            get: { model.exported.map { ExportedFile(url: $0) } },
            set: { model.exported = $0?.url }
        )) { file in
            ShareSheet(items: [file.url])
        }
    }

    private var list: some View {
        List {
            // iOS 17 has no scroll geometry: a zero-height marker's drop
            // from where it first rested measures the pull instead.
            Color.clear
                .frame(height: 0)
                .listRowInsets(EdgeInsets())
                .listRowSeparator(.hidden)
                .onGeometryChange(for: CGFloat.self) {
                    $0.frame(in: .named(Self.space)).minY
                } action: { y in
                    if #unavailable(iOS 18) {
                        let rest = restY ?? y
                        restY = rest
                        overscroll = y - rest
                    }
                }
                .accessibilityHidden(true)
            if needle.isEmpty, !model.showingArchive, model.picked == nil {
                // `.history-nav` above the chats on the web.
                Button(action: onTasks) {
                    Label("Scheduled tasks", systemImage: "calendar")
                        .font(.subheadline)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .padding(.vertical, Space.sm)
                .listRowSeparator(.hidden)
            }
            if let error = model.error {
                Text(error).font(.footnote).foregroundStyle(Color.danger)
            }
            if model.chats?.isEmpty == true, model.pinned.isEmpty {
                Text(
                    !needle.isEmpty ? "No matching chats."
                        : model.showingArchive ? "Nothing archived." : "No conversations yet."
                )
                .foregroundStyle(.secondary)
            }
            if !needle.isEmpty || model.showingArchive {
                // Search results stay in relevance order, without headers.
                ForEach(model.picked == nil ? model.chats ?? [] : model.all) { chat in
                    row(chat, time: chat.updatedAt.formatted(date: .abbreviated, time: .shortened))
                }
            } else {
                if model.picked == nil, let main = model.pinned.first(where: \.main) {
                    row(main, time: main.updatedAt.formatted(date: .abbreviated, time: .omitted))
                }
                let pins = model.pinned.filter { !$0.main }
                if !pins.isEmpty {
                    Section {
                        ForEach(pins) { chat in
                            row(chat, time: chat.updatedAt.formatted(date: .abbreviated, time: .omitted))
                        }
                    } header: {
                        sectionHeader("Pinned")
                    }
                }
                // Today, Yesterday, …, as on the web (history-panel.tsx).
                ForEach(ChatGroup.runs(model.chats ?? []), id: \.group) { run in
                    Section {
                        ForEach(run.chats) { chat in
                            row(chat, time: run.group.rowTime(chat.updatedAt))
                        }
                    } header: {
                        sectionHeader(run.group.label)
                    }
                }
            }
            // Loads the next page as the end scrolls into view
            // (history-more.tsx on the web).
            if model.next != nil {
                ProgressView()
                    .frame(maxWidth: .infinity)
                    .listRowSeparator(.hidden)
                    .onAppear { Task { await model.more(query: needle) } }
            }
            if needle.isEmpty, !model.showingArchive, model.picked == nil {
                Button {
                    model.showingArchive = true
                } label: {
                    Label("Archived chats", systemImage: "archivebox")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                .listRowSeparator(.hidden)
            }
        }
        .listStyle(.plain)
        .environment(\.defaultMinListRowHeight, 0)
        .coordinateSpace(.named(Self.space))
        .scrollDismissesKeyboard(.immediately)
        .overlay {
            if model.chats == nil, model.error == nil {
                ProgressView()
            }
        }
        .alert(
            "Rename conversation",
            isPresented: Binding(
                get: { renaming != nil },
                set: { if !$0 { renaming = nil } }
            )
        ) {
            TextField("Title", text: $newTitle)
            Button("Cancel", role: .cancel) { renaming = nil }
            Button("Save") {
                if let chat = renaming {
                    renaming = nil
                    Task { await model.rename(chat, to: newTitle) }
                }
            }
        }
        .onOverscroll { overscroll = $0 }
        .onPullReleased {
            if pull >= 1 {
                openSearch()
            }
        }
        .onChange(of: pull >= 1) { _, armed in
            // Without scroll phases (iOS 17) there is no release to wait for.
            if #unavailable(iOS 18) {
                if armed {
                    openSearch()
                }
            }
        }
    }

    /// Settings at the foot of the drawer (`.history-foot` on the web).
    private var footer: some View {
        VStack(spacing: 0) {
            Divider()
            Button {
                onSettings()
            } label: {
                Label("Settings", systemImage: "gearshape")
                    .font(.subheadline)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .padding(.horizontal, Space.page)
            .padding(.vertical, Space.md)
        }
    }

    private func sectionHeader(_ text: String) -> some View {
        Text(text)
            .font(.caption.weight(.semibold))
            .foregroundStyle(.secondary)
    }

    /// The header while selecting (history-select-bar.tsx).
    private func selectBar(_ picked: Set<String>) -> some View {
        let chosen = model.all.filter { picked.contains($0.id) }
        return HStack(spacing: Space.lg) {
            Text(chosen.isEmpty ? "Select chats" : "\(chosen.count) selected").font(.headline)
            Spacer()
            Button(model.showingArchive ? "Unarchive" : "Archive") {
                model.picked = nil
                Task { await model.archive(chosen) }
            }
            .disabled(chosen.isEmpty)
            Button("Delete", role: .destructive) {
                model.picked = nil
                model.remove(chosen)
            }
            .disabled(chosen.isEmpty)
            Button("Done") { model.picked = nil }.fontWeight(.semibold)
        }
        .font(.subheadline)
        .padding(.horizontal, Space.page)
        .padding(.vertical, Space.md)
    }

    private func openSearch() {
        withAnimation(Motion.moving(.spring(response: 0.4, dampingFraction: 0.82))) { searching = true }
    }

    private func row(_ chat: ChatSummary, time: String) -> some View {
        HistoryRowView(
            chat: chat,
            time: time,
            current: chat.id == store.chatID,
            picked: model.picked.map { $0.contains(chat.id) },
            onTap: {
                if model.picked != nil {
                    model.picked?.formSymmetricDifference([chat.id])
                } else {
                    onOpen(chat.id, needle.isEmpty ? nil : needle)
                    onClose()
                }
            },
            onAction: { action in
                switch action {
                case .pin: Task { await model.pin(chat) }
                case .rename:
                    newTitle = chat.title
                    renaming = chat
                case .archive: Task { await model.archive([chat]) }
                case .export: Task { await model.export(chat, token: token()) }
                case .delete: model.remove([chat])
                }
            }
        )
    }

    private struct Load: Equatable {
        let isOpen: Bool
        let query: String
        let archive: Bool
    }
}

/// A file for the share sheet, identified for `.sheet(item:)`; the
/// account export (AccountSection.swift) shares it too.
struct ExportedFile: Identifiable {
    let url: URL
    var id: URL {
        url
    }
}

private extension View {
    /// Reports how far the scroll view is pulled down past its top (iOS 18+),
    /// straight from its content offset so insets can't skew it.
    @ViewBuilder
    func onOverscroll(_ action: @escaping (CGFloat) -> Void) -> some View {
        if #available(iOS 18, *) {
            onScrollGeometryChange(for: CGFloat.self) {
                -($0.contentOffset.y + $0.contentInsets.top)
            } action: { _, new in
                action(new)
            }
        } else {
            self
        }
    }

    /// Runs `action` when the finger lets go of the scroll view (iOS 18+;
    /// earlier versions have no scroll phases, so nothing happens).
    @ViewBuilder
    func onPullReleased(_ action: @escaping () -> Void) -> some View {
        if #available(iOS 18, *) {
            onScrollPhaseChange { old, new in
                if old == .interacting, new != .interacting {
                    action()
                }
            }
        } else {
            self
        }
    }
}
