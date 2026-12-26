<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'

// The shapes drift about a pixel a second, so ten steps a second look the
// same as sixty, and the screen isn't drawn again for the other fifty.
const STEP_MS = 100
const field = useTemplateRef('field')
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  const drifts = [...field.value!.children].flatMap((el) => el.getAnimations())
  for (const drift of drifts) drift.pause()
  timer = setInterval(() => {
    for (const drift of drifts) drift.currentTime = performance.now()
  }, STEP_MS)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <!-- Three soft colour shapes drifting behind every screen (DESIGN.md, The Light Field) -->
  <div ref="field" class="light-field" aria-hidden="true">
    <i class="a" /><i class="b" /><i class="c" />
  </div>
</template>

<style scoped>
.light-field {
  position: absolute;
  /* in a window wider than the app the shapes stay behind the app */
  inset: 0 0 0 max(0px, calc(50% - 1080px));
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
}
i {
  position: absolute;
  border-radius: 50%;
  will-change: transform, opacity;
}
.a {
  width: 760px;
  height: 520px;
  left: 300px;
  top: -140px;
  background: radial-gradient(closest-side, var(--field-1), transparent);
  animation: drift-a 44s ease-in-out infinite alternate;
}
.b {
  width: 620px;
  height: 480px;
  left: 720px;
  top: 260px;
  background: radial-gradient(closest-side, var(--field-2), transparent);
  animation: drift-b 56s ease-in-out infinite alternate;
}
.c {
  width: 640px;
  height: 460px;
  left: 40px;
  top: 470px;
  background: radial-gradient(closest-side, var(--field-3), transparent);
  animation: drift-c 38s ease-in-out infinite alternate;
}
/* phone: the same field, scaled to the narrow column */
@container shell (width < 700px) {
  .a {
    width: 520px;
    height: 380px;
    left: -60px;
    top: -120px;
  }
  .b {
    width: 440px;
    height: 360px;
    left: 110px;
    top: 360px;
  }
  .c {
    width: 460px;
    height: 340px;
    left: -140px;
    top: 600px;
  }
}
@keyframes drift-a {
  to {
    transform: translate(60px, 30px) scale(1.06);
  }
}
@keyframes drift-b {
  to {
    transform: translate(-70px, -30px) scale(0.96);
    opacity: 0.8;
  }
}
@keyframes drift-c {
  to {
    transform: translate(50px, -40px) scale(1.04);
  }
}
</style>
