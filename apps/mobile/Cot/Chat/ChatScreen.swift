import SwiftUI

/// Makes the chat's store, once. As `ChatView`'s own initial state it was
/// made again, and the cached chat read and parsed on the main thread, each
/// time the root view redrew, such as on every return to the app.
struct ChatScreen: View {
    let user: User
    let auth: AuthModel

    @State private var store: ChatStore?

    var body: some View {
        if let store {
            ChatView(user: user, auth: auth, store: store)
        } else {
            Color(.systemBackground).ignoresSafeArea().onAppear {
                store = ChatStore(userID: user.id, token: { auth.token })
            }
        }
    }
}
