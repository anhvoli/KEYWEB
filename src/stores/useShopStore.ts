import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { defaultPlanId } from '../data/plans'
import type { PlanId } from '../data/plans'

export type Theme = 'light' | 'dark' | 'system'

type ShopState = {
  theme: Theme
  setTheme: (theme: Theme) => void
  selectedPlanId: PlanId
  selectPlan: (planId: PlanId) => void
}

export const useShopStore = create<ShopState>()(
  persist(
    (set) => ({
      theme: 'dark',
      setTheme: (theme) => set({ theme }),
      selectedPlanId: defaultPlanId,
      selectPlan: (selectedPlanId) => set({ selectedPlanId }),
    }),
    {
      name: 'shopweb-preferences',
      partialize: ({ theme }) => ({ theme }),
    },
  ),
)
