import { useEffect, useState, type DragEvent } from 'react'
import profileIcon from '../../../../assets/profile-icon.png'
import {
  PROFILE_AVATAR_KEY,
  PROFILE_AVATAR_MAX_DIMENSION,
  PROFILE_IMAGE_MAX_BYTES,
  type ProfileImagePickResult
} from '../types/profile'
import { HOME_DISPLAY_NAME_EVENT, loadHomeDisplayName } from '../utils/homePreferences'
import {
  PROFILE_AVATAR_EVENT,
  clearProfileAvatar,
  loadProfileAvatar,
  saveProfileAvatar
} from '../utils/profileAvatar'
import Button from './Button'
import './AvatarSettings.css'

const PROFILE_IMAGE_MAX_MB = Math.round(PROFILE_IMAGE_MAX_BYTES / (1024 * 1024))

function UploadIcon(): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 16V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M5 16v3a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3" />
    </svg>
  )
}

function AvatarSettings(): React.JSX.Element {
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(() => loadProfileAvatar())
  const [failedAvatarSrc, setFailedAvatarSrc] = useState<string | null>(null)
  const [displayName, setDisplayName] = useState(() => loadHomeDisplayName())
  const [busy, setBusy] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const avatarSrc = avatarDataUrl ?? profileIcon
  const showFallback = failedAvatarSrc === avatarSrc
  const monogram = displayName.trim().charAt(0).toUpperCase() || '?'
  const hasCustomAvatar = avatarDataUrl !== null

  useEffect(() => {
    const updateDisplayName = (): void => {
      setDisplayName(loadHomeDisplayName())
    }

    window.addEventListener(HOME_DISPLAY_NAME_EVENT, updateDisplayName)
    window.addEventListener('storage', updateDisplayName)

    return () => {
      window.removeEventListener(HOME_DISPLAY_NAME_EVENT, updateDisplayName)
      window.removeEventListener('storage', updateDisplayName)
    }
  }, [])

  useEffect(() => {
    const syncAvatar = (): void => {
      setAvatarDataUrl(loadProfileAvatar())
      setFailedAvatarSrc(null)
    }

    window.addEventListener(PROFILE_AVATAR_EVENT, syncAvatar)
    window.addEventListener('storage', syncAvatar)

    return () => {
      window.removeEventListener(PROFILE_AVATAR_EVENT, syncAvatar)
      window.removeEventListener('storage', syncAvatar)
    }
  }, [])

  const applyProfileImageResult = (result: ProfileImagePickResult): void => {
    if (result.status === 'canceled') return

    if (result.status === 'error') {
      setError(result.message)
      return
    }

    const saved = saveProfileAvatar(result.dataUrl)

    if (!saved.ok) {
      setError(saved.message)
      return
    }

    setAvatarDataUrl(result.dataUrl)
    setFailedAvatarSrc(null)
    setError(null)
  }

  const handleChooseImage = async (): Promise<void> => {
    if (busy) return

    setBusy(true)
    setError(null)

    try {
      const result = await window.api.pickProfileImage()
      applyProfileImageResult(result)
    } catch (chooseError) {
      console.error('[settings] Could not select a profile picture.', chooseError)
      setError('The profile picture could not be selected.')
    } finally {
      setBusy(false)
    }
  }

  const handleDroppedFile = async (file: File): Promise<void> => {
    if (busy) return

    let filePath: string

    try {
      filePath = window.api.getPathForFile(file)
    } catch (pathError) {
      console.error('[settings] Could not read the dropped profile picture path.', pathError)
      setError('The dropped profile picture could not be read.')
      return
    }

    if (filePath === '') {
      setError('The dropped profile picture could not be read.')
      return
    }

    setBusy(true)
    setError(null)

    try {
      const result = await window.api.processProfileImage(filePath)
      applyProfileImageResult(result)
    } catch (processError) {
      console.error('[settings] Could not read the dropped profile picture.', processError)
      setError('The dropped profile picture could not be read.')
    } finally {
      setBusy(false)
      setIsDragging(false)
    }
  }

  const handleDrop = (event: DragEvent<HTMLButtonElement>): void => {
    event.preventDefault()
    setIsDragging(false)

    if (busy) return

    const files = event.dataTransfer.files

    if (files.length === 0) return

    if (files.length > 1) {
      setError('Choose one image file.')
      return
    }

    void handleDroppedFile(files[0])
  }

  const handleDragOver = (event: DragEvent<HTMLButtonElement>): void => {
    event.preventDefault()
    if (busy) return

    event.dataTransfer.dropEffect = 'copy'
    setIsDragging(true)
  }

  const handleDragLeave = (event: DragEvent<HTMLButtonElement>): void => {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) {
      return
    }

    setIsDragging(false)
  }

  const handleRemove = (): void => {
    if (busy || !hasCustomAvatar) return

    clearProfileAvatar()
    setAvatarDataUrl(null)
    setFailedAvatarSrc(null)
    setError(null)
  }

  return (
    <section
      className="settings-view__panel avatar-settings"
      aria-labelledby="profile-picture-settings-title"
    >
      <div className="settings-view__panel-header">
        <div className="settings-view__panel-heading">
          <h3 id="profile-picture-settings-title" className="settings-view__panel-title">
            Profile picture
          </h3>
          <p className="settings-view__panel-description">
            Choose a local image for your avatar. It appears at the top right of AniKit and updates
            immediately.
          </p>
        </div>
      </div>

      <div className="avatar-settings__upload-area">
        <div
          className="avatar-settings__preview"
          role="img"
          aria-label="Current profile picture preview"
        >
          {showFallback ? (
            <span className="avatar-settings__fallback" aria-hidden="true">
              {monogram}
            </span>
          ) : (
            <img
              className="avatar-settings__image"
              src={avatarSrc}
              alt=""
              draggable={false}
              referrerPolicy="no-referrer"
              onError={() => setFailedAvatarSrc(avatarSrc)}
            />
          )}
        </div>

        <Button
          variant="secondary"
          className={`avatar-settings__dropzone${
            isDragging ? ' avatar-settings__dropzone--active' : ''
          }`}
          aria-describedby="profile-picture-upload-hint"
          disabled={busy}
          onClick={() => void handleChooseImage()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <span className="avatar-settings__dropzone-content">
            <UploadIcon />
            <span className="avatar-settings__dropzone-title">
              Drop image here or click to upload
            </span>
            <span className="avatar-settings__dropzone-hint">
              PNG, JPG, GIF, WebP, or BMP · {PROFILE_IMAGE_MAX_MB} MB max
            </span>
          </span>
        </Button>
      </div>

      {error !== null && (
        <p className="avatar-settings__error" role="alert">
          {error}
        </p>
      )}

      <div className="avatar-settings__actions">
        <Button
          variant="primary"
          size="sm"
          loading={busy}
          disabled={busy}
          onClick={() => void handleChooseImage()}
        >
          Choose image
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!hasCustomAvatar || busy}
          onClick={handleRemove}
        >
          Remove
        </Button>
      </div>

      <p id="profile-picture-upload-hint" className="settings-view__hint">
        Images are resized to at most {PROFILE_AVATAR_MAX_DIMENSION}px on the longest edge and saved
        locally under <code>{PROFILE_AVATAR_KEY}</code>. The top-right avatar falls back to the
        display-name monogram if the image cannot be decoded.
      </p>
    </section>
  )
}

export default AvatarSettings
