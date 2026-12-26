<script setup lang="ts">
// Settings › About › Privacy. /privacy and /privacy.html lead here: the
// addresses given to others. What it says has to be true: docs/backend.md › Privacy
// lists where each statement comes from. In the Settings column from the
// rail width (back to About); a page of its own on phone (back to Settings).
import { RouterLink } from 'vue-router'
import { Icon } from '@/shared/ui/icon'

// main.ts starts it under the same setting
const monitored =
  import.meta.env.PROD && import.meta.env.VITE_FARO_ACTIVE === 'true'
const CONTACT = 'meteorain.dev@gmail.com'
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
      Last changed 26 December 2026
    </p>

    <div
      class="mt-4 max-w-[65ch] text-body leading-[1.6] text-ink-2 [&_b]:font-semibold [&_b]:text-ink [&_h2]:mt-7 [&_h2]:text-section [&_h2]:text-ink [&_li]:mt-2 [&_p]:mt-2 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5"
    >
      <p>
        Musical Sight works without an account, and then your music and practice
        stay on your device. There are no ads, and nothing about you is sold.
      </p>

      <h2>Without an account</h2>
      <p>
        Your scores, collections, practice history and settings are kept on this
        device only. You can delete them in Settings › App.
      </p>

      <h2>With an account</h2>
      <p>
        An account is for syncing your devices and for reading photos. We keep:
      </p>
      <ul>
        <li>
          <b>Who you are:</b> your name, your email and your password. The
          password is kept only as a scrambled value that can’t be turned back
          into it. With Google or Apple, we get your name, your email and the
          number they know you by.
        </li>
        <li>
          <b>What you sync:</b> your scores, collections, practice results and
          the name in your profile.
        </li>
        <li>
          <b>Photos of music you import:</b> they are sent to our server,
          encrypted while they wait there, and deleted as soon as they are read.
          The finished score waits up to 24 hours for your app to fetch it. Your
          photos aren’t used for anything else.
        </li>
      </ul>
      <p>
        We need these to give you the account you asked for (a contract, in the
        words of the GDPR). We keep them until you delete the account.
      </p>

      <h2>Cookies</h2>
      <p>
        Only signing in uses cookies. One keeps you signed in for up to 90 days.
        Two more last at most 30 minutes, while you come back from Google or
        Apple.
      </p>

      <template v-if="monitored">
        <h2>Finding faults</h2>
        <p>
          The app reports errors, how fast it loads, which of its pages are
          opened and what kind of browser and device it runs on. A random number
          kept in your browser ties the reports of one visit together. They
          don’t hold your name, email or music. They go to Grafana Cloud, which
          like any website also sees your IP address, and are deleted after 90
          days. We use them to keep the app working, which is our legitimate
          interest.
        </p>
      </template>

      <h2>Who else handles data</h2>
      <ul>
        <li>
          <b>Cloudflare</b> passes on everything between the app and our server,
          and sees your IP address.
        </li>
        <li>
          <b>Turso</b> hosts the databases with accounts and music files, in
          Frankfurt, Germany.
        </li>
        <li>
          <b>Loops</b> is our email provider, and gets your email address when
          we send you an email.
        </li>
        <li>
          <b>Google</b> or <b>Apple</b> learn that you use Musical Sight if you
          sign in with them.
        </li>
        <li>
          <b>Google</b> also makes the scanner that takes photos in the Android
          app. It gets technical data when you use it, such as the phone’s
          model, the app’s version, a number for the installation and how fast
          the scanner ran.
        </li>
        <li>
          <b>Have I Been Pwned</b> tells whether a new password is known from a
          leak. It gets the first 5 characters of a scrambled form of the
          password, never the password or who you are.
        </li>
        <li>
          <b>GitHub</b> serves the desktop app and its updates, and sees your IP
          address then.
        </li>
      </ul>
      <p>
        Some of them handle data outside the EU, with safeguards such as the
        EU’s standard contractual clauses where the law asks for them.
      </p>
      <p>
        Our server also uses your IP address, for 15 minutes, to stop people
        guessing passwords, and web servers note addresses in their logs. That
        keeps the service running and safe, which is our legitimate interest.
      </p>

      <h2>Deleting your account</h2>
      <p>
        Profile › Delete account removes your account, what you synced and any
        photos still waiting, at once. Unfinished sign-in forms and sent mails
        are gone within two days. The database’s recovery copies hold deleted
        data for a limited time after that. The music on your devices stays
        until you delete it there.
      </p>

      <h2>Your rights</h2>
      <p>
        You can ask for a copy of your data, have it corrected or deleted, or
        object to how it is used. Settings › App › Back up saves your music and
        practice in one file at any time. You can also complain to the data
        protection authority of your country.
      </p>

      <h2>Contact</h2>
      <p>
        Musical Sight is run by an individual developer. Write to
        <a :href="`mailto:${CONTACT}`" :class="LINK">{{ CONTACT }}</a> about
        anything on this page.
      </p>
    </div>
  </section>
</template>
