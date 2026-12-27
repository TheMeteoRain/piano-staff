<script setup lang="ts">
// Index of the developer pages (DEVELOPMENT_TOOLS builds only), reached from
// Settings › Developer, as on web.
import { activeTab, goBack, openPage } from '@/shared/lib/navigation'
import { Icon } from '@/shared/ui/icon'
import { NavBar } from '@/shared/ui/nav-bar'
import { ScreenTitle } from '@/shared/ui/screen-title'

const PAGES = [
  { name: 'ui-kit', label: 'UI kit' },
  { name: 'dev-notation', label: 'Notation proof' },
]
</script>

<template>
  <Page actionBarHidden="true">
    <StackLayout>
      <NavBar back="Settings" @back="goBack(activeTab)" />
      <StackLayout class="screen-header">
        <ScreenTitle text="Developer" />
      </StackLayout>
      <GridLayout
        v-for="page in PAGES"
        :key="page.name"
        columns="*, auto"
        rows="auto"
        class="row-card"
        accessibilityRole="button"
        @tap="openPage(page.name, activeTab)"
      >
        <Label :text="page.label" col="0" class="row-label" />
        <Icon name="chevron-right" :size="16" col="1" class="row-icon" />
      </GridLayout>
    </StackLayout>
  </Page>
</template>
