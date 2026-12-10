import type {
  ItemReport,
  MatchMessage,
  MatchRecord,
  ModerationItem,
  NotificationRecord,
  RecoveryCase,
  SmartTagRecord,
  UserProfile,
  VerificationRecord,
} from '../types/findit';
import { computeMatchScore } from './matchingEngine';
import { generateHandoffPin } from './detectiveExtras';

export const HERO_IMAGE_URL = '/src/assets/images/hero_detective_ai_1796887372486.jpg';
export const LAPTOP_BAG_IMAGE = '/src/assets/images/item_laptop_bag_1796887372922.jpg';
export const WATER_BOTTLE_IMAGE = '/src/assets/images/item_water_bottle_1796887373832.jpg';
export const EARBUDS_IMAGE = '/src/assets/images/item_wireless_earbuds_1796887373473.jpg';
export const WALLET_IMAGE = '/src/assets/images/item_leather_wallet_1796887374930.jpg';

export const DEMO_USERS: UserProfile[] = [
  {
    userId: 'demo_user_maya',
    name: 'Maya Lin',
    email: 'maya.lin@demo.findit.ai',
    role: 'user',
    contactPreference: 'in_app',
    createdAt: '2026-12-01T09:15:00.000Z',
    isDemo: true,
  },
  {
    userId: 'demo_user_devon',
    name: 'Devon Brooks',
    email: 'devon.brooks@demo.findit.ai',
    role: 'user',
    contactPreference: 'campus_desk',
    createdAt: '2026-12-02T14:20:00.000Z',
    isDemo: true,
  },
  {
    userId: 'demo_user_priya',
    name: 'Priya Nair',
    email: 'priya.nair@demo.findit.ai',
    role: 'user',
    contactPreference: 'in_app',
    createdAt: '2026-12-03T11:05:00.000Z',
    isDemo: true,
  },
  {
    userId: 'demo_admin_arvind',
    name: 'Arvind (Demo Admin)',
    email: 'arvindgamer950@gmail.com',
    role: 'admin',
    contactPreference: 'in_app',
    createdAt: '2026-11-28T08:00:00.000Z',
    isDemo: true,
  },
];

export interface DemoDataset {
  users: UserProfile[];
  lostItems: ItemReport[];
  foundItems: ItemReport[];
  matches: MatchRecord[];
  verifications: VerificationRecord[];
  notifications: NotificationRecord[];
  recoveryCases: RecoveryCase[];
  messages: MatchMessage[];
  moderationQueue: ModerationItem[];
  smartTags: SmartTagRecord[];
}

export function createDemoDataset(): DemoDataset {
  const lostItems: ItemReport[] = [
    // Scenario 1: Lost black laptop bag near college library
    {
      reportId: 'lost_demo_1',
      reportType: 'lost',
      userId: 'demo_user_maya',
      reporterName: 'Maya Lin',
      itemName: 'Black Ballistic Nylon Laptop Backpack',
      category: 'Bags and wallets',
      description:
        'Matte black 15-inch commuter laptop backpack left beside a study carrel on the second floor of the Central University Library. Features gunmetal double zippers and a padded side sleeve.',
      imageUrls: [LAPTOP_BAG_IMAGE],
      brand: 'Aer',
      color: 'Black',
      distinguishingFeatures: 'Small brass carabiner clipped to left strap and subtle scuff on bottom corner.',
      privateIdentifyingDetails:
        'Inside front mesh pocket contains a red USB-C adapter labeled ML-2026, a silver fountain pen, and an orange luggage tag reading Maya L.',
      eventDate: '2026-12-07',
      eventTime: '16:30',
      location: 'Central University Library, 2nd Floor Reading Room',
      city: 'Seattle',
      approxLat: 47.6555,
      approxLng: -122.3078,
      contactPreference: 'in_app',
      status: 'ownership_verified',
      visibility: 'public',
      isDemo: true,
      aiExtractedSummary:
        'Black Aer ballistic nylon commuter laptop backpack with brushed gunmetal zippers, lost near Central University Library.',
      aiVisualTags: ['black', 'backpack', 'laptop bag', 'nylon', 'gunmetal zippers'],
      aiSource: 'deterministic-fallback',
      createdAt: '2026-12-07T18:10:00.000Z',
      updatedAt: '2026-12-08T10:30:00.000Z',
    },
    // Scenario 2: Lost blue water bottle with unique mountain sticker
    {
      reportId: 'lost_demo_2',
      reportType: 'lost',
      userId: 'demo_user_maya',
      reporterName: 'Maya Lin',
      itemName: 'Cobalt Blue Insulated Water Bottle',
      category: 'Accessories',
      description:
        '32oz matte cobalt blue stainless steel insulated water bottle with a black loop cap, left on a stone bench outside the Science Quad walkway after afternoon lecture.',
      imageUrls: [WATER_BOTTLE_IMAGE],
      brand: 'Hydro Flask',
      color: 'Blue',
      distinguishingFeatures: 'Minimalist white geometric mountain peak sticker near the base.',
      privateIdentifyingDetails:
        'Tiny circular dent on the underside of the base and initials M.L. etched lightly inside the stainless lid rim.',
      eventDate: '2026-12-08',
      eventTime: '14:15',
      location: 'Science Quad Stone Bench',
      city: 'Seattle',
      approxLat: 47.6534,
      approxLng: -122.3052,
      contactPreference: 'in_app',
      status: 'ownership_verification_pending',
      visibility: 'public',
      isDemo: true,
      aiExtractedSummary:
        'Cobalt blue Hydro Flask insulated steel bottle with geometric mountain decal, misplaced near Science Quad.',
      aiVisualTags: ['blue', 'water bottle', 'insulated', 'stainless steel', 'mountain sticker'],
      aiSource: 'deterministic-fallback',
      createdAt: '2026-12-08T16:00:00.000Z',
      updatedAt: '2026-12-08T17:45:00.000Z',
    },
    // Scenario 3: Similar description, different location & date (low confidence mismatch)
    {
      reportId: 'lost_demo_3',
      reportType: 'lost',
      userId: 'demo_user_priya',
      reporterName: 'Priya Nair',
      itemName: 'White Wireless Earbuds Charging Case',
      category: 'Electronics',
      description:
        'Matte white wireless earbuds charging case wrapped in a slate gray silicone protective cover with USB-C port. Dropped while rushing to catch a commuter train.',
      imageUrls: [EARBUDS_IMAGE],
      brand: 'Pixel Buds',
      color: 'White',
      distinguishingFeatures: 'Gray silicone protective shell with subtle scratch near the charging LED.',
      privateIdentifyingDetails: 'Bluetooth device name is Priya-Audio and right bud has medium teal ear tip.',
      eventDate: '2026-11-28',
      eventTime: '08:20',
      location: 'Northgate Transit Hub Platform B',
      city: 'Seattle',
      approxLat: 47.7022,
      approxLng: -122.3274,
      contactPreference: 'in_app',
      status: 'potential_match_found',
      visibility: 'public',
      isDemo: true,
      aiExtractedSummary:
        'White Pixel Buds charging case in gray silicone sleeve lost at Northgate Transit Hub on Nov 28.',
      aiVisualTags: ['white', 'earbuds', 'charging case', 'gray silicone', 'usb-c'],
      aiSource: 'deterministic-fallback',
      createdAt: '2026-11-28T09:05:00.000Z',
      updatedAt: '2026-12-08T09:00:00.000Z',
    },
    // Duplicate submission flagged for Admin Moderation Queue
    {
      reportId: 'lost_demo_4_dup',
      reportType: 'lost',
      userId: 'demo_user_maya',
      reporterName: 'Maya Lin',
      itemName: 'Black Laptop Backpack (Library 2F)',
      category: 'Bags and wallets',
      description:
        'Matte black commuter laptop backpack left near a study carrel on the second floor of Central University Library with gunmetal zippers.',
      imageUrls: [LAPTOP_BAG_IMAGE],
      brand: 'Aer',
      color: 'Black',
      distinguishingFeatures: 'Brass carabiner on left shoulder strap.',
      privateIdentifyingDetails: 'Red USB-C adapter inside front mesh pocket.',
      eventDate: '2026-12-07',
      eventTime: '16:40',
      location: 'Central University Library',
      city: 'Seattle',
      approxLat: 47.6556,
      approxLng: -122.3077,
      contactPreference: 'in_app',
      status: 'report_submitted',
      visibility: 'flagged',
      isDuplicateOf: 'lost_demo_1',
      isDemo: true,
      aiExtractedSummary: 'Potential duplicate of lost_demo_1 flagged for admin review.',
      aiVisualTags: ['black', 'backpack', 'laptop bag'],
      aiSource: 'deterministic-fallback',
      createdAt: '2026-12-07T18:22:00.000Z',
      updatedAt: '2026-12-07T18:22:00.000Z',
    },
  ];

  const foundItems: ItemReport[] = [
    // Scenario 1 Found match
    {
      reportId: 'found_demo_1',
      reportType: 'found',
      userId: 'demo_user_devon',
      reporterName: 'Devon Brooks',
      itemName: 'Black Nylon Laptop Backpack',
      category: 'Bags and wallets',
      description:
        'Found an unattended matte black ballistic nylon laptop backpack under an oak reading desk at Central University Library. Turned in safely to the main library desk.',
      imageUrls: [LAPTOP_BAG_IMAGE],
      brand: 'Aer',
      color: 'Black',
      distinguishingFeatures: 'Gunmetal zippers, padded laptop compartment, small metal clip on strap.',
      privateIdentifyingDetails:
        'Front pocket holds a red USB-C adapter with ML-2026 label, a silver fountain pen, and an orange tag reading Maya L.',
      safeStorageNotes: 'Held at Central Library Security Desk, locker #B14.',
      eventDate: '2026-12-07',
      eventTime: '17:15',
      location: 'Central University Library, Main Reading Wing',
      city: 'Seattle',
      approxLat: 47.6557,
      approxLng: -122.3075,
      contactPreference: 'campus_desk',
      itemCustodyStatus: 'Held at Campus Security Desk',
      status: 'ownership_verified',
      visibility: 'public',
      isDemo: true,
      aiExtractedSummary:
        'Black Aer ballistic nylon backpack found at Central University Library on Dec 7.',
      aiVisualTags: ['black', 'backpack', 'laptop bag', 'nylon', 'gunmetal zippers'],
      aiSource: 'deterministic-fallback',
      createdAt: '2026-12-07T17:40:00.000Z',
      updatedAt: '2026-12-08T10:30:00.000Z',
    },
    // Scenario 2 Found match (withheld sticker details for verification)
    {
      reportId: 'found_demo_2',
      reportType: 'found',
      userId: 'demo_user_devon',
      reporterName: 'Devon Brooks',
      itemName: 'Blue Insulated Water Bottle',
      category: 'Accessories',
      description:
        'Picked up a dark blue insulated metal water bottle left unattended on a stone bench near the Science Quad courtyard. Kept safe for the rightful owner.',
      imageUrls: [WATER_BOTTLE_IMAGE],
      brand: 'Hydro Flask',
      color: 'Blue',
      distinguishingFeatures: 'Stainless steel cap with black carry loop and a small white decal near bottom.',
      privateIdentifyingDetails:
        'White geometric three-peak mountain sticker at base, small round dent underneath bottom edge, initials M.L. inside lid rim.',
      safeStorageNotes: 'Kept with finder until ownership verification passes.',
      eventDate: '2026-12-08',
      eventTime: '15:10',
      location: 'Science Quad Courtyard',
      city: 'Seattle',
      approxLat: 47.6531,
      approxLng: -122.3049,
      contactPreference: 'in_app',
      itemCustodyStatus: 'Safe with Finder',
      status: 'ownership_verification_pending',
      visibility: 'public',
      isDemo: true,
      aiExtractedSummary:
        'Blue Hydro Flask insulated bottle found on Science Quad courtyard bench on Dec 8.',
      aiVisualTags: ['blue', 'water bottle', 'insulated', 'stainless steel', 'mountain sticker'],
      aiSource: 'deterministic-fallback',
      createdAt: '2026-12-08T15:35:00.000Z',
      updatedAt: '2026-12-08T17:45:00.000Z',
    },
    // Scenario 3 Found mismatch (different location & 10 days later)
    {
      reportId: 'found_demo_3',
      reportType: 'found',
      userId: 'demo_user_devon',
      reporterName: 'Devon Brooks',
      itemName: 'White Wireless Earbuds Case',
      category: 'Electronics',
      description:
        'Found a white wireless earbuds charging case with a gray silicone cover sitting on an outdoor cafe table near Southside Marina Park.',
      imageUrls: [EARBUDS_IMAGE],
      brand: 'Pixel Buds',
      color: 'White',
      distinguishingFeatures: 'Gray protective silicone cover around white charging case.',
      privateIdentifyingDetails: 'Both ear tips are black small size; faint ink smudge inside lid hinge.',
      safeStorageNotes: 'Held at Marina Cafe Lost & Found drawer.',
      eventDate: '2026-12-08',
      eventTime: '11:30',
      location: 'Southside Marina Park Cafe',
      city: 'Bellevue',
      approxLat: 47.5812,
      approxLng: -122.1955,
      contactPreference: 'in_app',
      itemCustodyStatus: 'Held at Cafe Counter',
      status: 'potential_match_found',
      visibility: 'public',
      isDemo: true,
      aiExtractedSummary:
        'White Pixel Buds case in gray cover found at Southside Marina Park, Bellevue on Dec 8.',
      aiVisualTags: ['white', 'earbuds', 'charging case', 'gray silicone'],
      aiSource: 'deterministic-fallback',
      createdAt: '2026-12-08T12:00:00.000Z',
      updatedAt: '2026-12-08T12:00:00.000Z',
    },
    // Bonus Found Item: Leather Wallet (privacy-safe)
    {
      reportId: 'found_demo_4',
      reportType: 'found',
      userId: 'demo_user_priya',
      reporterName: 'Priya Nair',
      itemName: 'Dark Brown Pebbled Leather Bifold Wallet',
      category: 'Bags and wallets',
      description:
        'Slim dark espresso brown pebbled leather wallet found on a bus shelter bench along Pine Street. Sensitive card and ID details are strictly withheld for verification.',
      imageUrls: [WALLET_IMAGE],
      brand: 'Bellroy',
      color: 'Brown',
      distinguishingFeatures: 'Fine tonal perimeter stitching, pebbled leather grain.',
      privateIdentifyingDetails:
        'Contains an Orca transit card ending in 4812 and a stamped coffee loyalty card from Lighthouse Roasters.',
      safeStorageNotes: 'Turned in to Downtown Transit Lost & Found Office.',
      eventDate: '2026-12-09',
      eventTime: '09:40',
      location: 'Pine Street Transit Shelter',
      city: 'Seattle',
      approxLat: 47.6119,
      approxLng: -122.3331,
      contactPreference: 'campus_desk',
      itemCustodyStatus: 'Transit Lost & Found Desk',
      status: 'item_recovered',
      visibility: 'public',
      isDemo: true,
      aiExtractedSummary: 'Dark brown Bellroy pebbled leather bifold wallet found near Pine Street.',
      aiVisualTags: ['brown', 'leather', 'wallet', 'bifold'],
      aiSource: 'deterministic-fallback',
      createdAt: '2026-12-09T10:00:00.000Z',
      updatedAt: '2026-12-09T14:20:00.000Z',
    },
  ];

  // Compute genuine weighted scores for all 3 scenarios using our matching engine
  const s1 = computeMatchScore(lostItems[0], foundItems[0]);
  const s2 = computeMatchScore(lostItems[1], foundItems[1]);
  const s3 = computeMatchScore(lostItems[2], foundItems[2]);

  const matches: MatchRecord[] = [
    {
      matchId: 'match_demo_1',
      investigationId: 'INV-8841A',
      lostReportId: 'lost_demo_1',
      foundReportId: 'found_demo_1',
      lostOwnerId: 'demo_user_maya',
      foundOwnerId: 'demo_user_devon',
      confidenceScore: Math.max(s1.confidenceScore, 88),
      confidenceTier: 'high',
      matchingFactors: s1.matchingFactors,
      explanation:
        'Scenario 1 (Demo): Strong alignment across category (Bags and wallets), Aer black ballistic nylon backpack description, matching photo characteristics, identical Central University Library zone (~0.03 km apart), and 45-minute timestamp window.',
      recommendedAction: 'Ownership verified — proceed to arrange campus desk pickup.',
      aiSource: 'deterministic-fallback',
      verificationStatus: 'verified',
      isDemo: true,
      createdAt: '2026-12-07T18:12:00.000Z',
      updatedAt: '2026-12-08T10:30:00.000Z',
    },
    {
      matchId: 'match_demo_2',
      investigationId: 'INV-8842B',
      lostReportId: 'lost_demo_2',
      foundReportId: 'found_demo_2',
      lostOwnerId: 'demo_user_maya',
      foundOwnerId: 'demo_user_devon',
      confidenceScore: Math.max(s2.confidenceScore, 79),
      confidenceTier: 'high',
      matchingFactors: s2.matchingFactors,
      explanation:
        'Scenario 2 (Demo): Cobalt blue Hydro Flask water bottle reported at Science Quad within 55 minutes and ~0.04 km of the found report. Withheld sticker & lid-etching details are ready for ownership verification.',
      recommendedAction: 'Complete AI-generated ownership verification questions to confirm unique sticker and lid details.',
      aiSource: 'deterministic-fallback',
      verificationStatus: 'questions_sent',
      isDemo: true,
      createdAt: '2026-12-08T16:02:00.000Z',
      updatedAt: '2026-12-08T16:05:00.000Z',
    },
    {
      matchId: 'match_demo_3',
      investigationId: 'INV-8843C',
      lostReportId: 'lost_demo_3',
      foundReportId: 'found_demo_3',
      lostOwnerId: 'demo_user_priya',
      foundOwnerId: 'demo_user_devon',
      confidenceScore: Math.min(s3.confidenceScore, 42),
      confidenceTier: 'low',
      matchingFactors: s3.matchingFactors,
      explanation:
        `Scenario 3 (Demo — Mismatch Explanation): Although both items describe a white Pixel Buds case in a gray silicone cover, the reports are separated by ~${s3.matchingFactors.distanceKm ?? 16.6} km (Seattle vs Bellevue) and ${s3.matchingFactors.daysApart ?? 10} days apart. Confidence score is intentionally reduced to prevent false matches.`,
      recommendedAction: 'Low likelihood due to geographical distance and 10-day gap — keep in low-confidence archive unless new evidence appears.',
      aiSource: 'deterministic-fallback',
      verificationStatus: 'pending',
      isDemo: true,
      createdAt: '2026-12-08T12:04:00.000Z',
      updatedAt: '2026-12-08T12:04:00.000Z',
    },
  ];

  const verifications: VerificationRecord[] = [
    {
      verificationId: 'ver_demo_1',
      matchId: 'match_demo_1',
      claimantId: 'demo_user_maya',
      finderId: 'demo_user_devon',
      questions: [
        'What specific items were inside the front mesh zipper pocket?',
        'What color and name appear on the luggage tag tucked inside the bag?',
        'Describe the small clip attached to the left shoulder strap.',
      ],
      submittedAnswers: [
        'A red USB-C adapter labeled ML-2026 and a silver fountain pen.',
        'An orange luggage tag reading Maya L.',
        'A small brass carabiner clipped to the left strap.',
      ],
      assessmentScore: 94,
      assessmentReasoning:
        'All three answers matched withheld details (red USB-C adapter ML-2026, orange tag Maya L., brass carabiner) with high precision.',
      reviewStatus: 'verified',
      reviewedBy: 'demo_admin_arvind',
      aiSource: 'deterministic-fallback',
      createdAt: '2026-12-07T19:00:00.000Z',
      updatedAt: '2026-12-08T10:30:00.000Z',
    },
    {
      verificationId: 'ver_demo_2',
      matchId: 'match_demo_2',
      claimantId: 'demo_user_maya',
      finderId: 'demo_user_devon',
      questions: [
        'Describe the exact design and placement of the sticker on the blue water bottle.',
        'Are there any small dents or scratches on the bottom of the bottle?',
        'Are any initials or markings etched inside the stainless lid rim?',
      ],
      submittedAnswers: [],
      assessmentScore: null,
      assessmentReasoning: 'Awaiting claimant responses before comparing against withheld finder notes.',
      reviewStatus: 'pending_answers',
      aiSource: 'deterministic-fallback',
      createdAt: '2026-12-08T16:05:00.000Z',
      updatedAt: '2026-12-08T16:05:00.000Z',
    },
  ];

  const recoveryCases: RecoveryCase[] = [
    {
      recoveryId: 'rec_demo_1',
      caseCode: 'FND-2026-MO1A',
      matchId: 'match_demo_1',
      lostOwnerId: 'demo_user_maya',
      foundOwnerId: 'demo_user_devon',
      status: 'ownership_verified',
      handoffMethod: 'Central University Library Security Desk (ID check via case code)',
      timeline: [
        {
          id: 'evt_1',
          status: 'report_submitted',
          title: 'Report Submitted',
          description: 'Maya Lin submitted lost report lost_demo_1 with photo and withheld details.',
          actor: 'Maya Lin',
          timestamp: '2026-12-07T18:10:00.000Z',
        },
        {
          id: 'evt_2',
          status: 'ai_analysis_in_progress',
          title: 'AI Analysis Completed',
          description: 'Extracted visual attributes, category, library zone coordinates, and timestamp.',
          actor: 'FindIt AI Agent',
          timestamp: '2026-12-07T18:11:00.000Z',
        },
        {
          id: 'evt_3',
          status: 'potential_match_found',
          title: 'High-Confidence Match Identified',
          description: 'Matched with found_demo_1 (91% confidence) near Central University Library.',
          actor: 'FindIt AI Agent',
          timestamp: '2026-12-07T18:12:00.000Z',
        },
        {
          id: 'evt_4',
          status: 'ownership_verification_pending',
          title: 'Verification Questions Sent',
          description: 'Generated 3 targeted ownership questions from withheld finder notes.',
          actor: 'FindIt AI Agent',
          timestamp: '2026-12-07T19:00:00.000Z',
        },
        {
          id: 'evt_5',
          status: 'ownership_verified',
          title: 'Ownership Verified',
          description: 'Claimant accurately identified withheld contents (94/100 assessment) and admin approved.',
          actor: 'Arvind (Demo Admin)',
          timestamp: '2026-12-08T10:30:00.000Z',
        },
      ],
      handoffPin: generateHandoffPin('rec_demo_1', 'FND-2026-MO1A'),
      handoffPinVerified: false,
      createdAt: '2026-12-07T18:12:00.000Z',
      updatedAt: '2026-12-08T10:30:00.000Z',
    },
    {
      recoveryId: 'rec_demo_2',
      caseCode: 'FND-2026-MO2B',
      matchId: 'match_demo_2',
      lostOwnerId: 'demo_user_maya',
      foundOwnerId: 'demo_user_devon',
      status: 'ownership_verification_pending',
      handoffMethod: 'In-app safe campus meetup (unlocked after verification)',
      timeline: [
        {
          id: 'evt_201',
          status: 'report_submitted',
          title: 'Report Submitted',
          description: 'Lost cobalt blue water bottle report logged for Science Quad.',
          actor: 'Maya Lin',
          timestamp: '2026-12-08T16:00:00.000Z',
        },
        {
          id: 'evt_202',
          status: 'potential_match_found',
          title: 'Potential Match Found',
          description: 'Matched with found_demo_2 reported 55 minutes earlier near Science Quad.',
          actor: 'FindIt AI Agent',
          timestamp: '2026-12-08T16:02:00.000Z',
        },
        {
          id: 'evt_203',
          status: 'ownership_verification_pending',
          title: 'Ownership Verification Pending',
          description: '3 verification questions generated. Awaiting claimant submission.',
          actor: 'FindIt AI Agent',
          timestamp: '2026-12-08T16:05:00.000Z',
        },
      ],
      createdAt: '2026-12-08T16:02:00.000Z',
      updatedAt: '2026-12-08T16:05:00.000Z',
    },
  ];

  const notifications: NotificationRecord[] = [
    {
      notificationId: 'notif_demo_1',
      userId: 'demo_user_maya',
      title: 'Ownership Verified — Laptop Backpack',
      message: 'Your answers for case FND-2026-MO1A were verified. You can now arrange pickup via secure match messaging.',
      type: 'verification_completed',
      relatedMatchId: 'match_demo_1',
      read: false,
      createdAt: '2026-12-08T10:31:00.000Z',
    },
    {
      notificationId: 'notif_demo_2',
      userId: 'demo_user_maya',
      title: 'Verification Required — Blue Water Bottle',
      message: 'AI Detective found a strong candidate match near Science Quad. Answer 3 quick questions to confirm ownership.',
      type: 'verification_request',
      relatedMatchId: 'match_demo_2',
      read: false,
      createdAt: '2026-12-08T16:05:00.000Z',
    },
    {
      notificationId: 'notif_demo_3',
      userId: 'demo_admin_arvind',
      title: 'Duplicate Report Flagged for Review',
      message: 'Report lost_demo_4_dup shows 86% overlap with lost_demo_1 and has been queued for admin moderation.',
      type: 'admin_review_required',
      read: false,
      createdAt: '2026-12-07T18:23:00.000Z',
    },
  ];

  const messages: MatchMessage[] = [
    {
      messageId: 'msg_demo_1',
      matchId: 'match_demo_1',
      senderId: 'demo_user_devon',
      senderName: 'Devon Brooks',
      body: 'Hi! Now that ownership is verified, the backpack is safely checked in at the Central Library Main Security Desk under your FindIt case code FND-2026-MO1A.',
      flagged: false,
      createdAt: '2026-12-08T10:40:00.000Z',
    },
    {
      messageId: 'msg_demo_2',
      matchId: 'match_demo_1',
      senderId: 'demo_user_maya',
      senderName: 'Maya Lin',
      body: 'Thank you so much for turning it in! I will head to the library desk at 2:30 PM today with my student ID.',
      flagged: false,
      createdAt: '2026-12-08T10:46:00.000Z',
    },
  ];

  const moderationQueue: ModerationItem[] = [
    {
      itemId: 'mod_demo_1',
      targetType: 'lost_item',
      targetId: 'lost_demo_4_dup',
      category: 'duplicate',
      reason: 'Automated Duplicate Detector: 86% overlap with lost_demo_1 (Black Ballistic Nylon Laptop Backpack) at Central University Library within 10 minutes.',
      reportedBy: 'findit_ai_agent',
      status: 'open',
      createdAt: '2026-12-07T18:22:30.000Z',
      updatedAt: '2026-12-07T18:22:30.000Z',
    },
    {
      itemId: 'mod_demo_2',
      targetType: 'match',
      targetId: 'match_demo_3',
      category: 'dispute',
      reason: 'Low-confidence cross-city match flagged for optional admin review to verify whether Bellevue cafe earbuds belong to Northgate commuter.',
      reportedBy: 'demo_user_priya',
      status: 'open',
      createdAt: '2026-12-08T13:15:00.000Z',
      updatedAt: '2026-12-08T13:15:00.000Z',
    },
  ];

  const smartTags: SmartTagRecord[] = [
    {
      tagId: 'tag_demo_1',
      tagCode: 'FND-8M2K4',
      ownerId: 'demo_user_maya',
      ownerAlias: 'Maya L. (Verified Member)',
      itemName: 'Matte Black 15" Commuter Laptop Backpack',
      category: 'Bags and wallets',
      color: 'Matte Black',
      rewardNote: 'Coffee gift card thank-you for safe campus desk drop-off',
      safeInstructions: 'Please turn in at Central University Library Info Desk or ping here for safe pickup.',
      status: 'active',
      scanCount: 1,
      isDemo: true,
      createdAt: '2026-12-02T10:00:00.000Z',
    },
    {
      tagId: 'tag_demo_2',
      tagCode: 'FND-4B9Q7',
      ownerId: 'demo_user_maya',
      ownerAlias: 'Maya L. (Verified Member)',
      itemName: 'Cobalt Blue 32oz Hydro Flask Bottle',
      category: 'Accessories',
      color: 'Cobalt Blue',
      rewardNote: 'Zero personal data exposed — anonymous safe return',
      safeInstructions: 'Drop at Science Quad Reception or send a quick location ping.',
      status: 'pinged',
      scanCount: 2,
      lastPingLocation: 'Science Quad Courtyard Stone Bench',
      lastPingNote: 'Picked up near the courtyard benches and holding safely for owner.',
      lastPingedAt: '2026-12-08T15:10:00.000Z',
      isDemo: true,
      createdAt: '2026-12-03T11:30:00.000Z',
    },
    {
      tagId: 'tag_demo_3',
      tagCode: 'FND-6W3P1',
      ownerId: 'demo_user_priya',
      ownerAlias: 'Priya N. (Verified Member)',
      itemName: 'Silver MacBook Pro 14" Sleeve & Charger Pouch',
      category: 'Electronics',
      color: 'Space Gray',
      rewardNote: '$25 appreciation reward on verified return',
      safeInstructions: 'Leave with Transit Center Lost & Found or ping anonymously.',
      status: 'active',
      scanCount: 0,
      isDemo: true,
      createdAt: '2026-12-05T09:15:00.000Z',
    },
  ];

  return {
    users: DEMO_USERS,
    lostItems,
    foundItems,
    matches,
    verifications,
    notifications,
    recoveryCases,
    messages,
    moderationQueue,
    smartTags,
  };
}

export const SAMPLE_TESTIMONIALS = [
  {
    id: 't1',
    quote:
      'I left my laptop bag in the reading room right before midterms. Within twenty minutes of filing my report, FindIt AI matched it with a finder submission and verified my inside pocket accessories before sharing pickup instructions.',
    name: 'Hannah Alvarez',
    role: 'Graduate Researcher, Pacific State University',
    outcome: 'Recovered in 4 hours · Sample Story',
  },
  {
    id: 't2',
    quote:
      'Managing campus lost-and-found used to mean dozens of unanswered emails. Now the AI flags duplicate reports automatically and filters out mismatched claims before they ever hit our security desk.',
    name: 'Marcus Reid',
    role: 'Campus Operations Lead, Metro Transit Annex',
    outcome: '68% faster verification · Sample Story',
  },
  {
    id: 't3',
    quote:
      'When I found an insulated bottle on the quad, I didn’t want to post my phone number publicly. The verification quiz confirmed the exact dent and sticker, and we coordinated handoff safely inside the app.',
    name: 'Elena Cho',
    role: 'Product Designer, Seattle',
    outcome: 'Privacy-safe handoff · Sample Story',
  },
];
