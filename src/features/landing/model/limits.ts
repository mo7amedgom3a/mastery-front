/**
 * Cards per rail. The landing page is a curated shop window, not the catalog: six cards keep the
 * server HTML + RSC payload small (the rails used to ship 12 each, ~600 KB of inline flight data),
 * while the "view all" link still opens the full filtered listing.
 */
export const MAX_CARDS = 6;
