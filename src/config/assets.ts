/* Every image slot of the site. Replace a file in public/art with a .webp of the same size and crop (3:2, black background). */
const art = (file: string, alt: string) => ({ src: `/art/${file}.webp`, alt, width: 1536, height: 1024 });

export const ART = {
  citadel: art("citadel", "A walled citadel with a central keep, joined by causeways to three small outposts"),
  vault: art("vault", "A round strongroom with its door open and bars stacked inside"),
  keys: art("two-keys", "Two different keys on pedestals, both wired to one gate"),
  courier: art("courier", "A small courier cart on a short rail between two stops"),
  drawbridge: art("drawbridge", "A gatehouse with its drawbridge pulled up and a lever beside it"),
  tablets: art("tablets", "A row of stone tablets joined by a chain"),
  plate: art("plate", "A plate of modules wired to one central block"),
  stronghold: art("stronghold", "A stronghold on stepped rock with an open gate"),
} as const;
