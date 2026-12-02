<script setup>
/**
 * 俄罗斯方块小游戏。
 *
 * 游戏本身是放在 public/tetris 下的独立静态页（改编自 jakesgordon/javascript-tetris），
 * 这里只负责以 iframe 全屏承载，避免游戏代码与 Vue 应用的生命周期互相干扰。
 *
 * 注意：必须写全 `/tetris/index.html`。Vite dev server 对 `/tetris/` 这类目录请求
 * 会回退到根 index.html，导致 iframe 里又加载整个工具箱、无限套娃。
 */
const src = '/tetris/index.html'
</script>

<template>
  <div class="tetris-page">
    <iframe class="tetris-frame" :src="src" title="俄罗斯方块 - 在线小游戏"></iframe>
  </div>
</template>

<style scoped>
.tetris-page {
  width: 100%;
  height: calc(100vh - var(--header-height));
}

.tetris-frame {
  display: block;
  width: 100%;
  height: 100%;
  border: none;
  background: #070b14;
}
</style>
