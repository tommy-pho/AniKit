import { useCallback, useEffect, useId, useRef, useState } from 'react'
import profileIcon from '../../../../assets/profile-icon.png'
import { HOME_DISPLAY_NAME_EVENT, loadHomeDisplayName } from '../utils/homePreferences'
import { clearProfileAvatar, loadProfileAvatar, saveProfileAvatar } from '../utils/profileAvatar'
import Button from './Button'
import './ProfileMenu.css'

const HOVER_CLOSE_DELAY_MS = 180

interface ProfileMenuProps {
  onOpenSettings: () => void
  settingsActive: boolean
}

function ProfileMenu({ onOpenSettings, settingsActive }: ProfileMenuProps): React.JSX.Element {
  const [isOpen, setIsOpen] = useState(false)
  const [displayName, setDisplayName] = useState(() => loadHomeDisplayName())
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(() => loadProfileAvatar())
  const [failedAvatarSrc, setFailedAvatarSrc] = useState<string | null>(null)
  const [menuError, setMenuError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const closeTimerRef = useRef<number | null>(null)
  const suppressNextFocusOpenRef = useRef(false)
  const menuId = useId()
  const avatarSrc = avatarDataUrl ?? profileIcon
  const showFallback = failedAvatarSrc === avatarSrc
  const monogram = displayName.trim().charAt(0).toUpperCase() || '?'
  const hasCustomAvatar = avatarDataUrl !== null
  const menuDisplayName = displayName.trim() === '' ? 'Profile' : displayName.trim()

  const clearCloseTimer = useCallback((): void => {
    if (closeTimerRef.current === null) return

    window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = null
  }, [])

  const closeMenu = useCallback(
    (focusTrigger = false): void => {
      clearCloseTimer()
      setIsOpen(false)
      if (focusTrigger) {
        if (document.activeElement !== triggerRef.current) {
          suppressNextFocusOpenRef.current = true
        }

        triggerRef.current?.focus()
      }
    },
    [clearCloseTimer]
  )

  const openMenu = useCallback((): void => {
    clearCloseTimer()
    setIsOpen(true)
  }, [clearCloseTimer])

  const scheduleClose = useCallback((): void => {
    clearCloseTimer()
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null
      setIsOpen(false)
    }, HOVER_CLOSE_DELAY_MS)
  }, [clearCloseTimer])

  useEffect(() => {
    return () => clearCloseTimer()
  }, [clearCloseTimer])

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
    if (!isOpen) return

    const handleOutsideMouseDown = (event: MouseEvent): void => {
      if (rootRef.current?.contains(event.target as Node)) return

      closeMenu()
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return

      event.preventDefault()
      event.stopPropagation()
      closeMenu(true)
    }

    document.addEventListener('mousedown', handleOutsideMouseDown, true)
    document.addEventListener('keydown', handleKeyDown, true)

    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown, true)
      document.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [closeMenu, isOpen])

  const handleUpload = async (): Promise<void> => {
    if (busy) return

    setMenuError(null)
    setBusy(true)

    try {
      const result = await window.api.pickProfileImage()

      if (result.status === 'canceled') return

      if (result.status === 'error') {
        setMenuError(result.message)
        setIsOpen(true)
        return
      }

      const saved = saveProfileAvatar(result.dataUrl)

      if (!saved.ok) {
        setMenuError(saved.message)
        setIsOpen(true)
        return
      }

      setAvatarDataUrl(result.dataUrl)
      setFailedAvatarSrc(null)
      setMenuError(null)
      setIsOpen(true)
    } catch (error) {
      console.error('[profile] Could not select a profile picture.', error)
      setMenuError('The profile picture could not be selected.')
      setIsOpen(true)
    } finally {
      setBusy(false)
    }
  }

  const handleRemove = (): void => {
    if (!hasCustomAvatar) return

    clearProfileAvatar()
    setAvatarDataUrl(null)
    setFailedAvatarSrc(null)
    setMenuError(null)
  }

  const handleOpenSettings = (): void => {
    closeMenu(true)
    onOpenSettings()
  }

  return (
    <div
      ref={rootRef}
      className="profile-menu"
      onMouseEnter={openMenu}
      onMouseLeave={scheduleClose}
      onFocus={() => {
        if (suppressNextFocusOpenRef.current) {
          suppressNextFocusOpenRef.current = false
          return
        }

        openMenu()
      }}
      onBlur={(event) => {
        const nextFocus = event.relatedTarget

        if (nextFocus instanceof Node && rootRef.current?.contains(nextFocus)) return

        scheduleClose()
      }}
    >
      <Button
        ref={triggerRef}
        variant="ghost"
        size="sm"
        type="button"
        className={`profile-menu__avatar${settingsActive ? ' profile-menu__avatar--active' : ''}`}
        aria-label="Profile menu"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        aria-current={settingsActive ? 'page' : undefined}
        title="Profile menu. Click to upload a picture."
        disabled={busy}
        onClick={() => void handleUpload()}
      >
        {showFallback ? (
          <span className="profile-menu__fallback" aria-hidden="true">
            {monogram}
          </span>
        ) : (
          <img
            className="profile-menu__image"
            src={avatarSrc}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            onError={() => setFailedAvatarSrc(avatarSrc)}
          />
        )}
      </Button>

      {isOpen && (
        <div className="profile-menu__dropdown">
          <div id={menuId} className="profile-menu__panel" role="menu" aria-label="Profile menu">
            <p className="profile-menu__name">{menuDisplayName}</p>
            {menuError !== null && (
              <p className="profile-menu__error" role="alert">
                {menuError}
              </p>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="profile-menu__item"
              role="menuitem"
              disabled={busy}
              onClick={() => void handleUpload()}
            >
              Upload profile picture
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="profile-menu__item"
              role="menuitem"
              disabled={!hasCustomAvatar || busy}
              onClick={handleRemove}
            >
              Remove profile picture
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className={`profile-menu__item profile-menu__item--settings${
                settingsActive ? ' profile-menu__item--active' : ''
              }`}
              role="menuitem"
              aria-current={settingsActive ? 'page' : undefined}
              onClick={handleOpenSettings}
            >
              Settings
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

export default ProfileMenu
