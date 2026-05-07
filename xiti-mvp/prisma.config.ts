import { config as loadEnv } from 'dotenv'
import { defineConfig } from 'prisma/config'

loadEnv({ path: '.env.local' })

export default defineConfig({
  schema: './prisma/schema.prisma',
  datasource: {
    url: process.env.DATABASE_URL!,
    // @ts-expect-error directUrl 在 Prisma 7.7 类型定义里缺失，运行时正常工作
    directUrl: process.env.DIRECT_URL!,
  },
})
