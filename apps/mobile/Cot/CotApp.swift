import SwiftUI

@main
struct CotApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    init() {
        _ = DevLog.launchedAt
    }

    var body: some Scene {
        WindowGroup {
            #if DEBUG
                if GestureFixture.isRequested {
                    GestureFixture()
                } else if ToolbarFixture.isRequested {
                    ToolbarFixture()
                } else {
                    RootView()
                }
            #else
                RootView()
            #endif
        }
    }
}
