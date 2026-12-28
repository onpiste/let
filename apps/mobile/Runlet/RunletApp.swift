import SwiftUI

@main
struct RunletApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    init() {
        _ = DevLog.launchedAt
    }

    var body: some Scene {
        WindowGroup {
            RootView()
        }
    }
}
