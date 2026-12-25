<script setup lang="ts">
// Signing in, creating an account and replacing a forgotten password (the
// email, the code mailed to it, a new password): a dialog, on phone a sheet,
// that goes from one to the other and keeps what was typed. Someone back
// from Google or Apple whose email has an account gives only its password. A refusal is
// told under the field it is about. The vendors and the forgotten password
// show only where the backend has them.
import { computed, nextTick, reactive, ref, useTemplateRef, watch } from 'vue'
import {
  AccountError,
  type Account,
  type AccountOptions,
} from '@piano-staff/core'
import { useOnPhone } from '@/shared/lib/on-phone'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import { accountProblem, type AccountProblem } from '../model/account-problem'
import { VENDOR_NAMES, type AccountLink, type AccountStep } from '../model/account-step'
import AccountField from './AccountField.vue'
import VendorMark from './VendorMark.vue'

const props = defineProps<{
  account: Account
  /** why someone is back from a vendor without being signed in */
  refused?: AccountError
  /** the account a vendor can be joined to, for the `link` step */
  link?: AccountLink
}>()
const open = defineModel<boolean>('open', { required: true })
const step = defineModel<AccountStep>('step', { required: true })
const emit = defineEmits<{ entered: [] }>()

const phone = useOnPhone()
const form = reactive({ name: '', email: '', password: '', code: '' })
const busy = ref(false)
const problem = ref<AccountProblem>()
const fields = useTemplateRef<HTMLFormElement>('fields')
const wrong = (field: string) =>
  problem.value?.field === field ? problem.value.message : undefined

const offered = ref<AccountOptions>({ vendors: [], forgot: false })
const vendor = computed(() => props.link && VENDOR_NAMES[props.link.vendor])
// on the way through a forgotten password too, unless another email is typed
const joining = ref(false)

const STEPS = computed<
  Record<AccountStep, { title: string; action: string; first: string }>
>(() => ({
  link: {
    title: `Connect ${vendor.value}`,
    action: `Connect ${vendor.value}`,
    first: 'password',
  },
  'sign-in': { title: 'Sign in', action: 'Sign in', first: 'email' },
  register: {
    title: 'Create account',
    action: 'Create account',
    first: 'name',
  },
  forgot: {
    title: 'Forgot your password?',
    action: 'Send code',
    first: 'email',
  },
  code: { title: 'Check your email', action: 'Continue', first: 'code' },
  'new-password': {
    title: 'Choose a new password',
    action: 'Save password',
    first: 'password',
  },
}))
const now = computed(() => STEPS.value[step.value])
const entering = computed(
  () => step.value === 'sign-in' || step.value === 'register',
)

const focus = (field: string) =>
  fields.value?.querySelector<HTMLInputElement>(`#account-${field}`)?.focus()

watch(
  [open, step],
  async ([isOpen, at], [wasOpen] = [false, at]) => {
    problem.value =
      isOpen && !wasOpen && props.refused
        ? accountProblem(props.refused)
        : undefined
    if (!isOpen || at === 'new-password') form.password = ''
    if (at !== 'new-password') form.code = ''
    if (at === 'link' && props.link) {
      form.email = props.link.email
      joining.value = true
    } else if (at === 'sign-in' || !isOpen) joining.value = false
    if (!isOpen) return
    if (!wasOpen)
      props.account.options().then(
        (got) => (offered.value = got),
        // out of reach: signing in will say so
        () => {},
      )
    await nextTick()
    // on phone the keyboard would cover the sheet as it opens
    if (!phone.value || wasOpen) focus(now.value.first)
  },
  { immediate: true },
)

async function attempt(action: () => Promise<void>) {
  if (busy.value) return
  problem.value = undefined
  busy.value = true
  try {
    await action()
  } catch (error) {
    if (!(error instanceof AccountError)) throw error
    problem.value = accountProblem(error, step.value === 'link')
    await nextTick()
    if (problem.value.field) focus(problem.value.field)
  } finally {
    busy.value = false
  }
}

const { account } = props
const submit = () =>
  attempt(async () => {
    const { name, email, password, code } = form
    switch (step.value) {
      case 'sign-in':
      case 'link':
        await account.signIn({ email, password })
        return emit('entered')
      case 'register':
        await account.register({ name, email, password })
        return emit('entered')
      case 'forgot':
        await account.forgotPassword(email)
        step.value = 'code'
        return
      case 'code':
        await account.enterCode(code)
        step.value = 'new-password'
        return
      case 'new-password':
        await account.newPassword(password)
        // the password joins them; the person is in even when that fails
        if (joining.value && email === props.link?.email)
          await account.signIn({ email, password }).catch(() => {})
        return emit('entered')
    }
  })

const textLink =
  'relative rounded-control font-semibold text-accent after:absolute after:-inset-x-3 after:-inset-y-2.5 pointer-fine:hover:underline'
</script>

<template>
  <BottomSheet v-model:open="open" :title="now.title">
    <form
      ref="fields"
      class="-mx-1 flex flex-col gap-4 px-1 pt-1 pb-3"
      @submit.prevent="submit"
    >
      <p v-if="step === 'link'" class="text-body wrap-anywhere text-ink-2">
        <b class="font-semibold text-ink">{{ link?.email }}</b> already has an
        account here. Enter its Musical Sight password once. After that,
        {{ vendor }} signs you in too.
      </p>
      <p v-else-if="step === 'forgot'" class="text-body text-ink-2">
        We’ll email you a code. With it you can choose a new password.
      </p>
      <p
        v-else-if="step === 'code'"
        class="text-body wrap-anywhere text-ink-2"
      >
        If {{ form.email }} has an account, a code is on its way. It works for
        15 minutes.
      </p>

      <!-- which account the password is for, for password managers -->
      <input
        v-if="step === 'link'"
        :value="form.email"
        autocomplete="username"
        hidden
        readonly
      />
      <AccountField
        v-if="step === 'register'"
        id="account-name"
        v-model="form.name"
        label="Your name"
        autocomplete="name"
        maxlength="64"
        :problem="wrong('name')"
      />
      <AccountField
        v-if="entering || step === 'forgot'"
        id="account-email"
        v-model="form.email"
        label="Email"
        type="email"
        autocomplete="username"
        :problem="wrong('email')"
      />
      <AccountField
        v-if="step === 'code'"
        id="account-code"
        v-model="form.code"
        label="Code"
        inputmode="numeric"
        autocomplete="one-time-code"
        maxlength="6"
        :problem="wrong('code')"
      />
      <AccountField
        v-if="entering || step === 'link' || step === 'new-password'"
        id="account-password"
        :key="step"
        v-model="form.password"
        :label="
          step === 'new-password'
            ? 'New password'
            : step === 'link'
              ? 'Musical Sight password'
              : 'Password'
        "
        password
        :autocomplete="
          step === 'sign-in' || step === 'link'
            ? 'current-password'
            : 'new-password'
        "
        :hint="
          step === 'sign-in' || step === 'link'
            ? undefined
            : step === 'register'
              ? 'At least 8 characters.'
              : 'At least 8 characters. Your other devices are signed out.'
        "
        :problem="wrong('password')"
      />
      <p
        v-if="problem && !problem.field"
        role="alert"
        class="text-meta font-semibold text-warn"
      >
        {{ problem.message }}
      </p>
      <Button
        type="submit"
        size="touch"
        :label="now.action"
        :loading="busy"
        class="w-full"
      />

      <p
        v-if="(step === 'sign-in' || step === 'link') && offered.forgot"
        class="text-center text-meta"
      >
        <button type="button" :class="textLink" @click="step = 'forgot'">
          Forgot your password?
        </button>
      </p>
      <template v-if="entering && offered.vendors.length">
        <div class="flex items-center gap-3 text-meta text-ink-2">
          <span class="h-px flex-1 bg-hair" />or<span
            class="h-px flex-1 bg-hair"
          />
        </div>
        <button
          v-for="other in offered.vendors"
          :key="other"
          type="button"
          class="flex h-11 w-full items-center justify-center gap-2.5 rounded-control border border-hair-strong bg-card text-control font-semibold text-ink active:bg-thumb pointer-fine:hover:bg-card-hover"
          @click="account.leaveFor(other)"
        >
          <VendorMark :vendor="other" />Continue with {{ VENDOR_NAMES[other] }}
        </button>
      </template>

      <p v-if="entering" class="text-center text-meta text-ink-2">
        {{ step === 'register' ? 'Already have an account?' : 'New here?' }}
        <button
          type="button"
          :class="textLink"
          @click="step = step === 'register' ? 'sign-in' : 'register'"
        >
          {{ step === 'register' ? 'Sign in' : 'Create account' }}
        </button>
      </p>
      <p
        v-else-if="step !== 'new-password'"
        class="flex justify-center gap-6 text-meta"
      >
        <button
          v-if="step === 'code'"
          type="button"
          :class="textLink"
          @click="step = 'forgot'"
        >
          Send a new code
        </button>
        <button type="button" :class="textLink" @click="step = 'sign-in'">
          {{ step === 'link' ? 'Use another account' : 'Back to sign in' }}
        </button>
      </p>
    </form>
  </BottomSheet>
</template>
