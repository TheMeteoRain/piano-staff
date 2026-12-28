<script setup lang="ts">
// Settings › About › Update log on the phone, as on the web phone: what
// changed in each version, newest first, a card per version.
import { UPDATE_LOG } from '@piano-staff/core/about'
import { activeTab, goBack } from '@/shared/lib/navigation'
import { NavBar } from '@/shared/ui/nav-bar'
import { Panel } from '@/shared/ui/panel'
import { ScreenTitle } from '@/shared/ui/screen-title'
</script>

<template>
  <Page actionBarHidden="true">
    <StackLayout>
      <NavBar back="Settings" @back="goBack(activeTab)" />
      <ScrollView>
        <StackLayout class="updates">
          <ScreenTitle text="Update log" />
          <Panel
            v-for="entry in UPDATE_LOG"
            :key="entry.version"
            class="updates-version"
          >
            <Label
              :text="`Version ${entry.version}`"
              accessibilityRole="header"
              class="updates-title"
            />
            <GridLayout
              v-for="change in entry.changes"
              :key="change"
              columns="20, *"
            >
              <Label
                col="0"
                text="•"
                verticalAlignment="top"
                accessibilityHidden="true"
                class="updates-change"
              />
              <Label
                col="1"
                :text="change"
                textWrap="true"
                class="updates-change"
              />
            </GridLayout>
          </Panel>
        </StackLayout>
      </ScrollView>
    </StackLayout>
  </Page>
</template>

<style>
.updates {
  padding: 0 16 32 16;
}
.panel.updates-version {
  margin-top: 18;
  padding: 16;
}
.updates-title {
  font-family: Figtree-Bold;
  font-size: 18;
  letter-spacing: -0.01;
  color: var(--ink);
}
.updates-change {
  margin-top: 6;
  font-size: 15;
  line-height: 4;
  color: var(--ink-2);
}
</style>
