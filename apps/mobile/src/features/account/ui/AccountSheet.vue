<script setup lang="ts">
// Signing in, creating an account and replacing a forgotten password (the
// email, the code mailed to it, a new password): one sheet that goes from one
// to the other and keeps what was typed. Someone back from Google whose email
// has an account gives only its password. A refusal is told under the field it
// is about. Google and the forgotten password show only where the backend has
// them.
import { computed, reactive, ref, watch } from 'nativescript-vue'
import {
  AccountError,
  accountProblem,
  VENDOR_NAMES,
  type AccountLink,
  type AccountOptions,
  type AccountProblem,
  type AccountStep,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import AccountField from './AccountField.vue'

const props = defineProps<{
  /** why someone is back from Google without being signed in */
  refused?: AccountError
  /** the account Google can be joined to, for the `link` step */
  link?: AccountLink
}>()
const open = defineModel<boolean>('open', { required: true })
const step = defineModel<AccountStep>('step', { required: true })
const emit = defineEmits<{ entered: [] }>()
const { account } = useAdapters()

const form = reactive({ name: '', email: '', password: '', code: '' })
const busy = ref(false)
const problem = ref<AccountProblem>()
const offered = ref<AccountOptions>({ vendors: [], forgot: false })
const vendor = computed(() => props.link && VENDOR_NAMES[props.link.vendor])
// on the way through a forgotten password too, unless another email is typed
let joining = false
const wrong = (field: string) =>
  problem.value?.field === field ? problem.value.message : undefined

const STEPS = computed<Record<AccountStep, { title: string; action: string }>>(() => ({
  link: {
    title: `Connect ${vendor.value}`,
    action: `Connect ${vendor.value}`,
  },
  'sign-in': { title: 'Sign in', action: 'Sign in' },
  register: { title: 'Create account', action: 'Create account' },
  forgot: { title: 'Forgot your password?', action: 'Send code' },
  code: { title: 'Check your email', action: 'Continue' },
  'new-password': { title: 'Choose a new password', action: 'Save password' },
}))
const entering = computed(
  () => step.value === 'sign-in' || step.value === 'register',
)

watch([open, step], ([isOpen, at], [wasOpen]) => {
  problem.value =
    isOpen && !wasOpen && props.refused
      ? accountProblem(props.refused)
      : undefined
  if (!isOpen || at === 'new-password') form.password = ''
  if (at !== 'new-password') form.code = ''
  if (at === 'link' && props.link) {
    form.email = props.link.email
    joining = true
  } else if (at === 'sign-in' || !isOpen) joining = false
  if (isOpen && !wasOpen)
    account.options().then(
      (got) => (offered.value = got),
      // out of reach: signing in will say so
      () => {},
    )
})

async function submit() {
  if (busy.value) return
  problem.value = undefined
  busy.value = true
  const { name, password, code } = form
  // keyboards add a space after a word they complete
  const email = form.email.trim()
  try {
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
        if (joining && email === props.link?.email)
          await account.signIn({ email, password }).catch(() => {})
        return emit('entered')
    }
  } catch (error) {
    if (!(error instanceof AccountError)) throw error
    problem.value = accountProblem(error, step.value === 'link')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <BottomSheet v-model:open="open" :title="STEPS[step].title">
    <ScrollView>
      <StackLayout>
        <Label
          v-if="step === 'link'"
          :text="`${link?.email} already has an account here. Enter its Musical Sight password once. After that, ${vendor} signs you in too.`"
          textWrap="true"
          class="account-line"
        />
        <Label
          v-if="step === 'forgot'"
          text="We’ll email you a code. With it you can choose a new password."
          textWrap="true"
          class="account-line"
        />
        <Label
          v-if="step === 'code'"
          :text="`If ${form.email.trim()} has an account, a code is on its way. It works for 15 minutes.`"
          textWrap="true"
          class="account-line"
        />
        <AccountField
          v-if="step === 'register'"
          v-model="form.name"
          label="Your name"
          autofill="name"
          :maxLength="64"
          first
          :problem="wrong('name')"
          @enter="submit"
        />
        <AccountField
          v-if="entering || step === 'forgot'"
          :key="`email-${step}`"
          v-model="form.email"
          label="Email"
          autofill="emailAddress"
          keyboard="email"
          :first="step !== 'register'"
          :problem="wrong('email')"
          @enter="submit"
        />
        <AccountField
          v-if="step === 'code'"
          v-model="form.code"
          label="Code"
          keyboard="number"
          :maxLength="6"
          first
          :problem="wrong('code')"
          @enter="submit"
        />
        <AccountField
          v-if="entering || step === 'link' || step === 'new-password'"
          :key="`password-${step}`"
          v-model="form.password"
          :label="
            step === 'new-password'
              ? 'New password'
              : step === 'link'
                ? 'Musical Sight password'
                : 'Password'
          "
          :autofill="
            step === 'sign-in' || step === 'link' ? 'password' : 'newPassword'
          "
          password
          :first="step === 'new-password' || step === 'link'"
          :hint="
            step === 'sign-in' || step === 'link'
              ? undefined
              : step === 'register'
                ? 'At least 8 characters.'
                : 'At least 8 characters. Your other devices are signed out.'
          "
          :problem="wrong('password')"
          @enter="submit"
        />
        <Label
          v-if="problem && !problem.field"
          :text="problem.message"
          textWrap="true"
          accessibilityLiveRegion="1"
          class="account-problem account-problem-alone"
        />
        <Button :label="STEPS[step].action" :loading="busy" @press="submit" />
        <Label
          v-if="(step === 'sign-in' || step === 'link') && offered.forgot"
          text="Forgot your password?"
          accessibilityRole="button"
          class="account-link"
          @tap="step = 'forgot'"
        />
        <template v-if="entering && offered.vendors.length">
          <GridLayout columns="*, auto, *" class="account-or">
            <StackLayout col="0" class="account-or-line" />
            <Label col="1" text="or" class="account-hint-text" />
            <StackLayout col="2" class="account-or-line" />
          </GridLayout>
          <GridLayout
            v-for="other in offered.vendors"
            :key="other"
            class="account-vendor"
            accessible="true"
            accessibilityRole="button"
            :accessibilityLabel="`Continue with ${VENDOR_NAMES[other]}`"
            @tap="account.leaveFor(other)"
          >
            <StackLayout orientation="horizontal" class="account-vendor-in">
              <Image
                v-if="other === 'google'"
                src="~/assets/google-mark.png"
                class="account-vendor-mark"
              />
              <Label
                :text="`Continue with ${VENDOR_NAMES[other]}`"
                class="account-vendor-text"
              />
            </StackLayout>
          </GridLayout>
        </template>
        <Label
          v-if="entering"
          :text="
            step === 'register'
              ? 'Already have an account? Sign in'
              : 'New here? Create account'
          "
          accessibilityRole="button"
          class="account-link"
          @tap="step = step === 'register' ? 'sign-in' : 'register'"
        />
        <Label
          v-if="step === 'code'"
          text="Send a new code"
          accessibilityRole="button"
          class="account-link"
          @tap="step = 'forgot'"
        />
        <Label
          v-if="step === 'forgot' || step === 'code' || step === 'link'"
          :text="step === 'link' ? 'Use another account' : 'Back to sign in'"
          accessibilityRole="button"
          class="account-link"
          @tap="step = 'sign-in'"
        />
      </StackLayout>
    </ScrollView>
  </BottomSheet>
</template>

<style>
.account-line {
  margin-bottom: 16;
  font-size: 15;
  color: var(--ink-2);
}
.account-problem-alone {
  margin: 0 0 12 0;
}
.account-or {
  height: 20;
  margin: 12 0;
}
.account-or-line {
  height: 1;
  background-color: var(--hair);
  vertical-align: center;
}
.account-hint-text {
  margin: 0 12;
  font-size: 13;
  color: var(--ink-2);
  vertical-align: center;
}
.account-vendor {
  height: 44;
  border-radius: 8;
  border-width: 1;
  border-color: var(--hair-strong);
  background-color: var(--card);
}
.account-vendor-in {
  horizontal-align: center;
  vertical-align: center;
}
.account-vendor-mark {
  width: 18;
  height: 18;
  margin-right: 10;
  vertical-align: center;
}
.account-vendor-text {
  font-family: Figtree-SemiBold;
  font-size: 14;
  color: var(--ink);
  vertical-align: center;
}
.account-link {
  height: 44;
  margin-top: 4;
  font-family: Figtree-SemiBold;
  font-size: 14;
  color: var(--accent);
  text-align: center;
}
</style>
