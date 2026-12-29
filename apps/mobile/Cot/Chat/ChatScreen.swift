import SwiftUI

/// The main tabs: Chat, Feed, Mail and Tasks. Makes the chat's store, once. As `ChatView`'s own initial state it was
/// made again, and the cached chat read and parsed on the main thread, each
/// time the root view redrew, such as on every return to the app.
struct ChatScreen: View {
    let user: User
    let auth: AuthModel

    @State private var store: ChatStore?
    @State private var tab = MainTab.chat
    /// Text for the message box, from the Tasks tab's Edit button.
    @State private var draft: String?

    var body: some View {
        if let store {
            // The other tabs lie over the chat instead of replacing it: the
            // chat disconnects when it leaves the screen.
            ZStack {
                ChatView(user: user, auth: auth, store: store, tab: $tab, draft: $draft)
                    .accessibilityHidden(tab != .chat)
                if tab != .chat {
                    VStack(spacing: 0) {
                        page(store)
                        Divider()
                        MainTabs(
                            tab: $tab, unseen: store.feed?.unseen ?? 0,
                            unread: store.unreadEmails
                        )
                    }
                    .background(Color(.systemBackground).ignoresSafeArea())
                }
            }
        } else {
            Color(.systemBackground).ignoresSafeArea().onAppear {
                store = ChatStore(userID: user.id, token: { auth.token })
            }
        }
    }

    @ViewBuilder
    private func page(_ store: ChatStore) -> some View {
        switch tab {
        case .chat:
            EmptyView()
        case .feed:
            FeedView(store: store) { tab = .chat }
        case .mail:
            InboxView(store: store, openID: nil, isTab: true) { tab = .chat }
        case .tasks:
            TasksView(store: store, isTab: true) {
                draft = $0
                tab = .chat
            }
        }
    }
}
