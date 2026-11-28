<template>
  <div class="min-h-screen">
    <header class="flex items-center gap-6 border-b border-amber-200 bg-amber-100 px-4 py-2">
      <span class="font-bold">🐔 Chicken Rush</span>
      <nav class="flex gap-4 text-sm">
        <RouterLink to="/" class="hover:underline" active-class="font-semibold">Systemstatus</RouterLink>
        <RouterLink to="/sandbox" class="hover:underline" active-class="font-semibold">Physik-Sandbox</RouterLink>
      </nav>
    </header>
    <RouterView />
  </div>
</template>
