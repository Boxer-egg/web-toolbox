<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()

/**
 * Deep linking: sidebar sub-entries carry a hash (e.g. #/aim) that maps to
 * the reaction-test app's own hash route, so each test opens directly.
 * Changing the hash swaps the iframe src and reloads the app at that test.
 */
const frameSrc = computed(() => `/reaction-test/${route.hash || ''}`)
</script>

<template>
  <div class="reaction-test-page">
    <iframe
      class="reaction-test-frame"
      :src="frameSrc"
      title="反应测试 - 电竞能力测试合集"
    ></iframe>
  </div>
</template>

<style scoped>
.reaction-test-page {
  width: 100%;
  height: calc(100vh - var(--header-height));
}
.reaction-test-frame {
  width: 100%;
  height: 100%;
  border: none;
  display: block;
}
</style>
