import ActivityKit
import SwiftUI
import WidgetKit

/// The phone's own choices, saved by the app because a push can't carry them.
/// Matches `TeamActivityConfig` in `packages/client-runtime/src/teamActivity.ts`.
struct TeamActivityConfig: Codable, Hashable, Sendable {
  var design: String
  /// The folder of drawn pictures inside the app group.
  var pictures: String
  var cast: [String: Int]
  var characters: Int

  static func load() -> TeamActivityConfig? {
    WidgetAppGroup.readJSON(TeamActivityConfig.self, forKind: "TeamActivity")
  }
}

/// Who each agent is drawn as, for a design that draws them.
struct TeamActivityCast {
  static let maxShown = 5

  let design: String
  let rows: [AgentActivityRow]
  private let folder: URL
  private let characters: [String: Int]

  init?(rows: [AgentActivityRow]) {
    guard let config = TeamActivityConfig.load(), config.design != "text", !rows.isEmpty,
      config.characters > Self.maxShown,
      let container = FileManager.default.containerURL(
        forSecurityApplicationGroupIdentifier: WidgetAppGroup.suiteName)
    else { return nil }
    self.design = config.design
    self.rows = Array(rows.prefix(Self.maxShown))
    self.folder = container.appendingPathComponent("team-activity/\(config.pictures)")

    // The app's own choice where it knows the thread; otherwise the same sum the app does.
    var characters: [String: Int] = [:]
    var taken = Set<Int>()
    for row in self.rows {
      guard let known = config.cast[Self.key(row)] else { continue }
      characters[Self.key(row)] = known
      taken.insert(known)
    }
    for row in self.rows where characters[Self.key(row)] == nil {
      var hash: UInt32 = 2_166_136_261
      for unit in Self.key(row).utf16 { hash = (hash ^ UInt32(unit)) &* 16_777_619 }
      var character = Int(hash) % config.characters
      while taken.contains(character) { character = (character + 1) % config.characters }
      characters[Self.key(row)] = character
      taken.insert(character)
    }
    self.characters = characters
  }

  private static func key(_ row: AgentActivityRow) -> String {
    "\(row.environmentId):\(row.threadId)"
  }

  func picture(_ row: AgentActivityRow, bust: Bool) -> UIImage? {
    guard let character = characters[Self.key(row)] else { return nil }
    let name = "\(bust ? "bust" : "head")-\(character)-\(Self.mood(row.phase)).png"
    return UIImage(contentsOfFile: folder.appendingPathComponent(name).path)
  }

  private static func mood(_ phase: String) -> String {
    switch phase {
    case "waiting_for_approval", "waiting_for_input": return "ask"
    case "completed": return "done"
    case "failed": return "failed"
    case "stale": return "waiting"
    default: return "working"
    }
  }
}

/// One agent's character. The words beside it say the same, so VoiceOver skips it.
struct TeamActivityCharacter: View {
  let cast: TeamActivityCast
  let row: AgentActivityRow
  var bust = false
  let width: CGFloat

  var body: some View {
    Group {
      if let picture = cast.picture(row, bust: bust) {
        Image(uiImage: picture).resizable()
      } else {
        Color.clear
      }
    }
    .frame(width: width, height: bust ? width : width * 72 / 82)
    .accessibilityHidden(true)
  }
}

private struct BadgedCharacter: View {
  let cast: TeamActivityCast
  let row: AgentActivityRow
  var bust = false
  let width: CGFloat
  let color: Color

  var body: some View {
    AgentActivityRowLink(row: row) {
      TeamActivityCharacter(cast: cast, row: row, bust: bust, width: width)
        .overlay(alignment: .topTrailing) {
          Image(systemName: AgentPhaseStyle.symbol(row.phase))
            .resizable()
            .frame(width: bust ? 15 : 11, height: bust ? 15 : 11)
            .foregroundStyle(color)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(row.threadTitle), \(row.status)")
    }
  }
}

/// Whoever matters most, saying where it stands, with everyone else beside it.
struct TeamActivitySpeaker: View {
  let cast: TeamActivityCast
  let hero: AgentActivityRow
  let agentsLabel: String
  let width: CGFloat
  let color: (String) -> Color

  var body: some View {
    let others = cast.rows.filter { $0.id != hero.id }
    HStack(alignment: .bottom, spacing: 10) {
      TeamActivityCharacter(cast: cast, row: hero, bust: true, width: width)
      VStack(alignment: .leading, spacing: 8) {
        AgentActivityRowLink(row: hero) {
          VStack(alignment: .leading, spacing: 1) {
            Text(hero.threadTitle)
              .font(.system(size: 15, weight: .semibold))
              .foregroundStyle(.primary)
              .lineLimit(2)
            Text(hero.status)
              .font(.system(size: 12, weight: .semibold))
              .foregroundStyle(color(hero.phase))
              .lineLimit(1)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(.horizontal, 12)
          .padding(.vertical, 8)
          .background(.primary.opacity(0.14), in: RoundedRectangle(cornerRadius: 14))
        }
        if !others.isEmpty {
          HStack(spacing: 6) {
            ForEach(others) { row in
              BadgedCharacter(cast: cast, row: row, width: 28, color: color(row.phase))
            }
            Text(others.count == 1 ? "\(others[0].threadTitle), \(others[0].status)" : agentsLabel)
              .font(.system(size: 11))
              .foregroundStyle(.primary.opacity(0.75))
              .lineLimit(1)
          }
        }
      }
      .padding(.bottom, 12)
    }
  }
}

/// Everyone along the bottom edge, under what the one that matters most is doing.
struct TeamActivityEdge: View {
  let cast: TeamActivityCast
  let hero: AgentActivityRow
  let width: CGFloat
  let color: (String) -> Color

  var body: some View {
    VStack(spacing: 6) {
      HStack(spacing: 6) {
        Text(hero.threadTitle).foregroundStyle(.primary).lineLimit(1)
        Text(hero.status).foregroundStyle(color(hero.phase)).layoutPriority(1)
      }
      .font(.system(size: 13, weight: .semibold))
      HStack(alignment: .bottom, spacing: 5) {
        ForEach(cast.rows) { row in
          BadgedCharacter(cast: cast, row: row, bust: true, width: width, color: color(row.phase))
        }
      }
    }
    .frame(maxWidth: .infinity)
  }
}
