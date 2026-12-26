import AppIntents
import Foundation

/// The tick on the lock screen. iOS runs it inside the app without opening it, and starts the app in the background if it was closed.
@available(iOS 17.0, *)
struct TickSetIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Tick set"
  static let isDiscoverable: Bool = false
  static var authenticationPolicy: IntentAuthenticationPolicy { .alwaysAllowed }

  @Parameter(title: "Workout") var workoutId: String
  @Parameter(title: "Set") var setId: String

  init() {}
  init(workoutId: String, setId: String) {
    self.workoutId = workoutId
    self.setId = setId
  }

  func perform() async throws -> some IntentResult {
    let workout = workoutId, set = setId
    // LiveCentre in modules/ferro-live listens for this, and starts finish once the tick is saved and showing.
    await withCheckedContinuation { (wait: CheckedContinuation<Void, Never>) in
      let finish = BlockOperation { wait.resume() }
      let box = NSMutableDictionary(dictionary: ["workout": workout, "set": set, "finish": finish])
      NotificationCenter.default.post(name: Notification.Name("FerroTickSet"), object: box)
      if box["taken"] == nil { wait.resume() }
    }
    return .result()
  }
}
