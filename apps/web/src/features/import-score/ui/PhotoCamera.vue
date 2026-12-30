<script setup lang="ts">
// Taking photos of printed music (phone and tablet): the rear camera full
// screen in dark chrome with a hint card at the top. At the bottom: the
// photos taken so far with their count, the shutter (72px, 80 from rail
// width) and Done.
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { allowAgain } from '@/shared/lib/allow-again'
import { Button } from '@/shared/ui/button'
import { Icon } from '@/shared/ui/icon'
import { RAIL_WIDTH, useShellWidth } from '@/shared/lib/shell'
import type { Photo } from '../model/photos'

const props = defineProps<{
  photos: Photo[]
  /** retaking one photo: Done after the first shot */
  retake?: boolean
}>()
const emit = defineEmits<{ shot: [photo: Blob]; done: []; close: []; choose: [] }>()

const video = useTemplateRef('video')
const shellWidth = useShellWidth()
const wide = computed(() => shellWidth.value >= RAIL_WIDTH)
const failed = ref(false)
let stream: MediaStream | undefined

function frame(): Promise<Blob | null> {
  const v = video.value!
  const canvas = document.createElement('canvas')
  canvas.width = v.videoWidth
  canvas.height = v.videoHeight
  canvas.getContext('2d')!.drawImage(v, 0, 0)
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.9))
}

async function start() {
  failed.value = false
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'environment',
        width: { ideal: 4096 },
        height: { ideal: 4096 },
      },
      audio: false,
    })
    video.value!.srcObject = stream
    await video.value!.play()
  } catch {
    failed.value = true
  }
}
onMounted(start)
onBeforeUnmount(() => stream?.getTracks().forEach((t) => t.stop()))

async function shoot() {
  if (!video.value?.videoWidth) return
  const blob = await frame()
  if (!blob) return
  emit('shot', blob)
  if (props.retake) emit('done')
}
</script>

<template>
  <Teleport to="body">
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Take photos"
      class="dark-chrome fixed inset-0 z-50 flex flex-col bg-ground text-ink"
    >
      <!-- tablet: the hint centred over the screen -->
      <div
        :class="wide ? 'grid grid-cols-[1fr_auto_1fr] px-4 pt-[max(24px,env(safe-area-inset-top))] pb-6' : 'flex px-2 pt-[max(10px,env(safe-area-inset-top))] pb-1.5'"
        class="shrink-0 items-center gap-2"
      >
        <button
          type="button"
          aria-label="Close camera"
          class="grid size-11 shrink-0 place-items-center rounded-control text-ink active:bg-accent-soft"
          @click="emit('close')"
        >
          <Icon name="x" :size="20" />
        </button>
        <p
          :class="!wide && 'min-w-0 flex-1'"
          class="flex h-9 items-center rounded-control border border-hair bg-card px-3 text-meta font-semibold text-ink"
        >
          Fit whole lines · overlap the last photo a little
        </p>
      </div>

      <div class="relative min-h-0 flex-1 overflow-hidden bg-side">
        <video
          ref="video"
          class="size-full object-cover"
          playsinline
          muted
          aria-hidden="true"
        />
        <div
          v-if="failed"
          class="absolute inset-x-4 top-1/2 -translate-y-1/2 rounded-card border border-hair bg-card p-4 text-center"
          role="alert"
        >
          <p class="text-body font-semibold text-ink">The camera isn’t available</p>
          <p class="mt-1 text-meta text-ink-2">
            {{ allowAgain('the camera') }} You can also choose photos you
            already took.
          </p>
          <Button
            size="touch"
            label="Try again"
            class="mt-3 w-full"
            @press="start"
          />
          <Button
            kind="ghost"
            size="touch"
            label="Choose photos"
            class="mt-2.5 w-full"
            @press="emit('choose')"
          />
        </div>
      </div>

      <div
        :class="wide ? 'px-10 pb-[max(42px,env(safe-area-inset-bottom))]' : 'px-5 pb-[max(16px,env(safe-area-inset-bottom))]'"
        class="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center pt-10"
      >
        <span class="relative flex gap-1.5" :aria-label="`${photos.length} taken`" role="img">
          <img
            v-for="photo in photos.slice(-2)"
            :key="photo.id"
            :src="photo.url"
            alt=""
            class="h-[52px] w-10 rounded-sm bg-track object-cover"
          />
          <span
            v-if="photos.length"
            class="absolute -top-2 left-[30px] grid size-[22px] place-items-center rounded-full bg-accent text-label font-bold text-on-accent"
            >{{ photos.length }}</span
          >
        </span>
        <button
          type="button"
          aria-label="Take photo"
          :disabled="failed"
          :class="wide ? 'size-[80px]' : 'size-[72px]'"
          class="grid place-items-center rounded-full border-[3px] border-ink disabled:opacity-40"
          @click="shoot"
        >
          <span :class="wide ? 'size-[66px]' : 'size-[58px]'" class="rounded-full bg-ink" />
        </button>
        <Button
          kind="ghost"
          size="touch"
          label="Done"
          class="justify-self-end"
          :disabled="!photos.length"
          @press="emit('done')"
        />
      </div>
    </div>
  </Teleport>
</template>
