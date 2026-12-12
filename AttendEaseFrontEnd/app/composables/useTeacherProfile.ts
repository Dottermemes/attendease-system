export interface TeacherProfileState {
  id: number
  fullName: string
  role: string
  activeWarningsCount: number
}

export function useTeacherProfile() {
  const profile = useState<TeacherProfileState | null>('teacher-profile', () => null)

  function setTeacherInfo(info: { id: number; fullName: string; role: string }) {
    profile.value = {
      id: info.id,
      fullName: info.fullName,
      role: info.role,
      activeWarningsCount: profile.value?.activeWarningsCount ?? 0,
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

  return {
    profile,
    setTeacherInfo,
    setActiveWarningsCount,
  }
}
