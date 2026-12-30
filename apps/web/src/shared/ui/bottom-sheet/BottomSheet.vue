<script setup lang="ts">
// A bottom sheet on a phone (useOnPhone); anywhere else the same content in
// the app's Dialog, with its title and close button, and the `lead` and
// `footer` slots, and `onBack`'s back button before the title (its size, header and title options are the sheet's). The
// sheet (shadcn-vue Drawer on Reka UI, restyled to DESIGN.md): card, 12px top corners, grab handle, Raised shadow, scrim
// behind. Swipe down, Escape or the scrim close it. A `full` sheet reaches
// up to 56px below the screen edge, with a 44px header (Cancel, or the
// `cancel` label and its handler; centred title) and the footer slot pinned
// to its bottom; a short sheet can take the same header (`header`), put an icon tile above its title (the
// `lead` slot), centre its title (`center`) and end with the footer slot
// under its content; while the on-screen
// keyboard is open the footer rides on top of it and the content scrolls
// under it.
import { nextTick, useTemplateRef, watch } from 'vue'
import {
  DrawerContent,
  DrawerHandle,
  DrawerOverlay,
  DrawerPortal,
  DrawerRoot,
  DrawerTitle,
} from 'reka-ui'
import { useKeyboardInset } from '@/shared/lib/keyboard-inset'
import { useOnPhone } from '@/shared/lib/on-phone'
import { cn } from '@/shared/lib/utils'
import { Dialog } from '@/shared/ui/dialog'
import { Icon } from '@/shared/ui/icon'

const props = defineProps<{
  title?: string
  full?: boolean
  /** a short sheet with the full sheet's header (Cancel, centred title) */
  header?: boolean
  /** a short sheet's title centred */
  center?: boolean
  /** a short sheet's title type, `text-headline` by default */
  titleClass?: string
  /** the full sheet's header button: "Cancel" by default, which closes */
  cancel?: string
  onCancel?: () => void
  /** goes back to what was open before it: a short sheet and the dialog */
  onBack?: () => void
}>()
const open = defineModel<boolean>('open', { required: true })

const onPhone = useOnPhone()
const keyboard = useKeyboardInset()
const body = useTemplateRef('body')
// the field being edited stays in sight above the lifted footer
watch(keyboard, async () => {
  await nextTick()
  const field = document.activeElement
  if (props.full && field && body.value?.contains(field))
    field.scrollIntoView({ block: 'nearest' })
})
</script>

<template>
  <Dialog v-if="!onPhone" v-model:open="open" :title="title ?? ''" :width="480" :on-back="onBack">
    <slot name="lead" />
    <slot />
    <template v-if="$slots.footer" #footer><slot name="footer" /></template>
  </Dialog>
  <DrawerRoot v-else v-model:open="open">
    <DrawerPortal>
      <DrawerOverlay
        class="fixed inset-0 z-50 bg-scrim data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in"
      />
      <DrawerContent
        :aria-describedby="undefined"
        :class="
          cn(
            'fixed inset-x-0 bottom-0 z-50 flex flex-col rounded-t-card border-t border-hair bg-card pt-2 text-ink shadow-raised outline-none transform-[translate3d(0,var(--drawer-swipe-movement-y,0px),0)] data-swiping:select-none data-[state=closed]:animate-rise-out data-[state=open]:animate-rise-in',
            full
              ? 'top-14 px-5'
              : 'max-h-[85dvh] px-4 pb-[max(34px,env(safe-area-inset-bottom))]',
          )
        "
        :style="
          full
            ? {
                paddingBottom: keyboard
                  ? `${keyboard + 12}px`
                  : 'max(34px, env(safe-area-inset-bottom))',
              }
            : undefined
        "
      >
        <DrawerHandle
          :class="
            cn(
              'mx-auto h-[5px] w-9 shrink-0 rounded-[3px] bg-hair-strong',
              full ? 'mt-2 mb-[7px]' : 'mb-2.5',
            )
          "
        />
        <div
          v-if="full || header"
          class="grid h-11 shrink-0 grid-cols-[72px_1fr_72px] items-center"
        >
          <button
            type="button"
            class="h-11 justify-self-start rounded-control text-title font-semibold whitespace-nowrap text-accent"
            @click="onCancel ? onCancel() : (open = false)"
          >
            {{ cancel ?? 'Cancel' }}
          </button>
          <DrawerTitle
            class="truncate text-center text-[17px] leading-tight font-bold"
            >{{ title }}</DrawerTitle
          >
        </div>
        <template v-else>
          <!-- above the title: an icon tile -->
          <slot name="lead" />
          <div
            v-if="title"
            :class="
              cn(
                'mb-3 flex items-center text-headline',
                titleClass,
                center && 'justify-center text-center',
              )
            "
          >
            <button
              v-if="onBack"
              type="button"
              aria-label="Back"
              class="-my-2.5 -ml-3 grid size-11 shrink-0 place-items-center rounded-control text-ink-2 active:bg-accent-soft active:text-accent"
              @click="onBack"
            >
              <Icon name="chevron-left" :size="20" />
            </button>
            <DrawerTitle>{{ title }}</DrawerTitle>
          </div>
        </template>
        <div
          ref="body"
          :class="
            cn('min-h-0 overflow-y-auto', full && '-mx-5 flex-1 px-5 pt-2')
          "
        >
          <slot />
        </div>
        <div v-if="$slots.footer" :class="cn('shrink-0', full ? 'pt-3' : 'pt-4')">
          <slot name="footer" />
        </div>
      </DrawerContent>
    </DrawerPortal>
  </DrawerRoot>
</template>
