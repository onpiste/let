import SwiftUI

/// The two tabs, Chat and Feed. Makes the chat's store, once. As `ChatView`'s own initial state it was
/// made again, and the cached chat read and parsed on the main thread, each
/// time the root view redrew, such as on every return to the app.
struct ChatScreen: View {
    let user: User
    let auth: AuthModel

    @State private var store: ChatStore?
    @State private var tab = MainTab.chat

    var body: some View {
        if let store {
            // The feed lies over the chat instead of replacing it: the chat
            // disconnects when it leaves the screen.
            ZStack {
                ChatView(user: user, auth: auth, store: store, tab: $tab)
                    .accessibilityHidden(tab == .feed)
                if tab == .feed {
                    FeedView(store: store, tab: $tab)
                }
            }
        } else {
            Color(.systemBackground).ignoresSafeArea().onAppear {
                store = ChatStore(userID: user.id, token: { auth.token })
            }
        }
    }
}
