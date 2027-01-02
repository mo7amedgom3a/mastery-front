/**
 * Search filters give a crawler no endless set of links, and one filter combination has one address.
 *   npm run test:search-links
 */
import assert from "node:assert/strict";

import robots from "../src/app/robots";
import {
  emptySearchState,
  isIndexableState,
  isLinkableState,
  parseSearchParams,
  searchHref,
  searchLinkRel,
  toOptionsApiParams,
  toggled,
} from "../src/features/search/model/params";

const empty = emptySearchState;

// One address per combination, whatever order the values were picked or typed in.
const picked = { ...empty, skills: toggled(toggled([], "sql"), "excel"), trainers: toggled(toggled([], 12), 7) };
const reversed = { ...empty, skills: toggled(toggled([], "excel"), "sql"), trainers: toggled(toggled([], 7), 12) };
assert.equal(searchHref(picked), searchHref(reversed));
assert.equal(searchHref(parseSearchParams({ skill: ["sql", "excel"] })), searchHref(parseSearchParams({ skill: ["excel", "sql"] })));
assert.deepEqual(
  toOptionsApiParams(parseSearchParams({ skill: ["sql", "excel"] })),
  toOptionsApiParams(parseSearchParams({ skill: ["excel", "sql"] })),
);
assert.equal(toOptionsApiParams(empty).include_instructors, false);

// Cohorts belong to the diplomas' tab only; an unknown or mistyped number is dropped.
const cohort = parseSearchParams({ type: "diploma", cohort: ["23", "22", "x", "0"] });
assert.deepEqual(cohort.cohorts, [22, 23]);
assert.equal(searchHref(cohort), "/search?type=diploma&cohort=22&cohort=23");
assert.deepEqual(toOptionsApiParams(cohort).cohort, [22, 23]);
assert.deepEqual(parseSearchParams({ type: "course", cohort: "22" }).cohorts, []);
assert.equal(searchHref({ ...cohort, type: "course" }), "/search?type=course");
assert.ok(isLinkableState({ ...empty, type: "diploma", cohorts: [22] }));
assert.ok(!isLinkableState(cohort));
assert.ok(!isIndexableState({ ...empty, type: "diploma", cohorts: [22] }));

// One filter is a link (on any tab); a second one, of the same group or another, is a button.
assert.ok(isLinkableState(empty));
assert.ok(isLinkableState({ ...empty, type: "course", skills: ["sql"] }));
assert.ok(isLinkableState({ ...empty, free: true }));
assert.ok(isLinkableState({ ...empty, priceMin: 1, priceMax: 9 }));
assert.ok(!isLinkableState({ ...empty, skills: ["excel", "sql"] }));
assert.ok(!isLinkableState({ ...empty, categories: ["hr"], tags: ["kpi"] }));
assert.ok(!isLinkableState({ ...empty, q: "excel", free: true }));

// Links to the filter pages robots.txt closes are nofollow; links to listings and other pages are not.
assert.equal(searchLinkRel("/search?skill=operations/procurement"), "nofollow");
assert.equal(searchLinkRel("/search?category=legacy-category-4&tag=marketing"), "nofollow");
assert.equal(searchLinkRel("/search?type=diploma&category=legacy-category-20"), undefined);
assert.equal(searchLinkRel("/search"), undefined);
assert.equal(searchLinkRel("/experts?q=x"), undefined);

// robots.txt keeps crawlers off the pages that are never indexed, and off nothing that is.
const rules = [robots().rules].flat();
const blocks = (path: string) =>
  rules.map(({ disallow }) =>
    [disallow ?? []].flat().some((rule) =>
      new RegExp(`^${rule.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}`).test(path),
    ),
  );
if (rules.some(({ allow }) => allow)) {
  const states = [
    { ...empty, type: "course" as const },
    { ...empty, categories: ["hr"] },
    { ...empty, type: "course" as const, categories: ["hr"], page: 2 },
    { ...empty, skills: ["sql"] },
    { ...empty, type: "course" as const, tags: ["kpi"] },
    { ...empty, trainers: [7] },
    { ...empty, categories: ["finance", "hr"] },
    { ...empty, free: true },
    { ...empty, q: "excel" },
  ];
  for (const state of states) {
    const path = searchHref(state);
    assert.ok(blocks(path).every((blocked) => blocked === !isIndexableState(state)), `${path}: ${blocks(path)}`);
  }
}

console.log("Search links: ok");
