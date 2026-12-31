import { useCallback, useEffect, useId, useRef, useState } from 'react'
import profileIcon from '../../../../assets/profile-icon.png'
import { HOME_DISPLAY_NAME_EVENT, loadHomeDisplayName } from '../utils/homePreferences'
import { PROFILE_AVATAR_EVENT, loadProfileAvatar } from '../utils/profileAvatar'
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
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const closeTimerRef = useRef<number | null>(null)
  const suppressNextFocusOpenRef = useRef(false)
  const menuId = useId()
  const avatarSrc = avatarDataUrl ?? profileIcon
  const showFallback = failedAvatarSrc === avatarSrc
  const monogram = displayName.trim().charAt(0).toUpperCase() || '?'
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
        title="Profile menu"
        onClick={openMenu}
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
