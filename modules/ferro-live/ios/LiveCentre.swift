import ActivityKit
import ExpoModulesCore
import ExpoNotifications
import Foundation
import UIKit
import UserNotifications

/// Does the work for the lock screen tick and the Done button. It runs without the app's own code, because iOS may have closed that.
final class LiveCentre: NotificationDelegate {
  static let shared = LiveCentre()
  /// Tells the app something is waiting, if it is running.
  var changed: (() -> Void)?
  private var started = false

  func start() {
    if started { return }
    started = true
    NotificationCenterManager.shared.addDelegate(self)
    // The tick button lives in the app itself, which cannot see this code, so it sends a message.
    _ = NotificationCenter.default.addObserver(forName: Notification.Name("FerroTickSet"), object: nil, queue: nil) { note in
      guard let box = note.object as? NSMutableDictionary, let workout = box["workout"] as? String, let set = box["set"] as? String, let finish = box["finish"] as? Operation else { return }
      box["taken"] = true
      Task {
        await LiveCentre.shared.tick(workout: workout, set: set)
        finish.start()
      }
    }
  }

  private var now: Double { Date().timeIntervalSince1970 * 1000 }

  private func tick(workout: String, set: String) async {
    guard let view = LiveStore.shared.tick(workout: workout, set: set, now: now) else { return }
    await alert(at: view.restEnd)
    if #available(iOS 17.0, *) { await show(startIfNeeded: false) }
    changed?()
  }

  /// The app started, changed or skipped a rest. A tick it has not saved yet is newer than anything it knows, so that tick's alert stays.
  func rest(until end: Double?) async {
    let store = LiveStore.shared
    if let id = store.workout?.id, store.ticks.contains(where: { $0.workout == id }) { return }
    await alert(at: end)
  }

  /// Sets the buzz for the end of a rest, in place of any set before. Nil takes it away.
  func alert(at end: Double?) async {
    let centre = UNUserNotificationCenter.current()
    guard let end, end - now >= 1000 else { return centre.removePendingNotificationRequests(withIdentifiers: ["rest-over"]) }
    let content = UNMutableNotificationContent()
    content.title = "Rest is over"
    content.body = "Time for your next set."
    // Half a second of silence. An iPhone only buzzes for an alert that has a sound, so this gives the buzz alone.
    content.sound = UNNotificationSound(named: UNNotificationSoundName("rest-over.wav"))
    try? await centre.add(UNNotificationRequest(identifier: "rest-over", content: content, trigger: UNTimeIntervalNotificationTrigger(timeInterval: (end - now) / 1000, repeats: false)))
  }

  @available(iOS 17.0, *)
  private var live: [Activity<WorkoutAttributes>] {
    Activity<WorkoutAttributes>.activities.filter { $0.activityState == .active || $0.activityState == .stale }
  }

  @available(iOS 17.0, *)
  func show(startIfNeeded: Bool) async {
    guard let w = LiveStore.shared.workout else { return }
    let v = w.view(ticks: LiveStore.shared.ticks, now: now)
    let date = { (ms: Double) in Date(timeIntervalSince1970: ms / 1000) }
    let state = WorkoutAttributes.ContentState(
      setId: v.set?.id, exercise: v.set?.exercise ?? (v.total > 0 ? "All sets done" : "No exercises yet"), label: v.set?.label ?? "Open Ferro to \(v.total > 0 ? "finish" : "add one")", load: v.set?.load ?? "",
      ready: v.set?.ready ?? false, done: v.done, total: v.total, restStart: v.restStart.map(date), restEnd: v.restEnd.map(date))
    let content = ActivityContent(state: state, staleDate: state.restEnd)
    for old in live where old.attributes.workoutId != w.id { await old.end(nil, dismissalPolicy: .immediate) }
    if let mine = live.first(where: { $0.attributes.workoutId == w.id }) { await mine.update(content); return }
    guard startIfNeeded, LiveStore.shared.shown != w.id, ActivityAuthorizationInfo().areActivitiesEnabled else { return }
    do {
      _ = try Activity.request(attributes: WorkoutAttributes(workoutId: w.id, name: w.name), content: content, pushType: nil)
      LiveStore.shared.shown = w.id
    } catch { NSLog("Ferro could not show the workout on the lock screen: \(error)") }
  }

  @available(iOS 17.0, *)
  func end() async {
    for a in Activity<WorkoutAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
  }

  // The Done button on a reminder. Anything else is left for expo-notifications.
  func didReceive(_ response: UNNotificationResponse, completionHandler: @escaping () -> Void) -> Bool {
    guard response.actionIdentifier == "done", let item = response.notification.request.content.userInfo["done"] as? String else { return false }
    LiveStore.shared.done(item)
    changed?()
    return true
  }
}

public class FerroLiveAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    LiveCentre.shared.start()
    return true
  }
}
