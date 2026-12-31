import type { TeamMood, TeamOutfit, TeamTopper } from "../team.ts";
import {
  armsBehind,
  garmentOf,
  mix,
  sleeveColor,
  type TeamCloth,
  type TeamGarment,
  type TeamSketch,
} from "./wardrobe.ts";

/** Soft, round invented creatures in roomy clothes. */
function buildTopper(
  topper: TeamTopper,
  body: string,
  shade: string,
  hi: string,
  ink: string,
): string {
  switch (topper) {
    case "phones":
      return [
        `<path d="M18 45 C17 11 83 11 82 45" fill="none" stroke="${shade}" stroke-width="5.6" stroke-linecap="round"/>`,
        `<path d="M21 40 C21 15 79 15 79 40" fill="none" stroke="${hi}" stroke-opacity="0.45" stroke-width="1.8" stroke-linecap="round"/>`,
        `<rect x="11.5" y="36" width="10" height="19" rx="5" fill="${shade}" stroke="${ink}" stroke-width="1.4"/>`,
        `<rect x="18.2" y="38.5" width="3.5" height="14" rx="1.6" fill="#2B2533"/>`,
        `<rect x="78.5" y="36" width="10" height="19" rx="5" fill="${shade}" stroke="${ink}" stroke-width="1.4"/>`,
        `<rect x="78.3" y="38.5" width="3.5" height="14" rx="1.6" fill="#2B2533"/>`,
      ].join("");

    case "cap":
      return [
        `<path d="M23 31 C24 12 76 12 77 31 C65 26 35 26 23 31 Z" fill="${shade}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>`,
        `<circle cx="50" cy="14" r="2.4" fill="${body}" stroke="${ink}" stroke-width="1"/>`,
        `<path d="M44 26 C62 23.5 80 25 88 30.5 C84 34.5 66 33.5 44 30.5 Z" fill="${mix(shade, "#1B1624", 0.25)}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
        `<path d="M50 27.8 C64 26.8 76 27.5 83 30" fill="none" stroke="${hi}" stroke-opacity="0.38" stroke-width="1.1"/>`,
      ].join("");

    case "bun":
      return [
        `<circle cx="50" cy="8.5" r="10" fill="${shade}" stroke="${ink}" stroke-width="1.4"/>`,
        `<path d="M43 6 C46 1.5 54 1.5 57 6" fill="none" stroke="${hi}" stroke-opacity="0.45" stroke-width="1.6" stroke-linecap="round"/>`,
        `<path d="M36 18 Q50 21.5 64 18" fill="none" stroke="#F0D088" stroke-width="3.2" stroke-linecap="round"/>`,
        `<circle cx="62" cy="17" r="2.1" fill="#F6DEA2" stroke="${ink}" stroke-width="0.9"/>`,
      ].join("");

    case "beanie":
      return [
        `<circle cx="50" cy="5.5" r="5.2" fill="${shade}" stroke="${ink}" stroke-width="1.3"/>`,
        `<path d="M21 31 C22 8 78 8 79 31 Z" fill="${shade}" stroke="${ink}" stroke-width="1.4"/>`,
        `<path d="M35 13 C33 19 33 24 33 27 M50 10 V27 M65 13 C67 19 67 24 67 27" fill="none" stroke="${hi}" stroke-opacity="0.35" stroke-width="1.4" stroke-linecap="round"/>`,
        `<rect x="18" y="24.5" width="64" height="9.5" rx="4.8" fill="${mix(body, "#FFFFFF", 0.26)}" stroke="${ink}" stroke-width="1.4"/>`,
        `<path d="M27 26.5 V32 M36 26.5 V32 M45 26.5 V32 M55 26.5 V32 M64 26.5 V32 M73 26.5 V32" stroke="${shade}" stroke-opacity="0.5" stroke-width="1.3" stroke-linecap="round"/>`,
      ].join("");

    case "sprout":
      return [
        `<path d="M50 19.5 C49.5 12 49.5 7 50 4" fill="none" stroke="${shade}" stroke-width="3.2" stroke-linecap="round"/>`,
        `<path d="M50 5.5 C41 -4 28 -3 27 3 C31 10 42 10.5 50 5.5 Z" fill="${body}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
        `<path d="M50 5.5 C59 -4 72 -3 73 3 C69 10 58 10.5 50 5.5 Z" fill="${shade}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
        `<path d="M47 5 C41 2.5 35 2 31 2.8 M53 5 C59 2.5 65 2 69 2.8" fill="none" stroke="${hi}" stroke-opacity="0.55" stroke-width="1.1" stroke-linecap="round"/>`,
      ].join("");

    case "scarf":
      return [
        `<path d="M16 49 C15 18 30 13 50 13 C70 13 85 18 84 49 C82 60 73 67 64 70 L67 76 C56 79 44 79 33 76 L36 70 C27 67 18 60 16 49 Z" fill="${shade}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>`,
        `<path d="M25 20 Q50 16 75 20" fill="none" stroke="${hi}" stroke-opacity="0.35" stroke-width="1.5" stroke-linecap="round"/>`,
      ].join("");
  }
}

function buildFace(mood: TeamMood, body: string, shade: string, ink: string): string {
  const blush = `<ellipse cx="33" cy="53.5" rx="4.6" ry="2.5" fill="${body}" fill-opacity="0.28"/><ellipse cx="67" cy="53.5" rx="4.6" ry="2.5" fill="${body}" fill-opacity="0.28"/>`;
  const nose = `<ellipse cx="50" cy="50.2" rx="1.8" ry="1.2" fill="${shade}" fill-opacity="0.72"/>`;

  switch (mood) {
    case "working":
      return [
        blush,
        `<path d="M34 40.2 Q38.5 39.2 43 40.2 M57 40.2 Q61.5 39.2 66 40.2" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>`,
        `<circle cx="38.8" cy="48.2" r="3.6" fill="${ink}"/>`,
        `<circle cx="61.2" cy="48.2" r="3.6" fill="${ink}"/>`,
        `<circle cx="37.6" cy="46.9" r="1.25" fill="#FFFFFF"/>`,
        `<circle cx="60" cy="46.9" r="1.25" fill="#FFFFFF"/>`,
        `<path d="M46 55.6 Q50 58 54 55.6" fill="none" stroke="${ink}" stroke-width="1.9" stroke-linecap="round"/>`,
        nose,
      ].join("");

    case "ask":
      return [
        blush,
        `<path d="M33.5 38 Q38.5 35.2 43.5 38 M56.5 38 Q61.5 35.2 66.5 38" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>`,
        `<ellipse cx="38.8" cy="46.8" rx="4" ry="4.5" fill="${ink}"/>`,
        `<ellipse cx="61.2" cy="46.8" rx="4" ry="4.5" fill="${ink}"/>`,
        `<circle cx="40.2" cy="45" r="1.45" fill="#FFFFFF"/>`,
        `<circle cx="62.6" cy="45" r="1.45" fill="#FFFFFF"/>`,
        `<circle cx="37.6" cy="48.8" r="0.75" fill="#FFFFFF"/>`,
        `<circle cx="60" cy="48.8" r="0.75" fill="#FFFFFF"/>`,
        `<ellipse cx="50" cy="56.2" rx="2.8" ry="2.3" fill="${ink}"/>`,
        nose,
      ].join("");

    case "waiting":
      return [
        blush,
        `<path d="M34 40.5 H43 M57 40.5 H66" fill="none" stroke="${ink}" stroke-width="1.9" stroke-linecap="round"/>`,
        `<circle cx="40.2" cy="47.2" r="3.7" fill="${ink}"/>`,
        `<circle cx="62.6" cy="47.2" r="3.7" fill="${ink}"/>`,
        `<circle cx="41.4" cy="45.8" r="1.3" fill="#FFFFFF"/>`,
        `<circle cx="63.8" cy="45.8" r="1.3" fill="#FFFFFF"/>`,
        `<path d="M46.5 55.8 Q50 57.2 53.5 55.8" fill="none" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>`,
        nose,
      ].join("");

    case "done":
      return [
        `<ellipse cx="32.5" cy="52.5" rx="5.2" ry="2.8" fill="${body}" fill-opacity="0.36"/><ellipse cx="67.5" cy="52.5" rx="5.2" ry="2.8" fill="${body}" fill-opacity="0.36"/>`,
        `<path d="M33.5 39 Q39 36.5 44 39 M56 39 Q61 36.5 66.5 39" fill="none" stroke="${ink}" stroke-width="1.9" stroke-linecap="round"/>`,
        `<path d="M33.8 48.2 C36 42.5 42 42.5 44.2 48.2 M55.8 48.2 C58 42.5 64 42.5 66.2 48.2" fill="none" stroke="${ink}" stroke-width="2.9" stroke-linecap="round"/>`,
        `<path d="M44 54.5 Q50 60 56 54.5" fill="none" stroke="${ink}" stroke-width="2.1" stroke-linecap="round"/>`,
        nose,
      ].join("");

    case "failed":
      return [
        `<path d="M33.5 38.2 Q38.5 35.4 43.5 38.5 M56.5 41 H66" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>`,
        `<circle cx="40.2" cy="46.2" r="3.6" fill="${ink}"/>`,
        `<circle cx="62.6" cy="46.2" r="3.6" fill="${ink}"/>`,
        `<circle cx="39" cy="44.9" r="1.25" fill="#FFFFFF"/>`,
        `<circle cx="61.4" cy="44.9" r="1.25" fill="#FFFFFF"/>`,
        `<path d="M46.5 56.5 L53.5 55.4" fill="none" stroke="${ink}" stroke-width="1.9" stroke-linecap="round"/>`,
        nose,
      ].join("");
  }
}

function buildArmsAndProps(
  mood: TeamMood,
  sleeveFill: string,
  cuffFill: string,
  rimColor: string,
  body: string,
  ink: string,
) {
  const rimAttr = `stroke="${rimColor}" stroke-opacity="0.48" stroke-width="1.2"`;
  let leftArm = "";
  let rightArm = "";
  let frontProp = "";

  if (mood === "working") {
    leftArm = [
      `<path d="M25 75 C16 80 15 91 22 96 L35 96 L36 89 L25 88 C24 84 26 79 28 77 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
    ].join("");
    rightArm = [
      `<path d="M75 75 C84 80 85 91 78 96 L65 96 L64 89 L75 88 C76 84 74 79 72 77 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
    ].join("");
    frontProp = [
      `<path d="M35 84.5 Q42.5 83 50 85.2 Q57.5 83 65 84.5 V96.5 Q57.5 95 50 97 Q42.5 95 35 96.5 Z" fill="#FAF5EA" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
      `<line x1="50" y1="85.2" x2="50" y2="96.8" stroke="#B6AB9A" stroke-width="1.2"/>`,
      `<line x1="38.5" y1="88.5" x2="47" y2="88.5" stroke="#9B9284" stroke-width="1.3" stroke-linecap="round"/>`,
      `<line x1="38.5" y1="92" x2="45.5" y2="92" stroke="#B6AB9A" stroke-width="1.3" stroke-linecap="round"/>`,
      `<rect class="team-cursor" x="53.5" y="88" width="7" height="3.4" rx="1.4" fill="#63DFB6" stroke="${ink}" stroke-width="0.7"/>`,
      `<ellipse cx="35.5" cy="92" rx="4.2" ry="3.8" fill="${body}" stroke="${ink}" stroke-width="1.25"/>`,
      `<line x1="62" y1="92" x2="56" y2="86.5" stroke="#E5B75E" stroke-width="2.2" stroke-linecap="round"/>`,
      `<ellipse cx="64.5" cy="92" rx="4.2" ry="3.8" fill="${body}" stroke="${ink}" stroke-width="1.25"/>`,
    ].join("");
  } else if (mood === "ask") {
    leftArm = [
      `<path d="M25 75 C16 81 14 95 17 107 L25.5 107 C25 97 26 86 29 79 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
      `<path d="M16.8 98 C16.2 90 17.8 82 22 77" fill="none" ${rimAttr} stroke-linecap="round"/>`,
      `<ellipse cx="21" cy="109" rx="4.4" ry="4.2" fill="${body}" stroke="${ink}" stroke-width="1.25"/>`,
    ].join("");
    rightArm = [
      `<g class="team-wave">`,
      `<path d="M74 75 C84 74 90 64 91.5 52 L99.5 53.5 C97.5 70 87 82 74 84 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
      `<path d="M84 71 C89 65 92 59 93 53" fill="none" ${rimAttr} stroke-linecap="round"/>`,
      `<line x1="91" y1="53" x2="99" y2="54.5" stroke="${cuffFill}" stroke-width="2.4" stroke-linecap="round"/>`,
      `<path d="M91 52 C88.5 49.5 87.5 46.8 89.2 45.2 C90.6 44 92 45.5 92.6 46.8 C92.8 42.5 95.8 40.5 98.5 41.5 C101 42.5 101.5 47 99.5 50.8 C98 53 94 53.5 91 52 Z" fill="${body}" stroke="${ink}" stroke-width="1.25" stroke-linejoin="round"/>`,
      `</g>`,
    ].join("");
  } else if (mood === "done") {
    leftArm = [
      `<path d="M25 75 C16 81 14 93 18 101 L26 99 C23.5 92 25 84 28.5 79 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
      `<ellipse cx="20.5" cy="101.5" rx="4.4" ry="4.2" fill="${body}" stroke="${ink}" stroke-width="1.25"/>`,
    ].join("");
    rightArm = [
      `<path d="M75 75 C82 78 86 85 88 89 L92 77 L98.5 79.5 L92.5 93.5 C91 96.5 85.5 97 82.5 94 C78.5 89 75 83 72 80 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
      `<path d="M91.5 76.5 C90 73.5 91.5 69.5 95 69.5 C98 69.5 99.8 73 98.5 76.2 C97.2 78.5 93.5 78.5 91.5 76.5 Z" fill="${body}" stroke="${ink}" stroke-width="1.25"/>`,
    ].join("");
  } else if (mood === "failed") {
    leftArm = [
      `<path d="M25 75 C16 80 16 92 23 97 L46 97.5 L46 90 L26 89.5 C25 85 26 80 28 78 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
      `<ellipse cx="48" cy="93.8" rx="4.4" ry="3.8" fill="${body}" stroke="${ink}" stroke-width="1.25"/>`,
    ].join("");
    rightArm = [
      `<path d="M75 75 C83 79 84.5 90.5 78.5 94.5 Q75.5 96.2 73 92.5 L62.5 73 L69 70.5 L77.5 85 C78.5 82.5 77 79.5 75 78.5 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
      `<ellipse cx="61.5" cy="70.5" rx="4.6" ry="4.1" fill="${body}" stroke="${ink}" stroke-width="1.25"/>`,
    ].join("");
  } else {
    leftArm = [
      `<path d="M25 75 C15 82 14 96 19 107 L27 106 C24.5 97 25.5 87 29 79 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
      `<path d="M16.5 97 C15.8 89 17.5 82 22 77" fill="none" ${rimAttr} stroke-linecap="round"/>`,
      `<ellipse cx="23.5" cy="108" rx="4.4" ry="4.1" fill="${body}" stroke="${ink}" stroke-width="1.25"/>`,
    ].join("");
    rightArm = [
      `<path d="M75 75 C85 82 86 96 81 107 L73 106 C75.5 97 74.5 87 71 79 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
      `<path d="M83.5 97 C84.2 89 82.5 82 78 77" fill="none" ${rimAttr} stroke-linecap="round"/>`,
      `<ellipse cx="76.5" cy="108" rx="4.4" ry="4.1" fill="${body}" stroke="${ink}" stroke-width="1.25"/>`,
    ].join("");
  }

  return { leftArm, rightArm, frontProp };
}

function buildLegs(
  outfit: TeamOutfit,
  style: TeamGarment,
  pal: TeamCloth,
  body: string,
  ink: string,
): string {
  const ground = `<ellipse cx="50" cy="142.5" rx="27" ry="3.4" fill="#000000" fill-opacity="0.16"/>`;
  const rim = pal.rim;

  if (outfit === "formal" && (style === "gown" || style === "drape")) {
    const skirtFill = style === "gown" ? pal.main : pal.light;
    const trimFill = style === "gown" ? pal.trim : body;
    return [
      ground,
      `<path d="M23 114 H77 L80 135 Q50 139 20 135 Z" fill="${skirtFill}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
      `<path d="M21 131 Q50 135 79 131" fill="none" stroke="${trimFill}" stroke-width="2.6"/>`,
      `<ellipse cx="37" cy="139" rx="7.5" ry="3.8" fill="#2A2633" stroke="${ink}" stroke-width="1.3"/>`,
      `<ellipse cx="63" cy="139" rx="7.5" ry="3.8" fill="#2A2633" stroke="${ink}" stroke-width="1.3"/>`,
    ].join("");
  }

  const pantFill =
    outfit === "formal"
      ? pal.main
      : outfit === "work"
        ? "#364256"
        : style === "dungarees"
          ? "#365378"
          : "#3E4B5E";
  const bootFill = outfit === "casual" ? "#F6F1E8" : "#2D2835";
  const soleFill = outfit === "casual" ? body : "#625C72";

  return [
    ground,
    `<path d="M27 114 H46 L44.5 133 H30.5 Z" fill="${pantFill}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
    `<path d="M54 114 H73 L69.5 133 H55.5 Z" fill="${pantFill}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
    `<line x1="29" y1="116" x2="31.5" y2="131.5" stroke="${rim}" stroke-opacity="0.45" stroke-width="1.2"/>`,
    `<line x1="71" y1="116" x2="68.5" y2="131.5" stroke="${rim}" stroke-opacity="0.45" stroke-width="1.2"/>`,
    `<path d="M30 132 H45 V139.2 C45 142 26.5 142 26.5 138 C26.5 134.5 28.2 132.5 30 132 Z" fill="${bootFill}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
    `<path d="M55 132 H70 C71.8 132.5 73.5 134.5 73.5 138 C73.5 142 55 142 55 139.2 Z" fill="${bootFill}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
    `<line x1="27.5" y1="140" x2="44.5" y2="140" stroke="${soleFill}" stroke-width="2" stroke-linecap="round"/>`,
    `<line x1="55.5" y1="140" x2="72.5" y2="140" stroke="${soleFill}" stroke-width="2" stroke-linecap="round"/>`,
  ].join("");
}

function buildOutfitTorso(
  outfit: TeamOutfit,
  style: TeamGarment,
  pal: TeamCloth,
  body: string,
  shade: string,
  ink: string,
): string {
  const torsoPath =
    "M36 68 C27 71 21 79 19 95 L18 112 C18 118 24 120 33 120 H67 C76 120 82 118 82 112 L81 95 C79 79 73 71 64 68 Z";
  const rimStroke = pal.rim;
  const outerRim = `<path d="M21.5 85 C23.5 75 29 70.5 36 69.2 M64 69.2 C71 70.5 76.5 75 78.5 85 M19.5 96 L19.2 111 M80.5 96 L80.8 111" fill="none" stroke="${rimStroke}" stroke-opacity="0.52" stroke-width="1.35" stroke-linecap="round"/>`;

  if (outfit === "work") {
    if (style === "apron") {
      return [
        `<path d="${torsoPath}" fill="${pal.light}" stroke="${ink}" stroke-width="1.45"/>`,
        `<path d="M32 69 L35 81 H65 L68 69" fill="none" stroke="${pal.main}" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<path d="M29 79 H71 L76 119 H24 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
        `<circle cx="34.5" cy="82" r="2.2" fill="#ECC574" stroke="${ink}" stroke-width="0.9"/>`,
        `<circle cx="65.5" cy="82" r="2.2" fill="#ECC574" stroke="${ink}" stroke-width="0.9"/>`,
        `<rect x="37" y="85" width="26" height="12.5" rx="3" fill="${pal.trim}" stroke="${ink}" stroke-width="1.2"/>`,
        `<line x1="43" y1="85" x2="43" y2="80" stroke="${body}" stroke-width="2.6" stroke-linecap="round"/>`,
        `<line x1="56" y1="85" x2="57" y2="80.5" stroke="#F2D48E" stroke-width="2.2" stroke-linecap="round"/>`,
        `<line x1="26" y1="103" x2="74" y2="103" stroke="${shade}" stroke-width="2.4"/>`,
        outerRim,
      ].join("");
    }
    if (style === "overshirt") {
      return [
        `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.45"/>`,
        `<path d="M40 68 L50 79 L60 68 Z" fill="${pal.light}"/>`,
        `<path d="M37 68 L32 77 L45 78 L50 74 L55 78 L68 77 L63 68 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
        `<line x1="50" y1="75" x2="50" y2="119" stroke="${ink}" stroke-width="1.3"/>`,
        `<rect x="26" y="84" width="15" height="12" rx="2.8" fill="${pal.trim}" stroke="${ink}" stroke-width="1.15"/>`,
        `<rect x="59" y="84" width="15" height="12" rx="2.8" fill="${pal.trim}" stroke="${ink}" stroke-width="1.15"/>`,
        `<path d="M41 69 L50 86.5 L59 69" fill="none" stroke="${body}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<rect x="44" y="86.5" width="12" height="12.5" rx="2.4" fill="#FAF8F4" stroke="${ink}" stroke-width="1.2"/>`,
        `<rect x="46" y="89" width="8" height="3.2" rx="1" fill="${body}"/>`,
        `<line x1="46.5" y1="95" x2="53.5" y2="95" stroke="#9098AB" stroke-width="1.4" stroke-linecap="round"/>`,
        outerRim,
      ].join("");
    }
    if (style === "vest") {
      return [
        `<path d="${torsoPath}" fill="${pal.light}" stroke="${ink}" stroke-width="1.45"/>`,
        `<path d="M31 69 L43 79 H57 L69 69 L78 80 L79 117 H21 L22 80 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
        `<line x1="50" y1="79" x2="50" y2="117" stroke="${ink}" stroke-width="1.6"/>`,
        `<line x1="50" y1="79" x2="50" y2="117" stroke="#E8CA8B" stroke-opacity="0.72" stroke-width="1" stroke-dasharray="2.5 2"/>`,
        `<rect x="27" y="83.5" width="15.5" height="11.5" rx="2.4" fill="${pal.trim}" stroke="${ink}" stroke-width="1.1"/>`,
        `<line x1="27" y1="87" x2="42.5" y2="87" stroke="${ink}" stroke-width="1.1"/>`,
        `<rect x="57.5" y="83.5" width="15.5" height="11.5" rx="2.4" fill="${pal.trim}" stroke="${ink}" stroke-width="1.1"/>`,
        `<line x1="57.5" y1="87" x2="73" y2="87" stroke="${ink}" stroke-width="1.1"/>`,
        `<rect x="59" y="77" width="8.5" height="3.2" rx="1.2" fill="${body}"/>`,
        outerRim,
      ].join("");
    }
    return [
      `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.45"/>`,
      `<path d="M37 68 Q50 77 63 68 L65 74 Q50 81 35 74 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
      `<path d="M57 77 V119" stroke="${ink}" stroke-width="1.4"/>`,
      `<circle cx="59.5" cy="83" r="1.9" fill="#EBC574" stroke="${ink}" stroke-width="0.9"/>`,
      `<circle cx="59.5" cy="92" r="1.9" fill="#EBC574" stroke="${ink}" stroke-width="0.9"/>`,
      `<circle cx="59.5" cy="101" r="1.9" fill="#EBC574" stroke="${ink}" stroke-width="0.9"/>`,
      `<rect x="27" y="84" width="18" height="12.5" rx="3" fill="${pal.trim}" stroke="${ink}" stroke-width="1.15"/>`,
      `<line x1="27" y1="87.5" x2="45" y2="87.5" stroke="${body}" stroke-width="2.5"/>`,
      `<line x1="33" y1="84" x2="33" y2="79" stroke="#FAF6EE" stroke-width="2.2" stroke-linecap="round"/>`,
      outerRim,
    ].join("");
  }

  if (outfit === "formal") {
    if (style === "tuxedo") {
      return [
        `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.45"/>`,
        `<path d="M39 68 L50 94 L61 68 Z" fill="#FAF8F4" stroke="${ink}" stroke-width="1"/>`,
        `<path d="M39 68 L29 78 L36 82 L33 86 L50 95 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
        `<path d="M61 68 L71 78 L64 82 L67 86 L50 95 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
        `<path d="M41 71.5 L49 74.8 L41 78 Z M59 71.5 L51 74.8 L59 78 Z" fill="${body}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/>`,
        `<rect x="48" y="72.8" width="4" height="4.2" rx="1.2" fill="${shade}" stroke="${ink}" stroke-width="0.9"/>`,
        `<path d="M59 86.5 L69 86.5 L67 82 L61 84.5 Z" fill="${body}" stroke="${ink}" stroke-width="0.9"/>`,
        `<line x1="58.5" y1="87" x2="69.5" y2="87" stroke="#FAF8F4" stroke-width="1.2"/>`,
        `<circle cx="50" cy="102" r="1.9" fill="${pal.light}"/><circle cx="50" cy="111" r="1.9" fill="${pal.light}"/>`,
        outerRim,
      ].join("");
    }
    if (style === "waistcoat") {
      return [
        `<path d="${torsoPath}" fill="#FAF7F2" stroke="${ink}" stroke-width="1.45"/>`,
        `<path d="M31 69 L50 88 L69 69 L78 80 L79 116 L50 120 L21 116 L22 80 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
        `<path d="M39 68 L44.5 76 L50 72 L55.5 76 L61 68 Z" fill="#FFFFFF" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/>`,
        `<path d="M47.8 72.5 H52.2 L54 84 L50 88 L46 84 Z" fill="${body}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/>`,
        `<path d="M33 70 L50 88 L67 70" fill="none" stroke="${pal.trim}" stroke-width="2.2"/>`,
        `<circle cx="50" cy="94" r="1.7" fill="#ECC97E"/><circle cx="50" cy="102.5" r="1.7" fill="#ECC97E"/><circle cx="50" cy="111" r="1.7" fill="#ECC97E"/>`,
        `<path d="M51 102.5 Q61 108 72 101" fill="none" stroke="#ECC97E" stroke-width="1.5" stroke-linecap="round"/>`,
        outerRim,
      ].join("");
    }
    if (style === "mandarin") {
      return [
        `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.45"/>`,
        `<path d="M25 78 Q33 72 41 70.5 M59 70.5 Q67 72 75 78" fill="none" stroke="${body}" stroke-width="2.5" stroke-linecap="round"/>`,
        `<path d="M39 66.5 H61 V75 Q50 77.5 39 75 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
        `<line x1="40.5" y1="69.5" x2="59.5" y2="69.5" stroke="${body}" stroke-width="1.5"/>`,
        `<line x1="50" y1="75.5" x2="50" y2="119" stroke="${ink}" stroke-width="1.3"/>`,
        `<path d="M41.5 82 H58.5 M41.5 90 H58.5 M41.5 98 H58.5 M41.5 106 H58.5" stroke="#ECC97E" stroke-width="2" stroke-linecap="round"/>`,
        `<circle cx="50" cy="82" r="2" fill="${body}"/><circle cx="50" cy="90" r="2" fill="${body}"/><circle cx="50" cy="98" r="2" fill="${body}"/>`,
        outerRim,
      ].join("");
    }
    if (style === "drape") {
      return [
        `<path d="${torsoPath}" fill="${pal.light}" stroke="${ink}" stroke-width="1.45"/>`,
        `<path d="M39 67 H61 V74 Q50 77 39 74 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.2"/>`,
        `<path d="M27 71 L43 69.5 L80 107 L79 119 H62 L21 82 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>`,
        `<path d="M32 71.5 L78 115" fill="none" stroke="${body}" stroke-width="3.6"/>`,
        `<path d="M36 70 L79 111" fill="none" stroke="#ECC97E" stroke-width="1.4"/>`,
        `<path d="M25 78 L66 118" fill="none" stroke="#ECC97E" stroke-width="1.3"/>`,
        outerRim,
      ].join("");
    }
    return [
      `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.45"/>`,
      `<path d="M34 69 C30 80 38 91 54 99 L50 103 C28 91 22 81 26 73 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
      `<path d="M66 69 C70 80 62 91 46 99 L50 103 C72 91 78 81 74 73 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
      `<path d="M40 68 L50 85 L60 68 Z" fill="${pal.light}"/>`,
      `<ellipse cx="50" cy="90.5" rx="4.8" ry="3.6" fill="#ECC97E" stroke="${ink}" stroke-width="1"/>`,
      `<circle cx="50" cy="90.5" r="2.1" fill="${body}"/>`,
      outerRim,
    ].join("");
  }
  if (style === "hoodie") {
    return [
      `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.45"/>`,
      `<path d="M29 71 C34 83 66 83 71 71 C63 66 37 66 29 71 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>`,
      `<path d="M44 79 C43 86 43 91 43.5 95.5 M56 79 C57 86 57 91 56.5 95.5" fill="none" stroke="#FAF6EE" stroke-width="2.3" stroke-linecap="round"/>`,
      `<line x1="43.5" y1="93" x2="43.5" y2="96" stroke="${body}" stroke-width="2.8" stroke-linecap="round"/>`,
      `<line x1="56.5" y1="93" x2="56.5" y2="96" stroke="${body}" stroke-width="2.8" stroke-linecap="round"/>`,
      `<path d="M32 102 H68 L71 116 H29 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
      outerRim,
    ].join("");
  }
  if (style === "knit") {
    return [
      `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.45"/>`,
      `<path d="M35 69 Q50 80 65 69" fill="none" stroke="${pal.trim}" stroke-width="6.2" stroke-linecap="round"/>`,
      `<path d="M35 69 Q50 80 65 69" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round"/>`,
      `<rect x="21" y="82.5" width="58" height="13" fill="${pal.light}"/>`,
      `<line x1="21" y1="82.5" x2="79" y2="82.5" stroke="${body}" stroke-width="2.8"/>`,
      `<line x1="21" y1="95.5" x2="79" y2="95.5" stroke="${body}" stroke-width="2.8"/>`,
      `<path d="M24 89 L30.5 85 L37 89 L43.5 85 L50 89 L56.5 85 L63 89 L69.5 85 L76 89" fill="none" stroke="${shade}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`,
      `<rect x="20" y="113" width="60" height="6.8" rx="3" fill="${pal.trim}" stroke="${ink}" stroke-width="1.2"/>`,
      outerRim,
    ].join("");
  }
  if (style === "dungarees") {
    return [
      `<path d="${torsoPath}" fill="${pal.light}" stroke="${ink}" stroke-width="1.45"/>`,
      `<line x1="22" y1="77" x2="78" y2="77" stroke="${body}" stroke-width="2.5"/>`,
      `<line x1="20" y1="84" x2="80" y2="84" stroke="${body}" stroke-width="2.5"/>`,
      `<path d="M33 69 V82 M67 69 V82" stroke="#365378" stroke-width="6" stroke-linecap="round"/>`,
      `<path d="M29 80.5 H71 L80 101 L80 119 H20 L20 101 Z" fill="#365378" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
      `<circle cx="33.5" cy="83.5" r="2.4" fill="#ECC574" stroke="${ink}" stroke-width="0.9"/>`,
      `<circle cx="66.5" cy="83.5" r="2.4" fill="#ECC574" stroke="${ink}" stroke-width="0.9"/>`,
      `<rect x="37" y="87" width="26" height="12" rx="3" fill="#4B6E99" stroke="${ink}" stroke-width="1.15"/>`,
      outerRim,
    ].join("");
  }
  return [
    `<path d="${torsoPath}" fill="${pal.light}" stroke="${ink}" stroke-width="1.45"/>`,
    `<circle cx="50" cy="86.5" r="5.2" fill="${body}" fill-opacity="0.9"/>`,
    `<circle cx="50" cy="86.5" r="2.3" fill="${pal.light}"/>`,
    `<path d="M36 68 C27 71 21 79 19 95 L18 119 H42 V87 L36 68 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
    `<path d="M64 68 C73 71 79 79 81 95 L82 119 H58 V87 L64 68 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>`,
    `<line x1="40.5" y1="87" x2="40.5" y2="118" stroke="${pal.trim}" stroke-width="2.8"/>`,
    `<line x1="59.5" y1="87" x2="59.5" y2="118" stroke="${pal.trim}" stroke-width="2.8"/>`,
    `<circle cx="40.5" cy="95" r="1.8" fill="#D4A472"/><circle cx="40.5" cy="105" r="1.8" fill="#D4A472"/>`,
    outerRim,
  ].join("");
}

export function drawCritter(sketch: TeamSketch): string {
  const { character, mood, legs, outfit, id: uid } = sketch;
  const { name, body, shade, topper } = character;
  const hi = mix(body, "#FFFFFF", 0.35);
  const ink = "#1E1926";
  const discTop = mix("#FCF7EF", body, 0.06);
  const discBot = mix("#F3EADF", body, 0.1);

  const { style, pal } = garmentOf(name, outfit);

  const defs = [
    `<defs>`,
    `<radialGradient id="${uid}_head" cx="0.38" cy="0.28" r="0.72">`,
    `<stop offset="0%" stop-color="${hi}"/>`,
    `<stop offset="48%" stop-color="${body}"/>`,
    `<stop offset="100%" stop-color="${shade}"/>`,
    `</radialGradient>`,
    `<linearGradient id="${uid}_disc" x1="0" y1="0" x2="0" y2="1">`,
    `<stop offset="0%" stop-color="${discTop}"/>`,
    `<stop offset="100%" stop-color="${discBot}"/>`,
    `</linearGradient>`,
    `</defs>`,
  ].join("");

  const legsMarkup = legs ? buildLegs(outfit, style, pal, body, ink) : "";
  const sleeveFill = sleeveColor(outfit, style, pal);
  const cuffFill = pal.trim;
  const { leftArm, rightArm, frontProp } = buildArmsAndProps(
    mood,
    sleeveFill,
    cuffFill,
    pal.rim,
    body,
    ink,
  );
  const torsoMarkup = buildOutfitTorso(outfit, style, pal, body, shade, ink);
  const neckMarkup = `<rect x="40" y="64" width="20" height="8" rx="4" fill="${shade}"/>`;

  const isScarf = topper === "scarf";
  const scarfBack = isScarf ? buildTopper("scarf", body, shade, hi, ink) : "";
  const scarfChinFold = isScarf
    ? `<path d="M27 63 C38 71 62 71 73 63 L70 73 C58 78 42 78 30 73 Z" fill="${body}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/><path d="M35 68 Q50 73 65 68" fill="none" stroke="${hi}" stroke-opacity="0.45" stroke-width="1.4" stroke-linecap="round"/>`
    : "";
  const nubEars = !isScarf
    ? [
        `<circle cx="23.5" cy="30" r="7.5" fill="${body}" stroke="${ink}" stroke-width="1.5"/>`,
        `<circle cx="24" cy="30.5" r="3.6" fill="${shade}"/>`,
        `<circle cx="76.5" cy="30" r="7.5" fill="${body}" stroke="${ink}" stroke-width="1.5"/>`,
        `<circle cx="76" cy="30.5" r="3.6" fill="${shade}"/>`,
      ].join("")
    : "";
  const headBase = [
    nubEars,
    `<path d="M50 18 C67.5 18 79.5 29 80.5 46.5 C81 60 69.5 70 50 70 C30.5 70 19 60 19.5 46.5 C20.5 29 32.5 18 50 18 Z" fill="url(#${uid}_head)" stroke="${ink}" stroke-width="1.6"/>`,
    `<path d="M35 23 Q50 19 65 23" fill="none" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="1.8" stroke-linecap="round"/>`,
  ].join("");

  const facialDisc = [
    `<path d="M50 33.5 C55 29.5 66 30.5 71 38.5 C75 45.5 74 57 67 62.5 C61 67 54 67.5 50 67.5 C46 67.5 39 67 33 62.5 C26 57 25 45.5 29 38.5 C34 30.5 45 29.5 50 33.5 Z" fill="url(#${uid}_disc)" stroke="${shade}" stroke-opacity="0.35" stroke-width="1"/>`,
    buildFace(mood, body, shade, ink),
  ].join("");

  const topLayer = !isScarf ? buildTopper(topper, body, shade, hi, ink) : "";
  const headTransform = mood === "failed" ? ` transform="rotate(-6 50 45)"` : "";
  const headGroup = `<g class="team-head"${headTransform}>${scarfBack}${headBase}${facialDisc}${scarfChinFold}${topLayer}</g>`;

  if (sketch.headOnly === true) return defs + headGroup;

  const behind = armsBehind(mood);
  return [
    defs,
    legsMarkup,
    behind ? leftArm + rightArm : "",
    torsoMarkup,
    !behind ? leftArm : "",
    neckMarkup,
    headGroup,
    !behind ? rightArm : "",
    frontProp,
  ].join("");
}
