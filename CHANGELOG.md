# Change Log

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/)
and this project adheres to [Semantic Versioning](http://semver.org/).

## [1.0.0-beta6](https://github.com/TheMeteoRain/piano-staff/compare/v1.0.0-beta5...v1.0.0-beta6) (2026-12-31)


### Features

* a cog in an open score has the practice settings and Calibrate sound ([b3817ba](https://github.com/TheMeteoRain/piano-staff/commit/b3817ba7e6b16bc018a0a17993a7aa68fd61788c))
* an import takes at most 10 photos or pages ([785bc8d](https://github.com/TheMeteoRain/piano-staff/commit/785bc8d77d94dff2daef4e1c3fec753ce75fd0da))
* Countdown after a pause goes on from the start of the measure ([c88d837](https://github.com/TheMeteoRain/piano-staff/commit/c88d83717c25bdc91d2cacb6ef0fe3249a5e8342))
* Import says that photos can be misread and what it takes ([2ce406c](https://github.com/TheMeteoRain/piano-staff/commit/2ce406c3f1e739d5bb44193cad1f63937eaf5a86))
* Settings has Empty measure first, as the Loop tool does ([1b7e658](https://github.com/TheMeteoRain/piano-staff/commit/1b7e65864780b9631f4d04715e75fae43432d922))
* Settings has Practice and Drills as sections of their own ([4698bef](https://github.com/TheMeteoRain/piano-staff/commit/4698bef21154d513156000de778e615f66b6f0d5))
* **site:** the Windows download says how to get past the first-run warning ([30c0f80](https://github.com/TheMeteoRain/piano-staff/commit/30c0f805a0e351894819b2eac690babaeabac929))
* the playhead can wait for a late sound output, found by tapping along ([785e07f](https://github.com/TheMeteoRain/piano-staff/commit/785e07fdbcff33f84a460df1948cdc881c521a20))
* Version has a row of its own in About ([87567a9](https://github.com/TheMeteoRain/piano-staff/commit/87567a962cec7eb99a27b4c0ca1d0526d4e314bc))
* Wait mode is a setting, and a refused permission can be asked for again ([ca80678](https://github.com/TheMeteoRain/piano-staff/commit/ca806787ed9d55fc3981395cd0fc38e155e5de2e))
* **web:** a card says when a new version is ready, and reports can be turned off ([0efa07f](https://github.com/TheMeteoRain/piano-staff/commit/0efa07fbbb64bf55b1bf5c8694eae4bd9507a057))
* **web:** the dev server can send reports, told apart as development ([ccf3b24](https://github.com/TheMeteoRain/piano-staff/commit/ccf3b242552c1ba346597ceeb9e50699c66e3d04))
* **web:** the reports switch says what it is for ([375c37e](https://github.com/TheMeteoRain/piano-staff/commit/375c37e5dbd3b268d531ab90993b68485004a3de))
* **web:** what is used shows as user actions of the visit in Grafana ([a68c508](https://github.com/TheMeteoRain/piano-staff/commit/a68c50809f615c0f05b62baaf5eb4d35ffd3ca36))


### Bug Fixes

* a drill waits while the app is out of sight and keeps the answers of a round left early ([f6e51d4](https://github.com/TheMeteoRain/piano-staff/commit/f6e51d4b89780812687e69629d427181aaa184ad))
* a lost storage connection is opened again, and blocked storage no longer leaves the app blank ([82c63bd](https://github.com/TheMeteoRain/piano-staff/commit/82c63bd0b6316fdc31ab46483535dfddb3928805))
* a score opens with its last tempo and hands ([c0de8c4](https://github.com/TheMeteoRain/piano-staff/commit/c0de8c4c1bbb2ca2b413fca0126f03739c8feebc))
* a score's time and a drill's results cover the last 14 days, like the rest of Progress ([30c7070](https://github.com/TheMeteoRain/piano-staff/commit/30c7070ab01cfa323cbd09c601cb54fb098a9aac))
* a second repeat goes back to the end of the first, not to the beginning ([21eb96f](https://github.com/TheMeteoRain/piano-staff/commit/21eb96f8633ff38a9e095dc7c118a5b6db973126))
* **api:** a Google sign-in's codes work only once ([f3cf88d](https://github.com/TheMeteoRain/piano-staff/commit/f3cf88ddfaf90ea1951ca4561e2f7863fce9c265))
* clearer names and descriptions in Settings ([5bc93a7](https://github.com/TheMeteoRain/piano-staff/commit/5bc93a7810e4063358801d8f0704689eb3ba8974))
* **desktop:** the app talks to its own server only ([33b2bc0](https://github.com/TheMeteoRain/piano-staff/commit/33b2bc0d5d210d63b80e36f2402bdbcf9affd45a))
* every movement of a score plays, with its own da capo, and wait mode takes a rolled chord as one ([f7a44d1](https://github.com/TheMeteoRain/piano-staff/commit/f7a44d19cda31240cc03e5ef2d65862a1d183f49))
* **mobile:** the Android app no longer links to a donation page ([38bdfb5](https://github.com/TheMeteoRain/piano-staff/commit/38bdfb5d67df8ed73c5a9df50f866453101b5f1c))
* on a new device the Library shows scores as they arrive ([2d99c0f](https://github.com/TheMeteoRain/piano-staff/commit/2d99c0f98d133cc4af76c5edb8b853dc1d64de9b))
* photos that can't be opened are named, and cut-off score files refused ([231e82c](https://github.com/TheMeteoRain/piano-staff/commit/231e82cb9dc7a90bab8550bf300dd495935c4845))
* practice time from every device adds up, and each score's time shows by day ([a5c5173](https://github.com/TheMeteoRain/piano-staff/commit/a5c51730b87d030373ff3ce230f490647db0a879))
* Settings keeps the time to answer open for chord drills with your own pace on ([0e63355](https://github.com/TheMeteoRain/piano-staff/commit/0e63355c7462568075615f58f65be1bd6449bbda))
* Settings names the version that is running, and phones show it too ([48357f6](https://github.com/TheMeteoRain/piano-staff/commit/48357f67540590cca93e7a9064d25b689fc13983))
* Settings says whether the app is downloaded for offline use, and Show tips again is gone ([1aa8abc](https://github.com/TheMeteoRain/piano-staff/commit/1aa8abcedea9b94347c59bd9a49b47511ab6fac6))
* Shared lists all measures of Kinderszenen, and its level ([5df9cb7](https://github.com/TheMeteoRain/piano-staff/commit/5df9cb7f980d4568625a55044134f5b2316fb50d))
* Shared's levels are up to date, and four scores that can't play are left out ([16f5dcf](https://github.com/TheMeteoRain/piano-staff/commit/16f5dcfe93cfb5bf352d99f734ba78459488f1cb))
* **site:** the notes between the devices appear and vanish behind them on wide screens ([69c75bc](https://github.com/TheMeteoRain/piano-staff/commit/69c75bc6fcc512011d32853a11887514c515211f))
* the countdown shows the rest of a note paused in the middle ([18bc11c](https://github.com/TheMeteoRain/piano-staff/commit/18bc11c090cb42d9d3494ba4da8dbc2e6e3afe1b))
* the desktop apps build again, and the Android job ends well ([6eeeafb](https://github.com/TheMeteoRain/piano-staff/commit/6eeeafb2e43b50e43a0229677c0aa44be0d6f69b))
* the metronome keeps to the bar lines, and wait mode works in every score ([62feec0](https://github.com/TheMeteoRain/piano-staff/commit/62feec0553243baaede82cb8086adedf55912e4f))
* the notes no longer stop for a moment when the countdown ends ([0445cc6](https://github.com/TheMeteoRain/piano-staff/commit/0445cc6c623dbd333246d41e14743f82da479259))
* **web:** Add to library stays whole beside a long title ([2fbfce3](https://github.com/TheMeteoRain/piano-staff/commit/2fbfce3592de72e06f69f5ef0c5f0a941045d030))
* **web:** Profile and Progress no longer jump while they load ([d9b9c33](https://github.com/TheMeteoRain/piano-staff/commit/d9b9c3375238331709a7295d7291f53d65e11ed4))
* **web:** requests for piano sounds are logged at debug only, and a missing one is not found ([4e5c53f](https://github.com/TheMeteoRain/piano-staff/commit/4e5c53f21c3d97493cf9f2a1c8b1d80825b463ea))
* **web:** the back button closes an open sheet or window first ([46190d3](https://github.com/TheMeteoRain/piano-staff/commit/46190d31d10a04d97f2028891f32275ba66f7712))
* **web:** the playhead waits for headphones in Safari ([435bcb2](https://github.com/TheMeteoRain/piano-staff/commit/435bcb2c943e405b00a9d8ce6775b1c6a51e6db8))
* **web:** the reporter's code loads only while Help improve Musical Sight is on ([a38e367](https://github.com/TheMeteoRain/piano-staff/commit/a38e367fda39e41ae6918109ba27691c78ce02db))
* **web:** time asleep is no practice time ([170aec6](https://github.com/TheMeteoRain/piano-staff/commit/170aec626cda7701d7ef619b39f8d657c8890697))
* you stay signed in until you sign out ([484bfe5](https://github.com/TheMeteoRain/piano-staff/commit/484bfe5a5bab9454eba6d11ec77ddec52f0b7213))


### Performance Improvements

* a score and a drill decode only the piano sounds they need ([ef8c6c3](https://github.com/TheMeteoRain/piano-staff/commit/ef8c6c3969bf83b39a5958efb5d4d7b53296bffd))
* **web:** the first screen no longer waits for the reporter's code ([e2f2aa9](https://github.com/TheMeteoRain/piano-staff/commit/e2f2aa91278ae7f3fc654673b6531b99294ace81))


### Miscellaneous Chores

* take back the 1.1.0-beta5 release ([c92ffdc](https://github.com/TheMeteoRain/piano-staff/commit/c92ffdc230e24f54167a077c60bec15cd7e7c877))

## [1.0.0-beta5](https://github.com/TheMeteoRain/piano-staff/compare/v1.0.0-beta4...v1.0.0-beta5) (2026-12-28)


### Features

* count how often the app's parts are used, and report from the desktop app too ([7069559](https://github.com/TheMeteoRain/piano-staff/commit/7069559639149157db205a430a20a14d6214bf18))
* Grafana sees page switches, and reports go in batches ([f209437](https://github.com/TheMeteoRain/piano-staff/commit/f2094377c45c0b08a53de124a7dccde2f7221204))
* Import tells how many photos and pages fit in one go ([3c72efc](https://github.com/TheMeteoRain/piano-staff/commit/3c72efc2a98636e53afa53040c9796bb71d394e4))
* **mobile:** Import again replaces a score in place, unless the new one is worse ([da15830](https://github.com/TheMeteoRain/piano-staff/commit/da158306bd3a79408e3a9f334d669180487c994b))
* **mobile:** Place playhead, and the music stops when the app goes to the background ([83422a5](https://github.com/TheMeteoRain/piano-staff/commit/83422a52e5e2de54a4bd0ac995272571862447ef))
* one trace id finds a request in the backend, Kratos and Maestro ([edb384d](https://github.com/TheMeteoRain/piano-staff/commit/edb384d1299dacb7260bdac2c3ba5e029efff264))
* the backend logs failed requests with their trace id ([972a320](https://github.com/TheMeteoRain/piano-staff/commit/972a3203ccfd8e523c692799d215530e36c2fdc7))
* **web:** Import again replaces a score in place, unless the new one is worse ([5750362](https://github.com/TheMeteoRain/piano-staff/commit/5750362eb83aa252be563efc52749e833ef62d5a))
* **web:** Place playhead on touch, and the page follows the playhead smoothly in Safari ([4d41745](https://github.com/TheMeteoRain/piano-staff/commit/4d41745a85c7431b907aecf2802b5ebb6b5539f3))
* **web:** Profile installs and opens the app, and Settings marks MIDI as not supported ([8d17ef3](https://github.com/TheMeteoRain/piano-staff/commit/8d17ef3ab5f71aa0149fbbd6100e7a830d7c14cb))
* **web:** the circle of fifths fits a phone held sideways ([8e1ca44](https://github.com/TheMeteoRain/piano-staff/commit/8e1ca446e14fb606a1a3f42683b169a44f8a9e36))
* **web:** the logo opens the Library ([b263f24](https://github.com/TheMeteoRain/piano-staff/commit/b263f2487ff6c6934cc7925f9b583d3dd2b1fc79))


### Bug Fixes

* "moved to Done" no longer shows beside a message of First steps ([3293b08](https://github.com/TheMeteoRain/piano-staff/commit/3293b08a870411633ff7e1b061950a3fd8fd1fca))
* 15 scores still in copyright are no longer in Shared ([e6bc0b2](https://github.com/TheMeteoRain/piano-staff/commit/e6bc0b200a2e6f18348f6d83fd9ddc315cd6157d))
* a score file can't run scripts in the app ([5bece76](https://github.com/TheMeteoRain/piano-staff/commit/5bece76c3b1de51f584d3b33b361e10043ed86c5))
* a sync stops when the account changes ([cdb6f6b](https://github.com/TheMeteoRain/piano-staff/commit/cdb6f6bcd63ca664bcae153711739a38249d9d4d))
* **api:** an upload holds at most 200 photos ([64ed146](https://github.com/TheMeteoRain/piano-staff/commit/64ed14675bc930da3595e6c9635bccd4d26e2eb3))
* **api:** one person can't use up the backend's memory ([37f5141](https://github.com/TheMeteoRain/piano-staff/commit/37f51412cd50eff12a6112d6f6df498d8ad34571))
* **engine:** full pages stay on the paper, and players' staves stand apart ([a38c5e2](https://github.com/TheMeteoRain/piano-staff/commit/a38c5e2b5e792d6de69cb5da59ad13e921e200a9))
* **mobile:** a drawer closes when it is pulled down ([83a632c](https://github.com/TheMeteoRain/piano-staff/commit/83a632ce4a533d5b65ba35584f0cbc0cd0b621ba))
* **mobile:** a script in a score can't read the app's files or send anything out ([e47a7ee](https://github.com/TheMeteoRain/piano-staff/commit/e47a7ee47a380da665d84c1224491c41214480ff))
* **mobile:** drills fit a phone held sideways, and the same answer works twice in a row ([a98fa4c](https://github.com/TheMeteoRain/piano-staff/commit/a98fa4c7ef7c3c6d66ef0d80ef302434428de0e7))
* **mobile:** the circle of fifths shows in the dark theme and fits a phone held sideways ([5513a72](https://github.com/TheMeteoRain/piano-staff/commit/5513a7247ab618fed1641ca8ceaef1d2833336d5))
* photos stay in Import when a reading fails ([6fea81a](https://github.com/TheMeteoRain/piano-staff/commit/6fea81a013590069e3e62d388b50db33421c413d))
* Play works again after the system has stopped the sound ([59e4d66](https://github.com/TheMeteoRain/piano-staff/commit/59e4d663af5aa46f9cad2e7f6dc9e65d342e0579))
* restoring a backup keeps the first steps done since ([1ffb2a1](https://github.com/TheMeteoRain/piano-staff/commit/1ffb2a1cf01b80df4a95f4b57c9f29d8f8098e84))
* **web:** a new version waits until nothing is going on ([88bddf5](https://github.com/TheMeteoRain/piano-staff/commit/88bddf58017560ec044bf54089683176dfcc32d3))
* **web:** a reading the backend no longer has says so in the logs ([f81d61a](https://github.com/TheMeteoRain/piano-staff/commit/f81d61a91031959937fd91beb4d4fa1307897978))
* **web:** a score changed in another tab is not written over ([eed51b6](https://github.com/TheMeteoRain/piano-staff/commit/eed51b6cf451ebcfae551d0d7a43e4c1638911a6))
* **web:** drills fit a phone held sideways ([25141b8](https://github.com/TheMeteoRain/piano-staff/commit/25141b8a154f821178bb89fc90b07b32dc082abe))
* **web:** PDF import works behind nginx ([aee8aea](https://github.com/TheMeteoRain/piano-staff/commit/aee8aea51509a3e11b1320d3d2b642312e51ea5b))
* **web:** practice time and place are saved while the music plays ([c746754](https://github.com/TheMeteoRain/piano-staff/commit/c746754029512138f6b1c8948008905b51500767))
* **web:** saving an edit keeps the rhythm of the other measures, and triplets keep their beams ([22c8482](https://github.com/TheMeteoRain/piano-staff/commit/22c8482ca84c1be3d581e8d6b215aaa309ac9bbd))
* **web:** the dev server preloads the font its styles use ([727de91](https://github.com/TheMeteoRain/piano-staff/commit/727de915ab4d2c31f2bb08bff9bb32212c4a92fc))
* **web:** the music stops when the app goes out of sight ([0a854a7](https://github.com/TheMeteoRain/piano-staff/commit/0a854a7eb494ceb99f43c46c743798a9c2b64f11))

## [1.0.0-beta4](https://github.com/TheMeteoRain/piano-staff/compare/v1.0.0-beta3...v1.0.0-beta4) (2026-12-27)


### Features

* llms.txt tells language models what Musical Sight is, on both sites ([198d913](https://github.com/TheMeteoRain/piano-staff/commit/198d91357babea255b9065f1d3b74437cd364b92))


### Bug Fixes

* a missing file is not found, instead of the app's page ([5ede44a](https://github.com/TheMeteoRain/piano-staff/commit/5ede44a27d90d6d127dc2c49eda10cb6d00b6798))
* signing in with Google works on the web with the service worker running ([05215d9](https://github.com/TheMeteoRain/piano-staff/commit/05215d90cb8c27e8d4281a930bd142493b1577d4))

## [1.0.0-beta3](https://github.com/TheMeteoRain/piano-staff/compare/v1.0.0-beta2...v1.0.0-beta3) (2026-12-27)


### Bug Fixes

* the type check and unit tests pass on GitHub ([7ec2535](https://github.com/TheMeteoRain/piano-staff/commit/7ec2535794621a57214b3c7180e8a4ee99ece26f))


### Continuous Integration

* faster browser tests with one summary, current actions and Rust caches ([5fb5a72](https://github.com/TheMeteoRain/piano-staff/commit/5fb5a72c86d57d7b15d573095470e3f44b82dcfb))

## [1.0.0-beta2](https://github.com/TheMeteoRain/piano-staff/compare/v1.0.0-beta1...v1.0.0-beta2) (2026-12-27)


### Features

* a change on one device shows on the others at once ([7de45c9](https://github.com/TheMeteoRain/piano-staff/commit/7de45c94798dba93b17f875b6c2973f358f22a80))
* a loop can start with an empty measure ([4a03ffc](https://github.com/TheMeteoRain/piano-staff/commit/4a03ffcad4c1c8387438abde2cef85338b34d851))
* an account and sync on the phone ([a8d5816](https://github.com/TheMeteoRain/piano-staff/commit/a8d5816d374cc0940bcdca42837a98318000d151))
* an account, sync and transcribing in the desktop app ([2c78c57](https://github.com/TheMeteoRain/piano-staff/commit/2c78c57380a6b923be5e6a1b0befe9e7ed0f599a))
* **editor:** a note written over another keeps its lyrics ([97518e1](https://github.com/TheMeteoRain/piano-staff/commit/97518e1c266a5ba1a7baf5ba33d66804809e92c7))
* First steps and a loop's empty measure on the phone ([544c4cc](https://github.com/TheMeteoRain/piano-staff/commit/544c4ccaa74e88954586a7f03db9614a873798ae))
* first steps, clearer exercises, and messages that can be dismissed ([1cad23d](https://github.com/TheMeteoRain/piano-staff/commit/1cad23d6f48eb8e9e50ed81434496a22154c0e0c))
* hands go Left, Both, Right on the phone ([0e67111](https://github.com/TheMeteoRain/piano-staff/commit/0e6711192bc1e0a1ca963bac0df6f5b1d55c4d0b))
* levels on every score, Profile on every screen, and when scores joined a collection ([0afc817](https://github.com/TheMeteoRain/piano-staff/commit/0afc817b92a1691d306f4c74f08038c198d42cd4))
* metronome choices, a cross on the loop, and a menu in the open score ([cdb3c54](https://github.com/TheMeteoRain/piano-staff/commit/cdb3c54bff3d1d13f3d1798d05008a5e3e6869b0))
* photos and PDFs become scores on the phone ([67ffec3](https://github.com/TheMeteoRain/piano-staff/commit/67ffec3bd00d3b268c44e6f3c27516f717f620ba))
* post-quantum key exchange in the desktop app ([bdf0079](https://github.com/TheMeteoRain/piano-staff/commit/bdf0079d696f468dade587ea68c4f7a0a8400bf2))
* Shared on the phone: browse, preview, open and add its scores ([3e886ed](https://github.com/TheMeteoRain/piano-staff/commit/3e886eda9d3b290a9434fdaae88195cf6e6ab19a))
* sign in with Google on the phone ([2dde23e](https://github.com/TheMeteoRain/piano-staff/commit/2dde23e4863e8ed4a69e8f6f0aed1e3df50db174))
* the marketing page shows free scores, exercises and falling notes, with a light and dark button ([c76f84f](https://github.com/TheMeteoRain/piano-staff/commit/c76f84f61098cd74ca9afdda0de269a3f5127d4b))
* the phone app catches up on exercises, practice and the staff sheet ([bf5b65b](https://github.com/TheMeteoRain/piano-staff/commit/bf5b65b41db659c47e3f939adc6f43a20ca22cba))
* the phone app has what the web app has ([2b2bf13](https://github.com/TheMeteoRain/piano-staff/commit/2b2bf13fe4963f1c381c624610e887130ca24969))
* the phone app's Library and collections catch up with the web ([51613d1](https://github.com/TheMeteoRain/piano-staff/commit/51613d1cb4fa4e1e80777e6077ac2cf1ce60e05d))
* the score editor on the phone ([546f924](https://github.com/TheMeteoRain/piano-staff/commit/546f9249c3fa2fe2e1bd6aff5293530c8ca51977))


### Bug Fixes

* a piano written as two separate parts has its two hands ([2a57029](https://github.com/TheMeteoRain/piano-staff/commit/2a570294e0049e6412fca9811a02333e54665781))
* a picked score's highlight follows the list's corners on the phone ([f002cca](https://github.com/TheMeteoRain/piano-staff/commit/f002ccaa2803949d325c07600c6b58ffc232cd26))
* calmer dark theme, and readable music on dark paper ([5ad0e26](https://github.com/TheMeteoRain/piano-staff/commit/5ad0e26f151fd2f74065555c4b1861d5b868f378))
* **editor:** a slur whose first or last note is gone goes too ([ff72d34](https://github.com/TheMeteoRain/piano-staff/commit/ff72d34fc55a74d221833c62342a91bba5e22f24))
* **mobile:** no permission to read the phone's state ([baec454](https://github.com/TheMeteoRain/piano-staff/commit/baec4549054b29d5c545f365fb9ca435075f5c09))
* **mobile:** the Exercises tab reads its results each time it opens ([3ad269d](https://github.com/TheMeteoRain/piano-staff/commit/3ad269d3cb0cab6065661790fae6953ff8352c82))
* no build gives out the source ([b42539e](https://github.com/TheMeteoRain/piano-staff/commit/b42539e63c55ed7cab47058df99a5c545726e0cd))
* photos of an import are kept in Safari's private windows ([33ac3fd](https://github.com/TheMeteoRain/piano-staff/commit/33ac3fd64f04b8074032b1c2ebb24b32e48470be))
* the phone's exercises show their letter buttons again ([af67cd5](https://github.com/TheMeteoRain/piano-staff/commit/af67cd5526881677bfd9d854380c9f34ab232b00))
* **web:** the installed app shows today's screens and exercises ([82e3978](https://github.com/TheMeteoRain/piano-staff/commit/82e397890bb059c2c191141f771ed8ed566e84f3))


### Performance Improvements

* first lines on the phone are kept at the size the list shows ([8ac340a](https://github.com/TheMeteoRain/piano-staff/commit/8ac340ae2224625592611c8c0eabb7f4cc3f8d57))

## [1.0.0-beta1](https://github.com/TheMeteoRain/piano-staff/compare/v0.8.1...v1.0.0-beta1) (2026-12-25)


### Features

* Musical Sight, rebuilt as web, desktop and Android apps ([a262540](https://github.com/TheMeteoRain/piano-staff/commit/a2625402b041b8810e240ef3e99e643e12e65696))

## [0.8.1](https://github.com/TheMeteoRain/piano-staff/compare/v0.8.0...v0.8.1) (2026-07-18)


### Bug Fixes

* **deps:** align PrimeVue packages to 4.5.5 ([2a41e15](https://github.com/TheMeteoRain/piano-staff/commit/2a41e1530e0637fe44a1d92e46b801f6547bcdf1))
* **nginx:** serve correct manifest content-types and load the config ([816faf3](https://github.com/TheMeteoRain/piano-staff/commit/816faf38478c94e148621bc81805723c19b69b31))
* **router:** pass header only to the layout, not the wrapped view ([75e306c](https://github.com/TheMeteoRain/piano-staff/commit/75e306c7f0b8bea8d411a43fed3b3d5e8ca30e65))
* **ui:** remove unresolved AngleUpIcon from Volt InputNumber ([3874466](https://github.com/TheMeteoRain/piano-staff/commit/38744666b711b80d9882a39b314e8e5c7f7f9e26))

## [0.8.0](https://github.com/TheMeteoRain/piano-staff/compare/v0.7.0...v0.8.0) (2026-07-18)


### Features

* **midi:** navigate the app by MIDI or keyboard with leader-protected training views ([067166c](https://github.com/TheMeteoRain/piano-staff/commit/067166ccec489f91b1462a1646b8d6cdd181a7f3))
* **training:** add scales to the chord chart with shift markers ([c937910](https://github.com/TheMeteoRain/piano-staff/commit/c937910922c22e0b5a7790183f62e9942964e25a))
* **training:** answer the note exercise via MIDI input ([3e87005](https://github.com/TheMeteoRain/piano-staff/commit/3e870056e215b88db9e92cc5530d8236896235b5))
* **training:** chord chart with fingering under a chords menu ([1643b3f](https://github.com/TheMeteoRain/piano-staff/commit/1643b3f2fda7b2158fc2319eb3c5da6e322ceff2))
* **training:** hands-free config, staff view, and Degrees mode on the Reference ([cc1718f](https://github.com/TheMeteoRain/piano-staff/commit/cc1718f345dc8946ff3c8aac27c2bb9d804d4f7d))


### Bug Fixes

* **about:** point the version button to its release notes ([b950b8b](https://github.com/TheMeteoRain/piano-staff/commit/b950b8b37448e6648d6cd6b37b5fef723687a776))
* **audio:** let exercise notes ring together and interweave ([801132b](https://github.com/TheMeteoRain/piano-staff/commit/801132bb8a124bcc60902ffc38af4fb86f299770))
* **ci:** bump NOTICE version with sed, not pnpm, in the release job ([324d182](https://github.com/TheMeteoRain/piano-staff/commit/324d1823fd57dbbb2fb1b1cff1088d0b4dac0ff3))
* **ci:** regenerate NOTICE with manifest/version in the release commit ([b116b1a](https://github.com/TheMeteoRain/piano-staff/commit/b116b1a4cb90865245c14c57ef803bdb0b8c428d))
* **ci:** update pnpm-workspace.yaml to fix CI build issues ([a9f02e1](https://github.com/TheMeteoRain/piano-staff/commit/a9f02e13c991cd6f993067bf8ed53b2c2f973c73))
* **ui:** reorder chords explorer so circle and piano stay visible ([69be6eb](https://github.com/TheMeteoRain/piano-staff/commit/69be6eb52311b93e16bc6bd3e9f2e5f369b81055))


### Miscellaneous Chores

* reset version files to 0.7.0 to re-cut the 0.8.0 release ([ee88ced](https://github.com/TheMeteoRain/piano-staff/commit/ee88cedf455c8faa00471064a9a607d1d1730cb4))

## [0.7.0](https://github.com/TheMeteoRain/piano-staff/compare/v0.6.2...v0.7.0) (2026-07-16)


### Features

* **exercise:** keyboard controls, press feedback, grace, and scrollable score screen ([d10170c](https://github.com/TheMeteoRain/piano-staff/commit/d10170ca4e752fe04508c500e8f980b1cafc41f3))
* **training:** circle-of-fifths chord explorer ([2344159](https://github.com/TheMeteoRain/piano-staff/commit/23441596f6bb4463becd83603a4eb82d388a5445))
* **training:** music-sheet note reference ([b9e7556](https://github.com/TheMeteoRain/piano-staff/commit/b9e7556cf4c261a8062d76092bec05caefe34323))
* **ui:** card-style training menu tiles ([6f6c557](https://github.com/TheMeteoRain/piano-staff/commit/6f6c557e5d5288fb3076cf1912f2a80a17692837))


### Bug Fixes

* **ui:** compact full-width footer and stable page transitions ([f05882e](https://github.com/TheMeteoRain/piano-staff/commit/f05882ebc0db4d2df8fdd95b377bf5b046e3bd00))

## [0.6.2](https://github.com/TheMeteoRain/piano-staff/compare/v0.6.1...v0.6.2) (2026-07-14)


### Bug Fixes

* **ci:** include hidden files so assetlinks.json ships in the image ([b6a1d76](https://github.com/TheMeteoRain/piano-staff/commit/b6a1d76ec13317090062ec9f59c0a0da45f11762))

## [0.6.1](https://github.com/TheMeteoRain/piano-staff/compare/v0.6.0...v0.6.1) (2026-07-14)


### Bug Fixes

* **pwa:** auto-reload on service worker update ([d697132](https://github.com/TheMeteoRain/piano-staff/commit/d697132b0c81faeeec76f183c0c35225bb4acb67))
* **pwa:** remove stray mailto protocol handler ([5694b51](https://github.com/TheMeteoRain/piano-staff/commit/5694b514a233c479822b8648de7f8d23abcb258a))
* **twa:** serve Digital Asset Links for Play domain verification ([cc31d05](https://github.com/TheMeteoRain/piano-staff/commit/cc31d05165450324d44fcb6a937ed6a039684144))

## [0.6.0](https://github.com/TheMeteoRain/piano-staff/compare/v0.5.0...v0.6.0) (2026-07-13)


### Features

* **endscreen:** order per-note stats highest to lowest, matching the staff ([94f4770](https://github.com/TheMeteoRain/piano-staff/commit/94f4770f335c89abf75c8b68c016606d40529b52))
* **sight-reading:** swappable answer input — letter buttons or piano keyboard ([119af50](https://github.com/TheMeteoRain/piano-staff/commit/119af50f7842e87fcfc2425e695ac3afea7b95ad))
* **store:** generate Play Store graphics with Cypress ([320568d](https://github.com/TheMeteoRain/piano-staff/commit/320568d8ea8fb0caac075c8e6015895c38cae722))


### Bug Fixes

* **exercise:** center guess tally reliably on Safari/iPad ([5e64dde](https://github.com/TheMeteoRain/piano-staff/commit/5e64ddeeff2b22e8a7d7c75a79fac4c1cb16d46d))
* **pwa:** correct manifest icon paths to /icons/ ([d677d53](https://github.com/TheMeteoRain/piano-staff/commit/d677d53b98c499861496bb6e0e0dcb7673b34c89))

## [0.5.0](https://github.com/TheMeteoRain/piano-staff/compare/v0.4.1...v0.5.0) (2026-07-12)


### Features

* **endscreen:** show attempts per note as x/y - N% ([f380990](https://github.com/TheMeteoRain/piano-staff/commit/f3809909e695aabc03e235781c034e1d6deabdbd))
* **exercise:** authentic offline piano note playback ([e2d9262](https://github.com/TheMeteoRain/piano-staff/commit/e2d92620a089ddb3b1eb3d81a33998a38b00f92f))
* **exercise:** faded dashed guides at the question spot ([bc9a223](https://github.com/TheMeteoRain/piano-staff/commit/bc9a2231a8ff0cc61ae86c7453f25b8939a77697))
* **exercise:** pause-drain progress loop, guess tally and answer animations ([9fa5a25](https://github.com/TheMeteoRain/piano-staff/commit/9fa5a255642f819247dd95bab8f06767df630ae3))
* **exercise:** self-paced mode to answer notes before the question spot ([34e0dc3](https://github.com/TheMeteoRain/piano-staff/commit/34e0dc3eec27cf94d9fe40717b9084c0a732f84a))
* **nav:** vertical secondary-nav transitions without view-transition flashes ([557eaa2](https://github.com/TheMeteoRain/piano-staff/commit/557eaa2c77a06e48f1da9739147c54efd004524d))
* new button look for exercises ([175ebd6](https://github.com/TheMeteoRain/piano-staff/commit/175ebd600e11140c3ed7025ac89bc06c18519deb))
* **pwa:** iOS install instructions and clearer install states ([d1055e6](https://github.com/TheMeteoRain/piano-staff/commit/d1055e66938b4b8ba64fe70eec990bde56e17d75))
* **settings:** add mistakes-allowed limit with 0 for unlimited ([cf872e2](https://github.com/TheMeteoRain/piano-staff/commit/cf872e2ededac3bf541e9b318af73314b51a6a52))
* **settings:** add note sounds toggle to mute playback ([4959db7](https://github.com/TheMeteoRain/piano-staff/commit/4959db77662d101ecf199452ab2f4364d6227c68))
* **settings:** configurable wait delay between notes, distinct from travel time ([60e790b](https://github.com/TheMeteoRain/piano-staff/commit/60e790bdff69aa29960e7fc3caf3ad279b1f0167))
* **settings:** split settings into hub, exercise settings and app info pages ([3fcd1e6](https://github.com/TheMeteoRain/piano-staff/commit/3fcd1e68f59440da9b75e1e51fa4294f7bc94f70))
* **theme:** gradient brand header and tinted cards ([5f4d6b5](https://github.com/TheMeteoRain/piano-staff/commit/5f4d6b5be7f80ad7468cb34b65c853698e361235))
* **theme:** semantic tokens, AAA status colors and gray-lavender backgrounds ([3163ae8](https://github.com/TheMeteoRain/piano-staff/commit/3163ae8e84d09a1379f1d1e4221177801bbd70e0))
* **training:** add key-signature recognition exercise ([24faae8](https://github.com/TheMeteoRain/piano-staff/commit/24faae8124aa5789042acded551517acc31673c2))
* **training:** show the view first, then a short delay before the timed start ([b5092f7](https://github.com/TheMeteoRain/piano-staff/commit/b5092f7e7250d4d3b02b3341d76f1ba8142cbc73))
* **training:** two-level nav — note reading & key signatures, each with 3 modes ([357dc7a](https://github.com/TheMeteoRain/piano-staff/commit/357dc7a65eb1c8a0f6faa125a7bd116ef93aaff3))


### Bug Fixes

* **a11y:** note buttons use AAA primary-fill tokens ([cb023fa](https://github.com/TheMeteoRain/piano-staff/commit/cb023fa2e6c5d211e159a3455564d176d4eef75d))
* always refresh localstorage ([899fdb3](https://github.com/TheMeteoRain/piano-staff/commit/899fdb309f6798776d03cd45b5115e9efb5c3b9b))
* color themes ([c9bc43c](https://github.com/TheMeteoRain/piano-staff/commit/c9bc43c5f9c7f52f2f103581dae071581eaf804b))
* **exercise:** hold on final mistake before game over so the outcome is visible ([6532cc4](https://github.com/TheMeteoRain/piano-staff/commit/6532cc4f20261d11ba0102b8b8c2571113954da7))
* **exercise:** kill leaked animation loops and freeze game clock in pause ([56b0796](https://github.com/TheMeteoRain/piano-staff/commit/56b07965e40d385f91e512721283b98579bf145f))
* **exercise:** position notes at first draw and scope svg lookups ([fe4f483](https://github.com/TheMeteoRain/piano-staff/commit/fe4f483579e070f89db09d213c8232271b2e3109))
* **exercise:** zero Tone lookAhead so notes play instantly on press ([2639920](https://github.com/TheMeteoRain/piano-staff/commit/26399202fc0137f07d46ce176c9b020b4a13fe81))
* **settings:** load saved settings synchronously and type accessors per key ([a5bba82](https://github.com/TheMeteoRain/piano-staff/commit/a5bba82d6558c3a971c2b1423396ef8ad3ada9a3))
* **training:** stop key-signature exercise on unmount so it doesn't keep playing ([4977dfe](https://github.com/TheMeteoRain/piano-staff/commit/4977dfe63513ba991ac4df06055b85b4955fc668))


### Performance Improvements

* **exercise:** drop deep reactivity over VexFlow note objects ([db01b95](https://github.com/TheMeteoRain/piano-staff/commit/db01b95abf71a5111ccbfa8cffa63eb0feef474d))
* **pwa:** serve precached assets cache-first instead of network-first ([23d9a90](https://github.com/TheMeteoRain/piano-staff/commit/23d9a90d66ba139f3b3d63eda6fe1cc38cfc94ed))

## [0.4.1](https://github.com/TheMeteoRain/piano-staff/compare/v0.4.0...v0.4.1) (2025-07-03)


### Bug Fixes

* Invalid manifest.json ([7fa90c2](https://github.com/TheMeteoRain/piano-staff/commit/7fa90c2f8603c2a0f683df127259ab2011df786e))
* Invalid manifest.json ([e1d46ee](https://github.com/TheMeteoRain/piano-staff/commit/e1d46ee4af240a6541d0763b4af2aea487062fde))

## [0.4.0](https://github.com/TheMeteoRain/piano-staff/compare/v0.3.0...v0.4.0) (2025-07-03)


### Features

* Add PWA capability ([185559a](https://github.com/TheMeteoRain/piano-staff/commit/185559a0577cd0e8c27d6ad637278e28720c4597))
* Stylize application ([3eb9bcf](https://github.com/TheMeteoRain/piano-staff/commit/3eb9bcf16d6fd8f6b1bd4954cce8caa87552516d))
* Update manifest.json to support TWA ([ac4fe43](https://github.com/TheMeteoRain/piano-staff/commit/ac4fe432d30ea522062242e3daf57e70bf521c0b))
* Update web and android icons ([7ce1be7](https://github.com/TheMeteoRain/piano-staff/commit/7ce1be74691f0c9b173a723668755dc5b67e8fcb))


### Bug Fixes

* Color theme variables ([045c888](https://github.com/TheMeteoRain/piano-staff/commit/045c888c5152fdc8648638ae880dc1c069aa4a25))

## [0.3.0](https://github.com/TheMeteoRain/piano-staff/compare/v0.2.0...v0.3.0) (2025-06-24)


### Features

* **metrics:** Send web tracing metrics ([b3140ff](https://github.com/TheMeteoRain/piano-staff/commit/b3140ff480e381ffc6dd090462784ba01d3281fe))
* Show application information ([65dbf05](https://github.com/TheMeteoRain/piano-staff/commit/65dbf054e5bf806ed893eb6c08aede601948d179))


### Bug Fixes

* **.env:** Change names ([0ae3b6b](https://github.com/TheMeteoRain/piano-staff/commit/0ae3b6b438d9ade244c3df58474d3dc73ac7f85c))
* **ci:** Correct keyword ([a3878cb](https://github.com/TheMeteoRain/piano-staff/commit/a3878cbe3ac0242e0875c10e05833a436c87133e))

## [0.2.0](https://github.com/TheMeteoRain/piano-staff/compare/v0.1.2...v0.2.0) (2025-05-28)


### Features

* **coverage:** Publish test coverage to GH pages ([6d60f06](https://github.com/TheMeteoRain/piano-staff/commit/6d60f069673d0a6aee291327515aaf8ca153b31b))


### Bug Fixes

* manifest.json version manually ([77b748d](https://github.com/TheMeteoRain/piano-staff/commit/77b748d3b948e5f38c8a396c76cd8004a72f2986))

## [0.1.2](https://github.com/TheMeteoRain/piano-staff/compare/v0.1.1...v0.1.2) (2025-05-27)


### Bug Fixes

* **pnpm:** approve-builds warning ([1d7bd6d](https://github.com/TheMeteoRain/piano-staff/commit/1d7bd6d3daaa5fbb49d225160008cb42a6e66bd5))

## [0.1.1](https://github.com/TheMeteoRain/piano-staff/compare/v0.1.0...v0.1.1) (2025-05-27)


### Miscellaneous Chores

* release 0.1.1 ([a3b7fb1](https://github.com/TheMeteoRain/piano-staff/commit/a3b7fb18a8f5898bce2e74941ef700f2f61e5fcf))

## 0.1.0 (2025-05-27)


### Miscellaneous Chores

* release 0.1.0 ([a7fd863](https://github.com/TheMeteoRain/piano-staff/commit/a7fd8639930a3cd4c3937336eceae2090538438c))

## [0.1.0-beta.0] - 2025-05-26

Base version of application.
