'use client'

import { useEffect, useState } from 'react'
import RecordDetail from '@/components/RecordDetail'

export default function MyGradeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const [recordId, setRecordId] = useState<string>('')

  useEffect(() => {
    params.then((p) => setRecordId(p.id))
  }, [params])

  if (!recordId) {
    return (
      <div className="p-6 flex justify-center items-center min-h-[300px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    )
  }

  return <RecordDetail recordId={recordId} backHref="/dashboard/my-grades" />
}
