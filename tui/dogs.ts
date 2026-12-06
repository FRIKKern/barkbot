// The Barkie creator's dogs: 71 breeds, grouped as the FCI groups them (ten groups, then mixed), each drawn in our dog-family
// hand (look6 marks and the park dogs: square stitches, facing right, one rose stitch at most, the tongue).
// Ours: BarkBot's real New Bot dialog picks a name, a shape and a colour; breeds, coats and poses are this
// demo's own. Every dog is built from the same parts (body, legs, neck, head, snout, ears, tail, coat), so
// the family stays consistent and each breed reads by its silhouette.

export type Ears = "prick" | "bat" | "drop" | "long" | "folded" | "rose"
export type Tail = "curl" | "sickle" | "straight" | "saber" | "docked" | "plume" | "otter" | "whip"
export type Coat = "smooth" | "wire" | "long" | "curly" | "fluffy" | "corded"
export type Size = "toy" | "small" | "medium" | "large" | "giant"
export type Pose = "stand" | "sit" | "bark" | "play"
export type Marking = "solid" | "patches" | "saddle" | "merle" | "brindle" | "spots" | "tuxedo" | "mask"

export interface Build {
  /** Leg length, body length and depth, neck, head and snout, in stitches at the "large" size. */
  leg: number
  body: number
  depth: number
  neck: number
  head: number
  snout: number
  /** How deep the snout is: 1 slim (sighthound), 2, 3 blunt (bulldog). */
  muzzle: number
  /** The chest dips below the belly: 0 none, 1, 2 deep (sighthound tuck-up). */
  tuck: number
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
  build: Partial<Build>
  colours: [string, string]
  marking: Marking
}

export const COAT_COLOURS: [string, string][] = [
  ["Black", "#26231f"],
  ["White", "#f2efe8"],
  ["Cream", "#e8d6b0"],
  ["Gold", "#d9a54a"],
  ["Tan", "#b98552"],
  ["Red", "#a8542a"],
  ["Chocolate", "#5e3b26"],
  ["Blue grey", "#7d8894"],
  ["Silver", "#b8bcc0"],
  ["Sable", "#8c6a3c"],
  ["Ink", "#f5f5f5"],
]
export const MARKINGS: Marking[] = ["solid", "patches", "saddle", "merle", "brindle", "spots", "tuxedo", "mask"]
export const EARS: Ears[] = ["prick", "bat", "drop", "long", "folded", "rose"]
export const TAILS: Tail[] = ["curl", "sickle", "straight", "saber", "docked", "plume", "otter", "whip"]
export const SIZES: Size[] = ["toy", "small", "medium", "large", "giant"]
export const POSES: Pose[] = ["sit", "stand", "bark", "play"]
export const COATS: Coat[] = ["smooth", "wire", "long", "curly", "fluffy", "corded"]

const c = (name: string) => COAT_COLOURS.find(([n]) => n === name)?.[1] ?? "#888888"
const b = (id: string, name: string, group: string, ears: Ears, tail: Tail, coat: Coat, size: Size, build: Partial<Build>, one: string, two: string, marking: Marking): Breed => ({
  id,
  name,
  group,
  ears,
  tail,
  coat,
  size,
  build,
  colours: [c(one), c(two)],
  marking,
})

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

export const BREEDS: Breed[] = [
  // 1 Sheepdogs and cattle dogs
  b("german-shepherd", "German Shepherd", GROUPS[0]!, "prick", "saber", "smooth", "large", { neck: 4, snout: 5 }, "Tan", "Black", "saddle"),
  b("border-collie", "Border Collie", GROUPS[0]!, "folded", "saber", "long", "medium", { body: 15 }, "Black", "White", "tuxedo"),
  b("australian-shepherd", "Australian Shepherd", GROUPS[0]!, "folded", "docked", "long", "medium", {}, "Blue grey", "White", "merle"),
  b("shetland-sheepdog", "Shetland Sheepdog", GROUPS[0]!, "folded", "plume", "fluffy", "small", { snout: 5, muzzle: 1 }, "Sable", "White", "tuxedo"),
  b("pembroke-corgi", "Pembroke Welsh Corgi", GROUPS[0]!, "prick", "docked", "smooth", "small", { leg: 3, body: 17, depth: 6 }, "Red", "White", "tuxedo"),
  b("belgian-malinois", "Belgian Malinois", GROUPS[0]!, "prick", "saber", "smooth", "large", { depth: 5 }, "Tan", "Black", "mask"),
  b("old-english-sheepdog", "Old English Sheepdog", GROUPS[0]!, "drop", "docked", "corded", "large", { depth: 8, snout: 2, muzzle: 3 }, "Silver", "White", "patches"),
  b("rough-collie", "Rough Collie", GROUPS[0]!, "folded", "plume", "fluffy", "large", { snout: 6, muzzle: 1 }, "Sable", "White", "tuxedo"),
  // 2 Pinschers, molossers and mountain dogs
  b("doberman", "Dobermann", GROUPS[1]!, "prick", "docked", "smooth", "large", { leg: 9, depth: 5, neck: 4, snout: 5 }, "Black", "Tan", "mask"),
  b("rottweiler", "Rottweiler", GROUPS[1]!, "rose", "docked", "smooth", "large", { depth: 7, bone: 2, muzzle: 3 }, "Black", "Tan", "mask"),
  b("boxer", "Boxer", GROUPS[1]!, "rose", "docked", "smooth", "large", { snout: 2, muzzle: 3, depth: 6 }, "Gold", "White", "brindle"),
  b("great-dane", "Great Dane", GROUPS[1]!, "drop", "whip", "smooth", "giant", { leg: 11, depth: 6, neck: 5, snout: 5, muzzle: 3 }, "Black", "White", "patches"),
  b("bernese", "Bernese Mountain Dog", GROUPS[1]!, "drop", "plume", "long", "giant", { depth: 8, bone: 2 }, "Black", "White", "tuxedo"),
  b("saint-bernard", "Saint Bernard", GROUPS[1]!, "drop", "saber", "fluffy", "giant", { depth: 8, bone: 2, muzzle: 3, snout: 3 }, "Red", "White", "patches"),
  b("newfoundland", "Newfoundland", GROUPS[1]!, "drop", "saber", "fluffy", "giant", { depth: 8, bone: 2, muzzle: 3 }, "Black", "Black", "solid"),
  b("miniature-schnauzer", "Miniature Schnauzer", GROUPS[1]!, "folded", "docked", "wire", "small", { body: 12, snout: 4, muzzle: 3 }, "Silver", "Black", "mask"),
  b("bulldog", "Bulldog", GROUPS[1]!, "rose", "docked", "smooth", "medium", { leg: 4, depth: 8, bone: 2, snout: 1, muzzle: 3, body: 13 }, "White", "Tan", "patches"),
  // 3 Terriers
  b("jack-russell", "Jack Russell Terrier", GROUPS[2]!, "folded", "straight", "smooth", "small", { body: 12 }, "White", "Tan", "patches"),
  b("yorkshire-terrier", "Yorkshire Terrier", GROUPS[2]!, "prick", "straight", "long", "toy", { body: 12 }, "Blue grey", "Tan", "saddle"),
  b("westie", "West Highland White Terrier", GROUPS[2]!, "prick", "straight", "wire", "small", { leg: 4, body: 13, muzzle: 3 }, "White", "White", "solid"),
  b("scottish-terrier", "Scottish Terrier", GROUPS[2]!, "prick", "straight", "wire", "small", { leg: 3, body: 15, depth: 6, snout: 5, muzzle: 3 }, "Black", "Black", "solid"),
  b("bull-terrier", "Bull Terrier", GROUPS[2]!, "prick", "whip", "smooth", "medium", { snout: 5, muzzle: 3, bone: 2 }, "White", "Red", "patches"),
  b("airedale", "Airedale Terrier", GROUPS[2]!, "folded", "straight", "wire", "large", { snout: 6, muzzle: 3 }, "Tan", "Black", "saddle"),
  b("staffordshire", "Staffordshire Bull Terrier", GROUPS[2]!, "rose", "whip", "smooth", "medium", { leg: 5, depth: 7, bone: 2, snout: 3, muzzle: 3 }, "Red", "White", "tuxedo"),
  // 4 Dachshunds
  b("dachshund", "Dachshund", GROUPS[3]!, "long", "saber", "smooth", "small", { leg: 2, body: 20, depth: 5 }, "Red", "Red", "solid"),
  b("longhaired-dachshund", "Longhaired Dachshund", GROUPS[3]!, "long", "plume", "long", "small", { leg: 2, body: 20, depth: 5 }, "Chocolate", "Tan", "mask"),
  b("wirehaired-dachshund", "Wirehaired Dachshund", GROUPS[3]!, "long", "saber", "wire", "small", { leg: 2, body: 20, depth: 5, muzzle: 3 }, "Sable", "Tan", "brindle"),
  // 5 Spitz and primitive types
  b("siberian-husky", "Siberian Husky", GROUPS[4]!, "prick", "sickle", "fluffy", "medium", {}, "Blue grey", "White", "saddle"),
  b("alaskan-malamute", "Alaskan Malamute", GROUPS[4]!, "prick", "plume", "fluffy", "large", { depth: 7, bone: 2 }, "Silver", "White", "saddle"),
  b("shiba-inu", "Shiba Inu", GROUPS[4]!, "prick", "curl", "smooth", "small", { body: 12 }, "Red", "White", "tuxedo"),
  b("akita", "Akita", GROUPS[4]!, "prick", "curl", "fluffy", "large", { depth: 7, muzzle: 3 }, "Red", "White", "tuxedo"),
  b("pomeranian", "Pomeranian", GROUPS[4]!, "prick", "plume", "fluffy", "toy", { body: 10, snout: 2 }, "Gold", "Gold", "solid"),
  b("samoyed", "Samoyed", GROUPS[4]!, "prick", "plume", "fluffy", "large", {}, "White", "White", "solid"),
  b("norwegian-elkhound", "Norwegian Elkhound", GROUPS[4]!, "prick", "curl", "fluffy", "medium", { body: 13 }, "Silver", "Black", "saddle"),
  b("basenji", "Basenji", GROUPS[4]!, "bat", "curl", "smooth", "small", { leg: 7, body: 12 }, "Red", "White", "tuxedo"),
  b("chow-chow", "Chow Chow", GROUPS[4]!, "prick", "curl", "fluffy", "medium", { snout: 2, muzzle: 3, depth: 7 }, "Red", "Red", "solid"),
  // 6 Scent hounds
  b("beagle", "Beagle", GROUPS[5]!, "long", "sickle", "smooth", "small", { body: 13 }, "Tan", "White", "saddle"),
  b("basset-hound", "Basset Hound", GROUPS[5]!, "long", "saber", "smooth", "medium", { leg: 3, body: 19, depth: 7, bone: 2, muzzle: 3 }, "Tan", "White", "patches"),
  b("bloodhound", "Bloodhound", GROUPS[5]!, "long", "saber", "smooth", "large", { depth: 7, muzzle: 3, snout: 5 }, "Red", "Black", "saddle"),
  b("dalmatian", "Dalmatian", GROUPS[5]!, "drop", "whip", "smooth", "large", {}, "White", "Black", "spots"),
  b("rhodesian-ridgeback", "Rhodesian Ridgeback", GROUPS[5]!, "drop", "saber", "smooth", "large", { leg: 9 }, "Gold", "Red", "saddle"),
  // 7 Pointing dogs
  b("german-shorthaired-pointer", "German Shorthaired Pointer", GROUPS[6]!, "drop", "docked", "smooth", "large", { leg: 9, snout: 5 }, "Chocolate", "White", "patches"),
  b("irish-setter", "Irish Setter", GROUPS[6]!, "long", "plume", "long", "large", { leg: 9, snout: 6, muzzle: 2 }, "Red", "Red", "solid"),
  b("weimaraner", "Weimaraner", GROUPS[6]!, "drop", "docked", "smooth", "large", { leg: 9 }, "Silver", "Silver", "solid"),
  b("vizsla", "Vizsla", GROUPS[6]!, "drop", "whip", "smooth", "large", { leg: 9 }, "Red", "Red", "solid"),
  b("english-pointer", "English Pointer", GROUPS[6]!, "drop", "whip", "smooth", "large", { leg: 9, neck: 4 }, "White", "Tan", "patches"),
  // 8 Retrievers, flushing and water dogs
  b("labrador", "Labrador Retriever", GROUPS[7]!, "drop", "otter", "smooth", "large", { depth: 7 }, "Gold", "Gold", "solid"),
  b("golden-retriever", "Golden Retriever", GROUPS[7]!, "drop", "plume", "long", "large", {}, "Gold", "Cream", "solid"),
  b("cocker-spaniel", "Cocker Spaniel", GROUPS[7]!, "long", "docked", "long", "small", { body: 12, snout: 3 }, "Gold", "Gold", "solid"),
  b("springer-spaniel", "English Springer Spaniel", GROUPS[7]!, "long", "docked", "long", "medium", {}, "Chocolate", "White", "patches"),
  b("portuguese-water-dog", "Portuguese Water Dog", GROUPS[7]!, "drop", "plume", "curly", "medium", {}, "Black", "White", "tuxedo"),
  b("toller", "Nova Scotia Duck Tolling Retriever", GROUPS[7]!, "drop", "plume", "long", "medium", {}, "Red", "White", "tuxedo"),
  // 9 Companion and toy dogs
  b("poodle", "Poodle", GROUPS[8]!, "long", "straight", "curly", "large", { leg: 9, snout: 5, muzzle: 1 }, "White", "White", "solid"),
  b("bichon-frise", "Bichon Frisé", GROUPS[8]!, "drop", "plume", "curly", "small", { body: 11, snout: 2 }, "White", "White", "solid"),
  b("shih-tzu", "Shih Tzu", GROUPS[8]!, "long", "plume", "long", "toy", { leg: 3, body: 12, snout: 1 }, "Gold", "White", "patches"),
  b("pug", "Pug", GROUPS[8]!, "rose", "curl", "smooth", "small", { body: 11, depth: 6, snout: 1, muzzle: 3, bone: 2 }, "Cream", "Black", "mask"),
  b("french-bulldog", "French Bulldog", GROUPS[8]!, "bat", "docked", "smooth", "small", { leg: 4, body: 11, depth: 6, snout: 1, muzzle: 3, bone: 2 }, "Cream", "White", "solid"),
  b("cavalier", "Cavalier King Charles Spaniel", GROUPS[8]!, "long", "plume", "long", "small", { body: 12, snout: 2 }, "Red", "White", "patches"),
  b("chihuahua", "Chihuahua", GROUPS[8]!, "bat", "sickle", "smooth", "toy", { body: 10, snout: 2 }, "Cream", "Cream", "solid"),
  b("maltese", "Maltese", GROUPS[8]!, "long", "plume", "long", "toy", { leg: 3, body: 11, snout: 2 }, "White", "White", "solid"),
  b("boston-terrier", "Boston Terrier", GROUPS[8]!, "bat", "docked", "smooth", "small", { body: 11, snout: 1, muzzle: 3 }, "Black", "White", "tuxedo"),
  b("papillon", "Papillon", GROUPS[8]!, "bat", "plume", "long", "toy", { body: 10, snout: 3, muzzle: 1 }, "White", "Red", "patches"),
  // 10 Sighthounds
  b("greyhound", "Greyhound", GROUPS[9]!, "folded", "whip", "smooth", "large", { leg: 10, depth: 6, tuck: 2, snout: 6, muzzle: 1, neck: 5 }, "Blue grey", "Blue grey", "solid"),
  b("whippet", "Whippet", GROUPS[9]!, "folded", "whip", "smooth", "medium", { leg: 9, depth: 5, tuck: 2, snout: 6, muzzle: 1, neck: 4 }, "Cream", "White", "patches"),
  b("afghan-hound", "Afghan Hound", GROUPS[9]!, "long", "sickle", "long", "large", { leg: 10, tuck: 1, snout: 6, muzzle: 1, neck: 5 }, "Cream", "Black", "mask"),
  b("borzoi", "Borzoi", GROUPS[9]!, "folded", "saber", "long", "giant", { leg: 11, tuck: 2, snout: 7, muzzle: 1, neck: 4 }, "White", "Gold", "patches"),
  b("saluki", "Saluki", GROUPS[9]!, "long", "sickle", "smooth", "large", { leg: 10, tuck: 2, snout: 6, muzzle: 1 }, "Cream", "Cream", "solid"),
  b("irish-wolfhound", "Irish Wolfhound", GROUPS[9]!, "folded", "saber", "wire", "giant", { leg: 11, depth: 7, tuck: 1, snout: 6 }, "Silver", "Silver", "solid"),
  b("italian-greyhound", "Italian Greyhound", GROUPS[9]!, "folded", "whip", "smooth", "small", { leg: 8, depth: 4, tuck: 2, snout: 5, muzzle: 1, body: 11 }, "Blue grey", "White", "tuxedo"),
  // Mixed
  b("street-dog", "Street dog", GROUPS[10]!, "folded", "sickle", "smooth", "medium", {}, "Tan", "White", "tuxedo"),
  b("my-mutt", "My own mutt", GROUPS[10]!, "drop", "straight", "smooth", "medium", {}, "Tan", "Cream", "patches"),
]

export interface Look {
  breed: string
  coat: string
  second: string
  marking: Marking
  ears: Ears
  tail: Tail
  size: Size
  pose: Pose
  tongue: boolean
}

export function lookOf(breed: Breed): Look {
  return { breed: breed.id, coat: breed.colours[0], second: breed.colours[1], marking: breed.marking, ears: breed.ears, tail: breed.tail, size: breed.size, pose: "stand", tongue: true }
}

export const breedOf = (id: string) => BREEDS.find((one) => one.id === id) ?? (BREEDS[0] as Breed)

// ---------------------------------------------------------------- drawing

/** A dog as stitches: each cell a part (B body, L leg, N neck, H head, S snout, E ear, T tail, F fringe),
 *  or e eye, n nose, t tongue, a bark arc, . empty. 40 wide, 28 high, ground on the last row. */
export const W = 40
export const H = 28

const SCALE: Record<Size, number> = { toy: 0.55, small: 0.72, medium: 0.86, large: 1, giant: 1.12 }

export interface Frame {
  /** The tail's frame for a wag, 0 or 1. */
  wag: number
  /** The mouth is open (a bark). */
  open: boolean
}

export function drawDog(look: Look, frame: Frame = { wag: 0, open: false }): string[][] {
  const breed = breedOf(look.breed)
  const k = SCALE[look.size]
  const base: Build = { leg: 7, body: 15, depth: 6, neck: 2, head: 6, snout: 4, muzzle: 2, tuck: 0, bone: 1 }
  const bd: Build = { ...base, ...breed.build }
  const r = (n: number, min = 1) => Math.max(min, Math.round(n * k))
  const leg = r(bd.leg, 1)
  const body = r(bd.body, 6)
  const depth = r(bd.depth, 3)
  const neck = r(bd.neck, 1)
  const head = r(bd.head, 3)
  const snout = bd.snout <= 1 ? 1 : r(bd.snout, 1)
  const muzzle = Math.min(bd.muzzle, Math.max(1, head - 2))
  const bone = bd.bone
  const g: string[][] = Array.from({ length: H }, () => Array.from({ length: W }, () => "."))
  const set = (x: number, y: number, v: string) => {
    if (x >= 0 && y >= 0 && x < W && y < H) g[y]![x] = v
  }
  const get = (x: number, y: number) => (x >= 0 && y >= 0 && x < W && y < H ? g[y]![x]! : "")
  const fill = (x0: number, y0: number, x1: number, y1: number, v: string) => {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) set(x, y, v)
  }

  const ground = H - 1
  const pose = look.pose
  // The body runs from the rump (x0) to the chest (x1); its back is level, raised at the front when it sits,
  // lowered at the front in a play bow.
  const x0 = Math.max(4, Math.floor((W - body - snout - head + 2) / 2))
  const x1 = x0 + body - 1
  const lift = pose === "sit" ? Math.round(leg * 0.9) + 2 : pose === "play" ? -Math.max(2, Math.round(leg * 0.6)) : 0
  const bottomRear = pose === "sit" ? ground - 1 : ground - leg
  const bottomFront = pose === "sit" ? ground - leg : pose === "play" ? ground - leg - lift : ground - leg
  const backRear = bottomRear - depth + 1 + (pose === "sit" ? 0 : 0)
  const backFront = bottomFront - depth + 1
  const sitShort = pose === "sit" ? Math.round(body * 0.35) : 0
  const bx0 = x0 + sitShort
  for (let x = bx0; x <= x1; x++) {
    const t = (x - bx0) / Math.max(1, x1 - bx0)
    const top = Math.round(backRear + (backFront - backRear) * t)
    let bottom = Math.round(bottomRear + (bottomFront - bottomRear) * t)
    // The chest is deeper than the belly; a sighthound's belly tucks up.
    if (bd.tuck && t > 0.15 && t < 0.6) bottom -= bd.tuck
    if (t > 0.65) bottom += 1
    fill(x, top, x, bottom, "B")
  }
  // Round the rump and the chest's top corners.
  set(bx0, backRear, ".")
  set(x1, Math.round(backFront), get(x1, Math.round(backFront)) === "B" ? "B" : ".")

  // Legs: two at the front, two at the back, the far one a stitch behind; a sitting dog folds the back pair.
  const legCols = (x: number) => Array.from({ length: bone }, (_, i) => x + i)
  const frontX = x1 - 1 - bone
  const rearX = bx0 + 1
  const drawLeg = (x: number, from: number, to: number, v = "L") => {
    for (const lx of legCols(x)) fill(lx, from, lx, to, v)
  }
  if (pose === "sit") {
    drawLeg(frontX, bottomFront, ground)
    drawLeg(frontX - 2, bottomFront, ground)
    // The haunch, folded on the ground, its paw forward.
    fill(bx0 - 1, ground - 3, bx0 + Math.max(2, Math.round(body * 0.25)), ground, "B")
    fill(bx0 + 1, ground, bx0 + Math.max(4, Math.round(body * 0.35)), ground, "L")
  } else if (pose === "play") {
    // Front legs stretched forward along the ground, rear legs straight.
    fill(x1 - 1, ground - 1, x1 + Math.max(3, Math.round(leg * 0.7)), ground, "L")
    drawLeg(rearX, bottomRear, ground)
    drawLeg(rearX + 2, bottomRear, ground)
  } else {
    // The near leg, and the far one a leg's width plus a stitch behind it.
    const gap = bone + 1
    drawLeg(frontX, bottomFront, ground)
    drawLeg(frontX - gap, bottomFront + 1, ground)
    drawLeg(rearX + gap, bottomRear, ground)
    drawLeg(rearX, bottomRear + 1, ground)
    // Paws forward a stitch; the hock steps back a stitch at the bottom.
    set(frontX + bone, ground, "L")
    if (leg >= 4) set(rearX - 1, ground - 1, "L")
  }

  // Neck and head, at the chest's top; a barking dog lifts its head a little.
  const raise = pose === "bark" ? 1 : 0
  // The neck leans forward from the withers to the back of the skull.
  const neckTop = backFront - neck - raise
  for (let i = 0; i <= neck + 1; i++) fill(x1 - 2 + Math.floor(i / 2), backFront - i, x1 + Math.floor(i / 2), backFront - i, "N")
  const hx0 = x1
  const hy0 = neckTop - head + 3
  // The skull: rounded at the back top corner.
  fill(hx0, hy0, hx0 + head - 1, hy0 + head - 1, "H")
  set(hx0, hy0, ".")
  set(hx0 + head - 1, hy0, ".")
  // The snout, from the skull's front, its depth the muzzle's, its nose on top at the tip.
  const sy0 = hy0 + head - 1 - muzzle + 1
  const sx0 = hx0 + head
  fill(sx0, sy0, sx0 + snout - 1, hy0 + head - 1, "S")
  set(sx0 + snout - 1, sy0, "n")
  // The stop: a step down from forehead to snout, and the eye a stitch behind it.
  set(hx0 + head - 2, hy0 + 1, "e")
  if (frame.open) {
    // A bark: the jaw drops and the mouth opens; the arcs of the sound.
    for (let x = sx0; x < sx0 + snout; x++) set(x, hy0 + head, "S")
    set(sx0 + snout - 1, hy0 + head - 1, ".")
    if (snout > 1) set(sx0 + snout - 2, hy0 + head - 1, ".")
    const ax = sx0 + snout + 1
    set(ax, sy0 - 1, "a")
    set(ax + 1, sy0, "a")
    set(ax + 1, sy0 + 1, "a")
    set(ax, sy0 + 2, "a")
    set(ax + 2, sy0 - 2, "a")
    set(ax + 3, sy0 - 1, "a")
    set(ax + 3, sy0, "a")
    set(ax + 3, sy0 + 1, "a")
    set(ax + 3, sy0 + 2, "a")
    set(ax + 2, sy0 + 3, "a")
  }
  // The tongue: one stitch hanging below the jaw, behind the snout's tip.
  if (look.tongue) set(sx0 + Math.max(0, snout - 2), hy0 + head + (frame.open ? 1 : 0), "t")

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
  const ty = backRear + (pose === "play" ? 0 : 0)
  const wag = frame.wag ? 1 : 0
  const tail = look.tail
  if (tail === "curl") {
    // Over the back in a ring.
    set(tx + 1, ty - 1, "T")
    set(tx, ty - 2, "T")
    set(tx + 1, ty - 3, "T")
    set(tx + 2, ty - 3, "T")
    set(tx + 3, ty - 2 + wag, "T")
  } else if (tail === "sickle") {
    set(tx, ty - 1, "T")
    set(tx - 1, ty - 2, "T")
    set(tx - 1, ty - 3 - wag, "T")
    set(tx, ty - 4 - wag, "T")
  } else if (tail === "straight") {
    set(tx, ty, "T")
    set(tx - 1, ty - 1 - wag, "T")
    set(tx - 1, ty - 2 - wag, "T")
  } else if (tail === "saber") {
    for (let i = 0; i < Math.max(3, Math.round(leg * 0.8)); i++) set(tx - Math.min(2, Math.floor(i / 2)) - (i > 3 ? wag : 0), ty + i, "T")
  } else if (tail === "docked") {
    set(tx, ty, "T")
  } else if (tail === "plume") {
    fill(tx - 1, ty - 1, tx, ty - 1, "T")
    fill(tx - 3, ty - 3 - wag, tx - 1, ty - 2 - wag, "T")
    set(tx - 2, ty - 4 - wag, "T")
    set(tx, ty - 2, "T")
  } else if (tail === "otter") {
    fill(tx - 1, ty, tx, ty + 1, "T")
    fill(tx - 2, ty + 2, tx - 1, ty + 3 + wag, "T")
  } else if (tail === "whip") {
    set(tx, ty + 1, "T")
    set(tx - 1, ty + 2, "T")
    set(tx - 2, ty + 3 + wag, "T")
    set(tx - 2, ty + 4 + wag, "T")
  }

  // The coat: what it does to the outline.
  const coat = breedOf(look.breed).coat
  const filled = (v: string) => "BLNHSET".includes(v)
  const edge = (fn: (x: number, y: number) => void) => {
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (g[y]![x] === "." && fn) fn(x, y)
  }
  if (coat === "long" || coat === "fluffy" || coat === "corded") {
    // A fringe under the body and behind the legs; a fluffy coat's ruff round the neck.
    for (let x = bx0 + 1; x < x1; x++) {
      for (let y = 0; y < H - 1; y++) {
        if (g[y]![x] === "B" && g[y + 1]![x] === "." && y + 1 < ground) {
          set(x, y + 1, "F")
          if (coat !== "long" || x % 2) break
          break
        }
      }
    }
    if (coat === "fluffy" || coat === "corded") {
      // A ruff round the neck and a fuller chest; the back stays smooth.
      fill(x1 - 3, neckTop + 1, x1 + 1, backFront + 2, "F")
      for (let y = backFront + 1; y <= bottomFront + 1; y++) if (get(x1 + 1, y) === ".") set(x1 + 1, y, "F")
    }
    if (coat === "corded") for (let x = hx0 - 1; x <= sx0 + snout - 1; x++) if (get(x, hy0 - 1) === ".") set(x, hy0 - 1, "F")
  } else if (coat === "wire") {
    // A beard under the snout, brows, and a broken line along the back.
    set(sx0 + snout - 1, hy0 + head, "F")
    set(sx0 + snout - 2, hy0 + head, "F")
    set(hx0 + head - 1, hy0 - 1, "F")
    for (let x = bx0 + 1; x < x1; x += 3) set(x, backRear - 1, "F")
  } else if (coat === "curly") {
    // Puffs: topknot, tail pom, ankles.
    fill(hx0, hy0 - 2, hx0 + 2, hy0 - 1, "F")
    for (let y = ground - 2; y <= ground - 1; y++) for (const x of [frontX - 1, frontX + bone, rearX - 1, rearX + 2]) if (get(x, y) === ".") set(x, y, "F")
  }
  void edge
  void filled
  // The eye and the tongue go on last, so no fringe or beard covers them.
  set(hx0 + head - 2, hy0 + 1, "e")
  if (look.tongue) {
    const ty0 = hy0 + head + (frame.open ? 1 : 0)
    set(sx0 + Math.max(0, snout - 2), ty0, "t")
  }
  return g
}

// ---------------------------------------------------------------- colour

const hex = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] as [number, number, number]

/** A seeded number, the same each time for the same stitch, so markings never shimmer. */
function hash(x: number, y: number, seed: number) {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) >>> 0
  h = ((h ^ (h >>> 13)) * 1274126177) >>> 0
  return (h ^ (h >>> 16)) / 4294967296
}

/** The dog's colours, stitch by stitch: its coat, the second colour where its marking puts it, a dark eye
 *  and nose, the rose tongue, ink arcs. `ground` shows through the empty stitches. */
export function paint(look: Look, g: string[][], ground: string, ink = "#f5f5f5"): [number, number, number][][] {
  const a = hex(look.coat)
  const s2 = hex(look.second)
  const gr = hex(ground)
  const dark: [number, number, number] = [20, 18, 16]
  const rose = hex("#e5577a")
  const seed = look.breed.length * 7 + look.marking.length
  // The body's rows, for a saddle, and its columns, for brindle.
  let top = H
  let bottom = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y]![x] === "B") ((top = Math.min(top, y)), (bottom = Math.max(bottom, y)))
  return g.map((row, y) =>
    row.map((v, x) => {
      if (v === ".") return gr
      if (v === "e" || v === "n") return look.coat === "#26231f" ? [70, 64, 58] : dark
      if (v === "t") return look.tongue ? rose : a
      if (v === "a") return hex(ink)
      let second = false
      switch (look.marking) {
        case "solid":
          break
        case "saddle":
          second = (v === "B" && y <= top + Math.max(1, Math.floor((bottom - top) * 0.45))) || v === "T" || (v === "N" && y < top)
          break
        case "patches":
          second = hash(Math.floor(x / 4), Math.floor(y / 3), seed) > 0.55 && v !== "S"
          break
        case "spots":
          second = hash(x, y, seed) > 0.78 && v !== "S"
          break
        case "merle":
          second = hash(Math.floor(x / 2), Math.floor(y / 2), seed) > 0.5
          break
        case "brindle":
          second = (v === "B" || v === "L" || v === "N") && (x + Math.floor(y / 2)) % 3 === 0
          break
        case "tuxedo": {
          // The chest and the front of the neck, the paws, the muzzle.
          let right = 0
          for (let xx = 0; xx < W; xx++) if (g[top]?.[xx] === "B") right = xx
          second = v === "S" || (v === "L" && y >= H - 3) || (v === "F" && x >= right - 3) || ((v === "B" || v === "N") && x >= right - 2 && y >= top + 1)
          break
        }
        case "mask":
          second = v === "S" || v === "E"
          break
      }
      return second ? s2 : a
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

/** The tightest box round the dog's stitches, for an avatar. */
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
  if (rand() < 0.4) look.coat = pick(COAT_COLOURS)[1]
  if (rand() < 0.3) look.marking = pick(MARKINGS)
  look.pose = pick(POSES)
  return look
}
