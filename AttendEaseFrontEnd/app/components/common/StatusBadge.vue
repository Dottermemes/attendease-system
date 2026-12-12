
<script setup lang="ts">
type AttendanceStatus =
  | 'Present'
  | 'Absent'
  | 'Late'
  | 'Excused'
  | 'No Class'
  | 'Not Recorded'

defineProps<{
  status: AttendanceStatus
}>()
</script>

<template>
  <span
    class="status-badge"
    :class="{
      'status-present': status === 'Present',
      'status-absent': status === 'Absent',
      'status-late': status === 'Late',
      'status-excused': status === 'Excused',
      'status-no-class': status === 'No Class',
      'status-not-recorded': status === 'Not Recorded'
    }"
  >
    {{ status }}
  </span>
</template>


<style scoped>
.status-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px 10px;
  border: 1px solid transparent;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.status-present {
  background: #DCFCE7;
  color: #14532D;
}

.status-absent {
  background: #FEE2E2;
  color: #B42318;
}

.status-late {
  background: #FEF3C7;
  color: #A16207;
}

.status-excused {
  background: #DBEAFE;
  color: #1D4ED8;
}

.status-no-class {
  background: #F1F5F9;
  color: #475569;
}

.status-not-recorded {
  background: #FFFFFF;
  color: #64748B;
  border-color: #CBD5E1;
}
</style>
