import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  Camera,
  Check,
  CheckCircle2,
  Palette,
  Rows3,
  SunMoon,
  Trash2,
  X,
} from 'lucide-react';
import type { AccentColor, CardDensity, ThemeMode, UserAppearance } from '../types/workout';
import type { PushStatus } from '../utils/pushHelpers';
import {
  ACCENT_DEFINITIONS,
  DEFAULT_APPEARANCE,
  normalizeAppearance,
  THEME_PALETTES,
} from '../utils/appearance';
import { PhotoCropperModal } from './PhotoCropperModal';

interface ProfileModalProps {
  isOpen: boolean;
  isRequiredSetup: boolean;
  initialNickname: string;
  initialAvatarUrl: string;
  initialAppearance?: UserAppearance;
  saving: boolean;
  errorMessage: string | null;
  pushStatus?: PushStatus;
  pushLoading?: boolean;
  pushMessage?: string | null;
  onEnableNotifications?: () => Promise<void> | void;
  onClose: () => void;
  onPreviewAppearance?: (appearance: UserAppearance) => void;
  onSaveProfile: (
    nickname: string,
    avatarUrl: string,
    appearance: UserAppearance
  ) => Promise<void> | void;
  onSaveAvatarImmediate?: (avatarUrl: string) => Promise<void> | void;
}

const THEME_OPTIONS: ThemeMode[] = ['obsidian', 'carbon', 'daylight'];
const ACCENT_OPTIONS: AccentColor[] = ['emerald', 'blue', 'crimson', 'volt', 'stealth'];
const DENSITY_OPTIONS: { id: CardDensity; label: string; hint: string }[] = [
  { id: 'standard', label: 'Standard', hint: 'Spacious cards' },
  { id: 'compact', label: 'Compact', hint: 'More days in view' },
];

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  isRequiredSetup,
  initialNickname,
  initialAvatarUrl,
  initialAppearance = DEFAULT_APPEARANCE,
  saving,
  errorMessage,
  pushStatus = 'ready',
  pushLoading = false,
  pushMessage = null,
  onEnableNotifications,
  onClose,
  onPreviewAppearance,
  onSaveProfile,
  onSaveAvatarImmediate,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [nickname, setNickname] = useState(initialNickname);
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl);
  const [appearance, setAppearance] = useState<UserAppearance>(() =>
    normalizeAppearance(initialAppearance)
  );
  const [cropSourceSrc, setCropSourceSrc] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [photoStatus, setPhotoStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setNickname(initialNickname);
    setAvatarUrl(initialAvatarUrl);
    setAppearance(normalizeAppearance(initialAppearance));
    setCropSourceSrc(null);
    setLocalError(null);
    setPhotoStatus(null);
  }, [isOpen, initialNickname, initialAvatarUrl, initialAppearance]);

  if (!isOpen) return null;

  const trimmedNickname = nickname.trim().slice(0, 20);
  const displayInitial = (trimmedNickname || 'A').charAt(0).toUpperCase();

  const updateAppearance = (patch: Partial<UserAppearance>) => {
    const next = normalizeAppearance({ ...appearance, ...patch });
    setAppearance(next);
    onPreviewAppearance?.(next);
  };

  const handleCancelClose = () => {
    onPreviewAppearance?.(normalizeAppearance(initialAppearance));
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLocalError('Please choose an image file.');
      return;
    }

    setLocalError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCropSourceSrc(reader.result);
      }
    };
    reader.onerror = () => {
      setLocalError('Could not read the selected image.');
    };
    reader.readAsDataURL(file);
  };

  const handleApplyCrop = async (croppedDataUrl: string) => {
    setAvatarUrl(croppedDataUrl);
    setCropSourceSrc(null);
    setLocalError(null);

    if (!isRequiredSetup && trimmedNickname.length > 0 && onSaveAvatarImmediate) {
      await onSaveAvatarImmediate(croppedDataUrl);
      setPhotoStatus('Photo updated');
    } else {
      setPhotoStatus('Photo cropped — tap Save to finish');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedNickname) {
      setLocalError('Enter a nickname (1–20 characters) for your squad.');
      return;
    }
    setLocalError(null);
    await onSaveProfile(trimmedNickname, avatarUrl, appearance);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        data-testid="profile-modal"
      >
        <div className="flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl">
          <div className="pt-2.5 pb-1 sm:hidden">
            <div className="mx-auto h-1.5 w-10 rounded-full bg-[var(--border-strong)]" />
          </div>

          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
            <div>
              <h2 id="profile-modal-title" className="text-lg font-bold text-[var(--text-primary)]">
                {isRequiredSetup ? 'Set Up Your Profile' : 'Edit Profile & Appearance'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {isRequiredSetup
                  ? 'Pick a gym nickname and personal app style'
                  : 'Profile & personal appearance (only affects your device)'}
              </p>
            </div>
            {!isRequiredSetup && (
              <button
                type="button"
                onClick={handleCancelClose}
                aria-label="Close profile modal"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>

          {onEnableNotifications && (
            <div
              data-testid="profile-notifications-header"
              className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 px-5 py-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {pushStatus === 'enabled' ? (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-[var(--status-green-text)]"
                      aria-hidden="true"
                    />
                  ) : pushStatus === 'denied' || pushStatus === 'ios_install_required' ? (
                    <AlertCircle
                      className="h-4 w-4 shrink-0 text-[var(--status-amber-text)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <BellRing
                      className="h-4 w-4 shrink-0 text-[var(--accent-text)]"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {pushStatus === 'enabled'
                        ? 'Push Notifications On'
                        : pushStatus === 'ios_install_required'
                          ? 'iPhone Home Screen Required'
                          : pushStatus === 'denied'
                            ? 'Notifications Blocked'
                            : 'Workout Push Alerts'}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] truncate">
                      {pushStatus === 'enabled'
                        ? 'Synced via FCM for this device'
                        : pushStatus === 'ios_install_required'
                          ? 'Add to Home Screen first on iOS'
                          : 'Get partner pings & session updates'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void onEnableNotifications()}
                  disabled={pushLoading}
                  data-testid="enable-notifications-btn"
                  className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-transform active:scale-[0.98] disabled:opacity-50 whitespace-nowrap ${
                    pushStatus === 'enabled'
                      ? 'border border-[#00E676]/50 bg-[#00E676]/12 text-[var(--status-green-text)] hover:bg-[#00E676]/20'
                      : 'bg-[var(--accent)] text-[var(--accent-fg)] hover:brightness-105'
                  }`}
                >
                  <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {pushLoading
                      ? 'Enabling...'
                      : pushStatus === 'enabled'
                        ? 'Refresh Token'
                        : 'Enable Notifications'}
                  </span>
                </button>
              </div>
              {pushMessage && (
                <p
                  role="status"
                  data-testid="push-status-message"
                  className="mt-1.5 text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  {pushMessage}
                </p>
              )}
            </div>
          )}

          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="flex-1 overflow-y-auto px-5 py-4 space-y-5"
          >
            {/* Circular Avatar Upload + Nickname Side-by-Side */}
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  aria-label="Choose profile photo"
                  data-testid="profile-photo-input"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Upload profile photo"
                  data-testid="profile-avatar-upload-btn"
                  className="group relative flex h-[76px] w-[76px] items-center justify-center rounded-full border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] overflow-hidden hover:border-[var(--accent)] transition-colors focus:outline-none focus:border-[var(--accent)]"
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={trimmedNickname || 'Profile avatar'}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-2xl font-extrabold text-[var(--text-primary)]">
                      {displayInitial}
                    </span>
                  )}
                  <span className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Change profile photo"
                  className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--bg-card)] bg-[var(--accent)] text-[var(--accent-fg)] shadow-lg hover:brightness-110"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="profile-nickname-input"
                    className="block text-xs font-semibold text-[var(--text-muted)]"
                  >
                    Nickname
                  </label>
                  <span className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                    {nickname.length}/20
                  </span>
                </div>
                <input
                  id="profile-nickname-input"
                  type="text"
                  required
                  maxLength={20}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value.slice(0, 20))}
                  placeholder="e.g. IronRok"
                  className="mt-1.5 h-[48px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-inset)] px-3.5 text-sm font-semibold text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="font-semibold text-[var(--accent-text)] hover:underline"
              >
                {avatarUrl ? 'Change circular photo' : 'Upload circular photo'}
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setAvatarUrl('');
                    setPhotoStatus(null);
                  }}
                  className="inline-flex items-center gap-1 font-medium text-[var(--text-muted)] hover:text-[var(--status-red-text)]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remove photo</span>
                </button>
              )}
            </div>

            {photoStatus && (
              <p className="text-xs font-semibold text-[var(--status-green-text)]" role="status">
                {photoStatus}
              </p>
            )}

            {/* Personal Appearance Section */}
            <div className="border-t border-[var(--border-subtle)] pt-4 space-y-4">
              {/* 1. Theme Mode */}
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                  <SunMoon className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                  <span>Theme Mode</span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {THEME_OPTIONS.map((tKey) => {
                    const t = THEME_PALETTES[tKey];
                    const active = appearance.themeMode === tKey;
                    return (
                      <button
                        key={tKey}
                        type="button"
                        onClick={() => updateAppearance({ themeMode: tKey })}
                        aria-pressed={active}
                        data-testid={`theme-option-${tKey}`}
                        className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1.5">
                          <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                            {t.label}
                          </span>
                          <span
                            className="h-3 w-3 shrink-0 rounded-full border border-black/20"
                            style={{ backgroundColor: t.bgApp }}
                            aria-hidden="true"
                          />
                        </div>
                        <span className="mt-0.5 text-[10px] text-[var(--text-muted)] truncate">
                          {t.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Accent Color */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                    <Palette className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                    <span>Personal Accent</span>
                  </div>
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    {ACCENT_DEFINITIONS[appearance.accentColor].label}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-5 gap-2">
                  {ACCENT_OPTIONS.map((aKey) => {
                    const accentDef = ACCENT_DEFINITIONS[aKey];
                    const active = appearance.accentColor === aKey;
                    return (
                      <button
                        key={aKey}
                        type="button"
                        onClick={() => updateAppearance({ accentColor: aKey })}
                        aria-label={`Accent: ${accentDef.label}`}
                        aria-pressed={active}
                        data-testid={`accent-option-${aKey}`}
                        className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-1.5 transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <span
                          className="flex h-5 w-5 items-center justify-center rounded-full border border-black/25 shadow-sm"
                          style={{ backgroundColor: accentDef.swatch }}
                        >
                          {active && (
                            <Check
                              className="h-3 w-3 stroke-[3]"
                              style={{ color: accentDef.fgDark }}
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        <span className="text-[10px] font-semibold text-[var(--text-secondary)] truncate max-w-full">
                          {accentDef.label.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Card Density */}
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                  <Rows3 className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                  <span>Card Density</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {DENSITY_OPTIONS.map((dOpt) => {
                    const active = appearance.cardDensity === dOpt.id;
                    return (
                      <button
                        key={dOpt.id}
                        type="button"
                        onClick={() => updateAppearance({ cardDensity: dOpt.id })}
                        aria-pressed={active}
                        data-testid={`density-option-${dOpt.id}`}
                        className={`flex min-h-[46px] items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-bold text-[var(--text-primary)]">
                            {dOpt.label}
                          </p>
                          <p className="text-[10px] text-[var(--text-muted)]">{dOpt.hint}</p>
                        </div>
                        {active && (
                          <Check className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {(localError || errorMessage) && (
              <div
                role="alert"
                className="rounded-xl border border-[#FF3B30]/50 bg-[#FF3B30]/12 px-3.5 py-2.5 text-xs font-medium text-[var(--status-red-text)]"
              >
                {localError || errorMessage}
              </div>
            )}

            <div className="flex items-center gap-3 pt-1 pb-safe">
              {!isRequiredSetup && (
                <button
                  type="button"
                  onClick={handleCancelClose}
                  className="min-h-[48px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={saving || !trimmedNickname}
                data-testid="save-profile-btn"
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-sm font-bold text-[var(--accent-fg)] hover:brightness-105 disabled:opacity-45 transition-all active:scale-[0.98]"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>
                  {saving
                    ? 'Saving...'
                    : isRequiredSetup
                      ? 'Save & Continue'
                      : 'Save Profile'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <PhotoCropperModal
        isOpen={Boolean(cropSourceSrc)}
        imageSrc={cropSourceSrc}
        onCancel={() => setCropSourceSrc(null)}
        onApply={(cropped) => void handleApplyCrop(cropped)}
      />
    </>
  );
};
