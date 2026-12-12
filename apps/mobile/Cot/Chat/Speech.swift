import AVFoundation
import Observation

/// Reads replies aloud with the system's voices, one at a time: starting
/// another stops the first. Mirrors `lib/speech.ts`.
@MainActor
@Observable
final class Speech: NSObject, AVSpeechSynthesizerDelegate {
    static let shared = Speech()

    /// The message being read, if any.
    private(set) var speakingID: String?
    private let synthesizer = AVSpeechSynthesizer()

    override private init() {
        super.init()
        synthesizer.delegate = self
    }

    func speak(_ id: String, markdown: String) {
        synthesizer.stopSpeaking(at: .immediate)
        let utterance = AVSpeechUtterance(string: Self.speakable(markdown))
        // The system picks a voice for the text's language when none is set.
        speakingID = id
        synthesizer.speak(utterance)
    }

    func stop() {
        synthesizer.stopSpeaking(at: .immediate)
        speakingID = nil
    }

    nonisolated func speechSynthesizer(_: AVSpeechSynthesizer, didFinish _: AVSpeechUtterance) {
        Task { @MainActor in self.speakingID = nil }
    }

    nonisolated func speechSynthesizer(_: AVSpeechSynthesizer, didCancel _: AVSpeechUtterance) {
        Task { @MainActor in
            if !self.synthesizer.isSpeaking {
                self.speakingID = nil
            }
        }
    }

    /// A reply as plain sentences: code, links' targets, tables and Markdown
    /// marks would be spoken as symbols (`speakableText` in messages.ts).
    nonisolated static func speakable(_ markdown: String) -> String {
        let rules: [(String, String)] = [
            ("```[\\s\\S]*?```", " "),
            ("!\\[[^\\]]*\\]\\([^)]*\\)", " "),
            ("\\[([^\\]]+)\\]\\([^)]*\\)", "$1"),
            ("`([^`]+)`", "$1"),
            ("(?m)^\\s*\\|.*\\|\\s*$", " "),
            ("(?m)^\\s{0,3}(#{1,6}|>|[-*+]|\\d+\\.)\\s+", ""),
            ("(\\*\\*|__|\\*|_|~~)(?=\\S)([\\s\\S]*?\\S)\\1", "$2"),
            ("https?://\\S+", " "),
            ("[ \\t]+", " "),
            ("\\n{2,}", "\n")
        ]
        var text = markdown
        for (pattern, template) in rules {
            text = text.replacingOccurrences(
                of: pattern, with: template, options: .regularExpression
            )
        }
        return text.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
