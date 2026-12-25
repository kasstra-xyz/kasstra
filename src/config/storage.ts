/* Browser storage keys. Neutral on purpose, so renaming the project never orphans what a browser already holds. */
const PREFIX = "ks1";
export const storageKey = (...parts: string[]) => [PREFIX, ...parts].join(".");
