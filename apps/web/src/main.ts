import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import App from './App.vue';
import { loadSession, session } from './session';
import { artReady } from './story/art';
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import './style.css';

// Canvas text does not trigger web-font loading by itself: load the game font up front for the HUD.
void document.fonts?.load('600 16px Fredoka');
void document.fonts?.load('500 16px Fredoka');

const router = createRouter({
  history: createWebHistory(),
  routes: [
    // The places of the stall (docs/UX_PLAN.md); the old paths redirect.
    { path: '/', component: () => import('./pages/StallPage.vue'), meta: { player: true } },
    { path: '/anmelden', component: () => import('./pages/LoginPage.vue') },
    { path: '/legende', component: () => import('./pages/LegendPage.vue'), meta: { player: true, fullscreen: true } },
    { path: '/schluepfen', component: () => import('./pages/HatchPage.vue'), meta: { player: true } },
    { path: '/credits', component: () => import('./pages/CreditsPage.vue') },
    { path: '/stallbuch', component: () => import('./pages/QuestionnairePage.vue'), meta: { player: true } },
    { path: '/gackerecke', component: () => import('./pages/QuizPage.vue'), meta: { player: true } },
    { path: '/hackordnung', component: () => import('./pages/LeaderboardPage.vue'), meta: { player: true } },
    { path: '/hofladen', component: () => import('./pages/ShopPage.vue'), meta: { player: true } },
    { path: '/fitness-scheune', component: () => import('./pages/FitnessPage.vue'), meta: { player: true } },
    { path: '/spiegel', component: () => import('./pages/EditorPage.vue'), meta: { player: true } },
    { path: '/uebungshof', component: () => import('./pages/TrainingPage.vue'), meta: { player: true } },
    { path: '/startlinie', component: () => import('./pages/LobbyPage.vue'), meta: { player: true } },
    { path: '/rennen', component: () => import('./pages/RaceEventPage.vue') },
    { path: '/kroenung', component: () => import('./pages/ResultsPage.vue'), meta: { player: true } },
    { path: '/stallchronik', component: () => import('./pages/ChroniclePage.vue'), meta: { player: true } },
    { path: '/fragebogen', redirect: '/stallbuch' },
    { path: '/quiz', redirect: '/gackerecke' },
    { path: '/rangliste', redirect: '/hackordnung' },
    { path: '/shop', redirect: '/hofladen' },
    { path: '/fitness', redirect: '/fitness-scheune' },
    { path: '/huhn', redirect: '/spiegel' },
    { path: '/training', redirect: '/uebungshof' },
    { path: '/lobby', redirect: '/startlinie' },
    { path: '/ergebnis', redirect: '/kroenung' },
    { path: '/admin', component: () => import('./pages/admin/AdminPage.vue') },
    // Developer tools; Phaser is large, so these are separate chunks.
    { path: '/dev/status', component: () => import('./pages/StatusPage.vue') },
    { path: '/dev/sandbox', component: () => import('./pages/SandboxPage.vue') },
    { path: '/dev/race', component: () => import('./pages/RacePage.vue') },
    { path: '/dev/assets', component: () => import('./pages/AssetLabPage.vue') },
    { path: '/sandbox', redirect: '/dev/sandbox' },
    { path: '/race', redirect: '/dev/race' },
  ],
});

router.beforeEach(async (to) => {
  if (!session.loaded) await Promise.all([loadSession().catch(() => {}), artReady]);
  if (to.meta.player && !session.me) return '/anmelden';
  // A new chicken first hears the legend and hatches (docs/STORY.md), then fills in the stall book.
  if (session.me && to.meta.player && to.path !== '/legende' && to.path !== '/schluepfen') {
    if (!session.me.seen.includes('legend')) return '/legende';
    if (!session.me.seen.includes('hatched')) return '/schluepfen';
  }
});

createApp(App).use(router).mount('#app');
