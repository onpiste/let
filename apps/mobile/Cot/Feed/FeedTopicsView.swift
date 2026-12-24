import SwiftUI

/// What the feed follows: topics to add and remove, a few the assistant
/// suggests, and guidance in the user's own words. Mirrors
/// `feed-topics.tsx`.
struct FeedTopicsView: View {
    let store: ChatStore

    @State private var topic = ""
    @State private var guidance = ""
    @State private var suggested: [String] = []
    @State private var error: String?
    @FocusState private var editingGuidance: Bool

    private var topics: [String] {
        store.feed?.topics ?? []
    }

    private var full: Bool {
        topics.count >= FeedStatus.maxTopics
    }

    private var trimmed: String {
        topic.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Space.md) {
            Text("What do you want to follow?").font(.headline)
            Text(
                "Cot looks for news on these topics in quiet moments, a few times a day, and picks what suits you."
            )
            .font(.subheadline)
            .foregroundStyle(.secondary)
            if let error {
                Text(error).font(.footnote).foregroundStyle(.red)
            }
            if !topics.isEmpty {
                ChipFlow { ForEach(topics, id: \.self, content: followed) }
            }
            HStack(spacing: Space.sm) {
                TextField(
                    full ? "\(FeedStatus.maxTopics) topics is the most"
                        : "AI models, Formula 1, your city…",
                    text: $topic
                )
                .textFieldStyle(.roundedBorder)
                .submitLabel(.done)
                .onSubmit(add)
                .disabled(full)
                Button("Follow", action: add)
                    .buttonStyle(.borderedProminent)
                    .buttonBorderShape(.capsule)
                    .disabled(full || trimmed.isEmpty)
            }
            let offers = suggested.filter { !topics.contains($0) }
            if !offers.isEmpty, !full {
                Text("Suggested for you").font(.subheadline.weight(.semibold))
                ChipFlow { ForEach(offers, id: \.self, content: offer) }
            }
            Text("Guidance (optional)").font(.subheadline.weight(.medium))
            TextField(
                "More product launches and research, no gossip or stock prices",
                text: $guidance, axis: .vertical
            )
            .lineLimit(2 ... 6)
            .textFieldStyle(.roundedBorder)
            .focused($editingGuidance)
        }
        .feedCard()
        .onAppear { guidance = store.feed?.guidance ?? "" }
        .onChange(of: editingGuidance) {
            if !editingGuidance {
                saveGuidance()
            }
        }
        // Closing the sheet from the keyboard doesn't end editing first.
        .onDisappear(perform: saveGuidance)
        .task {
            // A nicety: without it the user types their topics.
            suggested = await (try? store.suggestFeedTopics()) ?? []
        }
    }

    private func followed(_ name: String) -> some View {
        HStack(spacing: Space.sm) {
            Text(name)
            Button("Unfollow \(name)", systemImage: "xmark") {
                save(topics: topics.filter { $0 != name })
            }
            .labelStyle(.iconOnly)
            .font(.caption)
            .foregroundStyle(.secondary)
            .buttonStyle(.plain)
        }
        .chip()
        .background(Color(.systemGray5), in: Capsule())
    }

    private func offer(_ name: String) -> some View {
        Button { save(topics: topics + [name]) } label: {
            Label(name, systemImage: "plus")
                .chip()
                .overlay(Capsule().strokeBorder(Color(.systemGray4), lineWidth: 1))
        }
        .buttonStyle(.plain)
    }

    private func add() {
        guard !trimmed.isEmpty, !full else { return }
        save(topics: topics + [String(trimmed.prefix(FeedStatus.maxTopicLength))])
        topic = ""
    }

    private func saveGuidance() {
        let text = String(
            guidance.trimmingCharacters(in: .whitespacesAndNewlines)
                .prefix(FeedStatus.maxGuidanceLength)
        )
        guard let saved = store.feed?.guidance, text != saved else { return }
        save(guidance: text)
    }

    private func save(topics: [String]? = nil, guidance: String? = nil) {
        Task {
            do {
                try await store.updateFeed(topics: topics, guidance: guidance)
                error = nil
            } catch {
                self.error = error.localizedDescription
            }
        }
    }
}

private extension View {
    /// `.feed-chip` in feed.css.
    func chip() -> some View {
        font(.subheadline)
            .lineLimit(1)
            .padding(.horizontal, Space.md)
            .padding(.vertical, Space.xs)
    }
}

/// Chips side by side, wrapping onto new lines.
private struct ChipFlow: Layout {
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
