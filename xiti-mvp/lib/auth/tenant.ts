import { UserProfile } from '@prisma/client'
import { Prisma } from '@prisma/client'

export function getSchoolScope(profile: UserProfile) {
  if (profile.role === 'SUPER_ADMIN') return {}
  return { schoolId: profile.schoolId }
}

export function getQuestionScope(profile: UserProfile): Prisma.QuestionWhereInput {
  switch (profile.role) {
    case 'TEACHER':
      return {
        OR: [
          { questionBanks: { some: { scopeType: 'PUBLIC' } } },
          { questionBanks: { some: { scopeType: 'SCHOOL', scopeId: String(profile.schoolId) } } },
          { questionBanks: { some: { scopeType: 'PERSONAL', scopeId: profile.id } } },
        ],
      }
    case 'SCHOOL_ADMIN':
      return {
        OR: [
          { questionBanks: { some: { scopeType: 'PUBLIC' } } },
          { questionBanks: { some: { scopeType: 'SCHOOL', scopeId: String(profile.schoolId) } } },
        ],
      }
    case 'SUPER_ADMIN':
      return {}
    default:
      return { id: '__never__' }
  }
}

export function getPaperScope(profile: UserProfile): Prisma.PaperWhereInput {
  switch (profile.role) {
    case 'TEACHER':
      return { schoolId: profile.schoolId, creatorId: profile.id }
    case 'SCHOOL_ADMIN':
      return { schoolId: profile.schoolId }
    case 'SUPER_ADMIN':
      return {}
    default:
      return { id: '__never__' }
  }
}

export function getRecordScope(profile: UserProfile): Prisma.AnswerRecordWhereInput {
  switch (profile.role) {
    case 'TEACHER':
      return { schoolId: profile.schoolId }
    case 'STUDENT':
      return { studentId: profile.id }
    case 'SCHOOL_ADMIN':
      return { schoolId: profile.schoolId }
    case 'SUPER_ADMIN':
      return {}
    default:
      return { id: '__never__' }
  }
}
