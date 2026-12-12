import Foundation
import Observation

/// The settings page's state. It talks to the Think assistant over its own
/// socket (the settings callables live there whichever harness is chatting),
/// using the `AssistantRpc` methods from @cot/shared.
@MainActor
@Observable
final class SettingsModel {
    private(set) var settings: PublicSettings?
    private(set) var mcp: McpState?
    private(set) var skills: [Skill] = []
    private(set) var memories: [MemoryItem] = []
    private(set) var apps: AppsStatus?
    private(set) var telegram: TelegramStatus?
    private(set) var email: EmailStatus?
    private(set) var connected = false
    var error: String?
    private(set) var busy = false
    /// Apps with a connect/disconnect in flight; only their rows wait.
    private(set) var busyApps: Set<String> = []

    private let socket: AgentSocket

    init(token: @escaping () -> String?) {
        socket = AgentSocket(url: Config.socketURL(basePath: "chat"), token: token)
        socket.onFrame = { [weak self] frame in
            guard frame["type"]?.string == "cf_agent_mcp_servers" else { return }
            self?.mcp = frame["mcp"].flatMap { try? $0.decoded(as: McpState.self) }
        }
        socket.onOpen = { [weak self] in
            self?.connected = true
            Task { await self?.load() }
        }
        socket.onClose = { [weak self] in self?.connected = false }
    }

    func start() {
        socket.start()
    }

    func stop() {
        socket.stop()
    }

    func reconnect() {
        socket.reconnectIfNeeded()
    }

    func load() async {
        await run { [self] in
            settings = try await call("getSettings")
            telegram = try await call("getTelegramStatus")
            email = try await call("getEmailStatus")
            skills = try await call("listSkills")
            memories = try await call("listMemories")
            apps = try await call("listApps")
        }
    }

    func save(_ patch: JSONValue) async -> Bool {
        await run { [self] in settings = try await call("updateSettings", [patch]) }
    }

    func saveSkill(name: String, description: String, instructions: String) async -> Bool {
        let skill = JSONValue.object([
            "name": .string(name),
            "description": .string(description),
            "instructions": .string(instructions)
        ])
        return await run { [self] in skills = try await call("saveSkill", [skill]) }
    }

    func deleteSkill(_ name: String) async {
        await run { [self] in skills = try await call("deleteSkill", [.string(name)]) }
    }

    /// Edits memory `id`, or adds one when `id` is nil (saveMemory).
    func saveMemory(id: Int?, content: String) async -> Bool {
        let key = id.map { JSONValue.number(Double($0)) } ?? .null
        return await run { [self] in
            memories = try await call("saveMemory", [key, .string(content)])
        }
    }

    func deleteMemory(_ id: Int) async {
        await run { [self] in memories = try await call("deleteMemory", [.number(Double(id))]) }
    }

    /// Erases the whole account on the server (deleteAccount); the caller
    /// signs out afterwards.
    func deleteAccount() async -> Bool {
        await run { [self] in _ = try await socket.call("deleteAccount") }
    }

    func addMcp(name: String, url: String) async -> AddMcpResult? {
        var result: AddMcpResult?
        await run { [self] in result = try await call("addMcp", [.string(name), .string(url)]) }
        return result
    }

    func removeMcp(_ id: String) async {
        await run { [self] in _ = try await socket.call("removeMcp", [.string(id)]) }
    }

    /// Quiet background refresh (e.g. back from a sign-in page): it doesn't
    /// mark the page busy, so the rows stay usable while it runs.
    func refreshApps() async {
        if let fresh: AppsStatus = try? await call("listApps") {
            apps = fresh
        }
    }

    /// The app's sign-in page; listApps shows it as connected once done.
    func connectApp(_ slug: String) async -> URL? {
        var link: AppLink?
        await runApp(slug) { [self] in link = try await call("connectApp", [.string(slug)]) }
        return link.flatMap { URL(string: $0.url) }
    }

    func disconnectApp(_ slug: String) async {
        await runApp(slug) { [self] in apps = try await call("disconnectApp", [.string(slug)]) }
    }

    func connectTelegram(token: String) async {
        await run { [self] in telegram = try await call("connectTelegram", [.string(token)]) }
    }

    func newTelegramClaimLink() async {
        await run { [self] in telegram = try await call("newTelegramClaimLink") }
    }

    func disconnectTelegram() async {
        await run { [self] in telegram = try await call("disconnectTelegram") }
    }

    func refreshTelegram() async {
        await run { [self] in telegram = try await call("getTelegramStatus") }
    }

    func setEmailAlias(_ alias: String) async {
        await run { [self] in email = try await call("setEmailAlias", [.string(alias)]) }
    }

    func updateEmailPolicy(acceptFromAnyone: Bool, trustedSenders: [String]) async {
        let policy = JSONValue.object([
            "acceptFromAnyone": .bool(acceptFromAnyone),
            "trustedSenders": .array(trustedSenders.map(JSONValue.string))
        ])
        await run { [self] in email = try await call("updateEmailPolicy", [policy]) }
    }

    private func call<T: Decodable>(_ method: String, _ args: [JSONValue] = []) async throws -> T {
        try await socket.call(method, args).decoded(as: T.self)
    }

    /// Like `run`, but only marks that one app busy, so a slow sign-in link
    /// doesn't lock every other row (and the rest of the page).
    private func runApp(_ slug: String, _ work: () async throws -> Void) async {
        error = nil
        busyApps.insert(slug)
        defer { busyApps.remove(slug) }
        do {
            try await work()
        } catch {
            self.error = error.localizedDescription
        }
    }

    @discardableResult
    private func run(_ work: () async throws -> Void) async -> Bool {
        error = nil
        busy = true
        defer { busy = false }
        do {
            try await work()
            return true
        } catch {
            self.error = error.localizedDescription
            return false
        }
    }
}
