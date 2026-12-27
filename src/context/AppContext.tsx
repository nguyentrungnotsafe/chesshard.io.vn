import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  signOut,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updatePassword,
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
  changeUsername,
  deleteAccountData,
  ensureUserProfiles,
  fetchUserGames,
  isUsernameAvailable,
  loadUserSettings,
  normalizeUsername,
  saveGameToFirestore,
  saveUserSettings,
  syncEmailVerifiedFlag,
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
  hasPasswordProvider: boolean;
  isEmailVerified: boolean;
  updateUserProfile: (updates: Partial<Pick<PublicProfile, 'username' | 'displayName' | 'photoURL' | 'country' | 'isPublic' | 'strongestAiDefeated'>>) => Promise<void>;
  setAccountPassword: (newPassword: string) => Promise<void>;
  changeAccountPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  refreshEmailVerification: () => Promise<boolean>;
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

  const [authProviderTick, setAuthProviderTick] = useState(0);
  const hasPasswordProvider = React.useMemo(
    () => Boolean(firebaseUser?.providerData.some((p) => p.providerId === 'password')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [firebaseUser, authProviderTick],
  );
  const isEmailVerified = React.useMemo(
    () => Boolean(firebaseUser?.emailVerified),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [firebaseUser, authProviderTick],
  );

  const updateUserProfile = useCallback(
    async (updates: Partial<Pick<PublicProfile, 'username' | 'displayName' | 'photoURL' | 'country' | 'isPublic' | 'strongestAiDefeated'>>) => {
      if (!firebaseUser || !profile) return;

      let nextUsername = profile.username;
      if (updates.username !== undefined && updates.username.trim() !== profile.username) {
        nextUsername = await changeUsername(firebaseUser.uid, profile.username, updates.username);
      }

      const { username: _unused, ...restUpdates } = updates;
      void _unused;
      if (Object.keys(restUpdates).length > 0) {
        await updateProfileInfo(firebaseUser.uid, restUpdates);
      }

      const authPatch: { displayName?: string; photoURL?: string } = {};
      if (restUpdates.displayName !== undefined) authPatch.displayName = restUpdates.displayName.trim().slice(0, 60);
      if (restUpdates.photoURL !== undefined) {
        const cleanUrl = restUpdates.photoURL.trim();
        if (!cleanUrl || /^https?:\/\//i.test(cleanUrl)) {
          authPatch.photoURL = cleanUrl;
        }
      }
      if (Object.keys(authPatch).length > 0) {
        await updateProfile(firebaseUser, authPatch).catch(() => {});
      }

      setProfile((prev) =>
        prev
          ? {
              ...prev,
              ...restUpdates,
              username: nextUsername,
              displayName: restUpdates.displayName !== undefined ? restUpdates.displayName.trim().slice(0, 60) : prev.displayName,
              photoURL: restUpdates.photoURL !== undefined ? restUpdates.photoURL.trim() : prev.photoURL,
            }
          : prev,
      );
      showToast('Đã cập nhật hồ sơ cá nhân.', 'success');
    },
    [firebaseUser, profile, showToast],
  );

  const setAccountPassword = useCallback(
    async (newPassword: string) => {
      if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
      const email = firebaseUser.email;
      if (!email) throw new Error('Tài khoản này chưa có địa chỉ email để cài mật khẩu.');
      if (newPassword.length < 6) throw new Error('Mật khẩu cần ít nhất 6 ký tự.');

      const credential = EmailAuthProvider.credential(email, newPassword);
      try {
        await linkWithCredential(firebaseUser, credential);
      } catch (err) {
        const code = err instanceof Error ? err.message : String(err);
        if (code.includes('auth/requires-recent-login')) {
          await reauthenticateWithPopup(firebaseUser, googleProvider);
          await linkWithCredential(firebaseUser, credential);
        } else {
          throw new Error(mapFirebaseErrorVi(err));
        }
      }
      await firebaseUser.reload().catch(() => {});
      setFirebaseUser(auth.currentUser);
      setAuthProviderTick((n) => n + 1);
      showToast('Đã cài đặt mật khẩu thành công. Bạn có thể đăng nhập bằng Email và mật khẩu.', 'success');
    },
    [firebaseUser, showToast],
  );

  const changeAccountPassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
      const email = firebaseUser.email;
      if (!email) throw new Error('Không tìm thấy email tài khoản.');
      if (!currentPassword) throw new Error('Vui lòng nhập mật khẩu hiện tại.');
      if (newPassword.length < 6) throw new Error('Mật khẩu mới cần ít nhất 6 ký tự.');
      if (currentPassword === newPassword) throw new Error('Mật khẩu mới phải khác mật khẩu hiện tại.');

      const credential = EmailAuthProvider.credential(email, currentPassword);
      try {
        await reauthenticateWithCredential(firebaseUser, credential);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
          throw new Error('Mật khẩu hiện tại không chính xác.');
        }
        throw new Error(mapFirebaseErrorVi(err));
      }

      try {
        await updatePassword(firebaseUser, newPassword);
      } catch (err) {
        throw new Error(mapFirebaseErrorVi(err));
      }
      showToast('Đổi mật khẩu thành công.', 'success');
    },
    [firebaseUser, showToast],
  );

  const sendVerificationEmail = useCallback(async () => {
    if (!firebaseUser) throw new Error('Bạn chưa đăng nhập.');
    if (!firebaseUser.email) throw new Error('Tài khoản này chưa có địa chỉ email để xác thực.');
    if (firebaseUser.emailVerified) {
      showToast('Email của bạn đã được xác thực.', 'info');
      return;
    }
    try {
      await sendEmailVerification(firebaseUser);
      showToast('Đã gửi liên kết xác thực tới hộp thư của bạn.', 'success');
    } catch (err) {
      throw new Error(mapFirebaseErrorVi(err));
    }
  }, [firebaseUser, showToast]);

  const refreshEmailVerification = useCallback(async (): Promise<boolean> => {
    if (!firebaseUser) return false;
    try {
      await firebaseUser.reload();
      const refreshed = auth.currentUser;
      setFirebaseUser(refreshed);
      setAuthProviderTick((n) => n + 1);
      const verified = Boolean(refreshed?.emailVerified);
      await syncEmailVerifiedFlag(firebaseUser.uid, verified);
      if (verified) {
        showToast('Xác thực email thành công!', 'success');
      } else {
        showToast('Email vẫn chưa được xác thực. Hãy mở liên kết trong hộp thư rồi thử lại.', 'info');
      }
      return verified;
    } catch (err) {
      throw new Error(mapFirebaseErrorVi(err));
    }
  }, [firebaseUser, showToast]);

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
        hasPasswordProvider,
        isEmailVerified,
        updateUserProfile,
        setAccountPassword,
        changeAccountPassword,
        sendVerificationEmail,
        refreshEmailVerification,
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
