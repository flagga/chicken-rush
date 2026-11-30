<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { closedPlaces, nextStep } from '../story/next';
import { PLACES } from '../story/places';

/** The places of the stall as a bar under the beam; the one that is next glows, closed ones show a lock. */
const route = useRoute();
const places = computed(() => PLACES.map((p) => ({ ...p, active: p.path === '/' ? route.path === '/' : route.path.startsWith(p.path), next: nextStep.value?.place === p.id, closed: closedPlaces.value[p.id] })));
</script>

<template>
  <nav class="place-bar flex gap-1 overflow-x-auto px-3 py-1.5">
    <component
      :is="p.closed ? 'span' : 'RouterLink'"
      v-for="p in places"
      :key="p.id"
      :to="p.closed ? undefined : p.path"
      :title="p.closed ?? p.name"
      class="place-chip"
      :class="{ active: p.active, next: p.next && !p.active, closed: !!p.closed }"
    >
      <span class="text-lg">{{ p.closed ? '🔒' : p.icon }}</span>
      <span>{{ p.name }}</span>
    </component>
  </nav>
</template>
