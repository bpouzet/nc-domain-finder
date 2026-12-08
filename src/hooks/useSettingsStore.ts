import { createJSONStorage, persist } from 'zustand/middleware' ;
import { Appearance } from 'react-native' ;
import AsyncStorage from 'expo-sqlite/kv-store' ;
import { create } from 'zustand' ;

const SETTINGS_KEY = 'settings' ;

export type Theme = 'default' | 'dark' | 'light' ;

export interface SettingsState {
  theme: Theme
  version: string
}

interface Actions {
  setTheme: (theme: Theme) => void
  setVersion: (version: string) => void
}

const initialState: SettingsState = {
  theme: 'default',
  version: '',
} ;

// native UI (tab bar, keyboard, alerts) follows the app theme, 'auto' gives it back to the system
const applyTheme = (theme: Theme) => Appearance.setColorScheme(theme === 'default' ? 'auto' : theme) ;

const useSettingsStore = create<SettingsState & Actions>()(
  persist(
    (set) => ({
      ...initialState,
      setTheme: (theme) => {
        applyTheme(theme) ;
        set({ theme }) ;
      },
      setVersion: (version) => set({ version }),
    }),
    {
      name: SETTINGS_KEY,
      onRehydrateStorage: () => (state) => state && applyTheme(state.theme),
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
) ;

export default useSettingsStore ;
