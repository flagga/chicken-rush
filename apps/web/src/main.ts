import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import App from './App.vue';
import { loadSession, session } from './session';
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import './style.css';

// Canvas text does not trigger web-font loading by itself: load the game font up front for the HUD.
void document.fonts?.load('600 16px Fredoka');
void document.fonts?.load('500 16px Fredoka');

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: () => import('./pages/DashboardPage.vue'), meta: { player: true } },
    { path: '/anmelden', component: () => import('./pages/LoginPage.vue') },
    { path: '/credits', component: () => import('./pages/CreditsPage.vue') },
    { path: '/fragebogen', component: () => import('./pages/QuestionnairePage.vue'), meta: { player: true } },
    { path: '/quiz', component: () => import('./pages/QuizPage.vue'), meta: { player: true } },
    { path: '/rangliste', component: () => import('./pages/LeaderboardPage.vue'), meta: { player: true } },
    { path: '/shop', component: () => import('./pages/ShopPage.vue'), meta: { player: true } },
    { path: '/fitness', component: () => import('./pages/FitnessPage.vue'), meta: { player: true } },
    { path: '/huhn', component: () => import('./pages/EditorPage.vue'), meta: { player: true } },
    { path: '/training', component: () => import('./pages/TrainingPage.vue'), meta: { player: true } },
    { path: '/lobby', component: () => import('./pages/LobbyPage.vue'), meta: { player: true } },
    { path: '/rennen', component: () => import('./pages/RaceEventPage.vue') },
    { path: '/ergebnis', component: () => import('./pages/ResultsPage.vue'), meta: { player: true } },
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
  if (!session.loaded) await loadSession().catch(() => {});
  if (to.meta.player && !session.me) return '/anmelden';
});

createApp(App).use(router).mount('#app');
