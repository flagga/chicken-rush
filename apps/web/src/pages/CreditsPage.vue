<script setup lang="ts">
/** Credits required by the CC BY music licences (docs/CREDITS.md has the full list). */
const music = [
  { world: 'Hühnerstall', title: 'Hillbilly Swing', by: 'Kevin MacLeod (incompetech.com)' },
  { world: 'Freistadt', title: 'No Spam Polka', by: 'Kevin MacLeod (incompetech.com)' },
  { world: 'Superhelden-Stadt', title: 'The Return of Caped Crusader Cat', by: 'Eric Matyas, www.soundimage.org' },
];
</script>

<template>
  <main class="mx-auto max-w-2xl space-y-4 p-4">
    <h1 class="text-2xl font-bold">Credits</h1>
    <section class="card p-4">
      <h2 class="mb-2 font-semibold">Musik</h2>
      <ul class="space-y-2 text-sm">
        <li v-for="m in music" :key="m.title">
          <strong>{{ m.world }}:</strong> „{{ m.title }}“ von {{ m.by }}<br />
          Licensed under Creative Commons: By Attribution 4.0 License,
          <a class="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">creativecommons.org/licenses/by/4.0</a>
        </li>
      </ul>
      <p class="mt-3 text-sm text-stone-600">
        Alle weiteren Musikstücke und Soundeffekte sind gemeinfrei (CC0): Bobjt, Cleyton Kauffman, Tozan, rubberduck, Zane Little
        Music, BigSoundBank (Joseph Sardin u. a.), Kenney, Trex0n – danke!
      </p>
    </section>
    <section class="card p-4 text-sm">
      <h2 class="mb-2 font-semibold">Schrift und Software</h2>
      Schrift Fredoka (SIL Open Font License) · Phaser, Vue, Colyseus, Tailwind CSS, Laravel (MIT).
    </section>
  </main>
</template>
