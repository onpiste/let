import SwiftUI

/// Find in this chat: a field, "2/5", previous and next, close. Return goes
/// to the next match. Mirrors `find-bar.tsx`.
struct FindBarView: View {
    @Binding var find: ChatFind
    let position: Int
    let count: Int
    let onClose: () -> Void
    @FocusState private var focused: Bool

    var body: some View {
        HStack(spacing: Space.md) {
            Image(systemName: "magnifyingglass").foregroundStyle(Color.muted)
            TextField("Find in chat", text: $find.query)
                .focused($focused)
                .submitLabel(.search)
                .onSubmit { find.step(1, count: count) }
                .onChange(of: find.query) { find.fromEnd = 0 }
            if !find.query.isEmpty {
                Text("\(position)/\(count)")
                    .font(.caption)
                    .monospacedDigit()
                    .foregroundStyle(Color.muted)
            }
            // Wide enough apart for 44pt targets that hardly overlap.
            HStack(spacing: Space.xl) {
                Button {
                    find.step(-1, count: count)
                } label: {
                    Image(systemName: "chevron.up").touchTarget(from: 16)
                }
                .disabled(count == 0)
                .accessibilityLabel("Previous match")
                Button {
                    find.step(1, count: count)
                } label: {
                    Image(systemName: "chevron.down").touchTarget(from: 16)
                }
                .disabled(count == 0)
                .accessibilityLabel("Next match")
                Button(action: onClose) {
                    Image(systemName: "xmark").touchTarget(from: 16)
                }
                .accessibilityLabel("Close find")
            }
        }
        .buttonStyle(.plain)
        .padding(.horizontal, Space.md)
        .padding(.vertical, Space.sm)
        .background(.regularMaterial, in: Capsule())
        .padding(.horizontal, Space.page)
        .onAppear { focused = true }
    }
}
