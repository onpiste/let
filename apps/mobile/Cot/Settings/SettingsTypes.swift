import Foundation

// Mirrors @cot/shared settings.ts, apps.ts, telegram.ts and email.ts. The Worker
// validates every change, so this only carries the shapes and the provider
// list the pickers need.

struct ProviderInfo: Identifiable {
    let id: String
    let label: String
    let defaultModel: String
    let suggestions: [String]
    var needsKey: Bool {
        id != "workers-ai"
    }
}

enum Providers {
    static let all: [ProviderInfo] = [
        ProviderInfo(
            id: "workers-ai", label: "Workers AI",
            defaultModel: "@cf/deepseek-ai/deepseek-v4.1-flash-1017",
            suggestions: [
                "@cf/moonshotai/kimi-k2.7-code",
                "@cf/moonshotai/kimi-k2.6",
                "@cf/openai/gpt-oss-120b",
                "@cf/openai/gpt-oss-20b",
                "@cf/zai-org/glm-4.7-flash",
                "@cf/meta/llama-4-scout-17b-16e-instruct",
                "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
                "@cf/mistralai/mistral-small-3.1-24b-instruct",
                "@cf/google/gemma-4-26b-a4b-it",
                "@cf/qwen/qwen3-30b-a3b-fp8",
                "@cf/nvidia/nemotron-3-120b-a12b",
                "@cf/deepseek-ai/deepseek-v4.1-flash-1017",
                "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b"
            ]
        ),
        ProviderInfo(
            id: "openai",
            label: "OpenAI",
            defaultModel: "gpt-5.5",
            suggestions: ["gpt-5.5"]
        ),
        ProviderInfo(
            id: "anthropic", label: "Anthropic", defaultModel: "claude-sonnet-5-5",
            suggestions: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]
        ),
        ProviderInfo(id: "google", label: "Google", defaultModel: "", suggestions: []),
        ProviderInfo(
            id: "deepseek", label: "DeepSeek", defaultModel: "deepseek-v4-flash",
            suggestions: ["deepseek-v4-flash", "deepseek-v4-pro"]
        )
    ]

    static func info(_ id: String) -> ProviderInfo {
        all.first { $0.id == id } ?? all[0]
    }
}

struct PublicSettings: Decodable, Equatable {
    struct KeyInfo: Decodable, Equatable { let last4: String }

    var assistantName: String
    /// Missing from servers before avatars and reply styles.
    var assistantAvatar: String?
    var replyStyle: String?
    /// "" keeps the default persona; missing from servers before personas.
    var persona: String?
    var instructions: String
    var language: String
    var provider: String
    var model: String
    var approvalMode: String
    var apiKeys: [String: KeyInfo]
}

/// Mirrors DEFAULT_PERSONA and PERSONA_MAX in persona.ts.
enum Persona {
    static let defaultText =
        "You are {name}, a warm, thoughtful personal assistant. You talk like a trusted friend who happens to be very capable: concise, clear, never robotic."
    static let max = 2000
}

/// The tones on offer, in picker order (REPLY_STYLES in persona.ts).
enum ReplyStyles {
    static let all: [(id: String, label: String, hint: String)] = [
        ("balanced", "Balanced", "Warm and clear, as long as the question needs."),
        ("concise", "Concise", "Short answers first; details only when asked."),
        ("friendly", "Friendly", "Chatty and encouraging, like texting a friend."),
        ("professional", "Professional", "Precise and neutral, ready to forward.")
    ]

    static func hint(_ id: String) -> String {
        all.first { $0.id == id }?.hint ?? all[0].hint
    }
}

/// When commands and file writes ask first (APPROVAL_MODES in approval.ts).
enum ApprovalModes {
    static let all: [(id: String, label: String, hint: String)] = [
        ("ask", "Ask every time", "Approve each command and file write."),
        ("auto", "Auto", "Routine sandbox work runs on its own; risky commands still ask."),
        (
            "yolo", "Never ask",
            "Everything runs without approval. Prompt injection from web pages or email could drive commands."
        )
    ]

    static func hint(_ id: String) -> String {
        all.first { $0.id == id }?.hint ?? all[0].hint
    }
}

struct TelegramStatus: Decodable, Equatable {
    let configured: Bool
    let botUsername: String?
    let webhookSet: Bool?
    let linked: Bool?
    /// Open in Telegram and press Start to claim the bot (until linked).
    let claimUrl: String?
}

struct EmailStatus: Decodable, Equatable {
    let enabled: Bool
    let address: String?
    let alias: String?
    let domain: String?
    let acceptFromAnyone: Bool?
    let trustedSenders: [String]?
}

struct AddMcpResult: Decodable {
    let id: String
    let state: String
    let authUrl: String?
}

struct Skill: Decodable, Identifiable, Equatable {
    let name: String
    let description: String
    let instructions: String
    var id: String {
        name
    }
}

/// Mirrors AppsStatus in @cot/shared apps.ts.
struct AppsStatus: Decodable, Equatable {
    struct App: Decodable, Equatable, Identifiable {
        let slug: String
        let name: String
        let connected: Bool
        let problem: String?
        var id: String {
            slug
        }
    }

    let available: Bool
    let apps: [App]
}

/// What connectApp returns: the sign-in page to open.
struct AppLink: Decodable {
    let url: String
}
