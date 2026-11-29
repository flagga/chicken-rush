import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import App from './App.vue';
import './style.css';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: () => import('./pages/StatusPage.vue') },
    // Phaser is large: the sandbox is its own chunk.
    { path: '/sandbox', component: () => import('./pages/SandboxPage.vue') },
    { path: '/race', component: () => import('./pages/RacePage.vue') },
  ],
});

createApp(App).use(router).mount('#app');
