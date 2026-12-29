#if DEBUG
    import SwiftUI

    /// The chat's swipes with nothing behind them, for `CotUITests`: the real
    /// drawer, history rows and swipe to reply over made-up data, since the
    /// real screen needs an account and a server. Shown instead of the app
    /// when launched with `argument`; the line at the bottom says what the
    /// swipes did.
    struct GestureFixture: View {
        private static let argument = "-gestureFixture"

        static var isRequested: Bool {
            ProcessInfo.processInfo.arguments.contains(argument)
        }

        @State private var isOpen = false
        @State private var reply = "none"
        @State private var action = "none"

        var body: some View {
            VStack(spacing: 0) {
                messages.sideDrawer(isOpen: $isOpen) { drawer }
                Text("drawer \(isOpen ? "open" : "closed"), reply \(reply), action \(action)")
                    .font(.caption)
                    .accessibilityIdentifier("status")
            }
        }

        private var messages: some View {
            VStack(spacing: 0) {
                Button("Open history") { isOpen = true }
                ScrollView {
                    VStack(spacing: Space.lg) {
                        ForEach(0 ..< 30, id: \.self) { index in
                            Text("Message \(index)")
                                .frame(maxWidth: .infinity, minHeight: 60)
                                .background(Color(.secondarySystemBackground))
                                .accessibilityIdentifier("message-\(index)")
                                .swipeToReply { reply = "\(index)" }
                        }
                    }
                }
            }
        }

        private var drawer: some View {
            VStack(spacing: 0) {
                HistoryHeader(
                    query: .constant(""), searching: .constant(false), pull: 0,
                    onClose: { isOpen = false }
                )
                .drawerHandle()
                List(chats) { chat in
                    HistoryRowView(
                        chat: chat, time: "9:41", current: false, picked: nil,
                        onTap: { action = "open" },
                        onAction: { action = "\($0)" }
                    )
                    .accessibilityIdentifier(chat.id)
                }
                .listStyle(.plain)
                Button { action = "settings" } label: {
                    Text("Settings")
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .contentShape(Rectangle())
                }
                .padding(Space.lg)
                .drawerHandle()
            }
        }

        private var chats: [ChatSummary] {
            (0 ..< 20).compactMap { index in
                let json = """
                {"id":"chat-\(index)","title":"Chat \(index)","active":false,
                "updatedAt":"2026-01-01T09:41:00.000Z"}
                """
                return try? JSONDecoder().decode(ChatSummary.self, from: Data(json.utf8))
            }
        }
    }
#endif
