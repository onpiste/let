import SwiftUI

/// What the feed follows: topics to add and remove, a few the assistant
/// suggests, other sources, and guidance in the user's own words. Mirrors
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
                ChipFlow {
                    ForEach(topics, id: \.self) { name in
                        FollowedChip(name: name, action: "Unfollow") {
                            save(topics: topics.filter { $0 != name })
                        }
                    }
                }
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
            FeedSourcesView(store: store)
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
