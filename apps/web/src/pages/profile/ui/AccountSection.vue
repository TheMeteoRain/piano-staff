<script setup lang="ts">
// Profile's account: what one is for with Sign in and Create account, or,
// signed in, how the sync is doing, Sign out and Delete account. `/profile?sign-in` opens
// Sign in, and signing in then goes back to the page left for it. People
// come back from Google or Apple to `?signed-in`, or to `?sign-in=<why>`;
// `link-<vendor>` is an email that has an account already.
import { computed, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  AccountError,
  type Account,
  type AccountErrorCode,
  type AccountUser,
} from '@piano-staff/core'
import { syncNow, useSyncStatus } from '@/features/sync'
import { useAdapters } from '@/shared/adapters'
import { usePreference } from '@/shared/lib/preferences'
import { developmentTools } from '@/shared/lib/development-tools'
import { pageLeft } from '@/shared/lib/sign-in-return'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { Panel } from '@/shared/ui/panel'
import type { AccountLink, AccountStep } from '../model/account-step'
import AccountDialog from './AccountDialog.vue'
import DeleteAccount from './DeleteAccount.vue'

const props = defineProps<{ account: Account; user: AccountUser | null }>()
const adapters = useAdapters()
const name = usePreference('profileName')
const route = useRoute()
const router = useRouter()

const deleting = ref(false)
const deleted = ref(false)
const open = ref(false)
const step = ref<AccountStep>('sign-in')
const refused = shallowRef<AccountError>()
function show(which: AccountStep, why?: AccountErrorCode) {
  refused.value = why && new AccountError(why)
  step.value = which
  open.value = true
}
const WHY: Record<string, AccountErrorCode> = {
  failed: 'vendor-failed',
  'too-many': 'too-many-tries',
}
const link = shallowRef<AccountLink>()
if ('sign-in' in route.query) {
  const why = String(route.query['sign-in'])
  if (why === 'link-google' || why === 'link-apple')
    props.account
      .linking()
      .catch(() => null)
      .then((email) => {
        if (!email) return show('sign-in', 'vendor-failed')
        const vendor = why === 'link-google' ? 'google' : 'apple'
        link.value = { email, vendor }
        show('link')
      })
  else if (!props.user) show('sign-in', WHY[why])
  void router.replace({ name: 'profile' })
} else if ('signed-in' in route.query) {
  void router.replace({ name: 'profile' })
  props.account.arrive().then(entered, (error: unknown) => {
    show('sign-in', error instanceof AccountError ? error.code : 'unavailable')
  })
}
// closed without signing in: a later sign-in stays here
watch(open, (now) => {
  if (!now) pageLeft()
})
function entered() {
  name.value ||= props.account.user()?.name ?? ''
  const left = pageLeft()
  open.value = false
  // a developer's app starts with other pages
  if (props.account.user()?.developer && !developmentTools)
    return location.assign(left ?? '/profile')
  if (left) void router.replace(left)
}

async function signOut() {
  const developer = props.user?.developer
  await props.account.signOut()
  if (developer) location.assign('/profile')
}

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
async function syncAgain(join: boolean) {
  syncing.value = true
  await syncNow(adapters, { join }).finally(() => (syncing.value = false))
}
defineExpose({ signIn: () => show('sign-in') })
</script>

<template>
  <section aria-labelledby="account-title" class="mt-[26px]">
    <h2 id="account-title" class="text-section">Account</h2>
    <Panel v-if="user" class="mt-3 divide-y divide-hair px-0 py-0">
      <div
        v-if="adapters.sync"
        class="flex min-h-16 items-center gap-3 px-[18px] py-3"
      >
        <div class="min-w-0 flex-1">
          <p class="text-body font-semibold text-ink">Sync</p>
          <p
            role="status"
            :class="[
              'text-meta wrap-anywhere',
              sync.is === 'failed' ? 'text-warn' : 'text-ink-2',
            ]"
          >
            {{ syncLine }}
          </p>
        </div>
        <Button
          kind="ghost"
          :label="sync.is === 'other-account' ? 'Add it' : 'Sync now'"
          :loading="syncing"
          class="pointer-coarse:h-11"
          @press="syncAgain(sync.is === 'other-account')"
        />
      </div>
      <div class="flex min-h-16 items-center gap-3 px-[18px] py-3">
        <div class="min-w-0 flex-1">
          <p class="text-body font-semibold text-ink">Sign out</p>
          <p class="text-meta text-ink-2">Your music stays on this device</p>
        </div>
        <Button
          kind="ghost"
          label="Sign out"
          class="pointer-coarse:h-11"
          @press="signOut"
        />
      </div>
      <div class="flex min-h-16 items-center gap-3 px-[18px] py-3">
        <div class="min-w-0 flex-1">
          <p class="text-body font-semibold text-ink">Delete account</p>
          <p class="text-meta text-ink-2">
            With everything synced to it. Your music stays on this device.
          </p>
        </div>
        <Button
          kind="ghost"
          label="Delete…"
          class="text-warn pointer-coarse:h-11"
          @press="deleting = true"
        />
      </div>
    </Panel>
    <Panel v-else class="mt-3 flex items-start gap-3 px-[18px] py-4">
      <span
        class="grid size-10 shrink-0 place-items-center rounded-control bg-accent-soft text-accent"
      >
        <Icon name="cloud" :size="20" />
      </span>
      <div class="min-w-0">
        <p class="text-body font-semibold text-ink">
          The same music on all your devices
        </p>
        <p class="mt-0.5 text-meta text-ink-2">
          Sign in to sync your scores, collections and practice, and to turn
          photos into scores. Everything else works without an account.
        </p>
        <div class="mt-3.5 flex flex-wrap gap-2">
          <Button
            label="Sign in"
            class="pointer-coarse:h-11"
            @press="show('sign-in')"
          />
          <Button
            kind="ghost"
            label="Create account"
            class="pointer-coarse:h-11"
            @press="show('register')"
          />
        </div>
        <RouterLink
          to="/settings/privacy"
          class="relative mt-3.5 block w-fit rounded-control text-meta font-semibold text-accent after:absolute after:-inset-x-3 after:-inset-y-2.5 pointer-fine:hover:underline"
          >How your data is handled</RouterLink
        >
      </div>
    </Panel>
    <p v-if="deleted && !user" role="status" class="mt-3 text-meta text-ink-2">
      Your account was deleted. Your music is still on this device.
    </p>
    <DeleteAccount
      v-model:open="deleting"
      :account="account"
      @deleted="deleted = true"
    />
    <AccountDialog
      v-model:open="open"
      v-model:step="step"
      :account="account"
      :refused="refused"
      :link="link"
      @entered="entered"
    />
  </section>
</template>
