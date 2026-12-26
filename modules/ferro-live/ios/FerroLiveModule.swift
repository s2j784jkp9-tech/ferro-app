import ExpoModulesCore
import Foundation

public class FerroLiveModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FerroLive")
    Events("onWaiting")

    OnCreate { LiveCentre.shared.changed = { [weak self] in self?.sendEvent("onWaiting", [:]) } }
    OnDestroy { LiveCentre.shared.changed = nil }

    /// Shows this workout on the lock screen, or updates it there.
    AsyncFunction("show") { (json: String) async throws -> Void in
      LiveStore.shared.workout = try JSONDecoder().decode(LiveWorkout.self, from: Data(json.utf8))
      if #available(iOS 17.0, *) { await LiveCentre.shared.show(startIfNeeded: true) }
    }

    /// Takes the workout off the lock screen.
    AsyncFunction("end") { () async -> Void in
      LiveStore.shared.workout = nil
      LiveStore.shared.shown = nil
      LiveStore.shared.forget(ticks: LiveStore.shared.ticks.map(\.set), dones: [])
      await LiveCentre.shared.alert(at: nil)
      if #available(iOS 17.0, *) { await LiveCentre.shared.end() }
    }

    /// Sets the buzz for when a rest ends, or takes it away.
    AsyncFunction("rest") { (end: Double?) async -> Void in
      await LiveCentre.shared.rest(until: end)
    }

    /// Ticks and answered reminders the app has not saved yet.
    Function("waiting") { () -> [String: Any] in
      ["ticks": LiveStore.shared.ticks.map { ["workout": $0.workout, "set": $0.set, "at": $0.at] as [String: Any] }, "dones": LiveStore.shared.dones]
    }

    Function("forget") { (ticks: [String], dones: [String]) in
      LiveStore.shared.forget(ticks: ticks, dones: dones)
    }
  }
}
