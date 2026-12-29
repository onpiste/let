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
            .foregroundStyle(Color.muted)
            .frame(maxWidth: .infinity)
    }
}

extension View {
    /// Keeps `shown` true while the on-screen keyboard is up.
    func tracksKeyboard(_ shown: Binding<Bool>) -> some View {
        onReceive(
            NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)
        ) { _ in
            withAnimation(Motion.moving(.snappy)) { shown.wrappedValue = true }
        }
        .onReceive(
            NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)
        ) { _ in
            withAnimation(Motion.moving(.snappy)) { shown.wrappedValue = false }
        }
    }
}

/// Three dots while waiting for the assistant's first token.
struct TypingDots: View {
    var body: some View {
        HStack(spacing: Space.xs) {
            ForEach(0 ..< 3, id: \.self) { index in
                Circle()
                    .fill(Color.muted)
                    .frame(width: 7, height: 7)
                    .phaseAnimator([0.3, 1.0]) { view, opacity in
                        view.opacity(opacity)
                    } animation: { _ in
                        .easeInOut(duration: 0.5).delay(Double(index) * 0.15)
                    }
            }
        }
        .padding(.vertical, Space.sm)
    }
}

/// A reminder or new-mail notice, dismissed after a few seconds; a tap opens
/// what it is about (an email) or dismisses it. Mirrors notice-toast.tsx.
struct NoticeBanner: View {
    let notice: ChatStore.Notice
    let onDismiss: () -> Void
    let onTap: () -> Void

    var body: some View {
        HStack(alignment: .top, spacing: Space.md) {
            Image(systemName: notice.kind.symbol)
                .font(.subheadline)
                .foregroundStyle(notice.kind == .warning ? Color.warn : Color.muted)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: Space.xxs) {
                Text(notice.title).font(.subheadline.weight(.semibold))
                Text(notice.text).font(.footnote).foregroundStyle(Color.muted)
            }
            Spacer(minLength: 0)
        }
        .padding(Space.md)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: Radius.lg, style: .continuous))
        .padding(.horizontal, Space.page)
        .padding(.top, Space.xs)
        .transition(Motion.enter(.move(edge: .top)))
        .onTapGesture(perform: onTap)
        .task(id: notice.id) {
            try? await Task.sleep(for: .seconds(6))
            onDismiss()
        }
    }
}

/// Staying at the newest message while a reply grows. From iOS 18 the scroll
/// view keeps its bottom edge in place as the content grows, measuring the
/// lazy rows itself; a `scrollTo` on every chunk instead jumped by the rows'
/// estimated heights, so the list bounced up and down while streaming.
enum ScrollFollow {
    static var automatic: Bool {
        if #available(iOS 18.0, *) {
            return true
        }
        return false
    }
}

extension View {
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

/// A request to scroll the chat to its newest message; a new value asks again.
struct EndScrollRequest: Equatable {
    var count = 0
    var animated = false
}

extension View {
    /// Scrolls to the end on each new `request`. From iOS 18 to the scroll
    /// view's bottom edge, which SwiftUI clamps to the content it has laid
    /// out; `scrollTo("end")` instead aimed at a lazy row by its estimated
    /// place, and on a short list (a chat's first message) ran past the
    /// content and left the screen blank. Before iOS 18 there is no edge
    /// to scroll to, so the marker it is, a run-loop turn later so the rows
    /// are laid out first.
    @ViewBuilder
    func scrollsToEnd(on request: EndScrollRequest, proxy: ScrollViewProxy) -> some View {
        if #available(iOS 18.0, *) {
            modifier(EdgeScroll(request: request))
        } else {
            onChange(of: request) {
                DispatchQueue.main.async {
                    if request.animated {
                        withAnimation(Motion.moving(.quick)) {
                            proxy.scrollTo("end", anchor: .bottom)
                        }
                    } else {
                        proxy.scrollTo("end", anchor: .bottom)
                    }
                }
            }
        }
    }
}

@available(iOS 18.0, *)
private struct EdgeScroll: ViewModifier {
    let request: EndScrollRequest
    @State private var position = ScrollPosition(edge: .bottom)

    func body(content: Content) -> some View {
        content
            .scrollPosition($position)
            .onChange(of: request) {
                if request.animated {
                    withAnimation(Motion.moving(.quick)) { position.scrollTo(edge: .bottom) }
                } else {
                    position.scrollTo(edge: .bottom)
                }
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
        HStack(alignment: .firstTextBaseline, spacing: Space.md) {
            (Text("The reply failed. ").bold() + Text(text))
                .font(.footnote)
                .frame(maxWidth: .infinity, alignment: .leading)
            Button(action: onRetry) {
                Label("Retry", systemImage: "arrow.counterclockwise")
            }
            .buttonStyle(.pill(.secondary, .small))
            Button(action: onDismiss) {
                Image(systemName: "xmark").font(.footnote).touchTarget(from: 20)
            }
            .buttonStyle(.plain)
            .foregroundStyle(Color.muted)
            .accessibilityLabel("Dismiss")
        }
        .padding(Space.md)
        .background(Color.danger.opacity(0.08), in: RoundedRectangle(cornerRadius: Radius.md, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: Radius.md, style: .continuous)
                .strokeBorder(Color.danger.opacity(0.3), lineWidth: 1)
        )
    }
}
