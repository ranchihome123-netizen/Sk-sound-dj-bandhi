import React, { useState, useRef, useEffect } from 'react';
import { Booking, BookingItem, DiscountCode, EventDuration, EventType, PriceCategoryMeta, UserRole, DJRatePlan } from '../types';
import { 
  Calendar, 
  MapPin, 
  QrCode, 
  FileText, 
  PlusCircle, 
  Search, 
  CheckCircle, 
  Camera,
  Upload,
  X,
  Plus,
  Minus,
  Layers,
  Tag,
  CreditCard,
  Banknote,
  AlertCircle,
  Edit3,
  Gift,
  XCircle,
  Mic,
  MicOff,
  Music2,
  Lightbulb,
  Utensils,
  Armchair,
  Shirt,
  User,
  Phone,
  Check,
  ChevronRight,
  Navigation,
  ArrowLeft,
  ArrowRight,
  ExternalLink
} from 'lucide-react';
import { RATE_PLAN_IMAGES } from '../data/initialData';
import { parseVoiceBookingCommand } from '../utils/voiceBookingParser';
import {
  PRICE_CATEGORIES,
  PriceCategoryKey,
  getCategoryLabel,
  resolveRateCategory
} from '../utils/rateCategories';
import { DateRangeCalendarModal, getMinBookableDateStr, isBookableDate } from './DateRangeCalendarModal';
import { evaluateDiscountCode } from '../utils/discountUtils';
import { canCustomerEditBooking, buildCustomerEditSummary } from '../utils/bookingUtils';
import {
  calculateBookingReward,
  getBookingRewardEarned,
  getCustomerRewardSummary
} from '../utils/rewardUtils';

interface CustomerBookingProps {
  bookings: Booking[];
  currentUserRole?: UserRole;
  currentUserId?: string;
  currentUserName?: string;
  currentUserMobile?: string;
  rewardPercent?: number;
  ratePlans?: DJRatePlan[];
  categories?: PriceCategoryMeta[];
  discountCodes?: DiscountCode[];
  editingBooking?: Booking | null;
  isModalOpen?: boolean;
  preselectedPlan?: DJRatePlan | null;
  preselectedCouponCode?: string;
  openPaperSlipNonce?: number;
  showLedger?: boolean;
  initialStep?: 1 | 2 | 3;
  onCloseLedger?: () => void;
  onOpenModal?: () => void;
  onCloseModal?: () => void;
  onStartEditBooking?: (booking: Booking) => void;
  onCancelEditBooking?: () => void;
  onUpdateCustomerBooking?: (updatedBooking: Booking) => void;
  onCancelBooking?: (bookingId: string) => void;
  onAddNewBooking: (booking: Booking, autoOpenQrAmount?: number) => void;
  onOpenUPIForBooking: (booking: Booking, amount: number) => void;
  onViewSlip: (booking: Booking) => void;
  lang?: 'hi' | 'en';
}

export const CustomerBooking: React.FC<CustomerBookingProps> = ({
  bookings,
  currentUserRole = 'customer',
  currentUserId,
  currentUserName = '',
  currentUserMobile = '',
  rewardPercent = 5,
  ratePlans = [],
  categories = PRICE_CATEGORIES,
  discountCodes = [],
  editingBooking = null,
  isModalOpen = false,
  preselectedPlan = null,
  preselectedCouponCode = '',
  openPaperSlipNonce = 0,
  showLedger = true,
  initialStep = 1,
  onCloseLedger,
  onOpenModal,
  onCloseModal,
  onStartEditBooking,
  onCancelEditBooking,
  onUpdateCustomerBooking,
  onCancelBooking,
  onAddNewBooking,
  onOpenUPIForBooking,
  onViewSlip
}) => {
  const [internalModalOpen, setInternalModalOpen] = useState(false);
  const [bookingCategory, setBookingCategory] = useState<PriceCategoryKey>(categories[0]?.key || 'dj');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'confirmed' | 'utr_submitted' | 'pending_payment' | 'quote_pending' | 'cancelled'>('all');
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  
  // Image Viewer Modal state
  const [viewingPhotoUrl, setViewingPhotoUrl] = useState<string | null>(null);

  // Touch Calendar Modal state
  const [calendarModalOpen, setCalendarModalOpen] = useState(false);

  // Form Error & Success Banner state
  const [formError, setFormError] = useState('');
  const [editSavedBanner, setEditSavedBanner] = useState<{ booking: Booking; message: string } | null>(null);

  // Form State
  const [customerName, setCustomerName] = useState(currentUserName || '');
  const [customerPhone, setCustomerPhone] = useState(currentUserMobile || '');
  const [eventDate, setEventDate] = useState('');
  const [eventEndDate, setEventEndDate] = useState('');
  const [totalDays, setTotalDays] = useState<number>(1);
  const [eventType, setEventType] = useState<EventType>('custom_items');
  const [location, setLocation] = useState('');
  const [exactLocation, setExactLocation] = useState('');
  const [locationCoords, setLocationCoords] = useState<{ lat: number; lng: number } | undefined>(undefined);
  const [locationMapUrl, setLocationMapUrl] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [specialNotes, setSpecialNotes] = useState('');

  // Payment Mode, Discount Code & Reward Wallet state
  const [paymentMode, setPaymentMode] = useState<'UPI' | 'Cash'>('UPI');
  const [discountCodeInput, setDiscountCodeInput] = useState('');
  const [appliedDiscountCode, setAppliedDiscountCode] = useState('');
  const [discountError, setDiscountError] = useState('');
  const [applyReward, setApplyReward] = useState<boolean>(true);
  const [rewardBanner, setRewardBanner] = useState<{
    bookingNumber: string;
    earned: number;
    used: number;
  } | null>(null);

  // Pcs quantities map: planId -> qty (Starts empty — no auto-selected items)
  const [itemQuantities, setItemQuantities] = useState<Record<string, number>>({});

  // Requirement Photo / Copy list state
  const [requirementPhoto, setRequirementPhoto] = useState<string>('');
  const [requirementItemsText, setRequirementItemsText] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const paperSlipSectionRef = useRef<HTMLDivElement>(null);
  const formBodyRef = useRef<HTMLDivElement>(null);
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

  // Voice Mic state
  const [isListening, setIsListening] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<{
    text: string;
    type: 'info' | 'success' | 'error';
  } | null>(null);
  const speechRecognitionRef = useRef<any>(null);

  const modalVisible = isModalOpen || internalModalOpen || !!editingBooking;

  const openBookingPopup = () => {
    setFormError('');
    if (onOpenModal) {
      onOpenModal();
    } else {
      setInternalModalOpen(true);
    }
  };

  const stopVoiceRecognition = () => {
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch {
        // Ignore already-stopped errors
      }
      speechRecognitionRef.current = null;
    }
    setIsListening(false);
  };

  useEffect(() => {
    return () => {
      stopVoiceRecognition();
    };
  }, []);

  const closeBookingPopup = () => {
    stopVoiceRecognition();
    setVoiceFeedback(null);
    setInternalModalOpen(false);
    if (onCloseModal) {
      onCloseModal();
    }
    resetFormToBlank();
    if (editingBooking && onCancelEditBooking) {
      onCancelEditBooking();
    }
  };

  useEffect(() => {
    const handleBackClose = (e: Event) => {
      if (viewingPhotoUrl) {
        e.preventDefault();
        setViewingPhotoUrl(null);
        return;
      }
      if (calendarModalOpen) {
        e.preventDefault();
        setCalendarModalOpen(false);
        return;
      }
      if (modalVisible && currentStep > 1) {
        e.preventDefault();
        setFormError('');
        setCurrentStep((prev) => (prev === 3 ? 2 : 1));
        return;
      }
      if (internalModalOpen) {
        e.preventDefault();
        closeBookingPopup();
      }
    };
    window.addEventListener('sk-close-child-modal', handleBackClose);
    return () => window.removeEventListener('sk-close-child-modal', handleBackClose);
  }, [viewingPhotoUrl, calendarModalOpen, internalModalOpen, modalVisible, currentStep]);

  const resetFormToBlank = () => {
    setCustomerName(currentUserName || '');
    setCustomerPhone(currentUserMobile || '');
    setEventDate('');
    setEventEndDate('');
    setTotalDays(1);
    setEventType('custom_items');
    setLocation('');
    setExactLocation('');
    setLocationCoords(undefined);
    setLocationMapUrl('');
    setGpsLoading(false);
    setGpsError('');
    setSpecialNotes('');
    setPaymentMode('UPI');
    setDiscountCodeInput('');
    setAppliedDiscountCode('');
    setDiscountError('');
    setApplyReward(true);
    setItemQuantities({});
    setRequirementPhoto('');
    setRequirementItemsText('');
    setFormError('');
    setCurrentStep(1);
  };

  // Apply external preselected plan or coupon when big modal opens
  useEffect(() => {
    if (!isModalOpen || editingBooking) return;

    setCurrentStep(1);
    if (preselectedPlan) {
      if (preselectedPlan.isOwnerQuoted) {
        if (preselectedPlan.id === 'rate_wedding') setEventType('wedding');
        else if (preselectedPlan.id === 'rate_party') setEventType('party');
      } else {
        setEventType('custom_items');
        setBookingCategory(resolveRateCategory(preselectedPlan, categories));
        setItemQuantities((prev) => ({
          ...prev,
          [preselectedPlan.id]: Math.max(1, prev[preselectedPlan.id] || 0)
        }));
      }
    } else {
      setEventType('custom_items');
    }

    if (preselectedCouponCode) {
      setDiscountCodeInput(preselectedCouponCode.toUpperCase());
      setAppliedDiscountCode(preselectedCouponCode.toUpperCase());
      setDiscountError('');
    }
  }, [isModalOpen, preselectedPlan, preselectedCouponCode, editingBooking, categories]);

  useEffect(() => {
    if (openPaperSlipNonce > 0 && modalVisible && currentStep === 2) {
      setTimeout(() => {
        paperSlipSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    }
  }, [openPaperSlipNonce, modalVisible, currentStep]);

  // Pre-fill form whenever editingBooking is selected
  useEffect(() => {
    if (!editingBooking) return;
    setFormError('');
    setEditSavedBanner(null);
    setRewardBanner(null);
    setCurrentStep(initialStep);
    setCustomerName(editingBooking.customerName);
    setCustomerPhone(editingBooking.customerPhone);
    setEventDate(editingBooking.eventDate);
    setEventEndDate(editingBooking.eventEndDate || editingBooking.eventDate);
    setTotalDays(editingBooking.totalDays || 1);
    setEventType(editingBooking.eventType);
    setLocation(editingBooking.location);
    setExactLocation(editingBooking.exactLocation || '');
    setLocationCoords(editingBooking.locationCoords);
    setLocationMapUrl(editingBooking.locationMapUrl || '');
    setGpsError('');
    setSpecialNotes(editingBooking.specialNotes || '');
    setPaymentMode(editingBooking.paymentMode || 'UPI');
    setDiscountCodeInput(editingBooking.discountCode || '');
    setAppliedDiscountCode(editingBooking.discountCode || '');
    setDiscountError('');
    setApplyReward(
      Boolean(editingBooking.rewardUsed && editingBooking.rewardUsed > 0) ||
      Boolean(editingBooking.applyAvailableRewardOnQuote)
    );
    setRequirementPhoto(editingBooking.requirementPhoto || '');
    setRequirementItemsText(editingBooking.requirementItemsText || '');

    const nextQtyMap: Record<string, number> = {};
    if (editingBooking.selectedItems && editingBooking.selectedItems.length > 0) {
      editingBooking.selectedItems.forEach((it) => {
        if (it.id !== 'rate_birthday') {
          nextQtyMap[it.id] = it.qty;
        }
      });
    }
    setItemQuantities(nextQtyMap);
  }, [editingBooking, initialStep]);

  // Filter equipment plans across all categories (DJ, Light, Utensils, Table-Chair, Clothes, Custom)
  const equipmentPlans = ratePlans.filter(
    (p) => !p.isOwnerQuoted && p.category !== 'event'
  );
  const birthdayPlan = ratePlans.find((p) => p.id === 'rate_birthday');
  const birthdayPrice = birthdayPlan ? birthdayPlan.price : 6000;

  const activeBookingCategoryKey = categories.some((c) => c.key === bookingCategory)
    ? bookingCategory
    : (categories[0]?.key || 'dj');

  const categoryEquipmentPlans = equipmentPlans.filter(
    (plan) => resolveRateCategory(plan, categories) === activeBookingCategoryKey
  );

  const getBookingCategoryIcon = (cat: PriceCategoryKey, className = 'w-4 h-4 text-amber-400') => {
    switch (cat) {
      case 'light':
        return <Lightbulb className={className} />;
      case 'utensils':
        return <Utensils className={className} />;
      case 'table_chair':
        return <Armchair className={className} />;
      case 'clothes':
        return <Shirt className={className} />;
      case 'dj':
      default:
        return <Music2 className={className} />;
    }
  };

  const isCustomPhoto = !!requirementPhoto;
  const isOwnerQuotedEvent = eventType === 'wedding' || eventType === 'party' || isCustomPhoto;

  // Calculate total from selected items or Birthday Party
  const selectedBookingItems: BookingItem[] = [];
  if (!isOwnerQuotedEvent) {
    if (eventType === 'birthday') {
      selectedBookingItems.push({
        id: 'rate_birthday',
        name: 'Birthday Party (Only Night)',
        qty: 1,
        unitPrice: birthdayPrice,
        unitLabel: 'Only Night',
        subtotal: birthdayPrice
      });
    }

    equipmentPlans.forEach((plan) => {
      const qty = itemQuantities[plan.id] || 0;
      if (qty > 0) {
        selectedBookingItems.push({
          id: plan.id,
          name: plan.nameEn || plan.nameHi,
          qty,
          unitPrice: plan.price,
          unitLabel: plan.unitLabel || 'Per Pc',
          subtotal: qty * plan.price
        });
      }
    });
  }

  const calculatedTotal = isOwnerQuotedEvent
    ? 0
    : selectedBookingItems.reduce((sum, item) => sum + item.subtotal, 0);

  // Evaluate currently applied Discount Code live against Payment Mode & Subtotal
  const activeDiscountEval = appliedDiscountCode
    ? evaluateDiscountCode(
        appliedDiscountCode,
        discountCodes,
        calculatedTotal,
        paymentMode,
        isOwnerQuotedEvent
      )
    : null;

  const effectiveDiscountCode = activeDiscountEval?.valid
    ? activeDiscountEval.discountCodeObj?.code
    : undefined;
  const effectiveDiscountAmount =
    !isOwnerQuotedEvent && activeDiscountEval?.valid ? activeDiscountEval.discountAmount : 0;

  // Reward Wallet evaluation for this customer
  const rewardSummary = getCustomerRewardSummary(
    bookings,
    currentUserId,
    customerPhone || currentUserMobile,
    editingBooking?.id,
    rewardPercent
  );
  const afterDiscountTotal = isOwnerQuotedEvent
    ? 0
    : Math.max(0, calculatedTotal - effectiveDiscountAmount);
  const appliedRewardAmount =
    !isOwnerQuotedEvent && applyReward && rewardSummary.availableReward > 0
      ? Math.min(rewardSummary.availableReward, afterDiscountTotal)
      : 0;

  const finalTotal = isOwnerQuotedEvent
    ? 0
    : Math.max(0, afterDiscountTotal - appliedRewardAmount);
  const currentBookingRewardEarned = isOwnerQuotedEvent
    ? 0
    : calculateBookingReward(finalTotal, rewardPercent);

  const handleApplyDiscount = (codeOverride?: string) => {
    const targetCode = (codeOverride ?? discountCodeInput).trim().toUpperCase();
    setDiscountError('');
    if (!targetCode) return;

    const matchedObj = discountCodes.find((d) => d.code.toUpperCase() === targetCode);
    const nextPaymentMode =
      matchedObj && matchedObj.paymentModeScope !== 'ALL'
        ? matchedObj.paymentModeScope
        : paymentMode;
    if (nextPaymentMode !== paymentMode) {
      setPaymentMode(nextPaymentMode);
    }

    const res = evaluateDiscountCode(
      targetCode,
      discountCodes,
      calculatedTotal,
      nextPaymentMode,
      isOwnerQuotedEvent
    );
    if (!res.valid || !res.discountCodeObj) {
      setDiscountError(res.error || 'अमान्य डिस्काउंट कोड।');
      setAppliedDiscountCode('');
      setDiscountCodeInput(targetCode);
      return;
    }
    setAppliedDiscountCode(res.discountCodeObj.code);
    setDiscountCodeInput(res.discountCodeObj.code);
  };

  const handleRemoveDiscount = () => {
    setAppliedDiscountCode('');
    setDiscountCodeInput('');
    setDiscountError('');
  };

  const updateItemQty = (planId: string, delta: number) => {
    setItemQuantities((prev) => {
      const next = Math.max(0, (prev[planId] || 0) + delta);
      return { ...prev, [planId]: next };
    });
  };

  const setExactItemQty = (planId: string, val: number) => {
    setItemQuantities((prev) => ({
      ...prev,
      [planId]: Math.max(0, isNaN(val) ? 0 : val)
    }));
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setRequirementPhoto(result);
      if (!requirementItemsText) {
        setRequirementItemsText('कॉपी में लिखा सामान (पर्ची फोटो संलग्न)');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    setRequirementPhoto('');
    setRequirementItemsText('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const applyVoiceTranscript = (transcript: string) => {
    const parsed = parseVoiceBookingCommand(transcript, ratePlans);

    if (parsed.matchedItems.length > 0) {
      setEventType('custom_items');
      setItemQuantities((prev) => {
        const next = { ...prev };
        for (const { plan, qty } of parsed.matchedItems) {
          next[plan.id] = qty;
        }
        return next;
      });
      const summary = parsed.matchedItems
        .map(({ plan, qty }) => `${plan.nameEn || plan.nameHi} × ${qty}`)
        .join(', ');
      setVoiceFeedback({
        text: `"${transcript}" → जोड़ा गया: ${summary}`,
        type: 'success'
      });
      return;
    }

    if (parsed.detectedEventType) {
      setEventType(parsed.detectedEventType);
      setVoiceFeedback({
        text: `"${transcript}" → Booking Type: ${parsed.detectedEventType}`,
        type: 'success'
      });
      return;
    }

    setVoiceFeedback({
      text: `"${transcript}" सुना गया — कृपया ऐसे बोलें: "Horn 100 pcs, Box set, Light 50"`,
      type: 'error'
    });
  };

  const handleToggleVoiceMic = () => {
    if (isListening) {
      stopVoiceRecognition();
      return;
    }

    const win = window as any;
    const SpeechRecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setVoiceFeedback({
        text: 'आपके ब्राउज़र में Voice Mic सपोर्ट उपलब्ध नहीं है (Chrome/Android उपयोग करें)।',
        type: 'error'
      });
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = 'hi-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceFeedback({
          text: 'सुन रहे हैं... बोलें जैसे: "Horn 100 pcs, Box set, 50 Light"',
          type: 'info'
        });
      };

      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        setIsListening(false);
        speechRecognitionRef.current = null;
        if (transcript.trim()) {
          applyVoiceTranscript(transcript.trim());
        }
      };

      recognition.onerror = (event: any) => {
        setIsListening(false);
        speechRecognitionRef.current = null;
        const errCode = event?.error;
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
          setVoiceFeedback({
            text: 'माइक की अनुमति (Microphone Permission) बंद है। कृपया अनुमति दें।',
            type: 'error'
          });
        } else if (errCode === 'no-speech') {
          setVoiceFeedback({
            text: 'आवाज़ सुनाई नहीं दी — दोबारा Mic दबाकर बोलें।',
            type: 'error'
          });
        } else {
          setVoiceFeedback({
            text: 'माइक से आवाज़ पहचानने में समस्या आई, दोबारा प्रयास करें।',
            type: 'error'
          });
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        speechRecognitionRef.current = null;
      };

      speechRecognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceFeedback({
        text: 'Voice Mic शुरू करने में त्रुटि हुई।',
        type: 'error'
      });
    }
  };

  const showFormErrorAndScroll = (msg: string) => {
    setFormError(msg);
    formBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCaptureExactGpsLocation = () => {
    setGpsError('');
    if (!navigator.geolocation) {
      setGpsError('इस ब्राउज़र में GPS लोकेशन सपोर्ट नहीं है — कृपया सटीक पता टाइप करें।');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const mapUrl = `https://www.google.com/maps?q=${lat},${lng}`;
        setLocationCoords({ lat, lng });
        setLocationMapUrl(mapUrl);
        setExactLocation((prev) => (prev.trim() ? prev : `GPS Pin (${lat}, ${lng})`));
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        setGpsError('GPS अनुमति नहीं मिली या लोकेशन बंद है — कृपया सटीक पता हाथ से लिखें।');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const validateStep1 = (): boolean => {
    setFormError('');
    if (!customerName.trim() || !customerPhone.trim() || !eventDate || !location.trim()) {
      showFormErrorAndScroll(
        !eventDate
          ? 'कृपया कैलेंडर बटन दबाकर कार्यक्रम की तारीख (Event Date) चुनें।'
          : 'कृपया नाम, मोबाइल नंबर, पता और तारीख (कब से कब तक) भरें।'
      );
      return false;
    }

    const minBookable = getMinBookableDateStr();
    const dateChangedWhileEditing = editingBooking && eventDate !== editingBooking.eventDate;
    if ((!editingBooking || dateChangedWhileEditing) && !isBookableDate(eventDate)) {
      showFormErrorAndScroll(
        `पिछली या आज की तारीख की बुकिंग नहीं हो सकती। कृपया कल (${minBookable}) या उसके बाद की तारीख चुनें।`
      );
      return false;
    }
    return true;
  };

  const validateStep2 = (): boolean => {
    setFormError('');
    if (!isOwnerQuotedEvent && calculatedTotal <= 0) {
      showFormErrorAndScroll('कृपया कम से कम 1 सामान (Pcs) चुनें या कॉपी पर्ची फोटो अपलोड करें।');
      return false;
    }
    return true;
  };

  const handleGoToStep = (targetStep: 1 | 2 | 3) => {
    if (targetStep === 1) {
      setFormError('');
      setCurrentStep(1);
      formBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (targetStep === 2) {
      if (!validateStep1()) return;
      setCurrentStep(2);
      formBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (targetStep === 3) {
      if (!validateStep1()) {
        setCurrentStep(1);
        return;
      }
      if (!validateStep2()) {
        setCurrentStep(2);
        return;
      }
      setCurrentStep(3);
      formBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentStep === 1) {
      handleGoToStep(2);
      return;
    }
    if (currentStep === 2) {
      handleGoToStep(3);
      return;
    }

    setFormError('');
    if (!validateStep1()) {
      setCurrentStep(1);
      return;
    }
    if (!validateStep2()) {
      setCurrentStep(2);
      return;
    }

    const bookingDuration: EventDuration = isCustomPhoto
      ? 'none'
      : eventType === 'birthday'
      ? 'night_shift'
      : 'custom_days';

    // Handle Customer Editing Existing Booking (preserves any advance paid / UTR status)
    if (editingBooking) {
      if (!canCustomerEditBooking(editingBooking)) {
        setFormError('कैंसिल या पूरी हो चुकी बुकिंग एडिट नहीं की जा सकती।');
        return;
      }

      const existingPaid = editingBooking.advancePaid || 0;
      const nextBalanceDue = Math.max(0, finalTotal - existingPaid);
      const preservedStatus: Booking['status'] =
        editingBooking.status === 'utr_submitted'
          ? 'utr_submitted'
          : editingBooking.status === 'confirmed'
          ? 'confirmed'
          : existingPaid > 0
          ? 'confirmed'
          : isOwnerQuotedEvent
          ? 'quote_pending'
          : 'pending_payment';

      const draftUpdated: Booking = {
        ...editingBooking,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        eventDate,
        eventEndDate: eventEndDate || eventDate,
        totalDays: totalDays || 1,
        eventType,
        duration: bookingDuration,
        location: location.trim(),
        exactLocation: exactLocation.trim() || undefined,
        locationCoords,
        locationMapUrl: locationMapUrl || undefined,
        selectedItems: selectedBookingItems.length > 0 ? selectedBookingItems : undefined,
        subtotalAmount: isOwnerQuotedEvent ? undefined : calculatedTotal,
        discountCode: effectiveDiscountCode,
        discountAmount: effectiveDiscountAmount > 0 ? effectiveDiscountAmount : undefined,
        rewardUsed: appliedRewardAmount > 0 ? appliedRewardAmount : undefined,
        rewardEarned: currentBookingRewardEarned,
        applyAvailableRewardOnQuote: isOwnerQuotedEvent && applyReward && rewardSummary.availableReward > 0,
        totalAmount: finalTotal,
        advancePaid: existingPaid,
        balanceDue: nextBalanceDue,
        paymentMode,
        status: preservedStatus,
        specialNotes: specialNotes.trim(),
        requirementPhoto: requirementPhoto || undefined,
        requirementItemsText: requirementItemsText.trim() || undefined,
        isCustomPhotoQuote: isOwnerQuotedEvent,
      };

      const editSummary = buildCustomerEditSummary(editingBooking, draftUpdated);
      const finalizedUpdated: Booking = {
        ...draftUpdated,
        editedByCustomer: true,
        customerEditedAt: new Date().toISOString(),
        editCount: (editingBooking.editCount || 0) + 1,
        editSummary,
        ownerEditReviewed: false,
      };

      if (onUpdateCustomerBooking) {
        onUpdateCustomerBooking(finalizedUpdated);
      }

      closeBookingPopup();
      setEditSavedBanner({
        booking: finalizedUpdated,
        message: `बुकिंग ${finalizedUpdated.bookingNumber} सफलतापूर्वक एडिट हो गई है! आपका बदलाव मालिक (Owner) को तुरंत दिख गया है।`
      });
      return;
    }

    const newBooking: Booking = {
      id: 'bk_' + Date.now(),
      bookingNumber: `SKB-2026-${Math.floor(100 + Math.random() * 900)}`,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerId: currentUserId,
      bookedByRole: currentUserRole,
      eventDate,
      eventEndDate: eventEndDate || eventDate,
      totalDays: totalDays || 1,
      eventType,
      duration: bookingDuration,
      location: location.trim(),
      exactLocation: exactLocation.trim() || undefined,
      locationCoords,
      locationMapUrl: locationMapUrl || undefined,
      selectedItems: selectedBookingItems.length > 0 ? selectedBookingItems : undefined,
      subtotalAmount: isOwnerQuotedEvent ? undefined : calculatedTotal,
      discountCode: effectiveDiscountCode,
      discountAmount: effectiveDiscountAmount > 0 ? effectiveDiscountAmount : undefined,
      rewardUsed: appliedRewardAmount > 0 ? appliedRewardAmount : undefined,
      rewardEarned: currentBookingRewardEarned,
      applyAvailableRewardOnQuote: isOwnerQuotedEvent && applyReward && rewardSummary.availableReward > 0,
      totalAmount: finalTotal,
      advancePaid: 0,
      balanceDue: finalTotal,
      paymentMode,
      status: isOwnerQuotedEvent ? 'quote_pending' : 'pending_payment',
      specialNotes: specialNotes.trim(),
      requirementPhoto: requirementPhoto || undefined,
      requirementItemsText: requirementItemsText.trim() || undefined,
      isCustomPhotoQuote: isOwnerQuotedEvent,
      createdAt: new Date().toISOString()
    };

    const qrAmount =
      !isOwnerQuotedEvent && paymentMode === 'UPI' && finalTotal > 0 ? finalTotal : undefined;
    onAddNewBooking(newBooking, qrAmount);

    setRewardBanner({
      bookingNumber: newBooking.bookingNumber,
      earned: currentBookingRewardEarned,
      used: appliedRewardAmount
    });

    closeBookingPopup();
  };

  // Visible bookings based on role
  const visibleBookings = bookings.filter((b) => {
    if (currentUserRole === 'customer' && currentUserId) {
      return b.customerId === currentUserId || b.customerPhone === currentUserMobile;
    }
    return true;
  });

  // Filtered Bookings
  const filteredBookings = visibleBookings.filter((b) => {
    const matchesSearch =
      b.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.customerPhone.includes(searchTerm) ||
      b.location.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.bookingNumber.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'all' || b.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const minBookableDate = getMinBookableDateStr();

  return (
    <>
      {/* BOOKING MANAGEMENT POPUP / INLINE SECTION */}
      {(showLedger || editSavedBanner || rewardBanner) && (
        <div
          className={
            showLedger && onCloseLedger
              ? 'fixed inset-0 z-[45] flex items-center justify-center p-2 sm:p-5 bg-black/85 backdrop-blur-sm'
              : ''
          }
          onClick={showLedger && onCloseLedger ? onCloseLedger : undefined}
        >
          <section
            id="booking"
            onClick={(e) => {
              if (showLedger && onCloseLedger) e.stopPropagation();
            }}
            className={
              showLedger && onCloseLedger
                ? 'w-full max-w-6xl max-h-[92dvh] flex flex-col rounded-3xl bg-neutral-950 text-neutral-100 border border-neutral-800 shadow-2xl overflow-hidden'
                : 'py-4 bg-neutral-950 text-neutral-100'
            }
          >
            {/* Popup Modal Header with Right-Side Close Button (When opened as My Bookings Popup) */}
            {showLedger && onCloseLedger && (
              <div className="px-4 sm:px-6 py-3.5 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                    <Calendar className="w-5 h-5 text-amber-400" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                      My Bookings / मेरी बुकिंग ({visibleBookings.length})
                    </h2>
                    <p className="text-[11px] text-neutral-400 truncate">
                      पेमेंट, रसीद, एडिट व नई बुकिंग देखें
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onCloseLedger}
                  className="min-w-[44px] min-h-[42px] px-3 rounded-xl bg-neutral-800 hover:bg-rose-950/80 text-neutral-200 hover:text-white border border-neutral-700 hover:border-rose-600/60 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                  aria-label="Close My Bookings"
                >
                  <X className="w-5 h-5" />
                  <span className="hidden sm:inline">Close</span>
                </button>
              </div>
            )}

            <div
              className={
                showLedger && onCloseLedger
                  ? 'flex-1 overflow-y-auto p-4 sm:p-6 space-y-5'
                  : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5'
              }
            >

            {/* Inline Confirmation Banner After Customer Edits a Booking */}
            {editSavedBanner && (
              <div className="p-4 rounded-2xl bg-emerald-950/60 border border-emerald-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                <div className="flex items-start gap-2.5 text-xs text-emerald-200">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-white">{editSavedBanner.message}</div>
                    {editSavedBanner.booking.editSummary && (
                      <div className="text-[11px] text-emerald-300 mt-0.5">
                        बदलाव: {editSavedBanner.booking.editSummary}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {editSavedBanner.booking.totalAmount > 0 && editSavedBanner.booking.balanceDue > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const b = editSavedBanner.booking;
                        setEditSavedBanner(null);
                        onOpenUPIForBooking(b, b.balanceDue);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Pay ₹{editSavedBanner.booking.balanceDue.toLocaleString('en-IN')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditSavedBanner(null)}
                    className="p-1.5 text-emerald-300 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Booking & Reward Confirmation Banner After New Booking */}
            {rewardBanner && (
              <div className="p-4 sm:p-5 rounded-2xl bg-emerald-950/60 border border-emerald-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                <div className="flex items-start gap-3 text-xs">
                  <div className="p-2.5 rounded-xl bg-emerald-500 text-black shrink-0">
                    <Gift className="w-5 h-5" />
                  </div>
                  <div className="text-neutral-200 space-y-1">
                    <div className="font-bold text-sm text-white">
                      बुकिंग {rewardBanner.bookingNumber} सफल हो गई!
                    </div>
                    {rewardBanner.used > 0 && (
                      <div className="text-emerald-400 font-semibold">
                        ₹{rewardBanner.used.toLocaleString('en-IN')} रिवॉर्ड ऑफ़ लागू हो गया है
                      </div>
                    )}
                    <div className="text-[11px] text-neutral-400">
                      {rewardBanner.earned > 0
                        ? `इस बुकिंग पर ${rewardPercent}% रिवॉर्ड = ₹${rewardBanner.earned.toLocaleString('en-IN')} मिला (अगली बुकिंग में ऑफ़ होगा)।`
                        : `मालिक द्वारा रेट तय होते ही ${rewardPercent}% रिवॉर्ड आपके खाते में जुड़ जाएगा।`}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRewardBanner(null)}
                  className="p-2 text-neutral-400 hover:text-white cursor-pointer self-end sm:self-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {showLedger && (
              <>
                {/* Bookings Header Bar */}
                <div className="p-5 sm:p-6 rounded-3xl bg-neutral-900 border border-neutral-800 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-lg">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-amber-400 flex flex-wrap items-center gap-2">
                      <span>Booking History & Management</span>
                      <span aria-hidden="true" className="text-neutral-600">·</span>
                      <span className="text-neutral-400">Next Day Onwards ({minBookableDate}+)</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                      My Bookings, Payments & Official Slips
                    </h2>
                    <p className="text-xs sm:text-sm text-neutral-400">
                      अपनी बुकिंग एडिट करें, रसीद देखें, या नई बुकिंग के लिए बड़ा फॉर्म पॉपअप खोलें।
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={openBookingPopup}
                    className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer shadow-sm whitespace-nowrap shrink-0"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>+ Book New Event / Add Pcs</span>
                  </button>
                </div>

                {/* Search & Status Filters */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search booking number, location..."
                      className="w-full pl-10 pr-3 py-2.5 bg-neutral-900 border border-neutral-800 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400 shadow-sm"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 p-1 bg-neutral-900 rounded-xl border border-neutral-800 text-xs overflow-x-auto shadow-sm">
                    {[
                      { key: 'all', label: `All (${visibleBookings.length})` },
                      { key: 'utr_submitted', label: 'UTR Pending' },
                      { key: 'pending_payment', label: 'Payment Pending' },
                      { key: 'quote_pending', label: 'Rate Pending' },
                      { key: 'confirmed', label: 'Confirmed' },
                      { key: 'cancelled', label: 'Cancelled' }
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setStatusFilter(tab.key as any)}
                        className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          statusFilter === tab.key
                            ? 'bg-amber-400 text-black'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Clean Bookings Table */}
                <div className="overflow-x-auto rounded-3xl border border-neutral-800 bg-neutral-900 shadow-lg">
                  <table className="w-full text-left text-xs text-neutral-300">
                    <thead className="bg-neutral-950 text-neutral-400 border-b border-neutral-800 uppercase tracking-wider text-[11px]">
                      <tr>
                        <th className="px-4 py-3.5 font-bold">Slip No. & Dates</th>
                        <th className="px-4 py-3.5 font-bold">Event & Items (Pcs)</th>
                        <th className="px-4 py-3.5 font-bold">Location</th>
                        <th className="px-4 py-3.5 font-bold text-right">Total (₹)</th>
                        <th className="px-4 py-3.5 font-bold text-right">Paid / Due</th>
                        <th className="px-4 py-3.5 font-bold text-center">Status</th>
                        <th className="px-4 py-3.5 font-bold text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800/80">
                      {filteredBookings.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-10 text-center text-neutral-400">
                            कोई बुकिंग नहीं मिली। नई बुकिंग करने के लिए <strong className="text-amber-400">"+ Book New Event / Add Pcs"</strong> दबाएँ।
                          </td>
                        </tr>
                      ) : (
                        filteredBookings.map((b) => (
                          <tr key={b.id} className="hover:bg-neutral-950/60 transition-colors">
                            <td className="px-4 py-3.5 whitespace-nowrap font-mono">
                              <div className="font-bold text-white">{b.bookingNumber}</div>
                              <div className="text-[11px] text-neutral-400 flex items-center gap-1 mt-0.5">
                                <Calendar className="w-3 h-3 text-amber-400" />
                                <span>
                                  {b.eventDate}
                                  {b.eventEndDate && b.eventEndDate !== b.eventDate ? ` → ${b.eventEndDate}` : ''}
                                </span>
                              </div>
                              {b.totalDays && b.totalDays > 1 && (
                                <span className="text-[10px] text-amber-400 font-sans font-semibold">
                                  ({b.totalDays} दिन का कार्यक्रम)
                                </span>
                              )}
                              {b.editedByCustomer && (
                                <div className="text-[10px] text-amber-400 font-sans font-semibold mt-0.5">
                                  Edited ({b.editCount || 1}×)
                                </div>
                              )}
                            </td>

                            <td className="px-4 py-3.5">
                              {b.requirementPhoto ? (
                                <div className="flex items-center gap-2">
                                  <img
                                    src={b.requirementPhoto}
                                    alt="Paper Slip"
                                    onClick={() => setViewingPhotoUrl(b.requirementPhoto || null)}
                                    className="w-9 h-11 object-cover rounded border border-amber-400 cursor-pointer shadow-sm"
                                  />
                                  <div>
                                    <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-bold">
                                      Paper Slip
                                    </span>
                                    <div className="text-[10px] text-neutral-400 mt-0.5 max-w-[180px] truncate">
                                      {b.requirementItemsText}
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <span className="px-2 py-0.5 rounded bg-neutral-800 border border-neutral-700 text-white text-[11px] font-bold capitalize">
                                    {b.eventType === 'custom_items'
                                      ? 'Custom Pcs Setup'
                                      : b.eventType === 'birthday'
                                      ? 'Birthday (Only Night)'
                                      : b.eventType}
                                  </span>
                                  {b.selectedItems && b.selectedItems.length > 0 && (
                                    <div className="text-[11px] text-neutral-400 max-w-[220px]">
                                      {b.selectedItems.map((it) => `${it.name.split(' ')[0]} × ${it.qty}`).join(', ')}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>

                            <td className="px-4 py-3.5 max-w-[180px]">
                              <div className="flex items-start gap-1">
                                <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                                <span className="truncate" title={b.location}>{b.location}</span>
                              </div>
                            </td>

                            <td className="px-4 py-3.5 text-right font-mono font-bold whitespace-nowrap tabular-nums">
                              {b.totalAmount === 0 || b.status === 'quote_pending' ? (
                                <div>
                                  <span className="text-amber-400 text-sm">₹00</span>
                                  <div className="text-[10px] text-neutral-400 font-sans">मालिक रेट तय करेंगे</div>
                                  {b.discountCode && (
                                    <div className="text-[10px] text-emerald-400">Code: {b.discountCode}</div>
                                  )}
                                </div>
                              ) : (
                                <div>
                                  <span className="text-white text-sm">₹{b.totalAmount.toLocaleString('en-IN')}</span>
                                  <div className="text-[10px] text-neutral-400">{b.paymentMode}</div>
                                  {b.discountCode && (b.discountAmount || 0) > 0 && (
                                    <div className="text-[10px] text-emerald-400">
                                      -₹{b.discountAmount?.toLocaleString('en-IN')} ({b.discountCode})
                                    </div>
                                  )}
                                  {(b.rewardUsed || 0) > 0 && (
                                    <div className="text-[10px] text-emerald-400">
                                      -₹{b.rewardUsed?.toLocaleString('en-IN')} Reward Off
                                    </div>
                                  )}
                                  {getBookingRewardEarned(b, rewardPercent) > 0 && (
                                    <div className="text-[10px] text-amber-400">
                                      +₹{getBookingRewardEarned(b, rewardPercent).toLocaleString('en-IN')} ({rewardPercent}% Reward)
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>

                            <td className="px-4 py-3.5 text-right font-mono whitespace-nowrap tabular-nums">
                              {b.totalAmount === 0 || b.status === 'quote_pending' ? (
                                <span className="text-neutral-500 text-[11px]">रेट तय होने पर</span>
                              ) : (
                                <>
                                  <div className="text-emerald-400 font-bold">
                                    Paid: ₹{b.advancePaid.toLocaleString('en-IN')}
                                  </div>
                                  <div className="text-amber-400 text-[11px] font-semibold">
                                    Due: ₹{b.balanceDue.toLocaleString('en-IN')}
                                  </div>
                                  {b.pendingUtrNumber && b.status === 'utr_submitted' && (
                                    <div className="text-[10px] text-cyan-300 mt-0.5">
                                      UTR: {b.pendingUtrNumber}
                                    </div>
                                  )}
                                </>
                              )}
                            </td>

                            <td className="px-4 py-3.5 text-center whitespace-nowrap">
                              {b.status === 'cancelled' ? (
                                <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold border bg-rose-950/60 text-rose-300 border-rose-700/60">
                                  Cancelled
                                </span>
                              ) : b.status === 'quote_pending' || b.totalAmount === 0 ? (
                                <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold border bg-amber-950/60 text-amber-300 border-amber-700/60">
                                  Owner Rate Pending
                                </span>
                              ) : b.status === 'utr_submitted' ? (
                                <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold border bg-cyan-950/60 text-cyan-300 border-cyan-700/60">
                                  UTR Verify Pending
                                </span>
                              ) : b.status === 'confirmed' || b.status === 'completed' ? (
                                <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold border bg-emerald-950/60 text-emerald-300 border-emerald-700/60 capitalize">
                                  {b.status}
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold border bg-amber-950/60 text-amber-300 border-amber-700/60">
                                  Payment Pending
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-3.5 text-center whitespace-nowrap">
                              <div className="flex items-center justify-center gap-2">
                                {canCustomerEditBooking(b) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (onStartEditBooking) {
                                        onStartEditBooking(b);
                                      }
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-400 text-amber-300 hover:text-black border border-amber-500/40 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                    title="Edit Booking / बुकिंग एडिट करें"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>Edit</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => onViewSlip(b)}
                                  className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                >
                                  <FileText className="w-3.5 h-3.5 text-amber-400" />
                                  <span>Slip</span>
                                </button>

                                {b.status !== 'cancelled' && b.totalAmount > 0 && b.balanceDue > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenUPIForBooking(b, b.balanceDue)}
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                                  >
                                    <QrCode className="w-3.5 h-3.5" />
                                    <span>
                                      {b.status === 'utr_submitted'
                                        ? 'Pay Again'
                                        : `Pay ₹${b.balanceDue.toLocaleString('en-IN')}`}
                                    </span>
                                  </button>
                                )}

                                {onCancelBooking && b.status !== 'completed' && b.status !== 'cancelled' && (
                                  confirmCancelId === b.id ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onCancelBooking(b.id);
                                          setConfirmCancelId(null);
                                        }}
                                        className="px-2 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                                      >
                                        Confirm
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmCancelId(null)}
                                        className="px-2 py-1.5 rounded-lg bg-neutral-800 text-neutral-300 text-xs cursor-pointer"
                                      >
                                        No
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmCancelId(b.id)}
                                      className="px-2.5 py-1.5 rounded-lg bg-rose-950/50 hover:bg-rose-900/70 text-rose-300 border border-rose-700/50 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                      title="Cancel Booking"
                                    >
                                      <XCircle className="w-3.5 h-3.5" />
                                      <span>Cancel</span>
                                    </button>
                                  )
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            </div>
          </section>
        </div>
      )}

      {/* 3-STEP GUIDED BOOKING DETAILS POPUP MODAL */}
      {modalVisible && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/85 backdrop-blur-sm"
          onClick={closeBookingPopup}
        >
          <form
            noValidate
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[94dvh] sm:max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-neutral-950 text-neutral-100 border border-neutral-800 shadow-2xl overflow-hidden"
          >
            {/* Compact Top Header */}
            <div className="px-4 sm:px-6 py-3 bg-neutral-900/95 border-b border-neutral-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                  {editingBooking ? (
                    <Edit3 className="w-5 h-5 text-amber-400" />
                  ) : (
                    <Calendar className="w-5 h-5 text-amber-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                    {editingBooking
                      ? `बुकिंग एडिट करें • ${editingBooking.bookingNumber}`
                      : 'Booking Details • बुकिंग विवरण'}
                  </h3>
                  <div className="flex items-center gap-2 text-[11px] text-neutral-400 truncate tabular-nums">
                    <span className="text-amber-300 font-semibold">Step {currentStep} of 3</span>
                    <span>•</span>
                    <span>
                      {currentStep === 1
                        ? 'नाम, तारीख व सटीक पता भरें'
                        : currentStep === 2
                        ? 'कैटेगरी से सामान चुनें या पर्ची डालें'
                        : 'बुकिंग प्रीव्यू जांचकर पेमेंट करें'}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={closeBookingPopup}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                aria-label="Close Booking Popup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Interactive 3-Step Guided Wizard Bar */}
            <div className="px-4 sm:px-6 py-2 bg-neutral-900/60 border-b border-neutral-800/90 shrink-0">
              <div className="grid grid-cols-3 gap-1.5 bg-neutral-950 p-1 rounded-xl border border-neutral-800">
                <button
                  type="button"
                  onClick={() => handleGoToStep(1)}
                  className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    currentStep === 1
                      ? 'bg-amber-400 text-black'
                      : 'text-neutral-300 hover:text-white hover:bg-neutral-900'
                  }`}
                >
                  {currentStep > 1 && customerName.trim() && customerPhone.trim() && eventDate && location.trim() ? (
                    <Check className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <span className="font-mono text-[10px] opacity-80">1.</span>
                  )}
                  <span className="truncate">Details & Date</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleGoToStep(2)}
                  className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    currentStep === 2
                      ? 'bg-amber-400 text-black'
                      : 'text-neutral-300 hover:text-white hover:bg-neutral-900'
                  }`}
                >
                  {currentStep > 2 && (selectedBookingItems.length > 0 || isCustomPhoto) ? (
                    <Check className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <span className="font-mono text-[10px] opacity-80">2.</span>
                  )}
                  <span className="truncate">
                    Items{selectedBookingItems.length > 0 ? ` (${selectedBookingItems.length})` : ''}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleGoToStep(3)}
                  className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    currentStep === 3
                      ? 'bg-amber-400 text-black'
                      : 'text-neutral-300 hover:text-white hover:bg-neutral-900'
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-80">3.</span>
                  <span className="truncate">Preview & Pay</span>
                </button>
              </div>
            </div>

            {/* Scrollable Body (Only Active Step Is Rendered — Zero Scroll Clutter) */}
            <div ref={formBodyRef} className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
              {formError && (
                <div className="p-3.5 rounded-2xl bg-rose-950/70 border border-rose-700/70 text-rose-200 text-xs font-semibold flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* STEP 1: Customer Details, Event Date & Exact Location */}
              {currentStep === 1 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-lg bg-amber-400/15 border border-amber-400/35 text-amber-400 font-mono text-xs font-extrabold flex items-center justify-center">
                        01
                      </span>
                      <div>
                        <h4 className="text-sm font-extrabold text-white leading-tight">
                          Customer & Event Details
                        </h4>
                        <p className="text-[11px] text-neutral-400">
                          पहले नाम, मोबाइल, तारीख व सटीक पता भरें — इसके बाद सामान चुनने का पेज खुलेगा
                        </p>
                      </div>
                    </div>
                  </div>

                  {preselectedPlan && !editingBooking && (
                    <div className="p-3 rounded-xl bg-amber-400/10 border border-amber-400/35 text-xs text-amber-200 flex items-center justify-between gap-2">
                      <span>
                        Selected: <strong className="text-white">{preselectedPlan.nameEn || preselectedPlan.nameHi}</strong> — तारीख व पता भरकर Next दबाएं
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-neutral-300 mb-1.5">
                        Customer Name • पूरा नाम *
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          required
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="आपका पूरा नाम"
                          className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 bg-neutral-900 border border-neutral-800 rounded-xl text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400 transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-neutral-300 mb-1.5">
                        Mobile Number • मोबाइल नंबर *
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="tel"
                          required
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="10-digit WhatsApp / Mobile"
                          className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 bg-neutral-900 border border-neutral-800 rounded-xl text-sm font-mono text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400 transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-neutral-300 mb-1.5">
                        Event Date & Days • कार्यक्रम तारीख *
                      </label>
                      <button
                        type="button"
                        onClick={() => setCalendarModalOpen(true)}
                        className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          eventDate
                            ? 'bg-neutral-900 border-emerald-600/60 hover:border-emerald-500'
                            : 'bg-amber-400/10 border-amber-400/60 hover:bg-amber-400/15'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Calendar className={`w-4 h-4 shrink-0 ${eventDate ? 'text-emerald-400' : 'text-amber-400'}`} />
                          {eventDate ? (
                            <div className="min-w-0">
                              <div className="text-xs font-mono font-bold text-white truncate tabular-nums">
                                {eventDate}{eventEndDate && eventEndDate !== eventDate ? ` → ${eventEndDate}` : ''}
                              </div>
                              <div className="text-[10px] text-emerald-300 font-semibold tabular-nums">
                                {totalDays} Day{totalDays > 1 ? 's' : ''} Selected
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs font-bold text-amber-300 truncate">
                              {minBookableDate}+ कैलेंडर से चुनें
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] bg-amber-400 text-black font-extrabold px-2.5 py-1 rounded-lg shrink-0 flex items-center gap-0.5">
                          <span>{eventDate ? 'Change' : 'Pick'}</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-neutral-300 mb-1.5">
                        Village / Town / Address • गाँव / शहर *
                      </label>
                      <div className="relative">
                        <MapPin className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          required
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          placeholder="Village / Ward / Venue"
                          className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 bg-neutral-900 border border-neutral-800 rounded-xl text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400 transition-colors"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Exact Location / Landmark + One-Tap GPS Pin Option */}
                  <div className="p-4 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <label className="block text-xs font-bold text-amber-300">
                          Exact Location / Landmark • सटीक पता / निशानी (Optional)
                        </label>
                        <p className="text-[11px] text-neutral-400">
                          टोला, मंदिर/स्कूल के पास, घर नंबर लिखें या लाइव GPS पिन जोड़ें
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleCaptureExactGpsLocation}
                        disabled={gpsLoading}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60 transition-colors"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>{gpsLoading ? 'GPS लोकेशन ले रहे हैं...' : 'Current GPS Pin लें'}</span>
                      </button>
                    </div>

                    <input
                      type="text"
                      value={exactLocation}
                      onChange={(e) => setExactLocation(e.target.value)}
                      placeholder="जैसे: शिव मंदिर के पास, बांधी टोला, घर नं. 12..."
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-neutral-950 border border-neutral-700 rounded-xl text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400"
                    />

                    {locationMapUrl && (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-950/45 border border-emerald-700/50 text-xs">
                        <div className="flex items-center gap-2 text-emerald-300 min-w-0">
                          <CheckCircle className="w-4 h-4 shrink-0 text-emerald-400" />
                          <span className="font-semibold truncate">
                            Exact GPS Pin Saved ({locationCoords?.lat}, {locationCoords?.lng})
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={locationMapUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <span>Map</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setLocationCoords(undefined);
                              setLocationMapUrl('');
                            }}
                            className="text-rose-400 hover:text-rose-300 text-[11px] font-bold cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                    )}

                    {gpsError && (
                      <div className="text-[11px] text-rose-400 font-medium">{gpsError}</div>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 2: Category-Wise Item Selection + Optional Paper Slip & Notes */}
              {currentStep === 2 && (
                <div className="space-y-5">
                  {/* Compact Voice Mic Quick-Add Strip */}
                  <div className="p-3 rounded-2xl bg-neutral-900/90 border border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={handleToggleVoiceMic}
                        className={`min-h-[44px] px-4 py-2 rounded-xl font-extrabold text-xs flex items-center gap-2 cursor-pointer shrink-0 transition-colors ${
                          isListening
                            ? 'bg-rose-600 hover:bg-rose-500 text-white'
                            : 'bg-amber-400 hover:bg-amber-300 text-black'
                        }`}
                      >
                        {isListening ? (
                          <>
                            <MicOff className="w-4 h-4" />
                            <span>Stop Listening</span>
                          </>
                        ) : (
                          <>
                            <Mic className="w-4 h-4" />
                            <span>Mic से बोलकर जोड़ें</span>
                          </>
                        )}
                      </button>
                      <span className="text-xs text-neutral-300 leading-snug">
                        बोलें: <span className="text-amber-300 font-semibold">"Horn 100 pcs, Box set"</span>
                      </span>
                    </div>

                    {voiceFeedback && (
                      <div
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border ${
                          voiceFeedback.type === 'success'
                            ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                            : voiceFeedback.type === 'error'
                            ? 'bg-rose-950/60 border-rose-700/60 text-rose-300'
                            : 'bg-amber-950/60 border-amber-700/60 text-amber-300'
                        }`}
                      >
                        {voiceFeedback.text}
                      </div>
                    )}
                  </div>

                  {!isOwnerQuotedEvent ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="w-6 h-6 rounded-lg bg-amber-400/15 border border-amber-400/35 text-amber-400 font-mono text-xs font-extrabold flex items-center justify-center">
                            02
                          </span>
                          <div>
                            <h4 className="text-sm font-extrabold text-white leading-tight">
                              Select Equipment & Items
                            </h4>
                            <p className="text-[11px] text-neutral-400">कैटेगरी चुनकर अपना सामान जोड़ें</p>
                          </div>
                        </div>
                        <div className="text-right tabular-nums">
                          <div className="text-[10px] uppercase font-bold text-neutral-400">Items Total</div>
                          <div className="text-sm font-mono font-extrabold text-emerald-400">
                            ₹{calculatedTotal.toLocaleString('en-IN')}
                          </div>
                        </div>
                      </div>

                      {/* Category Selector Tiles (No 'All') */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                        {categories.map((cat) => {
                          const catPlans = equipmentPlans.filter(
                            (p) => resolveRateCategory(p, categories) === cat.key
                          );
                          const selectedQtyInCat = catPlans.reduce(
                            (sum, p) => sum + (itemQuantities[p.id] || 0),
                            0
                          );
                          const active = activeBookingCategoryKey === cat.key;
                          return (
                            <button
                              key={cat.key}
                              type="button"
                              onClick={() => setBookingCategory(cat.key)}
                              className={`min-h-[72px] p-3 rounded-2xl border text-left flex flex-col justify-between gap-2 cursor-pointer transition-colors ${
                                active
                                  ? 'bg-amber-400 text-black border-amber-300 shadow-lg'
                                  : 'bg-neutral-900 text-white border-neutral-800 hover:border-amber-500/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <div
                                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                    active
                                      ? 'bg-black/15 text-black'
                                      : 'bg-amber-400/10 border border-amber-400/30 text-amber-400'
                                  }`}
                                >
                                  {getBookingCategoryIcon(
                                    cat.key,
                                    `w-4 h-4 ${active ? 'text-black' : 'text-amber-400'}`
                                  )}
                                </div>
                                {selectedQtyInCat > 0 ? (
                                  <span
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold font-mono tabular-nums ${
                                      active
                                        ? 'bg-black text-amber-300'
                                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                    }`}
                                  >
                                    {selectedQtyInCat}
                                  </span>
                                ) : (
                                  <span
                                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold font-mono tabular-nums ${
                                      active ? 'bg-black/15 text-black' : 'bg-neutral-950 text-neutral-400'
                                    }`}
                                  >
                                    {catPlans.length}
                                  </span>
                                )}
                              </div>

                              <div className="min-w-0">
                                <div
                                  className={`text-xs font-extrabold leading-tight truncate ${
                                    active ? 'text-black' : 'text-white'
                                  }`}
                                >
                                  {cat.labelEn}
                                </div>
                                {cat.labelHi && cat.labelHi !== cat.labelEn && (
                                  <div
                                    className={`text-[11px] font-bold truncate ${
                                      active ? 'text-neutral-900' : 'text-amber-300/90'
                                    }`}
                                  >
                                    {cat.labelHi}
                                  </div>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Active Category Header */}
                      <div className="flex items-center justify-between text-xs font-bold text-amber-300 pt-1">
                        <span className="flex items-center gap-1.5">
                          {getBookingCategoryIcon(activeBookingCategoryKey, 'w-4 h-4 text-amber-400')}
                          <span>{getCategoryLabel(activeBookingCategoryKey, 'both', categories)}</span>
                        </span>
                        <span className="text-[11px] font-mono text-neutral-400">
                          {categoryEquipmentPlans.length} items
                        </span>
                      </div>

                      {/* Category Items Grid */}
                      {categoryEquipmentPlans.length === 0 ? (
                        <div className="p-6 rounded-2xl bg-neutral-900 border border-neutral-800 text-center text-xs text-neutral-400">
                          इस कैटेगरी में अभी कोई आइटम नहीं है।
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {categoryEquipmentPlans.map((plan) => {
                            const qty = itemQuantities[plan.id] || 0;
                            const itemImg =
                              plan.imageUrl !== undefined
                                ? (plan.imageUrl || undefined)
                                : RATE_PLAN_IMAGES[plan.id];
                            const lineTotal = qty * plan.price;
                            return (
                              <div
                                key={plan.id}
                                className={`p-3 rounded-2xl border transition-colors flex flex-col justify-between gap-3 ${
                                  qty > 0
                                    ? 'bg-amber-400/10 border-amber-400/70'
                                    : 'bg-neutral-900 border-neutral-800 hover:border-neutral-700'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-center gap-3 min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => itemImg && setViewingPhotoUrl(itemImg)}
                                      className={`w-14 h-14 rounded-xl overflow-hidden border border-neutral-700 bg-neutral-950 shrink-0 flex items-center justify-center ${
                                        itemImg ? 'cursor-pointer hover:border-amber-400' : 'cursor-default'
                                      }`}
                                      aria-label={itemImg ? `Preview ${plan.nameEn || plan.nameHi}` : undefined}
                                    >
                                      {itemImg ? (
                                        <img
                                          src={itemImg}
                                          alt={plan.nameEn || plan.nameHi}
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        getBookingCategoryIcon(activeBookingCategoryKey, 'w-5 h-5 text-amber-400')
                                      )}
                                    </button>

                                    <div className="min-w-0">
                                      <div className="text-sm font-bold text-white truncate">
                                        {plan.nameEn || plan.nameHi}
                                      </div>
                                      {plan.nameHi && plan.nameHi !== plan.nameEn && (
                                        <div className="text-xs text-amber-300/90 truncate">
                                          {plan.nameHi}
                                        </div>
                                      )}
                                      <div className="text-xs font-mono text-amber-400 font-bold mt-0.5 tabular-nums">
                                        ₹{plan.price.toLocaleString('en-IN')}{' '}
                                        <span className="text-[11px] font-sans text-neutral-400 font-normal">
                                          / {plan.unitLabel || 'pc'}
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  {qty > 0 && (
                                    <span className="text-xs font-mono font-extrabold text-emerald-400 shrink-0 tabular-nums">
                                      ₹{lineTotal.toLocaleString('en-IN')}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-800/80">
                                  <span className="text-[11px] font-semibold text-neutral-400">
                                    Quantity • संख्या
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => updateItemQty(plan.id, -1)}
                                      className="w-10 h-10 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-white flex items-center justify-center cursor-pointer transition-colors"
                                      aria-label={`Decrease ${plan.nameEn || plan.nameHi}`}
                                    >
                                      <Minus className="w-4 h-4" />
                                    </button>
                                    <input
                                      type="number"
                                      min={0}
                                      value={qty}
                                      onChange={(e) => setExactItemQty(plan.id, parseInt(e.target.value, 10))}
                                      className="w-14 h-10 text-center bg-neutral-950 border border-neutral-700 rounded-xl text-sm font-mono font-bold text-white focus:outline-none focus:border-amber-400 tabular-nums"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => updateItemQty(plan.id, 1)}
                                      className="w-10 h-10 rounded-xl bg-amber-400 hover:bg-amber-300 text-black flex items-center justify-center cursor-pointer font-bold transition-colors"
                                      aria-label={`Increase ${plan.nameEn || plan.nameHi}`}
                                    >
                                      <Plus className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Clean Selected Receipt Summary */}
                      {selectedBookingItems.length > 0 && (
                        <div className="rounded-2xl bg-neutral-900 border border-emerald-700/45 overflow-hidden">
                          <div className="px-4 py-2.5 bg-emerald-950/35 border-b border-emerald-800/40 flex items-center justify-between text-xs">
                            <span className="font-extrabold text-emerald-300 flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5" />
                              <span>Selected Cart • चुना गया सामान ({selectedBookingItems.length})</span>
                            </span>
                            <span className="font-mono font-extrabold text-white tabular-nums">
                              ₹{calculatedTotal.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="divide-y divide-neutral-800/80">
                            {selectedBookingItems.map((it) => (
                              <div
                                key={it.id}
                                className="px-4 py-2 flex items-center justify-between gap-3 text-xs"
                              >
                                <div className="min-w-0 flex items-center gap-2">
                                  <span className="font-semibold text-white truncate">{it.name}</span>
                                  <span className="text-[11px] font-mono text-amber-300 shrink-0">
                                    × {it.qty}
                                  </span>
                                </div>
                                <div className="flex items-center gap-3 shrink-0">
                                  <span className="font-mono font-bold text-neutral-200 tabular-nums">
                                    ₹{it.subtotal.toLocaleString('en-IN')}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setExactItemQty(it.id, 0)}
                                    className="w-7 h-7 rounded-lg bg-rose-950/50 hover:bg-rose-900 text-rose-300 flex items-center justify-center cursor-pointer"
                                    aria-label={`Remove ${it.name}`}
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    !isCustomPhoto && (
                      <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <span className="text-amber-200 font-semibold">
                          Wedding / Party Custom Quote Selected (मालिक रेट तय करेंगे)
                        </span>
                        <button
                          type="button"
                          onClick={() => setEventType('custom_items')}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 text-black font-bold text-xs cursor-pointer w-fit"
                        >
                          Select Category Items Instead
                        </button>
                      </div>
                    )
                  )}

                  {/* Optional Paper Slip Photo + Notes in Step 2 */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-800/80">
                    <div ref={paperSlipSectionRef}>
                      <label className="text-xs font-bold text-neutral-300 mb-2 flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5 text-amber-400" />
                        <span>Paper Slip Photo • पर्ची फोटो (Optional)</span>
                      </label>

                      {!requirementPhoto ? (
                        <div>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handlePhotoUpload}
                            className="hidden"
                            id="paper-slip-file"
                          />
                          <label
                            htmlFor="paper-slip-file"
                            className="min-h-[88px] p-4 rounded-2xl bg-neutral-900 hover:bg-neutral-900/70 border border-dashed border-neutral-700 hover:border-amber-400/70 flex flex-col items-center justify-center text-center gap-1 cursor-pointer transition-colors"
                          >
                            <div className="w-8 h-8 rounded-xl bg-amber-400/15 text-amber-400 flex items-center justify-center">
                              <Upload className="w-4 h-4" />
                            </div>
                            <span className="text-xs font-bold text-white">Upload Slip Photo</span>
                            <span className="text-[11px] text-neutral-400">लिखी हुई पर्ची का फोटो डालें</span>
                          </label>
                        </div>
                      ) : (
                        <div className="p-3 bg-neutral-900 rounded-2xl border border-amber-500/45 flex items-center gap-3">
                          <img
                            src={requirementPhoto}
                            alt="Requirement Slip"
                            className="w-14 h-16 object-cover rounded-xl border border-amber-400 cursor-pointer shrink-0"
                            onClick={() => setViewingPhotoUrl(requirementPhoto)}
                          />
                          <div className="flex-1 min-w-0 space-y-1.5">
                            <input
                              type="text"
                              value={requirementItemsText}
                              onChange={(e) => setRequirementItemsText(e.target.value)}
                              placeholder="Slip items note..."
                              className="w-full px-3 py-2 bg-neutral-950 border border-neutral-700 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400"
                            />
                            <button
                              type="button"
                              onClick={handleRemovePhoto}
                              className="px-2.5 py-1 bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-700/60 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                              <span>Remove Photo</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-neutral-300 mb-2">
                        Special Notes • अन्य जानकारी (Optional)
                      </label>
                      <textarea
                        rows={3}
                        value={specialNotes}
                        onChange={(e) => setSpecialNotes(e.target.value)}
                        placeholder="कार्यक्रम का समय या विशेष निर्देश लिखें..."
                        className="w-full px-3.5 py-2.5 bg-neutral-900 border border-neutral-800 rounded-2xl text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400 resize-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: FULL BOOKING PREVIEW + PAYMENT & COUPON */}
              {currentStep === 3 && (
                <div className="space-y-5">
                  {/* Complete Booking Preview Card */}
                  <div className="rounded-2xl bg-neutral-900 border border-amber-500/40 overflow-hidden shadow-lg">
                    <div className="px-4 py-3 bg-amber-400/10 border-b border-amber-500/25 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-amber-400" />
                        <h4 className="text-sm font-extrabold text-white">
                          Booking Preview • बुकिंग की पूरी जांच करें
                        </h4>
                      </div>
                      <span className="text-[11px] font-semibold text-amber-300">
                        पेमेंट से पहले जांच लें
                      </span>
                    </div>

                    <div className="p-4 space-y-4 text-xs">
                      {/* Preview Block A: Customer, Date & Address / Exact Location */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pb-3.5 border-b border-neutral-800">
                        <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] uppercase font-bold text-neutral-400">
                              Customer & Date
                            </span>
                            <button
                              type="button"
                              onClick={() => handleGoToStep(1)}
                              className="text-[11px] text-amber-400 hover:text-amber-300 font-bold cursor-pointer"
                            >
                              Edit
                            </button>
                          </div>
                          <div className="font-bold text-sm text-white">{customerName}</div>
                          <div className="font-mono text-emerald-400">+91 {customerPhone}</div>
                          <div className="font-mono text-amber-300 flex items-center gap-1.5 pt-0.5 tabular-nums">
                            <Calendar className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {eventDate}{eventEndDate && eventEndDate !== eventDate ? ` → ${eventEndDate}` : ''} ({totalDays} Day{totalDays > 1 ? 's' : ''})
                            </span>
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] uppercase font-bold text-neutral-400">
                              Address & Exact Location
                            </span>
                            <button
                              type="button"
                              onClick={() => handleGoToStep(1)}
                              className="text-[11px] text-amber-400 hover:text-amber-300 font-bold cursor-pointer"
                            >
                              Edit
                            </button>
                          </div>
                          <div className="text-white font-semibold flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                            <span>{location}</span>
                          </div>
                          {exactLocation.trim() && (
                            <div className="text-neutral-300 text-[11px] pl-5">
                              सटीक पता: <strong className="text-white">{exactLocation}</strong>
                            </div>
                          )}
                          {locationMapUrl && (
                            <div className="pl-5 pt-0.5">
                              <a
                                href={locationMapUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 hover:text-emerald-300"
                              >
                                <Navigation className="w-3 h-3" />
                                <span>Open GPS Map Pin</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Preview Block B: Added Items & Price Breakdown */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] uppercase font-bold text-neutral-400">
                            Added Items & Slip • क्या-क्या जोड़ा गया
                          </span>
                          <button
                            type="button"
                            onClick={() => handleGoToStep(2)}
                            className="text-[11px] text-amber-400 hover:text-amber-300 font-bold cursor-pointer"
                          >
                            Edit Items
                          </button>
                        </div>

                        {requirementPhoto ? (
                          <div className="p-3 rounded-xl bg-neutral-950 border border-amber-500/40 flex items-center gap-3">
                            <img
                              src={requirementPhoto}
                              alt="Slip"
                              onClick={() => setViewingPhotoUrl(requirementPhoto)}
                              className="w-12 h-14 object-cover rounded-lg border border-amber-400 cursor-pointer shrink-0"
                            />
                            <div>
                              <div className="font-bold text-white">Handwritten Requirement Slip Attached</div>
                              {requirementItemsText && (
                                <div className="text-neutral-400 text-[11px] mt-0.5">{requirementItemsText}</div>
                              )}
                              <div className="text-amber-300 text-[11px] mt-0.5 font-semibold">
                                रेट मालिक (Owner) द्वारा तय किया जाएगा
                              </div>
                            </div>
                          </div>
                        ) : selectedBookingItems.length > 0 ? (
                          <div className="rounded-xl bg-neutral-950 border border-neutral-800 divide-y divide-neutral-800/80">
                            {selectedBookingItems.map((it) => (
                              <div
                                key={it.id}
                                className="px-3.5 py-2 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <span className="font-semibold text-white">{it.name}</span>
                                  <span className="text-[11px] text-neutral-400 ml-2 font-mono">
                                    ({it.qty} × ₹{it.unitPrice.toLocaleString('en-IN')})
                                  </span>
                                </div>
                                <span className="font-mono font-bold text-white shrink-0 tabular-nums">
                                  ₹{it.subtotal.toLocaleString('en-IN')}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 text-amber-300">
                            Custom Event Quote (Owner Set Rate)
                          </div>
                        )}

                        {specialNotes.trim() && (
                          <div className="text-[11px] text-neutral-400 italic">
                            Note: {specialNotes.trim()}
                          </div>
                        )}

                        {/* Price Breakdown Summary */}
                        {!isOwnerQuotedEvent && (
                          <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1.5 tabular-nums">
                            <div className="flex justify-between text-neutral-300">
                              <span>Items Subtotal</span>
                              <span className="font-mono">₹{calculatedTotal.toLocaleString('en-IN')}</span>
                            </div>
                            {effectiveDiscountAmount > 0 && (
                              <div className="flex justify-between text-emerald-400 font-semibold">
                                <span>Coupon Discount ({effectiveDiscountCode})</span>
                                <span className="font-mono">-₹{effectiveDiscountAmount.toLocaleString('en-IN')}</span>
                              </div>
                            )}
                            {appliedRewardAmount > 0 && (
                              <div className="flex justify-between text-emerald-400 font-semibold">
                                <span>Reward Balance Used</span>
                                <span className="font-mono">-₹{appliedRewardAmount.toLocaleString('en-IN')}</span>
                              </div>
                            )}
                            <div className="flex justify-between pt-2 border-t border-neutral-800 text-sm font-extrabold text-white">
                              <span>Total Payable • कुल देय राशि</span>
                              <span className="font-mono text-amber-400 text-base">
                                ₹{finalTotal.toLocaleString('en-IN')}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Payment Mode, Coupon Code & Reward Wallet */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-neutral-300 mb-2">
                        Payment Mode • पेमेंट तरीका *
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentMode('UPI');
                            setDiscountError('');
                          }}
                          className={`min-h-[56px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center gap-3 cursor-pointer transition-colors ${
                            paymentMode === 'UPI'
                              ? 'bg-emerald-950/60 border-emerald-500 text-emerald-200'
                              : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:border-neutral-700'
                          }`}
                        >
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              paymentMode === 'UPI' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-neutral-950 text-neutral-400'
                            }`}
                          >
                            <CreditCard className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-white">UPI / QR</div>
                            <div className="text-[10px] text-neutral-400 truncate">PhonePe / GPay / QR</div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setPaymentMode('Cash');
                            setDiscountError('');
                          }}
                          className={`min-h-[56px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center gap-3 cursor-pointer transition-colors ${
                            paymentMode === 'Cash'
                              ? 'bg-amber-950/60 border-amber-400 text-amber-200'
                              : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:border-neutral-700'
                          }`}
                        >
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              paymentMode === 'Cash' ? 'bg-amber-400/20 text-amber-300' : 'bg-neutral-950 text-neutral-400'
                            }`}
                          >
                            <Banknote className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-white">Cash</div>
                            <div className="text-[10px] text-neutral-400 truncate">नकद भुगतान</div>
                          </div>
                        </button>
                      </div>
                    </div>

                    {/* Coupon Code Box */}
                    <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2.5">
                      <label className="text-xs font-bold text-neutral-300 flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 text-amber-400" />
                        <span>Coupon / Offer Code (Optional)</span>
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={discountCodeInput}
                          onChange={(e) => {
                            setDiscountCodeInput(e.target.value.toUpperCase());
                            if (discountError) setDiscountError('');
                          }}
                          disabled={!!effectiveDiscountCode}
                          placeholder="ENTER CODE"
                          className="flex-1 min-h-[42px] px-3.5 py-2 bg-neutral-950 border border-neutral-700 rounded-xl text-xs font-mono font-bold uppercase text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400 disabled:opacity-60"
                        />
                        {effectiveDiscountCode ? (
                          <button
                            type="button"
                            onClick={handleRemoveDiscount}
                            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-700/60 text-xs font-bold cursor-pointer"
                          >
                            Remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleApplyDiscount()}
                            className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-xs font-extrabold cursor-pointer"
                          >
                            Apply
                          </button>
                        )}
                      </div>

                      {discountCodes.some((c) => c.active) && !effectiveDiscountCode && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-[10px] text-neutral-400 font-semibold">Available:</span>
                          {discountCodes
                            .filter((c) => c.active)
                            .map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => handleApplyDiscount(c.code)}
                                className="px-2.5 py-1 rounded-lg bg-neutral-950 hover:bg-amber-400 text-amber-300 hover:text-black border border-amber-500/40 font-mono font-bold text-[11px] cursor-pointer transition-colors"
                              >
                                {c.code}
                              </button>
                            ))}
                        </div>
                      )}

                      {discountError && (
                        <div className="text-[11px] text-rose-400 font-medium">{discountError}</div>
                      )}

                      {!discountError && appliedDiscountCode && activeDiscountEval && !activeDiscountEval.valid && (
                        <div className="text-[11px] text-rose-400 font-medium">
                          {activeDiscountEval.error}
                        </div>
                      )}

                      {effectiveDiscountCode && (
                        <div className="text-[11px] text-emerald-400 font-bold flex items-center gap-1.5">
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>
                            {effectiveDiscountCode} Applied
                            {effectiveDiscountAmount > 0 ? ` (-₹${effectiveDiscountAmount.toLocaleString('en-IN')})` : ''}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Loyalty Reward Wallet Toggle */}
                  {rewardSummary.availableReward > 0 && !isOwnerQuotedEvent && (
                    <div className="p-3.5 rounded-2xl bg-neutral-900 border border-amber-500/35 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-amber-400/15 text-amber-400 flex items-center justify-center shrink-0">
                          <Gift className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white">
                            Reward Balance: ₹{rewardSummary.availableReward.toLocaleString('en-IN')}
                          </div>
                          <div className="text-[11px] text-amber-300/90 truncate">
                            {applyReward && appliedRewardAmount > 0
                              ? `₹${appliedRewardAmount.toLocaleString('en-IN')} इस बुकिंग में कम होगा`
                              : 'Use reward balance on this booking'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setApplyReward((prev) => !prev)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer shrink-0 transition-colors ${
                          applyReward
                            ? 'bg-emerald-600 border-emerald-500 text-white'
                            : 'bg-neutral-950 border-neutral-700 text-neutral-300 hover:border-amber-400'
                        }`}
                      >
                        {applyReward ? 'Applied' : 'Use'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sticky Step-Aware Modal Footer */}
            <div className="px-4 sm:px-6 py-3 bg-neutral-900/95 border-t border-neutral-800 space-y-2 shrink-0">
              {formError && (
                <div className="px-3 py-2 rounded-xl bg-rose-950/80 border border-rose-600/70 text-rose-200 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="tabular-nums">
                  {currentStep === 1 ? (
                    <span className="text-xs text-neutral-400 font-medium">
                      Step 1/3 · तारीख और पता भरकर Next दबाएं
                    </span>
                  ) : (
                    <>
                      <span className="text-neutral-400 block text-[10px] uppercase font-bold tracking-wide">
                        {isOwnerQuotedEvent ? 'Owner Quote Rate' : 'Total Payable • कुल राशि'}
                      </span>
                      {isOwnerQuotedEvent ? (
                        <span className="text-amber-400 font-extrabold text-sm">Owner Set Rate (₹00)</span>
                      ) : (
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="text-white font-mono font-extrabold text-lg sm:text-xl">
                            ₹{finalTotal.toLocaleString('en-IN')}
                          </span>
                          {(effectiveDiscountAmount > 0 || appliedRewardAmount > 0) && (
                            <>
                              <span className="text-neutral-500 font-mono line-through text-xs">
                                ₹{calculatedTotal.toLocaleString('en-IN')}
                              </span>
                              <span className="text-[11px] text-emerald-400 font-semibold">
                                Saved ₹{(effectiveDiscountAmount + appliedRewardAmount).toLocaleString('en-IN')}
                              </span>
                            </>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2">
                  {currentStep > 1 ? (
                    <button
                      type="button"
                      onClick={() => handleGoToStep((currentStep - 1) as 1 | 2)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={closeBookingPopup}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <X className="w-4 h-4 text-rose-400" />
                      <span>Cancel / बंद करें</span>
                    </button>
                  )}

                  {currentStep === 1 && (
                    <button
                      type="button"
                      onClick={() => handleGoToStep(2)}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer shadow-lg transition-colors"
                    >
                      <span>Next: Select Items</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}

                  {currentStep === 2 && (
                    <button
                      type="button"
                      onClick={() => handleGoToStep(3)}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer shadow-lg transition-colors"
                    >
                      <span>Next: Preview & Pay</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}

                  {currentStep === 3 && (
                    <button
                      type="submit"
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer shadow-lg transition-colors"
                    >
                      {editingBooking ? (
                        <>
                          <CheckCircle className="w-4 h-4" />
                          <span>Save Changes</span>
                        </>
                      ) : !isOwnerQuotedEvent && finalTotal > 0 && paymentMode === 'UPI' ? (
                        <>
                          <QrCode className="w-4 h-4" />
                          <span>Book & Pay (₹{finalTotal.toLocaleString('en-IN')})</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle className="w-4 h-4" />
                          <span>Submit Booking</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Interactive Touch Date Range Calendar Modal */}
      <DateRangeCalendarModal
        isOpen={calendarModalOpen}
        onClose={() => setCalendarModalOpen(false)}
        startDate={eventDate}
        endDate={eventEndDate}
        onSelectRange={(start, end, days) => {
          setEventDate(start);
          setEventEndDate(end);
          setTotalDays(days);
        }}
      />

      {/* High-Resolution Photo Viewer Modal */}
      {viewingPhotoUrl && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="relative max-w-2xl w-full bg-neutral-900 border border-neutral-700 rounded-2xl p-4 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                <Camera className="w-4 h-4 text-amber-400" />
                <span>Customer Handwritten Requirement Slip</span>
              </div>
              <button
                type="button"
                onClick={() => setViewingPhotoUrl(null)}
                className="p-1.5 rounded-lg bg-neutral-800 text-neutral-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-h-[75vh] overflow-auto rounded-lg bg-neutral-950 flex items-center justify-center p-2 border border-neutral-800">
              <img
                src={viewingPhotoUrl}
                alt="Enlarged Customer List"
                className="max-h-[70vh] w-auto object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
