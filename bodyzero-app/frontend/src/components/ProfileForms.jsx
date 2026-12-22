
// Profile and physical-details forms, shared by onboarding (steps 1–2) and Settings → Account.

import { useRef, useState } from 'react'
import { Camera, ArrowLeft } from 'lucide-react'

import Button from './ui/Button'
import Input, { Alert, Select } from './ui/Input'

import {
  createAthleteProfile,
  errorText,
  savePhysical,
  updateAthleteProfile,
} from '../lib/api'

/** Shrink a photo to 256 px (longest side) as a JPEG data URL. */
function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image()

    img.onload = () => {
      const k = Math.min(1, 256 / Math.max(img.width, img.height))
      const c = document.createElement('canvas')

      c.width = Math.round(img.width * k)
      c.height = Math.round(img.height * k)

      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)

      URL.revokeObjectURL(img.src)

      resolve(c.toDataURL('image/jpeg', 0.85))
    }

    img.onerror = () => {
      reject(new Error('That file is not an image we can read'))
    }

    img.src = URL.createObjectURL(file)
  })
}

const num = (v) => (v === '' || v == null ? null : Number(v))

function useSave(onSaved) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async (call) => {
    setError('')
    setBusy(true)

    try {
      onSaved((await call()).data)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return { error, busy, save }
}

// --------------------------------------------------
// PROFILE FORM
// --------------------------------------------------

export function ProfileForm({
  profile,
  email,
  onSaved,
  submitLabel = 'Continue',
}) {
  const [photo, setPhoto] = useState(profile?.profile_photo_url || null)

  const { error, busy, save } = useSave(onSaved)

  const [photoError, setPhotoError] = useState('')
  const fileRef = useRef()

  const submit = (e) => {
    e.preventDefault()

    const f = Object.fromEntries(new FormData(e.target))

    const body = {
      full_name: f.full_name,
      age: num(f.age),
      gender: f.gender || null,
      phone: f.phone || null,
      profile_photo_url: photo,
    }

    save(() => (
      profile
        ? updateAthleteProfile(body)
        : createAthleteProfile(body)
    ))
  }

  const pickPhoto = (e) => {
    const file = e.target.files?.[0]

    if (file) {
      shrinkPhoto(file)
        .then(setPhoto)
        .catch((err) => setPhotoError(err.message))
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">

      <Alert>{error || photoError}</Alert>

      {/* PROFILE PHOTO */}
      <div className="flex items-center gap-4">

        <button
          type="button"
          onClick={() => fileRef.current.click()}
          aria-label="Choose a profile photo"
          className="w-20 h-20 rounded-full bg-bodyzero-bg border border-bodyzero-border overflow-hidden flex items-center justify-center hover:border-bodyzero-accent transition"
        >
          {photo ? (
            <img
              src={photo}
              alt="Your profile photo"
              className="w-full h-full object-cover"
            />
          ) : (
            <Camera
              className="text-bodyzero-muted"
              aria-hidden
            />
          )}
        </button>

        <div className="text-sm text-bodyzero-muted">
          Profile photo (optional)

          {photo && (
            <button
              type="button"
              onClick={() => setPhoto(null)}
              className="block text-bodyzero-accent-bright hover:underline"
            >
              Remove
            </button>
          )}
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={pickPhoto}
          className="hidden"
        />

      </div>

      {/* PERSONAL DETAILS */}
      <Input
        label="Full name"
        name="full_name"
        required
        maxLength={80}
        autoComplete="name"
        defaultValue={profile?.full_name}
      />

      <div className="grid grid-cols-2 gap-3">

        <Input
          label="Age"
          name="age"
          type="number"
          min={8}
          max={90}
          defaultValue={profile?.age ?? ''}
        />

        <Select
          label="Gender"
          name="gender"
          defaultValue={profile?.gender || ''}
          options={[
            ['', 'Choose…'],
            ['female', 'Female'],
            ['male', 'Male'],
            ['other', 'Other'],
            ['prefer_not_to_say', 'Prefer not to say'],
          ]}
        />

      </div>

      <Input
        label="Email"
        value={email || ''}
        readOnly
        disabled
      />

      <Input
        label="Phone (optional)"
        name="phone"
        type="tel"
        autoComplete="tel"
        defaultValue={profile?.phone || ''}
      />

      <Button
        type="submit"
        size="lg"
        loading={busy}
      >
        {submitLabel}
      </Button>

    </form>
  )
}

// --------------------------------------------------
// PHYSICAL DETAILS FORM
// --------------------------------------------------

export function PhysicalForm({
  profile,
  onSaved,
  onBack,
  submitLabel = 'Continue',
}) {
  const { error, busy, save } = useSave(onSaved)

  const submit = (e) => {
    e.preventDefault()

    const f = Object.fromEntries(new FormData(e.target))

    save(() => savePhysical({
      height_cm: num(f.height_cm),
      weight_kg: num(f.weight_kg),
      shooting_hand: f.shooting_hand,
    }))
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">

      <Alert>{error}</Alert>

      {/* HEIGHT AND WEIGHT */}
      <div className="grid grid-cols-2 gap-3">

        <Input
          label="Height (cm)"
          name="height_cm"
          type="number"
          step="0.5"
          min={100}
          max={230}
          required
          defaultValue={profile?.height_cm ?? ''}
        />

        <Input
          label="Weight (kg)"
          name="weight_kg"
          type="number"
          step="0.5"
          min={25}
          max={200}
          required
          defaultValue={profile?.weight_kg ?? ''}
        />

      </div>

      {/* SHOOTING HAND */}
      <fieldset className="flex flex-col gap-2">

        <legend className="text-sm text-bodyzero-muted mb-1.5">
          Shooting hand
        </legend>

        <div className="flex gap-3">

          {[
            ['right', 'Right'],
            ['left', 'Left'],
          ].map(([value, label]) => (
            <label
              key={value}
              className="flex-1 flex items-center gap-2 border border-bodyzero-border rounded-lg px-3 py-2.5 cursor-pointer has-[:checked]:border-sky-400 has-[:checked]:bg-sky-400/10 transition"
            >
              <input
                type="radio"
                name="shooting_hand"
                value={value}
                required
                defaultChecked={profile?.shooting_hand === value}
                className="accent-sky-400"
              />

              {label}
            </label>
          ))}

        </div>
      </fieldset>

      {/* BACK AND CONTINUE */}
      <div className="flex gap-3 items-center">

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-sky-400/40 bg-[#0b2742] px-5 py-2.5 text-sm font-medium text-sky-300 shadow-[0_0_12px_rgba(56,189,248,0.10)] transition-all hover:border-sky-300 hover:bg-sky-400/15 hover:shadow-[0_0_18px_rgba(56,189,248,0.20)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ArrowLeft size={15} />
            Back
          </button>
        )}

        <Button
          type="submit"
          size="lg"
          loading={busy}
          className="flex-1"
        >
          {submitLabel}
        </Button>

      </div>

    </form>
  )
}
