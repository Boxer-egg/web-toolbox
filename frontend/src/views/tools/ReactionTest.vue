<script setup>
</script>

<template>
  <div class="reaction-test-page">
    <iframe
      class="reaction-test-frame"
      src="/reaction-test/"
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
