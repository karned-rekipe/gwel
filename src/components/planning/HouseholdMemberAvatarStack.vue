<script setup lang="ts">
import { computed } from 'vue'
import { initialsFor, textColorFor } from '@/components/planning/memberDisplay'
import type { HouseholdMember } from '@/types/householdMember'

const props = withDefaults(defineProps<{
  members: HouseholdMember[]
  ringed?: boolean
  size?: 'sm' | 'md'
}>(), {
  ringed: false,
  size: 'sm',
})

const accessibleLabel = computed(() => props.members.map((member) => member.name).join(', '))

const avatarStyle = (member: HouseholdMember): Record<string, string | undefined> => ({
  backgroundColor: props.ringed ? undefined : member.color,
  borderColor: props.ringed ? member.color : undefined,
  color: props.ringed ? member.color : textColorFor(member.color),
})
</script>

<template>
  <span
    v-if="members.length"
    class="member-avatar-stack"
    :class="[
      `member-avatar-stack--${size}`,
      { 'member-avatar-stack--ringed': ringed },
    ]"
    role="img"
    :aria-label="accessibleLabel"
  >
    <span
      v-for="member in members"
      :key="member.uuid"
      class="member-avatar-stack__avatar"
      :style="avatarStyle(member)"
      :title="member.name"
    >
      <img v-if="member.avatar_data" :src="member.avatar_data" alt="" />
      <span v-else>{{ initialsFor(member.name) }}</span>
    </span>
  </span>
</template>

<style scoped>
.member-avatar-stack {
  --member-avatar-size: 18px;

  display: inline-flex;
  align-items: center;
  min-width: 0;
  padding-left: 6px;
}

.member-avatar-stack--md {
  --member-avatar-size: 30px;
}

.member-avatar-stack__avatar {
  width: var(--member-avatar-size);
  height: var(--member-avatar-size);
  overflow: hidden;
  display: inline-grid;
  place-items: center;
  margin-left: -6px;
  border: 1px solid var(--color-surface);
  border-radius: var(--radius-full);
  flex-shrink: 0;
  font-size: 0.56rem;
  font-weight: 800;
  line-height: 1;
}

.member-avatar-stack--md .member-avatar-stack__avatar {
  font-size: 0.68rem;
}

.member-avatar-stack--ringed .member-avatar-stack__avatar {
  border-width: 2px;
  background: color-mix(in srgb, currentColor 9%, var(--color-surface));
  box-shadow: 0 0 0 2px var(--color-surface);
}

.member-avatar-stack--ringed .member-avatar-stack__avatar img {
  border-radius: inherit;
}

.member-avatar-stack__avatar img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}

</style>
