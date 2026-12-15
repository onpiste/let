import SwiftUI

/// The open chat's artifact versions, set on the message list
/// (artifact-context.ts on the web).
private struct ArtifactHistoryKey: EnvironmentKey {
    static let defaultValue: [String: ArtifactHistory] = [:]
}

extension EnvironmentValues {
    var artifactHistory: [String: ArtifactHistory] {
        get { self[ArtifactHistoryKey.self] }
        set { self[ArtifactHistoryKey.self] = newValue }
    }
}
