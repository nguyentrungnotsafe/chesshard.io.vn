import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signOut,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  deleteUser,
  type User,
} from 'firebase/auth';
import type { PublicProfile, SavedGame, UserSettings } from '../types/chess';
import { DEFAULT_SETTINGS } from '../utils/constants';
import {
  applyAuthPersistence,
  auth,
  googleProvider,
  testFirestoreConnection,
} from '../services/firebase';
import {
  deleteAccountData,
  ensureUserProfiles,
  fetchUserGames,
  isUsernameAvailable,
  loadUserSettings,
  normalizeUsername,
  saveGameToFirestore,
  saveUserSettings,
  updateProfileInfo,
} from '../services/database';
import { getLocalGames, getLocalSettings, saveLocalGame, setLocalSettings } from '../services/localStore';
import { mapFirebaseErrorVi } from '../utils/sound';

interface AppContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: PublicProfile | null;
  settings: UserSettings;
  games: SavedGame[];
  isOnline: boolean;
  toast: { id: number; message: string; type: 'info' | 'success' | 'error' } | null;
  showToast: (message: string, type?: 'info' | 'success' | 'error') => void;
  updateSettings: (partial: Partial<UserSettings>) => Promise<void>;
  refreshGames: () => Promise<void>;
  recordCompletedGame: (game: SavedGame) => Promise<void>;
  refreshProfile: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string, rememberMe: boolean) => Promise<void>;
  registerWithEmail: (params: { username: string; email: string; password: string }) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUserProfile: (updates: Partial<Pick<PublicProfile, 'displayName' | 'photoURL' | 'country' | 'isPublic' | 'strongestAiDefeated'>>) => Promise<void>;
  deleteCurrentAccount: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [settings, setSettings] = useState<UserSettings>(() => getLocalSettings());
  const [games, setGames] = useState<SavedGame[]>(() => getLocalGames());
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [toast, setToast] = useState<{ id: number; message: string; type: 'info' | 'success' | 'error' } | null>(null);

  const showToast = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info') => {
    const id = Date.now();
    setToast({ id, message, type });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 4200);
  }, []);

  // Apply AMOLED theme class cleanly
  useEffect(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.classList.toggle('amoled', settings.theme === 'amoled');
  }, [settings.theme]);

  // Network connectivity listener
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      showToast('Đã kết nối lại internet.', 'success');
    };
    const onOffline = () => {
      setIsOnline(false);
      showToast('Bạn đang ngoại tuyến. Chế độ đấu với máy vẫn khả dụng.', 'info');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [showToast]);

  // Startup Firestore connectivity check & Auth state listener
  useEffect(() => {
    testFirestoreConnection().catch(() => {});

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const fallbackUsername =
            user.displayName?.replace(/[^a-zA-Z0-9_]/g, '') ||
            user.email?.split('@')[0]?.replace(/[^a-zA-Z0-9_]/g, '') ||
            `player_${user.uid.slice(0, 6)}`;
          const p = await ensureUserProfiles({
            uid: user.uid,
            email: user.email ?? '',
            preferredUsername: fallbackUsername,
            displayName: user.displayName || fallbackUsername,
            photoURL: user.photoURL ?? '',
            emailVerified: user.emailVerified,
          });
          setProfile(p);
          const remoteSettings = await loadUserSettings(user.uid);
          setSettings(remoteSettings);
          setLocalSettings(remoteSettings);
          const remoteGames = await fetchUserGames(user.uid, 50).catch(() => []);
          const localGames = getLocalGames();
          const mergedMap = new Map<string, SavedGame>();
          for (const g of [...remoteGames, ...localGames]) mergedMap.set(g.id, g);
          setGames(Array.from(mergedMap.values()).sort((a, b) => b.createdAt - a.createdAt));
        } catch (err) {
          console.warn('Profile hydration warning:', err instanceof Error ? err.message : String(err));
        }
      } else {
        setProfile(null);
        setGames(getLocalGames());
      }
      setAuthReady(true);
    });

    return () => unsub();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!firebaseUser) return;
    const fallbackUsername =
      firebaseUser.displayName?.replace(/[^a-zA-Z0-9_]/g, '') || `player_${firebaseUser.uid.slice(0, 6)}`;
    const p = await ensureUserProfiles({
      uid: firebaseUser.uid,
      email: firebaseUser.email ?? '',
      preferredUsername: fallbackUsername,
      displayName: firebaseUser.displayName || fallbackUsername,
      photoURL: firebaseUser.photoURL ?? '',
      emailVerified: firebaseUser.emailVerified,
    });
    setProfile(p);
  }, [firebaseUser]);

  const refreshGames = useCallback(async () => {
    const localGames = getLocalGames();
    if (!firebaseUser) {
      setGames(localGames);
      return;
    }
    try {
      const remoteGames = await fetchUserGames(firebaseUser.uid, 50);
      const mergedMap = new Map<string, SavedGame>();
      for (const g of [...remoteGames, ...localGames]) mergedMap.set(g.id, g);
      setGames(Array.from(mergedMap.values()).sort((a, b) => b.createdAt - a.createdAt));
    } catch {
      setGames(localGames);
    }
  }, [firebaseUser]);

  const updateSettings = useCallback(
    async (partial: Partial<UserSettings>) => {
      const next = { ...settings, ...partial };
      setSettings(next);
      setLocalSettings(next);
      if (firebaseUser) {
        await saveUserSettings(firebaseUser.uid, next).catch(() => {});
      }
    },
    [firebaseUser, settings],
  );

  const recordCompletedGame = useCallback(
    async (game: SavedGame) => {
      saveLocalGame(game);
      setGames((prev) => [game, ...prev.filter((g) => g.id !== game.id)]);
      if (firebaseUser && isOnline) {
        try {
          await saveGameToFirestore({ ...game, ownerId: firebaseUser.uid });
        } catch {
          showToast('Đã lưu cục bộ. Không thể đồng bộ ván đấu lên đám mây lúc này.', 'error');
        }
      }
      // Track strongest AI defeated on profile (non-competitive)
      if (
        firebaseUser &&
        profile &&
        game.mode === 'ai' &&
        game.aiLevel &&
        ((game.userColor === 'w' && game.result === 'white_win') ||
          (game.userColor === 'b' && game.result === 'black_win')) &&
        game.aiLevel > profile.strongestAiDefeated
      ) {
        await updateProfileInfo(firebaseUser.uid, { strongestAiDefeated: game.aiLevel }).catch(() => {});
        setProfile((prev) => (prev ? { ...prev, strongestAiDefeated: game.aiLevel! } : prev));
      }
    },
    [firebaseUser, isOnline, profile, showToast],
  );

  const loginWithGoogle = useCallback(async () => {
    try {
      await applyAuthPersistence(true);
      await signInWithPopup(auth, googleProvider);
      showToast('Đăng nhập Google thành công.', 'success');
    } catch (err) {
      throw new Error(mapFirebaseErrorVi(err));
    }
  }, [showToast]);

  const loginWithEmail = useCallback(
    async (email: string, password: string, rememberMe: boolean) => {
      try {
        await applyAuthPersistence(rememberMe);
        await signInWithEmailAndPassword(auth, email.trim(), password);
        showToast('Đăng nhập thành công.', 'success');
      } catch (err) {
        throw new Error(mapFirebaseErrorVi(err));
      }
    },
    [showToast],
  );

  const registerWithEmail = useCallback(
    async ({ username, email, password }: { username: string; email: string; password: string }) => {
      const clean = username.trim();
      if (!/^[a-zA-Z0-9_]{3,24}$/.test(clean)) {
        throw new Error('Tên người dùng chỉ gồm chữ cái, số, dấu gạch dưới (3–24 ký tự).');
      }
      const available = await isUsernameAvailable(clean).catch(() => true);
      if (!available) {
        throw new Error('Tên người dùng đã tồn tại.');
      }
      try {
        await applyAuthPersistence(true);
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: clean });
        await sendEmailVerification(cred.user).catch(() => {});
        const p = await ensureUserProfiles({
          uid: cred.user.uid,
          email: email.trim(),
          preferredUsername: clean,
          displayName: clean,
          emailVerified: cred.user.emailVerified,
        });
        setProfile(p);
        showToast('Tạo tài khoản thành công. Vui lòng kiểm tra email để xác thực.', 'success');
      } catch (err) {
        throw new Error(mapFirebaseErrorVi(err));
      }
    },
    [showToast],
  );

  const resetPassword = useCallback(async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(mapFirebaseErrorVi(err));
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    showToast('Đã đăng xuất tài khoản.', 'info');
  }, [showToast]);

  const updateUserProfile = useCallback(
    async (updates: Partial<Pick<PublicProfile, 'displayName' | 'photoURL' | 'country' | 'isPublic' | 'strongestAiDefeated'>>) => {
      if (!firebaseUser) return;
      await updateProfileInfo(firebaseUser.uid, updates);
      setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
      showToast('Đã cập nhật hồ sơ cá nhân.', 'success');
    },
    [firebaseUser, showToast],
  );

  const deleteCurrentAccount = useCallback(async () => {
    if (!firebaseUser) return;
    const norm = profile ? normalizeUsername(profile.username) : undefined;
    await deleteAccountData(firebaseUser.uid, norm);
    await deleteUser(firebaseUser);
    setProfile(null);
    setSettings(DEFAULT_SETTINGS);
    showToast('Tài khoản đã được xóa.', 'info');
  }, [firebaseUser, profile, showToast]);

  return (
    <AppContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        settings,
        games,
        isOnline,
        toast,
        showToast,
        updateSettings,
        refreshGames,
        recordCompletedGame,
        refreshProfile,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        resetPassword,
        logout,
        updateUserProfile,
        deleteCurrentAccount,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
