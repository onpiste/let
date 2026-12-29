import SwiftUI

struct SignInView: View {
    let message: String?
    let onSignIn: () async -> Void
    @State private var working = false

    var body: some View {
        VStack(alignment: .leading, spacing: Space.md) {
            Spacer()
            Text(greeting()).font(.largeTitle.bold())
            Text("I'm Cot, your personal assistant. Sign in to continue.")
                .foregroundStyle(.secondary)
            if let message {
                Text(message).font(.footnote).foregroundStyle(Color.danger)
            }
            Button {
                working = true
                Task {
                    await onSignIn()
                    working = false
                }
            } label: {
                HStack(spacing: Space.sm) {
                    if working {
                        ProgressView().tint(Color.onAccent)
                    }
                    Text("Sign in with Google").onAccent()
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .controlSize(.large)
            .disabled(working)
            .padding(.top, Space.md)
            Spacer()
        }
        .padding(Space.xl)
    }
}
