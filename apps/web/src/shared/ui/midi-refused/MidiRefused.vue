<script setup lang="ts">
// MIDI access was refused: what to do, and a button that asks again.
import { allowAgain } from '@/shared/lib/allow-again'
import type { MidiKeyboard } from '@/shared/lib/midi-keyboard'
import { Button } from '@/shared/ui/button'

defineProps<{ midi: MidiKeyboard }>()
</script>

<template>
  <div class="flex items-center gap-3 py-3" role="status">
    <div class="min-w-0 flex-1">
      <p class="text-body leading-[19px] font-semibold text-ink">
        MIDI access is turned off
      </p>
      <p class="mt-[3px] text-meta text-ink-2">{{ allowAgain('MIDI') }}</p>
    </div>
    <Button
      kind="ghost"
      label="Ask again"
      :loading="midi.asking.value"
      class="pointer-coarse:h-11"
      @press="midi.ask()"
    />
  </div>
</template>
