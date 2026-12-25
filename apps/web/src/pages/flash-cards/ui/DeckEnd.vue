<script setup lang="ts">
// The end of a deck, calm: "Deck done", how many cards were known at first
// sight and how many came back a second time, the cards marked Not yet as
// small tiles with their answers. No percentage, no clock. Its buttons (Go
// through these again, Done) are the page's, with the cards' buttons.
import {
  KEY_SIGNATURES,
  clefOf,
  flashCardMei,
  staffPlace,
  type DrillId,
} from '@piano-staff/core'
import { DrillStaff } from '@/entities/drill'
import { StaffThumbnail } from '@/shared/ui/staff-thumbnail'

const props = defineProps<{
  drill: DrillId
  knew: number
  of: number
  cameBack?: string
  notYet: string[]
}>()
const answer = (item: string): [string, string] => {
  const key = KEY_SIGNATURES.find((k) => k.key.id === item)
  if (key) return [key.major, key.minor]
  const place = staffPlace(item, clefOf(props.drill, item))
  return [item, place.charAt(0).toUpperCase() + place.slice(1)]
}
</script>

<template>
  <section
    class="w-full rounded-card border border-hair bg-card p-5 shadow-raised @rail/shell:p-6"
    aria-labelledby="deck-done"
  >
    <h2 id="deck-done" class="text-[26px]/[32px] font-bold tracking-[-0.02em]">
      Deck done
    </h2>
    <p class="mt-2 text-body text-ink-2">
      You knew {{ knew }} of {{ of }} at first sight.{{
        cameBack ? ` ${cameBack}` : ''
      }}
    </p>

    <template v-if="notYet.length">
      <h3 class="mt-5 text-meta font-semibold text-ink-2">
        To go through again
      </h3>
      <ul
        class="mt-2.5 grid grid-cols-2 gap-3 @rail/shell:grid-cols-4"
        aria-label="To go through again"
      >
        <li v-for="item in notYet" :key="item" class="min-w-0">
          <StaffThumbnail class="paper h-[60px]" aria-hidden="true">
            <DrillStaff
              :mei="flashCardMei(drill, item)"
              fit="box"
              class="h-full overflow-hidden px-2"
            />
          </StaffThumbnail>
          <p class="mt-2 truncate text-meta font-bold text-ink">
            {{ answer(item)[0] }}
          </p>
          <p class="truncate text-label font-normal text-ink-2">
            {{ answer(item)[1] }}
          </p>
        </li>
      </ul>
    </template>
  </section>
</template>
