import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage } from 'zustand/middleware';

/** JSON persistence for non-sensitive local state. Secrets never go here (see SECURITY.md). */
export const persistStorage = createJSONStorage(() => AsyncStorage);
