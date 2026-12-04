import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { formatLocation } from '../lib/locations'

const slides = [
  {
    url: 'https://images.unsplash.com/photo-1529333166437-7750a6dd5a70?auto=format&fit=crop&w=1400&q=80',
    caption: 'Real connections for every age and culture'
  },
  {
    // Fixed second slide – Black African people, reliable image
    url: 'https://images.unsplash.com/photo-1522529599102-193c0d76b5b6?auto=format&fit=crop&w=1400&q=80',
    caption: 'Happy people finding love across the world'
  },
  {
    // Black African woman
    url: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=1400&q=80',
    caption: 'Beautiful smiles from every background'
  },
  {
    url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=1400&q=80',
    caption: 'Women and men who value honesty'
  },
  {
    url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=1400&q=80',
    caption: 'Genuine people looking for real conversations'
  },
  {
    // FIXED last slide – reliable Black African couple image
    url: 'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?auto=format&fit=crop&w=1400&q=80',
    caption: 'Love has no age, colour or border'
  }
]

function ageFromDob(dob) {
  if (!dob) return null
  return Math.floor((Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
}

function Home() {
  const [current, setCurrent] = useState(0)
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(true)
  const [showShareModal, setShowShareModal] = useState(false)

  // NEW: seed profiles for public home page
  const [seedProfiles, setSeedProfiles] = useState([])
  const [loadingSeeds, setLoadingSeeds] = useState(true)

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrent((prev) => (prev + 1) % slides.length)
    }, 5000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    const checkUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
      setChecking(false)
    }
    checkUser()

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
    })
    return () => subscription.unsubscribe()
  }, [])

  // NEW: Load seed profiles for the public home page (only seeds, limited fields)
  // UPDATED: also load photos from the photos table (same logic as Discover)
  useEffect(() => {
    const loadSeeds = async () => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, display_name, date_of_birth, city, country, relationship_goal, bio, gender, avatar_url, is_seed')
          .eq('is_seed', true)
          .not('display_name', 'is', null)
          .order('display_name')
          .limit(12)

        if (error) {
          console.log('Seed profiles load note:', error.message)
          setSeedProfiles([])
          setLoadingSeeds(false)
          return
        }

        const seeds = data || []
        const ids = seeds.map(p => p.id)

        // Load photos from photos table (prefer these over avatar_url)
        let photoMap = {}
        if (ids.length > 0) {
          const { data: allPhotos } = await supabase
            .from('photos')
            .select('profile_id, storage_path, sort_order')
            .in('profile_id', ids)
            .order('sort_order')

          for (const ph of allPhotos || []) {
            if (!photoMap[ph.profile_id]) {
              photoMap[ph.profile_id] = supabase.storage
                .from('profile-photos')
                .getPublicUrl(ph.storage_path).data.publicUrl
            }
          }
        }

        // Attach photo: prefer photos table, fall back to avatar_url
        const withPhotos = seeds.map(p => ({
          ...p,
          photo: photoMap[p.id] || p.avatar_url || null
        }))

        setSeedProfiles(withPhotos)
      } catch (err) {
        console.log('Seed profiles error:', err)
        setSeedProfiles([])
      } finally {
        setLoadingSeeds(false)
      }
    }

    loadSeeds()
  }, [])

  const nextSlide = () => setCurrent((prev) => (prev + 1) % slides.length)
  const prevSlide = () => setCurrent((prev) => (prev - 1 + slides.length) % slides.length)

  const shareUrl = 'https://babbel-love-dating.pages.dev'
  const shareText = 'Join me on Babbel Love Dating – a safe dating community for every age, culture and love story!'

  const handleNativeShare = () => {
    if (navigator.share) {
      navigator.share({
        title: 'Babbel Love Dating',
        text: shareText,
        url: shareUrl
      }).catch(() => {})
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(shareText + ' ' + shareUrl)}`, '_blank')
    }
  }

  const handleWhatsApp = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText + ' ' + shareUrl)}`, '_blank')
  }

  const handleFacebook = () => {
    window.open(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`,
      '_blank',
      'width=600,height=400'
    )
  }

  const handleTwitter = () => {
    window.open(
      `https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`,
      '_blank',
      'width=600,height=400'
    )
  }

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareUrl).then(() => {
      alert('Link copied to clipboard!')
    }).catch(() => {
      const input = document.createElement('input')
      input.value = shareUrl
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
      alert('Link copied!')
    })
  }

  const openShareModal = () => setShowShareModal(true)
  const closeShareModal = () => setShowShareModal(false)

  const handleCopyShareText = () => {
    const fullText = shareText + ' ' + shareUrl
    navigator.clipboard.writeText(fullText).then(() => {
      alert('Message copied to clipboard!')
    }).catch(() => {
      const input = document.createElement('input')
      input.value = fullText
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
      alert('Message copied!')
    })
  }

  return (
    <div className="min-h-screen bg-navy text-white flex flex-col">
      {/* FRIENDLY NAVIGATION */}
      <header className="sticky top-0 z-50 bg-navy/95 backdrop-blur border-b border-navy-light">
        <div className="max-w-6xl mx-auto px-4 py-4 flex justify-between items-center">
          <Link to="/" className="text-2xl md:text-3xl font-bold">
            <span className="text-coral">Babbel</span> Love Dating
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            <a href="#how-it-works" className="hover:text-coral transition">How it works</a>
            <a href="#why-us" className="hover:text-coral transition">Why us</a>
            <Link to="/safety" className="hover:text-coral transition">Safety</Link>
            <Link to="/faq" className="hover:text-coral transition">FAQ</Link>

            {checking ? null : user ? (
              <Link to="/dashboard" className="bg-coral hover:bg-coral-dark px-5 py-2 rounded-full transition">
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="hover:text-coral transition">Log in</Link>
                <Link to="/signup" className="bg-coral hover:bg-coral-dark px-5 py-2 rounded-full transition">
                  Sign up free
                </Link>
              </>
            )}
          </nav>

          <div className="flex md:hidden gap-2">
            {checking ? null : user ? (
              <Link to="/dashboard" className="bg-coral px-4 py-1.5 rounded-full text-sm">
                Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="px-3 py-1.5 text-sm">Log in</Link>
                <Link to="/signup" className="bg-coral px-4 py-1.5 rounded-full text-sm">Sign up</Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* HERO SLIDER */}
      <section className="relative w-full h-[70vh] md:h-[80vh] overflow-hidden">
        {slides.map((slide, index) => (
          <div
            key={index}
            className={`absolute inset-0 transition-opacity duration-1000 ${index === current ? 'opacity-100' : 'opacity-0'}`}
          >
            <img src={slide.url} alt={slide.caption} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-navy via-navy/60 to-transparent" />
          </div>
        ))}

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4 z-10">
          <h1 className="text-4xl md:text-6xl font-bold mb-4 drop-shadow-lg">
            Where real conversations begin
          </h1>
          <p className="text-lg md:text-2xl text-gray-200 max-w-2xl mb-8">
            A safe, welcoming dating community for every age, culture and love story.
          </p>
          <div className="flex flex-col sm:flex-row gap-4">
            {user ? (
              <Link to="/dashboard" className="bg-coral hover:bg-coral-dark text-white font-semibold py-3 px-10 rounded-full text-lg transition shadow-lg">
                Go to your Dashboard
              </Link>
            ) : (
              <Link to="/signup" className="bg-coral hover:bg-coral-dark text-white font-semibold py-3 px-10 rounded-full text-lg transition shadow-lg">
                Join free today
              </Link>
            )}
            <a href="#how-it-works" className="border-2 border-white hover:bg-white hover:text-navy font-semibold py-3 px-10 rounded-full text-lg transition">
              See how it works
            </a>
          </div>
        </div>

        <button onClick={prevSlide} className="absolute left-4 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/60 text-white p-3 rounded-full z-20 text-2xl">‹</button>
        <button onClick={nextSlide} className="absolute right-4 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/60 text-white p-3 rounded-full z-20 text-2xl">›</button>

        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-2 z-20">
          {slides.map((_, i) => (
            <button key={i} onClick={() => setCurrent(i)} className={`w-3 h-3 rounded-full ${i === current ? 'bg-coral' : 'bg-white/50'}`} />
          ))}
        </div>
      </section>

      {/* ========== NEW SECTION: Public seed profiles (only addition) ========== */}
      {!loadingSeeds && seedProfiles.length > 0 && (
        <section className="py-16 md:py-20 px-4 bg-navy">
          <div className="max-w-6xl mx-auto">
            <div className="text-center mb-10">
              <h2 className="text-3xl md:text-4xl font-bold mb-3">
                People currently online
              </h2>
              <p className="text-gray-300 text-lg max-w-2xl mx-auto">
                Members online right now looking for genuine connection. Sign up free to like, match and chat.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {seedProfiles.map((p) => {
                const age = ageFromDob(p.date_of_birth)
                // UPDATED: use the photo we attached (photos table or avatar_url)
                const photo = p.photo || null
                const location = formatLocation(p.city, p.country)
                const goal = p.relationship_goal ? p.relationship_goal.replace(/-/g, ' ') : null

                return (
                  <article
                    key={p.id}
                    className="bg-navy-light rounded-2xl overflow-hidden shadow-lg border border-navy-light/50 hover:border-coral/40 transition"
                  >
                    <div className="relative">
                      {photo ? (
                        <img
                          src={photo}
                          alt={p.display_name}
                          className="w-full h-56 object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-56 bg-navy flex items-center justify-center text-gray-500">
                          No photo
                        </div>
                      )}
                      <div className="absolute top-3 left-3 bg-green-500/90 text-white text-xs font-medium px-2.5 py-1 rounded-full">
                        Online now
                      </div>
                    </div>

                    <div className="p-4">
                      <h3 className="text-xl font-semibold truncate">
                        {p.display_name}{age ? `, ${age}` : ''}
                      </h3>
                      <p className="text-gray-400 text-sm mt-1 capitalize">
                        {p.gender || '—'} · {location}
                      </p>
                      {goal && (
                        <p className="text-coral text-sm mt-1 capitalize">{goal}</p>
                      )}
                      {p.bio && (
                        <p className="mt-2 text-gray-300 text-sm line-clamp-2">
                          {p.bio}
                        </p>
                      )}

                      <div className="mt-4">
                        {user ? (
                          <Link
                            to="/discover"
                            className="block w-full text-center bg-coral hover:bg-coral-dark text-white font-medium py-2.5 rounded-full text-sm transition"
                          >
                            Discover more
                          </Link>
                        ) : (
                          <Link
                            to="/signup"
                            className="block w-full text-center bg-coral hover:bg-coral-dark text-white font-medium py-2.5 rounded-full text-sm transition"
                          >
                            Sign up free to connect
                          </Link>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>

            <div className="text-center mt-10">
              {user ? (
                <Link
                  to="/discover"
                  className="inline-block bg-coral hover:bg-coral-dark text-white font-semibold py-3 px-10 rounded-full text-lg transition shadow-lg"
                >
                  Go to Discover
                </Link>
              ) : (
                <Link
                  to="/signup"
                  className="inline-block bg-coral hover:bg-coral-dark text-white font-semibold py-3 px-10 rounded-full text-lg transition shadow-lg"
                >
                  Create free account & meet them
                </Link>
              )}
            </div>
          </div>
        </section>
      )}
      {/* ========== END NEW SECTION ========== */}

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="py-16 md:py-24 px-4">
        <div className="max-w-5xl mx-auto text-center">
          <h2 className="text-3xl md:text-4xl font-bold mb-4">How <span className="text-coral">Babbel Love Dating</span> works</h2>
          <p className="text-gray-300 text-lg mb-12 max-w-2xl mx-auto">Simple, honest and respectful – designed so anyone can feel at home.</p>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-navy-light rounded-2xl p-8">
              <div className="text-4xl font-bold text-coral mb-4">1</div>
              <h3 className="text-xl font-semibold mb-3">Create your profile</h3>
              <p className="text-gray-300">Tell us who you are, add photos and interests. It takes less than 5 minutes.</p>
            </div>
            <div className="bg-navy-light rounded-2xl p-8">
              <div className="text-4xl font-bold text-coral mb-4">2</div>
              <h3 className="text-xl font-semibold mb-3">Discover & match</h3>
              <p className="text-gray-300">Browse people. Like someone. When they like you back – it’s a match!</p>
            </div>
            <div className="bg-navy-light rounded-2xl p-8">
              <div className="text-4xl font-bold text-coral mb-4">3</div>
              <h3 className="text-xl font-semibold mb-3">Chat safely</h3>
              <p className="text-gray-300">Start a private conversation. Report or block anytime. Safety first.</p>
            </div>
          </div>
        </div>
      </section>

      {/* WHY US */}
      <section id="why-us" className="py-16 md:py-24 px-4 bg-navy-light">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl md:text-4xl font-bold text-center mb-4">Why Babbel Love Dating is different</h2>
          <p className="text-center text-gray-300 text-lg mb-12 max-w-2xl mx-auto">Built for real people who want genuine connection.</p>

          <div className="grid md:grid-cols-2 gap-6">
            {[
              { title: 'For every age', text: 'From 18 to 99+. Young adults, midlife, seniors – everyone is welcome.' },
              { title: 'All races & cultures', text: 'Designed for African, European, Asian, diaspora and mixed communities.' },
              { title: 'Safety first', text: 'Report, block, scam warnings and a full Safety Center. Never locked behind payment.' },
              { title: 'Honest & simple', text: 'No fake tricks. Clear profiles, clear goals, real conversations.' },
              { title: 'Works on any phone', text: 'Lightweight design that works even on slow connections.' },
              { title: 'Free to start', text: 'Create profile, discover and chat completely free while we grow.' }
            ].map((item, i) => (
              <div key={i} className="bg-navy rounded-2xl p-6 flex gap-4">
                <div className="text-coral text-2xl font-bold">✓</div>
                <div>
                  <h3 className="font-semibold text-lg mb-1">{item.title}</h3>
                  <p className="text-gray-300 text-sm">{item.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA + SHARE BUTTONS */}
      <section className="py-20 px-4 text-center">
        <h2 className="text-3xl md:text-4xl font-bold mb-4">Ready to meet someone real?</h2>
        <p className="text-gray-300 text-lg mb-8 max-w-xl mx-auto">Join people who want genuine connection. It only takes a few minutes.</p>
        {user ? (
          <Link to="/dashboard" className="inline-block bg-coral hover:bg-coral-dark text-white font-semibold py-4 px-12 rounded-full text-lg transition shadow-lg">
            Go to your Dashboard
          </Link>
        ) : (
          <Link to="/signup" className="inline-block bg-coral hover:bg-coral-dark text-white font-semibold py-4 px-12 rounded-full text-lg transition shadow-lg">
            Create your free account
          </Link>
        )}

        {/* SHARE SECTION – kept for compatibility */}
        <div className="mt-10 flex flex-col items-center gap-4">
          <p className="text-sm text-gray-400">Help grow the community – share Babbel Love Dating</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={handleNativeShare}
              className="bg-coral hover:bg-coral-dark text-white font-medium py-2.5 px-6 rounded-full text-sm transition"
            >
              Share
            </button>
            <button
              onClick={handleWhatsApp}
              className="bg-green-600 hover:bg-green-700 text-white font-medium py-2.5 px-6 rounded-full text-sm transition"
            >
              WhatsApp
            </button>
            <button
              onClick={handleFacebook}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 px-6 rounded-full text-sm transition"
            >
              Facebook
            </button>
            <button
              onClick={handleTwitter}
              className="bg-sky-500 hover:bg-sky-600 text-white font-medium py-2.5 px-6 rounded-full text-sm transition"
            >
              X / Twitter
            </button>
            <button
              onClick={handleCopyLink}
              className="border border-gray-500 hover:border-coral text-gray-300 hover:text-coral font-medium py-2.5 px-6 rounded-full text-sm transition"
            >
              Copy link
            </button>
          </div>
        </div>

        <p className="mt-8 text-sm text-gray-400">
          Love knows no borders • Built for the world • 18+ only
        </p>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-navy-light py-8 px-4">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4 text-sm text-gray-400">
          <div>© 2026 Babbel Love Dating. Built free. Built safe. Built for everyone.</div>
          <div className="flex gap-6">
            <Link to="/safety" className="hover:text-coral">Safety Center</Link>
            <Link to="/faq" className="hover:text-coral">FAQ</Link>
            {user ? (
              <Link to="/dashboard" className="hover:text-coral">Dashboard</Link>
            ) : (
              <>
                <Link to="/login" className="hover:text-coral">Log in</Link>
                <Link to="/signup" className="hover:text-coral">Sign up</Link>
              </>
            )}
          </div>
        </div>
      </footer>

      {/* ========== FLOATING SHARE BUTTON (same style as HandyMan Cameroon) ========== */}
      <button
        onClick={openShareModal}
        className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-2xl shadow-lg flex items-center justify-center transition-transform hover:scale-110"
        title="Share Babbel Love Dating"
        aria-label="Share"
      >
        🔗
      </button>

      {/* SHARE MODAL with QR Code */}
      {showShareModal && (
        <div
          className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4"
          onClick={closeShareModal}
        >
          <div
            className="bg-navy-light rounded-2xl p-6 max-w-sm w-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-semibold">🔗 Share Babbel Love</h3>
              <button onClick={closeShareModal} className="text-gray-400 hover:text-white text-xl">✕</button>
            </div>

            <p className="text-sm text-gray-300 mb-4 break-words">
              {shareText} {shareUrl}
            </p>

            <button
              onClick={handleCopyShareText}
              className="w-full mb-4 bg-coral hover:bg-coral-dark text-white font-medium py-2.5 rounded-lg text-sm transition"
            >
              📋 Copy Message
            </button>

            {/* QR Code */}
            <div className="text-center mb-5">
              <p className="text-xs text-gray-400 mb-2">Scan this QR code to open the site</p>
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(shareUrl)}`}
                alt="QR Code for Babbel Love Dating"
                width="180"
                height="180"
                className="mx-auto border border-gray-600 rounded-lg p-2 bg-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareText + ' ' + shareUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-green-600 hover:bg-green-700 text-white text-center py-2.5 rounded-lg text-sm font-medium"
              >
                📱 WhatsApp
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-blue-600 hover:bg-blue-700 text-white text-center py-2.5 rounded-lg text-sm font-medium"
              >
                📘 Facebook
              </a>
              <a
                href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-sky-500 hover:bg-sky-600 text-white text-center py-2.5 rounded-lg text-sm font-medium"
              >
                🐦 X / Twitter
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Home
