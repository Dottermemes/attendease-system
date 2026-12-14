export interface StudentProfileState {
  id: number
  fullName: string
  idNumber: string
  section: string | null
  activeWarningsCount: number
  semester?: string | null
  academicYear?: string | null
}

export function useStudentProfile() {
  const profile = useState<StudentProfileState | null>('student-profile', () => null)

  function setStudentProfile(
    student: StudentProfileState,
    academicTerm?: { semester: string | null; academicYear: string | null },
  ) {
    profile.value = {
      id: student.id,
      fullName: student.fullName,
      idNumber: student.idNumber,
      section: student.section,
      activeWarningsCount: student.activeWarningsCount,
      semester: academicTerm?.semester ?? student.semester ?? profile.value?.semester ?? null,
      academicYear:
        academicTerm?.academicYear ??
        student.academicYear ??
        profile.value?.academicYear ??
        null,
    }
  }

  function clearStudentProfile() {
    profile.value = null
  }

  return {
    profile,
    setStudentProfile,
    clearStudentProfile,
  }
}
