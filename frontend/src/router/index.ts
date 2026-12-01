import { createRouter, createWebHistory } from "vue-router";

const routes = [
  { path: "/", name: "report", component: () => import("@/views/ReportView.vue") },
  {
    // Only the five insight types; anything else falls through to the 404.
    path: "/insights/:type(silent_species|range_change|reporting_rate|co_movement|notable_record)",
    name: "insights",
    component: () => import("@/views/InsightsView.vue"),
  },
  { path: "/species", name: "species", component: () => import("@/views/SpeciesView.vue") },
  { path: "/regions", name: "regions", component: () => import("@/views/RegionsView.vue") },
  { path: "/regions/:region", name: "region", component: () => import("@/views/RegionView.vue") },
  // Taxon ids are URLs ("https://biodiversity.org.au/afd/taxa/…"), so the parameter takes slashes.
  { path: "/taxa/:id(.*)", name: "taxon", component: () => import("@/views/TaxonView.vue") },
  { path: "/methods", name: "methods", component: () => import("@/views/MethodsView.vue") },
  { path: "/data", name: "data", component: () => import("@/views/DataView.vue") },
  { path: "/about", name: "about", component: () => import("@/views/AboutView.vue") },
  // Honours evaluation: off the main nav, reached from Methods → "How this was evaluated".
  { path: "/evaluation", name: "evaluation", component: () => import("@/views/EvaluationView.vue") },
  { path: "/runs/:id", name: "run", component: () => import("@/views/RunView.vue") },
  {
    path: "/how-it-works",
    name: "how-it-works",
    component: () => import("@/views/HowItWorksView.vue"),
    meta: { fullBleed: true, theme: "night" },
  },
  { path: "/:pathMatch(.*)*", name: "not-found", component: () => import("@/views/NotFoundView.vue") },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: (to, _from, saved) => {
    if (saved) return saved;
    // Anchors (Methods sections): leave room for the sticky header.
    if (to.hash) return { el: to.hash, top: 88 };
    return { top: 0 };
  },
});

export default router;
