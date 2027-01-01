import {
  type TeamActivityConfig,
  type TeamActivityDesign,
  teamActivityPictures,
  teamActivityPictureSet,
} from "@t3tools/client-runtime/team-activity";
import type { TeamWardrobe } from "@t3tools/client-runtime/team";
import { requireNativeModule } from "expo";
import { Directory, File, Paths } from "expo-file-system";

interface SvgDrawing {
  /** Writes a PNG. Images handed to JavaScript kept over 1 GB in use across a full set. */
  drawSvg(svg: string, width: number, file: string): Promise<void>;
}

/** Only this folder is shared with the widget extension. */
function sharedFolder(): Directory | null {
  const container = Object.values(Paths.appleSharedContainers)[0];
  return container === undefined ? null : new Directory(container, "team-activity");
}

export function readTeamActivityConfig(): TeamActivityConfig | null {
  try {
    const folder = sharedFolder();
    if (folder === null) return null;
    const file = new File(folder, "config.json");
    return file.exists ? (JSON.parse(file.textSync()) as TeamActivityConfig) : null;
  } catch {
    return null;
  }
}

export function saveTeamActivityConfig(config: TeamActivityConfig) {
  const folder = sharedFolder();
  if (folder === null) return;
  folder.create({ intermediates: true, idempotent: true });
  new File(folder, "config.json").write(JSON.stringify(config));
}

/**
 * Draws the pictures the design needs and returns their folder. A push can bring any thread while
 * the app sleeps, so every character is drawn ahead. Null when `isCurrent` turned false on the way.
 */
export async function drawTeamActivityPictures(
  design: TeamActivityDesign,
  wardrobe: TeamWardrobe,
  isCurrent: () => boolean,
): Promise<string | null> {
  const shared = sharedFolder();
  if (shared === null) return null;
  if (design === "text") return "";
  const folder = new Directory(shared, teamActivityPictureSet(design, wardrobe));
  folder.create({ intermediates: true, idempotent: true });
  const native = requireNativeModule<SvgDrawing>("T3NativeControls");
  for (const picture of teamActivityPictures(design, wardrobe)) {
    if (!isCurrent()) return null;
    const file = new File(folder, picture.name);
    if (!file.exists) await native.drawSvg(picture.svg, picture.width, file.uri);
  }
  return folder.uri.replace(/\/$/, "");
}

/** Other sets stay until the new one is in use, so the card never points at missing pictures. */
export function removeOldTeamActivityPictures(current: string) {
  for (const entry of sharedFolder()?.list() ?? []) {
    if (entry instanceof Directory && entry.uri.replace(/\/$/, "") !== current) entry.delete();
  }
}
