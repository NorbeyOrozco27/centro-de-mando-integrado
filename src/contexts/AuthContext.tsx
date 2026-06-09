import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User, signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { UserProfile, UserRole } from '../types';
import { backupService } from '../services/backupService';
import { supabaseService } from '../services/supabaseService';
import { toast } from 'sonner';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Emails con roles predefinidos (en minúsculas)
    const ROLES_PREDEFINIDOS: Record<string, UserRole> = {
      'orozcoarangonorbey@gmail.com': 'admin',
      'angelsolaragro@gmail.com': 'admin',
      'apavas@gmail.com': 'admin',
      'apavas42@gmail.com': 'admin',
    };

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        setLoading(true);
        setUser(firebaseUser);
        
        if (firebaseUser) {
          const email = firebaseUser.email?.toLowerCase().trim() || '';
          
          // Banned user check: Immediately delete registration and sign out
          if (email === 'andresgtplanet@gmail.com') {
            try {
              await deleteDoc(doc(db, 'users', firebaseUser.uid));
            } catch (err) {
              console.error('Error auto-deleting banned user Firestore doc:', err);
            }
            await signOut(auth);
            setUser(null);
            setProfile(null);
            toast.error('Acceso denegado: El correo andresgtplanet@gmail.com ha sido inhabilitado.');
            setLoading(false);
            return;
          }

          let userDoc;
          try {
            userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
          } catch (error) {
            console.error('Error fetching user profile:', error);
            // Si falla Firestore, asignar rol por email predefinido como respaldo
            const emailFallback = firebaseUser.email?.toLowerCase().trim() || '';
            const rolFallback: UserRole = ROLES_PREDEFINIDOS[emailFallback] || 'viewer';
            setProfile({
              id: firebaseUser.uid,
              email: firebaseUser.email || '',
              nombre: firebaseUser.displayName || '',
              role: rolFallback,
            });
            setLoading(false);
            return;
          }
          
          if (userDoc.exists()) {
            const profileData = { id: firebaseUser.uid, ...userDoc.data() } as UserProfile;
            
            // Verificar si el rol debe ser forzado a admin (reparación de cuenta)
            if (ROLES_PREDEFINIDOS[email] === 'admin' && profileData.role !== 'admin') {
              profileData.role = 'admin';
              try {
                await setDoc(doc(db, 'users', firebaseUser.uid), { role: 'admin' }, { merge: true });
                toast.success('Perfil de administrador restaurado');
              } catch (error) {
                console.error('Error restoring admin role:', error);
              }
            }
            
            setProfile(profileData);
            if (profileData.role === 'admin') {
              backupService.scheduleAutoBackup();
              
              // Purge the banned user if they exist in the 'users' collection
              try {
                const uSnap = await getDocs(collection(db, 'users'));
                uSnap.forEach(async (uDoc) => {
                  const uEmail = uDoc.data()?.email?.toLowerCase().trim() || '';
                  if (uEmail === 'andresgtplanet@gmail.com') {
                    await deleteDoc(doc(db, 'users', uDoc.id));
                    console.log(`Banned user profile deleted from users collection: ${uDoc.id}`);
                    toast.info('Se eliminó automáticamente el perfil inhabilitado de andresgtplanet@gmail.com');
                  }
                });
              } catch (err) {
                console.error('Error processing auto-purge of banned users:', err);
              }

              const scheduleSupabaseSync = () => {
                const ahora = new Date();
                const sync = new Date();
                sync.setHours(23, 30, 0, 0);
                let delay = sync.getTime() - ahora.getTime();
                if (delay < 0) delay += 24 * 60 * 60 * 1000;
                setTimeout(async () => {
                  try {
                    const fecha = new Date().toISOString().split('T')[0];
                    await supabaseService.syncFullDay(fecha);
                    await supabaseService.syncMonthlyRanking(fecha.slice(0, 7));
                    setInterval(async () => {
                      const f = new Date().toISOString().split('T')[0];
                      await supabaseService.syncFullDay(f);
                      await supabaseService.syncMonthlyRanking(f.slice(0, 7));
                    }, 24 * 60 * 60 * 1000);
                  } catch (error) {
                    console.error('Error in scheduled Supabase sync:', error);
                  }
                }, delay);
              };
              scheduleSupabaseSync();
            }
          } else {
            // Nuevo usuario — asignar rol según email predefinido, viewer por defecto
            const rolAsignado: UserRole = ROLES_PREDEFINIDOS[email] || 'viewer';
            const newProfile: Omit<UserProfile, 'id'> = {
              email: firebaseUser.email || '',
              nombre: firebaseUser.displayName || '',
              role: rolAsignado,
            };
            try {
              await setDoc(doc(db, 'users', firebaseUser.uid), newProfile);
            } catch (error) {
              console.error('Error creating user profile:', error);
            }
            setProfile({ id: firebaseUser.uid, ...newProfile } as UserProfile);
            
            if (rolAsignado === 'admin') {
              toast.success('Bienvenido, Administrador');
              backupService.scheduleAutoBackup();
              const scheduleSupabaseSync = () => {
                const ahora = new Date();
                const sync = new Date();
                sync.setHours(23, 30, 0, 0);
                let delay = sync.getTime() - ahora.getTime();
                if (delay < 0) delay += 24 * 60 * 60 * 1000;
                setTimeout(async () => {
                  try {
                    const fecha = new Date().toISOString().split('T')[0];
                    await supabaseService.syncFullDay(fecha);
                    await supabaseService.syncMonthlyRanking(fecha.slice(0, 7));
                    setInterval(async () => {
                      const f = new Date().toISOString().split('T')[0];
                      await supabaseService.syncFullDay(f);
                      await supabaseService.syncMonthlyRanking(f.slice(0, 7));
                    }, 24 * 60 * 60 * 1000);
                  } catch (error) {
                    console.error('Error in scheduled Supabase sync:', error);
                  }
                }, delay);
              };
              scheduleSupabaseSync();
            } else {
              toast.info(`Sesión iniciada como: ${rolAsignado}`);
            }
          }
        } else {
          setProfile(null);
        }
      } catch (error) {
        console.error('Auth initialization error:', error);
        toast.error('Error al cargar el perfil de usuario');
      } finally {
        setLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  const login = async () => {
    try {
      setLoading(true);
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error('Login error:', error);
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      setLoading(true);
      await signOut(auth);
    } catch (error) {
      console.error('Logout error:', error);
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
