import SwiftUI

/// An attached image at full size on black, pinch to zoom, tap or the close
/// button to dismiss. Mirrors `packages/chat/src/chat/image-viewer.tsx`.
struct ImageViewer: View {
    let image: UIImage
    let name: String
    @Environment(\.dismiss) private var dismiss
    @State private var scale: CGFloat = 1
    @GestureState private var pinch: CGFloat = 1

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Color.black.ignoresSafeArea()
            Image(uiImage: image)
                .resizable()
                .scaledToFit()
                .scaleEffect(scale * pinch)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .padding(Space.lg)
                .accessibilityLabel(name)
                .gesture(
                    MagnifyGesture()
                        .updating($pinch) { value, state, _ in state = value.magnification }
                        .onEnded { value in scale = min(max(scale * value.magnification, 1), 5) }
                )
                .onTapGesture(count: 2) {
                    withAnimation(Motion.moving(.snappy)) { scale = scale > 1 ? 1 : 2.5 }
                }
                .onTapGesture { dismiss() }
            Button { dismiss() } label: {
                Image(systemName: "xmark")
                    .font(.symbol)
                    .foregroundStyle(.white)
                    .frame(width: 36, height: 36)
                    .background(.white.opacity(0.15), in: Circle())
                    .touchTarget(from: 36)
            }
            .padding(Space.lg)
            .accessibilityLabel("Close")
        }
        .statusBarHidden()
    }
}
