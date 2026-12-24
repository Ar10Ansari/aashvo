import React, { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { APPLE_EASE } from '../motion/MotionPrimitives';
import { useApp } from '../../context/AppContext';
import { useDialog } from '../../hooks/useDialog';
import {
  PropertyType,
  RoomType,
  ProviderType,
  FurnishingStatus,
  GenderPreference,
  MealsOffered,
} from '../../types';
import {
  X,
  Check,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  MapPin,
  Navigation,
  UtensilsCrossed,
  ShieldAlert,
  Building2,
  Users,
  Upload,
} from 'lucide-react';
import { formatINR } from '../../utils/formatters';
import { uploadPropertyPhoto, validateStorageFile } from '../../services/storageService';
import { AiListingAssistantCard } from '../ai/AiListingAssistantCard';
import type { AiListingDraftPayload } from '@aashvo/contracts';

interface ListPropertyModalProps {
  onClose: () => void;
}

type ListingIntent = 'flats_rooms' | 'family_stays' | 'entire_flats';

const AVAILABLE_AMENITIES = [
  '100% Power Backup',
  'High-Speed Wi-Fi',
  'Air Conditioner',
  'Attached Washroom',
  'Private Balcony',
  'Cook & Maid Setup',
  'Covered Parking',
  'Gated 24/7 Security',
  'Modular Kitchen',
  'Washing Machine',
  'RO Water Purifier',
  'Gym & Pool Access',
];

const SAMPLE_PHOTO_PRESETS = [
  'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=80',
];

const INDIAN_STATES = [
  'Haryana',
  'Delhi NCT',
  'Karnataka',
  'Maharashtra',
  'Telangana',
  'Tamil Nadu',
  'Uttar Pradesh',
  'West Bengal',
  'Gujarat',
  'Rajasthan',
  'Punjab',
  'Kerala',
];

export const ListPropertyModal: React.FC<ListPropertyModalProps> = ({ onClose }) => {
  const { addProperty, currentUser, showToast } = useApp();
  const [step, setStep] = useState(1);

  // Step 1: Category & Living Hierarchy
  const [listingIntent, setListingIntent] = useState<ListingIntent>('flats_rooms');
  const [familyLivesOnProperty, setFamilyLivesOnProperty] = useState(false);
  const [mealsOffered, setMealsOffered] = useState<MealsOffered>('none');
  const [optionalMealCost, setOptionalMealCost] = useState(3000);

  // Step 1: Pan-India Location Support
  const [locationMode, setLocationMode] = useState<'manual' | 'gps'>('manual');
  const [state, setState] = useState('Haryana');
  const [city, setCity] = useState('Gurugram');
  const [locality, setLocality] = useState('DLF Phase 4');
  const [pincode, setPincode] = useState('122002');
  const [addressShort, setAddressShort] = useState('');
  const [coordinates, setCoordinates] = useState<{ lat: number; lng: number } | undefined>(
    undefined,
  );
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);

  // Basic Property Details
  const [title, setTitle] = useState('');
  const [propertyType, setPropertyType] = useState<PropertyType>('apartment');
  const [roomType, setRoomType] = useState<RoomType>('private_room');
  const [furnishing, setFurnishing] = useState<FurnishingStatus>('fully_furnished');
  const [bedrooms, setBedrooms] = useState(3);
  const [bathrooms, setBathrooms] = useState(3);
  const [availableFrom, setAvailableFrom] = useState('Immediately');

  // Step 2: Financials
  const [rent, setRent] = useState(22000);
  const [deposit, setDeposit] = useState(30000);
  const [maintenance, setMaintenance] = useState(1500);
  const [electricityPerUnit, setElectricityPerUnit] = useState(8.5);

  // Step 3: Amenities & Rules
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([
    '100% Power Backup',
    'High-Speed Wi-Fi',
    'Air Conditioner',
    'Attached Washroom',
  ]);
  const [genderPreference, setGenderPreference] = useState<GenderPreference>('any');
  const [description, setDescription] = useState('');

  // Step 4: Photos
  const [images, setImages] = useState<string[]>([
    SAMPLE_PHOTO_PRESETS[0],
    SAMPLE_PHOTO_PRESETS[1],
  ]);
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 5: Identity & Brokerage declaration
  const [providerType, setProviderType] = useState<ProviderType>('owner');
  const [brokerageFee, setBrokerageFee] = useState(0);
  const [providerName, setProviderName] = useState(currentUser?.name || '');
  const [providerContact, setProviderContact] = useState(currentUser?.phone || '+91 98101 XXXXX');
  const [familyDeclarationAgreed, setFamilyDeclarationAgreed] = useState(false);
  const [declarationAgreed, setDeclarationAgreed] = useState(false);

  // Dialog plumbing
  const panelRef = useRef<HTMLDivElement>(null);
  const pressedBackdrop = useRef(false);
  const aiCardRef = useRef<HTMLDivElement>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const fid = useId();
  const keepEditingRef = useRef<HTMLButtonElement>(null);

  // The discard prompt appears above the form: move focus to its safe answer.
  useEffect(() => {
    if (confirmDiscard) keepEditingRef.current?.focus();
  }, [confirmDiscard]);

  // Category switch handler with Family Stay eligibility enforcement
  const handleIntentChange = (newIntent: ListingIntent) => {
    setListingIntent(newIntent);
    if (newIntent === 'family_stays') {
      setFamilyLivesOnProperty(true);
      setProviderType('owner'); // Non-resident landlords or brokers not permitted for family stays
      setBrokerageFee(0);
      setRoomType('private_room');
      if (mealsOffered === 'none') {
        setMealsOffered('included');
      }
    } else if (newIntent === 'entire_flats') {
      setFamilyLivesOnProperty(false);
      setRoomType('entire_flat');
      setMealsOffered('none');
    } else {
      setFamilyLivesOnProperty(false);
      setRoomType('private_room');
      setMealsOffered('none');
    }
  };

  // Option A: Use Current Location (Device GPS)
  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setGpsMessage('Geolocation is not supported by your browser. Please enter details manually.');
      return;
    }

    setGpsLoading(true);
    setGpsMessage('Requesting GPS coordinates from your device...');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        setCoordinates({ lat: latitude, lng: longitude });
        setLocationMode('gps');
        setGpsLoading(false);
        setGpsMessage(
          `Location captured (Lat: ${latitude.toFixed(4)}, Lng: ${longitude.toFixed(4)}). You may review and refine the locality below.`,
        );
        showToast('📍 Current coordinates detected. Please confirm your locality and landmark.');
      },
      (error) => {
        setGpsLoading(false);
        let errorMsg = 'Could not access device location.';
        if (error.code === error.PERMISSION_DENIED) {
          errorMsg =
            'Location permission denied. You can proceed seamlessly with manual city and locality selection.';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          errorMsg =
            'Location information is currently unavailable. Please enter details manually.';
        } else if (error.code === error.TIMEOUT) {
          errorMsg = 'GPS location request timed out. Please enter details manually.';
        }
        setGpsMessage(errorMsg);
        setLocationMode('manual');
      },
      { timeout: 10000, enableHighAccuracy: true },
    );
  };

  const toggleAmenity = (item: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item],
    );
  };

  const handleAddCustomImage = () => {
    if (customImageUrl.trim()) {
      setImages((prev) => [...prev, customImageUrl.trim()]);
      setCustomImageUrl('');
    }
  };

  const handlePhotoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoUploadError(null);
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (!currentUser) {
      setPhotoUploadError('Please sign in to upload property photos to cloud storage.');
      e.target.value = '';
      return;
    }

    setIsUploadingPhoto(true);
    try {
      for (const file of Array.from(files)) {
        const validation = validateStorageFile(file.size, file.type, 'property-photos');
        if (!validation.isValid) {
          setPhotoUploadError(validation.error || `Invalid file: ${file.name}`);
          continue;
        }
        const res = await uploadPropertyPhoto(file, currentUser.id, file.name, file.type);
        if (res.success && res.publicUrl) {
          setImages((prev) => [...prev, res.publicUrl!]);
        } else {
          setPhotoUploadError(res.error || `Failed to upload ${file.name}`);
        }
      }
    } finally {
      setIsUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (!title.trim() || !locality.trim() || !addressShort.trim()) {
        showToast('Please enter a listing title, locality, and landmark.');
        return;
      }
      if (listingIntent === 'family_stays' && !familyLivesOnProperty) {
        showToast('Family Stays are only eligible for resident families sharing their home.');
        return;
      }
    }
    if (step === 2) {
      if (rent <= 0 || deposit < 0) {
        showToast('Please specify valid rent and deposit amounts.');
        return;
      }
    }
    setStep((prev) => prev + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (listingIntent === 'family_stays') {
      if (!familyDeclarationAgreed) {
        showToast('Please certify that your family actually lives on this property full-time.');
        return;
      }
      if (providerType !== 'owner') {
        showToast('Non-resident landlords and brokers cannot publish Family Stay listings.');
        return;
      }
    }

    if (!declarationAgreed) {
      showToast('Please accept the accuracy and zero-hidden-fee declaration.');
      return;
    }

    const finalCategory: 'family_stays' | 'flats_rooms' =
      listingIntent === 'family_stays' ? 'family_stays' : 'flats_rooms';
    const finalRoomType: RoomType = listingIntent === 'entire_flats' ? 'entire_flat' : roomType;

    setIsSubmitting(true);
    try {
      await addProperty(
        {
          title,
          locality,
          city,
          state,
          pincode,
          coordinates,
          addressShort,
          propertyType,
          roomType: finalRoomType,
          category: finalCategory,
          familyLivesOnProperty: listingIntent === 'family_stays' ? true : familyLivesOnProperty,
          mealsOffered: listingIntent === 'family_stays' ? mealsOffered : 'none',
          optionalMealCost: mealsOffered === 'optional_extra' ? optionalMealCost : 0,
          rent,
          deposit,
          maintenance,
          electricityPerUnit,
          brokerageFee: providerType === 'owner' ? 0 : brokerageFee,
          providerType,
          providerName:
            providerName ||
            (listingIntent === 'family_stays' ? 'Resident Host Family' : 'Verified Host'),
          providerContact: providerContact || '+91 98101 XXXXX',
          furnishing,
          bedrooms,
          bathrooms,
          availableFrom,
          images: images.length > 0 ? images : [SAMPLE_PHOTO_PRESETS[0]],
          amenities: selectedAmenities,
          rules:
            listingIntent === 'family_stays'
              ? ['Family home respect', 'Cleanliness observed', 'Co-living harmony']
              : ['Cleanliness observed', 'Co-living respect'],
          genderPreference,
          description:
            description.trim() ||
            `Well-maintained ${finalRoomType} in ${locality}, ${city}. Ready for move-in.`,
          featured: false,
        },
        { asDraft: false },
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!title.trim() && !locality.trim()) {
      showToast('Please enter at least a listing title or locality to save a draft.');
      return;
    }

    const finalCategory: 'family_stays' | 'flats_rooms' =
      listingIntent === 'family_stays' ? 'family_stays' : 'flats_rooms';
    const finalRoomType: RoomType = listingIntent === 'entire_flats' ? 'entire_flat' : roomType;

    setIsSubmitting(true);
    try {
      await addProperty(
        {
          title: title.trim() || 'Untitled Draft Property',
          locality: locality.trim() || 'Unspecified Locality',
          city: city.trim() || 'Gurugram',
          state,
          pincode,
          coordinates,
          addressShort: addressShort.trim() || `${locality || 'Locality'}, ${city}`,
          propertyType,
          roomType: finalRoomType,
          category: finalCategory,
          familyLivesOnProperty: listingIntent === 'family_stays' ? true : familyLivesOnProperty,
          mealsOffered: listingIntent === 'family_stays' ? mealsOffered : 'none',
          optionalMealCost: mealsOffered === 'optional_extra' ? optionalMealCost : 0,
          rent: rent || 10000,
          deposit: deposit || 0,
          maintenance: maintenance || 0,
          electricityPerUnit,
          brokerageFee: providerType === 'owner' ? 0 : brokerageFee,
          providerType,
          providerName:
            providerName ||
            (listingIntent === 'family_stays' ? 'Resident Host Family' : 'Verified Host'),
          providerContact: providerContact || '+91 98101 XXXXX',
          furnishing,
          bedrooms,
          bathrooms,
          availableFrom,
          images: images.length > 0 ? images : [SAMPLE_PHOTO_PRESETS[0]],
          amenities: selectedAmenities,
          rules:
            listingIntent === 'family_stays'
              ? ['Family home respect', 'Cleanliness observed', 'Co-living harmony']
              : ['Cleanliness observed', 'Co-living respect'],
          genderPreference,
          description: description.trim() || `Draft listing in ${locality || 'locality'}, ${city}.`,
          featured: false,
        },
        { asDraft: true },
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // A stray backdrop click or Escape must not throw away a listing in progress.
  // "In progress" = past step 1, or any free-text field typed into (the selects
  // and numbers start with defaults, so they are not a reliable signal).
  const hasUnsavedWork =
    step > 1 ||
    [title, description, addressShort, customImageUrl].some((value) => value.trim() !== '') ||
    coordinates !== undefined;

  const requestClose = () => {
    if (isSubmitting) return;
    // Notes pasted into the AI card are work too, and they live in that card's own state.
    const aiNotes = aiCardRef.current?.querySelector('textarea')?.value.trim() ?? '';
    if (hasUnsavedWork || aiNotes !== '') {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  const reduceMotion = useReducedMotion();
  useDialog(panelRef, { onClose: requestClose });

  return (
    <div
      className="fixed inset-0 z-50 bg-scrim backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-6"
      onMouseDown={(e) => {
        // Only a press that starts on the backdrop counts: dragging a text
        // selection out of a field ends on the backdrop too.
        pressedBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedBackdrop.current) requestClose();
      }}
    >
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: APPLE_EASE }}
        ref={panelRef}
        className="bg-white w-full max-w-3xl rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden border border-charcoal-900/10 max-h-[92dvh] flex flex-col pb-safe"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-listing-title"
      >
        {/* Top Stepper Header */}
        <div className="pl-5 sm:pl-6 pr-3 py-3 border-b border-charcoal-900/10 flex items-center justify-between gap-3 bg-canvas">
          <div className="min-w-0">
            <span className="text-caption font-semibold text-forest-700">
              Listing Creation Wizard • Step {step} of 5
            </span>
            <h2
              id="modal-listing-title"
              className="font-serif text-lg sm:text-xl font-bold text-forest-900"
            >
              {step === 1 && 'Living Category & Pan-India Location'}
              {step === 2 && 'Transparent Financial Breakdown'}
              {step === 3 && 'Amenities & Living Rules'}
              {step === 4 && 'Verified Property Photos'}
              {step === 5 && 'Provider Identity & Family Stay Verification'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center text-charcoal-600 hover:text-charcoal-900 rounded-full hover:bg-charcoal-100 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress Bar */}
        <div
          role="progressbar"
          aria-label="Listing progress"
          aria-valuemin={1}
          aria-valuemax={5}
          aria-valuenow={step}
          aria-valuetext={`Step ${step} of 5`}
          className="w-full bg-charcoal-100 h-1 shrink-0"
        >
          <div
            className="bg-forest-600 h-1 transition-[width] duration-300 ease-apple"
            style={{ width: `${(step / 5) * 100}%` }}
          />
        </div>

        {/* Shown when Escape or a backdrop click would discard work in progress */}
        {confirmDiscard && (
          <div
            role="alert"
            className="shrink-0 px-5 sm:px-6 py-3 bg-sand-50 border-b border-sand-200 flex flex-wrap items-center justify-between gap-3"
          >
            <p className="text-sm font-medium text-charcoal-900">
              Discard this listing? Your details have not been saved.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                ref={keepEditingRef}
                onClick={() => {
                  setConfirmDiscard(false);
                  panelRef.current?.focus();
                }}
                className="min-h-[44px] px-4 rounded-xl border border-charcoal-300 bg-white text-sm font-semibold text-charcoal-800 hover:bg-ivory-100 transition-colors"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl bg-danger text-white text-sm font-semibold hover:bg-danger/90 transition-colors"
              >
                Discard
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Wizard Form Body */}
        <div className="overflow-y-auto overscroll-contain p-5 sm:p-8 flex-1">
          {/* STEP 1: CATEGORY HIERARCHY & NATIONWIDE LOCATION */}
          {step === 1 && (
            <div className="space-y-6">
              {/* The card keeps its rough notes itself; requestClose reads them through this ref. */}
              <div ref={aiCardRef}>
                <AiListingAssistantCard
                  cityHint={city}
                  localityHint={locality}
                  imageUrls={images}
                  onNotify={showToast}
                  onApproveDraft={(draft: AiListingDraftPayload) => {
                    if (draft.category === 'family_stays') {
                      handleIntentChange('family_stays');
                    } else if (draft.roomType === 'entire_flat') {
                      handleIntentChange('entire_flats');
                    } else if (draft.category) {
                      handleIntentChange('flats_rooms');
                    }
                    if (draft.title) setTitle(draft.title);
                    if (draft.description) setDescription(draft.description);
                    if (draft.city) setCity(draft.city);
                    if (draft.locality) setLocality(draft.locality);
                    if (draft.roomType) setRoomType(draft.roomType);
                    if (draft.furnishing) setFurnishing(draft.furnishing);
                    if (draft.mealsOffered) setMealsOffered(draft.mealsOffered);
                    if (draft.rentAmount && draft.rentAmount > 0) setRent(draft.rentAmount);
                    if (draft.depositAmount && draft.depositAmount >= 0)
                      setDeposit(draft.depositAmount);
                    if (draft.amenities && draft.amenities.length > 0) {
                      setSelectedAmenities((prev) =>
                        Array.from(new Set([...prev, ...draft.amenities!])),
                      );
                    }
                  }}
                />
              </div>

              {/* Category Selection */}
              <div>
                <p
                  id={`${fid}-category`}
                  className="block text-sm font-semibold text-charcoal-900 mb-2"
                >
                  1. Select Living Category *
                </p>
                <div
                  role="group"
                  aria-labelledby={`${fid}-category`}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-3"
                >
                  {/* Primary A: Flatmates & Rooms */}
                  <button
                    type="button"
                    onClick={() => handleIntentChange('flats_rooms')}
                    aria-pressed={listingIntent === 'flats_rooms'}
                    className={`p-3.5 rounded-2xl border text-left transition-colors ${
                      listingIntent === 'flats_rooms'
                        ? 'border-forest-600 bg-forest-50/80 ring-1 ring-forest-600'
                        : 'border-charcoal-200 bg-white hover:border-charcoal-300'
                    }`}
                  >
                    <div className="flex items-center space-x-2 text-forest-800 font-bold text-sm mb-1">
                      <Users className="w-4 h-4" />
                      <span>Flatmates & Rooms</span>
                    </div>
                    <span className="text-caption text-charcoal-500 block leading-tight">
                      Share an apartment or find a roommate.
                    </span>
                  </button>

                  {/* Primary B: Family Stay */}
                  <button
                    type="button"
                    onClick={() => handleIntentChange('family_stays')}
                    aria-pressed={listingIntent === 'family_stays'}
                    className={`p-3.5 rounded-2xl border text-left transition-colors ${
                      listingIntent === 'family_stays'
                        ? 'border-forest-600 bg-forest-50/80 ring-1 ring-forest-600'
                        : 'border-charcoal-200 bg-white hover:border-charcoal-300'
                    }`}
                  >
                    <div className="flex items-center space-x-2 text-forest-800 font-bold text-sm mb-1">
                      <UtensilsCrossed className="w-4 h-4 text-sand-700" />
                      <span>Family Stay</span>
                    </div>
                    <span className="text-caption text-charcoal-500 block leading-tight">
                      Resident family home with optional meal facilities.
                    </span>
                  </button>

                  {/* Secondary C: Entire Flat */}
                  <button
                    type="button"
                    onClick={() => handleIntentChange('entire_flats')}
                    aria-pressed={listingIntent === 'entire_flats'}
                    className={`p-3.5 rounded-2xl border text-left transition-colors ${
                      listingIntent === 'entire_flats'
                        ? 'border-forest-600 bg-forest-50/80 ring-1 ring-forest-600'
                        : 'border-charcoal-200 bg-white hover:border-charcoal-300'
                    }`}
                  >
                    <div className="flex items-center space-x-2 text-charcoal-800 font-bold text-sm mb-1">
                      <Building2 className="w-4 h-4 text-charcoal-500" />
                      <span>Entire Flat</span>
                    </div>
                    <span className="text-caption text-charcoal-500 block leading-tight">
                      Independent flat/house for lease.
                    </span>
                  </button>
                </div>

                {/* Family Stay Eligibility Alert */}
                {listingIntent === 'family_stays' && (
                  <div className="mt-3 bg-forest-50 border border-forest-200 rounded-2xl p-4 text-xs text-forest-900 flex items-start space-x-2.5">
                    <ShieldAlert className="w-4 h-4 text-forest-700 flex-shrink-0 mt-0.5" />
                    <div>
                      <strong className="block font-semibold">
                        Strict Family Stay Eligibility Rule:
                      </strong>
                      Only resident families who physically live in this home full-time can list
                      here. Non-resident landlords, brokers, and commercial agencies are strictly
                      prohibited and will be blocked.
                    </div>
                  </div>
                )}
              </div>

              {/* Meal Options if Family Stay */}
              {listingIntent === 'family_stays' && (
                <div className="bg-sand-50/70 border border-sand-200 rounded-2xl p-4 space-y-3">
                  <p id={`${fid}-meals`} className="block text-sm font-semibold text-charcoal-900">
                    Home-Cooked Food & Meal Arrangements *
                  </p>
                  <div
                    role="group"
                    aria-labelledby={`${fid}-meals`}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                  >
                    {(
                      [
                        {
                          id: 'included',
                          label: 'Meals Included in Rent',
                          desc: 'Covered in monthly rent',
                        },
                        {
                          id: 'optional_extra',
                          label: 'Meals Available (Extra)',
                          desc: 'Separate optional food charge',
                        },
                        {
                          id: 'none',
                          label: 'No Meals / Self-Catering',
                          desc: 'Tenant cooks or eats outside',
                        },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMealsOffered(m.id)}
                        aria-pressed={mealsOffered === m.id}
                        className={`min-h-[44px] p-2.5 text-left rounded-xl border text-xs transition-colors ${
                          mealsOffered === m.id
                            ? 'bg-white border-forest-600 text-forest-800 font-semibold shadow-xs'
                            : 'bg-white/60 border-sand-300/60 text-charcoal-700 hover:border-sand-400'
                        }`}
                      >
                        <span className="block font-medium">{m.label}</span>
                        <span className="text-caption text-charcoal-400 mt-0.5 block">
                          {m.desc}
                        </span>
                      </button>
                    ))}
                  </div>

                  {mealsOffered === 'optional_extra' && (
                    <div className="pt-2">
                      <label
                        htmlFor={`${fid}-mealcost`}
                        className="block text-footnote font-semibold text-charcoal-800 mb-1"
                      >
                        Optional Monthly Meal Cost (₹ INR / month)
                      </label>
                      <input
                        id={`${fid}-mealcost`}
                        type="number"
                        value={optionalMealCost}
                        onChange={(e) => setOptionalMealCost(Number(e.target.value))}
                        className="w-full sm:w-48 min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-200 text-base sm:text-sm bg-white"
                        placeholder="e.g. 3000"
                        min="0"
                      />
                      <span className="text-caption text-charcoal-500 mt-1 block">
                        Will be listed as an optional add-on. Will not be counted twice if already
                        included in rent.
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Title & Setup */}
              <div>
                <label
                  htmlFor={`${fid}-title`}
                  className="block text-footnote font-semibold text-charcoal-800 mb-1"
                >
                  Listing Title *
                </label>
                <input
                  id={`${fid}-title`}
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    listingIntent === 'family_stays'
                      ? 'e.g. Warm Family Home with Home-Cooked Food in DLF Phase 2'
                      : listingIntent === 'entire_flats'
                        ? 'e.g. Sunny 2BHK Independent Apartment in Sector 43'
                        : 'e.g. Spacious Private Bedroom in Shared Apartment'
                  }
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-charcoal-200 text-base sm:text-sm focus:border-forest-600"
                  required
                />
              </div>

              {/* Nationwide Location Method Selection */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p
                    id={`${fid}-location`}
                    className="block text-sm font-semibold text-charcoal-900"
                  >
                    2. Pan-India Location *
                  </p>
                  <span className="text-caption text-charcoal-400">
                    Works across all Indian states & cities
                  </span>
                </div>

                <div
                  role="group"
                  aria-labelledby={`${fid}-location`}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3"
                >
                  {/* Option A: Use Current Location */}
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    aria-pressed={locationMode === 'gps'}
                    disabled={gpsLoading}
                    className={`min-h-[44px] flex items-center justify-center space-x-2 p-3 rounded-2xl border text-xs font-semibold transition-colors ${
                      locationMode === 'gps'
                        ? 'bg-forest-50 border-forest-600 text-forest-800'
                        : 'bg-white border-charcoal-200 text-charcoal-700 hover:border-charcoal-300'
                    }`}
                  >
                    <Navigation className="w-4 h-4 text-forest-600" />
                    <span>
                      {gpsLoading ? 'Detecting GPS...' : 'Option A: Use Current Location'}
                    </span>
                  </button>

                  {/* Option B: Manual Entry */}
                  <button
                    type="button"
                    onClick={() => setLocationMode('manual')}
                    aria-pressed={locationMode === 'manual'}
                    className={`min-h-[44px] flex items-center justify-center space-x-2 p-3 rounded-2xl border text-xs font-semibold transition-colors ${
                      locationMode === 'manual'
                        ? 'bg-forest-50 border-forest-600 text-forest-800'
                        : 'bg-white border-charcoal-200 text-charcoal-700 hover:border-charcoal-300'
                    }`}
                  >
                    <MapPin className="w-4 h-4 text-charcoal-600" />
                    <span>Option B: Select Manually</span>
                  </button>
                </div>

                {/* Always in the DOM, so screen readers announce each GPS update. */}
                <div role="status" aria-live="polite">
                  {gpsMessage && (
                    <div className="mb-3 text-xs bg-ivory-200 p-2.5 rounded-xl text-charcoal-700">
                      {gpsMessage}
                    </div>
                  )}
                </div>

                {/* Structured Location Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor={`${fid}-state`}
                      className="block text-footnote font-semibold text-charcoal-700 mb-1"
                    >
                      State / Union Territory
                    </label>
                    <select
                      id={`${fid}-state`}
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-200 text-base sm:text-sm bg-white"
                    >
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor={`${fid}-city`}
                      className="block text-footnote font-semibold text-charcoal-700 mb-1"
                    >
                      City
                    </label>
                    <input
                      id={`${fid}-city`}
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Gurugram, New Delhi, Bengaluru, Mumbai, Pune"
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-200 text-base sm:text-sm"
                      required
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`${fid}-locality`}
                      className="block text-footnote font-semibold text-charcoal-700 mb-1"
                    >
                      Locality / Sector
                    </label>
                    <input
                      id={`${fid}-locality`}
                      type="text"
                      value={locality}
                      onChange={(e) => setLocality(e.target.value)}
                      placeholder="e.g. DLF Phase 4, Koramangala, Indiranagar, Saket"
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-200 text-base sm:text-sm"
                      required
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`${fid}-pin`}
                      className="block text-footnote font-semibold text-charcoal-700 mb-1"
                    >
                      PIN Code
                    </label>
                    <input
                      id={`${fid}-pin`}
                      type="text"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      placeholder="e.g. 122002"
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-200 text-base sm:text-sm"
                    />
                  </div>
                </div>

                <div className="mt-3">
                  <label
                    htmlFor={`${fid}-address`}
                    className="block text-footnote font-semibold text-charcoal-700 mb-1"
                  >
                    Landmark / Nearest Metro or Transit *
                  </label>
                  <input
                    id={`${fid}-address`}
                    type="text"
                    value={addressShort}
                    onChange={(e) => setAddressShort(e.target.value)}
                    placeholder="e.g. 5 mins walk to Rapid Metro Phase 1, near Galleria Market"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-charcoal-200 text-base sm:text-sm"
                    required
                  />
                </div>

                {/* Address Privacy Notice */}
                <p className="mt-2 text-caption text-charcoal-400 flex items-center space-x-1.5">
                  <span className="font-semibold text-forest-700">Privacy Masking:</span>
                  <span>
                    Door & flat numbers are never exposed publicly. Prospective tenants only see
                    verified locality & landmarks.
                  </span>
                </p>
              </div>

              {/* Room setup & furnishings */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div>
                  <label
                    htmlFor={`${fid}-ptype`}
                    className="block text-footnote font-semibold text-charcoal-800 mb-1"
                  >
                    Property Type
                  </label>
                  <select
                    id={`${fid}-ptype`}
                    value={propertyType}
                    onChange={(e) => setPropertyType(e.target.value as PropertyType)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-200 text-base sm:text-sm bg-white"
                  >
                    <option value="apartment">Apartment</option>
                    <option value="builder_floor">Builder Floor</option>
                    <option value="gated_society">Gated Society</option>
                    <option value="villa">Independent Villa</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`${fid}-room`}
                    className="block text-footnote font-semibold text-charcoal-800 mb-1"
                  >
                    Room Setup
                  </label>
                  <select
                    id={`${fid}-room`}
                    value={roomType}
                    onChange={(e) => setRoomType(e.target.value as RoomType)}
                    disabled={listingIntent === 'entire_flats'}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-200 text-base sm:text-sm bg-white disabled:bg-ivory-200"
                  >
                    {listingIntent !== 'entire_flats' && (
                      <option value="private_room">Private Room</option>
                    )}
                    {listingIntent !== 'entire_flats' && (
                      <option value="shared_room">Shared Room</option>
                    )}
                    {listingIntent !== 'family_stays' && (
                      <option value="entire_flat">Entire Flat</option>
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`${fid}-furnish`}
                    className="block text-footnote font-semibold text-charcoal-800 mb-1"
                  >
                    Furnishing
                  </label>
                  <select
                    id={`${fid}-furnish`}
                    value={furnishing}
                    onChange={(e) => setFurnishing(e.target.value as FurnishingStatus)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-200 text-base sm:text-sm bg-white"
                  >
                    <option value="fully_furnished">Fully Furnished</option>
                    <option value="semi_furnished">Semi Furnished</option>
                    <option value="unfurnished">Unfurnished</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor={`${fid}-beds`}
                    className="block text-footnote font-semibold text-charcoal-800 mb-1"
                  >
                    Total Bedrooms
                  </label>
                  <select
                    id={`${fid}-beds`}
                    value={bedrooms}
                    onChange={(e) => setBedrooms(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-200 text-base sm:text-sm bg-white"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} Bedroom{n > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor={`${fid}-baths`}
                    className="block text-footnote font-semibold text-charcoal-800 mb-1"
                  >
                    Total Bathrooms
                  </label>
                  <select
                    id={`${fid}-baths`}
                    value={bathrooms}
                    onChange={(e) => setBathrooms(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-200 text-base sm:text-sm bg-white"
                  >
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {n} Bath{n > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: FINANCIAL TRANSPARENCY */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="bg-sand-50 border border-sand-200 rounded-2xl p-4 text-xs text-charcoal-700">
                <span className="font-bold block text-forest-800 mb-1">
                  Aashvo Radical Cost Transparency:
                </span>
                Every monthly charge and one-time move-in expense entered here will be rendered in
                the tenant outlay calculator. No unlisted fees may be charged.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor={`${fid}-rent`}
                    className="block text-footnote font-semibold text-charcoal-800 mb-1"
                  >
                    Monthly Rent (₹ INR / month) *
                  </label>
                  <input
                    id={`${fid}-rent`}
                    type="number"
                    value={rent}
                    onChange={(e) => setRent(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-charcoal-200 text-base sm:text-sm font-semibold"
                    required
                  />
                  {listingIntent === 'family_stays' && mealsOffered === 'included' && (
                    <span className="text-caption text-forest-700 font-medium mt-1 block">
                      ✓ Includes all daily meals. Food cost is already covered in this monthly rent.
                    </span>
                  )}
                </div>

                <div>
                  <label
                    htmlFor={`${fid}-deposit`}
                    className="block text-footnote font-semibold text-charcoal-800 mb-1"
                  >
                    Refundable Security Deposit (₹ INR) *
                  </label>
                  <input
                    id={`${fid}-deposit`}
                    type="number"
                    value={deposit}
                    onChange={(e) => setDeposit(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-charcoal-200 text-base sm:text-sm font-semibold"
                    required
                  />
                  <span className="text-caption text-charcoal-400 mt-1 block">
                    One-time move-in cost, 100% refundable upon vacate.
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor={`${fid}-maint`}
                    className="block text-footnote font-semibold text-charcoal-800 mb-1"
                  >
                    Society Maintenance (₹ INR / month)
                  </label>
                  <input
                    id={`${fid}-maint`}
                    type="number"
                    value={maintenance}
                    onChange={(e) => setMaintenance(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-charcoal-200 text-base sm:text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`${fid}-elec`}
                    className="block text-footnote font-semibold text-charcoal-800 mb-1"
                  >
                    Electricity Rate (₹ / unit as per meter)
                  </label>
                  <input
                    id={`${fid}-elec`}
                    type="number"
                    step="0.5"
                    value={electricityPerUnit}
                    onChange={(e) => setElectricityPerUnit(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-charcoal-200 text-base sm:text-sm"
                  />
                  <span className="text-caption text-charcoal-400 mt-1 block">
                    Meter unit rate or 0 if included in rent
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: AMENITIES & RULES */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <p
                  id={`${fid}-amenities`}
                  className="block text-footnote font-semibold text-charcoal-800 mb-2"
                >
                  Select Included Amenities
                </p>
                <div
                  role="group"
                  aria-labelledby={`${fid}-amenities`}
                  className="grid grid-cols-2 sm:grid-cols-3 gap-2"
                >
                  {AVAILABLE_AMENITIES.map((amenity) => (
                    <button
                      type="button"
                      key={amenity}
                      onClick={() => toggleAmenity(amenity)}
                      aria-pressed={selectedAmenities.includes(amenity)}
                      className={`min-h-[44px] text-xs px-3 py-2 rounded-xl text-left border flex items-center justify-between transition-colors ${
                        selectedAmenities.includes(amenity)
                          ? 'bg-forest-50 border-forest-600 text-forest-800 font-semibold'
                          : 'bg-white border-charcoal-200 text-charcoal-600 hover:border-charcoal-300'
                      }`}
                    >
                      <span className="truncate">{amenity}</span>
                      {selectedAmenities.includes(amenity) && (
                        <Check className="w-3.5 h-3.5 text-forest-600" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor={`${fid}-gender`}
                    className="block text-footnote font-semibold text-charcoal-800 mb-1"
                  >
                    Gender Preference
                  </label>
                  <select
                    id={`${fid}-gender`}
                    value={genderPreference}
                    onChange={(e) => setGenderPreference(e.target.value as GenderPreference)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-200 text-base sm:text-sm bg-white"
                  >
                    <option value="any">Any / Open</option>
                    <option value="female_only">Female Only</option>
                    <option value="male_only">Male Only</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`${fid}-avail`}
                    className="block text-footnote font-semibold text-charcoal-800 mb-1"
                  >
                    Available From
                  </label>
                  <input
                    id={`${fid}-avail`}
                    type="text"
                    value={availableFrom}
                    onChange={(e) => setAvailableFrom(e.target.value)}
                    placeholder="e.g. Immediately or 1st Nov"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-200 text-base sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor={`${fid}-desc`}
                  className="block text-footnote font-semibold text-charcoal-800 mb-1"
                >
                  Detailed Description & House Atmosphere
                </label>
                <textarea
                  id={`${fid}-desc`}
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    listingIntent === 'family_stays'
                      ? 'Describe your family background, food routines, meal preparation, room furnishing, and house guidelines...'
                      : 'Describe the room, furniture, sunlight, flatmate vibe, and neighborhood perks...'
                  }
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-charcoal-200 text-base sm:text-sm"
                />
              </div>
            </div>
          )}

          {/* STEP 4: PHOTOS */}
          {step === 4 && (
            <div className="space-y-5">
              <p className="text-xs text-charcoal-500">
                Aashvo listings require authentic photos of the bedroom, living space, washroom, and
                kitchen.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {images.map((img, i) => (
                  <div
                    key={i}
                    className="relative aspect-[4/3] rounded-2xl overflow-hidden border border-charcoal-200 bg-ivory-200"
                  >
                    <img src={img} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                      aria-label={`Remove photo ${i + 1}`}
                      className="absolute top-2 right-2 p-1.5 bg-charcoal-900/70 text-white rounded-full hover:bg-danger transition-colors after:absolute after:-inset-2 after:content-['']"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-2xl border border-dashed border-charcoal-300 bg-ivory-50/70 space-y-2">
                <label className="min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-charcoal-200 rounded-xl text-sm font-semibold text-charcoal-800 hover:bg-ivory-100 cursor-pointer transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-forest-700">
                  <Upload className="w-4 h-4 text-forest-700" />
                  <span>
                    {isUploadingPhoto
                      ? 'Uploading photo...'
                      : 'Upload Property Photos (JPG, PNG, WEBP • max 5MB)'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={isUploadingPhoto}
                    onChange={handlePhotoFileUpload}
                    className="sr-only"
                  />
                </label>
                {photoUploadError && (
                  <p role="alert" className="text-sm text-danger font-medium">
                    {photoUploadError}
                  </p>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <input
                  type="url"
                  aria-label="Photo URL"
                  value={customImageUrl}
                  onChange={(e) => setCustomImageUrl(e.target.value)}
                  placeholder="Paste direct image URL (or use curated presets below)..."
                  className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl border border-charcoal-200 text-base sm:text-sm"
                />
                <button
                  type="button"
                  onClick={handleAddCustomImage}
                  className="min-h-[44px] shrink-0 px-4 py-2 bg-charcoal-800 text-white rounded-xl text-sm font-semibold hover:bg-charcoal-900 transition-colors"
                >
                  Add Photo
                </button>
              </div>

              <div className="pt-2">
                <span className="text-caption text-charcoal-400 block mb-1.5 font-medium">
                  Add Architectural Sample Photos:
                </span>
                <div className="flex gap-2">
                  {SAMPLE_PHOTO_PRESETS.map((p, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setImages((prev) => [...prev, p])}
                      className="min-h-[44px] text-xs bg-ivory-200 hover:bg-ivory-300 px-3 rounded-xl text-charcoal-700 font-medium transition-colors"
                    >
                      + Preset {idx + 1}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: PROVIDER IDENTITY & FAMILY STAY VERIFICATION */}
          {step === 5 && (
            <div className="space-y-5">
              <div>
                <p
                  id={`${fid}-provider`}
                  className="block text-footnote font-semibold text-charcoal-800 mb-2"
                >
                  What is your relationship to this property? *
                </p>
                <div
                  role="group"
                  aria-labelledby={`${fid}-provider`}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-3"
                >
                  <button
                    type="button"
                    aria-pressed={providerType === 'owner'}
                    onClick={() => {
                      setProviderType('owner');
                      setBrokerageFee(0);
                    }}
                    className={`p-4 rounded-2xl border text-left transition-colors ${
                      providerType === 'owner'
                        ? 'border-forest-600 bg-forest-50/70 ring-1 ring-forest-600'
                        : 'border-charcoal-200 bg-white hover:border-charcoal-300'
                    }`}
                  >
                    <span className="font-serif font-bold text-sm text-forest-800 block">
                      {listingIntent === 'family_stays' ? 'Resident Host Family' : 'Direct Owner'}
                    </span>
                    <span className="text-caption text-charcoal-500 mt-1 block">
                      {listingIntent === 'family_stays'
                        ? 'We live here full-time. ₹0 brokerage.'
                        : 'I own the property. ₹0 brokerage guarantee.'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={listingIntent === 'family_stays'}
                    aria-pressed={providerType === 'tenant_flatmate'}
                    onClick={() => {
                      setProviderType('tenant_flatmate');
                      setBrokerageFee(0);
                    }}
                    className={`p-4 rounded-2xl border text-left transition-colors ${
                      providerType === 'tenant_flatmate'
                        ? 'border-forest-600 bg-forest-50/70 ring-1 ring-forest-600'
                        : 'border-charcoal-200 bg-white hover:border-charcoal-300'
                    } ${listingIntent === 'family_stays' ? 'opacity-40 cursor-not-allowed' : ''}`}
                  >
                    <span className="font-serif font-bold text-sm text-charcoal-900 block">
                      Current Flatmate
                    </span>
                    <span className="text-caption text-charcoal-500 mt-1 block">
                      I live here and am replacing a flatmate.
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={listingIntent === 'family_stays'}
                    onClick={() => setProviderType('verified_manager')}
                    aria-pressed={providerType === 'verified_manager'}
                    className={`p-4 rounded-2xl border text-left transition-colors ${
                      providerType === 'verified_manager'
                        ? 'border-forest-600 bg-forest-50/70 ring-1 ring-forest-600'
                        : 'border-charcoal-200 bg-white hover:border-charcoal-300'
                    } ${listingIntent === 'family_stays' ? 'opacity-40 cursor-not-allowed' : ''}`}
                  >
                    <span className="font-serif font-bold text-sm text-charcoal-900 block">
                      Manager / Broker
                    </span>
                    <span className="text-caption text-charcoal-500 mt-1 block">
                      {listingIntent === 'family_stays'
                        ? 'Not permitted for Family Stays'
                        : 'Professional managing on owner behalf.'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Family Stay Co-living Declaration */}
              {listingIntent === 'family_stays' && (
                <div className="p-4 bg-forest-50/90 rounded-2xl border border-forest-300 flex items-start space-x-3">
                  <input
                    type="checkbox"
                    id="family-declaration-checkbox"
                    checked={familyDeclarationAgreed}
                    onChange={(e) => setFamilyDeclarationAgreed(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded accent-forest-700 cursor-pointer"
                  />
                  <label
                    htmlFor="family-declaration-checkbox"
                    className="text-sm text-forest-900 leading-relaxed cursor-pointer font-medium"
                  >
                    Resident Family Legal Certification: I solemnly swear that my family actually
                    lives inside this home as our primary residence. I understand that non-resident
                    landlords, commercial boarding house operators, and brokers will be permanently
                    blacklisted.
                  </label>
                </div>
              )}

              {providerType === 'verified_manager' && listingIntent !== 'family_stays' && (
                <div className="bg-sand-50 border border-sand-200 rounded-2xl p-4">
                  <label
                    htmlFor={`${fid}-brokerage`}
                    className="block text-footnote font-semibold text-charcoal-900 mb-1"
                  >
                    Declared Brokerage / Service Charge (₹ INR) *
                  </label>
                  <input
                    id={`${fid}-brokerage`}
                    type="number"
                    value={brokerageFee}
                    onChange={(e) => setBrokerageFee(Number(e.target.value))}
                    placeholder="e.g. 5000"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-sand-300 bg-white text-base sm:text-sm"
                    required
                  />
                  <span className="text-caption text-charcoal-700 mt-1 block">
                    Must be transparently displayed. Concealing charges leads to instant
                    blacklisting.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor={`${fid}-pname`}
                    className="block text-footnote font-semibold text-charcoal-800 mb-1"
                  >
                    {listingIntent === 'family_stays'
                      ? 'Host Family Contact Name'
                      : 'Your Full Name'}
                  </label>
                  <input
                    id={`${fid}-pname`}
                    type="text"
                    value={providerName}
                    onChange={(e) => setProviderName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-charcoal-200 text-base sm:text-sm"
                    placeholder="e.g. Meenakshi & S.K. Rao"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor={`${fid}-pphone`}
                    className="block text-footnote font-semibold text-charcoal-800 mb-1"
                  >
                    Contact Phone (Masked for privacy)
                  </label>
                  <input
                    id={`${fid}-pphone`}
                    type="tel"
                    autoComplete="tel"
                    value={providerContact}
                    onChange={(e) => setProviderContact(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-charcoal-200 text-base sm:text-sm"
                    required
                  />
                </div>
              </div>

              <div className="p-4 bg-ivory-100 rounded-2xl border border-charcoal-200/60 flex items-start space-x-3">
                <input
                  type="checkbox"
                  id="declaration-checkbox"
                  checked={declarationAgreed}
                  onChange={(e) => setDeclarationAgreed(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded accent-forest-600 cursor-pointer"
                />
                <label
                  htmlFor="declaration-checkbox"
                  className="text-sm text-charcoal-700 leading-relaxed cursor-pointer"
                >
                  I solemnly declare that all photographs, rental amounts (
                  <strong>{formatINR(rent)}</strong>), deposit conditions, and meal arrangements are
                  authentic and truthful. I agree to keep this listing updated and re-confirm
                  availability every 14 days.
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Wizard Footer Controls */}
        <div className="shrink-0 px-4 sm:px-6 py-3 border-t border-charcoal-900/10 flex flex-wrap items-center justify-between gap-2 bg-white">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((prev) => prev - 1)}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-charcoal-600 hover:text-charcoal-900 rounded-xl hover:bg-ivory-200 transition-colors flex items-center space-x-1"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          ) : (
            <div />
          )}

          {step < 5 ? (
            <div className="ml-auto flex items-center space-x-2">
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={isSubmitting}
                className="min-h-[44px] px-4 py-2 border border-charcoal-200 hover:bg-ivory-100 text-charcoal-700 text-sm font-semibold rounded-xl transition-colors disabled:opacity-50"
              >
                Save Draft
              </button>
              <button
                type="button"
                onClick={handleNextStep}
                className="min-h-[44px] px-6 py-2.5 bg-forest-700 hover:bg-forest-800 text-white text-sm font-semibold rounded-xl shadow-sm transition-colors flex items-center space-x-1.5"
              >
                <span>Continue to Step {step + 1}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="ml-auto flex items-center space-x-2">
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={isSubmitting}
                className="min-h-[44px] px-4 py-2.5 border border-charcoal-200 hover:bg-ivory-100 text-charcoal-700 text-sm font-semibold rounded-xl transition-colors disabled:opacity-50"
              >
                Save as Draft
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="min-h-[44px] px-6 py-2.5 bg-forest-700 hover:bg-forest-800 text-white text-sm font-semibold rounded-xl shadow-md transition-colors flex items-center space-x-2 disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4 text-sand-300" />
                <span>{isSubmitting ? 'Submitting Listing...' : 'Publish Listing on Aashvo'}</span>
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
