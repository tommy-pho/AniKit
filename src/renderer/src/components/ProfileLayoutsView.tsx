import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type {
  ProfileLayoutBio,
  ProfileLayoutImage,
  ProfileLayoutImageKind
} from '../types/profileLayout'
import { copyTextToClipboard } from '../utils/clipboard'
import {
  createProfileLayoutBio,
  loadProfileLayoutBios,
  saveProfileLayoutBios
} from '../utils/profileLayoutPreferences'
import Button from './Button'
import './ProfileLayoutsView.css'

const COPY_FEEDBACK_MS = 1500

type LayoutErrorKey = ProfileLayoutImageKind | 'bio'

interface LayoutErrors {
  banner: string | null
  icon: string | null
  bio: string | null
}

interface ConfirmTarget {
  kind: LayoutErrorKey
  id: string
}

interface CarouselSectionProps {
  id: string
  title: string
  description: string
  addLabel: string
  emptyMessage: string
  loadingMessage: string
  loading: boolean
  cardCount: number
  adding: boolean
  addDisabled: boolean
  error: string | null
  onAdd: () => void
  children: ReactNode
}

interface CardRemoveControlsProps {
  removeAriaLabel: string
  removeDisabled: boolean
  confirmationLabel: string
  confirmationText: string
  confirming: boolean
  removing: boolean
  leading?: ReactNode
  onRequestRemove: () => void
  onCancelRemove: () => void
  onConfirmRemove: () => void
}

function ChevronIcon({ direction }: { direction: 'left' | 'right' }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={direction === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />
    </svg>
  )
}

function CarouselSection({
  id,
  title,
  description,
  addLabel,
  emptyMessage,
  loadingMessage,
  loading,
  cardCount,
  adding,
  addDisabled,
  error,
  onAdd,
  children
}: CarouselSectionProps): React.JSX.Element {
  const headingId = `${id}-title`
  const scrollerRef = useRef<HTMLDivElement>(null)
  const previousCardCountRef = useRef(cardCount)
  const [scrollState, setScrollState] = useState({ canScrollLeft: false, canScrollRight: false })

  useLayoutEffect(() => {
    const previousCardCount = previousCardCountRef.current
    previousCardCountRef.current = cardCount

    if (loading || cardCount <= previousCardCount) return

    const scroller = scrollerRef.current

    if (!scroller) return

    const previousScrollBehavior = scroller.style.scrollBehavior
    scroller.style.scrollBehavior = 'auto'
    scroller.scrollLeft = 0
    scroller.style.scrollBehavior = previousScrollBehavior
  }, [cardCount, loading])

  const updateScrollState = useCallback((): void => {
    const scroller = scrollerRef.current

    if (!scroller || loading || cardCount === 0) {
      setScrollState({ canScrollLeft: false, canScrollRight: false })
      return
    }

    const canScrollLeft = scroller.scrollLeft > 1
    const canScrollRight = scroller.scrollLeft < scroller.scrollWidth - scroller.clientWidth - 1

    setScrollState((current) =>
      current.canScrollLeft === canScrollLeft && current.canScrollRight === canScrollRight
        ? current
        : { canScrollLeft, canScrollRight }
    )
  }, [cardCount, loading])

  useEffect(() => {
    const scroller = scrollerRef.current

    updateScrollState()

    if (!scroller) return

    scroller.addEventListener('scroll', updateScrollState, { passive: true })
    const resizeObserver = new ResizeObserver(updateScrollState)

    resizeObserver.observe(scroller)
    window.addEventListener('resize', updateScrollState)

    return () => {
      scroller.removeEventListener('scroll', updateScrollState)
      resizeObserver.disconnect()
      window.removeEventListener('resize', updateScrollState)
    }
  }, [updateScrollState])

  const scrollByCard = (direction: -1 | 1): void => {
    const scroller = scrollerRef.current

    if (!scroller) return

    const card = scroller.querySelector<HTMLElement>('.profile-layouts__card')
    const gap = Number.parseFloat(getComputedStyle(scroller).gap) || 0
    const cardWidth = card?.getBoundingClientRect().width ?? scroller.clientWidth

    scroller.scrollBy({ left: direction * (cardWidth + gap), behavior: 'smooth' })
  }

  const addDisabledCombined = loading || addDisabled || adding

  return (
    <section className="profile-layouts__carousel" aria-labelledby={headingId}>
      <div className="profile-layouts__carousel-header">
        <div className="profile-layouts__carousel-heading">
          <h3 id={headingId} className="profile-layouts__carousel-title">
            {title}
          </h3>
          <p className="profile-layouts__carousel-description">{description}</p>
        </div>
        <div className="profile-layouts__controls">
          <Button
            variant="secondary"
            size="sm"
            className="profile-layouts__scroll-button"
            aria-label={`Scroll ${title} left`}
            disabled={!scrollState.canScrollLeft || loading}
            onClick={() => scrollByCard(-1)}
          >
            <ChevronIcon direction="left" />
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="profile-layouts__scroll-button"
            aria-label={`Scroll ${title} right`}
            disabled={!scrollState.canScrollRight || loading}
            onClick={() => scrollByCard(1)}
          >
            <ChevronIcon direction="right" />
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={onAdd}
            loading={adding}
            disabled={addDisabledCombined}
          >
            {addLabel}
          </Button>
        </div>
      </div>

      {error !== null && (
        <p className="profile-layouts__error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="profile-layouts__loading" role="status">
          {loadingMessage}
        </p>
      ) : cardCount === 0 ? (
        <div className="profile-layouts__empty">
          <p className="profile-layouts__empty-text">
            <span>{emptyMessage} —</span>{' '}
            <Button
              variant="primary"
              size="sm"
              onClick={onAdd}
              loading={adding}
              disabled={addDisabledCombined}
            >
              {addLabel}
            </Button>
          </p>
        </div>
      ) : (
        <div
          ref={scrollerRef}
          className="profile-layouts__track"
          role="region"
          aria-label={`${title} carousel`}
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return

            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              event.preventDefault()
              scrollByCard(event.key === 'ArrowLeft' ? -1 : 1)
            }
          }}
        >
          {children}
        </div>
      )}
    </section>
  )
}

function CardRemoveControls({
  removeAriaLabel,
  removeDisabled,
  confirmationLabel,
  confirmationText,
  confirming,
  removing,
  leading,
  onRequestRemove,
  onCancelRemove,
  onConfirmRemove
}: CardRemoveControlsProps): React.JSX.Element {
  return (
    <div className="profile-layouts__card-footer">
      {confirming ? (
        <div className="profile-layouts__confirm" role="group" aria-label={confirmationLabel}>
          <p className="profile-layouts__confirm-text">{confirmationText}</p>
          <div className="profile-layouts__confirm-actions">
            <Button variant="ghost" size="sm" onClick={onCancelRemove} disabled={removing}>
              Keep
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={onConfirmRemove}
              loading={removing}
              disabled={removing}
            >
              Remove
            </Button>
          </div>
        </div>
      ) : (
        <div className="profile-layouts__card-actions">
          {leading}
          <Button
            variant="secondary"
            size="sm"
            aria-label={removeAriaLabel}
            onClick={onRequestRemove}
            disabled={removeDisabled}
          >
            Remove
          </Button>
        </div>
      )}
    </div>
  )
}

function ProfileLayoutsView(): React.JSX.Element {
  const [banners, setBanners] = useState<ProfileLayoutImage[] | null>(null)
  const [icons, setIcons] = useState<ProfileLayoutImage[] | null>(null)
  const [bios, setBios] = useState<ProfileLayoutBio[]>(() => loadProfileLayoutBios())
  const [errors, setErrors] = useState<LayoutErrors>({
    banner: null,
    icon: null,
    bio: null
  })
  const [adding, setAdding] = useState<ProfileLayoutImageKind | null>(null)
  const [removing, setRemoving] = useState<ConfirmTarget | null>(null)
  const [confirming, setConfirming] = useState<ConfirmTarget | null>(null)
  const [copiedBioId, setCopiedBioId] = useState<string | null>(null)
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    let cancelled = false

    const loadImages = async (): Promise<void> => {
      try {
        const [bannerResult, iconResult] = await Promise.all([
          window.api.listProfileLayoutImages('banner'),
          window.api.listProfileLayoutImages('icon')
        ])

        if (cancelled) return

        if (bannerResult.status === 'ok') {
          setBanners(bannerResult.images)
        } else {
          setBanners([])
          setErrors((current) => ({ ...current, banner: bannerResult.message }))
        }

        if (iconResult.status === 'ok') {
          setIcons(iconResult.images)
        } else {
          setIcons([])
          setErrors((current) => ({ ...current, icon: iconResult.message }))
        }
      } catch (error) {
        if (cancelled) return

        console.error('[profile-layouts] Could not load saved images.', error)
        setBanners([])
        setIcons([])
        setErrors((current) => ({
          ...current,
          banner: current.banner ?? 'Banner images could not be loaded.',
          icon: current.icon ?? 'Profile icons could not be loaded.'
        }))
      }
    }

    void loadImages()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  const setLayoutError = (key: LayoutErrorKey, message: string | null): void => {
    setErrors((current) => ({ ...current, [key]: message }))
  }

  const cancelRemove = (): void => {
    if (removing !== null) return

    setConfirming(null)
  }

  const handleAddImage = async (kind: ProfileLayoutImageKind): Promise<void> => {
    if (adding !== null) return

    setLayoutError(kind, null)
    setAdding(kind)

    try {
      const result = await window.api.pickProfileLayoutImage(kind)

      if (result.status === 'canceled') return

      if (result.status === 'error') {
        setLayoutError(kind, result.message)
        return
      }

      setConfirming(null)

      if (kind === 'banner') {
        setBanners((current) => [
          result.image,
          ...(current ?? []).filter((image) => image.id !== result.image.id)
        ])
      } else {
        setIcons((current) => [
          result.image,
          ...(current ?? []).filter((image) => image.id !== result.image.id)
        ])
      }
    } catch (error) {
      console.error('[profile-layouts] Could not add the selected image.', error)
      setLayoutError(
        kind,
        kind === 'banner'
          ? 'The banner image could not be added.'
          : 'The profile icon could not be added.'
      )
    } finally {
      setAdding(null)
    }
  }

  const handleConfirmRemoveImage = async (
    kind: ProfileLayoutImageKind,
    id: string
  ): Promise<void> => {
    if (removing !== null) return

    setLayoutError(kind, null)
    setRemoving({ kind, id })

    try {
      const result = await window.api.removeProfileLayoutImage(kind, id)

      if (result.status === 'error') {
        setLayoutError(kind, result.message)
        return
      }

      if (kind === 'banner') {
        setBanners((current) => (current ?? []).filter((image) => image.id !== id))
      } else {
        setIcons((current) => (current ?? []).filter((image) => image.id !== id))
      }

      setConfirming(null)
    } catch (error) {
      console.error('[profile-layouts] Could not remove the selected image.', error)
      setLayoutError(
        kind,
        kind === 'banner'
          ? 'The banner image could not be removed.'
          : 'The profile icon could not be removed.'
      )
    } finally {
      setRemoving(null)
    }
  }

  const handleAddBio = (): void => {
    const next = [createProfileLayoutBio(), ...bios]
    const saved = saveProfileLayoutBios(next)

    if (!saved.ok) {
      setLayoutError('bio', saved.message)
      return
    }

    setLayoutError('bio', null)
    setBios(next)
  }

  const handleBioChange = (id: string, text: string): void => {
    const next = bios.map((bio) => (bio.id === id ? { ...bio, text } : bio))
    const saved = saveProfileLayoutBios(next)

    setBios(next)
    setLayoutError('bio', saved.ok ? null : saved.message)
  }

  const handleConfirmRemoveBio = (id: string): void => {
    const next = bios.filter((bio) => bio.id !== id)
    const saved = saveProfileLayoutBios(next)

    if (!saved.ok) {
      setLayoutError('bio', saved.message)
      return
    }

    setLayoutError('bio', null)
    setBios(next)
    setConfirming(null)

    if (copiedBioId === id) {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
        copyTimerRef.current = null
      }

      setCopiedBioId(null)
    }
  }

  const handleCopyBio = async (bio: ProfileLayoutBio): Promise<void> => {
    setLayoutError('bio', null)

    try {
      await copyTextToClipboard(bio.text)

      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)

      setCopiedBioId(bio.id)
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null
        setCopiedBioId(null)
      }, COPY_FEEDBACK_MS)
    } catch (error) {
      console.error('[profile-layouts] Could not copy the bio description.', error)
      setCopiedBioId(null)
      setLayoutError('bio', 'The bio description could not be copied.')
    }
  }

  return (
    <section className="profile-layouts-view" aria-labelledby="profile-layouts-title">
      <header className="profile-layouts-view__header">
        <h2 id="profile-layouts-title" className="profile-layouts-view__title">
          Profile Layouts
        </h2>
        <p className="profile-layouts-view__subtitle">
          Keep reusable banners, profile icons, and bio descriptions locally for quick access.
        </p>
      </header>

      <CarouselSection
        id="profile-layouts-banners"
        title="Banners"
        description="Local banner images, previewed with a 16:9 cover crop."
        addLabel="Add banner"
        emptyMessage="No banners yet"
        loadingMessage="Loading banners…"
        loading={banners === null}
        cardCount={banners?.length ?? 0}
        adding={adding === 'banner'}
        addDisabled={adding !== null}
        error={errors.banner}
        onAdd={() => void handleAddImage('banner')}
      >
        {banners?.map((image, index) => {
          const confirmingThis = confirming?.kind === 'banner' && confirming.id === image.id
          const removingThis = removing?.kind === 'banner' && removing.id === image.id
          const itemNumber = index + 1

          return (
            <article
              key={image.id}
              className="profile-layouts__card profile-layouts__card--banner"
              aria-label={`Banner ${itemNumber}`}
            >
              <img
                className="profile-layouts__banner-image"
                src={image.dataUrl}
                alt={`Uploaded banner ${itemNumber}`}
                draggable={false}
              />
              <CardRemoveControls
                removeAriaLabel={`Remove banner ${itemNumber}`}
                removeDisabled={removing !== null}
                confirmationLabel={`Confirm remove banner ${itemNumber}`}
                confirmationText="Remove this banner?"
                confirming={confirmingThis}
                removing={removingThis}
                onRequestRemove={() => setConfirming({ kind: 'banner', id: image.id })}
                onCancelRemove={cancelRemove}
                onConfirmRemove={() => void handleConfirmRemoveImage('banner', image.id)}
              />
            </article>
          )
        })}
      </CarouselSection>

      <CarouselSection
        id="profile-layouts-icons"
        title="Profile Icons"
        description="Local profile icon images, previewed as circular thumbnails."
        addLabel="Add icon"
        emptyMessage="No profile icons yet"
        loadingMessage="Loading profile icons…"
        loading={icons === null}
        cardCount={icons?.length ?? 0}
        adding={adding === 'icon'}
        addDisabled={adding !== null}
        error={errors.icon}
        onAdd={() => void handleAddImage('icon')}
      >
        {icons?.map((image, index) => {
          const confirmingThis = confirming?.kind === 'icon' && confirming.id === image.id
          const removingThis = removing?.kind === 'icon' && removing.id === image.id
          const itemNumber = index + 1

          return (
            <article
              key={image.id}
              className="profile-layouts__card profile-layouts__card--icon"
              aria-label={`Profile icon ${itemNumber}`}
            >
              <div className="profile-layouts__icon-preview">
                <img
                  className="profile-layouts__icon-image"
                  src={image.dataUrl}
                  alt={`Uploaded profile icon ${itemNumber}`}
                  draggable={false}
                />
              </div>
              <CardRemoveControls
                removeAriaLabel={`Remove icon ${itemNumber}`}
                removeDisabled={removing !== null}
                confirmationLabel={`Confirm remove icon ${itemNumber}`}
                confirmationText="Remove this icon?"
                confirming={confirmingThis}
                removing={removingThis}
                onRequestRemove={() => setConfirming({ kind: 'icon', id: image.id })}
                onCancelRemove={cancelRemove}
                onConfirmRemove={() => void handleConfirmRemoveImage('icon', image.id)}
              />
            </article>
          )
        })}
      </CarouselSection>

      <CarouselSection
        id="profile-layouts-bios"
        title="Bio Descriptions"
        description="Plain-text bio snippets. Copy puts the text on your clipboard."
        addLabel="Add bio"
        emptyMessage="No bio descriptions yet"
        loadingMessage="Loading bios…"
        loading={false}
        cardCount={bios.length}
        adding={false}
        addDisabled={false}
        error={errors.bio}
        onAdd={handleAddBio}
      >
        {bios.map((bio, index) => {
          const confirmingThis = confirming?.kind === 'bio' && confirming.id === bio.id
          const itemNumber = index + 1

          return (
            <article
              key={bio.id}
              className="profile-layouts__card profile-layouts__card--bio"
              aria-label={`Bio ${itemNumber}`}
            >
              <div className="profile-layouts__bio-body">
                <textarea
                  className="profile-layouts__bio-input"
                  value={bio.text}
                  aria-label={`Bio description ${itemNumber}`}
                  placeholder="Write a reusable bio…"
                  rows={8}
                  onChange={(event) => handleBioChange(bio.id, event.target.value)}
                />
              </div>
              <CardRemoveControls
                leading={
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={bio.text.length === 0}
                      onClick={() => void handleCopyBio(bio)}
                    >
                      Copy
                    </Button>
                    <span className="profile-layouts__copy-status" role="status" aria-live="polite">
                      {copiedBioId === bio.id ? 'Copied!' : ''}
                    </span>
                  </>
                }
                removeAriaLabel={`Remove bio ${itemNumber}`}
                removeDisabled={false}
                confirmationLabel={`Confirm remove bio ${itemNumber}`}
                confirmationText="Remove this bio?"
                confirming={confirmingThis}
                removing={false}
                onRequestRemove={() => setConfirming({ kind: 'bio', id: bio.id })}
                onCancelRemove={cancelRemove}
                onConfirmRemove={() => handleConfirmRemoveBio(bio.id)}
              />
            </article>
          )
        })}
      </CarouselSection>
    </section>
  )
}

export default ProfileLayoutsView
