import Foundation

/// A set that is not ticked yet, as the app last described it.
struct LiveSet: Codable, Equatable {
  var id: String
  var exercise: String
  /// Such as "Set 2 of 4".
  var label: String
  /// Such as "60 kg × 8".
  var load: String
  /// False until the set has reps, because an empty set cannot be ticked.
  var ready: Bool
  /// Seconds of rest after it.
  var rest: Double
}

/// The workout in progress, as the app last described it.
struct LiveWorkout: Codable, Equatable {
  var id: String
  var name: String
  var done: Int
  var total: Int
  /// Milliseconds since 1970, the same as in the app.
  var restEndsAt: Double?
  var restTotal: Double
  /// Sets still to do, starting with the one to do next.
  var queue: [LiveSet]
}

/// A set ticked on the lock screen that the app has not saved yet.
struct LiveTick: Codable, Equatable {
  var workout: String
  var set: String
  var at: Double
}

/// What the lock screen shows.
struct LiveView: Equatable {
  var set: LiveSet?
  var done: Int
  var total: Int
  var restStart: Double?
  var restEnd: Double?
}

extension LiveWorkout {
  /// The workout with the waiting ticks added, so an older copy from the app can never undo one.
  func view(ticks: [LiveTick], now: Double) -> LiveView {
    let mine = ticks.filter { t in t.workout == id && queue.contains { $0.id == t.set } }
    let next = queue.first { s in !mine.contains { $0.set == s.id } }
    var end = restEndsAt, length = restTotal * 1000
    if let last = mine.last, let set = queue.first(where: { $0.id == last.set }), set.rest > 0 {
      end = last.at + set.rest * 1000
      length = set.rest * 1000
    }
    if let e = end, e <= now { end = nil }
    return LiveView(set: next, done: done + mine.count, total: total, restStart: end.map { $0 - length }, restEnd: end)
  }

  /// Whether this set can be ticked now. A second tap on the same set does nothing.
  func canTick(_ set: String, ticks: [LiveTick]) -> Bool {
    queue.contains { $0.id == set && $0.ready } && !ticks.contains { $0.workout == id && $0.set == set }
  }
}

/// Kept in the app's own settings, so it survives iOS closing the app.
final class LiveStore {
  static let shared = LiveStore(UserDefaults.standard)
  private let box: UserDefaults
  private let lock = NSLock()
  init(_ box: UserDefaults) { self.box = box }

  private func read<T: Decodable>(_ key: String, _ type: T.Type) -> T? {
    box.data(forKey: key).flatMap { try? JSONDecoder().decode(type, from: $0) }
  }
  private func write<T: Encodable>(_ key: String, _ value: T?) {
    if let value, let data = try? JSONEncoder().encode(value) { box.set(data, forKey: key) } else { box.removeObject(forKey: key) }
  }
  private func locked<T>(_ work: () -> T) -> T { lock.lock(); defer { lock.unlock() }; return work() }

  var workout: LiveWorkout? {
    get { locked { read("ferro.live.workout", LiveWorkout.self) } }
    set { locked { write("ferro.live.workout", newValue) } }
  }
  var ticks: [LiveTick] { locked { read("ferro.live.ticks", [LiveTick].self) ?? [] } }
  /// Reminders answered with Done, as the text the app attached to them.
  var dones: [String] { locked { read("ferro.live.dones", [String].self) ?? [] } }
  /// The workout already put on the lock screen, so one that was swiped away stays away.
  var shown: String? {
    get { locked { box.string(forKey: "ferro.live.shown") } }
    set { locked { box.set(newValue, forKey: "ferro.live.shown") } }
  }

  /// Saves a tick, or returns nil if the set cannot be ticked.
  func tick(workout id: String, set: String, now: Double) -> LiveView? {
    locked {
      guard let w = read("ferro.live.workout", LiveWorkout.self), w.id == id else { return nil }
      var ticks = read("ferro.live.ticks", [LiveTick].self) ?? []
      guard w.canTick(set, ticks: ticks) else { return nil }
      ticks.append(LiveTick(workout: id, set: set, at: now))
      write("ferro.live.ticks", ticks)
      return w.view(ticks: ticks, now: now)
    }
  }
  func done(_ item: String) {
    locked {
      let list = read("ferro.live.dones", [String].self) ?? []
      if !list.contains(item) { write("ferro.live.dones", list + [item]) }
    }
  }
  /// Forgets what the app has now saved for itself.
  func forget(ticks sets: [String], dones items: [String]) {
    locked {
      write("ferro.live.ticks", (read("ferro.live.ticks", [LiveTick].self) ?? []).filter { !sets.contains($0.set) })
      write("ferro.live.dones", (read("ferro.live.dones", [String].self) ?? []).filter { !items.contains($0) })
    }
  }
}
