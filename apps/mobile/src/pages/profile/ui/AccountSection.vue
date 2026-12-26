<script setup lang="ts">
// Profile's account: what one is for with Sign in and Create account, or,
// signed in, how the sync is doing, Sign out and Delete account. People come
// back from Google signed in, with an account to connect it to, or refused.
import { computed, onUnmounted, ref, shallowRef } from 'nativescript-vue'
import { Utils } from '@nativescript/core'
import {
  AccountError,
  type AccountLink,
  type AccountStep,
} from '@piano-staff/core'
import { syncNow, useSyncStatus } from '@/features/sync'
import { useAdapters } from '@/shared/adapters'
import { useAccountUser } from '@/shared/lib/account'
import { usePreference } from '@/shared/lib/preferences'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { Panel } from '@/shared/ui/panel'
import AccountSheet from './AccountSheet.vue'

const PRIVACY = 'https://piano.akash.fi/settings/privacy'

const { account } = useAdapters()
const user = useAccountUser()
const name = usePreference('profileName')

const open = ref(false)
const step = ref<AccountStep>('sign-in')
const refused = shallowRef<AccountError>()
const link = shallowRef<AccountLink>()
function show(which: AccountStep, why?: AccountError) {
  refused.value = why
  step.value = which
  open.value = true
}
function entered() {
  name.value ||= account.user()?.name ?? ''
  deleted.value = false
  open.value = false
}

onUnmounted(
  account.onReturn((end) => {
    if (end.is === 'signed-in') return entered()
    // the sheet it left from may still be open
    open.value = false
    setTimeout(() => {
      if (end.is === 'refused')
        return show('sign-in', new AccountError(end.why))
      link.value = end
      show('link')
    })
  }),
)

const sync = useSyncStatus()
const syncLine = computed(() => {
  const s = sync.value
  if (s.is === 'failed')
    return 'Couldn’t sync. Your changes are saved, and it tries again by itself.'
  if (s.is === 'other-account')
    return 'The music on this device was synced with another account. Adding it puts all of it in this account too.'
  if (s.is !== 'done') return 'Syncing…'
  return s.last.tooLarge.length
    ? `Too large to sync: ${s.last.tooLarge.join(', ')}`
    : 'Up to date'
})
const syncing = ref(false)
async function syncAgain() {
  syncing.value = true
  await syncNow({ join: sync.value.is === 'other-account' }).finally(
    () => (syncing.value = false),
  )
}

const deleting = ref(false)
const deleted = ref(false)
const state = ref<'asks' | 'deletes' | 'failed'>('asks')
// kept while the sheet closes: by then nobody is signed in
const email = ref('')
function askDelete() {
  email.value = user.value?.email ?? ''
  state.value = 'asks'
  deleting.value = true
}
async function remove() {
  state.value = 'deletes'
  try {
    await account.deleteAccount()
    deleting.value = false
    deleted.value = true
  } catch {
    state.value = 'failed'
  }
}
defineExpose({ signIn: () => show('sign-in') })
</script>

<template>
  <StackLayout class="account">
    <Label text="Account" class="section-title" accessibilityRole="header" />
    <Panel v-if="user" class="account-rows">
      <GridLayout columns="*, auto" class="account-row">
        <StackLayout col="0" class="account-row-text">
          <Label text="Sync" class="profile-row-label" />
          <Label
            :text="syncLine"
            textWrap="true"
            accessibilityLiveRegion="1"
            :class="['profile-row-meta', { 'account-bad': sync.is === 'failed' }]"
          />
        </StackLayout>
        <Button
          col="1"
          kind="ghost"
          :label="sync.is === 'other-account' ? 'Add it' : 'Sync now'"
          :loading="syncing"
          verticalAlignment="center"
          @press="syncAgain"
        />
      </GridLayout>
      <GridLayout columns="*, auto" class="account-row account-divider">
        <StackLayout col="0" class="account-row-text">
          <Label text="Sign out" class="profile-row-label" />
          <Label
            text="Your music stays on this device"
            textWrap="true"
            class="profile-row-meta"
          />
        </StackLayout>
        <Button
          col="1"
          kind="ghost"
          label="Sign out"
          verticalAlignment="center"
          @press="account.signOut()"
        />
      </GridLayout>
      <GridLayout columns="*, auto" class="account-row account-divider">
        <StackLayout col="0" class="account-row-text">
          <Label text="Delete account" class="profile-row-label" />
          <Label
            text="With everything synced to it. Your music stays on this device."
            textWrap="true"
            class="profile-row-meta"
          />
        </StackLayout>
        <Button
          col="1"
          kind="ghost"
          label="Delete…"
          verticalAlignment="center"
          @press="askDelete"
        />
      </GridLayout>
    </Panel>
    <Panel v-else class="account-panel">
      <GridLayout columns="auto, *">
        <GridLayout col="0" class="account-tile">
          <Icon name="cloud" :size="20" class="account-tile-icon" />
        </GridLayout>
        <StackLayout col="1" class="account-about">
          <Label
            text="The same music on all your devices"
            textWrap="true"
            class="profile-row-label"
          />
          <Label
            text="Sign in to sync your scores, collections and practice. Everything else works without an account."
            textWrap="true"
            class="profile-row-meta account-why"
          />
        </StackLayout>
      </GridLayout>
      <GridLayout columns="*, 8, *" class="account-ways">
        <Button col="0" label="Sign in" @press="show('sign-in')" />
        <Button
          col="2"
          kind="ghost"
          label="Create account"
          @press="show('register')"
        />
      </GridLayout>
      <Label
        text="How your data is handled"
        accessibilityRole="link"
        class="account-link account-privacy"
        @tap="Utils.openUrl(PRIVACY)"
      />
    </Panel>
    <Label
      v-if="deleted && !user"
      text="Your account was deleted. Your music is still on this device."
      textWrap="true"
      accessibilityLiveRegion="1"
      class="profile-row-meta account-deleted"
    />
    <AccountSheet
      v-model:open="open"
      v-model:step="step"
      :refused="refused"
      :link="link"
      @entered="entered"
    />
    <BottomSheet v-model:open="deleting" title="Delete your account?">
      <StackLayout>
        <Label
          :text="`This deletes the account of ${email} and the scores, collections and practice synced to it. It can’t be undone.`"
          textWrap="true"
          class="account-line"
        />
        <Label
          text="The music on your devices stays there. They are all signed out."
          textWrap="true"
          class="account-line"
        />
        <Label
          v-if="state === 'failed'"
          text="Your account couldn’t be deleted. Check your connection and try again."
          textWrap="true"
          accessibilityLiveRegion="1"
          class="account-problem account-problem-alone"
        />
        <Button
          kind="warn"
          label="Delete account"
          :loading="state === 'deletes'"
          @press="remove"
        />
        <Button
          kind="ghost"
          label="Cancel"
          :disabled="state === 'deletes'"
          class="account-cancel"
          @press="deleting = false"
        />
      </StackLayout>
    </BottomSheet>
  </StackLayout>
</template>

<style>
.account {
  margin-top: 24;
}
.panel.account-rows {
  margin-top: 12;
  padding: 0 18;
}
.account-row {
  min-height: 64;
  padding: 12 0;
}
.account-row-text {
  margin-right: 12;
  vertical-align: center;
}
.account-divider {
  border-top-width: 1;
  border-color: var(--hair);
}
.account-bad {
  color: var(--warn);
}
.panel.account-panel {
  margin-top: 12;
  padding: 16 18 4 18;
}
.account-tile {
  width: 40;
  height: 40;
  border-radius: 8;
  background-color: var(--accent-soft);
  vertical-align: top;
}
.account-tile-icon {
  color: var(--accent);
  horizontal-align: center;
  vertical-align: center;
}
.account-about {
  margin-left: 12;
}
.account-why {
  margin-top: 2;
}
.account-ways {
  margin-top: 14;
}
.account-privacy {
  horizontal-align: left;
}
.account-deleted {
  margin-top: 12;
}
.account-cancel {
  margin-top: 8;
}
</style>
