<script setup lang="ts">
// An address that leads nowhere: unknown, or a piece, collection, drill or
// results that don't exist, inside the normal navigation.
import { useRouter } from 'vue-router'
import { EmptyState } from '@/shared/ui/empty-state'

const router = useRouter()
</script>

<template>
  <EmptyState
    icon="search-x"
    title="Page not found"
    body="This address doesn’t lead anywhere. It may be an old link, or something that was deleted."
    action="Go to Library"
    class="mt-16"
    @action="router.push({ name: 'library' })"
  />
</template>
