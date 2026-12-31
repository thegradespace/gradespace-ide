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

/** Little metal robots with dial faces and brass joints. */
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
        `<path d="M16 32 C16 0 84 0 84 32" fill="none" stroke="#9AA5BA" stroke-width="2.4" stroke-linecap="round"/>`,
        `<path d="M19 30 C19 4 81 4 81 30" fill="none" stroke="${shade}" stroke-width="3.6" stroke-linecap="round"/>`,
        `<rect x="38" y="2.5" width="24" height="5" rx="2.5" fill="${shade}" stroke="${ink}" stroke-width="1.1"/>`,
        `<rect x="10.5" y="24" width="9.5" height="21" rx="3" fill="${shade}" stroke="${ink}" stroke-width="1.3"/>`,
        `<rect x="17.5" y="26.5" width="3" height="16" rx="1.2" fill="#2A2E3B"/>`,
        `<rect x="80" y="24" width="9.5" height="21" rx="3" fill="${shade}" stroke="${ink}" stroke-width="1.3"/>`,
        `<rect x="79.5" y="26.5" width="3" height="16" rx="1.2" fill="#2A2E3B"/>`,
        `<line x1="13" y1="29.5" x2="13" y2="39.5" stroke="${hi}" stroke-opacity="0.6" stroke-width="1.3" stroke-linecap="round"/>`,
        `<line x1="87" y1="29.5" x2="87" y2="39.5" stroke="${hi}" stroke-opacity="0.6" stroke-width="1.3" stroke-linecap="round"/>`,
      ].join("");

    case "cap":
      return [
        `<path d="M20 18 L24 6 Q50 1 76 6 L80 18 Z" fill="${shade}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
        `<path d="M35 5 V16 M65 5 V16" stroke="${hi}" stroke-opacity="0.28" stroke-width="1.2"/>`,
        `<rect x="46.5" y="1" width="7" height="3" rx="1.5" fill="${body}" stroke="${ink}" stroke-width="1"/>`,
        `<path d="M44 13.5 H87 C89 13.5 90 17 86 18.5 H44 Z" fill="${mix(shade, "#161A22", 0.25)}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
        `<line x1="48" y1="15.3" x2="83" y2="15.3" stroke="${hi}" stroke-opacity="0.38" stroke-width="1"/>`,
      ].join("");

    case "bun":
      return [
        `<circle cx="50" cy="2" r="9.2" fill="${shade}" stroke="${ink}" stroke-width="1.3"/>`,
        `<path d="M44 -1 Q50 -5 56 -1" fill="none" stroke="${hi}" stroke-opacity="0.45" stroke-width="1.5" stroke-linecap="round"/>`,
        `<rect x="37" y="9" width="26" height="4.2" rx="2" fill="#D9B56C" stroke="${ink}" stroke-width="1.1"/>`,
        `<line x1="34" y1="2.5" x2="66" y2="2.5" stroke="#E8C984" stroke-width="1.5" stroke-linecap="round"/>`,
        `<circle cx="66.5" cy="2.5" r="2" fill="#F2D79B"/>`,
      ].join("");

    case "beanie":
      return [
        `<circle cx="50" cy="-1" r="4.5" fill="${shade}" stroke="${ink}" stroke-width="1.2"/>`,
        `<path d="M19 19 C20 1 80 1 81 19 Z" fill="${shade}" stroke="${ink}" stroke-width="1.3"/>`,
        `<path d="M32 5 L30 16 M50 2 V16 M68 5 L70 16" stroke="${hi}" stroke-opacity="0.32" stroke-width="1.3" stroke-linecap="round"/>`,
        `<rect x="17" y="13.5" width="66" height="8.2" rx="3.6" fill="${mix(body, "#FFFFFF", 0.24)}" stroke="${ink}" stroke-width="1.3"/>`,
        `<path d="M25 15 V20 M35 15 V20 M45 15 V20 M55 15 V20 M65 15 V20 M75 15 V20" stroke="${shade}" stroke-opacity="0.5" stroke-width="1.2" stroke-linecap="round"/>`,
      ].join("");

    case "sprout":
      return [
        `<rect x="43" y="9.5" width="14" height="3.8" rx="1.6" fill="#D9B56C" stroke="${ink}" stroke-width="1.1"/>`,
        `<path d="M50 10 C50 4 50 1 50 -2" fill="none" stroke="${shade}" stroke-width="2.8" stroke-linecap="round"/>`,
        `<path d="M50 -0.5 C42 -9.5 30 -9 28 -3.5 C32 3 42 4 50 -0.5 Z" fill="${body}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
        `<path d="M50 -0.5 C58 -9.5 70 -9 72 -3.5 C68 3 58 4 50 -0.5 Z" fill="${shade}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
        `<path d="M47 -1 C41 -3.5 36 -4 32 -3.5 M53 -1 C59 -3.5 64 -4 68 -3.5" fill="none" stroke="${hi}" stroke-opacity="0.55" stroke-width="1.1" stroke-linecap="round"/>`,
      ].join("");

    case "scarf":
      return [
        `<path d="M16 42 L17 17 C18 7 31 5 50 5 C69 5 82 7 83 17 L84 42 C82 52 74 58 65 61 L68 68 C57 71 43 71 32 68 L35 61 C26 58 18 52 16 42 Z" fill="${shade}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
        `<path d="M22 14 Q50 9 78 14" fill="none" stroke="${hi}" stroke-opacity="0.35" stroke-width="1.4" stroke-linecap="round"/>`,
      ].join("");
  }
}

function buildDialFace(mood: TeamMood): string {
  const glow = "#FFF6E5";
  const soft = "#DDD2BE";
  const warmAmber = "#F5BA62";
  const mint = "#8CF2CA";

  switch (mood) {
    case "working":
      return [
        `<circle cx="38.5" cy="36.2" r="5.4" fill="none" stroke="${glow}" stroke-width="2.3"/>`,
        `<circle cx="38.5" cy="38" r="2.5" fill="${glow}"/>`,
        `<circle cx="37.6" cy="37.1" r="0.8" fill="#171C28" fill-opacity="0.35"/>`,
        `<circle cx="61.5" cy="36.2" r="5.4" fill="none" stroke="${glow}" stroke-width="2.3"/>`,
        `<circle cx="61.5" cy="38" r="2.5" fill="${glow}"/>`,
        `<circle cx="60.6" cy="37.1" r="0.8" fill="#171C28" fill-opacity="0.35"/>`,
        `<path d="M45 45 Q50 47.2 55 45" fill="none" stroke="${mint}" stroke-width="1.8" stroke-linecap="round"/>`,
      ].join("");

    case "ask":
      return [
        `<circle cx="38.5" cy="34.5" r="5.8" fill="none" stroke="${glow}" stroke-width="2.5"/>`,
        `<circle cx="38.5" cy="34.5" r="2.6" fill="${glow}"/>`,
        `<circle cx="61.5" cy="34.5" r="5.8" fill="none" stroke="${glow}" stroke-width="2.5"/>`,
        `<circle cx="61.5" cy="34.5" r="2.6" fill="${glow}"/>`,
        `<path d="M33 26 Q38.5 23.2 44 26 M56 26 Q61.5 23.2 67 26" fill="none" stroke="${warmAmber}" stroke-width="1.8" stroke-linecap="round"/>`,
        `<circle cx="50" cy="45" r="2.1" fill="${warmAmber}"/>`,
      ].join("");

    case "waiting":
      return [
        `<circle cx="38.5" cy="34.5" r="5.2" fill="none" stroke="${soft}" stroke-width="2.2"/>`,
        `<circle cx="40.3" cy="34.5" r="2.2" fill="${glow}"/>`,
        `<circle cx="61.5" cy="34.5" r="5.2" fill="none" stroke="${soft}" stroke-width="2.2"/>`,
        `<circle cx="63.3" cy="34.5" r="2.2" fill="${glow}"/>`,
        `<line x1="46.5" y1="45" x2="53.5" y2="45" stroke="${soft}" stroke-opacity="0.7" stroke-width="1.8" stroke-linecap="round"/>`,
      ].join("");

    case "done":
      return [
        `<path d="M32.5 37 C34.8 30.8 42.2 30.8 44.5 37" fill="none" stroke="${glow}" stroke-width="2.9" stroke-linecap="round"/>`,
        `<path d="M55.5 37 C57.8 30.8 65.2 30.8 67.5 37" fill="none" stroke="${glow}" stroke-width="2.9" stroke-linecap="round"/>`,
        `<path d="M44.5 43.8 Q50 47.8 55.5 43.8" fill="none" stroke="${mint}" stroke-width="2" stroke-linecap="round"/>`,
        `<circle cx="31.5" cy="42.5" r="1.7" fill="${warmAmber}" fill-opacity="0.65"/>`,
        `<circle cx="68.5" cy="42.5" r="1.7" fill="${warmAmber}" fill-opacity="0.65"/>`,
      ].join("");

    case "failed":
      return [
        `<circle cx="38.5" cy="34.5" r="5.8" fill="none" stroke="${glow}" stroke-width="2.3"/>`,
        `<circle cx="40.2" cy="33" r="2.3" fill="${glow}"/>`,
        `<path d="M33 26.2 Q38.5 24 44 26.2" fill="none" stroke="${warmAmber}" stroke-width="1.7" stroke-linecap="round"/>`,
        `<circle cx="61.5" cy="35" r="4.6" fill="none" stroke="${soft}" stroke-width="2.2"/>`,
        `<circle cx="63" cy="33.8" r="2.1" fill="${glow}"/>`,
        `<line x1="56.5" y1="28.2" x2="66.5" y2="28.2" stroke="${soft}" stroke-width="1.7" stroke-linecap="round"/>`,
        `<rect x="46.5" y="43.5" width="7" height="2.4" rx="1.2" fill="${warmAmber}"/>`,
      ].join("");
  }
}

function buildArmsAndProps(
  mood: TeamMood,
  sleeveFill: string,
  cuffFill: string,
  rimColor: string,
  body: string,
  shade: string,
  ink: string,
) {
  const brass = "#DCB86E";
  const steel = "#586278";
  const rimAttr = `stroke="${rimColor}" stroke-opacity="0.48" stroke-width="1.1"`;
  const mechHandDownL = [
    `<rect x="19" y="94.5" width="7.5" height="4.2" rx="1.2" fill="${brass}" stroke="${ink}" stroke-width="1.1"/>`,
    `<line x1="19.8" y1="96.6" x2="25.8" y2="96.6" stroke="${ink}" stroke-width="0.9"/>`,
    `<path d="M18.8 98.8 H26.8 L27.2 104.5 C27.2 106.5 24.5 106.5 24.2 104.5 V102 H21.4 V104.5 C21.1 106.5 18.4 106.5 18.4 104.5 Z" fill="${body}" stroke="${ink}" stroke-width="1.15" stroke-linejoin="round"/>`,
  ].join("");

  const mechHandDownR = [
    `<rect x="73.5" y="94.5" width="7.5" height="4.2" rx="1.2" fill="${brass}" stroke="${ink}" stroke-width="1.1"/>`,
    `<line x1="74.2" y1="96.6" x2="80.2" y2="96.6" stroke="${ink}" stroke-width="0.9"/>`,
    `<path d="M73.2 98.8 H81.2 L81.6 104.5 C81.6 106.5 78.9 106.5 78.6 104.5 V102 H75.8 V104.5 C75.5 106.5 72.8 106.5 72.8 104.5 Z" fill="${body}" stroke="${ink}" stroke-width="1.15" stroke-linejoin="round"/>`,
  ].join("");
  const shoulderRivets = `<circle cx="26.5" cy="72" r="2.2" fill="${brass}" stroke="${ink}" stroke-width="1"/><circle cx="73.5" cy="72" r="2.2" fill="${brass}" stroke="${ink}" stroke-width="1"/>`;

  let leftArm = "";
  let rightArm = "";
  let frontProp = "";

  if (mood === "working") {
    leftArm = [
      `<path d="M26 70 C17 73 16 85 22 91 L34 91.5 L35 84.5 L26 83.5 C25 79 27 75 29 73 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<rect x="33.5" y="84.5" width="3.5" height="7" rx="1" fill="${brass}" stroke="${ink}" stroke-width="1"/>`,
    ].join("");
    rightArm = [
      `<path d="M74 70 C83 73 84 85 78 91 L66 91.5 L65 84.5 L74 83.5 C75 79 73 75 71 73 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<rect x="63" y="84.5" width="3.5" height="7" rx="1" fill="${brass}" stroke="${ink}" stroke-width="1"/>`,
    ].join("");
    frontProp = [
      `<rect x="36" y="81.5" width="28" height="15" rx="2.5" fill="${steel}" stroke="${ink}" stroke-width="1.2"/>`,
      `<rect x="38.5" y="83.5" width="23" height="11" rx="1.5" fill="#171C28"/>`,
      `<path d="M40.5 89.5 L44 89.5 L46 86 L48.5 92 L51 89.5 L53 89.5" fill="none" stroke="#F5BA62" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`,
      `<rect class="team-cursor" x="54.5" y="87.5" width="5.2" height="3.6" rx="1" fill="#8CF2CA"/>`,
      `<rect x="34.5" y="85.5" width="4.5" height="5.5" rx="1.6" fill="${body}" stroke="${ink}" stroke-width="1.1"/>`,
      `<rect x="61" y="85.5" width="4.5" height="5.5" rx="1.6" fill="${body}" stroke="${ink}" stroke-width="1.1"/>`,
    ].join("");
  } else if (mood === "ask") {
    leftArm = [
      `<path d="M26 70 C18 74 17 86 19 95 L26.5 95 C26.5 86 27.5 78 30 73 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<path d="M18.8 89 C18.5 82 20 75 24 72" fill="none" ${rimAttr} stroke-linecap="round"/>`,
      mechHandDownL,
    ].join("");
    rightArm = [
      `<g class="team-wave">`,
      `<path d="M74 70 C84 69 90 59 92 46 L99.5 47.5 C97.5 64 88 76 74 79 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<path d="M84 67 C89 61 92 54 93 47" fill="none" ${rimAttr} stroke-linecap="round"/>`,
      `<rect x="91.5" y="43.5" width="8.2" height="4.2" rx="1.2" fill="${brass}" stroke="${ink}" stroke-width="1.1"/>`,
      `<path d="M91.8 43.5 L89.5 40 C88.8 38.5 90.5 37.2 91.8 38.5 L92.8 39.8 L93 34.5 C93.2 32.8 95.4 32.8 95.6 34.5 L95.8 38 L96.8 34.2 C97.2 32.8 99.4 33.2 99.4 35 L99.2 43.5 Z" fill="${body}" stroke="${ink}" stroke-width="1.15" stroke-linejoin="round"/>`,
      `</g>`,
    ].join("");
  } else if (mood === "done") {
    leftArm = [
      `<path d="M26 70 C18 74 17 86 19 95 L26.5 95 C26.5 86 27.5 78 30 73 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      mechHandDownL,
    ].join("");
    rightArm = [
      `<path d="M74 70 C81 73 84 78 86 83 Q87.5 85 88.5 82 L91.5 71.5 L98 73.8 L92 88.5 C90 92 84.5 92.2 81.8 89.2 C78 84.5 75 78 72 75 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<rect x="90.2" y="69" width="8" height="3.8" rx="1.1" fill="${brass}" stroke="${ink}" stroke-width="1.05"/>`,
      `<path d="M90.6 69 L90.3 63.2 C90.3 61.5 92.7 61.5 92.9 63.2 L93.3 65.5 L94.3 62.5 C94.7 61 97.3 61.5 97.3 63.5 L97.1 69 Z" fill="${body}" stroke="${ink}" stroke-width="1.15" stroke-linejoin="round"/>`,
    ].join("");
  } else if (mood === "failed") {
    leftArm = [
      `<path d="M26 70 C18 74 17 86 23 91 L46 91.5 L46 84.5 L26 84 C25 79 27 75 29 73 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<rect x="45" y="84.5" width="3.5" height="7" rx="1" fill="${brass}" stroke="${ink}" stroke-width="1"/>`,
      `<rect x="48" y="85" width="6" height="6" rx="2" fill="${body}" stroke="${ink}" stroke-width="1.15"/>`,
    ].join("");
    rightArm = [
      `<path d="M74 70 C82 74 83.5 85.5 77.5 89.5 Q75 91 72.5 87.5 L62.5 67 L68.5 64.5 L76.5 80.5 C77.8 78 76 75 74 74 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<rect x="61" y="63" width="7.2" height="3.6" rx="1" fill="${brass}" stroke="${ink}" stroke-width="1"/>`,
      `<rect x="59.2" y="58" width="7.8" height="5.4" rx="2" fill="${body}" stroke="${ink}" stroke-width="1.15"/>`,
    ].join("");
  } else {
    leftArm = [
      `<path d="M26 70 C18 74 17 86 19 95 L26.5 95 C26.5 86 27.5 78 30 73 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<path d="M18.8 89 C18.5 82 20 75 24 72" fill="none" ${rimAttr} stroke-linecap="round"/>`,
      mechHandDownL,
    ].join("");
    rightArm = [
      `<path d="M74 70 C82 74 83 86 81 95 L73.5 95 C73.5 86 72.5 78 70 73 Z" fill="${sleeveFill}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<path d="M81.2 89 C81.5 82 80 75 76 72" fill="none" ${rimAttr} stroke-linecap="round"/>`,
      mechHandDownR,
    ].join("");
  }

  return { leftArm, rightArm, frontProp, shoulderRivets };
}

function buildLegs(
  outfit: TeamOutfit,
  style: TeamGarment,
  pal: TeamCloth,
  body: string,
  ink: string,
): string {
  const ground = `<ellipse cx="50" cy="142.5" rx="25" ry="2.8" fill="#000000" fill-opacity="0.16"/>`;
  const brass = "#DCB86E";
  const steel = "#4A5368";
  const rim = pal.rim;

  if (outfit === "formal" && (style === "gown" || style === "drape")) {
    const skirtFill = style === "gown" ? pal.main : pal.light;
    const borderFill = style === "gown" ? pal.trim : body;
    return [
      ground,
      `<rect x="35" y="124" width="7" height="11" rx="1.5" fill="${steel}" stroke="${ink}" stroke-width="1.2"/>`,
      `<rect x="58" y="124" width="7" height="11" rx="1.5" fill="${steel}" stroke="${ink}" stroke-width="1.2"/>`,
      `<rect x="34" y="128" width="9" height="3.2" rx="1" fill="${brass}" stroke="${ink}" stroke-width="1"/>`,
      `<rect x="57" y="128" width="9" height="3.2" rx="1" fill="${brass}" stroke="${ink}" stroke-width="1"/>`,
      `<path d="M29 104 H71 L74 127 Q50 130 26 127 Z" fill="${skirtFill}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<path d="M26.5 123.5 Q50 126.5 73.5 123.5" fill="none" stroke="${borderFill}" stroke-width="2.4"/>`,
      `<path d="M31 134 H46 V140.5 C46 142 29 142 29 139.5 L30.5 135 Z" fill="#2B303E" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
      `<path d="M54 134 H69 L71 139.5 C71 142 54 142 54 140.5 Z" fill="#2B303E" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`,
      `<line x1="29.5" y1="140.5" x2="45.5" y2="140.5" stroke="#7A86A2" stroke-width="1.8" stroke-linecap="round"/>`,
      `<line x1="54.5" y1="140.5" x2="70.5" y2="140.5" stroke="#7A86A2" stroke-width="1.8" stroke-linecap="round"/>`,
    ].join("");
  }

  const pantFill =
    outfit === "formal"
      ? pal.main
      : outfit === "work"
        ? "#354257"
        : style === "dungarees"
          ? "#365378"
          : "#3D4A5E";
  const bootFill = outfit === "casual" ? "#F2EEE6" : "#2B303E";
  const soleFill = outfit === "casual" ? body : "#687490";

  return [
    ground,
    `<rect x="31" y="104" width="15" height="19" rx="2" fill="${pantFill}" stroke="${ink}" stroke-width="1.35"/>`,
    `<rect x="54" y="104" width="15" height="19" rx="2" fill="${pantFill}" stroke="${ink}" stroke-width="1.35"/>`,
    `<line x1="32.2" y1="106" x2="32.2" y2="121.5" stroke="${rim}" stroke-opacity="0.48" stroke-width="1.2"/>`,
    `<line x1="67.8" y1="106" x2="67.8" y2="121.5" stroke="${rim}" stroke-opacity="0.48" stroke-width="1.2"/>`,
    `<rect x="35" y="123" width="7" height="11.5" rx="1.2" fill="${steel}" stroke="${ink}" stroke-width="1.2"/>`,
    `<rect x="58" y="123" width="7" height="11.5" rx="1.2" fill="${steel}" stroke="${ink}" stroke-width="1.2"/>`,
    `<rect x="33.5" y="126.5" width="10" height="3.6" rx="1.2" fill="${brass}" stroke="${ink}" stroke-width="1.05"/>`,
    `<rect x="56.5" y="126.5" width="10" height="3.6" rx="1.2" fill="${brass}" stroke="${ink}" stroke-width="1.05"/>`,
    `<circle cx="38.5" cy="128.3" r="1.1" fill="${ink}"/>`,
    `<circle cx="61.5" cy="128.3" r="1.1" fill="${ink}"/>`,
    `<path d="M30.5 134 H46 V140.5 C46 142 28.5 142 28.5 139.5 L30 135 Z" fill="${bootFill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
    `<path d="M54 134 H69.5 L71.5 139.5 C71.5 142 54 142 54 140.5 Z" fill="${bootFill}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
    `<line x1="29.2" y1="140.5" x2="45.5" y2="140.5" stroke="${soleFill}" stroke-width="2" stroke-linecap="round"/>`,
    `<line x1="54.5" y1="140.5" x2="70.8" y2="140.5" stroke="${soleFill}" stroke-width="2" stroke-linecap="round"/>`,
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
    "M39 66 L25 69.5 L25 104 Q25 107.5 29 107.5 H71 Q75 107.5 75 104 L75 69.5 L61 66 Z";
  const rimStroke = pal.rim;
  const outerRim = `<path d="M26.2 70.5 L39 67.2 M61 67.2 L73.8 70.5 M26.2 73 V103 M73.8 73 V103" fill="none" stroke="${rimStroke}" stroke-opacity="0.54" stroke-width="1.3" stroke-linecap="round"/>`;

  if (outfit === "work") {
    if (style === "apron") {
      return [
        `<path d="${torsoPath}" fill="${pal.light}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
        `<path d="M33 67 L36 77 H64 L67 67" fill="none" stroke="${pal.main}" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<path d="M31 75.5 H69 L71 107.5 H29 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
        `<circle cx="35.5" cy="78.2" r="2.1" fill="#E8C272" stroke="${ink}" stroke-width="0.9"/>`,
        `<circle cx="64.5" cy="78.2" r="2.1" fill="#E8C272" stroke="${ink}" stroke-width="0.9"/>`,
        `<rect x="38" y="81.5" width="24" height="11.5" rx="1.8" fill="${pal.trim}" stroke="${ink}" stroke-width="1.15"/>`,
        `<line x1="44" y1="81.5" x2="44" y2="76.5" stroke="${body}" stroke-width="2.5" stroke-linecap="round"/>`,
        `<line x1="55" y1="81.5" x2="55" y2="77" stroke="#F0D088" stroke-width="2.1" stroke-linecap="round"/>`,
        `<line x1="30" y1="97" x2="70" y2="97" stroke="${shade}" stroke-width="2.1"/>`,
        outerRim,
      ].join("");
    }
    if (style === "overshirt") {
      return [
        `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
        `<path d="M42 66 L50 75 L58 66 Z" fill="${pal.light}"/>`,
        `<path d="M39 66 L34 73.5 L46 74.5 L50 70.5 L54 74.5 L66 73.5 L61 66 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.15" stroke-linejoin="round"/>`,
        `<line x1="50" y1="71" x2="50" y2="107" stroke="${ink}" stroke-width="1.2"/>`,
        `<rect x="29" y="80" width="13.5" height="10.5" rx="1.6" fill="${pal.trim}" stroke="${ink}" stroke-width="1.1"/>`,
        `<rect x="57.5" y="80" width="13.5" height="10.5" rx="1.6" fill="${pal.trim}" stroke="${ink}" stroke-width="1.1"/>`,
        `<path d="M42 67 L50 83 L58 67" fill="none" stroke="${body}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
        `<rect x="44" y="83" width="12" height="12" rx="1.8" fill="#FAF8F4" stroke="${ink}" stroke-width="1.15"/>`,
        `<rect x="46" y="85.5" width="8" height="3" rx="0.9" fill="${body}"/>`,
        `<line x1="46.5" y1="91" x2="53.5" y2="91" stroke="#8C95A8" stroke-width="1.3" stroke-linecap="round"/>`,
        outerRim,
      ].join("");
    }
    if (style === "vest") {
      return [
        `<path d="${torsoPath}" fill="${pal.light}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
        `<path d="M32 67 L44 75.5 H56 L68 67 L74 73 L73 106.5 H27 L26 73 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
        `<line x1="50" y1="75.5" x2="50" y2="106.5" stroke="${ink}" stroke-width="1.5"/>`,
        `<line x1="50" y1="75.5" x2="50" y2="106.5" stroke="#E8CA8B" stroke-opacity="0.72" stroke-width="0.9" stroke-dasharray="2.4 2"/>`,
        `<rect x="30" y="79.5" width="14" height="10.5" rx="1.6" fill="${pal.trim}" stroke="${ink}" stroke-width="1.1"/>`,
        `<line x1="30" y1="83" x2="44" y2="83" stroke="${ink}" stroke-width="1.05"/>`,
        `<rect x="56" y="79.5" width="14" height="10.5" rx="1.6" fill="${pal.trim}" stroke="${ink}" stroke-width="1.1"/>`,
        `<line x1="56" y1="83" x2="70" y2="83" stroke="${ink}" stroke-width="1.05"/>`,
        `<rect x="58" y="73.5" width="8" height="3" rx="1.1" fill="${body}"/>`,
        outerRim,
      ].join("");
    }
    return [
      `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<rect x="39" y="64.5" width="22" height="6.5" rx="1.8" fill="${pal.trim}" stroke="${ink}" stroke-width="1.15"/>`,
      `<line x1="50" y1="71" x2="50" y2="107" stroke="${ink}" stroke-width="1.4"/>`,
      `<rect x="48.2" y="73.5" width="3.6" height="4.8" rx="1" fill="#E8C272" stroke="${ink}" stroke-width="0.8"/>`,
      `<path d="M27 78 H73" stroke="${body}" stroke-width="2.5"/>`,
      `<rect x="30" y="82.5" width="14" height="10.5" rx="1.6" fill="${pal.trim}" stroke="${ink}" stroke-width="1.1"/>`,
      `<line x1="34" y1="82.5" x2="34" y2="78" stroke="#FAF6EE" stroke-width="2" stroke-linecap="round"/>`,
      outerRim,
    ].join("");
  }

  if (outfit === "formal") {
    if (style === "tuxedo") {
      return [
        `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
        `<path d="M40 66 L50 89 L60 66 Z" fill="#FAF8F4" stroke="${ink}" stroke-width="0.95"/>`,
        `<path d="M40 66 L31 74.5 L37 78.5 L34 82.5 L50 90 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.15" stroke-linejoin="round"/>`,
        `<path d="M60 66 L69 74.5 L63 78.5 L66 82.5 L50 90 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.15" stroke-linejoin="round"/>`,
        `<path d="M42 68.5 L49 71.5 L42 74.5 Z M58 68.5 L51 71.5 L58 74.5 Z" fill="${body}" stroke="${ink}" stroke-width="1.05" stroke-linejoin="round"/>`,
        `<rect x="48.2" y="69.5" width="3.6" height="3.8" rx="1" fill="${shade}" stroke="${ink}" stroke-width="0.85"/>`,
        `<path d="M58 82 L67 82 L65 77.5 L59.5 80 Z" fill="${body}" stroke="${ink}" stroke-width="0.85"/>`,
        `<line x1="57.5" y1="82.5" x2="67.5" y2="82.5" stroke="#FAF8F4" stroke-width="1.1"/>`,
        `<circle cx="50" cy="95" r="1.6" fill="${pal.light}"/><circle cx="50" cy="102" r="1.6" fill="${pal.light}"/>`,
        outerRim,
      ].join("");
    }
    if (style === "waistcoat") {
      return [
        `<path d="${torsoPath}" fill="#F7F5F0" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
        `<path d="M33 67 L50 84 L67 67 L73 72.5 L72 106 L50 109 L28 106 L27 72.5 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
        `<path d="M40 66 L45 73 L50 69 L55 73 L60 66 Z" fill="#FFFFFF" stroke="${ink}" stroke-width="1.05" stroke-linejoin="round"/>`,
        `<path d="M48 70 H52 L53.5 80.5 L50 84 L46.5 80.5 Z" fill="${body}" stroke="${ink}" stroke-width="1.05" stroke-linejoin="round"/>`,
        `<path d="M35 68 L50 84 L65 68" fill="none" stroke="${pal.trim}" stroke-width="2"/>`,
        `<circle cx="50" cy="89.5" r="1.5" fill="#EBC87B"/><circle cx="50" cy="96.5" r="1.5" fill="#EBC87B"/><circle cx="50" cy="103" r="1.5" fill="#EBC87B"/>`,
        `<path d="M51 96.5 Q60 101 68 95.5" fill="none" stroke="#EBC87B" stroke-width="1.3" stroke-linecap="round"/>`,
        outerRim,
      ].join("");
    }
    if (style === "mandarin") {
      return [
        `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
        `<path d="M27 72 L39 68 M61 68 L73 72" fill="none" stroke="${body}" stroke-width="2.4" stroke-linecap="round"/>`,
        `<rect x="40" y="64" width="20" height="7.5" rx="1.8" fill="${pal.trim}" stroke="${ink}" stroke-width="1.2"/>`,
        `<line x1="41.5" y1="66.8" x2="58.5" y2="66.8" stroke="${body}" stroke-width="1.4"/>`,
        `<line x1="50" y1="71.5" x2="50" y2="107" stroke="${ink}" stroke-width="1.2"/>`,
        `<path d="M42 77 H58 M42 84.5 H58 M42 92 H58 M42 99.5 H58" stroke="#EBC87B" stroke-width="1.8" stroke-linecap="round"/>`,
        `<circle cx="50" cy="77" r="1.8" fill="${body}"/><circle cx="50" cy="84.5" r="1.8" fill="${body}"/><circle cx="50" cy="92" r="1.8" fill="${body}"/>`,
        outerRim,
      ].join("");
    }
    if (style === "drape") {
      return [
        `<path d="${torsoPath}" fill="${pal.light}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
        `<rect x="40" y="64.5" width="20" height="6.5" rx="1.8" fill="${pal.main}" stroke="${ink}" stroke-width="1.15"/>`,
        `<path d="M29 68 L43 67 L75 97 L74 107.5 L60 107.5 L25 76 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`,
        `<path d="M34 68 L73 104.5" fill="none" stroke="${body}" stroke-width="3.2"/>`,
        `<path d="M37 67 L74 100.5" fill="none" stroke="#EBC87B" stroke-width="1.3"/>`,
        `<path d="M28 73 L64 107" fill="none" stroke="#EBC87B" stroke-width="1.2"/>`,
        outerRim,
      ].join("");
    }
    return [
      `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<path d="M36 66 C33 76 39 85 54 92 L50 96 C31 85 26 76 29 69 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.15" stroke-linejoin="round"/>`,
      `<path d="M64 66 C67 76 61 85 46 92 L50 96 C69 85 74 76 71 69 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.15" stroke-linejoin="round"/>`,
      `<path d="M41 66 L50 80 L59 66 Z" fill="${pal.light}"/>`,
      `<rect x="45.5" y="81.5" width="9" height="6" rx="2.2" fill="#EBC87B" stroke="${ink}" stroke-width="0.95"/>`,
      `<circle cx="50" cy="84.5" r="1.8" fill="${body}"/>`,
      outerRim,
    ].join("");
  }
  if (style === "hoodie") {
    return [
      `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<path d="M33 67 C36 76.5 64 76.5 67 67 C61 64 39 64 33 67 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.25" stroke-linejoin="round"/>`,
      `<path d="M45 73.5 V89 M55 73.5 V89" fill="none" stroke="#F8F5EE" stroke-width="2" stroke-linecap="round"/>`,
      `<line x1="45" y1="87" x2="45" y2="89.8" stroke="${body}" stroke-width="2.4" stroke-linecap="round"/>`,
      `<line x1="55" y1="87" x2="55" y2="89.8" stroke="${body}" stroke-width="2.4" stroke-linecap="round"/>`,
      `<path d="M34 94 H66 L68 106 H32 Z" fill="${pal.trim}" stroke="${ink}" stroke-width="1.15" stroke-linejoin="round"/>`,
      outerRim,
    ].join("");
  }
  if (style === "knit") {
    return [
      `<path d="${torsoPath}" fill="${pal.main}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<path d="M38 66 Q50 74 62 66" fill="none" stroke="${pal.trim}" stroke-width="4.8" stroke-linecap="round"/>`,
      `<path d="M38 66 Q50 74 62 66" fill="none" stroke="${ink}" stroke-width="1.15" stroke-linecap="round"/>`,
      `<rect x="26" y="77" width="48" height="11.5" fill="${pal.light}"/>`,
      `<line x1="26" y1="77" x2="74" y2="77" stroke="${body}" stroke-width="2.4"/>`,
      `<line x1="26" y1="88.5" x2="74" y2="88.5" stroke="${body}" stroke-width="2.4"/>`,
      `<path d="M28 82.8 L34 79.2 L40 82.8 L46 79.2 L52 82.8 L58 79.2 L64 82.8 L70 79.2" fill="none" stroke="${shade}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
      `<rect x="26" y="101.5" width="48" height="5.8" rx="1.8" fill="${pal.trim}" stroke="${ink}" stroke-width="1.05"/>`,
      outerRim,
    ].join("");
  }
  if (style === "dungarees") {
    return [
      `<path d="${torsoPath}" fill="${pal.light}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<line x1="26" y1="73" x2="74" y2="73" stroke="${body}" stroke-width="2.2"/>`,
      `<line x1="26" y1="79.5" x2="74" y2="79.5" stroke="${body}" stroke-width="2.2"/>`,
      `<path d="M34 67 V78.5 M66 67 V78.5" stroke="#365378" stroke-width="5.2" stroke-linecap="round"/>`,
      `<path d="M31 76.5 H69 L75 94 V107.5 H25 V94 Z" fill="#365378" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
      `<circle cx="34.5" cy="79" r="2.1" fill="#E8C272" stroke="${ink}" stroke-width="0.9"/>`,
      `<circle cx="65.5" cy="79" r="2.1" fill="#E8C272" stroke="${ink}" stroke-width="0.9"/>`,
      `<rect x="39" y="82.5" width="22" height="10.5" rx="1.8" fill="#4B6E99" stroke="${ink}" stroke-width="1.05"/>`,
      outerRim,
    ].join("");
  }
  return [
    `<path d="${torsoPath}" fill="${pal.light}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
    `<rect x="44" y="76" width="12" height="9.5" rx="2.2" fill="${body}" fill-opacity="0.9"/>`,
    `<line x1="47" y1="80.8" x2="53" y2="80.8" stroke="${pal.light}" stroke-width="1.9" stroke-linecap="round"/>`,
    `<path d="M38 66 L25 69.5 L25 107.5 H42 V82 L38 66 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
    `<path d="M62 66 L75 69.5 L75 107.5 H58 V82 L62 66 Z" fill="${pal.main}" stroke="${ink}" stroke-width="1.35" stroke-linejoin="round"/>`,
    `<line x1="40.5" y1="82" x2="40.5" y2="106.5" stroke="${pal.trim}" stroke-width="2.4"/>`,
    `<line x1="59.5" y1="82" x2="59.5" y2="106.5" stroke="${pal.trim}" stroke-width="2.4"/>`,
    `<circle cx="40.5" cy="88.5" r="1.5" fill="#D4A472"/><circle cx="40.5" cy="97.5" r="1.5" fill="#D4A472"/>`,
    outerRim,
  ].join("");
}

export function drawInstrument(sketch: TeamSketch): string {
  const { character, mood, legs, outfit, id: uid } = sketch;
  const { name, body, shade, topper } = character;
  const hi = mix(body, "#FFFFFF", 0.38);
  const ink = "#1A1E2B";

  const { style, pal } = garmentOf(name, outfit);

  const defs = [
    `<defs>`,
    `<linearGradient id="${uid}_chassis" x1="0" y1="0" x2="0" y2="1">`,
    `<stop offset="0%" stop-color="${hi}"/>`,
    `<stop offset="28%" stop-color="${body}"/>`,
    `<stop offset="100%" stop-color="${shade}"/>`,
    `</linearGradient>`,
    `<linearGradient id="${uid}_bezel" x1="0" y1="0" x2="0" y2="1">`,
    `<stop offset="0%" stop-color="#1E2330"/>`,
    `<stop offset="100%" stop-color="#131620"/>`,
    `</linearGradient>`,
    `</defs>`,
  ].join("");

  const legsMarkup = legs ? buildLegs(outfit, style, pal, body, ink) : "";
  const sleeveFill = sleeveColor(outfit, style, pal);
  const cuffFill = pal.trim;
  const { leftArm, rightArm, frontProp, shoulderRivets } = buildArmsAndProps(
    mood,
    sleeveFill,
    cuffFill,
    pal.rim,
    body,
    shade,
    ink,
  );
  const torsoMarkup = buildOutfitTorso(outfit, style, pal, body, shade, ink);
  const neckMarkup = [
    `<rect x="42" y="54" width="16" height="14" rx="2.5" fill="#2A303E" stroke="${ink}" stroke-width="1.2"/>`,
    `<line x1="43" y1="57.5" x2="57" y2="57.5" stroke="#8592AD" stroke-width="1.5" stroke-linecap="round"/>`,
    `<line x1="43" y1="61" x2="57" y2="61" stroke="#8592AD" stroke-width="1.5" stroke-linecap="round"/>`,
    `<rect x="39.5" y="63.5" width="21" height="4.2" rx="1.6" fill="#DCB86E" stroke="${ink}" stroke-width="1.1"/>`,
    `<circle cx="43.5" cy="65.6" r="0.9" fill="${ink}"/><circle cx="56.5" cy="65.6" r="0.9" fill="${ink}"/>`,
  ].join("");

  const isScarf = topper === "scarf";
  const scarfBack = isScarf ? buildTopper("scarf", body, shade, hi, ink) : "";
  const scarfChinFold = isScarf
    ? `<path d="M27 54 C38 62 62 62 73 54 L70 64 C58 69 42 69 30 64 Z" fill="${body}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/><path d="M35 58 Q50 63.5 65 58" fill="none" stroke="${hi}" stroke-opacity="0.45" stroke-width="1.3" stroke-linecap="round"/>`
    : "";

  const sideDials = !isScarf
    ? [
        `<rect x="13" y="27.5" width="5.5" height="14.5" rx="2" fill="#DCB86E" stroke="${ink}" stroke-width="1.2"/>`,
        `<line x1="14.5" y1="31.5" x2="17" y2="31.5" stroke="${ink}" stroke-width="1"/><line x1="14.5" y1="38" x2="17" y2="38" stroke="${ink}" stroke-width="1"/>`,
        `<rect x="81.5" y="27.5" width="5.5" height="14.5" rx="2" fill="#DCB86E" stroke="${ink}" stroke-width="1.2"/>`,
        `<line x1="83" y1="31.5" x2="85.5" y2="31.5" stroke="${ink}" stroke-width="1"/><line x1="83" y1="38" x2="85.5" y2="38" stroke="${ink}" stroke-width="1"/>`,
      ].join("")
    : "";

  const headHousing = [
    sideDials,
    `<path d="M26 12 H74 L82 19.5 V50 L74 57.5 H26 L18 50 V19.5 Z" fill="url(#${uid}_chassis)" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>`,
    `<path d="M27 14 H73 L80 20.5" fill="none" stroke="#FFFFFF" stroke-opacity="0.44" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<path d="M27 55.6 H73" fill="none" stroke="${ink}" stroke-opacity="0.32" stroke-width="1.3" stroke-linecap="round"/>`,
    `<rect x="24" y="19" width="52" height="32" rx="6" fill="url(#${uid}_bezel)" stroke="#4C566E" stroke-width="1.4"/>`,
    `<circle cx="22.5" cy="17" r="1.1" fill="#FFFFFF" fill-opacity="0.48"/>`,
    `<circle cx="77.5" cy="17" r="1.1" fill="#FFFFFF" fill-opacity="0.48"/>`,
    buildDialFace(mood),
  ].join("");

  const topLayer = !isScarf ? buildTopper(topper, body, shade, hi, ink) : "";
  const headTransform = mood === "failed" ? ` transform="rotate(-6 50 36)"` : "";
  const headGroup = `<g class="team-head"${headTransform}>${scarfBack}${headHousing}${scarfChinFold}${topLayer}</g>`;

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
    shoulderRivets,
    frontProp,
  ].join("");
}
