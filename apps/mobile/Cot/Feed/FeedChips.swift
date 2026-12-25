import SwiftUI

extension View {
    /// `.feed-chip` in feed.css.
    func chip() -> some View {
        font(.subheadline)
            .lineLimit(1)
            .padding(.horizontal, Space.md)
            .padding(.vertical, Space.xs)
    }
}

/// Something followed, with a cross to take it out.
struct FollowedChip: View {
    let name: String
    /// What the cross does, for VoiceOver.
    let action: String
    let onRemove: () -> Void

    var body: some View {
        HStack(spacing: Space.sm) {
            Text(name)
            Button("\(action) \(name)", systemImage: "xmark", action: onRemove)
                .labelStyle(.iconOnly)
                .font(.caption)
                .foregroundStyle(.secondary)
                .buttonStyle(.plain)
        }
        .chip()
        .background(Color(.systemGray5), in: Capsule())
    }
}

/// Chips side by side, wrapping onto new lines.
struct ChipFlow: Layout {
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache _: inout ()) -> CGSize {
        arrange(subviews, width: proposal.width ?? .infinity).size
    }

    func placeSubviews(
        in bounds: CGRect, proposal _: ProposedViewSize, subviews: Subviews, cache _: inout ()
    ) {
        let frames = arrange(subviews, width: bounds.width).frames
        for (subview, frame) in zip(subviews, frames) {
            subview.place(
                at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY),
                proposal: ProposedViewSize(frame.size)
            )
        }
    }

    private func arrange(_ subviews: Subviews, width: CGFloat) -> (size: CGSize, frames: [CGRect]) {
        var frames: [CGRect] = []
        var origin = CGPoint.zero
        var lineHeight: CGFloat = 0
        var widest: CGFloat = 0
        for subview in subviews {
            let ideal = subview.sizeThatFits(.unspecified)
            let size = CGSize(width: min(ideal.width, width), height: ideal.height)
            if origin.x > 0, origin.x + size.width > width {
                origin = CGPoint(x: 0, y: origin.y + lineHeight + Space.sm)
                lineHeight = 0
            }
            frames.append(CGRect(origin: origin, size: size))
            widest = max(widest, origin.x + size.width)
            origin.x += size.width + Space.sm
            lineHeight = max(lineHeight, size.height)
        }
        return (CGSize(width: widest, height: origin.y + lineHeight), frames)
    }
}
