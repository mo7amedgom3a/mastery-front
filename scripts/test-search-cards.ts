/**
 * A search result's card shows the catalog price: the one the product page, the cart and checkout use.
 *   npm run test:search-cards
 */
import assert from "node:assert/strict";

import { mapFacets, mapResults } from "../src/features/search/model/mappers";
import { emptySearchState } from "../src/features/search/model/params";
import type { SearchCatalog } from "../src/features/search/model/types";
import type { SearchResponse } from "../src/lib/api/search";

type Item = SearchResponse["items"][number];
type Course = NonNullable<Item["course"]>;

const catalog: SearchCatalog = {
  known: { categories: new Set(), skills: new Set(), tags: new Set(), trainers: new Set(), cohorts: new Set([22, 23]) },
  categoryNames: new Map(),
  skillNames: new Map(),
  tagNames: new Map(),
  tagCounts: new Map(),
  categoryCounts: {},
  productCount: 0,
  trainers: [],
  topCategories: [],
};

const mainPrice = (price: number) => ({ id: 1, price, name: "السعر الرئيسي", active: true, is_main: true, starts_at: null, ends_at: null });

function course(id: number, prices: Partial<Pick<Course, "price" | "current_price" | "original_price">>): Course {
  return {
    id,
    name: `دورة ${id}`,
    image: "https://example.com/cover.jpg",
    active: true,
    is_diploma: false,
    price: null,
    current_price: null,
    original_price: null,
    ...prices,
  } as Course;
}

function item(id: number, priceAmount: string | null, record: Course): Item {
  return {
    result_type: "product",
    id: `00000000-0000-0000-0000-${String(id).padStart(12, "0")}`,
    slug: `course-${id}`,
    title: record.name,
    product_type: "course",
    status: "published",
    price_amount: priceAmount,
    currency_code: "USD",
    categories: [],
    skills: [],
    tags: [],
    instructors: [],
    course: record,
  } as unknown as Item;
}

function cardsOf(items: Item[]) {
  const response = { items, total: items.length, limit: 24, offset: 0 } as unknown as SearchResponse;
  return new Map(mapResults(response, catalog).cards.map((card) => [card.id, card]));
}

const cards = cardsOf([
  // Priced in the admin, no row in the legacy price list: the card had no price and no cart button.
  item(387, "129.00", course(387, {})),
  // Both agree: nothing changes.
  item(361, "129.00", course(361, { current_price: mainPrice(129) })),
  // A running legacy offer the catalog agrees with keeps the base price it undercuts.
  item(50, "99.00", course(50, { current_price: mainPrice(99), original_price: 149 })),
  // The catalog price is the one charged, so it wins over a legacy price that says otherwise.
  item(51, "120.00", course(51, { current_price: mainPrice(90), original_price: 150 })),
  // No catalog price: the legacy record still decides.
  item(52, null, course(52, { current_price: mainPrice(75) })),
  // A catalog zero does not make a priced course free, nor an unpriced one.
  item(53, "0.00", course(53, { current_price: mainPrice(60) })),
  item(54, "0.00", course(54, {})),
]);

assert.equal(cards.get(387)?.priceAmount, 129);
assert.equal(cards.get(387)?.price.current, cards.get(361)?.price.current);
assert.equal(cards.get(387)?.price.free, false);
assert.deepEqual(cards.get(387)?.price.product, { type: "course", slug: "course-387", amount: 129, currency: null });

assert.equal(cards.get(361)?.priceAmount, 129);
assert.equal(cards.get(361)?.price.original, null);

assert.equal(cards.get(50)?.priceAmount, 99);
assert.ok(cards.get(50)?.price.original);

assert.equal(cards.get(51)?.priceAmount, 120);
assert.equal(cards.get(51)?.price.original, null);

assert.equal(cards.get(52)?.priceAmount, 75);

assert.equal(cards.get(53)?.priceAmount, 60);
assert.equal(cards.get(53)?.price.free, false);
assert.equal(cards.get(54)?.priceAmount, null);
assert.equal(cards.get(54)?.price.free, false);

// Found by its cohort: a live card opens that cohort's own page, a recording says which cohort it is.
const live = { ...item(900, "300.00", course(900, {})), slug: "live-cmtd", product_type: "live_diploma", course: null } as unknown as Item;
const href = (found: Item) => mapResults({ items: [found], total: 1, limit: 24, offset: 0 } as unknown as SearchResponse, catalog).cards[0];
assert.equal(href({ ...live, cohort_number: 23 }).href, "/live/live-cmtd/23");
assert.equal(href(live).href, "/live/live-cmtd");
assert.equal(href({ ...item(401, "89.00", course(401, {})), cohort_number: 22 }).tag, "تسجيل الدفعة 22");

// The cohort filter is on the diplomas' tab only, newest cohort first, without cohorts that would list nothing.
const options = { categories: [], skills: [], tags: [], cohorts: [{ code: "22", name: "22", count: 3 }, { code: "23", name: "23", count: 1 }] } as unknown as Parameters<typeof mapFacets>[2];
const cohortChips = (type: "course" | "diploma") => mapFacets({ ...emptySearchState, type }, catalog, options).find((facet) => facet.key === "cohort")?.options.map((option) => option.label);
assert.deepEqual(cohortChips("diploma"), ["الدفعة 23", "الدفعة 22"]);
assert.equal(cohortChips("course"), undefined);

console.log("search cards: ok");
