// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The names people post under: two words, an adjective and an animal, picked
 * from a hash of the random id their browser keeps. The Worker works the name
 * out from the id it is sent and ignores anything else, so nobody can choose
 * a name, take someone else's, or pass as Axiom (none of these words is it).
 * The page works out the same name to show "Posting as …".
 */

const ADJECTIVES = [
  "Agile", "Amber", "Ample", "Brave", "Breezy", "Bright", "Brisk", "Calm", "Candid", "Cheery",
  "Civic", "Clever", "Cosmic", "Cozy", "Crisp", "Curious", "Daring", "Dapper", "Deft", "Dreamy",
  "Eager", "Early", "Earnest", "Epic", "Fair", "Fancy", "Fearless", "Fluffy", "Fond", "Frank",
  "Fresh", "Frosty", "Gentle", "Giddy", "Glad", "Golden", "Grand", "Happy", "Hardy", "Hasty",
  "Hearty", "Honest", "Humble", "Jolly", "Jovial", "Keen", "Kind", "Lively", "Lucid", "Lucky",
  "Lunar", "Mellow", "Merry", "Mighty", "Misty", "Modest", "Nifty", "Nimble", "Noble", "Peppy",
  "Plucky", "Polite", "Proud", "Quick", "Quiet", "Quirky", "Rapid", "Rosy", "Rustic", "Sage",
  "Sandy", "Savvy", "Serene", "Sharp", "Shiny", "Silent", "Silver", "Sleek", "Smooth", "Snappy",
  "Snowy", "Solar", "Spry", "Steady", "Stellar", "Sturdy", "Sunny", "Swift", "Tidy", "Trusty",
  "Upbeat", "Velvet", "Vivid", "Warm", "Wary", "Whimsy", "Wise", "Witty", "Zany", "Zesty",
];

const ANIMALS = [
  "Alpaca", "Badger", "Bat", "Beaver", "Bison", "Bobcat", "Camel", "Caribou", "Cheetah", "Cobra",
  "Condor", "Cougar", "Coyote", "Crane", "Cricket", "Dingo", "Dolphin", "Donkey", "Eagle", "Echidna",
  "Egret", "Falcon", "Ferret", "Finch", "Flamingo", "Fox", "Gazelle", "Gecko", "Gibbon", "Giraffe",
  "Goose", "Gopher", "Heron", "Hippo", "Ibis", "Iguana", "Impala", "Jackal", "Jaguar", "Kestrel",
  "Kiwi", "Koala", "Lemur", "Leopard", "Llama", "Lobster", "Lynx", "Magpie", "Mantis", "Marmot",
  "Meerkat", "Mole", "Moose", "Narwhal", "Newt", "Ocelot", "Octopus", "Okapi", "Orca", "Osprey",
  "Otter", "Owl", "Panda", "Panther", "Parrot", "Pelican", "Penguin", "Pika", "Platypus", "Puffin",
  "Quokka", "Quail", "Rabbit", "Raven", "Robin", "Salmon", "Seal", "Shrew", "Sloth", "Sparrow",
  "Squid", "Stoat", "Swan", "Tapir", "Tiger", "Toucan", "Turtle", "Viper", "Vole", "Walrus",
  "Wallaby", "Weasel", "Wombat", "Wren", "Yak", "Zebra", "Bee", "Crab", "Deer", "Mink",
];

/** The name the Worker shows for the maintainer's posts and comments. */
export const ADMIN_NAME = "Axiom";

/** A browser's id, hashed: what the database keeps in place of the id itself. */
export async function hashId(id: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The two-word name for a hashed id (hex). The same hash always gives the same name. */
export function nameOf(hash: string): string {
  const a = parseInt(hash.slice(0, 8), 16) || 0;
  const b = parseInt(hash.slice(8, 16), 16) || 0;
  return `${ADJECTIVES[a % ADJECTIVES.length]} ${ANIMALS[b % ANIMALS.length]}`;
}

export const WORDS = { ADJECTIVES, ANIMALS };
