import SwiftUI

/// Deep Research runs still going, in the sheet behind the avatar, so a run that takes
/// minutes doesn't look stuck. Mirrors research-list.tsx.
struct ResearchView: View {
    let jobs: [ResearchJob]

    var body: some View {
        TimelineView(.periodic(from: .now, by: 15)) { context in
            VStack(spacing: Space.sm) {
                ForEach(jobs) { job in
                    row(job, now: context.date)
                }
            }
        }
    }

    private func row(_ job: ResearchJob, now: Date) -> some View {
        VStack(alignment: .leading, spacing: Space.xxs) {
            HStack(spacing: Space.sm) {
                Circle()
                    .fill(job.problem == nil ? Color.brand : Color.warn)
                    .frame(width: 8, height: 8)
                Text("Researching")
                    .font(.footnote.weight(.medium))
                Text("· \(job.topic)")
                    .font(.footnote)
                    .foregroundStyle(Color.muted)
                    .lineLimit(1)
                Spacer(minLength: Space.xs)
                Text(job.elapsed(at: now))
                    .font(.footnote.monospacedDigit())
                    .foregroundStyle(Color.muted)
            }
            if let problem = job.problem {
                note("Can't reach the run right now, retrying: \(problem)")
                    .foregroundStyle(Color.warn)
            } else if let progress = job.progress {
                note(progress).foregroundStyle(Color.muted)
            }
        }
        .padding(.horizontal, Space.md)
        .padding(.vertical, Space.sm)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: Radius.lg))
        .accessibilityElement(children: .combine)
    }

    private func note(_ text: String) -> Text {
        Text(text).font(.caption)
    }
}
