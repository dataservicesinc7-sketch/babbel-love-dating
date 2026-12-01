import { useEffect, useState, useRef } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { compressImage } from '../lib/image'

function Chat() {
  const { matchId } = useParams()
  const navigate = useNavigate()
  const [messages, setMessages] = useState([])
  const [newMsg, setNewMsg] = useState('')
  const [me, setMe] = useState(null)
  const [other, setOther] = useState(null)
  const [loading, setLoading] = useState(true)
  const [blocked, setBlocked] = useState(false)
  const [iAmBlocker, setIAmBlocker] = useState(false)
  const [blockMessage, setBlockMessage] = useState('')
  const [uploading, setUploading] = useState(false)
  const [recording, setRecording] = useState(false)
  const [mediaRecorder, setMediaRecorder] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  // NEW: bulk selection
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [bulkDeleting, setBulkDeleting] = useState(false)
  const bottomRef = useRef(null)
  const fileInputRef = useRef(null)

  const markAsRead = async (userId) => {
    if (!userId || !matchId) return
    await supabase
      .from('messages')
      .update({ is_read: true })
      .eq('match_id', matchId)
      .neq('sender_id', userId)
      .eq('is_read', false)
  }

  const groupMessagesByDate = (msgs) => {
    const groups = []
    let currentDate = null
    let currentGroup = null

    msgs.forEach((m) => {
      const d = new Date(m.created_at)
      const dateKey = d.toDateString()
      let label = dateKey
      const today = new Date().toDateString()
      const yesterday = new Date(Date.now() - 86400000).toDateString()
      if (dateKey === today) label = 'Today'
      else if (dateKey === yesterday) label = 'Yesterday'
      else {
        label = d.toLocaleDateString(undefined, {
          weekday: 'short', year: 'numeric', month: 'short', day: 'numeric'
        })
      }

      if (dateKey !== currentDate) {
        currentDate = dateKey
        currentGroup = { label, messages: [] }
        groups.push(currentGroup)
      }
      currentGroup.messages.push(m)
    })
    return groups
  }

  // Delete any single message in this match
  const deleteMessage = async (messageId) => {
    if (!window.confirm('Delete this message permanently? Both of you will no longer see it.')) return
    setDeletingId(messageId)
    const { error } = await supabase
      .from('messages')
      .delete()
      .eq('id', messageId)
      .eq('match_id', matchId)
    if (!error) {
      setMessages(prev => prev.filter(m => m.id !== messageId))
      setSelectedIds(prev => {
        const next = new Set(prev)
        next.delete(messageId)
        return next
      })
    } else {
      alert('Could not delete: ' + error.message)
    }
    setDeletingId(null)
  }

  // NEW: Clear entire conversation
  const clearEntireChat = async () => {
    if (!window.confirm('Clear the ENTIRE conversation? Every message will be permanently deleted for both of you. This cannot be undone.')) return
    if (!window.confirm('Final confirmation – delete all messages in this chat?')) return
    setBulkDeleting(true)
    const { error } = await supabase
      .from('messages')
      .delete()
      .eq('match_id', matchId)
    if (!error) {
      setMessages([])
      setSelectedIds(new Set())
      setSelectionMode(false)
      alert('Conversation cleared.')
    } else {
      alert('Could not clear chat: ' + error.message)
    }
    setBulkDeleting(false)
  }

  // NEW: Bulk delete selected messages
  const bulkDeleteSelected = async () => {
    if (selectedIds.size === 0) return
    if (!window.confirm(`Permanently delete ${selectedIds.size} selected message(s)? Both of you will no longer see them.`)) return
    setBulkDeleting(true)
    const ids = Array.from(selectedIds)
    const { error } = await supabase
      .from('messages')
      .delete()
      .in('id', ids)
      .eq('match_id', matchId)
    if (!error) {
      setMessages(prev => prev.filter(m => !selectedIds.has(m.id)))
      setSelectedIds(new Set())
      setSelectionMode(false)
    } else {
      alert('Could not delete: ' + error.message)
    }
    setBulkDeleting(false)
  }

  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const selectAllVisible = () => {
    setSelectedIds(new Set(messages.map(m => m.id)))
  }

  const clearSelection = () => {
    setSelectedIds(new Set())
    setSelectionMode(false)
  }

  // ========== IMPROVED VIDEO CALL (more reliable free method) ==========
  const startVideoCall = async () => {
    if (!me || !other || blocked) return

    // Unique private room based on matchId
    const roomName = `BabbelLove-${matchId}`.replace(/[^a-zA-Z0-9-_]/g, '')
    const roomUrl = `https://meet.jit.si/${roomName}`

    // Open the reliable free Jitsi room in a new tab
    window.open(roomUrl, '_blank', 'noopener,noreferrer')

    // Also send an invite message into the chat so the other person can join easily
    const inviteText = `📹 Video call started! Join me here: ${roomUrl}`
    await supabase.from('messages').insert({
      match_id: matchId,
      sender_id: me.id,
      content: inviteText,
      message_type: 'text',
      is_read: false
    })
  }

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        navigate('/login')
        return
      }
      setMe(user)

      const { data: match } = await supabase
        .from('matches')
        .select('*')
        .eq('id', matchId)
        .maybeSingle()

      if (!match) {
        setLoading(false)
        return
      }

      const otherId = match.profile_a === user.id ? match.profile_b : match.profile_a

      // Bidirectional block check
      const { data: blockCheck } = await supabase
        .from('blocks')
        .select('*')
        .or(`and(blocker_id.eq.${user.id},blocked_id.eq.${otherId}),and(blocker_id.eq.${otherId},blocked_id.eq.${user.id})`)

      if (blockCheck && blockCheck.length > 0) {
        const amIBlocker = blockCheck.some(b => b.blocker_id === user.id)
        setBlocked(true)
        setIAmBlocker(amIBlocker)
        setBlockMessage(
          amIBlocker
            ? 'You blocked this person. Unblock them to chat again.'
            : 'You have been blocked by this person. You cannot send messages.'
        )
      }

      const { data: otherProfile } = await supabase
        .from('profiles')
        .select('id, display_name, city, date_of_birth, gender')
        .eq('id', otherId)
        .maybeSingle()

      let photoUrl = null
      const { data: photoRows } = await supabase
        .from('photos')
        .select('storage_path')
        .eq('profile_id', otherId)
        .order('sort_order')
        .limit(1)

      if (photoRows?.[0]) {
        photoUrl = supabase.storage
          .from('profile-photos')
          .getPublicUrl(photoRows[0].storage_path).data.publicUrl
      }

      setOther({
        id: otherId,
        display_name: otherProfile?.display_name || 'Someone',
        city: otherProfile?.city || '',
        gender: otherProfile?.gender || '',
        photoUrl
      })

      // Only show messages from last 30 days
      const thirtyDaysAgo = new Date()
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

      const { data } = await supabase
        .from('messages')
        .select('*')
        .eq('match_id', matchId)
        .gte('created_at', thirtyDaysAgo.toISOString())
        .order('created_at')

      setMessages(data || [])
      setLoading(false)
      await markAsRead(user.id)
    }
    init()

    const channel = supabase
      .channel(`chat-${matchId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `match_id=eq.${matchId}`
      }, (payload) => {
        const msgDate = new Date(payload.new.created_at)
        const thirtyDaysAgo = new Date()
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
        if (msgDate >= thirtyDaysAgo) {
          setMessages(prev => [...prev, payload.new])
        }
        if (payload.new.sender_id !== me?.id) {
          markAsRead(me?.id)
        }
      })
      .on('postgres_changes', {
        event: 'DELETE',
        schema: 'public',
        table: 'messages',
        filter: `match_id=eq.${matchId}`
      }, (payload) => {
        setMessages(prev => prev.filter(m => m.id !== payload.old?.id))
      })
      .subscribe()

    return () => supabase.removeChannel(channel)
  }, [matchId, navigate])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const sendText = async (e) => {
    e.preventDefault()
    if (!newMsg.trim() || !me || blocked) return
    const content = newMsg.trim()
    setNewMsg('')
    await supabase.from('messages').insert({
      match_id: matchId,
      sender_id: me.id,
      content,
      message_type: 'text',
      is_read: false
    })
  }

  const uploadAndSendMedia = async (file, type, fileName) => {
    if (!me || blocked || !file) return
    setUploading(true)
    try {
      let finalFile = file
      if (type === 'image') {
        finalFile = await compressImage(file, 800, 0.7)
      }

      if (finalFile.size > 4 * 1024 * 1024) {
        alert('File too large (max ~4 MB). Please choose a smaller file.')
        setUploading(false)
        return
      }

      const ext = finalFile.name.split('.').pop() || (type === 'audio' ? 'webm' : 'bin')
      const path = `${matchId}/${me.id}/${Date.now()}.${ext}`

      const { error: upError } = await supabase.storage
        .from('chat-media')
        .upload(path, finalFile, { contentType: finalFile.type })

      if (upError) throw upError

      await supabase.from('messages').insert({
        match_id: matchId,
        sender_id: me.id,
        content: type === 'image' ? '📷 Photo' : type === 'audio' ? '🎤 Voice note' : `📎 ${fileName || 'File'}`,
        message_type: type,
        media_path: path,
        file_name: fileName || finalFile.name,
        mime_type: finalFile.type,
        is_read: false
      })
    } catch (err) {
      alert('Upload failed: ' + err.message)
    }
    setUploading(false)
  }

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    let type = 'file'
    if (file.type.startsWith('image/')) type = 'image'
    else if (file.type.startsWith('audio/')) type = 'audio'

    uploadAndSendMedia(file, type, file.name)
    e.target.value = ''
  }

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      const chunks = []

      recorder.ondataavailable = (e) => chunks.push(e.data)
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'audio/webm' })
        const file = new File([blob], `voice-${Date.now()}.webm`, { type: 'audio/webm' })
        uploadAndSendMedia(file, 'audio', 'Voice note')
        stream.getTracks().forEach(t => t.stop())
      }

      recorder.start()
      setMediaRecorder(recorder)
      setRecording(true)
    } catch (err) {
      alert('Microphone access denied or not available.')
    }
  }

  const stopRecording = () => {
    if (mediaRecorder && recording) {
      mediaRecorder.stop()
      setRecording(false)
      setMediaRecorder(null)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-navy text-white flex items-center justify-center">
        Loading chat...
      </div>
    )
  }

  if (!other) {
    return (
      <div className="min-h-screen bg-navy text-white flex flex-col items-center justify-center gap-4">
        <p>Chat not found.</p>
        <Link to="/matches" className="text-coral">Back to Matches</Link>
      </div>
    )
  }

  const grouped = groupMessagesByDate(messages)

  return (
    <div className="min-h-screen bg-navy text-white flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-navy-light border-b border-navy-light px-4 py-3 flex items-center gap-3">
        <Link to="/matches" className="text-2xl">←</Link>
        {other.photoUrl ? (
          <img src={other.photoUrl} alt="" className="w-10 h-10 rounded-full object-cover" />
        ) : (
          <div className="w-10 h-10 rounded-full bg-coral flex items-center justify-center text-lg font-bold">
            {other.display_name?.[0] || '?'}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="font-semibold truncate">{other.display_name}</div>
          <div className="text-xs text-gray-400 truncate">{other.city || 'Somewhere'}</div>
        </div>

        {/* Video call button */}
        {!blocked && (
          <button
            onClick={startVideoCall}
            className="bg-coral hover:bg-coral-dark text-white px-3 py-1.5 rounded-full text-sm font-medium"
            title="Start free video call"
          >
            📹 Video
          </button>
        )}
      </header>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
        {blocked && (
          <div className="bg-red-900/40 border border-red-700 text-red-200 rounded-xl p-4 text-center text-sm">
            {blockMessage}
          </div>
        )}

        {grouped.map((group, gi) => (
          <div key={gi}>
            <div className="text-center text-xs text-gray-500 my-4">{group.label}</div>
            {group.messages.map((m) => {
              const isMe = m.sender_id === me?.id
              return (
                <div
                  key={m.id}
                  className={`flex ${isMe ? 'justify-end' : 'justify-start'} mb-2 group`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-2 relative ${
                      isMe ? 'bg-coral text-white' : 'bg-navy-light text-gray-100'
                    }`}
                  >
                    {selectionMode && (
                      <input
                        type="checkbox"
                        checked={selectedIds.has(m.id)}
                        onChange={() => toggleSelect(m.id)}
                        className="absolute -left-6 top-2"
                      />
                    )}
                    {m.message_type === 'image' && m.media_path ? (
                      <img
                        src={supabase.storage.from('chat-media').getPublicUrl(m.media_path).data.publicUrl}
                        alt="Photo"
                        className="rounded-lg max-w-full max-h-64 object-cover"
                      />
                    ) : m.message_type === 'audio' && m.media_path ? (
                      <audio
                        controls
                        src={supabase.storage.from('chat-media').getPublicUrl(m.media_path).data.publicUrl}
                        className="max-w-full"
                      />
                    ) : (
                      <p className="whitespace-pre-wrap break-words">{m.content}</p>
                    )}
                    <div className="text-[10px] opacity-70 mt-1 text-right">
                      {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Selection toolbar */}
      {selectionMode && (
        <div className="bg-navy-light border-t border-navy-light px-4 py-2 flex gap-2 text-sm">
          <button onClick={selectAllVisible} className="text-coral">Select all</button>
          <button onClick={clearSelection} className="text-gray-400">Cancel</button>
          <button
            onClick={bulkDeleteSelected}
            disabled={selectedIds.size === 0 || bulkDeleting}
            className="ml-auto text-red-400"
          >
            Delete selected ({selectedIds.size})
          </button>
        </div>
      )}

      {/* Input area */}
      {!blocked && (
        <div className="border-t border-navy-light p-3 bg-navy">
          <form onSubmit={sendText} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectionMode(!selectionMode)}
              className="text-gray-400 text-sm px-2"
            >
              {selectionMode ? '✕' : '☑'}
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-xl"
              disabled={uploading}
            >
              📎
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,audio/*"
              className="hidden"
              onChange={handleFileSelect}
            />

            <button
              type="button"
              onClick={recording ? stopRecording : startRecording}
              className={`text-xl ${recording ? 'text-red-400 animate-pulse' : ''}`}
            >
              {recording ? '⏹' : '🎤'}
            </button>

            <input
              type="text"
              value={newMsg}
              onChange={(e) => setNewMsg(e.target.value)}
              placeholder="Type a message..."
              className="flex-1 bg-navy-light rounded-full px-4 py-2 text-sm outline-none"
              disabled={uploading}
            />

            <button
              type="submit"
              disabled={!newMsg.trim() || uploading}
              className="bg-coral hover:bg-coral-dark disabled:opacity-50 text-white rounded-full w-10 h-10 flex items-center justify-center"
            >
              ➤
            </button>
          </form>

          <div className="flex justify-between mt-2 text-xs text-gray-500 px-1">
            <button onClick={clearEntireChat} className="hover:text-red-400">
              Clear entire chat
            </button>
            {uploading && <span>Uploading...</span>}
          </div>
        </div>
      )}
    </div>
  )
}

export default Chat
