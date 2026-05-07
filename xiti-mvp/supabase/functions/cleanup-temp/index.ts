import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const MAX_AGE_HOURS = 24

Deno.serve(async (_req: Request) => {
  const authHeader = _req.headers.get('Authorization')
  if (authHeader !== `Bearer ${Deno.env.get('CRON_SECRET')}`) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  const cutoff = new Date(Date.now() - MAX_AGE_HOURS * 60 * 60 * 1000).toISOString()

  const { data: objects, error: listError } = await supabase.storage
    .from('answer-sheets')
    .list('temp', {
      limit: 1000,
      sortBy: { column: 'created_at', order: 'asc' },
    })

  if (listError) {
    console.error('[cleanup-temp] 列出文件失败:', listError.message)
    return new Response(JSON.stringify({ error: listError.message }), { status: 500 })
  }

  if (!objects || objects.length === 0) {
    return new Response(JSON.stringify({ deleted: 0, message: '无需清理' }))
  }

  const toDelete = objects
    .filter((obj) => {
      const createdAt = obj.created_at
      return createdAt && createdAt < cutoff
    })
    .map((obj) => `temp/${obj.name}`)

  if (toDelete.length === 0) {
    return new Response(JSON.stringify({ deleted: 0, message: '无需清理' }))
  }

  const { error: removeError } = await supabase.storage
    .from('answer-sheets')
    .remove(toDelete)

  if (removeError) {
    console.error('[cleanup-temp] 删除文件失败:', removeError.message)
    return new Response(JSON.stringify({ error: removeError.message }), { status: 500 })
  }

  console.log(`[cleanup-temp] 已清理 ${toDelete.length} 个过期临时文件`)
  return new Response(JSON.stringify({ deleted: toDelete.length, files: toDelete }))
})
