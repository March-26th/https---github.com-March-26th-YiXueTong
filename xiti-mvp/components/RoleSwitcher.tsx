'use client'

import { useState } from 'react'
import { switchRole } from '@/app/actions/auth'
import { ROLE_LABELS } from '@/lib/auth/roles'
import { Role, UserProfile } from '@prisma/client'

export function RoleSwitcher({
  profiles,
  activeRole,
}: {
  profiles: UserProfile[]
  activeRole: Role
}) {
  const [open, setOpen] = useState(false)

  const activeProfile = profiles.find((p) => p.role === activeRole)

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-2 py-2 rounded-lg text-sm bg-gray-50 hover:bg-gray-100 transition-colors"
      >
        <span className="font-medium text-gray-700 truncate">
          {activeProfile?.name} ({ROLE_LABELS[activeRole]})
        </span>
        <svg
          className={`w-4 h-4 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-50">
          {profiles.map((p) => (
            <button
              key={p.role}
              onClick={() => {
                setOpen(false)
                switchRole(p.role)
              }}
              className={`w-full text-left px-3 py-2 text-sm hover:bg-blue-50 transition-colors ${
                p.role === activeRole
                  ? 'text-blue-700 bg-blue-50 font-medium'
                  : 'text-gray-700'
              }`}
            >
              {p.name} ({ROLE_LABELS[p.role]})
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
