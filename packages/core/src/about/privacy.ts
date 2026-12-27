// What Settings › About › Privacy says, on every platform. It has to be true:
// docs/backend.md › Privacy lists where each statement comes from.

export interface PrivacySection {
  title?: string
  /** the section's own link: /settings/privacy#id */
  id?: string
  /** paragraphs, and lists of points; `**` stands around what is strong */
  blocks: (string | string[])[]
}

export const PRIVACY_CHANGED = 'Last changed 27 December 2026'

/** The page's last words: the address is a link. */
export const PRIVACY_CONTACT = {
  title: 'Contact',
  before: 'Musical Sight is run by an individual developer. Write to',
  email: 'meteorain.dev@gmail.com',
  after: 'about anything on this page.',
}

const REPORTS: PrivacySection = {
  title: 'Finding faults and counting use',
  blocks: [
    'At piano.akash.fi and on a computer, the app reports errors, how fast it loads, which of its pages are opened and what kind of browser and device it runs on. A random number kept in the app ties the reports of one visit together. They don’t hold your name, email or music. We use them to keep the app working.',
    'The app also counts how often its parts are used: the pages in its navigation, importing, Shared, searching and filtering, practising with its tools, exercises, exporting and backing up. A count says what was used, such as “Loop” or “PDF”, and never what you typed, played or scored. It doesn’t hold the random number, so it isn’t tied to your visit. We use the counts to decide what to improve.',
    'Both go to Grafana Cloud, which like any website also sees your IP address, and are deleted after 90 days. Keeping the app working and improving it is our legitimate interest.',
  ],
}

/** What the page says; `monitored`: this app reports errors, speed and use. */
export const privacySections = (monitored: boolean): PrivacySection[] => [
  {
    blocks: [
      'Musical Sight works without an account, and then your music and practice stay on your device. There are no ads, and nothing about you is sold.',
    ],
  },
  {
    title: 'Without an account',
    blocks: [
      'Your scores, collections, practice history and settings are kept on this device only. You can delete them in Settings › App.',
    ],
  },
  {
    title: 'With an account',
    blocks: [
      'An account is for syncing your devices and for reading photos. We keep:',
      [
        '**Who you are:** your name, your email and your password. The password is kept only as a scrambled value that can’t be turned back into it. With Google or Apple, we get your name, your email and the number they know you by.',
        '**What you sync:** your scores, collections, practice results and the name in your profile.',
        '**Photos of music you import:** they are sent to our server, encrypted while they wait there, and deleted as soon as they are read. The finished score waits up to 24 hours for your app to fetch it. Your photos aren’t used for anything else.',
      ],
      'We need these to give you the account you asked for (a contract, in the words of the GDPR). We keep them until you delete the account.',
    ],
  },
  {
    title: 'Cookies',
    blocks: [
      'Only signing in uses cookies. One keeps you signed in for up to 90 days. Two more last at most 30 minutes, while you come back from Google or Apple.',
    ],
  },
  ...(monitored ? [REPORTS] : []),
  {
    title: 'Who else handles data',
    blocks: [
      [
        '**Cloudflare** passes on everything between the app and our server, and sees your IP address.',
        '**Turso** hosts the databases with accounts and music files, in Frankfurt, Germany.',
        '**Loops** is our email provider, and gets your email address when we send you an email.',
        '**Google** or **Apple** learn that you use Musical Sight if you sign in with them.',
        '**Google** also makes the scanner that takes photos in the Android app. It gets technical data when you use it, such as the phone’s model, the app’s version, a number for the installation and how fast the scanner ran.',
        '**Have I Been Pwned** tells whether a new password is known from a leak. It gets the first 5 characters of a scrambled form of the password, never the password or who you are.',
        '**GitHub** serves the desktop app and its updates, and sees your IP address then.',
      ],
      'Some of them handle data outside the EU, with safeguards such as the EU’s standard contractual clauses where the law asks for them.',
      'Our server also uses your IP address, for 15 minutes, to stop people guessing passwords, and web servers note addresses in their logs. That keeps the service running and safe, which is our legitimate interest.',
    ],
  },
  {
    title: 'Deleting your account',
    id: 'deleting-your-account', // the link Google Play shows
    blocks: [
      'In the app or at piano.akash.fi, sign in and choose Profile › Delete account. It removes your account, what you synced and any photos still waiting, at once. If you can’t sign in, write to us from the account’s email address. Unfinished sign-in forms and sent mails are gone within two days. The database’s recovery copies hold deleted data for a limited time after that. The music on your devices stays until you delete it there.',
    ],
  },
  {
    title: 'Your rights',
    blocks: [
      'You can ask for a copy of your data, have it corrected or deleted, or object to how it is used. Settings › App › Back up saves your music and practice in one file at any time. You can also complain to the data protection authority of your country.',
    ],
  },
]

/** A text's parts, the strong ones marked. */
export const strongParts = (text: string) =>
  text
    .split('**')
    .map((part, i) => ({ text: part, strong: i % 2 === 1 }))
    .filter((part) => part.text)
