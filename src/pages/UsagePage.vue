<script setup lang="ts">
import { computed, watch } from 'vue'
import { applySeo } from '../seo'
import { locale, localizedPath, t } from '../i18n'

/** 用法正文：标题与条目都来自语言字典，条目里允许少量 <strong> / <code> 标记 */
const sections = computed(() => [
  { title: t('usage.s1'), items: ['usage.s1a', 'usage.s1b', 'usage.s1c', 'usage.s1d'].map(key => t(key)) },
  { title: t('usage.s2'), items: ['usage.s2a', 'usage.s2b', 'usage.s2c'].map(key => t(key)) },
  { title: t('usage.s3'), items: ['usage.s3a', 'usage.s3b', 'usage.s3c', 'usage.s3d'].map(key => t(key)) },
  { title: t('usage.s4'), items: ['usage.s4a', 'usage.s4b', 'usage.s4c', 'usage.s4d'].map(key => t(key)) },
  { title: t('usage.s5'), items: ['usage.s5a', 'usage.s5b', 'usage.s5c'].map(key => t(key)) },
  { title: t('usage.s6'), items: ['usage.s6a', 'usage.s6b'].map(key => t(key)) },
])

watch(locale, () => {
  applySeo(t('seo.usage.title', { site: t('site.title') }), t('seo.usage.desc'))
}, { immediate: true })
</script>

<template>
  <div class="container">
    <section class="usage">
      <p class="eyebrow">
        Usage
      </p>
      <h1 class="heading-lg">
        {{ t('nav.usage') }}
      </h1>
      <p class="body-lg usage-lead">
        {{ t('usage.lead') }}
      </p>

      <div class="usage-list">
        <article v-for="section in sections" :key="section.title" class="usage-item">
          <h2 class="heading-md">
            {{ section.title }}
          </h2>
          <ul>
            <li v-for="item in section.items" :key="item" v-html="item" />
          </ul>
        </article>
      </div>

      <p class="usage-links">
        {{ t('usage.continue') }}<router-link :to="localizedPath('/collections/')">
          {{ t('collections.heading') }}
        </router-link> · <router-link :to="localizedPath('/')">
          {{ t('usage.backHome') }}
        </router-link>
      </p>
    </section>
  </div>
</template>
