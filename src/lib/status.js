/**
 * Force seed profiles to always appear Online.
 * Real users use their last_seen timestamp.
 */
export function formatLastSeen(lastSeen, isSeed = false) {
  if (isSeed === true) return 'Online now'

  if (!lastSeen) return 'Offline'

  const diffMs = Date.now() - new Date(lastSeen).getTime()
  const minutes = Math.floor(diffMs / 60000)

  if (minutes < 3) return 'Online now'
  if (minutes < 60) return `Last seen ${minutes} min ago`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `Last seen ${hours} hour${hours > 1 ? 's' : ''} ago`

  const days = Math.floor(hours / 24)
  if (days === 1) return 'Last seen yesterday'
  if (days < 7) return `Last seen ${days} days ago`
  return 'Last seen a while ago'
}

export function getStatusInfo(lastSeen, isSeed = false) {
  if (isSeed === true) {
    return { text: 'Online now', isOnline: true }
  }

  if (!lastSeen) {
    return { text: 'Offline', isOnline: false }
  }

  const diffMs = Date.now() - new Date(lastSeen).getTime()
  const minutes = Math.floor(diffMs / 60000)

  if (minutes < 3) {
    return { text: 'Online now', isOnline: true }
  }

  return {
    text: formatLastSeen(lastSeen, false),
    isOnline: false
  }
}

export function formatStatusForProfile(profile, adminLastSeen) {
  if (profile?.is_seed === true) {
    return 'Online now'
  }
  return formatLastSeen(profile?.last_seen)
}
