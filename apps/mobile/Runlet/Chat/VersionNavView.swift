import SwiftUI

/// "‹ 2/3 ›" under a message that was edited or regenerated: steps between
/// its versions, each with the conversation that followed it. Mirrors
/// `version-nav.tsx`.
struct VersionNavView: View {
    let version: MessageVersion
    let onStep: (Int) -> Void

    var body: some View {
        HStack(spacing: Space.sm) {
            Button {
                onStep(-1)
            } label: {
                Image(systemName: "chevron.left")
            }
            .disabled(version.index == 0)
            .accessibilityLabel("Previous version")
            Text("\(version.index + 1)/\(version.count)")
                .monospacedDigit()
                .accessibilityLabel("Version \(version.index + 1) of \(version.count)")
            Button {
                onStep(1)
            } label: {
                Image(systemName: "chevron.right")
            }
            .disabled(version.index == version.count - 1)
            .accessibilityLabel("Next version")
        }
        .font(.footnote)
        .foregroundStyle(.secondary)
        .buttonStyle(.plain)
    }
}
