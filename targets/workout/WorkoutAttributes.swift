import ActivityKit
import Foundation

/// The iPhone matches this to the copy in modules/ferro-live/ios/WorkoutAttributes.swift by name and fields. Change both together.
struct WorkoutAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var setId: String?
    var exercise: String
    var label: String
    var load: String
    var ready: Bool
    var done: Int
    var total: Int
    var restStart: Date?
    var restEnd: Date?
  }
  var workoutId: String
  var name: String
}
