export interface TeacherProfileState {
  id: number
  fullName: string
  role: string
  activeWarningsCount: number
  semester?: string | null
  academicYear?: string | null
  sections?: string[]
}

export function useTeacherProfile() {
  const profile = useState<TeacherProfileState | null>('teacher-profile', () => null)

  function setTeacherInfo(
    info: { id: number; fullName: string; role: string },
    extra?: {
      semester?: string | null
      academicYear?: string | null
      sections?: string[]
    },
  ) {
    profile.value = {
      id: info.id,
      fullName: info.fullName,
      role: info.role,
      activeWarningsCount: profile.value?.activeWarningsCount ?? 0,
      semester: extra?.semester ?? profile.value?.semester ?? null,
      academicYear: extra?.academicYear ?? profile.value?.academicYear ?? null,
      sections: extra?.sections ?? profile.value?.sections ?? [],
    }
  }

  function setActiveWarningsCount(count: number) {
    if (profile.value) {
      profile.value = {
        ...profile.value,
        activeWarningsCount: count,
      }
    } else {
      profile.value = {
        id: 0,
        fullName: 'Faculty',
        role: 'faculty',
        activeWarningsCount: count,
      }
    }
  }

  function clearTeacherProfile() {
    profile.value = null
  }

  return {
    profile,
    setTeacherInfo,
    setActiveWarningsCount,
    clearTeacherProfile,
  }
}
