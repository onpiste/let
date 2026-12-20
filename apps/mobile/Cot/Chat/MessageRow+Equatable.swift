import SwiftUI

/// The chat list isn't lazy (ChatView.swift), so every streamed chunk would
/// rebuild every row, links detected and Markdown parsed again. Compared
/// by what they show, rows that haven't changed are skipped
/// (`.equatable()`). The closures aren't compared, only whether each is
/// set: they reach the store and the screen's state, not values of their own.
extension MessageRow: Equatable {
    static func == (lhs: MessageRow, rhs: MessageRow) -> Bool {
        lhs.message == rhs.message
            && lhs.toolLabels == rhs.toolLabels
            && lhs.streaming == rhs.streaming
            && lhs.found == rhs.found
            && lhs.version == rhs.version
            && lhs.editing == rhs.editing
            && (lhs.onAnswer == nil) == (rhs.onAnswer == nil)
            && (lhs.onEdit == nil) == (rhs.onEdit == nil)
            && (lhs.onRegenerate == nil) == (rhs.onRegenerate == nil)
            && (lhs.onContinue == nil) == (rhs.onContinue == nil)
            && (lhs.onVersion == nil) == (rhs.onVersion == nil)
            && lhs.regenerateModels.map(\.id) == rhs.regenerateModels.map(\.id)
            && lhs.regenerateModels.map(\.models) == rhs.regenerateModels.map(\.models)
    }
}
