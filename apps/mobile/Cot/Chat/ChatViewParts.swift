import SwiftUI

// Small pieces of the chat screen (ChatView.swift).

/// When the next message was sent, after a long gap in the conversation.
/// A message and the time of the one before it, worked out together. A lazy
/// row is built later than the list, so looking the neighbour up by index
/// then could run past the end of a list that has since shrunk (switching or
/// clearing chats, or the server sending a shorter one) and crash.
struct ChatRow {
    let message: ChatMessage
    let previous: Date?

    static func rows(_ messages: [ChatMessage]) -> [ChatRow] {
        zip(messages, [nil] + messages.map(\.createdAt)).map {
            ChatRow(message: $0, previous: $1)
        }
    }
}

struct TimeDivider: View {
    let date: Date

    private var text: String {
        let calendar = Calendar.current
        if calendar.isDateInToday(date) {
            return date.formatted(.dateTime.hour().minute())
        }
        if calendar.isDate(date, equalTo: .now, toGranularity: .year) {
            return date.formatted(.dateTime.month().day().hour().minute())
        }
        return date.formatted(.dateTime.year().month().day().hour().minute())
    }

    var body: some View {
        Text(text)
            .font(.caption)
            .foregroundStyle(.secondary)
            .frame(maxWidth: .infinity)
    }
}

/// Three dots while waiting for the assistant's first token.
struct TypingDots: View {
    var body: some View {
        HStack(spacing: 5) {
            ForEach(0 ..< 3, id: \.self) { index in
                Circle()
                    .fill(.secondary)
                    .frame(width: 7, height: 7)
                    .phaseAnimator([0.3, 1.0]) { view, opacity in
                        view.opacity(opacity)
                    } animation: { _ in
                        .easeInOut(duration: 0.5).delay(Double(index) * 0.15)
                    }
            }
        }
        .padding(.vertical, 6)
    }
}

/// A reminder or new-mail notice, dismissed after a few seconds; a tap opens
/// what it is about (an email) or dismisses it. Mirrors notice-toast.tsx.
struct NoticeBanner: View {
    let notice: ChatStore.Notice
    let onDismiss: () -> Void
    let onTap: () -> Void

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Text(notice.icon)
            VStack(alignment: .leading, spacing: 2) {
                Text(notice.title).font(.subheadline.weight(.semibold))
                Text(notice.text).font(.footnote).foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
        }
        .padding(12)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .padding(.horizontal, 16)
        .padding(.top, 4)
        .transition(.move(edge: .top).combined(with: .opacity))
        .onTapGesture(perform: onTap)
        .task(id: notice.id) {
            try? await Task.sleep(for: .seconds(6))
            onDismiss()
        }
    }
}

/// Staying at the newest message while a reply grows. From iOS 18 the scroll
/// view keeps its bottom edge in place as the content grows; a `scrollTo` on
/// every chunk made the list bounce up and down while streaming.
enum ScrollFollow {
    static var automatic: Bool {
        if #available(iOS 18.0, *) {
            return true
        }
        return false
    }
}

extension View {
    /// Reports whether this view is within the scroll view's visible
    /// height, `viewport`; only a change calls `action`, not every scroll.
    func onScrollVisibility(viewport: CGFloat, _ action: @escaping (Bool) -> Void) -> some View {
        onGeometryChange(for: Bool.self) { geometry in
            let frame = geometry.frame(in: .scrollView)
            return frame.maxY >= 0 && frame.minY <= viewport
        } action: { visible in
            action(visible)
        }
    }

    /// Opens at the newest message and, from iOS 18, pins the bottom while
    /// `following`; reading older messages, the reply growing below leaves
    /// the view where it is.
    @ViewBuilder
    func chatScrollAnchors(following: Bool) -> some View {
        if #available(iOS 18.0, *) {
            defaultScrollAnchor(.bottom, for: .initialOffset)
                .defaultScrollAnchor(following ? .bottom : nil, for: .sizeChanges)
        } else {
            defaultScrollAnchor(.bottom)
        }
    }
}

/// A reply that failed, where the reply would have been: why, Retry and
/// dismiss. Mirrors `reply-error.tsx`.
struct ReplyErrorView: View {
    let text: String
    let onRetry: () -> Void
    let onDismiss: () -> Void

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            (Text("The reply failed. ").bold() + Text(text))
                .font(.footnote)
                .frame(maxWidth: .infinity, alignment: .leading)
            Button(action: onRetry) {
                Label("Retry", systemImage: "arrow.counterclockwise")
                    .font(.footnote.weight(.medium))
            }
            .buttonStyle(.bordered)
            .controlSize(.small)
            Button(action: onDismiss) {
                Image(systemName: "xmark").font(.footnote)
            }
            .buttonStyle(.plain)
            .foregroundStyle(.secondary)
            .accessibilityLabel("Dismiss")
        }
        .padding(12)
        .background(Color.red.opacity(0.08), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .strokeBorder(Color.red.opacity(0.3), lineWidth: 1)
        )
    }
}
