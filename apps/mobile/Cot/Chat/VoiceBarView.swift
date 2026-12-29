import SwiftUI

/// Replaces the message box while dictating: cancel, a scrolling waveform
/// with the elapsed time, and confirm. While transcribing, the waveform gives
/// way to a spinner and both buttons are disabled.
struct VoiceBarView: View {
    let voice: VoiceRecorder
    let onConfirm: () -> Void

    private var recording: Bool {
        voice.state == .recording
    }

    private var time: String {
        String(format: "%d:%02d", voice.elapsed / 60, voice.elapsed % 60)
    }

    var body: some View {
        HStack(spacing: Space.sm) {
            Button {
                voice.cancel()
            } label: {
                Image(systemName: "xmark")
                    .font(.symbol)
                    .frame(width: 36, height: 40)
                    .touchTarget(from: 36)
            }
            .disabled(!recording)
            .accessibilityLabel("Cancel recording")

            HStack(spacing: Space.md) {
                if recording {
                    HStack(spacing: Space.xxs) {
                        ForEach(voice.levels.indices, id: \.self) { index in
                            Capsule()
                                .fill(Color.brand)
                                .frame(width: 3, height: max(3, 28 * voice.levels[index]))
                        }
                    }
                    .frame(maxWidth: .infinity, minHeight: 28, maxHeight: 28)
                    .animation(.linear(duration: 0.06), value: voice.levels)
                    Text(time)
                        .font(.footnote.monospacedDigit())
                        .foregroundStyle(Color.muted)
                } else {
                    ProgressView()
                    Text("Transcribing…")
                        .foregroundStyle(Color.muted)
                }
            }
            .frame(maxWidth: .infinity)
            .padding(.horizontal, Space.md)
            .frame(minHeight: 40)
            .background(
                Color(.secondarySystemBackground),
                in: RoundedRectangle(cornerRadius: Radius.field, style: .continuous)
            )

            Button(action: onConfirm) {
                Image(systemName: "checkmark.circle.fill")
                    .font(.symbolButton)
                    .symbolRenderingMode(.hierarchical)
                    .touchTarget(from: 32)
            }
            .disabled(!recording)
            .accessibilityLabel("Finish and transcribe")
        }
        .sensoryFeedback(.impact, trigger: voice.state)
    }
}
