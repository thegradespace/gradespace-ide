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

/** Tall porcelain figures in tailored clothes. */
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
        `<path d="M28 32 C27 4 73 4 72 32" fill="none" stroke="${shade}" stroke-width="4.4" stroke-linecap="round"/>`,
        `<path d="M30 29 C30 7 70 7 70 29" fill="none" stroke="${hi}" stroke-opacity="0.5" stroke-width="1.4" stroke-linecap="round"/>`,
        `<rect x="24" y="25" width="7.5" height="16.5" rx="3.8" fill="${shade}" stroke="${ink}" stroke-width="1.2"/>`,
        `<rect x="29" y="27" width="2.8" height="12.5" rx="1.2" fill="#2A3040"/>`,
        `<rect x="68.5" y="25" width="7.5" height="16.5" rx="3.8" fill="${shade}" stroke="${ink}" stroke-width="1.2"/>`,
        `<rect x="68.2" y="27" width="2.8" height="12.5" rx="1.2" fill="#2A3040"/>`,
        `<circle cx="26.8" cy="33.2" r="1.2" fill="${hi}" fill-opacity="0.8"/>`,
        `<circle cx="73.2" cy="33.2" r="1.2" fill="${hi}" fill-opacity="0.8"/>`,
      ].join("");

    case "cap":
      return [
        `<path d="M30 22 C31 6 69 6 70 22 C62 18.5 38 18.5 30 22 Z" fill="${shade}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
        `<path d="M39 10 Q50 7.5 61 10" fill="none" stroke="${hi}" stroke-opacity="0.45" stroke-width="1.3" stroke-linecap="round"/>`,
        `<circle cx="50" cy="7.5" r="2" fill="${body}" stroke="${ink}" stroke-width="0.9"/>`,
        `<path d="M46 17.5 C61 16 76 17 83 21.5 C80 24.5 65 24 46 21.8 Z" fill="${mix(shade, "#181C26", 0.25)}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
        `<path d="M50 19 C62 18.2 73 18.8 79 21" fill="none" stroke="${hi}" stroke-opacity="0.38" stroke-width="1"/>`,
      ].join("");

    case "bun":
      return [
        `<circle cx="50" cy="2" r="8.5" fill="${shade}" stroke="${ink}" stroke-width="1.2"/>`,
        `<path d="M44.5 0 C47 -4 53 -4 55.5 0" fill="none" stroke="${hi}" stroke-opacity="0.45" stroke-width="1.4" stroke-linecap="round"/>`,
        `<path d="M40 9.5 Q50 12 60 9.5" fill="none" stroke="#F0D39A" stroke-width="2.4" stroke-linecap="round"/>`,
        `<line x1="37" y1="3" x2="63" y2="1" stroke="#E8C785" stroke-width="1.4" stroke-linecap="round"/>`,
        `<circle cx="63.5" cy="1" r="1.8" fill="#F5DDA6"/>`,
      ].join("");

    case "beanie":
      return [
        `<circle cx="50" cy="0.5" r="4.3" fill="${shade}" stroke="${ink}" stroke-width="1.1"/>`,
        `<path d="M30 22 C31 3 69 3 70 22 Z" fill="${shade}" stroke="${ink}" stroke-width="1.2"/>`,
        `<path d="M40 7 C39 12 39 16 39 19 M50 4.5 V19 M60 7 C61 12 61 16 61 19" fill="none" stroke="${hi}" stroke-opacity="0.35" stroke-width="1.2" stroke-linecap="round"/>`,
        `<rect x="28" y="16" width="44" height="8" rx="4" fill="${mix(body, "#FFFFFF", 0.24)}" stroke="${ink}" stroke-width="1.2"/>`,
        `<path d="M35 17.5 V22.5 M42 17.5 V22.5 M50 17.5 V22.5 M58 17.5 V22.5 M65 17.5 V22.5" stroke="${shade}" stroke-opacity="0.55" stroke-width="1.1" stroke-linecap="round"/>`,
      ].join("");

    case "sprout":
      return [
        `<path d="M50 10.5 C49.5 4.5 49.5 0 50 -3" fill="none" stroke="${shade}" stroke-width="2.6" stroke-linecap="round"/>`,
        `<path d="M50 -1.5 C43 -10 32 -9.5 31 -4.5 C34.5 2 43.5 2.5 50 -1.5 Z" fill="${body}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/>`,
        `<path d="M50 -1.5 C57 -10 68 -9.5 69 -4.5 C65.5 2 56.5 2.5 50 -1.5 Z" fill="${shade}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/>`,
        `<path d="M47 -2 C42 -4 37 -4.5 34 -4 M53 -2 C58 -4 63 -4.5 66 -4" fill="none" stroke="${hi}" stroke-opacity="0.55" stroke-width="1" stroke-linecap="round"/>`,
      ].join("");

    case "scarf":
      return [
        `<path d="M29 36 C28 10 38 6 50 6 C62 6 72 10 71 36 C70 48 64 56 57 59 L61 66 C54 68.5 46 68.5 39 66 L43 59 C36 56 30 48 29 36 Z" fill="${shade}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
        `<path d="M35 12 Q50 8.5 65 12" fill="none" stroke="${hi}" stroke-opacity="0.38" stroke-width="1.3" stroke-linecap="round"/>`,
      ].join("");
  }
}

function buildFace(mood: TeamMood, body: string, shade: string, ink: string): string {
  const blush = `<ellipse cx="39" cy="39" rx="3" ry="1.6" fill="${body}" fill-opacity="0.26"/><ellipse cx="61" cy="39" rx="3" ry="1.6" fill="${body}" fill-opacity="0.26"/>`;
  const nose = `<path d="M50 34.5 V37.2" stroke="${shade}" stroke-opacity="0.45" stroke-width="1.2" stroke-linecap="round"/>`;

  switch (mood) {
    case "working":
      return [
        blush,
        `<path d="M38 27.5 Q41.5 26.8 45 27.5 M55 27.5 Q58.5 26.8 62 27.5" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linecap="round"/>`,
        `<ellipse cx="42" cy="34.8" rx="2.6" ry="2.7" fill="${ink}"/>`,
        `<ellipse cx="58" cy="34.8" rx="2.6" ry="2.7" fill="${ink}"/>`,
        `<circle cx="41.3" cy="33.9" r="0.9" fill="#FFFFFF"/>`,
        `<circle cx="57.3" cy="33.9" r="0.9" fill="#FFFFFF"/>`,
        `<path d="M46.5 42.5 Q50 44.6 53.5 42.5" fill="none" stroke="${ink}" stroke-width="1.6" stroke-linecap="round"/>`,
        nose,
      ].join("");

    case "ask":
      return [
        blush,
        `<path d="M37.5 26 Q41.5 23.8 45.5 26 M54.5 26 Q58.5 23.8 62.5 26" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linecap="round"/>`,
        `<ellipse cx="42" cy="33.5" rx="2.9" ry="3.4" fill="${ink}"/>`,
        `<ellipse cx="58" cy="33.5" rx="2.9" ry="3.4" fill="${ink}"/>`,
        `<circle cx="43" cy="32.2" r="1.1" fill="#FFFFFF"/>`,
        `<circle cx="59" cy="32.2" r="1.1" fill="#FFFFFF"/>`,
        `<circle cx="41.2" cy="34.8" r="0.55" fill="#FFFFFF"/>`,
        `<circle cx="57.2" cy="34.8" r="0.55" fill="#FFFFFF"/>`,
        `<ellipse cx="50" cy="43" rx="2.3" ry="1.9" fill="${ink}"/>`,
        nose,
      ].join("");

    case "waiting":
      return [
        blush,
        `<path d="M38 27.5 H45 M55 27.5 H62" fill="none" stroke="${ink}" stroke-width="1.6" stroke-linecap="round"/>`,
        `<circle cx="43.2" cy="33.8" r="2.7" fill="${ink}"/>`,
        `<circle cx="59.2" cy="33.8" r="2.7" fill="${ink}"/>`,
        `<circle cx="44" cy="32.8" r="0.95" fill="#FFFFFF"/>`,
        `<circle cx="60" cy="32.8" r="0.95" fill="#FFFFFF"/>`,
        `<path d="M47 42.8 Q50 43.8 53 42.8" fill="none" stroke="${ink}" stroke-width="1.5" stroke-linecap="round"/>`,
        nose,
      ].join("");

    case "done":
      return [
        `<ellipse cx="38.5" cy="38.5" rx="3.4" ry="1.9" fill="${body}" fill-opacity="0.34"/><ellipse cx="61.5" cy="38.5" rx="3.4" ry="1.9" fill="${body}" fill-opacity="0.34"/>`,
        `<path d="M38 26.5 Q42 24.5 45.5 26.5 M54.5 26.5 Q58 24.5 62 26.5" fill="none" stroke="${ink}" stroke-width="1.6" stroke-linecap="round"/>`,
        `<path d="M38.2 34.8 C39.8 30.6 44.2 30.6 45.8 34.8 M54.2 34.8 C55.8 30.6 60.2 30.6 61.8 34.8" fill="none" stroke="${ink}" stroke-width="2.3" stroke-linecap="round"/>`,
        `<path d="M45 41.8 Q50 46.5 55 41.8" fill="none" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>`,
        nose,
      ].join("");

    case "failed":
      return [
        `<path d="M37.5 25.5 Q41.5 23.2 45.5 25.8 M54.5 27.8 H62" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linecap="round"/>`,
        `<circle cx="43.2" cy="33" r="2.7" fill="${ink}"/>`,
        `<circle cx="59.2" cy="33" r="2.7" fill="${ink}"/>`,
        `<circle cx="42.4" cy="32" r="0.95" fill="#FFFFFF"/>`,
        `<circle cx="58.4" cy="32" r="0.95" fill="#FFFFFF"/>`,
        `<path d="M47 43.2 L53 42.2" fill="none" stroke="${ink}" stroke-width="1.6" stroke-linecap="round"/>`,
        nose,
      ].join("");
  }
}

function buildArmsAndProps(
  mood: TeamMood,
  sleeveFill: string,
  cuffFill: string,
  rimColor: string,
  handFill: string,
  body: string,
  ink: string,
) {
  const rimAttr = `stroke="${rimColor}" stroke-opacity="0.45" stroke-width="1"`;
  let leftArm = "";
  let rightArm = "";
  let frontProp = "";

  if (mood === "working") {
    leftArm = [
      `<path d="M33 68 C25 72 24 84 29 90 L38 90 L39 84 L32 83 C31 79 33 74 35 72 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
    ].join("");
    rightArm = [
      `<path d="M67 68 C75 72 76 84 71 90 L62 90 L61 84 L68 83 C69 79 67 74 65 72 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
    ].join("");
    frontProp = [
      `<rect x="37" y="81.5" width="26" height="15" rx="2.5" fill="#1C2130" stroke="#7E8BA8" stroke-width="1.2"/>`,
      `<rect x="39.5" y="83.8" width="21" height="10.4" rx="1.2" fill="#2A3147"/>`,
      `<line x1="42" y1="87" x2="52" y2="87" stroke="#A6B4D4" stroke-width="1.3" stroke-linecap="round"/>`,
      `<line x1="42" y1="90.5" x2="49" y2="90.5" stroke="#7684A6" stroke-width="1.3" stroke-linecap="round"/>`,
      `<rect class="team-cursor" x="53.5" y="89" width="5" height="2.6" rx="1" fill="#8BF5D0"/>`,
      `<ellipse cx="37.5" cy="89" rx="3.2" ry="3.6" fill="${handFill}" stroke="${ink}" stroke-width="1.1"/>`,
      `<line x1="59.5" y1="89.5" x2="54.5" y2="84.5" stroke="#E9CA86" stroke-width="1.8" stroke-linecap="round"/>`,
      `<ellipse cx="62" cy="89.5" rx="3.3" ry="3.5" fill="${handFill}" stroke="${ink}" stroke-width="1.1"/>`,
    ].join("");
  } else if (mood === "ask") {
    leftArm = [
      `<path d="M33 68 C26 73 24 88 26 101 L31.5 101 C31.5 90 32.5 79 35.5 72 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
      `<path d="M26 98.5 H31.5" stroke="${cuffFill}" stroke-width="2"/>`,
      `<path d="M26.2 101 C25.5 104 26.8 107.5 29 107.5 C31.2 107.5 32 104 31.2 101 Z" fill="${handFill}" stroke="${ink}" stroke-width="1.1"/>`,
    ].join("");
    rightArm = [
      `<g class="team-wave">`,
      `<path d="M67 68 C77 67 84 58 87.5 45 L93.5 46.5 C90 62 81 74 68 76 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
      `<path d="M77 64 C83 59 86.5 52 88.2 46" fill="none" ${rimAttr} stroke-linecap="round"/>`,
      `<line x1="87.2" y1="46.5" x2="93.2" y2="48" stroke="${cuffFill}" stroke-width="2.2" stroke-linecap="round"/>`,
      `<path d="M88 45.5 C86.5 42.5 85 40.5 86.2 39 C87.3 37.8 89 39.2 90 40.8 L90.8 34.5 C91.2 32.5 93.8 32.5 94.5 34.5 L95.5 38.5 C97 38.5 97.5 41.5 96.2 44.5 C95 46.8 92 47.2 88 45.5 Z" fill="${handFill}" stroke="${ink}" stroke-width="1.15" stroke-linejoin="round"/>`,
      `</g>`,
    ].join("");
  } else if (mood === "done") {
    leftArm = [
      `<path d="M33 68 C26 73 24 88 26 101 L31.5 101 C31.5 90 32.5 79 35.5 72 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
      `<path d="M26.2 101 C25.5 104 26.8 107.5 29 107.5 C31.2 107.5 32 104 31.2 101 Z" fill="${handFill}" stroke="${ink}" stroke-width="1.1"/>`,
    ].join("");
    rightArm = [
      `<path d="M67 68 C74 71 78 78 81 82 L86.5 69 L92 71.5 L85.5 86.5 C84 89.5 79.5 90 77 87.5 C73 83 70 76 66.5 73 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
      `<line x1="86.5" y1="70.5" x2="91.5" y2="72.5" stroke="${cuffFill}" stroke-width="2" stroke-linecap="round"/>`,
      `<path d="M87.5 69.5 C86.5 67 86.8 63 89.2 62.5 C91.2 62 93.2 64 93 67 C92.8 69.5 90.5 71 87.5 69.5 Z" fill="${handFill}" stroke="${ink}" stroke-width="1.15"/>`,
    ].join("");
  } else if (mood === "failed") {
    leftArm = [
      `<path d="M33 68 C25 73 25 84 31 89 L52 89 L52 83 L34 83 C32 79 33 74 35 72 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
      `<ellipse cx="53.5" cy="86" rx="3.4" ry="2.8" fill="${handFill}" stroke="${ink}" stroke-width="1.1"/>`,
    ].join("");
    rightArm = [
      `<path d="M67 68 C75 72 76.5 82.5 70.5 86.5 Q68 88 66 84.5 L57.5 63 L62.8 60.5 L70.5 77.5 C71.5 75 70 72 67 71 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
      `<path d="M55.5 60.5 C55 57.5 57.5 55.5 60 56.5 C62 57.5 62.8 60 61.5 62 C60 63.5 56.5 62.8 55.5 60.5 Z" fill="${handFill}" stroke="${ink}" stroke-width="1.15"/>`,
    ].join("");
  } else {
    leftArm = [
      `<path d="M33 68 C26 73 24 88 26 101 L31.5 101 C31.5 90 32.5 79 35.5 72 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
      `<path d="M25.8 89 C25.2 81 26.8 74 31 70" fill="none" ${rimAttr} stroke-linecap="round"/>`,
      `<path d="M26 98.5 H31.5" stroke="${cuffFill}" stroke-width="2"/>`,
      `<path d="M26.2 101 C25.5 104 26.8 107.5 29 107.5 C31.2 107.5 32 104 31.2 101 Z" fill="${handFill}" stroke="${ink}" stroke-width="1.1"/>`,
    ].join("");
    rightArm = [
      `<path d="M67 68 C74 73 76 88 74 101 L68.5 101 C68.5 90 67.5 79 64.5 72 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
      `<path d="M74.2 89 C74.8 81 73.2 74 69 70" fill="none" ${rimAttr} stroke-linecap="round"/>`,
      `<path d="M68.5 98.5 H74" stroke="${cuffFill}" stroke-width="2"/>`,
      `<path d="M68.8 101 C68 104 68.8 107.5 71 107.5 C73.2 107.5 74.5 104 73.8 101 Z" fill="${handFill}" stroke="${ink}" stroke-width="1.1"/>`,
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
  const ground = `<ellipse cx="50" cy="142.5" rx="20" ry="2.6" fill="#000000" fill-opacity="0.15"/>`;
  const rim = pal.rim;

  if (outfit === "formal" && (style === "gown" || style === "drape")) {
    const skirtFill = style === "gown" ? pal.main : pal.light;
    const trimFill = style === "gown" ? pal.trim : body;
    return [
      ground,
      `<path d="M35 104 H65 L68 135 Q50 138 32 135 Z" fill="${skirtFill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
      `<path d="M34 108 L32.8 133 M66 108 L67.2 133" stroke="${rim}" stroke-opacity="0.45" stroke-width="1.1"/>`,
      `<path d="M32.5 131.5 Q50 134.5 67.5 131.5" fill="none" stroke="${trimFill}" stroke-width="2.2"/>`,
      `<path d="M37 136 H46 V141 C46 142 35.5 142 35.5 140 Z" fill="#2A2E3A" stroke="${ink}" stroke-width="1.1"/>`,
      `<path d="M54 136 H63 L64.5 140 C64.5 142 54 142 54 141 Z" fill="#2A2E3A" stroke="${ink}" stroke-width="1.1"/>`,
    ].join("");
  }

  const pantFill =
    outfit === "formal"
      ? pal.main
      : outfit === "work"
        ? "#354155"
        : style === "dungarees"
          ? "#365378"
          : "#3E4B60";
  const shoeFill = outfit === "casual" ? "#F4F0E8" : "#292D39";
  const shoeAccent = outfit === "casual" ? body : "#59637A";

  return [
    ground,
    `<path d="M35.5 104 H48 L46.5 136 H37.5 Z" fill="${pantFill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
    `<path d="M52 104 H64.5 L62.5 136 H53.5 Z" fill="${pantFill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
    `<line x1="36.5" y1="106" x2="38" y2="134.5" stroke="${rim}" stroke-opacity="0.48" stroke-width="1.1"/>`,
    `<line x1="63.5" y1="106" x2="62" y2="134.5" stroke="${rim}" stroke-opacity="0.48" stroke-width="1.1"/>`,
    `<path d="M37 135.5 H46.5 V140.8 C46.5 142 33.5 142 33 140 C33 137.5 35 136 37 135.5 Z" fill="${shoeFill}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
    `<path d="M53.5 135.5 H63 C65 136 67 137.5 67 140 C66.5 142 53.5 142 53.5 140.8 Z" fill="${shoeFill}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
    `<line x1="33.8" y1="140.6" x2="46" y2="140.6" stroke="${shoeAccent}" stroke-width="1.6" stroke-linecap="round"/>`,
    `<line x1="54" y1="140.6" x2="66.2" y2="140.6" stroke="${shoeAccent}" stroke-width="1.6" stroke-linecap="round"/>`,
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
    "M43 63 Q35 64 31 70 L33 106 Q33 109 37 109 H63 Q67 109 67 106 L69 70 Q65 64 57 63 Z";
  const rimStroke = pal.rim;
  const outerRim = `<path d="M32.2 71 Q35.5 65.2 43 64.2 M57 64.2 Q64.5 65.2 67.8 71 M32.5 74 L33.8 104 M67.5 74 L66.2 104" fill="none" stroke="${rimStroke}" stroke-opacity="0.52" stroke-width="1.2" stroke-linecap="round"/>`;

  if (outfit === "work") {
    if (style === "apron") {
      return [
        `<path d="${torsoPath}" fill="${pal.light}" stroke="${ink}" stroke-width="1.3"/>`,
        `<path d="M42 63 L50 71 L58 63" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
        `<path d="M37 64 L39.5 76 H60.5 L63 64" fill="none" stroke="${pal.main}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<path d="M35.5 74.5 H64.5 L66.5 109 H33.5 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
        `<circle cx="39" cy="77" r="1.8" fill="#E9C373" stroke="${ink}" stroke-width="0.8"/>`,
        `<circle cx="61" cy="77" r="1.8" fill="#E9C373" stroke="${ink}" stroke-width="0.8"/>`,
        `<rect x="41" y="81" width="18" height="10.5" rx="1.8" fill="${pal.trim}" stroke="${ink}" stroke-width="1.1"/>`,
        `<line x1="45.5" y1="81" x2="45.5" y2="76" stroke="${body}" stroke-width="2.2" stroke-linecap="round"/>`,
        `<line x1="53" y1="81" x2="54.2" y2="76.5" stroke="#F0D088" stroke-width="2" stroke-linecap="round"/>`,
        `<line x1="34.5" y1="96" x2="65.5" y2="96" stroke="${shade}" stroke-width="2"/>`,
        outerRim,
      ].join("");
    }
    if (style === "overshirt") {
      return [
        `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.3"/>`,
        `<path d="M44 63 L50 74 L56 63 Z" fill="${pal.light}"/>`,
        `<path d="M42 63 L37 70.5 L46 72 L50 68 L54 72 L63 70.5 L58 63 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/>`,
        `<line x1="50" y1="69" x2="50" y2="108" stroke="${ink}" stroke-width="1.1"/>`,
        `<rect x="34.5" y="79" width="10.5" height="9.5" rx="1.5" fill="${pal.trim}" stroke="${ink}" stroke-width="1"/>`,
        `<rect x="55" y="79" width="10.5" height="9.5" rx="1.5" fill="${pal.trim}" stroke="${ink}" stroke-width="1"/>`,
        `<path d="M44 64 L50 82 L56 64" fill="none" stroke="${body}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<rect x="45" y="82" width="10" height="11.5" rx="1.8" fill="#FAF8F4" stroke="${ink}" stroke-width="1.1"/>`,
        `<rect x="46.8" y="84.2" width="6.4" height="2.8" rx="0.8" fill="${body}"/>`,
        `<line x1="47" y1="89.5" x2="53" y2="89.5" stroke="#8C96AA" stroke-width="1.2" stroke-linecap="round"/>`,
        outerRim,
      ].join("");
    }
    if (style === "vest") {
      return [
        `<path d="${torsoPath}" fill="${pal.light}" stroke="${ink}" stroke-width="1.3"/>`,
        `<path d="M43 63 L50 71 L57 63" fill="none" stroke="${ink}" stroke-width="1.2"/>`,
        `<path d="M36 64 L45.5 74 H54.5 L64 64 L68 72 L66.5 107 H33.5 L32 72 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
        `<line x1="50" y1="74" x2="50" y2="107" stroke="${ink}" stroke-width="1.4"/>`,
        `<line x1="50" y1="74" x2="50" y2="107" stroke="#E6C98B" stroke-opacity="0.7" stroke-width="0.9" stroke-dasharray="2.2 2"/>`,
        `<rect x="35.5" y="78" width="11" height="9.5" rx="1.5" fill="${pal.trim}" stroke="${ink}" stroke-width="1"/>`,
        `<line x1="35.5" y1="81" x2="46.5" y2="81" stroke="${ink}" stroke-width="1"/>`,
        `<rect x="53.5" y="78" width="11" height="9.5" rx="1.5" fill="${pal.trim}" stroke="${ink}" stroke-width="1"/>`,
        `<line x1="53.5" y1="81" x2="64.5" y2="81" stroke="${ink}" stroke-width="1"/>`,
        `<rect x="55.5" y="72.5" width="7" height="2.8" rx="1" fill="${body}"/>`,
        outerRim,
      ].join("");
    }
    return [
      `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.3"/>`,
      `<path d="M42 63 H58 L57 69 C52.5 71 47.5 71 43 69 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.1"/>`,
      `<path d="M55 71 V108" stroke="${ink}" stroke-width="1.3"/>`,
      `<circle cx="57" cy="76" r="1.5" fill="#E9C373" stroke="${ink}" stroke-width="0.8"/>`,
      `<circle cx="57" cy="84" r="1.5" fill="#E9C373" stroke="${ink}" stroke-width="0.8"/>`,
      `<circle cx="57" cy="92" r="1.5" fill="#E9C373" stroke="${ink}" stroke-width="0.8"/>`,
      `<rect x="35.5" y="78" width="13" height="10.5" rx="1.8" fill="${pal.trim}" stroke="${ink}" stroke-width="1"/>`,
      `<line x1="35.5" y1="81" x2="48.5" y2="81" stroke="${body}" stroke-width="2"/>`,
      `<line x1="39.5" y1="78" x2="39.5" y2="73.5" stroke="#FAF6EE" stroke-width="1.8" stroke-linecap="round"/>`,
      outerRim,
    ].join("");
  }

  if (outfit === "formal") {
    if (style === "tuxedo") {
      return [
        `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.3"/>`,
        `<path d="M43 63 L50 88 L57 63 Z" fill="#FAF8F4" stroke="${ink}" stroke-width="0.9"/>`,
        `<path d="M43 63 L36 72 L40.5 76 L38 79.5 L50 89 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/>`,
        `<path d="M57 63 L64 72 L59.5 76 L62 79.5 L50 89 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/>`,
        `<path d="M43.5 66 L49 68.8 L43.5 71.5 Z M56.5 66 L51 68.8 L56.5 71.5 Z" fill="${body}" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/>`,
        `<rect x="48.4" y="67" width="3.2" height="3.6" rx="1" fill="${shade}" stroke="${ink}" stroke-width="0.8"/>`,
        `<path d="M56 80 L63 80 L61.5 76 L57.5 78 Z" fill="${body}" stroke="${ink}" stroke-width="0.8"/>`,
        `<line x1="55.5" y1="80.5" x2="63.5" y2="80.5" stroke="#FAF8F4" stroke-width="1.1"/>`,
        `<circle cx="50" cy="94" r="1.5" fill="${pal.light}"/><circle cx="50" cy="102" r="1.5" fill="${pal.light}"/>`,
        outerRim,
      ].join("");
    }
    if (style === "waistcoat") {
      return [
        `<path d="${torsoPath}" fill="#FAF8F4" stroke="${ink}" stroke-width="1.3"/>`,
        `<path d="M37 64 L50 83 L63 64 L67 72 L65.5 107 L50 110 L34.5 107 L33 72 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
        `<path d="M43 63 L46.5 70 L50 66.5 L53.5 70 L57 63 Z" fill="#FFFFFF" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/>`,
        `<path d="M48.2 67 H51.8 L53 79 L50 83 L47 79 Z" fill="${body}" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/>`,
        `<path d="M38.5 65 L50 83 L61.5 65" fill="none" stroke="${pal.trim}" stroke-width="1.8"/>`,
        `<circle cx="50" cy="88" r="1.4" fill="#EBC87B"/><circle cx="50" cy="95.5" r="1.4" fill="#EBC87B"/><circle cx="50" cy="103" r="1.4" fill="#EBC87B"/>`,
        `<path d="M51 95.5 Q58 99.5 63.5 94.5" fill="none" stroke="#EBC87B" stroke-width="1.2" stroke-linecap="round"/>`,
        outerRim,
      ].join("");
    }
    if (style === "mandarin") {
      return [
        `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.3"/>`,
        `<path d="M32.5 71 Q38 66 44 65 M56 65 Q62 66 67.5 71" fill="none" stroke="${body}" stroke-width="2" stroke-linecap="round"/>`,
        `<path d="M42.5 61.5 H57.5 V69 Q50 71 42.5 69 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
        `<line x1="43.5" y1="64" x2="56.5" y2="64" stroke="${body}" stroke-width="1.4"/>`,
        `<line x1="50" y1="70" x2="50" y2="108" stroke="${ink}" stroke-width="1.2"/>`,
        `<path d="M43.5 76 H56.5 M43.5 83.5 H56.5 M43.5 91 H56.5 M43.5 98.5 H56.5" stroke="#EBC87B" stroke-width="1.6" stroke-linecap="round"/>`,
        `<circle cx="50" cy="76" r="1.6" fill="${body}"/><circle cx="50" cy="83.5" r="1.6" fill="${body}"/><circle cx="50" cy="91" r="1.6" fill="${body}"/>`,
        outerRim,
      ].join("");
    }
    if (style === "drape") {
      return [
        `<path d="${torsoPath}" fill="${pal.light}" stroke="${ink}" stroke-width="1.3"/>`,
        `<path d="M42.5 62 H57.5 V68.5 Q50 70.5 42.5 68.5 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.1"/>`,
        `<line x1="44" y1="65.2" x2="56" y2="65.2" stroke="#EBC87B" stroke-width="1.2"/>`,
        `<path d="M34 65 L45 64 L68 98 L67 109 L56 109 L31.5 74 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
        `<path d="M37.5 66 L66.5 106" fill="none" stroke="${body}" stroke-width="3"/>`,
        `<path d="M40.5 65 L67.5 102" fill="none" stroke="#EBC87B" stroke-width="1.2"/>`,
        `<path d="M33 71 L59.5 108" fill="none" stroke="#EBC87B" stroke-width="1.1"/>`,
        outerRim,
      ].join("");
    }
    return [
      `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.3"/>`,
      `<path d="M39 63 C36 74 41 83 53 91 L50 95 C35 84 31 75 33.5 67 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/>`,
      `<path d="M61 63 C64 74 59 83 47 91 L50 95 C65 84 69 75 66.5 67 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/>`,
      `<path d="M43.5 63 L50 78 L56.5 63 Z" fill="${pal.light}"/>`,
      `<ellipse cx="50" cy="83.5" rx="3.8" ry="2.8" fill="#EBC87B" stroke="${ink}" stroke-width="0.9"/>`,
      `<circle cx="50" cy="83.5" r="1.6" fill="${body}"/>`,
      outerRim,
    ].join("");
  }
  if (style === "hoodie") {
    return [
      `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.3"/>`,
      `<path d="M37 64 C39 74 61 74 63 64 C58 61.5 42 61.5 37 64 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
      `<path d="M46 71.5 C45.2 78 45 83 45.5 87.5 M54 71.5 C54.8 78 55 83 54.5 87.5" fill="none" stroke="#F8F5EE" stroke-width="1.8" stroke-linecap="round"/>`,
      `<line x1="45.5" y1="86" x2="45.5" y2="88.5" stroke="${body}" stroke-width="2.2" stroke-linecap="round"/>`,
      `<line x1="54.5" y1="86" x2="54.5" y2="88.5" stroke="${body}" stroke-width="2.2" stroke-linecap="round"/>`,
      `<path d="M38 94 H62 L63.5 106 H36.5 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/>`,
      outerRim,
    ].join("");
  }
  if (style === "knit") {
    return [
      `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.3"/>`,
      `<path d="M41 63 Q50 71 59 63" fill="none" stroke="${pal.trim}" stroke-width="4.5" stroke-linecap="round"/>`,
      `<path d="M41 63 Q50 71 59 63" fill="none" stroke="${ink}" stroke-width="1.1" stroke-linecap="round"/>`,
      `<rect x="32.2" y="76" width="35.6" height="10.5" fill="${pal.light}"/>`,
      `<line x1="32.2" y1="76" x2="67.8" y2="76" stroke="${body}" stroke-width="2.2"/>`,
      `<line x1="32.2" y1="86.5" x2="67.8" y2="86.5" stroke="${body}" stroke-width="2.2"/>`,
      `<path d="M34 81.2 L38.5 78 L43 81.2 L47.5 78 L52 81.2 L56.5 78 L61 81.2 L65.5 78" fill="none" stroke="${shade}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
      `<rect x="33" y="103" width="34" height="5.5" rx="1.8" fill="${pal.trim}" stroke="${ink}" stroke-width="1"/>`,
      outerRim,
    ].join("");
  }
  if (style === "dungarees") {
    return [
      `<path d="${torsoPath}" fill="${pal.light}" stroke="${ink}" stroke-width="1.3"/>`,
      `<line x1="32" y1="71" x2="68" y2="71" stroke="${body}" stroke-width="2"/>`,
      `<line x1="32" y1="77.5" x2="68" y2="77.5" stroke="${body}" stroke-width="2"/>`,
      `<path d="M38 64 V76 M62 64 V76" stroke="#365378" stroke-width="4.4" stroke-linecap="round"/>`,
      `<path d="M36 74.5 H64 L67 93 L67 109 H33 L33 93 Z" fill="#365378" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
      `<circle cx="38" cy="77" r="1.9" fill="#E9C373" stroke="${ink}" stroke-width="0.8"/>`,
      `<circle cx="62" cy="77" r="1.9" fill="#E9C373" stroke="${ink}" stroke-width="0.8"/>`,
      `<rect x="41.5" y="80.5" width="17" height="10" rx="1.8" fill="#4B6E99" stroke="${ink}" stroke-width="1"/>`,
      outerRim,
    ].join("");
  }
  return [
    `<path d="${torsoPath}" fill="${pal.light}" stroke="${ink}" stroke-width="1.3"/>`,
    `<path d="M42 63 Q50 69 58 63" fill="none" stroke="${ink}" stroke-width="1.2"/>`,
    `<circle cx="50" cy="79" r="3.8" fill="${body}" fill-opacity="0.9"/>`,
    `<circle cx="50" cy="79" r="1.6" fill="${pal.light}"/>`,
    `<path d="M41 63 L31 70 L33 109 H43.5 V80 L41 63 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
    `<path d="M59 63 L69 70 L67 109 H56.5 V80 L59 63 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
    `<line x1="42.5" y1="80" x2="42.5" y2="108" stroke="${pal.trim}" stroke-width="2.2"/>`,
    `<line x1="57.5" y1="80" x2="57.5" y2="108" stroke="${pal.trim}" stroke-width="2.2"/>`,
    `<circle cx="42.5" cy="87" r="1.4" fill="#CE9E6E"/><circle cx="42.5" cy="96" r="1.4" fill="#CE9E6E"/>`,
    outerRim,
  ].join("");
}

export function drawFigurine(sketch: TeamSketch): string {
  const { character, mood, legs, outfit, id: uid } = sketch;
  const { name, body, shade, topper } = character;
  const hi = mix(body, "#FFFFFF", 0.36);
  const ink = "#1B1F2E";
  const skinTop = mix(body, "#FDF8F2", 0.62);
  const skinBot = mix(body, "#EFE5DA", 0.54);
  const handFill = mix(body, "#FAF3EA", 0.44);

  const { style, pal } = garmentOf(name, outfit);

  const defs = [
    `<defs>`,
    `<linearGradient id="${uid}_skin" x1="0" y1="0" x2="0" y2="1">`,
    `<stop offset="0%" stop-color="${skinTop}"/>`,
    `<stop offset="100%" stop-color="${skinBot}"/>`,
    `</linearGradient>`,
    `<linearGradient id="${uid}_crown" x1="0" y1="0" x2="0" y2="1">`,
    `<stop offset="0%" stop-color="${hi}"/>`,
    `<stop offset="45%" stop-color="${body}"/>`,
    `<stop offset="100%" stop-color="${shade}"/>`,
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
    handFill,
    body,
    ink,
  );
  const torsoMarkup = buildOutfitTorso(outfit, style, pal, body, shade, ink);
  const neckMarkup = [
    `<rect x="45.5" y="49" width="9" height="17" rx="3.5" fill="${mix(body, "#E6D9CC", 0.45)}" stroke="${ink}" stroke-width="1.2"/>`,
  ].join("");

  const isScarf = topper === "scarf";
  const scarfBack = isScarf ? buildTopper("scarf", body, shade, hi, ink) : "";
  const scarfChinFold = isScarf
    ? `<path d="M36 51 C43 58 57 58 64 51 L61 62 C54 66 46 66 39 62 Z" fill="${body}" stroke="${ink}" stroke-width="1.15" stroke-linejoin="round"/><path d="M40 56 Q50 61 60 56" fill="none" stroke="${hi}" stroke-opacity="0.45" stroke-width="1.2" stroke-linecap="round"/>`
    : "";
  const ears = !isScarf
    ? `<ellipse cx="31.5" cy="34" rx="3.2" ry="4.6" fill="${handFill}" stroke="${ink}" stroke-width="1.2"/><ellipse cx="68.5" cy="34" rx="3.2" ry="4.6" fill="${handFill}" stroke="${ink}" stroke-width="1.2"/>`
    : "";

  const crownSweep = !isScarf
    ? `<path d="M32 30 C31 15 39 9 50 9 C61 9 69 15 68 30 C64 21 57 18.5 50 18.5 C43 18.5 36 21 32 30 Z" fill="url(#${uid}_crown)" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/><path d="M39 14 Q50 10.8 61 14" fill="none" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="1.5" stroke-linecap="round"/>`
    : "";

  const headOval = [
    ears,
    `<path d="M50 9.5 C61.5 9.5 68 18.5 68 33 C68 45.5 60 53.5 50 53.5 C40 53.5 32 45.5 32 33 C32 18.5 38.5 9.5 50 9.5 Z" fill="url(#${uid}_skin)" stroke="${ink}" stroke-width="1.35"/>`,
    crownSweep,
    buildFace(mood, body, shade, ink),
  ].join("");

  const topLayer = !isScarf ? buildTopper(topper, body, shade, hi, ink) : "";
  const headTransform = mood === "failed" ? ` transform="rotate(-6 50 36)"` : "";
  const headGroup = `<g class="team-head"${headTransform}>${scarfBack}${headOval}${scarfChinFold}${topLayer}</g>`;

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
