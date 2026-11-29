<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api';
import { refreshMe } from '../session';

interface Q { id: number; position: number; prompt: string; options: Array<{ id: number; label: string }>; answer: number | null }

const router = useRouter();
const questions = ref<Q[]>([]);
const submitted = ref(false);
const answers = reactive<Record<number, number>>({});
const error = ref('');
const busy = ref(false);
const done = computed(() => questions.value.filter((q) => answers[q.id]).length);

onMounted(async () => {
  const r = await api<{ submitted: boolean; questions: Q[] }>('/questionnaire');
  questions.value = r.questions;
  submitted.value = r.submitted;
  for (const q of r.questions) if (q.answer) answers[q.id] = q.answer;
});

async function submit() {
  if (!confirm('Antworten jetzt abgeben? Danach kannst du sie nicht mehr ändern.')) return;
  busy.value = true;
  error.value = '';
  try {
    await api('/questionnaire', { method: 'POST', body: { answers: questions.value.map((q) => ({ questionId: q.id, optionId: answers[q.id] })) } });
    await refreshMe();
    await router.replace('/');
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <main class="mx-auto max-w-2xl p-4">
    <h1 class="text-2xl font-bold">Dein Fragebogen</h1>
    <p class="mb-4 text-stone-600">
      Deine Kollegen müssen später erraten, was du antwortest. Antworte ehrlich – es gibt kein Richtig oder Falsch.
      <strong v-if="submitted">Bereits abgegeben.</strong>
    </p>
    <ol class="space-y-4">
      <li v-for="q in questions" :key="q.id" class="rounded border border-amber-200 bg-white p-3">
        <p class="mb-2 font-semibold">{{ q.position }}. {{ q.prompt }}</p>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            v-for="o in q.options"
            :key="o.id"
            :disabled="submitted"
            class="rounded border px-3 py-2 text-left"
            :class="answers[q.id] === o.id ? 'border-amber-500 bg-amber-100 font-semibold' : 'border-stone-200 hover:bg-amber-50'"
            @click="answers[q.id] = o.id"
          >
            {{ o.label }}
          </button>
        </div>
      </li>
    </ol>
    <div v-if="!submitted" class="sticky bottom-0 mt-4 flex items-center justify-between rounded border border-amber-300 bg-amber-50 p-3">
      <span>{{ done }} / {{ questions.length }} beantwortet</span>
      <button :disabled="done < questions.length || busy" class="rounded bg-amber-500 px-4 py-2 font-semibold text-white disabled:opacity-50" @click="submit">Abgeben</button>
    </div>
    <p v-if="error" class="mt-2 text-sm text-red-600">{{ error }}</p>
  </main>
</template>
