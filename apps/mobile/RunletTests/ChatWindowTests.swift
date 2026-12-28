@testable import Runlet
import XCTest

@MainActor
final class ChatWindowTests: XCTestCase {
    private func store(messages count: Int) -> ChatStore {
        let store = ChatStore(token: { nil })
        send(count, to: store)
        return store
    }

    private func send(_ count: Int, to store: ChatStore) {
        let messages = (0 ..< count).map {
            ChatMessage(id: "m\($0)", role: "user", parts: []).json
        }
        store.handle(.object([
            "type": .string("cf_agent_chat_messages"), "messages": .array(messages)
        ]))
    }

    func testALongChatOpensOnItsNewestMessages() {
        let store = store(messages: 50)
        XCTAssertEqual(store.hiddenCount, 50 - ChatStore.window)
        store.showEarlier()
        XCTAssertEqual(store.hiddenCount, 50 - 2 * ChatStore.window)
        store.showEarlier()
        XCTAssertEqual(store.hiddenCount, 0)
    }

    func testAShortChatShowsWhole() {
        XCTAssertEqual(store(messages: 3).hiddenCount, 0)
    }

    /// The rows already shown stay as the chat grows, so nothing jumps.
    func testNewMessagesDontHideShownOnes() {
        let store = store(messages: 50)
        let hidden = store.hiddenCount
        send(52, to: store)
        XCTAssertEqual(store.hiddenCount, hidden)
    }

    func testAShorterChatStillFillsTheWindow() {
        let store = store(messages: 50)
        send(25, to: store)
        XCTAssertEqual(store.hiddenCount, 25 - ChatStore.window)
    }

    func testRevealShowsAnOlderMessage() {
        let store = store(messages: 50)
        store.reveal("m45")
        XCTAssertEqual(store.hiddenCount, 50 - ChatStore.window)
        store.reveal("m5")
        XCTAssertEqual(store.hiddenCount, 5)
    }
}
