// Every number of the free amount, in one place.
export const RULES = {
  first: 3, // recordings from the full library in one answer, for anyone, without an account
  free: 30, days: 30, // more of them for a person who signed in; the days run from the first one used
  code: { minutes: 10, tries: 5, perLink: 3 }, // the code by email. How many one address or network gets in a day is in the mail service (kits/src/mail.js, MOST)
  link: { hours: 48 }, // a sign-in link nobody used
  account: { days: 30 }, // how long the AI can go on using a sign-in before the person clicks a new link
  browser: { days: 180 }, // how long a browser remembers the person, so that a new link takes one click and no code
};
