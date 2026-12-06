// The Barkie creator's dogs: 71 breeds in the ten FCI groups, then mixed, each drawn in our dog-family
// hand (look6 marks and the park dogs: square stitches, facing right, a dark stitch for the eye and the
// nose, and one rose stitch at most, the tongue). Ours: BarkBot's real New Bot dialog picks a name, a
// shape and a colour; breeds, coats and poses are this demo's own.
//
// Every dog is built from the same parts on the same 40 by 28 grid, scaled by its size class (toy, small,
// medium, large, giant), so the family stays one family: body, legs, neck, head, snout, ears, tail, coat.
// What tells a breed apart is its build (leg length, body, depth, tuck-up), its head (wedge, blocky with
// jowls, flat-faced, domed), its ears, its tail, its coat (smooth, wire, long, curly, fluffy, corded, the
// poodle's lion clip) and its markings by the breed standard (a blaze, a white chest, socks, a tail tip,
// tan points, a mask, a saddle, spots).

export type Ears = "prick" | "bat" | "drop" | "long" | "folded" | "rose"
export type Tail = "curl" | "sickle" | "straight" | "saber" | "docked" | "plume" | "otter" | "whip" | "pom"
export type Coat = "smooth" | "wire" | "long" | "curly" | "fluffy" | "corded" | "lion"
export type Size = "toy" | "small" | "medium" | "large" | "giant"
export type Pose = "stand" | "sit" | "bark" | "play"
export type Marking = "solid" | "patches" | "saddle" | "merle" | "brindle" | "spots" | "tuxedo" | "mask" | "underside"
export type HeadShape = "plain" | "wedge" | "blocky" | "flat" | "domed"
/** Marks by the breed standard, on top of the marking: where the second colour goes (blaze, chest, socks,
 *  tailtip, muzzle, collar, face) and where the third goes (points: brows, muzzle sides, chest, lower legs). */
export type Extra = "blaze" | "chest" | "socks" | "tailtip" | "muzzle" | "collar" | "face" | "points" | "darkmask" | "ears" | "saddle3"

export interface Build {
  leg: number
  body: number
  depth: number
  neck: number
  head: number
  snout: number
  /** How deep the snout is: 1 slim, 2, 3 deep. */
  muzzle: number
  /** The belly tucks up behind the chest: 0 none, 1, 2 (sighthounds). */
  tuck: number
  /** The chest drops below the belly line at the front: 0, 1, 2. */
  keel: number
  /** Leg thickness, 1 or 2. */
  bone: number
}

export interface Breed {
  id: string
  name: string
  group: string
  ears: Ears
  tail: Tail
  coat: Coat
  size: Size
  head: HeadShape
  build: Partial<Build>
  colours: [string, string, string]
  marking: Marking
  extras: Extra[]
}

export const COAT_COLOURS: [string, string][] = [
  ["Black", "#3b3733"],
  ["White", "#f2efe8"],
  ["Cream", "#e8d6b0"],
  ["Fawn", "#d4b07a"],
  ["Gold", "#d9a54a"],
  ["Apricot", "#e0a86e"],
  ["Tan", "#b98552"],
  ["Rust", "#a0522d"],
  ["Red", "#a8542a"],
  ["Liver", "#6e3b26"],
  ["Chocolate", "#5e3b26"],
  ["Blue grey", "#7d8894"],
  ["Silver", "#b8bcc0"],
  ["Sable", "#8c6a3c"],
  ["Ink", "#f5f5f5"],
]
export const MARKINGS: Marking[] = ["solid", "patches", "saddle", "merle", "brindle", "spots", "tuxedo", "mask", "underside"]
export const EARS: Ears[] = ["prick", "bat", "drop", "long", "folded", "rose"]
export const TAILS: Tail[] = ["curl", "sickle", "straight", "saber", "docked", "plume", "otter", "whip", "pom"]
export const SIZES: Size[] = ["toy", "small", "medium", "large", "giant"]
export const POSES: Pose[] = ["sit", "stand", "bark", "play"]

const c = (name: string) => COAT_COLOURS.find(([n]) => n === name)?.[1] ?? "#888888"

interface Spec {
  ears: Ears
  tail: Tail
  coat?: Coat
  size: Size
  head?: HeadShape
  build?: Partial<Build>
  colours: [string, string?, string?]
  marking?: Marking
  extras?: Extra[]
}

function b(id: string, name: string, group: string, s: Spec): Breed {
  const [one, two, three] = s.colours
  return {
    id,
    name,
    group,
    ears: s.ears,
    tail: s.tail,
    coat: s.coat ?? "smooth",
    size: s.size,
    head: s.head ?? "plain",
    build: s.build ?? {},
    // A breed that names two colours: its dark mask is black; its coloured ears (and nothing dark) take the second.
    colours: [c(one), c(two ?? one), c(three ?? (s.extras?.includes("ears") && !s.extras.includes("darkmask") ? (two ?? one) : "Black"))],
    marking: s.marking ?? "solid",
    extras: s.extras ?? [],
  }
}

// The groups as the FCI lists them, by what people call them, then the mixed dogs.
export const GROUPS = [
  "Sheepdogs and cattle dogs",
  "Pinschers, molossers and mountain dogs",
  "Terriers",
  "Dachshunds",
  "Spitz and primitive types",
  "Scent hounds",
  "Pointing dogs",
  "Retrievers, flushing and water dogs",
  "Companion and toy dogs",
  "Sighthounds",
  "Mixed",
]
const [G1, G2, G3, G4, G5, G6, G7, G8, G9, G10, MIX] = GROUPS as [string, string, string, string, string, string, string, string, string, string, string]

// Each by its standard: the build, the head, the ears and tail, the coat, the colours and their marks.
export const BREEDS: Breed[] = [
  // 1 Sheepdogs and cattle dogs
  b("german-shepherd", "German Shepherd", G1, { ears: "prick", tail: "saber", size: "large", head: "wedge", build: { neck: 2, snout: 5, keel: 1 }, colours: ["Tan", "Black"], marking: "saddle", extras: ["darkmask"] }),
  b("border-collie", "Border Collie", G1, { ears: "folded", tail: "saber", coat: "long", size: "medium", head: "wedge", build: { body: 15 }, colours: ["Black", "White"], extras: ["blaze", "collar", "chest", "socks", "tailtip", "muzzle"] }),
  b("australian-shepherd", "Australian Shepherd", G1, { ears: "folded", tail: "docked", coat: "long", size: "medium", colours: ["Blue grey", "White", "Rust"], marking: "merle", extras: ["blaze", "chest", "points"] }),
  b("shetland-sheepdog", "Shetland Sheepdog", G1, { ears: "folded", tail: "plume", coat: "fluffy", size: "small", head: "wedge", build: { snout: 5, muzzle: 1 }, colours: ["Sable", "White"], extras: ["collar", "chest", "socks", "tailtip", "blaze"] }),
  b("pembroke-corgi", "Pembroke Welsh Corgi", G1, { ears: "prick", tail: "docked", size: "small", build: { leg: 3, body: 17, depth: 6 }, colours: ["Red", "White"], extras: ["muzzle", "chest", "socks", "blaze"] }),
  b("belgian-malinois", "Belgian Malinois", G1, { ears: "prick", tail: "saber", size: "large", head: "wedge", build: { depth: 5 }, colours: ["Fawn", "Black"], extras: ["darkmask", "ears"] }),
  b("old-english-sheepdog", "Old English Sheepdog", G1, { ears: "drop", tail: "docked", coat: "corded", size: "large", head: "blocky", build: { depth: 8, snout: 2, muzzle: 3 }, colours: ["Blue grey", "White"], extras: ["face", "collar", "chest", "socks"] }),
  b("rough-collie", "Rough Collie", G1, { ears: "folded", tail: "plume", coat: "fluffy", size: "large", head: "wedge", build: { snout: 6, muzzle: 1 }, colours: ["Sable", "White"], extras: ["collar", "chest", "socks", "tailtip", "blaze"] }),
  // 2 Pinschers, molossers and mountain dogs
  b("doberman", "Dobermann", G2, { ears: "prick", tail: "docked", size: "large", head: "wedge", build: { leg: 9, depth: 5, neck: 3, snout: 5, keel: 1 }, colours: ["Black", "Black", "Rust"], extras: ["points"] }),
  b("rottweiler", "Rottweiler", G2, { ears: "rose", tail: "docked", size: "large", head: "blocky", build: { depth: 7, bone: 2, muzzle: 3 }, colours: ["Black", "Black", "Rust"], extras: ["points"] }),
  b("boxer", "Boxer", G2, { ears: "rose", tail: "docked", size: "large", head: "flat", build: { snout: 2, muzzle: 3, depth: 6, keel: 1 }, colours: ["Fawn", "White", "Black"], extras: ["darkmask", "chest", "socks"] }),
  b("great-dane", "Great Dane", G2, { ears: "drop", tail: "whip", size: "giant", head: "blocky", build: { leg: 10, depth: 7, neck: 3, snout: 5, muzzle: 3, keel: 1 }, colours: ["White", "Black"], marking: "patches" }),
  b("bernese", "Bernese Mountain Dog", G2, { ears: "drop", tail: "plume", coat: "long", size: "giant", build: { depth: 8, bone: 2 }, colours: ["Black", "White", "Rust"], extras: ["blaze", "chest", "socks", "tailtip", "points"] }),
  b("saint-bernard", "Saint Bernard", G2, { ears: "drop", tail: "saber", coat: "fluffy", size: "giant", head: "blocky", build: { depth: 9, bone: 2, muzzle: 3, snout: 3, head: 7, leg: 7 }, colours: ["Red", "White", "Black"], marking: "patches", extras: ["blaze", "muzzle", "collar", "chest", "socks", "tailtip", "darkmask"] }),
  b("newfoundland", "Newfoundland", G2, { ears: "drop", tail: "saber", coat: "fluffy", size: "giant", head: "blocky", build: { depth: 8, bone: 2, muzzle: 3 }, colours: ["Black"] }),
  b("miniature-schnauzer", "Miniature Schnauzer", G2, { ears: "folded", tail: "docked", coat: "wire", size: "small", head: "blocky", build: { body: 12, snout: 4, muzzle: 3 }, colours: ["Silver", "Black", "White"], marking: "saddle", extras: ["points"] }),
  b("bulldog", "Bulldog", G2, { ears: "rose", tail: "docked", size: "medium", head: "flat", build: { leg: 4, depth: 8, bone: 2, snout: 1, muzzle: 3, body: 13, keel: 1 }, colours: ["White", "Fawn"], marking: "patches", extras: ["darkmask"] }),
  // 3 Terriers
  b("jack-russell", "Jack Russell Terrier", G3, { ears: "folded", tail: "straight", size: "small", build: { body: 12 }, colours: ["White", "Tan"], extras: ["ears"] }),
  b("yorkshire-terrier", "Yorkshire Terrier", G3, { ears: "prick", tail: "straight", coat: "long", size: "toy", head: "domed", build: { body: 12, leg: 6 }, colours: ["Gold", "Blue grey"], marking: "saddle" }),
  b("westie", "West Highland White Terrier", G3, { ears: "prick", tail: "straight", coat: "wire", size: "small", build: { leg: 4, body: 13, muzzle: 3 }, colours: ["White"] }),
  b("scottish-terrier", "Scottish Terrier", G3, { ears: "prick", tail: "straight", coat: "wire", size: "small", head: "wedge", build: { leg: 3, body: 15, depth: 6, snout: 5, muzzle: 3 }, colours: ["Black"] }),
  b("bull-terrier", "Bull Terrier", G3, { ears: "prick", tail: "whip", size: "medium", head: "wedge", build: { snout: 5, muzzle: 3, bone: 2 }, colours: ["White", "Red"], extras: ["ears"] }),
  b("airedale", "Airedale Terrier", G3, { ears: "folded", tail: "straight", coat: "wire", size: "large", head: "wedge", build: { snout: 6, muzzle: 3 }, colours: ["Tan", "Black"], marking: "saddle" }),
  b("staffordshire", "Staffordshire Bull Terrier", G3, { ears: "rose", tail: "whip", size: "medium", head: "blocky", build: { leg: 5, depth: 7, bone: 2, snout: 3, muzzle: 3, keel: 1 }, colours: ["Red", "White"], marking: "brindle", extras: ["chest", "socks", "blaze"] }),
  // 4 Dachshunds
  b("dachshund", "Dachshund", G4, { ears: "long", tail: "saber", size: "small", head: "wedge", build: { leg: 2, body: 20, depth: 5, keel: 1 }, colours: ["Red"] }),
  b("longhaired-dachshund", "Longhaired Dachshund", G4, { ears: "long", tail: "plume", coat: "long", size: "small", head: "wedge", build: { leg: 2, body: 20, depth: 5, keel: 1 }, colours: ["Chocolate", "Chocolate", "Tan"], extras: ["points"] }),
  b("wirehaired-dachshund", "Wirehaired Dachshund", G4, { ears: "long", tail: "saber", coat: "wire", size: "small", head: "wedge", build: { leg: 2, body: 20, depth: 5, muzzle: 3, keel: 1 }, colours: ["Sable", "Tan"], marking: "brindle" }),
  // 5 Spitz and primitive types
  b("siberian-husky", "Siberian Husky", G5, { ears: "prick", tail: "sickle", coat: "fluffy", size: "medium", head: "wedge", colours: ["Blue grey", "White"], marking: "underside", extras: ["face", "socks"] }),
  b("alaskan-malamute", "Alaskan Malamute", G5, { ears: "prick", tail: "curl", coat: "fluffy", size: "large", head: "blocky", build: { depth: 7, bone: 2 }, colours: ["Silver", "White"], marking: "underside", extras: ["face", "socks"] }),
  b("shiba-inu", "Shiba Inu", G5, { ears: "prick", tail: "curl", size: "small", head: "wedge", build: { body: 12 }, colours: ["Red", "Cream"], marking: "underside", extras: ["muzzle", "chest"] }),
  b("akita", "Akita", G5, { ears: "prick", tail: "curl", coat: "fluffy", size: "large", head: "blocky", build: { depth: 7, muzzle: 3 }, colours: ["Red", "White"], marking: "underside", extras: ["muzzle", "chest"] }),
  b("pomeranian", "Pomeranian", G5, { ears: "prick", tail: "plume", coat: "fluffy", size: "toy", head: "domed", build: { body: 10, snout: 2, leg: 5 }, colours: ["Apricot"] }),
  b("samoyed", "Samoyed", G5, { ears: "prick", tail: "curl", coat: "fluffy", size: "large", head: "wedge", colours: ["White"] }),
  b("norwegian-elkhound", "Norwegian Elkhound", G5, { ears: "prick", tail: "curl", coat: "fluffy", size: "medium", head: "wedge", build: { body: 13 }, colours: ["Silver", "Black"], marking: "saddle", extras: ["darkmask"] }),
  b("basenji", "Basenji", G5, { ears: "bat", tail: "curl", size: "small", head: "wedge", build: { leg: 7, body: 12, tuck: 1 }, colours: ["Red", "White"], extras: ["chest", "socks", "tailtip", "blaze"] }),
  b("chow-chow", "Chow Chow", G5, { ears: "prick", tail: "curl", coat: "fluffy", size: "medium", head: "flat", build: { snout: 2, muzzle: 3, depth: 7 }, colours: ["Red"] }),
  // 6 Scent hounds
  b("beagle", "Beagle", G6, { ears: "long", tail: "sickle", size: "small", build: { body: 13 }, colours: ["Tan", "White", "Black"], marking: "saddle", extras: ["saddle3", "blaze", "muzzle", "chest", "socks", "tailtip"] }),
  b("basset-hound", "Basset Hound", G6, { ears: "long", tail: "saber", size: "medium", head: "blocky", build: { leg: 3, body: 19, depth: 7, bone: 2, muzzle: 3, keel: 1 }, colours: ["Tan", "White", "Black"], marking: "patches", extras: ["blaze", "muzzle", "chest", "socks", "tailtip"] }),
  b("bloodhound", "Bloodhound", G6, { ears: "long", tail: "saber", size: "large", head: "blocky", build: { depth: 7, muzzle: 3, snout: 5 }, colours: ["Red", "Black"], marking: "saddle" }),
  b("dalmatian", "Dalmatian", G6, { ears: "drop", tail: "whip", size: "large", colours: ["White", "Black"], marking: "spots" }),
  b("rhodesian-ridgeback", "Rhodesian Ridgeback", G6, { ears: "drop", tail: "saber", size: "large", build: { leg: 9 }, colours: ["Fawn", "Red"], extras: ["darkmask"] }),
  // 7 Pointing dogs
  b("german-shorthaired-pointer", "German Shorthaired Pointer", G7, { ears: "drop", tail: "docked", size: "large", head: "wedge", build: { leg: 9, snout: 5, tuck: 1 }, colours: ["White", "Liver"], marking: "spots", extras: ["face", "ears"] }),
  b("irish-setter", "Irish Setter", G7, { ears: "long", tail: "plume", coat: "long", size: "large", head: "wedge", build: { leg: 9, snout: 5, muzzle: 2 }, colours: ["Red"] }),
  b("weimaraner", "Weimaraner", G7, { ears: "drop", tail: "docked", size: "large", head: "wedge", build: { leg: 9, tuck: 1 }, colours: ["Silver"] }),
  b("vizsla", "Vizsla", G7, { ears: "drop", tail: "whip", size: "large", head: "wedge", build: { leg: 9, tuck: 1 }, colours: ["Rust"] }),
  b("english-pointer", "English Pointer", G7, { ears: "drop", tail: "whip", size: "large", head: "wedge", build: { leg: 9, neck: 3, tuck: 1 }, colours: ["White", "Liver"], marking: "patches", extras: ["face", "ears"] }),
  // 8 Retrievers, flushing and water dogs
  b("labrador", "Labrador Retriever", G8, { ears: "drop", tail: "otter", size: "large", head: "blocky", build: { depth: 7 }, colours: ["Gold"] }),
  b("golden-retriever", "Golden Retriever", G8, { ears: "drop", tail: "plume", coat: "long", size: "large", colours: ["Gold", "Cream"], extras: ["chest"] }),
  b("cocker-spaniel", "Cocker Spaniel", G8, { ears: "long", tail: "docked", coat: "long", size: "small", head: "domed", build: { body: 12, snout: 3 }, colours: ["Gold"] }),
  b("springer-spaniel", "English Springer Spaniel", G8, { ears: "long", tail: "docked", coat: "long", size: "medium", colours: ["Liver", "White"], marking: "patches", extras: ["blaze", "muzzle", "collar", "chest", "socks"] }),
  b("portuguese-water-dog", "Portuguese Water Dog", G8, { ears: "drop", tail: "pom", coat: "lion", size: "medium", head: "blocky", colours: ["Black", "White"], extras: ["muzzle", "chest"] }),
  b("toller", "Nova Scotia Duck Tolling Retriever", G8, { ears: "drop", tail: "plume", coat: "long", size: "medium", colours: ["Red", "White"], extras: ["blaze", "chest", "socks", "tailtip"] }),
  // 9 Companion and toy dogs
  b("poodle", "Poodle", G9, { ears: "long", tail: "pom", coat: "lion", size: "large", head: "wedge", build: { leg: 8, snout: 5, muzzle: 1, neck: 3 }, colours: ["White"] }),
  b("bichon-frise", "Bichon Frisé", G9, { ears: "drop", tail: "plume", coat: "curly", size: "small", head: "domed", build: { body: 11, snout: 2 }, colours: ["White"] }),
  b("shih-tzu", "Shih Tzu", G9, { ears: "long", tail: "plume", coat: "long", size: "toy", head: "flat", build: { leg: 4, body: 12, snout: 1 }, colours: ["Gold", "White"], extras: ["blaze", "muzzle", "chest", "tailtip"] }),
  b("pug", "Pug", G9, { ears: "rose", tail: "curl", size: "small", head: "flat", build: { body: 11, depth: 6, snout: 1, muzzle: 3, bone: 2 }, colours: ["Fawn", "Black"], extras: ["darkmask", "ears"] }),
  b("french-bulldog", "French Bulldog", G9, { ears: "bat", tail: "docked", size: "small", head: "flat", build: { leg: 4, body: 11, depth: 6, snout: 1, muzzle: 3, bone: 2 }, colours: ["Fawn", "White", "Black"], extras: ["darkmask", "chest"] }),
  b("cavalier", "Cavalier King Charles Spaniel", G9, { ears: "long", tail: "plume", coat: "long", size: "small", head: "domed", build: { body: 12, snout: 2 }, colours: ["White", "Red"], marking: "patches", extras: ["blaze", "muzzle", "ears"] }),
  b("chihuahua", "Chihuahua", G9, { ears: "bat", tail: "sickle", size: "toy", head: "domed", build: { body: 10, snout: 2, leg: 6 }, colours: ["Fawn"] }),
  b("maltese", "Maltese", G9, { ears: "long", tail: "plume", coat: "long", size: "toy", head: "domed", build: { leg: 4, body: 11, snout: 2 }, colours: ["White"] }),
  b("boston-terrier", "Boston Terrier", G9, { ears: "bat", tail: "docked", size: "small", head: "flat", build: { body: 11, snout: 1, muzzle: 3 }, colours: ["Black", "White"], extras: ["blaze", "muzzle", "collar", "chest", "socks"] }),
  b("papillon", "Papillon", G9, { ears: "bat", tail: "plume", coat: "long", size: "toy", head: "domed", build: { body: 10, snout: 3, muzzle: 1, leg: 6 }, colours: ["White", "Red"], marking: "patches", extras: ["ears", "blaze"] }),
  // 10 Sighthounds
  b("greyhound", "Greyhound", G10, { ears: "folded", tail: "whip", size: "large", head: "wedge", build: { leg: 10, depth: 7, tuck: 3, keel: 2, snout: 6, muzzle: 1, neck: 3 }, colours: ["Blue grey"] }),
  b("whippet", "Whippet", G10, { ears: "folded", tail: "whip", size: "medium", head: "wedge", build: { leg: 9, depth: 6, tuck: 3, keel: 2, snout: 6, muzzle: 1, neck: 3 }, colours: ["Fawn", "White"], extras: ["chest", "socks", "blaze"] }),
  b("afghan-hound", "Afghan Hound", G10, { ears: "long", tail: "sickle", coat: "long", size: "large", head: "wedge", build: { leg: 10, tuck: 2, keel: 1, snout: 6, muzzle: 1, neck: 3 }, colours: ["Cream", "Black"], extras: ["darkmask"] }),
  b("borzoi", "Borzoi", G10, { ears: "folded", tail: "saber", coat: "long", size: "giant", head: "wedge", build: { leg: 10, tuck: 3, keel: 2, snout: 6, muzzle: 1, neck: 3 }, colours: ["White", "Gold"], marking: "patches" }),
  b("saluki", "Saluki", G10, { ears: "long", tail: "sickle", size: "large", head: "wedge", build: { leg: 10, tuck: 3, keel: 1, snout: 6, muzzle: 1 }, colours: ["Cream"] }),
  b("irish-wolfhound", "Irish Wolfhound", G10, { ears: "folded", tail: "saber", coat: "wire", size: "giant", head: "wedge", build: { leg: 10, depth: 7, tuck: 2, keel: 1, snout: 6 }, colours: ["Silver"] }),
  b("italian-greyhound", "Italian Greyhound", G10, { ears: "folded", tail: "whip", size: "small", head: "wedge", build: { leg: 8, depth: 5, tuck: 2, keel: 1, snout: 5, muzzle: 1, body: 11 }, colours: ["Blue grey", "White"], extras: ["chest", "socks"] }),
  // Mixed
  b("street-dog", "Street dog", MIX, { ears: "folded", tail: "sickle", size: "medium", colours: ["Tan", "White"], extras: ["chest", "socks", "muzzle"] }),
  b("my-mutt", "My own mutt", MIX, { ears: "drop", tail: "straight", size: "medium", colours: ["Tan", "Cream"], marking: "patches" }),
]

export interface Look {
  breed: string
  coat: string
  second: string
  /** The third colour, for tan points and dark masks; the breed's own unless changed. */
  third?: string
  marking: Marking
  ears: Ears
  tail: Tail
  size: Size
  pose: Pose
  tongue: boolean
}

export function lookOf(breed: Breed): Look {
  return { breed: breed.id, coat: breed.colours[0], second: breed.colours[1], third: breed.colours[2], marking: breed.marking, ears: breed.ears, tail: breed.tail, size: breed.size, pose: "stand", tongue: true }
}

export const breedOf = (id: string) => BREEDS.find((one) => one.id === id) ?? (BREEDS[0] as Breed)

// ---------------------------------------------------------------- drawing

/** The grid every dog is drawn on: 40 stitches wide, 28 high, the ground on the last row. */
export const W = 40
export const H = 28

const SCALE: Record<Size, number> = { toy: 0.55, small: 0.72, medium: 0.86, large: 1, giant: 1.04 }

export interface Frame {
  /** The tail's frame for a wag, 0 or 1. */
  wag: number
  /** The mouth is open (a bark). */
  open: boolean
}

/** Where the parts landed, for the markings. */
export interface Meta {
  hx0: number
  hy0: number
  head: number
  sx0: number
  snout: number
  muzzle: number
  bx0: number
  x1: number
  top: number
  bottom: number
  ground: number
  tailCells: [number, number][]
}

/** A dog as stitches: each cell a part (B body, L leg, N neck, H head, S snout, J jowl, E ear, T tail,
 *  F coat), or e eye, n nose, t tongue, a the bark's arcs, . empty. `meta` says where the parts are. */
export function drawDog(look: Look, frame: Frame = { wag: 0, open: false }): string[][] & { meta: Meta } {
  const breed = breedOf(look.breed)
  const k = SCALE[look.size]
  const base: Build = { leg: 7, body: 15, depth: 6, neck: 2, head: 6, snout: 4, muzzle: 2, tuck: 0, keel: 0, bone: 1 }
  const bd: Build = { ...base, ...breed.build }
  const r = (n: number, min = 1) => Math.max(min, Math.round(n * k))
  const leg = r(bd.leg, 2)
  const body = r(bd.body, 7)
  const depth = r(bd.depth, 3)
  const neck = r(bd.neck, 1)
  const head = Math.max(4, r(bd.head + (breed.head === "blocky" ? 1 : 0), 4))
  const snout = breed.head === "flat" ? 1 : Math.max(1, r(bd.snout, 1))
  const muzzle = Math.min(bd.muzzle, head - 2)
  const bone = look.size === "toy" ? 1 : bd.bone
  const g = Array.from({ length: H }, () => Array.from({ length: W }, () => ".")) as string[][] & { meta: Meta }
  const set = (x: number, y: number, v: string) => {
    if (x >= 0 && y >= 0 && x < W && y < H) g[y]![x] = v
  }
  const get = (x: number, y: number) => (x >= 0 && y >= 0 && x < W && y < H ? g[y]![x]! : "")
  const fill = (x0: number, y0: number, x1: number, y1: number, v: string) => {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) set(x, y, v)
  }
  const fillEmpty = (x0: number, y0: number, x1: number, y1: number, v: string) => {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (get(x, y) === ".") set(x, y, v)
  }

  const ground = H - 1
  const pose = look.pose
  // The body runs from the rump (bx0) to the chest (x1). Sitting, the rump drops to the ground; in a play
  // bow, the chest drops.
  // Centred with room for the tail behind and the bark's arcs in front, on every breed.
  const x0 = Math.max(4, Math.floor((W - (body + head + snout + Math.max(0, neck - 1) + 5)) / 2) + 2)
  const x1 = x0 + body - 1
  const sitShort = pose === "sit" ? Math.round(body * 0.35) : 0
  const bx0 = x0 + sitShort
  const bottomRear = pose === "sit" ? ground - 1 : ground - leg
  const bottomFront = pose === "play" ? ground - Math.max(2, Math.round(leg * 0.4)) : ground - leg
  const backRear = bottomRear - depth + 1
  const backFront = bottomFront - depth + 1 - (pose === "sit" ? 1 : 0)
  for (let x = bx0; x <= x1; x++) {
    const t = (x - bx0) / Math.max(1, x1 - bx0)
    const top = Math.round(backRear + (backFront - backRear) * t)
    let bottom = Math.round(bottomRear + (bottomFront - bottomRear) * t)
    // The tuck-up behind the chest, and the keel: the chest drops at the front third.
    if (bd.tuck && t > 0.12 && t < 0.62) bottom -= Math.min(bd.tuck, depth - 2) * (t > 0.25 && t < 0.5 ? 1 : 0.5)
    if (t > 0.66) bottom += bd.keel
    fill(x, top, x, Math.round(bottom), "B")
  }
  // Round the rump's top corner.
  set(bx0, backRear, ".")

  // Legs: two at the front, two at the back, the far one a leg's width plus a stitch behind.
  const frontX = x1 - 1 - bone
  const rearX = bx0 + 1
  const gap = bone + 1
  const drawLeg = (x: number, from: number, to: number) => {
    for (let i = 0; i < bone; i++) fill(x + i, from, x + i, to, "L")
  }
  if (pose === "sit") {
    drawLeg(frontX, bottomFront, ground)
    drawLeg(frontX - gap, bottomFront + 1, ground)
    // The haunch on the ground, its back paw forward.
    fill(bx0 - 1, ground - Math.min(3, depth - 1), bx0 + Math.max(2, Math.round(body * 0.3)), ground, "B")
    fill(bx0 + 1, ground, bx0 + Math.max(4, Math.round(body * 0.42)), ground, "L")
  } else if (pose === "play") {
    // Front legs along the ground, rear legs straight up to a raised rump.
    fill(x1 - 1, ground - 1, x1 + Math.max(3, Math.round(leg * 0.7)), ground, "L")
    drawLeg(rearX + gap, bottomRear, ground)
    drawLeg(rearX, bottomRear + 1, ground)
  } else {
    drawLeg(frontX, bottomFront + bd.keel, ground)
    drawLeg(frontX - gap, bottomFront + bd.keel + 1, ground)
    drawLeg(rearX + gap, bottomRear, ground)
    drawLeg(rearX, bottomRear + 1, ground)
    // Paws forward a stitch; the hock steps back.
    set(frontX + bone, ground, "L")
    if (leg >= 4) set(rearX - 1, ground - 1, "L")
  }

  // The neck leans forward from the withers to the skull; a barking dog lifts its head.
  const raise = pose === "bark" ? 1 : 0
  // The neck leans well forward, so the head is carried ahead of the chest, not stacked on it.
  const neckTop = backFront - neck - raise
  for (let i = 0; i <= neck + 1; i++) fill(x1 - 2 + i, backFront - i, x1 + i, backFront - i, "N")
  const hx0 = x1 + Math.max(0, neck - 1)
  const hy0 = neckTop - head + 3 + Math.floor(neck / 2)
  // The skull, its back corners rounded; a domed head rounds its front top too.
  fill(hx0, hy0, hx0 + head - 1, hy0 + head - 1, "H")
  set(hx0, hy0, ".")
  if (breed.head !== "blocky") set(hx0 + head - 1, hy0, ".")
  if (breed.head === "domed") set(hx0, hy0 + 1, "H")
  // The snout from the skull's front: a wedge tapers to the nose, a blocky muzzle stays square and drops
  // jowls behind its tip, a flat face is a stitch.
  const sy0 = hy0 + head - muzzle
  const sx0 = hx0 + head
  fill(sx0, sy0, sx0 + snout - 1, hy0 + head - 1, "S")
  if (breed.head === "wedge" && snout >= 3) {
    set(sx0 + snout - 1, hy0 + head - 1, muzzle >= 2 ? "S" : ".")
    if (muzzle >= 2) set(sx0 + snout - 1, sy0 + muzzle - 1, ".")
  }
  if (breed.head === "blocky") {
    fill(sx0 - 1, hy0 + head, sx0 + snout - 2, hy0 + head, "J")
    set(sx0 + snout - 1, hy0 + head, ".")
  }
  if (breed.head === "flat") set(sx0, sy0 - 1, "S")
  set(sx0 + snout - 1, sy0, "n")
  if (frame.open) {
    // A bark: the jaw drops a stitch and the mouth opens behind the nose; the arcs of the sound.
    for (let x = sx0; x < sx0 + snout; x++) set(x, hy0 + head + (breed.head === "blocky" ? 1 : 0), "S")
    if (snout >= 2) set(sx0 + snout - 2, hy0 + head - 1, ".")
    else set(sx0, hy0 + head, ".")
    const ax = sx0 + snout + 1
    const ay = sy0
    for (const [dx, dy] of [[0, -1], [1, 0], [1, 1], [0, 2], [2, -2], [3, -1], [3, 0], [3, 1], [3, 2], [2, 3]] as const) set(ax + dx, ay + dy, "a")
  }

  // Ears, at the skull's back half.
  const ex = hx0 + 1
  switch (look.ears) {
    case "prick":
      fill(ex, hy0 - 1, ex + 1, hy0 - 1, "E")
      set(ex + 1, hy0 - 2, "E")
      if (head >= 5) set(ex + 1, hy0 - 3, "E")
      break
    case "bat":
      fill(ex, hy0 - 1, ex + 2, hy0 - 1, "E")
      fill(ex, hy0 - 2, ex + 1, hy0 - 3, "E")
      set(ex + 1, hy0 - 4, "E")
      break
    case "folded":
      fill(ex, hy0 - 1, ex + 1, hy0 - 1, "E")
      set(ex + 2, hy0 - 2, "E")
      set(ex + 1, hy0 - 2, "E")
      break
    case "rose":
      set(ex, hy0 - 1, "E")
      set(ex - 1, hy0, "E")
      break
    case "drop":
      fill(ex - 1, hy0, ex - 1, hy0 + Math.max(2, Math.round(head * 0.6)), "E")
      fill(ex, hy0, ex, hy0 + Math.max(1, Math.round(head * 0.4)), "E")
      break
    case "long":
      fill(ex - 1, hy0, ex, hy0 + head + 1, "E")
      set(ex - 2, hy0 + head, "E")
      break
  }

  // The tail, from the rump's top.
  const tx = bx0 - 1
  const ty = backRear
  const wag = frame.wag ? 1 : 0
  const tailCells: [number, number][] = []
  const tset = (x: number, y: number) => {
    set(x, y, "T")
    tailCells.push([x, y])
  }
  switch (look.tail) {
    case "curl":
      tset(tx + 1, ty - 1)
      tset(tx, ty - 2)
      tset(tx + 1, ty - 3)
      tset(tx + 2, ty - 3)
      tset(tx + 3, ty - 2 + wag)
      break
    case "sickle":
      tset(tx, ty - 1)
      tset(tx - 1, ty - 2)
      tset(tx - 1, ty - 3 - wag)
      tset(tx, ty - 4 - wag)
      break
    case "straight":
      tset(tx, ty)
      tset(tx - 1, ty - 1 - wag)
      tset(tx - 1, ty - 2 - wag)
      break
    case "saber":
      for (let i = 0; i < Math.max(3, Math.round(leg * 0.8)); i++) tset(tx - Math.min(2, Math.floor(i / 2)) + (i > 3 ? wag : 0), ty + i)
      break
    case "docked":
      tset(tx, ty)
      break
    case "plume":
      tset(tx - 1, ty - 1)
      tset(tx, ty - 1)
      for (let x = tx - 3; x <= tx - 1; x++) for (let y = ty - 3 - wag; y <= ty - 2 - wag; y++) tset(x, y)
      tset(tx - 2, ty - 4 - wag)
      tset(tx, ty - 2)
      break
    case "otter":
      for (let x = tx - 1; x <= tx; x++) for (let y = ty; y <= ty + 1; y++) tset(x, y)
      tset(tx - 2, ty + 2)
      tset(tx - 1, ty + 2)
      tset(tx - 2, ty + 3 + wag)
      break
    case "whip":
      tset(tx, ty + 1)
      tset(tx - 1, ty + 2)
      tset(tx - 2, ty + 3 + wag)
      tset(tx - 2, ty + 4 + wag)
      break
    case "pom":
      // A thin tail up, and the pom-pom at its tip.
      tset(tx, ty - 1)
      tset(tx, ty - 2)
      for (let x = tx - 1; x <= tx + 1; x++) for (let y = ty - 4 - wag; y <= ty - 3 - wag; y++) tset(x, y)
      break
  }

  // The coat: what it does to the outline.
  const coat = breed.coat
  if (coat === "long" || coat === "fluffy" || coat === "corded") {
    // A fringe under the belly, longer behind the front legs.
    for (let x = bx0 + 1; x < x1; x++) {
      for (let y = 0; y < ground - 1; y++) {
        if (g[y]![x] === "B" && g[y + 1]![x] === "." && (coat !== "long" || x % 2 === 0)) {
          set(x, y + 1, "F")
          break
        }
      }
    }
    // Feathering behind the legs.
    for (let y = bottomFront + 1; y < ground - 1; y += 2) {
      if (get(frontX - gap - 1, y) === ".") set(frontX - gap - 1, y, "F")
      if (get(rearX - 1, y) === "." && y < ground - 2) set(rearX - 1, y, "F")
    }
    if (coat === "fluffy" || coat === "corded") {
      // A ruff round the neck and chest; a corded coat also falls over the eyes.
      fillEmpty(x1 - 3, neckTop + 1, x1 + 1, backFront + 2, "F")
      for (let y = backFront + 1; y <= bottomFront + 1; y++) fillEmpty(x1 + 1, y, x1 + 1, y, "F")
      fillEmpty(bx0 - 1, backRear, bx0 - 1, backRear + depth - 2, "F")
    }
    if (coat === "corded") fillEmpty(hx0 - 1, hy0 - 1, sx0 + snout - 1, hy0 - 1, "F")
  } else if (coat === "wire") {
    // A beard under the snout, brows, and a broken line along the back.
    fillEmpty(sx0, hy0 + head, sx0 + snout - 1, hy0 + head, "F")
    set(hx0 + head - 1, hy0 - 1, get(hx0 + head - 1, hy0 - 1) === "." ? "F" : get(hx0 + head - 1, hy0 - 1))
    for (let x = bx0 + 1; x < x1; x += 3) fillEmpty(x, backRear - 1, x, backRear - 1, "F")
  } else if (coat === "curly") {
    // Curls all round: a topknot, a fuller outline, puffs at the ankles.
    fillEmpty(hx0, hy0 - 2, hx0 + 2, hy0 - 1, "F")
    for (let x = bx0; x <= x1; x += 2) fillEmpty(x, backRear - 1, x, backRear - 1, "F")
    for (let y = ground - 2; y <= ground - 1; y++) for (const x of [frontX - 1, frontX + bone, rearX - 1, rearX + gap + bone]) fillEmpty(x, y, x, y, "F")
  } else if (coat === "lion") {
    // The lion clip: a full mane over the chest and neck, a topknot, shaved legs with pom-poms at the
    // ankles, a pom on the hip; the rear of the body clipped close.
    fillEmpty(x1 - 4, neckTop, x1 + 1, bottomFront + 1, "F")
    fillEmpty(hx0, hy0 - 2, hx0 + 2, hy0 - 1, "F")
    for (const x of [frontX - 1, frontX - gap - 1, rearX - 1, rearX + gap - 1]) fillEmpty(x, ground - 2, x + bone + 1, ground - 1, "F")
    fillEmpty(bx0, backRear - 1, bx0 + 2, backRear, "F")
  }

  // The eye, the nose and the tongue go on last, so no fringe or beard covers them.
  set(hx0 + head - 2, hy0 + 1, "e")
  if (breed.head === "flat") set(hx0 + head - 2, hy0 + 2, "e")
  if (get(sx0 + snout - 1, sy0) !== "a") set(sx0 + snout - 1, sy0, "n")
  // No blank cell inside the dog: a gap closed in on four sides is the mouth (a dark stitch) or is coat.
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const around = [get(x - 1, y), get(x + 1, y), get(x, y - 1), get(x, y + 1)]
      if (get(x, y) !== "." || around.some((v) => v === "." || v === "a")) continue
      const solid = around.filter((v) => /[A-Z]/.test(v))
      set(x, y, around.some((v) => v === "S" || v === "J") ? "m" : (solid.find((v) => v !== "T" && v !== "L") ?? solid[0] ?? "B"))
    }
  }
  if (look.tongue) set(sx0 + Math.max(0, snout - 2), hy0 + head + (frame.open && snout >= 2 ? 1 : 0) + (breed.head === "blocky" ? 1 : 0), "t")

  g.meta = { hx0, hy0, head, sx0, snout, muzzle, bx0, x1, top: Math.min(backRear, backFront), bottom: Math.max(bottomRear, bottomFront), ground, tailCells }
  return g
}

// ---------------------------------------------------------------- colour

const hexRgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] as [number, number, number]

/** A seeded number, the same each time for the same stitch, so markings never shimmer. */
function hash(x: number, y: number, seed: number) {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) >>> 0
  h = ((h ^ (h >>> 13)) * 1274126177) >>> 0
  return (h ^ (h >>> 16)) / 4294967296
}

/** The dog's colours, stitch by stitch: its coat, its marking, the breed standard's marks (blaze, chest,
 *  socks, tail tip, points, mask), a dark eye and nose, the rose tongue, ink arcs. */
export function paint(look: Look, g: string[][] & { meta?: Meta }, ground: string, ink = "#f5f5f5"): [number, number, number][][] {
  const breed = breedOf(look.breed)
  const a = hexRgb(look.coat)
  const s2 = hexRgb(look.second)
  const s3 = hexRgb(look.third ?? breed.colours[2])
  const gr = hexRgb(ground)
  const dark: [number, number, number] = [20, 18, 16]
  const rose = hexRgb("#e5577a")
  const seed = look.breed.length * 7 + look.marking.length
  const m = g.meta
  const extras = new Set(look.breed === breed.id && look.marking === breed.marking ? breed.extras : breed.extras.filter((e) => e === "points" || e === "darkmask"))
  const isTail = (x: number, y: number) => !!m?.tailCells.some(([tx, ty]) => tx === x && ty === y)
  const tailTip = m?.tailCells.slice(-Math.max(1, Math.floor((m?.tailCells.length ?? 0) / 3))) ?? []
  const lum = (p: [number, number, number]) => 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]
  const rim = lum(a) < 80 || lum(s2) < 80
  const filled = (x: number, y: number) => (g[y]?.[x] ?? ".") !== "." && g[y]?.[x] !== "a"
  return g.map((row, y) =>
    row.map((v, x) => {
      if (v === "." && rim && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) return [gr[0] + 22, gr[1] + 22, gr[2] + 22] as [number, number, number]
      if (v === ".") return gr
      // The eye and nose are dark; on a dark coat, or inside a dark mask, the eye is a light stitch.
      if (v === "e") return lum(a) < 80 || extras.has("darkmask") ? [150, 138, 124] : dark
      if (v === "n") return lum(a) < 80 ? [150, 138, 124] : dark
      if (v === "m") return dark
      if (v === "t") return look.tongue ? rose : a
      if (v === "a") return hexRgb(ink)
      let colour = a
      const body = m ? { top: m.top, bottom: m.bottom } : { top: 0, bottom: H }
      switch (look.marking) {
        case "solid":
          break
        case "saddle":
          if ((v === "B" && y <= body.top + Math.max(1, Math.floor((body.bottom - body.top) * 0.5)) && x < (m?.x1 ?? W) - 1) || v === "T") colour = extras.has("saddle3") ? s3 : s2
          break
        case "patches":
          if (hash(Math.floor(x / 4), Math.floor(y / 3), seed) > 0.55 && v !== "S" && v !== "J") colour = s2
          break
        case "spots":
          // Round spots: two-by-two blobs on a staggered lattice, one block in five.
          if ((Math.floor(x / 2) * 2 + Math.floor(y / 2) * 3 + seed) % 5 === 0 && (x + y) % 4 !== 3 && v !== "S" && v !== "E" && v !== "J" && !(m && Math.abs(x - (m.hx0 + m.head - 2)) <= 1 && Math.abs(y - (m.hy0 + 1)) <= 1)) colour = s2
          break
        case "merle":
          if (hash(Math.floor(x / 2), Math.floor(y / 2), seed) > 0.5) colour = s2
          if (hash(x, y, seed + 3) > 0.9) colour = hexRgb("#26231f")
          break
        case "brindle":
          if ((v === "B" || v === "L" || v === "N" || v === "H") && (x + Math.floor(y / 2)) % 3 === 0) colour = [Math.round(a[0] * 0.45), Math.round(a[1] * 0.45), Math.round(a[2] * 0.45)]
          break
        case "tuxedo":
          if (v === "S" || (v === "L" && y >= H - 3) || ((v === "B" || v === "N" || v === "F") && m && x >= m.x1 - 2 && y > m.top)) colour = s2
          break
        case "mask":
          if (v === "S" || v === "E" || v === "J") colour = s2
          break
        case "underside":
          // A light underside: belly, legs, chest, the lower face.
          if ((v === "L") || (v === "B" && m && y >= m.bottom - 1) || ((v === "N" || v === "F") && m && x >= m.x1 - 1) || v === "S" || v === "J") colour = s2
          break
      }
      if (m) {
        const { hx0, hy0, head, sx0 } = m
        const eyeX = hx0 + head - 2
        // The breed standard's marks, in the second colour.
        if (extras.has("blaze") && (v === "H" || v === "S") && x >= eyeX && x <= eyeX + 1 && y <= hy0 + 1) colour = s2
        if (extras.has("blaze") && v === "S") colour = s2
        if (extras.has("muzzle") && (v === "S" || v === "J")) colour = s2
        if (extras.has("face") && (v === "S" || v === "J" || (v === "H" && y >= hy0 + 2))) colour = s2
        if (extras.has("collar") && (v === "N" || (v === "F" && x >= m.x1 - 3 && y < m.top + 2))) colour = s2
        if (extras.has("chest") && ((v === "B" || v === "F" || v === "N") && x >= m.x1 - 2 && y > m.top)) colour = s2
        if (extras.has("socks") && v === "L" && y >= m.ground - 1) colour = s2
        if (extras.has("tailtip") && tailTip.some(([tx, ty]) => tx === x && ty === y)) colour = s2
        if (extras.has("ears") && v === "E") colour = s3
        // Tan points, in the third colour: a brow over the eye, the cheek, the chest, the lower legs.
        if (extras.has("points")) {
          if ((v === "H" && x === eyeX && y === hy0) || (v === "S" && y >= hy0 + head - 1) || (v === "J") || (v === "L" && y >= m.ground - 2 && y < m.ground) || ((v === "B" || v === "N") && x >= m.x1 - 1 && y >= m.bottom - 1)) colour = s3
        }
        // A dark mask over the muzzle and round the eye.
        if (extras.has("darkmask") && (((v === "S" || v === "J") && !extras.has("muzzle")) || (v === "H" && x >= eyeX - 1 && y >= hy0 + 1 && y <= hy0 + 2) || (breed.extras.includes("ears") ? false : v === "E" && look.ears !== "drop" && look.ears !== "long"))) colour = s3
        void sx0
      }
      return colour
    }),
  )
}

/** The dog at its stitches' size, packed RGBA rows, `scale` pixels a stitch, for a kitty image. */
export function rgba(rows: [number, number, number][][], scale: number) {
  const h = rows.length * scale
  const w = (rows[0]?.length ?? 0) * scale
  const out = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = rows[Math.floor(y / scale)]![Math.floor(x / scale)]!
      const at = (y * w + x) * 4
      out[at] = p[0]
      out[at + 1] = p[1]
      out[at + 2] = p[2]
      out[at + 3] = 255
    }
  }
  return { pixels: out, width: w, height: h }
}

/** The tightest box round the dog's stitches. */
export function bounds(g: string[][]) {
  let x0 = W
  let y0 = H
  let x1 = 0
  let y1 = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y]![x] !== ".") ((x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y)))
  return { x0, y0, x1, y1 }
}

/** A random dog: any breed, its own coat or another, any pose. */
export function surprise(rand = Math.random): Look {
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)] as T
  const breed = pick(BREEDS)
  const look = lookOf(breed)
  if (rand() < 0.3) look.coat = pick(COAT_COLOURS)[1]
  if (rand() < 0.2) look.marking = pick(MARKINGS)
  look.pose = pick(POSES)
  return look
}
