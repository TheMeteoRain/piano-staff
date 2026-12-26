<script setup lang="ts">
// The message after removing a kept reading that couldn't carry on:
// "Transcribing 4 photos removed" with Undo, as the stage toast. The reading
// is removed from the device once it times out.
import { countLabel } from '@piano-staff/core'
import { Notice } from '@/shared/ui/notice'
import { useWaitingReading } from '../model/photos'

const { removed } = useWaitingReading()
</script>

<template>
  <Notice
    data-testid="kept-removed-toast"
    :message="removed && `Transcribing ${countLabel(removed.source)} removed`"
    @over="removed?.done()"
  >
    <button type="button" @click="removed?.undo()">Undo</button>
  </Notice>
</template>
