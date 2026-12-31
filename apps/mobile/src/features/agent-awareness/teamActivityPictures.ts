import {
  type TeamActivityConfig,
  type TeamActivityDesign,
  teamActivityPictures,
  teamActivityPictureSet,
} from "@t3tools/client-runtime/team-activity";
import type { TeamWardrobe } from "@t3tools/client-runtime/team";
import { Directory, File, Paths } from "expo-file-system";
import { Image } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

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
  for (const picture of teamActivityPictures(design, wardrobe)) {
    if (!isCurrent()) return null;
    const target = new File(folder, picture.name);
    if (target.exists) continue;
    const drawing = await Image.loadAsync({
      uri: `data:image/svg+xml;base64,${btoa(picture.svg)}`,
    });
    const rendered = await ImageManipulator.manipulate(drawing)
      .resize({ width: picture.width })
      .renderAsync();
    const saved = await rendered.saveAsync({ format: SaveFormat.PNG });
    await new File(saved.uri).move(target);
  }
  return folder.uri.replace(/\/$/, "");
}

/** Other sets stay until the new one is in use, so the card never points at missing pictures. */
export function removeOldTeamActivityPictures(current: string) {
  for (const entry of sharedFolder()?.list() ?? []) {
    if (entry instanceof Directory && entry.uri.replace(/\/$/, "") !== current) entry.delete();
  }
}
