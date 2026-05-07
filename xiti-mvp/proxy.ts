import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { Role } from '@prisma/client'

const ROLE_ROUTES: { pattern: RegExp; roles: Role[] }[] = [
  { pattern: /^\/dashboard\/questions/, roles: ['TEACHER'] },
  { pattern: /^\/dashboard\/compose/, roles: ['TEACHER'] },
  { pattern: /^\/dashboard\/grade/, roles: ['TEACHER'] },
  { pattern: /^\/dashboard\/my-grades/, roles: ['STUDENT'] },
  { pattern: /^\/dashboard\/wrong-book/, roles: ['STUDENT'] },
  { pattern: /^\/dashboard\/teachers/, roles: ['SCHOOL_ADMIN'] },
  { pattern: /^\/dashboard\/students/, roles: ['SCHOOL_ADMIN'] },
  { pattern: /^\/dashboard\/school-questions/, roles: ['SCHOOL_ADMIN'] },
  { pattern: /^\/dashboard\/schools/, roles: ['SUPER_ADMIN'] },
  { pattern: /^\/dashboard\/users/, roles: ['SUPER_ADMIN'] },
  { pattern: /^\/dashboard\/public-questions/, roles: ['SCHOOL_ADMIN', 'SUPER_ADMIN'] },
  { pattern: /^\/dashboard\/system/, roles: ['SUPER_ADMIN'] },
]

const SHARED_ROUTES: { pattern: RegExp; roles: Role[] }[] = [
  { pattern: /^\/dashboard\/papers/, roles: ['TEACHER'] },
  { pattern: /^\/dashboard\/records/, roles: ['TEACHER', 'SCHOOL_ADMIN'] },
]

export async function proxy(req: NextRequest) {
  let response = NextResponse.next({ request: req })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return req.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value))
          response = NextResponse.next({ request: req })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          )
        },
      },
    },
  )

  const { data: { user } } = await supabase.auth.getUser()

  const path = req.nextUrl.pathname
  const isPublicPath = path === '/login' || path.startsWith('/_next') || path.startsWith('/api/')

  if (!user && !isPublicPath) {
    return NextResponse.redirect(new URL('/login', req.nextUrl))
  }

  if (user && path === '/login') {
    return NextResponse.redirect(new URL('/dashboard', req.nextUrl))
  }

  if (user && path.startsWith('/dashboard')) {
    const activeRole = req.cookies.get('active-role')?.value as Role | undefined

    if (activeRole) {
      const allRoutes = [...ROLE_ROUTES, ...SHARED_ROUTES]
      for (const { pattern, roles } of allRoutes) {
        if (pattern.test(path) && !roles.includes(activeRole)) {
          return NextResponse.redirect(new URL('/dashboard', req.nextUrl))
        }
      }
    }
  }

  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
