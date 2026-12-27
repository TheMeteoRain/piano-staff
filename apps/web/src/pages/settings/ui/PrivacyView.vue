<script setup lang="ts">
// Settings › About › Privacy. /privacy leads here;
// /privacy.html is the same text without scripts (build/privacy-page.ts). In the Settings column from the rail width (back
// to About); a page of its own on phone (back to Settings).
import { h, onMounted, type FunctionalComponent } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import {
  PRIVACY_CHANGED,
  PRIVACY_CONTACT,
  privacySections,
  strongParts,
} from '@piano-staff/core/about'
import { Icon } from '@/shared/ui/icon'

// main.ts starts it under the same setting
const monitored =
  import.meta.env.PROD && import.meta.env.VITE_FARO_ACTIVE === 'true'
const PrivacyText: FunctionalComponent<{ text: string }> = ({ text }) =>
  strongParts(text).map((part) => (part.strong ? h('b', part.text) : part.text))
PrivacyText.props = ['text']

// a link to one section opens at it
const { hash } = useRoute()
onMounted(() => hash && document.getElementById(hash.slice(1))?.scrollIntoView())
const LINK =
  'font-semibold text-accent underline-offset-2 pointer-fine:hover:underline'
</script>

<template>
  <section aria-labelledby="privacy-title">
    <RouterLink
      to="/settings#about"
      class="relative -ml-2 flex h-11 w-fit items-center gap-0.5 rounded-control pr-2 text-[17px] text-accent @rail/shell:-ml-1 @rail/shell:h-6 @rail/shell:text-body @rail/shell:pointer-coarse:after:absolute @rail/shell:pointer-coarse:after:inset-x-0 @rail/shell:pointer-coarse:after:-inset-y-2.5"
    >
      <Icon name="chevron-left" :size="22" class="@rail/shell:hidden" />
      <Icon name="chevron-left" :size="16" class="hidden @rail/shell:block" />
      <span class="@rail/shell:hidden">Settings</span>
      <span class="hidden @rail/shell:inline">About</span>
    </RouterLink>
    <h1
      id="privacy-title"
      class="text-display @rail/shell:mt-[3px] @rail/shell:text-headline"
    >
      Privacy
    </h1>
    <p class="mt-2.5 text-meta text-ink-2 @rail/shell:mt-2">
      {{ PRIVACY_CHANGED }}
    </p>

    <div
      class="mt-4 max-w-[65ch] text-body leading-[1.6] text-ink-2 [&_b]:font-semibold [&_b]:text-ink [&_h2]:mt-7 [&_h2]:text-section [&_h2]:text-ink [&_li]:mt-2 [&_p]:mt-2 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5"
    >
      <template
        v-for="section in privacySections(monitored)"
        :key="section.title"
      >
        <h2 v-if="section.title" :id="section.id" class="scroll-mt-4">{{ section.title }}</h2>
        <template v-for="(block, i) in section.blocks" :key="i">
          <p v-if="typeof block === 'string'"><PrivacyText :text="block" /></p>
          <ul v-else>
            <li v-for="point in block" :key="point">
              <PrivacyText :text="point" />
            </li>
          </ul>
        </template>
      </template>
      <h2>{{ PRIVACY_CONTACT.title }}</h2>
      <p>
        {{ PRIVACY_CONTACT.before }}
        <a :href="`mailto:${PRIVACY_CONTACT.email}`" :class="LINK">{{
          PRIVACY_CONTACT.email
        }}</a>
        {{ PRIVACY_CONTACT.after }}
      </p>
    </div>
  </section>
</template>
