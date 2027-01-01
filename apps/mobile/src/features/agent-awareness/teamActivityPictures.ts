import {
  type TeamActivityConfig,
  type TeamActivityDesign,
  type TeamActivityPicture,
  teamActivityPictures,
  teamActivityPictureSet,
} from "@t3tools/client-runtime/team-activity";
import type { TeamWardrobe } from "@t3tools/client-runtime/team";
import { Directory, File, Paths } from "expo-file-system";
import { Image } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

// Each takes a moment of waiting, and there can be 480.
const DRAWN_AT_ONCE = 8;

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

async function drawPicture(picture: TeamActivityPicture, folder: Directory): Promise<void> {
  // Without a size the SVG stays a vector with no pixels, which the manipulator can't draw.
  const drawing = await Image.loadAsync(
    { uri: `data:image/svg+xml;base64,${btoa(picture.svg)}` },
    { maxWidth: picture.width, maxHeight: picture.width },
  );
  // Each holds a whole bitmap outside JavaScript's memory, so garbage collection comes too late.
  const context = ImageManipulator.manipulate(drawing).resize({ width: picture.width });
  const rendered = await context.renderAsync().finally(() => {
    context.release();
    drawing.release();
  });
  const saved = await rendered
    .saveAsync({ format: SaveFormat.PNG })
    .finally(() => rendered.release());
  const file = new File(saved.uri);
  const target = new File(folder, picture.name);
  // A run that was called off may have finished this one meanwhile.
  if (target.exists) file.delete();
  else await file.move(target);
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
  const missing = teamActivityPictures(design, wardrobe).filter(
    (picture) => !new File(folder, picture.name).exists,
  );
  for (let index = 0; index < missing.length; index += DRAWN_AT_ONCE) {
    if (!isCurrent()) return null;
    const batch = missing.slice(index, index + DRAWN_AT_ONCE);
    await Promise.all(batch.map((picture) => drawPicture(picture, folder)));
  }
  return folder.uri.replace(/\/$/, "");
}

/** Other sets stay until the new one is in use, so the card never points at missing pictures. */
export function removeOldTeamActivityPictures(current: string) {
  for (const entry of sharedFolder()?.list() ?? []) {
    if (entry instanceof Directory && entry.uri.replace(/\/$/, "") !== current) entry.delete();
  }
}
