<script setup lang="ts">
// One field of the account window: its label, the field, and under it what
// is wrong with it or else a hint. A password can be shown.
import { computed, ref } from 'vue'
import { Icon } from '@/shared/ui/icon'

defineOptions({ inheritAttrs: false })
const props = defineProps<{
  id: string
  label: string
  password?: boolean
  problem?: string
  hint?: string
}>()
const value = defineModel<string>({ required: true })
const shown = ref(false)
const type = computed(() =>
  props.password && !shown.value ? 'password' : 'text',
)
</script>

<template>
  <div>
    <label :for="id" class="block text-meta font-semibold text-ink-2">
      {{ label }}
    </label>
    <div class="relative mt-1.5">
      <input
        :id="id"
        v-model="value"
        required
        :type="type"
        :aria-invalid="!!problem"
        :aria-describedby="problem || hint ? `${id}-line` : undefined"
        v-bind="$attrs"
        :class="[
          'block h-11 w-full rounded-control border border-hair-strong bg-card px-3 text-body font-medium text-ink outline-none focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-invalid:border-warn pointer-coarse:text-title',
          password && 'pr-12',
        ]"
      />
      <button
        v-if="password"
        type="button"
        :aria-label="shown ? 'Hide password' : 'Show password'"
        class="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-control text-ink-2 pointer-fine:hover:text-ink"
        @click="shown = !shown"
      >
        <Icon :name="shown ? 'eye-off' : 'eye'" :size="18" />
      </button>
    </div>
    <p
      v-if="problem"
      :id="`${id}-line`"
      role="alert"
      class="mt-2 text-meta font-semibold text-warn"
    >
      {{ problem }}
    </p>
    <p
      v-else-if="hint"
      :id="`${id}-line`"
      class="mt-2 text-meta text-ink-2"
    >
      {{ hint }}
    </p>
  </div>
</template>
