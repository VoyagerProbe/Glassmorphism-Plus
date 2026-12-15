<script setup lang="ts">
import { AppDialog } from '@/components/ui/app-dialog'
import { parseNotes } from '@/utils/releaseNotes'

defineProps<{ title: string, trigger?: HTMLButtonElement }>()
const open = defineModel<boolean>('open', { required: true })
const version = __BUILD_VERSION__
const blocks = parseNotes(__RELEASE_NOTES__, version, __PREVIOUS_RELEASE__)
</script>

<template>
  <AppDialog
    v-model:open="open" :title="title" :title-badge="`v${version}`"
    :return-focus="trigger" content-class="version-dialog"
  >
    <article data-version-notes lang="zh-CN" tabindex="0">
      <template v-for="(block, i) in blocks" :key="i">
        <p v-if="block.kind === 'comparison'" class="select-text">
          <strong>{{ block.label }}</strong><br>
          <span class="select-all text-muted-foreground">{{ block.url }}</span>
        </p>
        <div v-else-if="block.kind === 'table'" class="version-table" role="region" aria-label="统计时间对照表" tabindex="0">
          <table>
            <thead>
              <tr>
                <th v-for="(header, column) in block.headers" :key="column" scope="col">
                  {{ header }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, index) in block.rows" :key="index">
                <td v-for="(cell, column) in row" :key="column">
                  {{ cell }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <component :is="block.kind" v-else>
          <component :is="block.kind === 'ul' ? 'li' : 'span'" v-for="(parts, j) in block.lines" :key="j">
            <template v-for="(part, k) in parts" :key="k">
              <strong v-if="k % 2">{{ part }}</strong><template v-else>
                {{ part }}
              </template>
            </template>
          </component>
        </component>
      </template>
    </article>
  </AppDialog>
</template>

<style>
.version-dialog[data-app-dialog-content] {
  max-width: 660px;
  max-height: min(760px, calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 24px));
  width: calc(100vw - env(safe-area-inset-left) - env(safe-area-inset-right) - 24px);
  left: calc(50% + (env(safe-area-inset-left) - env(safe-area-inset-right)) / 2);
  top: calc(50% + (env(safe-area-inset-top) - env(safe-area-inset-bottom)) / 2);
  border-radius: var(--radius-xl, 1rem);
}
.version-dialog [data-app-dialog-header] {
  align-items: center;
  flex: none;
  padding-block: 0.375rem;
}
.version-dialog [data-app-dialog-header] :is(h2, h3) {
  white-space: normal;
  overflow-wrap: anywhere;
}
.version-dialog [data-app-dialog-header] button {
  width: 44px;
  height: 44px;
}
.version-dialog [data-version-notes] {
  font: inherit;
  font-size: 0.9375rem;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
.version-dialog article > * + * {
  margin-top: 0.8em;
}
.version-dialog article h2 {
  font-size: 1.22em;
  font-weight: 650;
}
.version-dialog article h3 {
  margin-top: 1.4em;
  padding-inline-start: 0.55em;
  border-inline-start: 3px solid var(--primary);
  font-size: 1.08em;
  font-weight: 650;
}
.version-dialog .version-table {
  max-width: 100%;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  border: 1px solid var(--border);
  border-radius: var(--radius);
}
.version-dialog .version-table:focus-visible {
  outline: 2px solid var(--ring);
  outline-offset: 2px;
}
.version-dialog table {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}
.version-dialog :is(th, td) {
  padding: 0.45em 0.6em;
  text-align: center;
  white-space: nowrap;
}
.version-dialog th {
  background-color: color-mix(in srgb, currentColor 7%, transparent);
  font-weight: 600;
}
.version-dialog td {
  border-top: 1px solid var(--border);
}
.version-dialog article ul {
  list-style: disc;
  padding-inline-start: 1.3em;
}
.version-dialog article li + li {
  margin-top: 0.5em;
}
.version-dialog article blockquote {
  padding: 0.8em 1em;
  background: color-mix(in srgb, currentColor 6%, transparent);
  border-radius: var(--radius);
}
@media (prefers-reduced-motion: reduce) {
  .version-dialog,
  .version-dialog *,
  body:has(.version-dialog) [data-reka-dialog-overlay] {
    animation: none;
    transition: none;
  }
}
</style>
