<script setup lang="ts">
// Signing in, creating an account and replacing a forgotten password (the
// email, the code mailed to it, a new password): one sheet that goes from one
// to the other and keeps what was typed. A refusal is told under the field it
// is about. The forgotten password shows only where the backend can mail.
import { computed, reactive, ref, watch } from 'nativescript-vue'
import {
  AccountError,
  accountProblem,
  type AccountProblem,
  type AccountStep,
} from '@piano-staff/core'
import { useAdapters } from '@/shared/adapters'
import { BottomSheet } from '@/shared/ui/bottom-sheet'
import { Button } from '@/shared/ui/button'
import AccountField from './AccountField.vue'

type Step = Exclude<AccountStep, 'link'>
const open = defineModel<boolean>('open', { required: true })
const step = defineModel<Step>('step', { required: true })
const emit = defineEmits<{ entered: [] }>()
const { account } = useAdapters()

const form = reactive({ name: '', email: '', password: '', code: '' })
const busy = ref(false)
const problem = ref<AccountProblem>()
const forgot = ref(false)
const wrong = (field: string) =>
  problem.value?.field === field ? problem.value.message : undefined

const STEPS: Record<Step, { title: string; action: string }> = {
  'sign-in': { title: 'Sign in', action: 'Sign in' },
  register: { title: 'Create account', action: 'Create account' },
  forgot: { title: 'Forgot your password?', action: 'Send code' },
  code: { title: 'Check your email', action: 'Continue' },
  'new-password': { title: 'Choose a new password', action: 'Save password' },
}
const entering = computed(
  () => step.value === 'sign-in' || step.value === 'register',
)

watch([open, step], ([isOpen, at], [wasOpen]) => {
  problem.value = undefined
  if (!isOpen || at === 'new-password') form.password = ''
  if (at !== 'new-password') form.code = ''
  if (isOpen && !wasOpen)
    account.options().then(
      (got) => (forgot.value = got.forgot),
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
        return emit('entered')
    }
  } catch (error) {
    if (!(error instanceof AccountError)) throw error
    problem.value = accountProblem(error)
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
          v-if="entering || step === 'new-password'"
          :key="`password-${step}`"
          v-model="form.password"
          :label="step === 'new-password' ? 'New password' : 'Password'"
          :autofill="step === 'sign-in' ? 'password' : 'newPassword'"
          password
          :first="step === 'new-password'"
          :hint="
            step === 'sign-in'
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
          v-if="step === 'sign-in' && forgot"
          text="Forgot your password?"
          accessibilityRole="button"
          class="account-link"
          @tap="step = 'forgot'"
        />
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
          v-if="step === 'forgot' || step === 'code'"
          text="Back to sign in"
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
.account-link {
  height: 44;
  margin-top: 4;
  font-family: Figtree-SemiBold;
  font-size: 14;
  color: var(--accent);
  text-align: center;
}
</style>
