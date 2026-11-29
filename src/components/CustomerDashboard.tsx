import React, { useState } from 'react';
import {
  CustomerUser,
  Booking,
  BusinessConfig,
  DJRatePlan,
  OfferBroadcast,
  DiscountCode,
  PriceCategoryMeta
} from '../types';
import { getCustomerRewardSummary } from '../utils/rewardUtils';
import { PRICE_CATEGORIES } from '../utils/rateCategories';
import {
  Calendar,
  MapPin,
  Phone,
  PlusCircle,
  MessageSquare,
  LogOut,
  Gift,
  Tag,
  Copy,
  Check,
  ArrowRight,
  Layers,
  CheckCircle2,
  User,
  Share2,
  Users,
  X
} from 'lucide-react';

export type CustomerPortalTab = 'overview' | 'bookings' | 'rates' | 'coupons' | 'location' | 'refer';

interface CustomerDashboardProps {
  currentCustomer: CustomerUser;
  allCustomers?: CustomerUser[];
  myBookings: Booking[];
  business: BusinessConfig;
  ratePlans: DJRatePlan[];
  categories?: PriceCategoryMeta[];
  discountCodes?: DiscountCode[];
  latestOfferBroadcast?: OfferBroadcast | null;
  activeTab: CustomerPortalTab;
  onChangeTab: (tab: CustomerPortalTab) => void;
  onOpenBookingForm: (options?: { couponCode?: string; plan?: DJRatePlan }) => void;
  ratesPopupContent?: React.ReactNode;
  locationPopupContent?: React.ReactNode;
  onEditBooking?: (booking: Booking) => void;
  onCancelBooking?: (bookingId: string) => void;
  onOpenUPIForBooking?: (booking: Booking, amount: number) => void;
  onOpenUPI?: (amount?: number, note?: string) => void;
  onViewSlip?: (booking: Booking) => void;
  onLogout: () => void;
  lang?: 'hi' | 'en';
}

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({
  currentCustomer,
  allCustomers = [],
  myBookings,
  business,
  ratePlans,
  discountCodes = [],
  latestOfferBroadcast = null,
  activeTab,
  onChangeTab,
  onOpenBookingForm,
  ratesPopupContent,
  locationPopupContent,
  onLogout
}) => {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copiedReferral, setCopiedReferral] = useState<'code' | 'link' | null>(null);

  const rewardPercent = business.rewardPercent ?? 5;

  const ownerPhotoSrc = business.ownerPhoto?.includes('/public/')
    ? '/owner_sikandar_pandit.jpg'
    : (business.ownerPhoto || '/owner_sikandar_pandit.jpg');

  const rewardSummary = getCustomerRewardSummary(
    myBookings,
    currentCustomer.id,
    currentCustomer.mobile,
    undefined,
    rewardPercent
  );

  const activeCoupons = discountCodes.filter((c) => c.active);

  const fallbackRefCode = `SK${(currentCustomer.mobile || '0000')
    .replace(/\D/g, '')
    .slice(-4)}${(currentCustomer.name || 'DJ')
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 2)
    .toUpperCase()
    .padEnd(2, 'X')}`;

  const myReferralCode = (currentCustomer.referralCode || fallbackRefCode).toUpperCase();
  const referralShareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?ref=${encodeURIComponent(myReferralCode)}`
      : `https://sksounddjbandhi.in/?ref=${encodeURIComponent(myReferralCode)}`;

  const referredFriendsCount = allCustomers.filter(
    (c) =>
      c.id !== currentCustomer.id &&
      (c.referredByCode || '').trim().toUpperCase() === myReferralCode
  ).length;

  const referralWhatsAppMessage = `नमस्ते! 🎧 शादी, पार्टी, बर्थडे व हर कार्यक्रम के लिए *${business.businessNameEn || 'SK Sound DJ Bandhi'}* (Sikandra Kumar Pandit) से DJ, Light, बर्तन, कुर्सी-टेबल व कपड़ा बुक करें!\n\nमेरा रेफरल कोड: *${myReferralCode}*\nइस लिंक से रजिस्टर करें:\n${referralShareUrl}\n\nदुकान संपर्क: +91 ${business.phone}`;
  const referralWhatsAppUrl = `https://wa.me/?text=${encodeURIComponent(referralWhatsAppMessage)}`;

  const handleCopyCoupon = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      setCopiedCode(null);
    }
  };

  const handleCopyReferral = async (kind: 'code' | 'link', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedReferral(kind);
      setTimeout(() => setCopiedReferral(null), 2000);
    } catch {
      setCopiedReferral(null);
    }
  };

  const handleNativeShareReferral = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${business.businessNameEn || 'SK Sound DJ Bandhi'} - Refer & Earn`,
          text: referralWhatsAppMessage,
          url: referralShareUrl
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    void handleCopyReferral('link', referralShareUrl);
  };

  const handleSelectHubCard = (tab: CustomerPortalTab) => {
    onChangeTab(tab);
  };

  const hubCards: Array<{
    id: CustomerPortalTab | 'book_now';
    titleEn: string;
    titleHi: string;
    subtitle: string;
    badge: string;
    accentBadge?: string;
    featured?: boolean;
    icon: React.ReactNode;
    accentClass: string;
    onClick: () => void;
  }> = [
    {
      id: 'book_now',
      titleEn: 'Book DJ Now',
      titleHi: 'नई बुकिंग करें',
      subtitle: 'तारीख, पता, सामान चुनें, प्रिव्यू देखें व पेमेंट करें',
      badge: 'Step-by-Step',
      accentBadge: 'Book Now',
      featured: true,
      icon: <PlusCircle className="w-8 h-8 sm:w-9 sm:h-9 text-black" />,
      accentClass:
        'border-2 border-amber-400 bg-gradient-to-r from-amber-500/20 via-neutral-900 to-amber-950/40 hover:border-amber-300 shadow-amber-500/10',
      onClick: () => onOpenBookingForm()
    },
    {
      id: 'bookings',
      titleEn: 'My Bookings',
      titleHi: 'मेरी बुकिंग',
      subtitle: 'बुकिंग स्टेटस, एडिट, पेमेंट व स्लिप देखें',
      badge: `${myBookings.length} Bookings`,
      accentBadge: myBookings.some((b) => b.balanceDue > 0 && b.status !== 'cancelled' && b.totalAmount > 0)
        ? 'Active'
        : undefined,
      icon: <Calendar className="w-7 h-7 text-amber-400" />,
      accentClass: 'border-amber-500/40 hover:border-amber-400',
      onClick: () => handleSelectHubCard('bookings')
    },
    {
      id: 'rates',
      titleEn: 'Rate List',
      titleHi: 'सामान व रेट लिस्ट',
      subtitle: 'DJ, Light, बर्तन, कुर्सी-टेबल व कपड़ा',
      badge: `${ratePlans.length} Items`,
      icon: <Layers className="w-7 h-7 text-amber-400" />,
      accentClass: 'border-neutral-800 hover:border-amber-400',
      onClick: () => handleSelectHubCard('rates')
    },
    {
      id: 'coupons',
      titleEn: 'Coupon & Reward',
      titleHi: 'कूपन कोड व रिवॉर्ड',
      subtitle: `${rewardPercent}% रिवॉर्ड बैलेंस: ₹${rewardSummary.availableReward.toLocaleString('en-IN')}`,
      badge: `${activeCoupons.length} Coupons`,
      accentBadge: activeCoupons.length > 0 ? 'Offers' : undefined,
      icon: <Tag className="w-7 h-7 text-emerald-400" />,
      accentClass: 'border-emerald-500/40 hover:border-emerald-400',
      onClick: () => handleSelectHubCard('coupons')
    },
    {
      id: 'location',
      titleEn: 'Shop Location',
      titleHi: 'दुकान लोकेशन व संपर्क',
      subtitle: 'Bandhi, Khorimahuwa, Rajdhanwar',
      badge: `+91 ${business.phone}`,
      icon: <MapPin className="w-7 h-7 text-amber-400" />,
      accentClass: 'border-neutral-800 hover:border-amber-400',
      onClick: () => handleSelectHubCard('location')
    },
    {
      id: 'refer',
      titleEn: 'Refer & Earn',
      titleHi: 'दोस्तों को रेफर करें',
      subtitle: 'अपना कोड व लिंक WhatsApp पर भेजें',
      badge: `Code: ${myReferralCode}`,
      accentBadge: referredFriendsCount > 0 ? `${referredFriendsCount} Joined` : undefined,
      icon: <Share2 className="w-7 h-7 text-cyan-400" />,
      accentClass: 'border-cyan-500/40 hover:border-cyan-400',
      onClick: () => handleSelectHubCard('refer')
    }
  ];

  const renderCompactCouponsAndReward = () => (
    <div className="p-4 sm:p-5 rounded-3xl bg-neutral-900 border border-neutral-800 shadow-lg space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-neutral-800">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center shrink-0">
            <Tag className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-white">
              Coupon Codes & {rewardPercent}% Reward / कूपन कोड
            </h3>
            <p className="text-[11px] text-neutral-400">
              {latestOfferBroadcast?.message || business.activeOfferNote || `हर बुकिंग पर ${rewardPercent}% रिवॉर्ड अगली बुकिंग में ऑफ़ होगा`}
            </p>
          </div>
        </div>

        <div className="px-3 py-1.5 rounded-xl bg-emerald-950/50 border border-emerald-700/50 flex items-center gap-2 shrink-0 w-fit">
          <Gift className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="text-[11px] leading-tight">
            <span className="text-emerald-300 font-semibold">{rewardPercent}% Reward Balance: </span>
            <strong className="font-mono font-extrabold text-white tabular-nums">
              ₹{rewardSummary.availableReward.toLocaleString('en-IN')}
            </strong>
          </div>
        </div>
      </div>

      {activeCoupons.length === 0 ? (
        <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-neutral-400">
          अभी कोई अलग कूपन कोड सक्रिय नहीं है। आपकी हर बुकिंग पर <strong className="text-white">{rewardPercent}% रिवॉर्ड</strong> जुड़ेगा।
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {activeCoupons.map((coupon) => {
            const discountText =
              coupon.discountType === 'percent'
                ? `${coupon.discountValue}% OFF`
                : `₹${coupon.discountValue.toLocaleString('en-IN')} OFF`;
            return (
              <div
                key={coupon.id}
                className="p-3 rounded-xl bg-neutral-950 border border-amber-500/30 flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold font-mono text-emerald-400 tabular-nums">
                    {discountText}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCoupon(coupon.code)}
                    className="px-2 py-0.5 rounded-md bg-neutral-900 border border-neutral-700 text-amber-300 font-mono font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                    title="Copy Code"
                  >
                    <span>{coupon.code}</span>
                    {copiedCode === coupon.code ? (
                      <Check className="w-2.5 h-2.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-2.5 h-2.5" />
                    )}
                  </button>
                </div>

                <div className="text-[10px] text-neutral-400 leading-snug line-clamp-2">
                  {coupon.paymentModeScope === 'ALL' ? 'UPI & Cash' : coupon.paymentModeScope}
                  {coupon.minOrderAmount && coupon.minOrderAmount > 0
                    ? ` · Min ₹${coupon.minOrderAmount.toLocaleString('en-IN')}`
                    : ''}
                  {coupon.description ? ` — ${coupon.description}` : ''}
                </div>

                <button
                  type="button"
                  onClick={() => onOpenBookingForm({ couponCode: coupon.code })}
                  className="w-full py-1.5 px-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <span>Use {coupon.code}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderReferSection = () => (
    <div className="p-5 sm:p-6 rounded-3xl bg-neutral-900 border border-cyan-500/35 shadow-xl space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <Share2 className="w-5 h-5 text-cyan-400" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-white">
              Refer & Earn / दोस्तों को रेफर करें
            </h3>
            <p className="text-xs text-neutral-400">
              अपने दोस्तों, रिश्तेदारों व गाँव में {business.businessNameEn || 'SK Sound DJ Bandhi'} शेयर करें
            </p>
          </div>
        </div>

        <div className="px-3.5 py-2 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center gap-2 w-fit">
          <Users className="w-4 h-4 text-emerald-400" />
          <span className="text-xs text-neutral-300">
            Joined via Code:{' '}
            <strong className="text-emerald-400 font-mono">{referredFriendsCount}</strong>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-2.5">
          <div className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">
            आपका रेफरल कोड (Your Referral Code)
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-xl font-mono font-extrabold text-amber-400 tracking-widest">
              {myReferralCode}
            </span>
            <button
              type="button"
              onClick={() => handleCopyReferral('code', myReferralCode)}
              className="px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              {copiedReferral === 'code' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-amber-400" />
                  <span>Copy Code</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-2.5">
          <div className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">
            रेफरल लिंक (Invite Link)
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono text-cyan-300 truncate">{referralShareUrl}</span>
            <button
              type="button"
              onClick={() => handleCopyReferral('link', referralShareUrl)}
              className="px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-white flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {copiedReferral === 'link' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <a
          href={referralWhatsAppUrl}
          target="_blank"
          rel="noreferrer"
          className="flex-1 min-w-[200px] min-h-[44px] px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow transition-colors"
        >
          <MessageSquare className="w-4 h-4" />
          <span>WhatsApp पर Refer करें</span>
        </a>

        <button
          type="button"
          onClick={handleNativeShareReferral}
          className="flex-1 min-w-[180px] min-h-[44px] px-4 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow cursor-pointer transition-colors"
        >
          <Share2 className="w-4 h-4" />
          <span>Share Link / शेयर करें</span>
        </button>
      </div>
    </div>
  );

  const popupMeta: Record<
    Exclude<CustomerPortalTab, 'overview' | 'bookings'>,
    { title: string; subtitle: string; icon: React.ReactNode }
  > = {
    rates: {
      title: `Rate List / सामान व रेट लिस्ट (${ratePlans.length})`,
      subtitle: 'DJ · Light · बर्तन · टेबल-कुर्सी · कपड़ा',
      icon: <Layers className="w-5 h-5 text-amber-400" />
    },
    coupons: {
      title: `Coupon Codes & ${rewardPercent}% Reward / कूपन`,
      subtitle: `रिवॉर्ड बैलेंस: ₹${rewardSummary.availableReward.toLocaleString('en-IN')}`,
      icon: <Tag className="w-5 h-5 text-emerald-400" />
    },
    location: {
      title: 'Shop Location & Contact / दुकान लोकेशन',
      subtitle: 'Bandhi, Khorimahuwa, Rajdhanwar',
      icon: <MapPin className="w-5 h-5 text-amber-400" />
    },
    refer: {
      title: 'Refer & Earn / दोस्तों को रेफर करें',
      subtitle: `आपका कोड: ${myReferralCode}`,
      icon: <Share2 className="w-5 h-5 text-cyan-400" />
    }
  };

  const showDashboardModal =
    activeTab === 'rates' ||
    activeTab === 'coupons' ||
    activeTab === 'location' ||
    activeTab === 'refer';

  return (
    <div id="home" className="pt-5 pb-6 bg-neutral-950 text-neutral-100">
      {/* MAIN CUSTOMER PORTAL HUB (Always visible behind popups — only clicked popup opens) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 pb-8">
        {/* 1. Welcome Customer Header */}
        <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-neutral-900 via-neutral-900 to-black text-white border border-neutral-800 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden border-2 border-amber-400 bg-neutral-950 flex items-center justify-center shrink-0">
              {currentCustomer.photoUrl ? (
                <img
                  src={currentCustomer.photoUrl}
                  alt={currentCustomer.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-7 h-7 text-amber-400" />
              )}
            </div>

            <div className="space-y-0.5 min-w-0">
              <div className="text-xs font-medium text-amber-400 flex items-center gap-2">
                <span>Customer Portal</span>
                <span aria-hidden="true" className="text-neutral-600">·</span>
                <span className="font-mono text-neutral-300">+91 {currentCustomer.mobile}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white truncate">
                Welcome, {currentCustomer.name}
              </h1>
              <p className="text-xs sm:text-sm font-medium text-amber-200/95 leading-relaxed pt-0.5">
                🙏 प्रणाम! {business.businessNameEn || 'SK Sound DJ Bandhi'} की वेबसाइट पर पधारने के लिए आपका दिल से धन्यवाद — आपकी शादी, पार्टी व हर शुभ उत्सव को यादगार बनाने के लिए हम हमेशा तैयार हैं।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenBookingForm()}
              className="min-h-[42px] px-5 py-2 rounded-2xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer shadow-md"
            >
              <PlusCircle className="w-4 h-4" />
              <span>बुकिंग करें (Book DJ)</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 border border-neutral-700 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* 2. Prominent Owner Contact Card */}
        <div className="p-4 sm:p-5 rounded-3xl bg-neutral-900 border-2 border-amber-500/40 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="relative shrink-0">
              <div className="w-20 h-24 sm:w-24 sm:h-28 rounded-2xl overflow-hidden border-2 border-amber-400 shadow-lg bg-neutral-950">
                <img
                  src={ownerPhotoSrc}
                  alt="Sikandra Kumar Pandit"
                  className="w-full h-full object-cover object-top"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/assets/owner_sikandar_pandit.jpg';
                  }}
                />
              </div>
              <div
                className="absolute -top-2 -right-2 bg-emerald-500 text-black p-1.5 rounded-full shadow"
                title="Verified Owner"
              >
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>

            <div className="space-y-1 min-w-0">
              <span className="inline-block px-2.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 font-bold text-[11px] uppercase tracking-wider">
                मालिक / Proprietor
              </span>
              <h2 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight">
                {business.ownerNameEn || 'Sikandra Kumar Pandit'}
              </h2>
              <div className="text-xs sm:text-sm text-neutral-300 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{business.addressEn || 'Bandhi, Khorimahuwa, Rajdhanwar'}</span>
              </div>
              <div className="text-sm sm:text-base font-mono font-extrabold text-emerald-400">
                +91 {business.phone}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
            <a
              href={`tel:${business.phone}`}
              className="flex-1 sm:flex-initial min-h-[44px] px-5 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <Phone className="w-4 h-4" />
              <span>Call Owner</span>
            </a>

            <a
              href={`https://wa.me/${business.whatsapp}?text=Hello%20Sikandra%20ji,%20I%20would%20like%20to%20book%20SK%20Sound%20DJ.`}
              target="_blank"
              rel="noreferrer"
              className="flex-1 sm:flex-initial min-h-[44px] px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <MessageSquare className="w-4 h-4" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>

        {/* 3. LARGE TAP-TO-OPEN HUB CARDS (Book DJ Now prominently first & larger; Opens Focused Popup with Right-Corner Close Button) */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
          {hubCards.map((card) =>
            card.featured ? (
              <button
                key={card.id}
                type="button"
                onClick={card.onClick}
                className={`col-span-2 lg:col-span-3 p-6 sm:p-7 min-h-[168px] sm:min-h-[192px] rounded-3xl bg-neutral-900 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-5 cursor-pointer transition-all hover:-translate-y-0.5 shadow-2xl ${card.accentClass}`}
              >
                <div className="flex items-center gap-4 sm:gap-5 min-w-0">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-amber-400 flex items-center justify-center shrink-0 shadow-lg">
                    {card.icon}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="inline-flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-amber-400 text-black text-[11px] font-extrabold uppercase tracking-wider">
                        {card.accentBadge || 'Featured'}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] font-bold text-amber-300">
                        {card.badge}
                      </span>
                    </div>
                    <div className="text-xl sm:text-3xl font-extrabold text-white leading-tight">
                      {card.titleEn}
                    </div>
                    <div className="text-sm sm:text-base font-bold text-amber-300">
                      {card.titleHi}
                    </div>
                    <div className="text-xs sm:text-sm text-neutral-300">
                      {card.subtitle}
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3 rounded-2xl bg-amber-400 text-black font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg shrink-0">
                  <span>अभी बुकिंग शुरू करें</span>
                  <ArrowRight className="w-5 h-5" />
                </div>
              </button>
            ) : (
              <button
                key={card.id}
                type="button"
                onClick={card.onClick}
                className={`p-5 sm:p-6 min-h-[155px] sm:min-h-[175px] rounded-3xl bg-neutral-900 border text-left flex flex-col justify-between gap-4 cursor-pointer transition-all hover:-translate-y-0.5 hover:bg-neutral-900/95 shadow-xl ${card.accentClass}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-center justify-center shrink-0">
                    {card.icon}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="px-2.5 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] font-extrabold font-mono text-amber-300 whitespace-nowrap">
                      {card.badge}
                    </span>
                    {card.accentBadge && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-400 text-black text-[10px] font-extrabold uppercase">
                        {card.accentBadge}
                      </span>
                    )}
                  </div>
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="text-base sm:text-lg font-extrabold text-white leading-snug">
                    {card.titleEn}
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-amber-300/90 leading-snug">
                    {card.titleHi}
                  </div>
                  <div className="text-[11px] text-neutral-400 line-clamp-1 pt-0.5">
                    {card.subtitle}
                  </div>
                </div>
              </button>
            )
          )}
        </div>

        {/* 4. COUPON CODES & REWARD (Compact Scroll Section) */}
        {renderCompactCouponsAndReward()}
      </div>

      {/* UNIFIED POPUP MODAL FOR RATE LIST, COUPONS, LOCATION & REFER (Right-Side Corner Close Button) */}
      {showDashboardModal && (
        <div
          className="fixed inset-0 z-[45] flex items-center justify-center p-2 sm:p-5 bg-black/85 backdrop-blur-sm"
          onClick={() => onChangeTab('overview')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-6xl max-h-[92dvh] flex flex-col rounded-3xl bg-neutral-950 text-neutral-100 border border-neutral-800 shadow-2xl overflow-hidden"
          >
            {/* Popup Top Bar with Right Corner Close Button */}
            <div className="px-4 sm:px-6 py-3.5 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-center justify-center shrink-0">
                  {popupMeta[activeTab as Exclude<CustomerPortalTab, 'overview' | 'bookings'>].icon}
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                    {popupMeta[activeTab as Exclude<CustomerPortalTab, 'overview' | 'bookings'>].title}
                  </h2>
                  <p className="text-[11px] text-neutral-400 truncate">
                    {popupMeta[activeTab as Exclude<CustomerPortalTab, 'overview' | 'bookings'>].subtitle}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onChangeTab('overview')}
                className="min-w-[44px] min-h-[42px] px-3 rounded-xl bg-neutral-800 hover:bg-rose-950/80 text-neutral-200 hover:text-white border border-neutral-700 hover:border-rose-600/60 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                aria-label="Close Popup"
              >
                <X className="w-5 h-5" />
                <span className="hidden sm:inline">Close</span>
              </button>
            </div>

            {/* Scrollable Popup Content */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-5">
              {activeTab === 'rates' && ratesPopupContent}
              {activeTab === 'coupons' && renderCompactCouponsAndReward()}
              {activeTab === 'location' && locationPopupContent}
              {activeTab === 'refer' && renderReferSection()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
