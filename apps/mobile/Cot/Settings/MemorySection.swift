import SwiftUI

/// What the assistant remembers about the user: read, edit (tap), forget
/// (swipe) or add a fact by hand. Mirrors memory-settings.tsx.
struct MemorySection: View {
    let model: SettingsModel
    /// The memory being edited; nil while adding a new one.
    @State private var editing: Int?
    @State private var text = ""

    var body: some View {
        Section {
            if model.memories.isEmpty {
                Text("Nothing remembered yet.").foregroundStyle(.secondary)
            }
            ForEach(model.memories) { memory in
                VStack(alignment: .leading, spacing: 2) {
                    Text(memory.content)
                    if let date = memory.date {
                        Text(date, style: .date).font(.footnote).foregroundStyle(.secondary)
                    }
                }
                .contentShape(Rectangle())
                .onTapGesture {
                    editing = memory.id
                    text = memory.content
                }
                .swipeActions {
                    Button("Forget", role: .destructive) {
                        Task { await model.deleteMemory(memory.id) }
                    }
                }
            }
            // MEMORY_LENGTH in memory.ts.
            TextField("Something to remember, e.g. “I'm vegetarian”", text: $text, axis: .vertical)
                .lineLimit(1 ... 4)
                .onChange(of: text) {
                    if text.count > 500 { text = String(text.prefix(500)) }
                }
            HStack {
                Button(editing == nil ? "Remember" : "Save change") {
                    Task {
                        if await model.saveMemory(id: editing, content: text) {
                            editing = nil
                            text = ""
                        }
                    }
                }
                .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || model.busy)
                if editing != nil {
                    Spacer()
                    Button("Cancel") {
                        editing = nil
                        text = ""
                    }
                    .foregroundStyle(.secondary)
                }
            }
            .buttonStyle(.borderless)
        } header: {
            Text("Memory")
        } footer: {
            Text(
                "Facts the assistant keeps about you across chats. It adds them as you talk; tap one to correct it, swipe to forget it."
            )
        }
    }
}
