import { createClient } from '@/lib/supabase/server'
import { prisma } from '@/lib/prisma/client'
import { cookies } from 'next/headers'
import { UserProfile, Role } from '@prisma/client'
import { ROLE_PRIORITY } from './roles'

const ACTIVE_ROLE_COOKIE = 'active-role'

export async function getAuthUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user
}

export async function getAllProfiles(authUserId: string): Promise<UserProfile[]> {
  return prisma.userProfile.findMany({
    where: { authUserId },
    orderBy: [
      { role: 'asc' },
    ],
  })
}

export async function getActiveProfile(): Promise<UserProfile | null> {
  const user = await getAuthUser()
  if (!user) return null

  const cookieStore = await cookies()
  const activeRole = cookieStore.get(ACTIVE_ROLE_COOKIE)?.value as Role | undefined

  if (activeRole) {
    const profile = await prisma.userProfile.findUnique({
      where: { authUserId_role: { authUserId: user.id, role: activeRole } },
    })
    if (profile) return profile
  }

  const profiles = await getAllProfiles(user.id)
  if (profiles.length === 0) return null

  return profiles[0]
}

export async function getActiveProfileWithCheck(): Promise<{
  profile: UserProfile
  allProfiles: UserProfile[]
} | null> {
  const user = await getAuthUser()
  if (!user) return null

  const allProfiles = await getAllProfiles(user.id)
  if (allProfiles.length === 0) return null

  const cookieStore = await cookies()
  const activeRole = cookieStore.get(ACTIVE_ROLE_COOKIE)?.value as Role | undefined

  let profile: UserProfile | null = null
  if (activeRole) {
    profile = allProfiles.find((p) => p.role === activeRole) ?? null
  }
  if (!profile) {
    profile = allProfiles[0]
  }

  return { profile, allProfiles }
}

export function requireRole(profile: UserProfile, ...roles: Role[]): boolean {
  return roles.includes(profile.role)
}
