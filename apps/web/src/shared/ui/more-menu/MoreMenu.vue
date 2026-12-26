<script setup lang="ts">
// A ⋯ menu (DESIGN.md, Score editor › Opening it): a piece's menu, the 32px
// button over a card's thumbnail (44px on touch), or the phone header's;
// a 210px card menu of 36px rows. An item can start a group after a
// divider, be a warning (Delete, in ember) and have its own key, shown as a
// kbd chip and pressed while the menu is open. An item with `sub` opens a
// submenu of choices to its side (Move to ›, Add to collection ›), its value
// shown before the chevron; in a window too narrow for both side by side the
// submenu opens over the menu, under its item. With `pointer` it has no
// button: a right click opens it where the pointer is (`openAt`).
import { ref, shallowRef } from 'vue'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from 'reka-ui'
import { ChoiceRow, type Choice } from '@/shared/ui/choice'
import { Icon, type IconName } from '@/shared/ui/icon'

export interface MenuItem {
  icon: IconName
  label: string
  disabled?: boolean
  /** a setting, on (a check at the end) or off */
  checked?: boolean
  /** a divider goes before it */
  group?: boolean
  warn?: boolean
  /** its key ("E") */
  key?: string
  /** a line under the label */
  hint?: string
  /** shown at the end: the current stage, how many collections */
  value?: string
  /** a submenu of choices in place of running */
  sub?: Choice[]
  /** the submenu's width */
  subWidth?: number
  /** the submenu is a checklist: on phone its sheet draws checkboxes */
  checklist?: boolean
  run?: () => void
}

const props = defineProps<{
  /** the accessible name of the button, or of a `pointer` menu */
  label: string
  items: MenuItem[]
  /** the phone header's 44px button, opening a 260px menu */
  large?: boolean
  /** a bar's 40px button (44px on touch) */
  bar?: boolean
  /** a borderless 36px button beside a title */
  plain?: boolean
  /** the menu's width in place of 210px (a collection row's is 220px) */
  width?: number
  /** no button: it opens through `openAt` */
  pointer?: boolean
}>()
const open = defineModel<boolean>('open', { default: false })

const place = shallowRef<{ getBoundingClientRect: () => DOMRect }>()
/** draws the menu anew, with the focus in it, when it moves while open */
const opened = ref(0)
let from: Element | null = null
function openAt(e: MouseEvent) {
  const point = new DOMRect(e.clientX, e.clientY, 0, 0)
  place.value = { getBoundingClientRect: () => point }
  from = document.activeElement
  opened.value++
  open.value = true
}
/** without a button the focus goes back to where it was, unless it has moved on */
function onClosed() {
  if (!props.pointer) return
  // the menu still holds the focus here, and lets go of it as it leaves the page
  setTimeout(() => {
    if (document.activeElement === document.body && from instanceof HTMLElement)
      from.focus({ preventScroll: true })
  })
}
defineExpose({ openAt })

const subPlace = () =>
  window.innerWidth < 540 ? { sideOffset: -200, alignOffset: 38 } : { sideOffset: 6 }

function onKey(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const item = props.items.find(
    (i) => i.key && !i.disabled && i.key.toLowerCase() === e.key.toLowerCase(),
  )
  if (!item) return
  e.preventDefault()
  open.value = false
  item.run?.()
}
function choose(e: Event, choice: Choice) {
  if (choice.keepOpen) e.preventDefault()
  choice.run()
}
</script>

<template>
  <DropdownMenuRoot v-model:open="open" :modal="false">
    <DropdownMenuTrigger
      v-if="!pointer"
      :aria-label="label"
      :class="[
        'grid shrink-0 place-items-center rounded-control border border-hair bg-card text-ink transition-colors duration-150 pointer-fine:hover:border-hair-strong pointer-fine:hover:bg-card-hover data-[state=open]:border-hair-strong data-[state=open]:bg-thumb',
        large
          ? 'size-11'
          : bar
            ? 'size-10 pointer-coarse:size-11'
          : plain
            ? 'size-9 border-transparent bg-transparent text-ink-2 pointer-coarse:size-11 data-[state=open]:border-transparent data-[state=open]:bg-accent-soft pointer-fine:hover:border-transparent pointer-fine:hover:bg-accent-soft'
            : 'size-8 shadow-rest pointer-coarse:size-11',
      ]"
    >
      <Icon name="ellipsis" :size="large || bar ? 18 : 16" />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        :key="opened"
        v-bind="
          pointer
            ? { reference: place, side: 'right', align: 'start', sideOffset: 2, collisionPadding: 8, 'aria-label': label }
            : { align: 'end', sideOffset: 6 }
        "
        :class="large ? 'w-[260px]' : width ? '' : 'w-[210px]'"
        :style="width ? { width: `${width}px` } : undefined"
        class="z-50 flex flex-col rounded-card border border-hair bg-card p-1.5 shadow-raised data-[state=open]:animate-pop-in"
        @keydown="onKey"
        @close-auto-focus="onClosed"
      >
        <template v-for="item in items" :key="item.label">
          <DropdownMenuSeparator v-if="item.group" class="mx-0 my-1 h-px bg-hair" />
          <DropdownMenuSub v-if="item.sub">
            <DropdownMenuSubTrigger
              class="group flex h-9 cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-control font-medium text-ink outline-none data-highlighted:bg-accent-soft data-highlighted:text-accent data-[state=open]:bg-accent-soft data-[state=open]:text-accent pointer-coarse:h-11"
            >
              <Icon
                :name="item.icon"
                :size="16"
                class="text-ink-2 group-data-highlighted:text-accent group-data-[state=open]:text-accent"
              />
              <span class="flex-1">{{ item.label }}</span>
              <span v-if="item.value" class="text-meta text-ink-2">{{
                item.value
              }}</span>
              <Icon name="chevron-right" :size="14" class="text-ink-2" />
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent
                v-bind="subPlace()"
                :collision-padding="16"
                :style="{ width: `${item.subWidth ?? 210}px` }"
                class="z-50 flex flex-col rounded-card border border-hair bg-card p-1.5 shadow-raised data-[state=open]:animate-pop-in"
              >
                <template v-for="choice in item.sub" :key="choice.label">
                  <DropdownMenuSeparator
                    v-if="choice.group"
                    class="mx-0 my-1 h-px bg-hair"
                  />
                  <DropdownMenuItem
                    :role="choice.checked === undefined ? 'menuitem' : 'menuitemcheckbox'"
                    :aria-checked="choice.checked"
                    class="group flex h-9 cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-control font-medium text-ink outline-none data-highlighted:bg-accent-soft data-highlighted:text-accent pointer-coarse:h-11"
                    @select="choose($event, choice)"
                  >
                    <ChoiceRow :item="choice" :boxes="item.checklist" />
                  </DropdownMenuItem>
                </template>
              </DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>
          <DropdownMenuItem
            v-else
            :role="item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'"
            :aria-checked="item.checked"
            :disabled="item.disabled"
            :class="[
              'group flex cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-control font-medium outline-none data-disabled:cursor-default data-disabled:opacity-40',
              item.hint ? 'py-2' : 'h-9 pointer-coarse:h-11',
              item.warn
                ? 'text-warn data-highlighted:bg-warn-soft'
                : 'text-ink data-highlighted:bg-accent-soft data-highlighted:text-accent',
            ]"
            @select="item.run?.()"
          >
            <Icon
              :name="item.icon"
              :size="16"
              :class="item.warn ? 'text-warn' : 'text-ink-2 group-data-highlighted:text-accent'"
            />
            <span class="flex flex-1 flex-col">
              {{ item.label }}
              <span v-if="item.hint" class="text-meta font-normal text-ink-2">{{
                item.hint
              }}</span>
            </span>
            <Icon v-if="item.checked" name="check" :size="16" class="text-accent" />
            <kbd
              v-if="item.key"
              class="inline-flex h-5 items-center rounded-xs border border-hair-strong bg-thumb px-[5px] font-sans text-tab font-semibold text-ink-2 pointer-coarse:hidden"
              >{{ item.key }}</kbd
            >
          </DropdownMenuItem>
        </template>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
