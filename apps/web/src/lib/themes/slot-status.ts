/**
 * What the theme-builder should ask for, and what it should leave alone.
 *
 * The registry says which slots EXIST. It cannot say whether the art in them
 * is out of date, or whether any screen still shows it. This module holds
 * those two facts, from the wolf redesign audit of 2026-12-24, so
 * `/dev/theme-builder` can be used as the to-do list on its own.
 *
 * Outdated art is matched by CONTENT, not by a flag somebody has to clear:
 * each record stores the SHA-256 of the old file (the first of png/webp/avif,
 * the same file the catalog previews, or the slot's fixed format). Replace the
 * image and the mark goes away; Undo brings it back. Re-encoding an old file
 * without redrawing it also clears the mark, so don't optimize them in place.
 *
 * Nothing here changes what the game renders. Dev-tool only.
 */
import type { ThemeAssetKey, ThemeAssetVariant } from "./theme-registry";

/** 1 = seen all the time, 4 = small or occasional. "optional" is a choice, not
 *  a task: the image works as it is. */
export type ArtPriority = 1 | 2 | 3 | 4 | "optional";

export type OutdatedArt = {
  slot: ThemeAssetKey;
  variant: ThemeAssetVariant;
  priority: ArtPriority;
  /** Where the image shows up, in plain words. */
  note: string;
  outdatedSha256: string;
};

export type VariantArtStatus = {
  /** `needed`: old or missing. `optional`: old, but only the founder can say
   *  if it should change. `replaced`: was on the list, is not old any more. */
  state: "needed" | "optional" | "replaced";
  priority: ArtPriority;
  note: string;
};

export const OUTDATED_ART: readonly OutdatedArt[] = [
  {
    slot: "arena.player-you",
    variant: "default",
    priority: 1,
    note: "Player avatar in arena, duel and profile",
    outdatedSha256: "ab590626b8364954beb82de4785a149f4c38e94a43a1a46e34b309cb91f71e92",
  },
  {
    slot: "arena.player-you",
    variant: "pro",
    priority: 1,
    note: "Player avatar in arena, duel and profile",
    outdatedSha256: "d63983573e7e2ab35d34a04b642252329330be61493f1aa135eb4deadebf09a4",
  },
  {
    slot: "shared.avatar-small-account",
    variant: "default",
    priority: 1,
    note: "Account avatar in exercises, arena and duel",
    outdatedSha256: "ab590626b8364954beb82de4785a149f4c38e94a43a1a46e34b309cb91f71e92",
  },
  {
    slot: "shared.avatar-small-account",
    variant: "pro",
    priority: 1,
    note: "Account avatar in exercises, arena and duel",
    outdatedSha256: "d63983573e7e2ab35d34a04b642252329330be61493f1aa135eb4deadebf09a4",
  },
  {
    slot: "exercises.avatar-fun",
    variant: "default",
    priority: 1,
    note: "Celebrating, after an exercise or the daily",
    outdatedSha256: "a0ff27a7672c719d4e6eeb3f9be26793a8877ede424a6f74177fba86869236dc",
  },
  {
    slot: "exercises.avatar-fun",
    variant: "pro",
    priority: 1,
    note: "Celebrating, after an exercise or the daily",
    outdatedSha256: "447591452e66734ca5b44eb1c2179c2f2045104fd9b4427a948093703d0de3b8",
  },
  {
    slot: "exercises.avatar-try-again",
    variant: "default",
    priority: 1,
    note: "Try again, after a failed exercise",
    outdatedSha256: "8791835c35f157eb50df1394fe3cfd3b98543079c97055ddbdc441d330426795",
  },
  {
    slot: "exercises.avatar-try-again",
    variant: "pro",
    priority: 1,
    note: "Try again, after a failed exercise",
    outdatedSha256: "a32cbcba1fa4eee3bb05360acabe53d0961b92b40075e302df61c84d3eed013b",
  },
  {
    slot: "shared.mission-avatar",
    variant: "default",
    priority: 1,
    note: "Round portrait on the exercise briefing",
    outdatedSha256: "b8d8295a0bb9263779a35aa1ed2483755da975b2ff56e366e24e685413a3f795",
  },
  {
    slot: "shared.mission-avatar",
    variant: "pro",
    priority: 1,
    note: "Round portrait on the exercise briefing",
    outdatedSha256: "5ccfa86b8115b053f176223232887668432041dc8d4fb887bdd8cc2a5b5f9f2a",
  },
  {
    slot: "shared.feedback-surprised",
    variant: "default",
    priority: 2,
    note: "Surprised face",
    outdatedSha256: "a40a87d1f89824dd4f504c1980e4e49325bee7e32d6d5f269c32d91359335027",
  },
  {
    slot: "shared.feedback-surprised",
    variant: "pro",
    priority: 2,
    note: "Surprised face",
    outdatedSha256: "108df0a054615201a649b31c9a028a10ecf70f1bc39740a74ed983f5b27c7b5a",
  },
  {
    slot: "shared.feedback-scared",
    variant: "default",
    priority: 2,
    note: "Scared face",
    outdatedSha256: "5287996f191acdabbe3c42bbae92bbd578e53958a33ca0db7f863b0457bb7f6b",
  },
  {
    slot: "shared.feedback-scared",
    variant: "pro",
    priority: 2,
    note: "Scared face",
    outdatedSha256: "108df0a054615201a649b31c9a028a10ecf70f1bc39740a74ed983f5b27c7b5a",
  },
  {
    slot: "shared.feedback-confident",
    variant: "default",
    priority: 2,
    note: "Confident face",
    outdatedSha256: "64ccd7e56d518c7b941a991bf2884bc787cf7ba01ec36068eb5b922391134a33",
  },
  {
    slot: "shared.feedback-confident",
    variant: "pro",
    priority: 2,
    note: "Confident face",
    outdatedSha256: "587f034542049c7c54c71bc2ebc82eb84268c1ed4812029a438c07f78f401d92",
  },
  {
    slot: "shared.feedback-happy",
    variant: "default",
    priority: 2,
    note: "Happy face",
    outdatedSha256: "69b2c191674fb84b3b43207829cae6005f8b4ff506097412154b3acd5985f77b",
  },
  {
    slot: "shared.feedback-happy",
    variant: "pro",
    priority: 2,
    note: "Happy face",
    outdatedSha256: "d615ac7936931b6c62806d3b15d570ddc788d877cc677833d83c0b1a819a459c",
  },
  {
    slot: "shared.feedback-questioning",
    variant: "default",
    priority: 2,
    note: "Questioning face",
    outdatedSha256: "b16d1e603b5df57a26c9c7817e1ccde2581e8dd19a64d6bb99934e3488daf008",
  },
  {
    slot: "shared.feedback-questioning",
    variant: "pro",
    priority: 2,
    note: "Questioning face",
    outdatedSha256: "e977057ef5c80701fb955f357fcd71c8efac3ff9de3951224ca3bdb909fc6046",
  },
  {
    slot: "shared.feedback-thinking",
    variant: "default",
    priority: 2,
    note: "Thinking face, used on share cards",
    outdatedSha256: "14dbc706d53c9b5ae7e3a4f04201dc73e81edec0bc8d66bb2dd5df0a2e59c555",
  },
  {
    slot: "shared.feedback-thinking",
    variant: "pro",
    priority: "optional",
    note: "Only needed if share cards start using PRO art",
    outdatedSha256: "c44c0ab60f293bd0ebbe962aa876aae32863c6b25ee9064906f2185adc315239",
  },
  {
    slot: "shared.feedback-sad",
    variant: "default",
    priority: 2,
    note: "Sad face",
    outdatedSha256: "b8ab4fa2d12864a82701bc29ffef64d03eb8a3929e3ae3080e7aaf6a31179f04",
  },
  {
    slot: "shared.feedback-sad",
    variant: "pro",
    priority: 2,
    note: "Sad face",
    outdatedSha256: "efe9f1134e145cafc96e4fc5b6edce21e8ab6e3872e63ea1e0a56e60047156e5",
  },
  {
    slot: "landing.og-image",
    variant: "default",
    priority: 3,
    note: "Card shown when the website is shared (social and chat)",
    outdatedSha256: "cea03b2e8f75fd4156fb59231de61e70c1583eb0688ee762206320d59fc8c3a9",
  },
  {
    slot: "bg.splash-loading",
    variant: "default",
    priority: 3,
    note: "Loading screen",
    outdatedSha256: "bd4997c81fd195be648ce0a6b98489c714a3d0913d596357caade82053f9c384",
  },
  {
    slot: "bg.splash-loading",
    variant: "pro",
    priority: 3,
    note: "Loading screen",
    outdatedSha256: "031c5385109f42be0ac9034d758ded08b9826dfe369c787b80d2f0bedc5ce7d3",
  },
  {
    slot: "bg.login-learn",
    variant: "default",
    priority: 3,
    note: "Learn sign-in background",
    outdatedSha256: "d4b55e2d90e2d142a95e2a8236345e875a5f48c372c83ca355950e3cd1a0d1f1",
  },
  {
    slot: "bg.login-play",
    variant: "default",
    priority: 3,
    note: "Play sign-in background",
    outdatedSha256: "b6b89a6203474520c9d2dd9a3ef6f5534e2f29b9362f8fe51df3131426bd4863",
  },
  {
    slot: "hub.avatar",
    variant: "default",
    priority: 3,
    note: "Full-body wolf on the shared exercise card",
    outdatedSha256: "1167df0c35a1ff9346eeb358670b643c6a16396f709fb33110e59c43c802ba35",
  },
  {
    slot: "brand.favicon",
    variant: "pro",
    priority: 3,
    note: "Should be the wizard hat, like the default. Shown on error and not-found pages",
    outdatedSha256: "0f79440cd17cacb333c4514f7e695998fa5281a40244c95e68eeaf875bcef22e",
  },
  {
    slot: "arena.duel-lobby-es-1",
    variant: "default",
    priority: 4,
    note: "Duel waiting room. The text and price are part of the picture, so check both",
    outdatedSha256: "08b330ed8c74a4bf02496d3a30d786b70189b0babdcd0d80a761f016d7097fc7",
  },
  {
    slot: "arena.duel-lobby-es-2",
    variant: "default",
    priority: 4,
    note: "Duel waiting room. The text and price are part of the picture, so check both",
    outdatedSha256: "1bdebea3cf6247f7aa76f10a11628a2cbe4ef4768fb48c49d8915d15d54f59ae",
  },
  {
    slot: "arena.duel-lobby-es-3",
    variant: "default",
    priority: 4,
    note: "Duel waiting room. The text and price are part of the picture, so check both",
    outdatedSha256: "88d0cfba99a09a4c2d1633ee30b547034ed30a852431dc18d55177e2a300deba",
  },
  {
    slot: "arena.duel-lobby-en-1",
    variant: "default",
    priority: 4,
    note: "Duel waiting room. The text and price are part of the picture, so check both",
    outdatedSha256: "0adf847ca80776d2b7e0f9f534bfafc3f83a7c0acb0cfb7e8b3c1f9331cd74a7",
  },
  {
    slot: "arena.duel-lobby-en-2",
    variant: "default",
    priority: 4,
    note: "Duel waiting room. The text and price are part of the picture, so check both",
    outdatedSha256: "fd2aeb65a8d701a164939c890ffede3c52e4db81ffea3967adfbec7bcc432e4a",
  },
  {
    slot: "arena.duel-lobby-en-3",
    variant: "default",
    priority: 4,
    note: "Duel waiting room. The text and price are part of the picture, so check both",
    outdatedSha256: "b1bba9ef97dcf0ea84d89c8cf01783b25dcb80dac89458156b6d7e98f19f04f3",
  },
  {
    slot: "coach.ask-icon",
    variant: "default",
    priority: 4,
    note: "Ask-the-coach button during a game",
    outdatedSha256: "0cce6a06fed94c1ba8b0f3c1f496e1f694aedbdf471b2e74720ef7f9274f4464",
  },
  {
    slot: "hub.training",
    variant: "default",
    priority: 4,
    note: "Review icon in the coach history",
    outdatedSha256: "0cce6a06fed94c1ba8b0f3c1f496e1f694aedbdf471b2e74720ef7f9274f4464",
  },
  {
    slot: "hub.avatar-lite",
    variant: "pro",
    priority: "optional",
    note: "Only used by an internal dev page",
    outdatedSha256: "edb4150218bb2ea695d83fabaf7fd5a19af25ab942930ceb2ac189658afd5783",
  },
  {
    slot: "hub.avatar",
    variant: "pro",
    priority: "optional",
    note: "Only used when Learn and Play run together",
    outdatedSha256: "23a14a866b6a6f196aa4c61c4dcce237277e1a83ae9a464fda313eb630ca15cb",
  },
  {
    slot: "arena.player-bot",
    variant: "default",
    priority: "optional",
    note: "Red rival. Keep it unless rivals also move to the clay style",
    outdatedSha256: "e31c5eb4330fbece4b9ef0b76ef3b51fa15167e648ae67568718610da35a0bc2",
  },
  {
    slot: "arena.rival-kairo",
    variant: "default",
    priority: "optional",
    note: "Rival Kairo. Keep it unless rivals also move to the clay style",
    outdatedSha256: "e51cf1a977105d94a57317b367abbab5411d227a2da9e0f2e4a8936203881d6b",
  },
  {
    slot: "arena.rival-mara",
    variant: "default",
    priority: "optional",
    note: "Rival Mara. Keep it unless rivals also move to the clay style",
    outdatedSha256: "53b6d795cf02b42beeb6295391198d2327e7501b77dda863829e64c56c277206",
  },
  {
    slot: "arena.rival-pipo",
    variant: "default",
    priority: "optional",
    note: "Rival Pipo. Keep it unless rivals also move to the clay style",
    outdatedSha256: "8e77a6b22d9caed6f171e50e924cb8b4a42b6649338a375df865f69a6e8b582b",
  },
];

const NOT_MOUNTED = "Component is no longer mounted on any screen";
const NO_READER = "No screen reads this image";
const OLD_CAROUSEL = "Old landing carousel, replaced by the single-screen homepage";

/** Slots no player can see today. The files stay on disk and the slots stay
 *  editable; they are only kept out of the way. If a screen starts using one
 *  again, delete its line here. */
export const UNUSED_SLOTS: Partial<Record<ThemeAssetKey, string>> = {
  "hub.arena-warmup": NOT_MOUNTED,
  "hub.quick-match-benefit": NOT_MOUNTED,
  "hub.coach-review-benefit": NOT_MOUNTED,
  "hub.rewards-benefit": NOT_MOUNTED,
  "hub.pro-benefit-season-pass": NOT_MOUNTED,
  "hub.pro-benefit-coach": NOT_MOUNTED,
  "hub.pro-benefit-complete": NOT_MOUNTED,
  "hub.tour-hero": NOT_MOUNTED,
  "hub.mastery.piece.rook": NOT_MOUNTED,
  "hub.mastery.piece.bishop": NOT_MOUNTED,
  "hub.mastery.piece.knight": NOT_MOUNTED,
  "hub.mastery.piece.pawn": NOT_MOUNTED,
  "hub.mastery.piece.queen": NOT_MOUNTED,
  "hub.mastery.piece.king": NOT_MOUNTED,
  "exercises.saved-seal": NOT_MOUNTED,
  "daily.bg-session": NOT_MOUNTED,
  "hub.principal-button": NO_READER,
  "hub.cta-principal": NO_READER,
  "shared.close-candy": NO_READER,
  "pro-mission.sms": NO_READER,
  "bg.splash-chesscito": NO_READER,
  "shop.coach-pack-20": NO_READER,
  "landing.slide1-bg": OLD_CAROUSEL,
  "landing.slide2-bg": OLD_CAROUSEL,
  "landing.slide3-bg": OLD_CAROUSEL,
  "landing.slide4-bg": OLD_CAROUSEL,
  "landing.slide2-title-en": OLD_CAROUSEL,
  "landing.slide2-title-es": OLD_CAROUSEL,
  "landing.slide3-title-en": OLD_CAROUSEL,
  "landing.slide3-title-es": OLD_CAROUSEL,
  "landing.slide4-title-en": OLD_CAROUSEL,
  "landing.slide4-title-es": OLD_CAROUSEL,
  "landing.pro-icon": OLD_CAROUSEL,
};

const OUTDATED_BY_VARIANT = new Map(
  OUTDATED_ART.map((record) => [`${record.slot}:${record.variant}`, record]),
);

export function findOutdatedRecord(
  slot: ThemeAssetKey,
  variant: ThemeAssetVariant,
): OutdatedArt | null {
  return OUTDATED_BY_VARIANT.get(`${slot}:${variant}`) ?? null;
}

/**
 * Status of one variant. `file` is what the resolver found, or null when the
 * variant declares no image of its own (inherit / none).
 */
export function resolveArtStatus(
  slot: ThemeAssetKey,
  variant: ThemeAssetVariant,
  file: { file: string | null; sha256?: string | null } | null,
): VariantArtStatus | null {
  if (UNUSED_SLOTS[slot]) return null;
  if (file && file.file === null) {
    return { state: "needed", priority: 3, note: "No image uploaded yet" };
  }
  const record = findOutdatedRecord(slot, variant);
  if (!record) return null;
  const { priority, note } = record;
  if (file?.sha256 !== record.outdatedSha256) {
    return { state: "replaced", priority, note };
  }
  return { state: priority === "optional" ? "optional" : "needed", priority, note };
}
