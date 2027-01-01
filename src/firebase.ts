import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { BuyerRegistration, TicketRecord } from './types/ticket.ts';

const app = initializeApp(firebaseConfig);

function createFirestoreDb() {
  const databaseId = firebaseConfig.firestoreDatabaseId;
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 15 },
      },
      databaseId,
    );
  } catch {
    return getFirestore(app, databaseId);
  }
}

export const db = createFirestoreDb();
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (typeof window === 'undefined') return;
  if (!firebaseConfig.projectId || !firebaseConfig.apiKey || !firebaseConfig.firestoreDatabaseId) {
    console.error('Please check your Firebase configuration.');
    return;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore backend is currently unreachable; operating in offline mode until connectivity returns.');
    }
  }
}
void testConnection();

export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.owned';

// Keep Google OAuth access token in memory only (never localStorage/sessionStorage).
let cachedGoogleAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;

function storeAccessTokenInMemory(token: string | undefined): string | null {
  if (!token) return null;
  cachedGoogleAccessToken = token;
  cachedTokenExpiresAt = Date.now() + 55 * 60_000;
  return token;
}

export function getCachedGoogleAccessToken(): string | null {
  if (!cachedGoogleAccessToken) return null;
  if (Date.now() > cachedTokenExpiresAt) {
    cachedGoogleAccessToken = null;
    cachedTokenExpiresAt = 0;
    return null;
  }
  return cachedGoogleAccessToken;
}

export function clearGoogleAccessToken(): void {
  cachedGoogleAccessToken = null;
  cachedTokenExpiresAt = 0;
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.addScope(GOOGLE_CALENDAR_SCOPE);
  const credential = await signInWithPopup(auth, provider);
  const oauthCredential = GoogleAuthProvider.credentialFromResult(credential);
  storeAccessTokenInMemory(oauthCredential?.accessToken);
  return credential.user;
}

export async function connectGoogleCalendar(): Promise<{ user: User; accessToken: string }> {
  const provider = new GoogleAuthProvider();
  provider.addScope(GOOGLE_CALENDAR_SCOPE);
  provider.setCustomParameters({ prompt: 'consent' });
  const credential = await signInWithPopup(auth, provider);
  const oauthCredential = GoogleAuthProvider.credentialFromResult(credential);
  const accessToken = storeAccessTokenInMemory(oauthCredential?.accessToken);
  if (!accessToken) {
    throw new Error('دسترسی به تقویم گوگل دریافت نشد. لطفاً دوباره تلاش کنید.');
  }
  return { user: credential.user, accessToken };
}

export async function signOutUser(): Promise<void> {
  clearGoogleAccessToken();
  await signOut(auth);
}

export async function syncUserAndTicketToFirestore(
  user: User,
  buyer: BuyerRegistration,
  ticket: TicketRecord,
): Promise<void> {
  if (!user.emailVerified) return;

  const uid = user.uid;
  const userDocPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const existingUser = await getDoc(userRef);
    if (!existingUser.exists()) {
      await setDoc(userRef, {
        uid,
        displayName: (buyer.fullName || user.displayName || 'کاربر تالار').slice(0, 80),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userDocPath);
  }

  const profilePath = `users/${uid}/private/profile`;
  try {
    await setDoc(doc(db, 'users', uid, 'private', 'profile'), {
      uid,
      fullName: buyer.fullName.slice(0, 100),
      phone: buyer.phone.slice(0, 11),
      nationalId: buyer.nationalId.slice(0, 10),
      email: (buyer.email || user.email || `${buyer.phone}@guest.talarhonar.ir`).slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }

  const safeTicketId = ticket.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const ticketPath = `users/${uid}/tickets/${safeTicketId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'tickets', safeTicketId), {
      userId: uid,
      ticketNumber: ticket.ticketNumber.slice(0, 32),
      trackingCode: ticket.trackingCode.slice(0, 32),
      performanceId: ticket.performanceId.slice(0, 64),
      performanceTitle: ticket.performanceTitle.slice(0, 140),
      venue: ticket.venue.slice(0, 100),
      dateLabel: ticket.dateLabel.slice(0, 60),
      timeLabel: ticket.timeLabel.slice(0, 30),
      seats: ticket.seats.slice(0, 6),
      totalAmount: ticket.totalAmount,
      buyerName: ticket.buyerName.slice(0, 100),
      buyerPhone: ticket.buyerPhone.slice(0, 11),
      status: 'confirmed',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ticketPath);
  }
}

export interface StoredFirestoreTicket {
  id: string;
  ticketNumber: string;
  trackingCode: string;
  performanceId: string;
  performanceTitle: string;
  venue: string;
  dateLabel: string;
  timeLabel: string;
  seats: string[];
  totalAmount: number;
  buyerName: string;
  buyerPhone: string;
  status: string;
  createdAtIso?: string;
}

export async function fetchUserTicketsFromFirestore(
  user: User,
): Promise<StoredFirestoreTicket[]> {
  if (!user.emailVerified) return [];
  const uid = user.uid;
  const path = `users/${uid}/tickets`;
  try {
    const q = query(
      collection(db, 'users', uid, 'tickets'),
      where('userId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Omit<StoredFirestoreTicket, 'id' | 'createdAtIso'> & {
        createdAt?: { toDate?: () => Date };
      };
      return {
        id: d.id,
        ticketNumber: data.ticketNumber,
        trackingCode: data.trackingCode,
        performanceId: data.performanceId,
        performanceTitle: data.performanceTitle,
        venue: data.venue,
        dateLabel: data.dateLabel,
        timeLabel: data.timeLabel,
        seats: data.seats,
        totalAmount: data.totalAmount,
        buyerName: data.buyerName,
        buyerPhone: data.buyerPhone,
        status: data.status,
        createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserProfileFromFirestore(
  user: User,
): Promise<(BuyerRegistration & { updatedAtIso?: string }) | null> {
  if (!user.emailVerified) return null;
  const uid = user.uid;
  const profilePath = `users/${uid}/private/profile`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
    if (!snap.exists()) return null;
    const data = snap.data() as {
      fullName?: string;
      phone?: string;
      nationalId?: string;
      email?: string;
      updatedAt?: { toDate?: () => Date };
    };
    return {
      fullName: data.fullName ?? user.displayName ?? '',
      phone: data.phone ?? '',
      nationalId: data.nationalId ?? '',
      email: data.email ?? user.email ?? '',
      updatedAtIso: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }
}

export async function updateUserProfileInFirestore(
  user: User,
  profile: BuyerRegistration,
): Promise<void> {
  if (!user.emailVerified) return;
  const uid = user.uid;
  const userDocPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const existingUser = await getDoc(userRef);
    const nextDisplayName = (profile.fullName || user.displayName || 'کاربر تالار').slice(0, 80);
    if (!existingUser.exists()) {
      await setDoc(userRef, {
        uid,
        displayName: nextDisplayName,
        createdAt: serverTimestamp(),
      });
    } else if (existingUser.data().displayName !== nextDisplayName) {
      await setDoc(userRef, {
        uid,
        displayName: nextDisplayName,
        createdAt: existingUser.data().createdAt,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userDocPath);
  }

  const profilePath = `users/${uid}/private/profile`;
  try {
    await setDoc(doc(db, 'users', uid, 'private', 'profile'), {
      uid,
      fullName: profile.fullName.slice(0, 100),
      phone: profile.phone.slice(0, 11),
      nationalId: profile.nationalId.slice(0, 10),
      email: (profile.email || user.email || `${profile.phone}@guest.talarhonar.ir`).slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

