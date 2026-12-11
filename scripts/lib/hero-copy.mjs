// The oracle hero's own words (scripts/generate-oracle-hero.mjs). Never the oracle's conversation text (O2): these are
// written by us, then measured in the oracle's own font (fixtures/text-metrics.json).
export const BOT = 'Oracle';
export const GREETING = 'Hi! What should we work on first?';
export const DRAFT = 'How much storage do you have, and where?';
export const ACK = 'Let me look at the disk on my computer.';
export const ANSWER = 'My computer has 128 GB of storage, and about 122 GB is free. Work in progress lives in one folder and files I keep live in my home folder, both on the same disk. It is my own machine in the cloud, separate from your Mac.';
export const LABELS = ['Checking system storage', 'Typing…'];
export const PLACEHOLDER = `Message ${BOT}`;
export const TIME = 'Today 9:41 PM';
export const BUBBLE_TEXT = [GREETING, DRAFT, ACK, ANSWER];
