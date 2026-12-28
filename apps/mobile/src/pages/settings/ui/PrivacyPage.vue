<script setup lang="ts">
// Settings › About › Privacy on the phone, with the web's text; Profile's
// account section opens it too.
import { Utils } from '@nativescript/core'
import {
  PRIVACY_CHANGED,
  PRIVACY_CONTACT,
  privacySections,
  strongParts,
} from '@piano-staff/core/about'
import { activeTab, goBack } from '@/shared/lib/navigation'
import { NavBar } from '@/shared/ui/nav-bar'
import { ScreenTitle } from '@/shared/ui/screen-title'

withDefaults(
  defineProps<{
    /** the page it opened over */
    from?: string
  }>(),
  { from: 'Settings' },
)

// the phone app reports nothing
const sections = privacySections(false)
</script>

<template>
  <Page actionBarHidden="true">
    <StackLayout>
      <NavBar :back="from" @back="goBack(activeTab)" />
      <ScrollView>
        <StackLayout class="privacy">
          <ScreenTitle text="Privacy" />
          <Label :text="PRIVACY_CHANGED" class="privacy-changed" />
          <template v-for="section in sections" :key="section.title">
            <Label
              v-if="section.title"
              :text="section.title"
              textWrap="true"
              accessibilityRole="header"
              class="privacy-title"
            />
            <template v-for="(block, i) in section.blocks" :key="i">
              <Label
                v-if="typeof block === 'string'"
                :text="block"
                textWrap="true"
                class="privacy-text"
              />
              <template v-else>
                <GridLayout
                  v-for="point in block"
                  :key="point"
                  columns="20, *"
                  class="privacy-point"
                >
                  <Label
                    col="0"
                    text="•"
                    verticalAlignment="top"
                    accessibilityHidden="true"
                    class="privacy-text"
                  />
                  <Label col="1" textWrap="true" class="privacy-text">
                    <FormattedString>
                      <Span
                        v-for="(part, j) in strongParts(point)"
                        :key="j"
                        :text="part.text"
                        :class="{ 'privacy-strong': part.strong }"
                      />
                    </FormattedString>
                  </Label>
                </GridLayout>
              </template>
            </template>
          </template>
          <Label
            :text="PRIVACY_CONTACT.title"
            accessibilityRole="header"
            class="privacy-title"
          />
          <Label
            textWrap="true"
            accessibilityRole="link"
            class="privacy-text"
            @tap="Utils.openUrl(`mailto:${PRIVACY_CONTACT.email}`)"
          >
            <FormattedString>
              <Span :text="`${PRIVACY_CONTACT.before} `" />
              <Span :text="PRIVACY_CONTACT.email" class="privacy-link" />
              <Span :text="` ${PRIVACY_CONTACT.after}`" />
            </FormattedString>
          </Label>
        </StackLayout>
      </ScrollView>
    </StackLayout>
  </Page>
</template>

<style>
.privacy {
  padding: 0 16 32 16;
}
.privacy-changed {
  margin: 10 0 8 0;
  font-size: 13;
  color: var(--ink-2);
}
.privacy-title {
  margin-top: 28;
  font-family: Figtree-Bold;
  font-size: 18;
  letter-spacing: -0.01;
  color: var(--ink);
}
.privacy-text {
  margin-top: 8;
  font-size: 15;
  line-height: 4;
  color: var(--ink-2);
}
.privacy-strong {
  font-family: Figtree-SemiBold;
  color: var(--ink);
}
.privacy-link {
  font-family: Figtree-SemiBold;
  color: var(--accent);
}
</style>
