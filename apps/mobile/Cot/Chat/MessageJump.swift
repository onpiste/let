import SwiftUI

extension View {
    /// Scrolls to the message `target` names once it is among `messages`,
    /// then clears it: what a tapped alert opened (`Push.pendingChat`), such
    /// as a task's result. Mirrors `useMessageJump` in @cot/chat.
    func jumpsToMessage(
        _ target: Binding<String?>,
        in messages: [ChatMessage],
        proxy: ScrollViewProxy,
        following: Binding<Bool>,
        reveal: @escaping (String) -> Void
    ) -> some View {
        modifier(MessageJump(
            target: target, messages: messages, proxy: proxy,
            following: following, reveal: reveal
        ))
    }
}

private struct MessageJump: ViewModifier {
    @Binding var target: String?
    let messages: [ChatMessage]
    let proxy: ScrollViewProxy
    @Binding var following: Bool
    /// Brings a message left out at the top into the list.
    let reveal: (String) -> Void

    func body(content: Content) -> some View {
        content
            .onAppear(perform: jump)
            .onChange(of: target) { jump() }
            .onChange(of: messages) { jump() }
    }

    private func jump() {
        guard let id = target, messages.contains(where: { $0.id == id }) else { return }
        target = nil
        following = false
        reveal(id)
        // A run-loop turn later: a chat just shown first settles at its end.
        DispatchQueue.main.async {
            withAnimation(Motion.moving(.default)) { proxy.scrollTo(id, anchor: .top) }
        }
    }
}
