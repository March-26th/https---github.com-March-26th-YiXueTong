-- 启用 pg_cron 扩展（如未启用）
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- 取消已有的同名定时任务（幂等，可重复执行）
SELECT cron.unschedule('cleanup-answer-sheets-temp') WHERE true;

-- 每天凌晨 3 点 (UTC) 触发 Edge Function 清理 answer-sheets/temp 下超过 24 小时的文件
-- 需要在 Supabase Dashboard 设置 CRON_SECRET 环境变量
SELECT cron.schedule(
  'cleanup-answer-sheets-temp',
  '0 3 * * *',
  $$
  SELECT net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/cleanup-temp',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || current_setting('app.settings.cron_secret', true)
    ),
    body := '{}'::jsonb
  );
  $$
);

-- 注意事项：
-- 1. 将 <PROJECT_REF> 替换为实际的 Supabase 项目 ID
-- 2. 在 Supabase Dashboard -> Edge Functions -> Settings 中设置 CRON_SECRET 环境变量
-- 3. 或者在 SQL 中设置: ALTER DATABASE postgres SET app.settings.cron_secret TO 'your-secret';
-- 4. 此迁移脚本需要在 Supabase SQL Editor 中手动执行，或通过 supabase db push 部署
