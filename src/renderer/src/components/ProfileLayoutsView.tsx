import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type {
  ProfileLayoutBio,
  ProfileLayoutHighlight,
  ProfileLayoutImage,
  ProfileLayoutImageKind
} from '../types/profileLayout'
import { getBioPreviewText } from '../utils/bioPreview'
import { copyTextToClipboard } from '../utils/clipboard'
import {
  createProfileLayoutBio,
  createProfileLayoutHighlight,
  loadProfileLayoutBios,
  loadProfileLayoutHighlights,
  saveProfileLayoutBios,
  saveProfileLayoutHighlights
} from '../utils/profileLayoutPreferences'
import Button from './Button'
import './ProfileLayoutsView.css'

const COPY_FEEDBACK_MS = 1500

type LayoutItemKind = ProfileLayoutImageKind | 'bio'
type LayoutErrorKey = LayoutItemKind | 'highlight'
type MetadataField = 'title' | 'description'
type DownloadTarget = { kind: ProfileLayoutImageKind; id: string }

interface LayoutErrors {
  banner: string | null
  icon: string | null
  bio: string | null
  highlight: string | null
}

interface LayoutNotice {
  kind: 'success' | 'error'
  text: string
}

interface MetadataEditTarget {
  kind: LayoutItemKind
  id: string
}

interface MetadataDraft {
  title: string
  description: string
}

interface HighlightDraft {
  isNew: boolean
  id: string
  title: string
  description: string
  bannerId: string | null
  iconId: string | null
  bioId: string | null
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
  trackClassName?: string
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

interface CardMetadataInputsProps {
  kind: LayoutItemKind
  id: string
  draft: MetadataDraft
  disabled: boolean
  onChange: (field: MetadataField, value: string) => void
}

interface HighlightPreviewProps {
  highlight: ProfileLayoutHighlight
  banner: ProfileLayoutImage | undefined
  icon: ProfileLayoutImage | undefined
  bio: ProfileLayoutBio | undefined
}

interface HighlightEditorProps {
  draft: HighlightDraft
  banners: ProfileLayoutImage[]
  icons: ProfileLayoutImage[]
  bios: ProfileLayoutBio[]
  onChange: (next: HighlightDraft) => void
  onSave: () => void
  onCancel: () => void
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

function ProfileIconPlaceholder(): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c1-4 4-6 7-6s6 2 7 6" />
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
  trackClassName,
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
  const trackClasses = ['profile-layouts__track', trackClassName].filter(Boolean).join(' ')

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
          className={trackClasses}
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

function CardCopy({ title, description }: MetadataDraft): React.JSX.Element | null {
  const trimmedTitle = title.trim()
  const trimmedDescription = description.trim()

  if (trimmedTitle === '' && trimmedDescription === '') return null

  return (
    <div className="profile-layouts__card-copy">
      {trimmedTitle !== '' && <h4 className="profile-layouts__card-title">{trimmedTitle}</h4>}
      {trimmedDescription !== '' && (
        <p className="profile-layouts__card-description">{trimmedDescription}</p>
      )}
    </div>
  )
}

function CardMetadataInputs({
  kind,
  id,
  draft,
  disabled,
  onChange
}: CardMetadataInputsProps): React.JSX.Element {
  const titleId = `profile-layouts-${kind}-${id}-title`
  const descriptionId = `profile-layouts-${kind}-${id}-description`

  return (
    <div className="profile-layouts__card-copy profile-layouts__card-copy--editing">
      <label htmlFor={titleId} className="profile-layouts__metadata-label">
        Title
      </label>
      <input
        id={titleId}
        className="profile-layouts__metadata-input"
        type="text"
        value={draft.title}
        placeholder="Short title"
        autoComplete="off"
        autoFocus
        disabled={disabled}
        onChange={(event) => onChange('title', event.target.value)}
      />
      <label htmlFor={descriptionId} className="profile-layouts__metadata-label">
        Description
      </label>
      <input
        id={descriptionId}
        className="profile-layouts__metadata-input"
        type="text"
        value={draft.description}
        placeholder="Short description"
        autoComplete="off"
        disabled={disabled}
        onChange={(event) => onChange('description', event.target.value)}
      />
    </div>
  )
}

function MetadataEditActions({
  saving,
  onSave,
  onCancel
}: {
  saving: boolean
  onSave: () => void
  onCancel: () => void
}): React.JSX.Element {
  return (
    <div className="profile-layouts__card-footer">
      <div className="profile-layouts__card-actions">
        <Button variant="primary" size="sm" loading={saving} onClick={onSave}>
          Save
        </Button>
        <Button variant="secondary" size="sm" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

function getImageOptionLabel(
  kind: ProfileLayoutImageKind,
  image: ProfileLayoutImage,
  index: number
): string {
  const noun = kind === 'banner' ? 'Banner' : 'Profile icon'
  const title = image.title.trim()

  return `${noun} ${index + 1}${title === '' ? '' : ` — ${title}`}`
}

function getBioOptionLabel(bio: ProfileLayoutBio, index: number): string {
  const title = bio.title.trim()

  return `Bio ${index + 1}${title === '' ? '' : ` — ${title}`}`
}

function HighlightPreview({
  highlight,
  banner,
  icon,
  bio
}: HighlightPreviewProps): React.JSX.Element {
  const title = highlight.title.trim()
  const description = highlight.description.trim()
  const hasIdentity = icon !== undefined || title !== '' || description !== ''
  const bioPreviewText = bio ? getBioPreviewText(bio.text) : ''

  return (
    <div className="profile-layouts__highlight-preview">
      <div className="profile-layouts__highlight-banner">
        {banner ? (
          <img
            src={banner.dataUrl}
            alt={banner.title.trim() || 'Highlight banner'}
            draggable={false}
          />
        ) : (
          <span>No banner selected</span>
        )}
      </div>
      <div className="profile-layouts__highlight-body">
        {hasIdentity && (
          <div className="profile-layouts__highlight-identity">
            {icon ? (
              <span className="profile-layouts__highlight-avatar">
                <img
                  src={icon.dataUrl}
                  alt={icon.title.trim() || 'Highlight profile icon'}
                  draggable={false}
                />
              </span>
            ) : (
              <span className="profile-layouts__highlight-avatar profile-layouts__highlight-avatar--placeholder">
                <ProfileIconPlaceholder />
              </span>
            )}
            <div className="profile-layouts__highlight-copy">
              {title !== '' && <h4 className="profile-layouts__highlight-title">{title}</h4>}
              {description !== '' && (
                <p className="profile-layouts__highlight-description">{description}</p>
              )}
            </div>
          </div>
        )}

        <div className="profile-layouts__highlight-bio">
          {bio ? (
            bio.text.trim() === '' ? (
              <p className="profile-layouts__highlight-missing">Empty bio description.</p>
            ) : bioPreviewText === '' ? (
              <p className="profile-layouts__highlight-missing">No text preview.</p>
            ) : (
              <div className="profile-layouts__highlight-bio-preview">
                <p className="profile-layouts__highlight-bio-text">{bioPreviewText}</p>
              </div>
            )
          ) : (
            <p className="profile-layouts__highlight-missing">No bio selected.</p>
          )}
        </div>
      </div>
    </div>
  )
}

function HighlightEditor({
  draft,
  banners,
  icons,
  bios,
  onChange,
  onSave,
  onCancel
}: HighlightEditorProps): React.JSX.Element {
  const selectedBio = draft.bioId === null ? undefined : bios.find((bio) => bio.id === draft.bioId)

  return (
    <form
      className="profile-layouts__highlight-editor"
      aria-labelledby="profile-layouts-highlight-editor-title"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        onSave()
      }}
    >
      <div className="profile-layouts__highlight-editor-heading">
        <h4
          id="profile-layouts-highlight-editor-title"
          className="profile-layouts__highlight-editor-title"
        >
          {draft.isNew ? 'New highlight' : 'Edit highlight'}
        </h4>
        <p className="profile-layouts__highlight-editor-description">
          Choose any combination of an existing banner, profile icon, and bio. Title and description
          are optional.
        </p>
      </div>

      <div className="profile-layouts__highlight-editor-grid">
        <div className="profile-layouts__editor-field">
          <label
            htmlFor="profile-layouts-highlight-title"
            className="profile-layouts__metadata-label"
          >
            Title
          </label>
          <input
            id="profile-layouts-highlight-title"
            className="profile-layouts__metadata-input"
            type="text"
            value={draft.title}
            placeholder="Short title"
            autoComplete="off"
            autoFocus
            onChange={(event) => onChange({ ...draft, title: event.target.value })}
          />
        </div>
        <div className="profile-layouts__editor-field">
          <label
            htmlFor="profile-layouts-highlight-description"
            className="profile-layouts__metadata-label"
          >
            Description
          </label>
          <input
            id="profile-layouts-highlight-description"
            className="profile-layouts__metadata-input"
            type="text"
            value={draft.description}
            placeholder="Short description"
            autoComplete="off"
            onChange={(event) => onChange({ ...draft, description: event.target.value })}
          />
        </div>
      </div>

      <div className="profile-layouts__highlight-editor-grid">
        <div className="profile-layouts__editor-field">
          <label
            htmlFor="profile-layouts-highlight-banner"
            className="profile-layouts__metadata-label"
          >
            Banner
          </label>
          <select
            id="profile-layouts-highlight-banner"
            className="profile-layouts__metadata-select"
            value={draft.bannerId ?? ''}
            onChange={(event) =>
              onChange({
                ...draft,
                bannerId: event.target.value === '' ? null : event.target.value
              })
            }
          >
            <option value="">No banner</option>
            {banners.map((banner, index) => (
              <option key={banner.id} value={banner.id}>
                {getImageOptionLabel('banner', banner, index)}
              </option>
            ))}
          </select>
        </div>

        <div className="profile-layouts__editor-field">
          <label
            htmlFor="profile-layouts-highlight-icon"
            className="profile-layouts__metadata-label"
          >
            Profile icon
          </label>
          <select
            id="profile-layouts-highlight-icon"
            className="profile-layouts__metadata-select"
            value={draft.iconId ?? ''}
            onChange={(event) =>
              onChange({ ...draft, iconId: event.target.value === '' ? null : event.target.value })
            }
          >
            <option value="">No profile icon</option>
            {icons.map((icon, index) => (
              <option key={icon.id} value={icon.id}>
                {getImageOptionLabel('icon', icon, index)}
              </option>
            ))}
          </select>
        </div>

        <div className="profile-layouts__editor-field">
          <label
            htmlFor="profile-layouts-highlight-bio"
            className="profile-layouts__metadata-label"
          >
            Bio description
          </label>
          <select
            id="profile-layouts-highlight-bio"
            className="profile-layouts__metadata-select"
            value={draft.bioId ?? ''}
            onChange={(event) =>
              onChange({ ...draft, bioId: event.target.value === '' ? null : event.target.value })
            }
          >
            <option value="">No bio</option>
            {bios.map((bio, index) => (
              <option key={bio.id} value={bio.id}>
                {getBioOptionLabel(bio, index)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {selectedBio && (
        <div className="profile-layouts__highlight-editor-bio">
          <span className="profile-layouts__highlight-editor-bio-label">
            Selected bio — full text
          </span>
          <p className="profile-layouts__highlight-editor-bio-text">
            {selectedBio.text.trim() !== '' ? selectedBio.text : 'Empty bio description.'}
          </p>
        </div>
      )}

      <div className="profile-layouts__highlight-editor-actions">
        <Button type="submit" variant="primary" size="sm">
          Save highlight
        </Button>
        <Button variant="secondary" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

function ProfileLayoutsView(): React.JSX.Element {
  const [banners, setBanners] = useState<ProfileLayoutImage[] | null>(null)
  const [icons, setIcons] = useState<ProfileLayoutImage[] | null>(null)
  const [bios, setBios] = useState<ProfileLayoutBio[]>(() => loadProfileLayoutBios())
  const [highlights, setHighlights] = useState<ProfileLayoutHighlight[]>(() =>
    loadProfileLayoutHighlights()
  )
  const [errors, setErrors] = useState<LayoutErrors>({
    banner: null,
    icon: null,
    bio: null,
    highlight: null
  })
  const [notice, setNotice] = useState<LayoutNotice | null>(null)
  const [adding, setAdding] = useState<ProfileLayoutImageKind | null>(null)
  const [removing, setRemoving] = useState<ConfirmTarget | null>(null)
  const [confirming, setConfirming] = useState<ConfirmTarget | null>(null)
  const [copiedBioId, setCopiedBioId] = useState<string | null>(null)
  const [metadataEdit, setMetadataEdit] = useState<MetadataEditTarget | null>(null)
  const [metadataDraft, setMetadataDraft] = useState<MetadataDraft>({
    title: '',
    description: ''
  })
  const [savingMetadata, setSavingMetadata] = useState(false)
  const [highlightDraft, setHighlightDraft] = useState<HighlightDraft | null>(null)
  const [downloading, setDownloading] = useState<DownloadTarget | null>(null)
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

  const beginImageMetadataEdit = (
    kind: ProfileLayoutImageKind,
    image: ProfileLayoutImage
  ): void => {
    if (metadataEdit !== null || savingMetadata) return

    setLayoutError(kind, null)
    setMetadataEdit({ kind, id: image.id })
    setMetadataDraft({ title: image.title, description: image.description })
  }

  const beginBioMetadataEdit = (bio: ProfileLayoutBio): void => {
    if (metadataEdit !== null || savingMetadata) return

    setLayoutError('bio', null)
    setMetadataEdit({ kind: 'bio', id: bio.id })
    setMetadataDraft({ title: bio.title, description: bio.description })
  }

  const cancelMetadataEdit = (): void => {
    if (savingMetadata) return

    if (metadataEdit !== null) setLayoutError(metadataEdit.kind, null)
    setMetadataEdit(null)
    setMetadataDraft({ title: '', description: '' })
  }

  const handleSaveMetadata = async (): Promise<void> => {
    if (metadataEdit === null || savingMetadata) return

    const target = metadataEdit
    const next = {
      title: metadataDraft.title.trim(),
      description: metadataDraft.description.trim()
    }

    setLayoutError(target.kind, null)
    setSavingMetadata(true)

    try {
      if (target.kind === 'bio') {
        if (!bios.some((bio) => bio.id === target.id)) {
          setLayoutError('bio', 'The selected bio is no longer available.')
          return
        }

        const nextBios = bios.map((bio) =>
          bio.id === target.id ? { ...bio, title: next.title, description: next.description } : bio
        )
        const saved = saveProfileLayoutBios(nextBios)

        if (!saved.ok) {
          setLayoutError('bio', saved.message)
          return
        }

        setBios(nextBios)
      } else {
        const result = await window.api.updateProfileLayoutImageMetadata(
          target.kind,
          target.id,
          next
        )

        if (result.status === 'error') {
          setLayoutError(target.kind, result.message)
          return
        }

        const saved = { title: result.title, description: result.description }

        if (target.kind === 'banner') {
          setBanners((current) =>
            current === null
              ? current
              : current.map((image) => (image.id === target.id ? { ...image, ...saved } : image))
          )
        } else {
          setIcons((current) =>
            current === null
              ? current
              : current.map((image) => (image.id === target.id ? { ...image, ...saved } : image))
          )
        }
      }

      setMetadataEdit(null)
      setMetadataDraft({ title: '', description: '' })
    } catch (error) {
      console.error('[profile-layouts] Could not save the card details.', error)
      const fallback =
        target.kind === 'banner'
          ? 'The banner details could not be saved.'
          : target.kind === 'icon'
            ? 'The profile icon details could not be saved.'
            : 'The bio details could not be saved.'

      setLayoutError(target.kind, fallback)
    } finally {
      setSavingMetadata(false)
    }
  }

  const handleDownloadImage = async (
    kind: ProfileLayoutImageKind,
    image: ProfileLayoutImage
  ): Promise<void> => {
    if (downloading !== null) return

    setNotice(null)
    setDownloading({ kind, id: image.id })

    try {
      const result = await window.api.downloadProfileLayoutImage(kind, image.id)

      if (result.status === 'canceled') return

      if (result.status === 'error') {
        setNotice({ kind: 'error', text: `Download failed: ${result.message}` })
        return
      }

      setNotice({
        kind: 'success',
        text: kind === 'banner' ? 'Banner downloaded.' : 'Profile icon downloaded.'
      })
    } catch (error) {
      console.error('[profile-layouts] Could not download the selected image.', error)
      setNotice({
        kind: 'error',
        text: `Download failed: ${
          kind === 'banner'
            ? 'The banner could not be downloaded.'
            : 'The profile icon could not be downloaded.'
        }`
      })
    } finally {
      setDownloading(null)
    }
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

      if (metadataEdit?.kind === kind && metadataEdit.id === id) {
        setMetadataEdit(null)
        setMetadataDraft({ title: '', description: '' })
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

    if (metadataEdit?.kind === 'bio' && metadataEdit.id === id) {
      setMetadataEdit(null)
      setMetadataDraft({ title: '', description: '' })
    }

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

  const handleOpenNewHighlight = (): void => {
    if (highlightDraft !== null || banners === null || icons === null) return

    const created = createProfileLayoutHighlight()

    setLayoutError('highlight', null)
    setHighlightDraft({
      isNew: true,
      id: created.id,
      title: created.title,
      description: created.description,
      bannerId: created.bannerId,
      iconId: created.iconId,
      bioId: created.bioId
    })
  }

  const handleOpenEditHighlight = (highlight: ProfileLayoutHighlight): void => {
    if (highlightDraft !== null) return

    setLayoutError('highlight', null)
    setHighlightDraft({
      isNew: false,
      id: highlight.id,
      title: highlight.title,
      description: highlight.description,
      bannerId: highlight.bannerId,
      iconId: highlight.iconId,
      bioId: highlight.bioId
    })
  }

  const handleCancelHighlight = (): void => {
    setLayoutError('highlight', null)
    setHighlightDraft(null)
  }

  const handleSaveHighlight = (): void => {
    if (highlightDraft === null) return

    const draft = highlightDraft

    if (!draft.isNew && !highlights.some((highlight) => highlight.id === draft.id)) {
      setLayoutError('highlight', 'The selected highlight is no longer available.')
      return
    }

    const bannerId =
      draft.bannerId !== null && (banners ?? []).some((banner) => banner.id === draft.bannerId)
        ? draft.bannerId
        : null
    const iconId =
      draft.iconId !== null && (icons ?? []).some((icon) => icon.id === draft.iconId)
        ? draft.iconId
        : null
    const bioId =
      draft.bioId !== null && bios.some((bio) => bio.id === draft.bioId) ? draft.bioId : null
    const nextHighlight: ProfileLayoutHighlight = {
      id: draft.id,
      title: draft.title.trim(),
      description: draft.description.trim(),
      bannerId,
      iconId,
      bioId
    }
    const nextHighlights = draft.isNew
      ? [nextHighlight, ...highlights]
      : highlights.map((highlight) => (highlight.id === draft.id ? nextHighlight : highlight))
    const saved = saveProfileLayoutHighlights(nextHighlights)

    if (!saved.ok) {
      setLayoutError('highlight', saved.message)
      return
    }

    setLayoutError('highlight', null)
    setHighlights(nextHighlights)
    setHighlightDraft(null)
  }

  const handleConfirmRemoveHighlight = (id: string): void => {
    const nextHighlights = highlights.filter((highlight) => highlight.id !== id)
    const saved = saveProfileLayoutHighlights(nextHighlights)

    if (!saved.ok) {
      setLayoutError('highlight', saved.message)
      return
    }

    setLayoutError('highlight', null)
    setHighlights(nextHighlights)
    setConfirming(null)

    if (highlightDraft !== null && highlightDraft.id === id) {
      setHighlightDraft(null)
    }
  }

  const renderImageCard = (
    kind: ProfileLayoutImageKind,
    image: ProfileLayoutImage,
    index: number
  ): React.JSX.Element => {
    const confirmingThis = confirming?.kind === kind && confirming.id === image.id
    const removingThis = removing?.kind === kind && removing.id === image.id
    const metadataEditingThis = metadataEdit?.kind === kind && metadataEdit.id === image.id
    const downloadingThis = downloading?.kind === kind && downloading.id === image.id
    const itemNumber = index + 1
    const noun = kind === 'banner' ? 'banner' : 'profile icon'
    const itemLabel = kind === 'banner' ? 'Banner' : 'Profile icon'
    const alt = image.title.trim() || `Uploaded ${noun} ${itemNumber}`

    return (
      <article
        key={image.id}
        className={`profile-layouts__card profile-layouts__card--${kind}`}
        aria-label={`${itemLabel} ${itemNumber}`}
      >
        {kind === 'banner' ? (
          <img
            className="profile-layouts__banner-image"
            src={image.dataUrl}
            alt={alt}
            draggable={false}
          />
        ) : (
          <div className="profile-layouts__icon-preview">
            <img
              className="profile-layouts__icon-image"
              src={image.dataUrl}
              alt={alt}
              draggable={false}
            />
          </div>
        )}

        {metadataEditingThis ? (
          <CardMetadataInputs
            kind={kind}
            id={image.id}
            draft={metadataDraft}
            disabled={savingMetadata}
            onChange={(field, value) =>
              setMetadataDraft((current) => ({ ...current, [field]: value }))
            }
          />
        ) : (
          <CardCopy title={image.title} description={image.description} />
        )}

        {metadataEditingThis ? (
          <MetadataEditActions
            saving={savingMetadata}
            onSave={() => void handleSaveMetadata()}
            onCancel={cancelMetadataEdit}
          />
        ) : (
          <CardRemoveControls
            leading={
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`Download ${noun} ${itemNumber}`}
                  loading={downloadingThis}
                  disabled={downloading !== null}
                  onClick={() => void handleDownloadImage(kind, image)}
                >
                  Download
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`Edit ${noun} ${itemNumber} details`}
                  disabled={metadataEdit !== null || savingMetadata}
                  onClick={() => beginImageMetadataEdit(kind, image)}
                >
                  Edit
                </Button>
              </>
            }
            removeAriaLabel={`Remove ${kind === 'banner' ? 'banner' : 'icon'} ${itemNumber}`}
            removeDisabled={removing !== null}
            confirmationLabel={`Confirm remove ${kind === 'banner' ? 'banner' : 'icon'} ${itemNumber}`}
            confirmationText={`Remove this ${kind === 'banner' ? 'banner' : 'icon'}?`}
            confirming={confirmingThis}
            removing={removingThis}
            onRequestRemove={() => setConfirming({ kind, id: image.id })}
            onCancelRemove={cancelRemove}
            onConfirmRemove={() => void handleConfirmRemoveImage(kind, image.id)}
          />
        )}
      </article>
    )
  }

  return (
    <section className="profile-layouts-view" aria-labelledby="profile-layouts-title">
      <header className="profile-layouts-view__header">
        <h2 id="profile-layouts-title" className="profile-layouts-view__title">
          Profile Layouts
        </h2>
        <p className="profile-layouts-view__subtitle">
          Keep reusable banners, profile icons, bios, and combined highlights locally for quick
          access.
        </p>
      </header>

      {notice && (
        <p
          className={`profile-layouts-view__notice profile-layouts-view__notice--${notice.kind}`}
          role={notice.kind === 'error' ? 'alert' : 'status'}
        >
          {notice.text}
        </p>
      )}

      <div className="profile-layouts__highlights-frame">
        <div className="profile-layouts__highlights-panel">
          <CarouselSection
            id="profile-layouts-highlights"
            title="Highlights"
            description="Combine a banner, profile icon, and bio into a reusable profile highlight."
            addLabel="New highlight"
            emptyMessage="No highlights yet"
            loadingMessage="Loading highlights…"
            loading={false}
            cardCount={highlights.length}
            adding={false}
            addDisabled={highlightDraft !== null || banners === null || icons === null}
            error={errors.highlight}
            trackClassName="profile-layouts__track--highlights"
            onAdd={handleOpenNewHighlight}
          >
            {highlights.map((highlight, index) => {
              const confirmingThis =
                confirming?.kind === 'highlight' && confirming.id === highlight.id
              const itemNumber = index + 1
              const banner =
                highlight.bannerId === null
                  ? undefined
                  : (banners ?? []).find((candidate) => candidate.id === highlight.bannerId)
              const icon =
                highlight.iconId === null
                  ? undefined
                  : (icons ?? []).find((candidate) => candidate.id === highlight.iconId)
              const bio =
                highlight.bioId === null
                  ? undefined
                  : bios.find((candidate) => candidate.id === highlight.bioId)

              return (
                <article
                  key={highlight.id}
                  className="profile-layouts__card profile-layouts__card--highlight"
                  aria-label={`Highlight ${itemNumber}`}
                >
                  <HighlightPreview highlight={highlight} banner={banner} icon={icon} bio={bio} />
                  <CardRemoveControls
                    leading={
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Edit highlight ${itemNumber}`}
                        disabled={highlightDraft !== null}
                        onClick={() => handleOpenEditHighlight(highlight)}
                      >
                        Edit
                      </Button>
                    }
                    removeAriaLabel={`Remove highlight ${itemNumber}`}
                    removeDisabled={removing !== null}
                    confirmationLabel={`Confirm remove highlight ${itemNumber}`}
                    confirmationText="Remove this highlight?"
                    confirming={confirmingThis}
                    removing={false}
                    onRequestRemove={() => setConfirming({ kind: 'highlight', id: highlight.id })}
                    onCancelRemove={cancelRemove}
                    onConfirmRemove={() => handleConfirmRemoveHighlight(highlight.id)}
                  />
                </article>
              )
            })}
          </CarouselSection>

          {highlightDraft !== null && (
            <HighlightEditor
              draft={highlightDraft}
              banners={banners ?? []}
              icons={icons ?? []}
              bios={bios}
              onChange={(next) => setHighlightDraft(next)}
              onSave={handleSaveHighlight}
              onCancel={handleCancelHighlight}
            />
          )}
        </div>
      </div>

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
        {banners?.map((image, index) => renderImageCard('banner', image, index))}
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
        {icons?.map((image, index) => renderImageCard('icon', image, index))}
      </CarouselSection>

      <CarouselSection
        id="profile-layouts-bios"
        title="Bio Descriptions"
        description="Plain-text bio snippets. Copy puts the body text on your clipboard."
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
          const metadataEditingThis = metadataEdit?.kind === 'bio' && metadataEdit.id === bio.id
          const itemNumber = index + 1

          return (
            <article
              key={bio.id}
              className="profile-layouts__card profile-layouts__card--bio"
              aria-label={`Bio ${itemNumber}`}
            >
              {metadataEditingThis ? (
                <CardMetadataInputs
                  kind="bio"
                  id={bio.id}
                  draft={metadataDraft}
                  disabled={savingMetadata}
                  onChange={(field, value) =>
                    setMetadataDraft((current) => ({ ...current, [field]: value }))
                  }
                />
              ) : (
                <CardCopy title={bio.title} description={bio.description} />
              )}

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

              {metadataEditingThis ? (
                <MetadataEditActions
                  saving={savingMetadata}
                  onSave={() => void handleSaveMetadata()}
                  onCancel={cancelMetadataEdit}
                />
              ) : (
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
                      <span
                        className="profile-layouts__copy-status"
                        role="status"
                        aria-live="polite"
                      >
                        {copiedBioId === bio.id ? 'Copied!' : ''}
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Edit bio ${itemNumber} details`}
                        disabled={metadataEdit !== null || savingMetadata}
                        onClick={() => beginBioMetadataEdit(bio)}
                      >
                        Edit
                      </Button>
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
              )}
            </article>
          )
        })}
      </CarouselSection>
    </section>
  )
}

export default ProfileLayoutsView
