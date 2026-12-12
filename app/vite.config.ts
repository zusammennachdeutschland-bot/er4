import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'

// رقم النسخة الحقيقي: من android/app/build.gradle، عشان «النسخة» في الإعدادات و«افحص التحديث»
// يقرأوا نفس رقم الـAPK بدل «dev» لو البناء اتعمل من غير متغير بيئة.
const gradle = readFileSync(new URL('./android/app/build.gradle', import.meta.url), 'utf8')
const vm = /versionName\s+guestBuild\s*\?\s*"([^"]+)"\s*:\s*"([^"]+)"/.exec(gradle)
const APP_VERSION = (process.env.VITE_BUILD_ID || (vm ? vm[2] : '') || 'dev').trim()
import { i18nCheckPlugin } from './scripts/i18n-check.mjs'

import { mespeakLatin1 } from './scripts/mespeak-latin1.mjs'

// https://vite.dev/config/
export default defineConfig({
  define: { __ER4_VERSION__: JSON.stringify(APP_VERSION) },
  // فحص القاموس بيتشغل قبل كل بناء: أي نص عربي من غير ترجمة بيوقف البناء.
  plugins: [mespeakLatin1, react(), i18nCheckPlugin()],
})
