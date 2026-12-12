export interface StudentProfileState {
  id: number
  fullName: string
  idNumber: string
  section: string | null
  activeWarningsCount: number
}

export function useStudentProfile() {
  const profile = useState<StudentProfileState | null>('student-profile', () => null)

  function setStudentProfile(student: StudentProfileState) {
    profile.value = {
      id: student.id,
      fullName: student.fullName,
      idNumber: student.idNumber,
      section: student.section,
      activeWarningsCount: student.activeWarningsCount,
    }
  }

  return {
    profile,
    setStudentProfile,
  }
}
