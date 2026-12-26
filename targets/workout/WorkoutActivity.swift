import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

@main
struct FerroWidgets: WidgetBundle {
  var body: some Widget { WorkoutActivity() }
}

/// The colours from lib/theme.ts.
extension Color {
  static let ground = Color(red: 0.078, green: 0.078, blue: 0.082)
  static let gym = Color(red: 1, green: 0.498, blue: 0.341)
  static let quiet = Color(red: 0.631, green: 0.631, blue: 0.651)
}

typealias Shown = ActivityViewContext<WorkoutAttributes>

struct WorkoutActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: WorkoutAttributes.self) { context in
      LockScreen(context: context)
        .padding(16)
        .activityBackgroundTint(Color.ground)
        .activitySystemActionForegroundColor(.white)
        .widgetURL(URL(string: "fitness://workout"))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) { SetsDone(context: context).padding(.leading, 4) }
        DynamicIslandExpandedRegion(.trailing) { RestTimer(context: context, size: 22).padding(.trailing, 4) }
        DynamicIslandExpandedRegion(.bottom) { CurrentSet(context: context).padding(.horizontal, 4) }
      } compactLeading: {
        Image(systemName: "dumbbell.fill").foregroundStyle(Color.gym)
      } compactTrailing: {
        if resting(context) { RestTimer(context: context, size: 14).frame(maxWidth: 44) } else { Text("\(context.state.done)/\(context.state.total)").foregroundStyle(Color.gym) }
      } minimal: {
        Image(systemName: "dumbbell.fill").foregroundStyle(Color.gym)
      }
      .widgetURL(URL(string: "fitness://workout"))
      .keylineTint(Color.gym)
    }
  }
}

/// The view goes stale the moment the rest ends, which redraws it without the app.
func resting(_ c: Shown) -> Bool { c.state.restEnd != nil && !c.isStale }

struct LockScreen: View {
  let context: Shown
  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack(alignment: .top) {
        SetsDone(context: context)
        Spacer(minLength: 12)
        RestTimer(context: context, size: 28)
      }
      CurrentSet(context: context)
    }
  }
}

struct SetsDone: View {
  let context: Shown
  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(context.attributes.name).font(.subheadline.weight(.semibold)).foregroundStyle(.white).lineLimit(1)
      Text("\(context.state.done) of \(context.state.total) sets").font(.caption).foregroundStyle(Color.quiet)
    }
  }
}

struct RestTimer: View {
  let context: Shown
  let size: CGFloat
  var body: some View {
    if let start = context.state.restStart, let end = context.state.restEnd, resting(context), start < end {
      Text(timerInterval: start...end, countsDown: true)
        .font(.system(size: size, weight: .semibold, design: .rounded)).monospacedDigit()
        .multilineTextAlignment(.trailing).foregroundStyle(Color.gym)
        .frame(maxWidth: size * 3.2, alignment: .trailing)
        .accessibilityLabel("Rest")
    } else if context.state.restEnd != nil {
      Text("Rest over").font(.system(size: min(size, 16), weight: .semibold)).foregroundStyle(Color.gym)
    }
  }
}

struct CurrentSet: View {
  let context: Shown
  var body: some View {
    let s = context.state
    HStack(spacing: 12) {
      VStack(alignment: .leading, spacing: 2) {
        Text(s.exercise).font(.headline).foregroundStyle(.white).lineLimit(1)
        Text([s.label, s.load].filter { !$0.isEmpty }.joined(separator: ", ")).font(.subheadline).foregroundStyle(Color.quiet).lineLimit(1)
      }
      Spacer(minLength: 0)
      if let set = s.setId, s.ready {
        Button(intent: TickSetIntent(workoutId: context.attributes.workoutId, setId: set)) {
          Image(systemName: "checkmark").font(.system(size: 22, weight: .bold)).foregroundStyle(Color.ground)
            .frame(width: 52, height: 44).background(Color.gym, in: RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Tick \(s.exercise), \(s.label)")
      }
    }
  }
}
