// Third-party data the site ships inside its own or its pinned code, which no
// package manifest lists. Each entry's heading must be in
// THIRD-PARTY-NOTICES.md (tests/notices.test.mjs). An entry with `when` is
// required only while that site setting is set.

/**
 * @typedef {{ what: string, heading: string, when?: 'goatcounterScript' }} EmbeddedNotice
 * @type {readonly EmbeddedNotice[]}
 */
export const embeddedNotices = Object.freeze([
  { what: "The renderer's bidi table, from the Unicode Character Database", heading: '### Unicode character data' },
  { what: "OpenCalque's kind and parameter tables, transcribed in the OpenCalque converter", heading: '##### OpenCalque (MIT)' },
  { what: 'fractional-indexing, vendored in the OpenCalque converter', heading: '##### fractional-indexing (CC0 1.0)' },
  { what: "GoatCounter's count.js, the pinned copy", heading: "### GoatCounter's count.js", when: 'goatcounterScript' },
]);
