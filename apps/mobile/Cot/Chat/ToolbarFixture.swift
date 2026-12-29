#if DEBUG
    import SwiftUI

    /// The chat page's real top bar and tabs around nothing, for `ToolbarTests` in
    /// `CotUITests`. Shown instead of the app when launched with `argument`;
    /// the line in the middle says what was tapped.
    struct ToolbarFixture: View {
        private static let argument = "-toolbarFixture"

        static var isRequested: Bool {
            ProcessInfo.processInfo.arguments.contains(argument)
        }

        @State private var tab = MainTab.chat
        @State private var tapped = "none"

        var body: some View {
            NavigationStack {
                Text("tapped \(tapped)")
                    .accessibilityIdentifier("status")
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ChatToolbar(
                            assistant: AssistantButton(
                                name: "Cot", avatar: "", status: "Connected",
                                connected: true, busy: false, waiting: 3
                            ) { tapped = "assistant" },
                            onHistory: { tapped = "history" },
                            onNewChat: { tapped = "new" }
                        )
                    }
                    .safeAreaInset(edge: .bottom) {
                        MainTabs(tab: $tab, unseen: 1, unread: 12)
                    }
            }
            // The narrowest iPhone, where the bar has the least room.
            .frame(width: 375)
        }
    }
#endif
