'use client'

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="p-8 text-center">
      <p className="text-red-500 mb-4">加载失败：{error.message || '未知错误'}</p>
      <button
        onClick={reset}
        className="text-blue-600 hover:underline text-sm"
      >
        重试
      </button>
    </div>
  )
}
