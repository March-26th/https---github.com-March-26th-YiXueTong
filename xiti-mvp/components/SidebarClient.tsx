'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { RoleSwitcher } from '@/components/RoleSwitcher'
import { Role, UserProfile } from '@prisma/client'

interface SidebarClientProps {
  profileName: string
  profiles: UserProfile[]
  activeRole: Role
  menus: Array<{ href: string; label: string }>
  logoutAction: () => Promise<void>
  children: React.ReactNode
}

export function SidebarClient({
  profileName,
  profiles,
  activeRole,
  menus,
  logoutAction,
  children,
}: SidebarClientProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const pathname = usePathname()

  const handleNavClick = (href: string) => {
    setSidebarOpen(false)
    if (href !== pathname) {
      window.location.href = href
    }
  }

  return (
    <div className="flex min-h-screen bg-gray-50">
      {sidebarOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/30 z-30"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } md:translate-x-0 fixed md:static inset-y-0 left-0 z-40 w-48 bg-white border-r border-gray-200 flex flex-col print:hidden transition-transform duration-200`}
      >
        <div className="px-4 py-5 border-b border-gray-200">
          <span className="font-bold text-blue-600 text-base">易学通</span>
        </div>

        <div className="px-3 py-3 border-b border-gray-200">
          <RoleSwitcher profiles={profiles} activeRole={activeRole} />
        </div>

        <nav className="flex-1 py-4 space-y-1 px-2">
          {menus.map(({ href, label }) => (
            <button
              key={href}
              onClick={() => handleNavClick(href)}
              className={`block w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                (href === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(href))
                  ? 'bg-blue-50 text-blue-700 font-medium'
                  : 'text-gray-700 hover:bg-blue-50 hover:text-blue-700'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="px-4 py-3 border-t border-gray-200">
          <p className="text-xs text-gray-500 mb-2 truncate">{profileName}</p>
          <form action={logoutAction}>
            <button
              type="submit"
              className="text-xs text-gray-500 hover:text-red-600 transition-colors"
            >
              退出登录
            </button>
          </form>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <div className="md:hidden flex items-center p-3 bg-white border-b border-gray-200 print:hidden">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-1 text-gray-600 hover:text-blue-600"
            aria-label="打开菜单"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 12h18M3 6h18M3 18h18" />
            </svg>
          </button>
          <span className="ml-3 font-bold text-blue-600">易学通</span>
        </div>

        <main className="flex-1 overflow-auto">{children}</main>
      </div>
    </div>
  )
}
