<script setup lang="ts">
// Settings › About › Open-source licences on the phone, as on the web phone
// layout: every open-source part the app is built with, as the build lists
// it in licences.json (webpack.config.js), one row each sorted by name: the
// name with its version under it, and the licence its package declares. The
// licence texts ship with the app but the page doesn't show them.
import { onMounted, ref } from 'nativescript-vue'
import { activeTab, goBack } from '@/shared/lib/navigation'
import { NavBar } from '@/shared/ui/nav-bar'
import { Panel } from '@/shared/ui/panel'
import { ScreenTitle } from '@/shared/ui/screen-title'
import { loadLicences, type LicencePart } from '../model/licences'

const parts = ref<LicencePart[]>()
const failed = ref(false)

onMounted(async () => {
  try {
    parts.value = await loadLicences()
  } catch (error) {
    console.log(`[licences] ${String(error)}`)
    failed.value = true
  }
})
</script>

<template>
  <Page actionBarHidden="true">
    <StackLayout>
      <NavBar back="Settings" @back="goBack(activeTab)" />
      <ScrollView>
        <StackLayout class="licences">
          <ScreenTitle text="Open-source licences" />
          <Label
            text="Maestro and this app are built on these open-source parts. Thank you to everyone who made them."
            textWrap="true"
            class="licences-lead"
          />
          <Label
            v-if="failed"
            text="The list couldn’t be loaded. It comes with the app: open the page again to try again."
            textWrap="true"
            class="licences-lead"
          />
          <Panel v-else-if="parts" class="licences-list">
            <GridLayout
              v-for="(part, i) in parts"
              :key="`${part.name}@${part.version}`"
              columns="*, auto"
              :class="['licence-row', { 'licence-divider': i > 0 }]"
            >
              <StackLayout col="0">
                <Label :text="part.name" textWrap="true" class="licence-name" />
                <Label
                  v-if="part.version"
                  :text="part.version"
                  class="licence-version"
                />
              </StackLayout>
              <Label
                col="1"
                :text="part.licence"
                textWrap="true"
                class="licence-kind"
              />
            </GridLayout>
          </Panel>
        </StackLayout>
      </ScrollView>
    </StackLayout>
  </Page>
</template>

<style>
.licences {
  padding: 0 16 32 16;
}
.licences-lead {
  margin-top: 10;
  font-size: 13;
  color: var(--ink-2);
}
.panel.licences-list {
  margin-top: 18;
  padding: 0 16;
}
.licence-row {
  padding: 12 0;
}
.licence-divider {
  border-top-width: 1;
  border-color: var(--hair);
}
.licence-name {
  font-family: Figtree-SemiBold;
  font-size: 15;
  color: var(--ink);
}
.licence-version {
  margin-top: 2;
  font-size: 13;
  color: var(--ink-2);
}
.licence-kind {
  margin-left: 12;
  font-family: Figtree-SemiBold;
  font-size: 13;
  color: var(--ink-2);
  text-align: right;
}
</style>
